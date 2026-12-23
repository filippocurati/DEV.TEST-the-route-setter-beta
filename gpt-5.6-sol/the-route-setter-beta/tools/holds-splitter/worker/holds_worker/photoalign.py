"""Allineamento delle foto del pannello al modello della sessione (camera e posa nel riferimento del pannello).

Le foto ritraggono l'intero pannello con molte prese. Procedura (dalla prova di fattibilità, ripulita):

1. **automatico**: SIFT tra la foto (ridotta a lato lungo ``WORK_LONG_SIDE``) e la foto dall'alto del raster; omografia
   robusta (il pannello è quasi piano) per scartare gli accoppiamenti falsi; i punti della foto dall'alto sono portati
   in 3D con la quota del raster; PnP robusta con la focale dall'EXIF;
2. **rendi e confronta**: il raster (punti colorati) è reso dalla posa stimata con uno z-buffer; SIFT tra foto e resa,
   tenuti gli accoppiamenti vicini alla posizione prevista; il 3D viene dal buffer XYZ della resa; nuova PnP. Tre passi
   con tolleranza decrescente: le corrispondenze diventano molte e precise anche lontano dal piano;
3. le foto che non si allineano con la foto dall'alto (viste molto radenti) si accoppiano con le foto già allineate,
   con il 3D dal loro buffer XYZ;
4. **manuale**: almeno 4 coppie (pixel della foto ↔ punto del pannello in mm, quota dal raster) danno la posa
   iniziale; poi accoppiamenti guidati con la foto dall'alto e con le foto allineate, e rendi e confronta;
5. **affinamento comune**: per gruppo di foto con la stessa camera (marca, modello, focale, dimensioni) gli intrinseci
   (focale, centro, distorsione radiale k1 k2) sono stimati insieme (``calibrateCamera``); se nel gruppo ci sono foto
   già allineate i loro intrinseci restano fissi. L'80% dei punti serve alla stima, il 20% (escluso) a misurare
   l'errore in pixel e in mm sul pannello.
"""

from __future__ import annotations

import time
from dataclasses import dataclass, field
from typing import Callable

import cv2
import numpy as np

from holds_worker.photos import Camera, SessionRaster, read_image

ProgressCallback = Callable[[float, str], None]

WORK_LONG_SIDE = 3200
"""Lato lungo delle foto durante l'allineamento, pixel (la prova usava metà risoluzione di 6240)."""

MIN_INLIERS = 25
"""Corrispondenze minime perché una posa sia accettata."""

MAX_MEDIAN_ERROR_MM = 1.5
"""Errore mediano massimo sui punti esclusi dalla stima, mm sul pannello."""

MIN_HOMOGRAPHY_INLIERS = 40
"""Accoppiamenti minimi con la foto dall'alto per tentare l'allineamento automatico diretto."""

TEST_FRACTION = 0.2
"""Quota dei punti esclusi dalla stima per misurare l'errore."""


class AlignmentError(RuntimeError):
    """Errore che impedisce l'allineamento di tutte le foto (ad esempio raster mancante)."""


@dataclass
class PhotoInput:
    """Foto da allineare (``auto`` o ``manual``) o già allineata (``helper``)."""

    id: str
    path: str
    width: int
    height: int
    mode: str = "auto"
    focal_px: float | None = None
    group: str = ""
    camera: Camera | None = None
    manual_points: list[tuple[tuple[float, float], tuple[float, float]]] = field(default_factory=list)

    @staticmethod
    def from_json(data: dict) -> "PhotoInput":
        points = []
        for point in data.get("manualPoints") or []:
            u, v = point["photoPx"]
            x, y = point["panelMm"]
            points.append(((float(u), float(v)), (float(x), float(y))))
        camera = Camera.from_json(data["camera"]) if data.get("camera") else None
        focal = data.get("focalPx")
        return PhotoInput(str(data["id"]), str(data["path"]), int(data["width"]), int(data["height"]),
                          str(data.get("mode", "auto")), float(focal) if focal else None, str(data.get("group", "")),
                          camera, points)


@dataclass
class _Work:
    """Stato di lavoro di una foto alla scala ridotta."""

    photo: PhotoInput
    scale: float
    gray: np.ndarray | None = None
    keypoints: list = field(default_factory=list)
    descriptors: np.ndarray | None = None
    K: np.ndarray | None = None
    rvec: np.ndarray | None = None
    tvec: np.ndarray | None = None
    object_points: np.ndarray | None = None
    image_points: np.ndarray | None = None
    xyz: np.ndarray | None = None
    via: str = ""
    message: str = ""
    failed: bool = False

    @property
    def size(self) -> tuple[int, int]:
        return int(round(self.photo.width * self.scale)), int(round(self.photo.height * self.scale))


class _Aligner:
    def __init__(self, raster: SessionRaster, report: ProgressCallback):
        self.raster = raster
        self.report = report
        self.sift = cv2.SIFT_create(nfeatures=40000, contrastThreshold=0.01)
        self.matcher = cv2.FlannBasedMatcher({"algorithm": 1, "trees": 5}, {"checks": 64})
        ortho = raster.orthophoto_bgr()
        mask = (raster.valid[::-1] * 255).astype(np.uint8)
        self.ortho_keypoints, self.ortho_descriptors = self.sift.detectAndCompute(cv2.cvtColor(ortho, cv2.COLOR_BGR2GRAY), mask)
        self.points = raster.cell_points()
        self.colors = raster.cell_colors_bgr()

    # ---- utilità
    def match(self, a: np.ndarray | None, b: np.ndarray | None, ratio: float) -> list:
        if a is None or b is None or len(a) < 2 or len(b) < 2:
            return []
        pairs = self.matcher.knnMatch(a, b, k=2)
        return [m for m, n in (p for p in pairs if len(p) == 2) if m.distance < ratio * n.distance]

    def ortho_points_3d(self, uv: np.ndarray, filled: bool = False) -> tuple[np.ndarray, np.ndarray]:
        x, y = self.raster.ortho_to_panel_xy(uv[:, 0], uv[:, 1])
        return self.raster.point_at(x, y, filled=filled)

    @staticmethod
    def pnp(obj: np.ndarray, img: np.ndarray, K: np.ndarray, threshold: float):
        if len(obj) < 6:
            return None
        ok, rvec, tvec, inliers = cv2.solvePnPRansac(obj.astype(np.float64), img.astype(np.float64), K, None,
                                                     iterationsCount=5000, reprojectionError=threshold,
                                                     confidence=0.999, flags=cv2.SOLVEPNP_EPNP)
        if not ok or inliers is None or len(inliers) < 6:
            return None
        inliers = inliers.ravel()
        rvec, tvec = cv2.solvePnPRefineLM(obj[inliers].astype(np.float64), img[inliers].astype(np.float64), K, None, rvec, tvec)
        return rvec, tvec, inliers

    def render(self, K: np.ndarray, rvec: np.ndarray, tvec: np.ndarray, size: tuple[int, int]) -> tuple[np.ndarray, np.ndarray]:
        """Resa a punti con z-buffer: immagine BGR e buffer XYZ (NaN dove vuoto)."""
        width, height = size
        R = cv2.Rodrigues(rvec)[0]
        pc = self.points @ R.T + tvec.reshape(1, 3)
        z = pc[:, 2]
        front = z > 1.0
        u = np.full(len(z), -1.0)
        v = np.full(len(z), -1.0)
        u[front] = K[0, 0] * pc[front, 0] / z[front] + K[0, 2]
        v[front] = K[1, 1] * pc[front, 1] / z[front] + K[1, 2]
        ui, vi = np.round(u).astype(np.int64), np.round(v).astype(np.int64)
        ok = front & (ui >= 0) & (vi >= 0) & (ui < width) & (vi < height)
        index = np.nonzero(ok)[0]
        if len(index) == 0:
            return np.zeros((height, width, 3), np.uint8), np.full((height, width, 3), np.nan)
        order = index[np.argsort(-z[index])]
        # Passo dei punti in pixel: la cella vista alla distanza mediana.
        spacing = self.raster.cell * K[0, 0] / float(np.median(z[index]))
        splat = int(np.clip(np.ceil(spacing), 1, 4))
        image = np.zeros((height, width, 3), np.uint8)
        xyz = np.full((height, width, 3), np.nan)
        for du in range(splat):
            for dv in range(splat):
                uu = np.clip(ui[order] + du, 0, width - 1)
                vv = np.clip(vi[order] + dv, 0, height - 1)
                image[vv, uu] = self.colors[order]
                xyz[vv, uu] = self.points[order]
        return image, xyz

    def load(self, work: _Work) -> None:
        image = read_image(work.photo.path, work.scale)
        work.gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        work.keypoints, work.descriptors = self.sift.detectAndCompute(work.gray, None)

    def initial_K(self, work: _Work, focal_full: float) -> np.ndarray:
        width, height = work.size
        f = focal_full * work.scale
        return np.array([[f, 0, (work.photo.width * work.scale) / 2 - 0.5], [0, f, (work.photo.height * work.scale) / 2 - 0.5], [0, 0, 1.0]])

    def focal_candidates(self, work: _Work) -> list[float]:
        if work.photo.focal_px:
            return [work.photo.focal_px]
        long_side = max(work.photo.width, work.photo.height)
        return [factor * long_side for factor in (0.6, 0.8, 1.0, 1.3, 1.7, 2.2)]

    def refine(self, work: _Work, iterations: int = 3, first_tolerance: float = 60.0) -> bool:
        """Rendi e confronta: aggiorna posa e corrispondenze; falso se le corrispondenze sono troppo poche."""
        tolerances = [first_tolerance, first_tolerance / 2] + [min(25.0, first_tolerance / 2)] * max(0, iterations - 2)
        for step in range(iterations):
            rendered, xyz = self.render(work.K, work.rvec, work.tvec, work.size)
            mask = cv2.erode((~np.isnan(xyz[:, :, 0])).astype(np.uint8) * 255, np.ones((5, 5), np.uint8))
            keypoints, descriptors = self.sift.detectAndCompute(cv2.cvtColor(rendered, cv2.COLOR_BGR2GRAY), mask)
            matches = self.match(work.descriptors, descriptors, 0.8)
            if not matches:
                return False
            photo_points = np.float32([work.keypoints[m.queryIdx].pt for m in matches])
            render_points = np.float32([keypoints[m.trainIdx].pt for m in matches])
            near = np.linalg.norm(photo_points - render_points, axis=1) < tolerances[step]
            photo_points, render_points = photo_points[near], render_points[near]
            obj = xyz[np.round(render_points[:, 1]).astype(int), np.round(render_points[:, 0]).astype(int)]
            ok = ~np.isnan(obj[:, 0])
            photo_points, obj = photo_points[ok].astype(np.float64), obj[ok]
            if len(obj) < 12:
                return False
            result = self.pnp(obj, photo_points, work.K, 3.0)
            if result is None:
                return False
            work.rvec, work.tvec, inliers = result
            work.object_points, work.image_points = obj[inliers], photo_points[inliers]
            work.xyz = xyz
        # Buffer XYZ finale dalla posa affinata, per aiutare le altre foto.
        work.xyz = self.render(work.K, work.rvec, work.tvec, work.size)[1]
        return len(work.object_points) >= MIN_INLIERS

    # ---- strategie
    def align_with_orthophoto(self, work: _Work) -> bool:
        matches = self.match(work.descriptors, self.ortho_descriptors, 0.8)
        if len(matches) < MIN_HOMOGRAPHY_INLIERS:
            work.message = f"pochi accoppiamenti con la foto dall'alto ({len(matches)})"
            return False
        photo_points = np.float32([work.keypoints[m.queryIdx].pt for m in matches])
        ortho_points = np.float32([self.ortho_keypoints[m.trainIdx].pt for m in matches])
        H, inliers = cv2.findHomography(ortho_points, photo_points, cv2.USAC_MAGSAC, 15.0, maxIters=20000, confidence=0.9999)
        inliers = inliers.ravel().astype(bool) if inliers is not None else np.zeros(len(matches), bool)
        if inliers.sum() < MIN_HOMOGRAPHY_INLIERS:
            work.message = f"pochi accoppiamenti coerenti con la foto dall'alto ({int(inliers.sum())})"
            return False
        obj, has_data = self.ortho_points_3d(ortho_points.astype(np.float64))
        use = inliers & has_data
        best = None
        for focal in self.focal_candidates(work):
            K = self.initial_K(work, focal)
            result = self.pnp(obj[use], photo_points[use].astype(np.float64), K, 8.0)
            if result is not None and (best is None or len(result[2]) > len(best[1][2])):
                best = (K, result)
        if best is None:
            work.message = "posa iniziale non trovata dalla foto dall'alto"
            return False
        work.K, (work.rvec, work.tvec, _) = best
        if not self.refine(work):
            work.message = "rendi e confronta: troppe poche corrispondenze dopo la posa iniziale"
            return False
        work.via = "foto dall'alto"
        return True

    def align_with_photos(self, work: _Work, references: list[_Work]) -> bool:
        objects, images = [], []
        for reference in references:
            matches = self.match(work.descriptors, reference.descriptors, 0.75)
            if len(matches) < 8:
                continue
            p1 = np.float32([work.keypoints[m.queryIdx].pt for m in matches])
            p2 = np.float32([reference.keypoints[m.trainIdx].pt for m in matches])
            F, inliers = cv2.findFundamentalMat(p1, p2, cv2.USAC_MAGSAC, 3.0, 0.9999, 20000)
            if inliers is None:
                continue
            inliers = inliers.ravel().astype(bool)
            xyz = reference.xyz
            obj = xyz[np.clip(np.round(p2[:, 1]).astype(int), 0, xyz.shape[0] - 1), np.clip(np.round(p2[:, 0]).astype(int), 0, xyz.shape[1] - 1)]
            ok = inliers & ~np.isnan(obj[:, 0])
            objects.append(obj[ok])
            images.append(p1[ok])
        if not objects or sum(len(o) for o in objects) < 12:
            return False
        obj = np.concatenate(objects)
        img = np.concatenate(images).astype(np.float64)
        best = None
        for focal in self.focal_candidates(work):
            K = self.initial_K(work, focal)
            result = self.pnp(obj, img, K, 6.0)
            if result is not None and len(result[2]) >= 30 and (best is None or len(result[2]) > len(best[1][2])):
                best = (K, result)
        if best is None:
            return False
        work.K, (work.rvec, work.tvec, _) = best
        if not self.refine(work, iterations=4, first_tolerance=60.0):
            return False
        work.via = "foto già allineate"
        return True

    def align_manual(self, work: _Work, references: list[_Work]) -> bool:
        points = work.photo.manual_points
        if len(points) < 4:
            work.message = f"servono almeno 4 punti manuali (ricevuti {len(points)})"
            return False
        img = np.array([[(u + 0.5) * work.scale - 0.5, (v + 0.5) * work.scale - 0.5] for (u, v), _ in points])
        xy = np.array([p for _, p in points])
        obj, _ = self.raster.point_at(xy[:, 0], xy[:, 1], filled=True)
        best = None
        for focal in self.focal_candidates(work):
            K = self.initial_K(work, focal)
            ok, rvec, tvec = cv2.solvePnP(obj, img, K, None, flags=cv2.SOLVEPNP_SQPNP)
            if not ok:
                continue
            if len(points) >= 4:
                rvec, tvec = cv2.solvePnPRefineLM(obj, img, K, None, rvec, tvec)
            error = np.linalg.norm(cv2.projectPoints(obj, rvec, tvec, K, None)[0].reshape(-1, 2) - img, axis=1)
            if best is None or np.median(error) < best[0]:
                best = (float(np.median(error)), K, rvec, tvec)
        if best is None:
            work.message = "posa non trovata dai punti manuali"
            return False
        _, work.K, work.rvec, work.tvec = best
        manual_obj, manual_img = obj, img
        # Accoppiamenti guidati: foto dall'alto e foto allineate, tenuti se la posa li proietta vicino.
        guided = None
        for tolerance in (60.0, 20.0):
            objects, images = [], []
            matches = self.match(work.descriptors, self.ortho_descriptors, 0.9)
            if matches:
                p1 = np.float32([work.keypoints[m.queryIdx].pt for m in matches])
                p2 = np.float32([self.ortho_keypoints[m.trainIdx].pt for m in matches])
                o, has_data = self.ortho_points_3d(p2.astype(np.float64))
                objects.append(o[has_data])
                images.append(p1[has_data])
            for reference in references:
                matches = self.match(work.descriptors, reference.descriptors, 0.9)
                if not matches:
                    continue
                p1 = np.float32([work.keypoints[m.queryIdx].pt for m in matches])
                p2 = np.float32([reference.keypoints[m.trainIdx].pt for m in matches])
                xyz = reference.xyz
                o = xyz[np.clip(np.round(p2[:, 1]).astype(int), 0, xyz.shape[0] - 1), np.clip(np.round(p2[:, 0]).astype(int), 0, xyz.shape[1] - 1)]
                ok = ~np.isnan(o[:, 0])
                objects.append(o[ok])
                images.append(p1[ok])
            if not objects:
                break
            o = np.concatenate(objects)
            i = np.concatenate(images).astype(np.float64)
            projected = cv2.projectPoints(o, work.rvec, work.tvec, work.K, None)[0].reshape(-1, 2)
            near = np.linalg.norm(projected - i, axis=1) < tolerance
            result = self.pnp(o[near], i[near], work.K, 4.0) if near.sum() >= 8 else None
            if result is None:
                break
            work.rvec, work.tvec, inliers = result
            guided = (o[near][inliers], i[near][inliers])
        saved = (work.rvec.copy(), work.tvec.copy())
        if self.refine(work, iterations=4, first_tolerance=150.0 if guided is None else 60.0):
            if guided is None or len(work.object_points) >= len(guided[0]):
                work.via = f"manuale ({len(points)} punti) e rendi e confronta"
                return True
        work.rvec, work.tvec = saved
        if guided is not None and len(guided[0]) >= MIN_INLIERS:
            work.object_points, work.image_points = guided
            work.via = f"manuale ({len(points)} punti) e accoppiamenti guidati"
        else:
            work.object_points, work.image_points = manual_obj, manual_img
            work.via = f"solo punti manuali ({len(points)}): precisione limitata"
        work.xyz = self.render(work.K, work.rvec, work.tvec, work.size)[1]
        return True


def _quality(camera: Camera, obj: np.ndarray, img_full: np.ndarray) -> dict:
    uv, depth = camera.project(obj)
    error = np.linalg.norm(uv - img_full, axis=1)
    mm_per_px = depth / camera.fx
    error_mm = error * mm_per_px
    return {
        "medianPx": float(np.median(error)),
        "p90Px": float(np.percentile(error, 90)),
        "medianMm": float(np.median(error_mm)),
        "p90Mm": float(np.percentile(error_mm, 90)),
        "mmPerPx": float(np.median(mm_per_px)),
    }


def _final_cameras(group: list[_Work], helpers: list[PhotoInput], rng: np.random.Generator) -> dict[str, dict]:
    """Affinamento comune degli intrinseci di un gruppo e misura dell'errore sui punti esclusi."""
    results: dict[str, dict] = {}
    if not group:
        return results
    scale = group[0].scale
    splits = {}
    for work in group:
        count = len(work.object_points)
        order = rng.permutation(count)
        test_count = int(round(TEST_FRACTION * count)) if count >= 20 else 0
        splits[work.photo.id] = (order[test_count:], order[:test_count])
    size = group[0].size
    fixed = helpers[0].camera.scaled(scale) if helpers and helpers[0].camera is not None else None
    candidates: list[tuple[str, dict[str, tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]]]] = []

    def poses_with(K: np.ndarray, dist: np.ndarray | None) -> dict:
        out = {}
        for work in group:
            train = splits[work.photo.id][0]
            rvec, tvec = cv2.solvePnPRefineLM(work.object_points[train], work.image_points[train], K, dist, work.rvec.copy(), work.tvec.copy())
            out[work.photo.id] = (K, np.zeros(5) if dist is None else dist, rvec, tvec)
        return out

    if fixed is not None:
        candidates.append(("intrinseci delle foto già allineate", poses_with(fixed.K, fixed.dist)))
    else:
        K0 = np.mean([work.K for work in group], axis=0)
        candidates.append(("focale dall'EXIF", poses_with(K0, None)))
        objects = [work.object_points[splits[work.photo.id][0]].astype(np.float32) for work in group]
        images = [work.image_points[splits[work.photo.id][0]].astype(np.float32) for work in group]
        flags = cv2.CALIB_USE_INTRINSIC_GUESS | cv2.CALIB_FIX_ASPECT_RATIO | cv2.CALIB_ZERO_TANGENT_DIST | cv2.CALIB_FIX_K3
        if len(group) == 1:
            flags |= cv2.CALIB_FIX_PRINCIPAL_POINT
        try:
            criteria = (cv2.TERM_CRITERIA_COUNT + cv2.TERM_CRITERIA_EPS, 200, 1e-9)
            _, K1, d1, rvecs, tvecs = cv2.calibrateCamera(objects, images, size, K0.copy(), np.zeros(5), flags=flags, criteria=criteria)
            d1 = d1.ravel()
            plausible = abs(d1[0]) < 0.5 and abs(d1[1]) < 1.0 and 0.5 < K1[0, 0] / K0[0, 0] < 2.0
            if plausible:
                candidates.append(("intrinseci stimati insieme" if len(group) > 1 else "intrinseci stimati",
                                   {work.photo.id: (K1, d1, rvecs[k], tvecs[k]) for k, work in enumerate(group)}))
        except cv2.error:
            pass

    def score(candidate: dict) -> float:
        errors = []
        for work in group:
            K, dist, rvec, tvec = candidate[work.photo.id]
            test = splits[work.photo.id][1]
            if len(test) == 0:
                test = splits[work.photo.id][0]
            projected = cv2.projectPoints(work.object_points[test], rvec, tvec, K, dist)[0].reshape(-1, 2)
            errors.append(np.linalg.norm(projected - work.image_points[test], axis=1))
        return float(np.median(np.concatenate(errors)))

    name, best = min(candidates, key=lambda item: score(item[1]))
    for work in group:
        K, dist, rvec, tvec = best[work.photo.id]
        camera = Camera.from_pose(K, dist, rvec, tvec, work.size[0], work.size[1]).scaled(1.0 / scale)
        camera.width, camera.height = work.photo.width, work.photo.height
        train, test = splits[work.photo.id]
        full = (work.image_points + 0.5) / scale - 0.5
        measured_on_train = len(test) == 0
        quality = _quality(camera, work.object_points[test if not measured_on_train else train], full[test if not measured_on_train else train])
        R = camera.rotation
        tilt = float(np.degrees(np.arccos(min(1.0, abs(R[2, 2])))))
        results[work.photo.id] = {"camera": camera, "quality": quality, "intrinsics": name, "train": int(len(train)),
                                  "test": int(len(test)), "tilt": tilt, "measuredOnTrain": measured_on_train}
    return results


def align_photos(request: dict, progress: ProgressCallback | None = None) -> dict:
    """Allinea le foto della richiesta; restituisce l'esito per foto (``allineata`` o ``fallita`` con il motivo)."""
    report = progress or (lambda fraction, message: None)
    started = time.perf_counter()
    report(0.0, "Lettura del raster della sessione")
    try:
        raster = SessionRaster(request["sessionDirectory"])
    except (OSError, KeyError, ValueError) as error:
        raise AlignmentError(f"raster della sessione non leggibile: {error}") from error
    photos = [PhotoInput.from_json(item) for item in request.get("photos") or []]
    targets = [photo for photo in photos if photo.mode in ("auto", "manual")]
    helpers = [photo for photo in photos if photo.mode == "helper" and photo.camera is not None]
    if not targets:
        return {"photos": [], "seconds": 0.0}
    report(0.03, "Punti caratteristici della foto dall'alto")
    aligner = _Aligner(raster, report)
    works: dict[str, _Work] = {}
    total = len(targets) + len(helpers)
    done = 0

    def scale_for(photo: PhotoInput) -> float:
        return min(1.0, WORK_LONG_SIDE / max(photo.width, photo.height))

    # Foto già allineate: punti caratteristici e buffer XYZ dalla posa salvata.
    references: list[_Work] = []
    for photo in helpers:
        work = _Work(photo, scale_for(photo))
        try:
            aligner.load(work)
        except ValueError:
            continue
        camera = photo.camera.scaled(work.scale)
        work.K, work.rvec, work.tvec = camera.K, camera.rvec.reshape(3, 1), camera.translation.reshape(3, 1)
        work.xyz = aligner.render(work.K, work.rvec, work.tvec, work.size)[1]
        references.append(work)
        done += 1
        report(0.05 + 0.85 * done / total, f"Foto {photo.id}: già allineata, usata come riferimento")

    pending: list[_Work] = []
    for photo in targets:
        work = _Work(photo, scale_for(photo))
        works[photo.id] = work
        try:
            aligner.load(work)
        except ValueError as error:
            work.failed, work.message = True, f"foto illeggibile: {error}"
            continue
        if photo.mode == "manual":
            pending.append(work)
            continue
        report(0.05 + 0.85 * done / total, f"Foto {photo.id}: confronto con la foto dall'alto")
        if aligner.align_with_orthophoto(work):
            references.append(work)
            done += 1
            report(0.05 + 0.85 * done / total, f"Foto {photo.id}: allineata ({len(work.object_points)} corrispondenze)")
        else:
            pending.append(work)
    # Seconda passata: foto rimaste (radenti) con le foto allineate; manuali con i punti indicati.
    for work in pending:
        report(0.05 + 0.85 * done / total, f"Foto {work.photo.id}: confronto con le foto già allineate")
        if work.photo.mode == "manual":
            ok = aligner.align_manual(work, references)
        else:
            ok = bool(references) and aligner.align_with_photos(work, references)
            if not ok:
                reason = work.message or "nessun accoppiamento sufficiente"
                work.message = f"{reason}; nessun accoppiamento sufficiente con le foto già allineate" if references else reason
        if ok:
            references.append(work)
        else:
            work.failed = True
        done += 1
        report(0.05 + 0.85 * done / total, f"Foto {work.photo.id}: {'allineata' if ok else 'non allineata'}")

    report(0.92, "Affinamento comune degli intrinseci")
    rng = np.random.default_rng(12345)
    aligned = [work for work in works.values() if not work.failed and work.object_points is not None]
    groups: dict[str, list[_Work]] = {}
    for work in aligned:
        groups.setdefault(work.photo.group or f"{work.photo.width}x{work.photo.height}", []).append(work)
    finals: dict[str, dict] = {}
    for key, group in groups.items():
        same_helpers = [photo for photo in helpers if (photo.group or f"{photo.width}x{photo.height}") == key]
        finals.update(_final_cameras(group, same_helpers, rng))

    output = []
    for photo in targets:
        work = works[photo.id]
        method = "manuale" if photo.mode == "manual" else "auto"
        if work.failed or photo.id not in finals:
            output.append({"id": photo.id, "status": "fallita", "method": method,
                           "message": work.message or "allineamento non riuscito"})
            continue
        final = finals[photo.id]
        quality = final["quality"]
        correspondences = len(work.object_points)
        status, message = "allineata", f"allineata ({work.via}; {final['intrinsics']})"
        if correspondences < MIN_INLIERS and photo.mode != "manual":
            status, message = "fallita", f"troppo pochi punti in comune con il modello ({correspondences}, servono {MIN_INLIERS}): usa l'allineamento manuale"
        elif quality["medianMm"] > MAX_MEDIAN_ERROR_MM:
            status = "fallita"
            message = (f"errore di riproiezione troppo alto: {quality['medianMm']:.2f} mm in mediana (limite {MAX_MEDIAN_ERROR_MM:.1f} mm)"
                       .replace(".", ","))
        output.append({
            "id": photo.id,
            "status": status,
            "method": method,
            "message": message,
            "camera": final["camera"].to_json() if status == "allineata" else None,
            "quality": {
                "reprojectionErrorPx": round(quality["medianPx"], 3),
                "reprojectionErrorP90Px": round(quality["p90Px"], 3),
                "errorMm": round(quality["medianMm"], 4),
                "errorP90Mm": round(quality["p90Mm"], 4),
                "correspondences": int(correspondences),
                "testPoints": final["test"],
                "measuredOnFitPoints": final["measuredOnTrain"],
                "mmPerPx": round(quality["mmPerPx"], 5),
                "viewTiltDeg": round(final["tilt"], 2),
                "intrinsics": final["intrinsics"],
                "via": work.via,
            },
        })
    report(1.0, "Allineamento completato")
    return {"photos": output, "seconds": round(time.perf_counter() - started, 2)}
