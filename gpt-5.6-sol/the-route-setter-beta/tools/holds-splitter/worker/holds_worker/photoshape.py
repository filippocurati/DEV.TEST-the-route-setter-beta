"""Forme dalla foto: parti della presa dichiarate dall'utente "faccia piana" o "superficie liscia curva" tracciando un
contorno su una foto allineata (passo facoltativo della ricostruzione, dopo la zona lucida).

Per ogni forma, nel riferimento della presa e senza usare la ricostruzione precedente:

1. i dati della scansione tagliata (vertici e campioni) e i baricentri dei triangoli "buoni" (spigolo corto, come in
   ``glossyfill``) sono proiettati sulla foto; uno z-buffer a celle di circa 1 mm tiene i soli punti visibili e rivolti
   verso la camera;
2. il piano è adattato in modo robusto (RANSAC e minimi quadrati sugli inlier) ai dati buoni visibili dentro il
   contorno e in una fascia attorno (3 mm): i dati della fascia che stanno su altre facce sono scartati come outlier;
3. la regione è il contorno riportato sul piano: una griglia sul piano (0,5 mm) è proiettata sulla foto e si tengono i
   nodi dentro il contorno; si tolgono i nodi dove la foto vede dati molto più lontani del piano (il contorno sborda
   oltre lo spigolo della faccia), i nodi sotto la quota del taglio, le parti staccate piccole; i buchi interni sono
   richiusi e la regione è erosa del margine dallo spigolo (``edgeMarginMm``);
4. superficie: ``piana`` = il piano; ``curva`` = superficie liscia a curvatura minima (biarmonica, come la zona lucida
   "curva o bombata") ancorata ai dati buoni sul bordo della regione e attratta da quelli interni;
5. i punti della nuvola nella regione (entro una fascia attorno alla superficie, rivolti dallo stesso lato) sono
   sostituiti dai punti della superficie prima della Poisson; i vertici della mesh finale sopra la superficie sono
   marcati (proprietà ``shaped`` di ``recon.ply``: indice della forma da 1, 0 altrove).
"""

from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np
from scipy import ndimage
from scipy.sparse import coo_matrix, diags
from scipy.sparse.linalg import spsolve

from holds_worker import glossyfill, meshutil
from holds_worker.photos import Camera, PanelFrame, points_in_polygon, polygon_mask

SHAPES = ("piana", "curva")
GRID_MM = 0.5
"""Lato della cella della griglia sul piano."""

RING_MM = 3.0
"""Larghezza della fascia attorno al contorno i cui dati buoni partecipano all'adattamento."""

BIN_MM = 1.0
"""Lato (in mm sul pannello, alla distanza della presa) delle celle dello z-buffer dei dati nella foto."""

VISIBLE_TOLERANCE_MM = 1.5
"""Un dato è visibile se non più lontano di tanto dal più vicino nella sua cella dello z-buffer."""

BEHIND_TOLERANCE_MM = 4.0
"""Un nodo della regione è fuori dalla faccia se la foto vede lì dati più lontani del piano di oltre tanto."""

RANSAC_THRESHOLD_MM = 0.6

RIM_OFFSET_MM = 2.0
"""Distanza verso l'interno dal contorno dei punti di bordo e limite dei dati "interni" per l'adattamento."""
MIN_GOOD_POINTS = 30
"""Dati buoni minimi per adattare la superficie."""

FEW_GOOD_POINTS = 200
"""Sotto questi dati buoni nella regione compare l'avviso "dati scarsi"."""

FEW_GOOD_FRACTION = 0.10
"""Sotto questa quota della regione coperta da dati buoni compare l'avviso "dati scarsi"."""

HIGH_RMS_MM = 1.0
"""Scarto rms oltre il quale i dati buoni non sono coerenti con la superficie (avviso)."""

DISCARD_INSIDE_MM = 12.0
"""Fascia sotto la superficie (verso l'interno) in cui i punti della nuvola sono sostituiti."""

DISCARD_OUTSIDE_MM = 6.0
"""Fascia sopra la superficie in cui i punti della nuvola sono sostituiti."""

MARK_DISTANCE_MM = 1.5
"""Un vertice della mesh finale è "della forma" se dista dalla superficie al più tanto."""

DEFAULT_EDGE_MARGIN_MM = 1.0


@dataclass
class PhotoShapeParams:
    """Una voce di ``photoShapes`` di ``params.json``."""

    id: str
    shape: str
    contour: np.ndarray
    camera: Camera
    edge_margin_mm: float = DEFAULT_EDGE_MARGIN_MM

    @staticmethod
    def from_json(data: dict) -> "PhotoShapeParams":
        shape = data.get("shape", "piana")
        if shape not in SHAPES:
            raise ValueError(f"forma non valida: {shape}")
        contour = np.asarray(data["contourPx"], dtype=np.float64).reshape(-1, 2)
        if len(contour) < 3:
            raise ValueError("il contorno di una forma ha meno di 3 punti")
        return PhotoShapeParams(str(data.get("id", "")), shape, contour, Camera.from_json(data["camera"]),
                                float(data.get("edgeMarginMm", DEFAULT_EDGE_MARGIN_MM)))


@dataclass
class PanelTransform:
    """Passaggio presa → pannello (``panelTransform`` di ``params.json``)."""

    origin: np.ndarray
    frame: PanelFrame

    @staticmethod
    def from_json(data: dict | None) -> "PanelTransform":
        data = data or {}
        origin = np.asarray((data.get("originMm") or [0, 0])[:2], dtype=np.float64)
        surface = np.asarray(data.get("surface") or [0, 0, 0, 0, 0, 0], dtype=np.float64)
        return PanelTransform(origin, PanelFrame(surface))

    def to_panel(self, points: np.ndarray) -> np.ndarray:
        return self.frame.hold_to_panel(points, self.origin)

    def normals_to_panel(self, normals: np.ndarray, points: np.ndarray) -> np.ndarray:
        return self.frame.hold_normals_to_panel(normals, points, self.origin)

    def to_hold(self, points: np.ndarray) -> np.ndarray:
        x = points[:, 0] - self.origin[0]
        y = points[:, 1] - self.origin[1]
        return np.stack([x, y, points[:, 2] - self.frame.surface_at(points[:, 0], points[:, 1])], axis=1)


@dataclass
class ShapeResult:
    """Esito di una forma: riferimento sul piano, regione, superficie, punti per la Poisson, metriche."""

    index: int
    params: PhotoShapeParams
    center: np.ndarray
    e1: np.ndarray
    e2: np.ndarray
    normal: np.ndarray
    lo: np.ndarray
    region: np.ndarray
    height: np.ndarray
    points: np.ndarray = field(default_factory=lambda: np.zeros((0, 3)))
    normals: np.ndarray = field(default_factory=lambda: np.zeros((0, 3)))
    metrics: dict = field(default_factory=dict)

    def local(self, points: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        d = np.asarray(points, dtype=np.float64) - self.center
        return d @ self.e1, d @ self.e2, d @ self.normal

    def cells(self, u: np.ndarray, v: np.ndarray, mask: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        i = np.floor((u - self.lo[0]) / GRID_MM).astype(np.int64)
        j = np.floor((v - self.lo[1]) / GRID_MM).astype(np.int64)
        inside = (i >= 0) & (j >= 0) & (i < mask.shape[0]) & (j < mask.shape[1])
        result = np.zeros(len(u), dtype=bool)
        result[inside] = mask[i[inside], j[inside]]
        offset = np.zeros(len(u))
        offset[inside] = np.nan_to_num(self.height[i[inside], j[inside]])
        return result, offset

    def to_discard(self, points: np.ndarray, normals: np.ndarray | None) -> np.ndarray:
        """Punti della nuvola da sostituire: sopra la regione (allargata di una cella), nella fascia attorno alla
        superficie, non rivolti dal lato opposto (l'altra faccia di una parte sottile resta)."""
        u, v, w = self.local(points)
        grown = ndimage.binary_dilation(self.region, iterations=1)
        inside, h = self.cells(u, v, grown)
        offset = w - h
        result = inside & (offset > -DISCARD_INSIDE_MM) & (offset < DISCARD_OUTSIDE_MM)
        if normals is not None:
            result &= normals @ self.normal > -0.3
        return result

    def marks(self, vertices: np.ndarray) -> np.ndarray:
        """Vertici della mesh finale sopra la superficie della forma."""
        u, v, w = self.local(vertices)
        inside, h = self.cells(u, v, self.region)
        return inside & (np.abs(w - h) <= MARK_DISTANCE_MM)

    def deviation(self, vertices: np.ndarray, mask: np.ndarray) -> np.ndarray:
        u, v, w = self.local(vertices[mask])
        _, h = self.cells(u, v, self.region)
        return w - h


def _orthonormal_frame(normal: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    helper = np.array([1.0, 0.0, 0.0]) if abs(normal[0]) < 0.9 else np.array([0.0, 1.0, 0.0])
    e1 = np.cross(normal, helper)
    e1 /= np.linalg.norm(e1)
    return e1, np.cross(normal, e1)


def fit_plane(points: np.ndarray, rng: np.random.Generator, threshold: float = RANSAC_THRESHOLD_MM,
              weights: np.ndarray | None = None, iterations: int = 600) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Piano robusto: RANSAC con ipotesi estratte secondo i pesi e punteggio = somma dei pesi degli inlier, poi minimi
    quadrati pesati iterati sugli inlier con soglia adattata al rumore. Restituisce centro, normale unitaria e maschera
    degli inlier."""
    points = np.asarray(points, dtype=np.float64)
    if len(points) < 3:
        raise ValueError("piano non determinabile: meno di 3 punti")
    weights = np.ones(len(points)) if weights is None else np.asarray(weights, dtype=np.float64)
    probability = weights / weights.sum()
    best_score, best = -1.0, None
    for _ in range(iterations):
        sample = points[rng.choice(len(points), 3, replace=False, p=probability)]
        normal = np.cross(sample[1] - sample[0], sample[2] - sample[0])
        length = np.linalg.norm(normal)
        if length < 1e-9:
            continue
        normal /= length
        score = float(weights[np.abs((points - sample[0]) @ normal) < threshold].sum())
        if score > best_score:
            best_score, best = score, (sample[0], normal)
    if best is None:
        raise ValueError("piano non determinabile: punti degeneri")
    origin, normal = best
    inliers = np.abs((points - origin) @ normal) < threshold
    for _ in range(4):
        if inliers.sum() < 3:
            break
        w = weights[inliers]
        chosen = points[inliers]
        center = (chosen * w[:, None]).sum(axis=0) / w.sum()
        centered = (chosen - center) * np.sqrt(w)[:, None]
        normal = np.linalg.svd(centered, full_matrices=False)[2][2]
        residual = (points - center) @ normal
        spread = 1.4826 * float(np.median(np.abs(residual[inliers])))
        inliers = np.abs(residual) <= max(threshold, 2.5 * spread)
        origin = center
    return origin, normal / np.linalg.norm(normal), inliers


def contour_samples(polygon: np.ndarray, spacing_px: float, inward_px: float) -> np.ndarray:
    """Punti lungo il contorno ogni ``spacing_px``, spostati verso l'interno di ``inward_px`` (restano solo quelli
    ancora dentro il poligono)."""
    polygon = np.asarray(polygon, dtype=np.float64)
    nxt = np.roll(polygon, -1, axis=0)
    signed_area = 0.5 * float(np.sum(polygon[:, 0] * nxt[:, 1] - nxt[:, 0] * polygon[:, 1]))
    samples = []
    for a, b in zip(polygon, nxt):
        edge = b - a
        length = float(np.linalg.norm(edge))
        if length < 1e-9:
            continue
        inward = np.sign(signed_area) * np.array([-edge[1], edge[0]]) / length
        count = max(1, int(np.ceil(length / spacing_px)))
        t = (np.arange(count) + 0.5) / count
        samples.append(a + t[:, None] * edge + inward * inward_px)
    if not samples:
        return np.zeros((0, 2))
    points = np.concatenate(samples)
    return points[points_in_polygon(points, polygon)]


def _visible_mask(camera: Camera, uv: np.ndarray, depth: np.ndarray, front: np.ndarray, bin_px: float,
                  lo: np.ndarray, shape: tuple[int, int]) -> tuple[np.ndarray, np.ndarray]:
    """Punti visibili (z-buffer a celle con i buchi chiusi) e profondità minima per cella."""
    cells = np.floor((uv - lo) / bin_px).astype(np.int64)
    ok = front & (depth > 1) & (cells[:, 0] >= 0) & (cells[:, 1] >= 0) & (cells[:, 0] < shape[1]) & (cells[:, 1] < shape[0])
    zbuffer = np.full(shape, np.inf)
    np.minimum.at(zbuffer, (cells[ok, 1], cells[ok, 0]), depth[ok])
    closed = ndimage.grey_erosion(zbuffer, size=(3, 3))
    visible = np.zeros(len(uv), dtype=bool)
    visible[ok] = depth[ok] <= closed[cells[ok, 1], cells[ok, 0]] + VISIBLE_TOLERANCE_MM
    return visible, closed


def _grid_laplacian(domain: np.ndarray):
    return glossyfill._laplacian(domain)


def _smooth_surface(region: np.ndarray, ring_values: np.ndarray, data_values: np.ndarray, data_weight: float = 1.0) -> np.ndarray:
    """Superficie a curvatura minima sulla regione: bordo (``ring_values`` finiti) fisso, dati interni
    (``data_values`` finiti) come attrazione con peso ``data_weight``. NaN fuori dalla regione."""
    known = np.isfinite(ring_values) & ~region
    domain = region | known
    laplacian, index = _grid_laplacian(domain)
    operator = (laplacian.T @ laplacian).tocsr()
    unknown_ids = index[region]
    known_ids = index[known]
    a = operator[unknown_ids][:, unknown_ids]
    b = -operator[unknown_ids][:, known_ids] @ ring_values[known] if len(known_ids) else np.zeros(len(unknown_ids))
    data = np.isfinite(data_values[region])
    weights = np.where(data, data_weight, 0.0)
    if not known.any() and not data.any():
        return np.where(region, 0.0, np.nan)
    if not known.any():
        weights = weights + 1e-6  # senza bordo: i dati interni da soli fissano la superficie
    a = a + diags(weights)
    b = b + weights * np.nan_to_num(data_values[region])
    field_out = np.full(region.shape, np.nan)
    field_out[region] = spsolve(a.tocsc(), b)
    return field_out


def build_shape(index: int, params: PhotoShapeParams, transform: PanelTransform, vertices: np.ndarray, faces: np.ndarray,
                scanned_points: np.ndarray, scanned_normals: np.ndarray, cut_height_mm: float,
                rng: np.random.Generator) -> ShapeResult | None:
    """Calcola regione e superficie di una forma; ``None`` (con metriche nel ``ShapeResult`` vuoto) se non
    applicabile. Restituisce sempre un risultato: ``metrics["applied"]`` dice se va usato."""
    camera = params.camera
    polygon = params.contour
    metrics: dict = {"id": params.id, "shape": params.shape, "applied": False, "warnings": []}
    empty = ShapeResult(index, params, np.zeros(3), np.array([1.0, 0, 0]), np.array([0, 1.0, 0]), np.array([0, 0, 1.0]),
                        np.zeros(2), np.zeros((1, 1), bool), np.full((1, 1), np.nan), metrics=metrics)

    # Dati buoni: baricentri dei triangoli con spigolo corto, con la loro normale.
    good, _ = glossyfill.good_triangles(vertices, faces)
    good_faces = faces[good]
    good_points = vertices[good_faces].mean(axis=1)
    raw_normals = meshutil.face_normals_raw(vertices, good_faces)
    length = np.linalg.norm(raw_normals, axis=1)
    good_normals = raw_normals / np.where(length > 0, length, 1.0)[:, None]

    # Proiezione di tutti i dati e dei dati buoni.
    all_panel = transform.to_panel(scanned_points)
    all_uv, all_depth = camera.project(all_panel)
    all_dir = camera.center[None, :] - all_panel
    all_dir /= np.linalg.norm(all_dir, axis=1, keepdims=True)
    all_front = np.einsum("ij,ij->i", transform.normals_to_panel(scanned_normals, scanned_points), all_dir) > 0.05
    good_panel = transform.to_panel(good_points)
    good_uv, good_depth = camera.project(good_panel)
    good_dir = camera.center[None, :] - good_panel
    good_dir /= np.linalg.norm(good_dir, axis=1, keepdims=True)
    good_cos = np.einsum("ij,ij->i", transform.normals_to_panel(good_normals, good_points), good_dir)

    inside_any = points_in_polygon(all_uv, polygon) & (all_depth > 1)
    depth_reference = float(np.median(all_depth[inside_any])) if inside_any.any() else float(np.median(all_depth[all_depth > 1]))
    mm_per_px = depth_reference / camera.fx
    bin_px = max(1.0, BIN_MM / mm_per_px)
    ring_px = RING_MM / mm_per_px
    lo_px = polygon.min(axis=0) - ring_px - 4 * bin_px
    hi_px = polygon.max(axis=0) + ring_px + 4 * bin_px
    zshape = (int(np.ceil((hi_px[1] - lo_px[1]) / bin_px)) + 1, int(np.ceil((hi_px[0] - lo_px[0]) / bin_px)) + 1)
    all_visible, zbuffer = _visible_mask(camera, all_uv, all_depth, all_front, bin_px, lo_px, zshape)
    good_cells = np.floor((good_uv - lo_px) / bin_px).astype(np.int64)
    good_ok = (good_cells[:, 0] >= 0) & (good_cells[:, 1] >= 0) & (good_cells[:, 0] < zshape[1]) & (good_cells[:, 1] < zshape[0])
    good_visible = np.zeros(len(good_points), dtype=bool)
    good_visible[good_ok] = good_depth[good_ok] <= zbuffer[good_cells[good_ok, 1], good_cells[good_ok, 0]] + VISIBLE_TOLERANCE_MM
    good_visible &= (good_cos > 0.2) & (good_depth > 1)

    # Candidati: dentro il contorno e nella fascia attorno (distanza dal poligono in pixel, da una maschera fine).
    near_box = (good_uv[:, 0] > lo_px[0]) & (good_uv[:, 1] > lo_px[1]) & (good_uv[:, 0] < hi_px[0]) & (good_uv[:, 1] < hi_px[1]) & good_visible
    candidate_ids = np.nonzero(near_box)[0]
    step = max(1.0, bin_px / 2)
    mask_shape = (int(np.ceil((hi_px[1] - lo_px[1]) / step)) + 1, int(np.ceil((hi_px[0] - lo_px[0]) / step)) + 1)
    inside_mask = polygon_mask((polygon - lo_px) / step - 0.5, mask_shape)
    outside_distance = ndimage.distance_transform_edt(~inside_mask) * step
    ci = np.clip(np.floor((good_uv[candidate_ids] - lo_px) / step).astype(np.int64), 0, [mask_shape[1] - 1, mask_shape[0] - 1])
    inside_flag = points_in_polygon(good_uv[candidate_ids], polygon)
    ring_flag = ~inside_flag & (outside_distance[ci[:, 1], ci[:, 0]] <= ring_px)
    inside_ids = candidate_ids[inside_flag]
    ring_ids = candidate_ids[ring_flag]
    metrics["goodPointsInside"] = int(len(inside_ids))
    metrics["goodPointsRing"] = int(len(ring_ids))
    # Interno: dati buoni dentro il contorno ad almeno RIM_OFFSET_MM dal bordo (vicino al bordo possono essere già
    # sulla faccia accanto, se il contorno sborda un poco).
    inside_distance = ndimage.distance_transform_edt(inside_mask) * step
    cid = np.clip(np.floor((good_uv[inside_ids] - lo_px) / step).astype(np.int64), 0, [mask_shape[1] - 1, mask_shape[0] - 1])
    interior_ids = inside_ids[inside_distance[cid[:, 1], cid[:, 0]] >= RIM_OFFSET_MM / mm_per_px]
    # Bordo: lungo il contorno, poco all'interno, il punto visto dalla foto sui dati buoni (z-buffer dei soli dati buoni).
    # Se il contorno segue gli spigoli della faccia questi punti stanno sulla faccia anche quando l'interno è lucido e
    # senza dati affidabili.
    good_zbuffer = np.full(zshape, np.inf)
    gv = good_visible & good_ok
    np.minimum.at(good_zbuffer, (good_cells[gv, 1], good_cells[gv, 0]), good_depth[gv])
    good_zbuffer = ndimage.grey_erosion(good_zbuffer, size=(3, 3))
    rim_uv = contour_samples(polygon, 1.0 / mm_per_px, RIM_OFFSET_MM / mm_per_px)
    rim_points = np.zeros((0, 3))
    if len(rim_uv):
        rim_cells = np.floor((rim_uv - lo_px) / bin_px).astype(np.int64)
        ok_rim = (rim_cells[:, 0] >= 0) & (rim_cells[:, 1] >= 0) & (rim_cells[:, 0] < zshape[1]) & (rim_cells[:, 1] < zshape[0])
        rim_depth = np.full(len(rim_uv), np.inf)
        rim_depth[ok_rim] = good_zbuffer[rim_cells[ok_rim, 1], rim_cells[ok_rim, 0]]
        finite = np.isfinite(rim_depth)
        if finite.any():
            origin_c, directions = camera.rays(rim_uv[finite])
            along = directions @ camera.rotation[2]
            rim_points = transform.to_hold(origin_c[None, :] + (rim_depth[finite] / along)[:, None] * directions)
    metrics["rimPoints"] = int(len(rim_points))
    metrics["interiorGoodPoints"] = int(len(interior_ids))
    if len(interior_ids) + len(rim_points) < MIN_GOOD_POINTS:
        metrics["message"] = (f"dati buoni insufficienti sotto il contorno ({len(interior_ids)} all'interno, {len(rim_points)} lungo il bordo): "
                              "forma non applicata")
        metrics["warnings"].append(metrics["message"])
        return empty
    fit_points = np.concatenate([good_points[interior_ids], rim_points])
    weights = np.concatenate([
        np.full(len(interior_ids), (0.5 if len(rim_points) else 1.0) / max(1, len(interior_ids))),
        np.full(len(rim_points), (0.5 if len(interior_ids) else 1.0) / max(1, len(rim_points))),
    ])
    fit_ids = np.concatenate([inside_ids, ring_ids])
    center, normal, fit_inliers = fit_plane(fit_points, rng, weights=weights)
    fit_residual = (fit_points - center) @ normal
    inliers = np.abs((good_points[fit_ids] - center) @ normal) <= max(RANSAC_THRESHOLD_MM, float(np.abs(fit_residual[fit_inliers]).max()) if fit_inliers.any() else RANSAC_THRESHOLD_MM)
    # Normale verso la camera (la faccia è vista dalla foto).
    camera_local = transform.to_hold(camera.center[None, :])[0]
    if (camera_local - center) @ normal < 0:
        normal = -normal
    e1, e2 = _orthonormal_frame(normal)

    # Riferimento sul piano: estensione dai raggi del contorno (approssimazione lineare della superficie del pannello).
    plane_panel = transform.to_panel(np.stack([center, center + 10 * e1, center + 10 * e2]))
    panel_normal = np.cross(plane_panel[1] - plane_panel[0], plane_panel[2] - plane_panel[0])
    panel_normal /= np.linalg.norm(panel_normal)
    origin, directions = camera.rays(polygon)
    denominator = directions @ panel_normal
    with np.errstate(divide="ignore", invalid="ignore"):
        distance = ((plane_panel[0] - origin) @ panel_normal) / denominator
    usable = np.isfinite(distance) & (distance > 0)
    if usable.sum() < 3:
        metrics["message"] = "il contorno, riportato sul piano adattato, non lo interseca: forma non applicata"
        metrics["warnings"].append(metrics["message"])
        return empty
    hits_local = transform.to_hold(origin[None, :] + distance[usable, None] * directions[usable])
    hu, hv = (hits_local - center) @ e1, (hits_local - center) @ e2
    lo = np.array([hu.min(), hv.min()]) - 5.0
    hi = np.array([hu.max(), hv.max()]) + 5.0
    span = hi - lo
    if np.any(span > 600):
        metrics["message"] = "il contorno riportato sul piano è troppo esteso (piano quasi parallelo alla vista): forma non applicata"
        metrics["warnings"].append(metrics["message"])
        return empty
    shape = (int(np.ceil(span[0] / GRID_MM)) + 1, int(np.ceil(span[1] / GRID_MM)) + 1)
    gu, gv = np.meshgrid(lo[0] + (np.arange(shape[0]) + 0.5) * GRID_MM, lo[1] + (np.arange(shape[1]) + 0.5) * GRID_MM, indexing="ij")
    nodes = center + gu.ravel()[:, None] * e1 + gv.ravel()[:, None] * e2
    node_panel = transform.to_panel(nodes)
    node_uv, node_depth = camera.project(node_panel)
    region0 = (points_in_polygon(node_uv, polygon) & (node_depth > 1)).reshape(shape)

    # Nodi fuori dalla faccia: la foto vede lì dati molto più lontani del piano (il contorno sborda oltre lo spigolo).
    node_cells = np.floor((node_uv - lo_px) / bin_px).astype(np.int64)
    in_buffer = (node_cells[:, 0] >= 0) & (node_cells[:, 1] >= 0) & (node_cells[:, 0] < zshape[1]) & (node_cells[:, 1] < zshape[0])
    seen = np.full(len(nodes), np.inf)
    seen[in_buffer] = zbuffer[node_cells[in_buffer, 1], node_cells[in_buffer, 0]]
    behind = (np.isfinite(seen) & (seen > node_depth + BEHIND_TOLERANCE_MM)).reshape(shape)
    below_cut = (nodes[:, 2] < cut_height_mm + 0.5).reshape(shape)
    region = region0 & ~behind & ~below_cut
    labels, count = ndimage.label(region)
    if count:
        sizes = np.bincount(labels.ravel())[1:]
        keep = np.concatenate([[False], sizes >= 0.1 * sizes.max()])
        region = keep[labels]
    region = ndimage.binary_fill_holes(region)
    margin_cells = int(round(max(0.0, params.edge_margin_mm) / GRID_MM))
    if margin_cells:
        region = ndimage.binary_erosion(region, iterations=margin_cells, border_value=0)
    if region.sum() < 20:
        metrics["message"] = "la regione riportata sul piano è vuota o troppo piccola: forma non applicata"
        metrics["warnings"].append(metrics["message"])
        return empty
    metrics["excludedOutsideFaceMm2"] = round(float((region0 & behind & ~region).sum() * GRID_MM * GRID_MM), 1)
    excluded_fraction = float((region0 & ~region).sum() / max(1, region0.sum()))
    metrics["excludedFraction"] = round(excluded_fraction, 4)
    if excluded_fraction > 0.4:
        metrics["warnings"].append(
            f"il {excluded_fraction * 100:.0f}% del contorno, riportato sul piano adattato, cade fuori dalla presa: "
            "il piano trovato forse non è quello della faccia tracciata, controlla il contorno")

    # Dati buoni nella regione (allargata della fascia) per la superficie e le misure.
    data_ids = fit_ids
    du = (good_points[data_ids] - center) @ e1
    dv = (good_points[data_ids] - center) @ e2
    dw = (good_points[data_ids] - center) @ normal
    di = np.floor((du - lo[0]) / GRID_MM).astype(np.int64)
    dj = np.floor((dv - lo[1]) / GRID_MM).astype(np.int64)
    in_grid = (di >= 0) & (dj >= 0) & (di < shape[0]) & (dj < shape[1])
    in_region = np.zeros(len(data_ids), dtype=bool)
    in_region[in_grid] = region[di[in_grid], dj[in_grid]]

    if params.shape == "piana":
        height = np.where(region, 0.0, np.nan)
    else:
        ring_cells = ndimage.binary_dilation(region, iterations=int(round(RING_MM / GRID_MM))) & ~region
        close_band = np.abs(dw) < 15.0
        ring_values = np.full(shape, -np.inf)
        use_ring = in_grid & close_band & inliers
        np.maximum.at(ring_values, (di[use_ring], dj[use_ring]), dw[use_ring])
        ring_values = np.where(ring_cells & np.isfinite(ring_values), ring_values, np.nan)
        sums = np.zeros(shape)
        counts = np.zeros(shape)
        use_data = in_grid & in_region & close_band
        np.add.at(sums, (di[use_data], dj[use_data]), dw[use_data])
        np.add.at(counts, (di[use_data], dj[use_data]), 1)
        data_values = np.where(counts > 0, sums / np.maximum(counts, 1), np.nan)
        if not np.isfinite(ring_values).any():
            ring_values = np.where(ring_cells, 0.0, np.nan)
            metrics["warnings"].append("nessun dato buono sul bordo della regione: bordo sul piano adattato")
        height = _smooth_surface(region, ring_values, data_values)
        # Seconda passata robusta: via i dati interni lontani dalla prima superficie.
        residual = np.where(np.isfinite(data_values), data_values - height, np.nan)
        if np.isfinite(residual).sum() > 10:
            spread = 1.4826 * float(np.nanmedian(np.abs(residual)))
            data_values = np.where(np.abs(residual) <= max(1.0, 3 * spread), data_values, np.nan)
            height = _smooth_surface(region, ring_values, data_values)

    result = ShapeResult(index, params, center, e1, e2, normal, lo, region, height, metrics=metrics)

    # Scarti dei dati buoni dalla superficie: inlier (adattamento) e tutti quelli dentro la regione.
    _, h_data = result.cells(du, dv, region)
    residual_all = dw - h_data
    inside_residual = residual_all[in_region]
    fu, fv, fw = result.local(fit_points)
    _, fh = result.cells(fu, fv, ndimage.binary_dilation(region, iterations=int(round(RING_MM / GRID_MM)) + 4))
    fit_surface_residual = fw - fh
    region_good_cells = np.zeros(shape, dtype=bool)
    close = in_region & (np.abs(residual_all) <= MARK_DISTANCE_MM)
    region_good_cells[di[close], dj[close]] = True
    coverage_cells = ndimage.binary_dilation(region_good_cells, iterations=1) & region
    gradient_u, gradient_v = np.gradient(np.nan_to_num(height), GRID_MM)
    slope = np.sqrt(1 + gradient_u ** 2 + gradient_v ** 2)
    area = float((slope * region).sum() * GRID_MM * GRID_MM)
    metrics.update({
        "applied": True,
        "areaMm2": round(area, 1),
        "goodPoints": int(in_region.sum()),
        "goodDataFraction": round(float(coverage_cells.sum() / region.sum()), 4),
        "fitInlierFraction": round(float(fit_inliers.mean()), 4),
        "fitRimInlierFraction": round(float(fit_inliers[len(interior_ids):].mean()), 4) if len(rim_points) else None,
        "fitInteriorInlierFraction": round(float(fit_inliers[:len(interior_ids)].mean()), 4) if len(interior_ids) else None,
        "fitRmsMm": round(float(np.sqrt(np.mean(fit_surface_residual[fit_inliers] ** 2))), 4) if fit_inliers.any() else None,
        "fitMaxMm": round(float(np.abs(fit_surface_residual[fit_inliers]).max()), 4) if fit_inliers.any() else None,
        "insideRmsMm": round(float(np.sqrt(np.mean(inside_residual ** 2))), 4) if len(inside_residual) else None,
        "insideP95Mm": round(float(np.percentile(np.abs(inside_residual), 95)), 4) if len(inside_residual) else None,
        "normal": [round(float(v), 5) for v in normal],
        "tiltDeg": round(float(np.degrees(np.arccos(np.clip(abs(normal[2]), 0, 1)))), 2),
        "viewCos": round(float(np.clip(-(camera.rotation[2] @ transform.normals_to_panel(normal[None, :], center[None, :])[0]), -1, 1)), 4),
        "mmPerPx": round(mm_per_px, 5),
    })
    if metrics["goodPoints"] < FEW_GOOD_POINTS or metrics["goodDataFraction"] < FEW_GOOD_FRACTION:
        metrics["warnings"].append(
            f"dati buoni scarsi nella regione ({metrics['goodPoints']} punti, {metrics['goodDataFraction'] * 100:.0f}% dell'area): "
            "la superficie è poco vincolata, controllala".replace(".", ","))
    if metrics["fitRmsMm"] is not None and metrics["fitRmsMm"] > HIGH_RMS_MM:
        metrics["warnings"].append(
            f"i dati buoni si scostano molto dalla superficie (rms {metrics['fitRmsMm']:.2f} mm): forse il contorno include più facce"
            .replace(".", ","))

    # Punti della superficie per la Poisson, con la normale.
    ri, rj = np.nonzero(region)
    u = lo[0] + (ri + 0.5) * GRID_MM
    v = lo[1] + (rj + 0.5) * GRID_MM
    h = height[ri, rj]
    points = center + u[:, None] * e1 + v[:, None] * e2 + h[:, None] * normal
    gu_cell = gradient_u[ri, rj]
    gv_cell = gradient_v[ri, rj]
    point_normals = normal[None, :] - gu_cell[:, None] * e1 - gv_cell[:, None] * e2
    point_normals /= np.linalg.norm(point_normals, axis=1, keepdims=True)
    above = points[:, 2] >= 0
    result.points, result.normals = points[above], point_normals[above]
    metrics["addedPoints"] = int(above.sum())
    return result


def apply_photo_shapes(shapes: list[PhotoShapeParams], transform: PanelTransform, vertices: np.ndarray, faces: np.ndarray,
                       scanned_points: np.ndarray, scanned_normals: np.ndarray, cut_height_mm: float) -> list[ShapeResult]:
    """Calcola tutte le forme (nell'ordine: in caso di sovrapposizione l'ultima prevale)."""
    rng = np.random.default_rng(2024)
    results = []
    for index, params in enumerate(shapes, start=1):
        try:
            results.append(build_shape(index, params, transform, vertices, faces, scanned_points, scanned_normals, cut_height_mm, rng))
        except (ValueError, np.linalg.LinAlgError) as error:
            metrics = {"id": params.id, "shape": params.shape, "applied": False, "message": f"forma non applicata: {error}",
                       "warnings": [f"forma non applicata: {error}"]}
            results.append(ShapeResult(index, params, np.zeros(3), np.array([1.0, 0, 0]), np.array([0, 1.0, 0]), np.array([0, 0, 1.0]),
                                       np.zeros(2), np.zeros((1, 1), bool), np.full((1, 1), np.nan), metrics=metrics))
    return results
