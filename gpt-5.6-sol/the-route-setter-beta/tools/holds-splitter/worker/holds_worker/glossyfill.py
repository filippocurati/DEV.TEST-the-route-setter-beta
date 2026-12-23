"""Zona lucida ricostruita come superficie tesa (passo facoltativo della ricostruzione).

Dove la fotogrammetria fallisce (superfici lucide) la scansione ha buchi grandi e isole di dati a quote incoerenti.
La Poisson schermata rispetta ogni isola e raccorda il resto: ne escono bozzi e bolle. Questo passo, sulla pianta
della presa vista dall'alto (campo di quote):

1. individua le celle "inaffidabili": copertura locale bassa di triangoli buoni (piccoli) dentro l'impronta della
   presa (buchi e isole sparse); tiene solo le zone abbastanza grandi e coperte almeno in parte da dati scadenti
   (triangoli grandi, isole): i buchi senza alcun dato restano alla Poisson;
2. classifica le isole di dati staccate dalle facce ben scansionate (anche per salto di quota) e le scarta o le tiene
   secondo l'opzione;
3. calcola la quota della zona interpolandola dal bordo affidabile (membrana o curvatura minima);
4. restituisce i punti con normale campionati sulla superficie, da dare alla Poisson al posto dei dati scartati
   (quelli della zona e quelli scadenti attorno).

Funziona solo per zone viste dall'alto: le zone che non si possono rappresentare come campo di quote
(bordo rivolto in basso, cioè sottosquadri) vengono lasciate alla Poisson.
"""

from __future__ import annotations

import warnings
from dataclasses import dataclass, field

import numpy as np
from scipy import ndimage
from scipy.sparse import coo_matrix, csr_matrix
from scipy.sparse.csgraph import connected_components
from scipy.sparse.linalg import spsolve

from holds_worker import meshutil

GRID_MM = 1.0
"""Lato della cella del raster in pianta."""

GOOD_EDGE_FACTOR = 4.0
"""Un triangolo conta come dato affidabile se il suo spigolo più lungo non supera questo multiplo della mediana."""

ISLAND_MODES = ("discard", "coherent", "keep")
SURFACE_MODES = ("membrane", "biharmonic")

ANCHOR_AREA_FRACTION = 0.25
"""Una parte affidabile è "faccia" (non isola) se tocca il bordo dell'impronta o se ha almeno questa frazione
dell'area della parte affidabile più grande."""

ANCHOR_MAX_STEP_MM = 3.0
"""Salto di quota massimo tra celle vicine (per mm di passo) perché appartengano alla stessa parte affidabile:
pendenze fino a circa 70° restano connesse, i gradini netti no."""

LOCAL_FIT_RADIUS_MM = 10.0
"""Raggio dei dati attorno a un'isola per il piano robusto della prova di coerenza."""

LOCAL_FIT_MIN_CELLS = 15
"""Celle con dati minime attorno a un'isola per fidarsi del piano robusto."""

MIN_SCANNED_FRACTION = 0.3
"""Frazione minima della zona coperta da dati qualsiasi (anche scadenti) perché sia trattata come zona lucida."""

COHERENT_MAX_ROUNDS = 12
"""Passi massimi della scelta delle isole coerenti."""

DOWNWARD_BORDER_LIMIT = 0.3
"""Oltre questa frazione di punti del bordo con normale rivolta in basso la zona non è un campo di quote."""

FILLED_BELOW_MM = 2.0
"""Un vertice della mesh finale è "sopra la zona riempita" se sta in una cella della zona e non più di tanto
sotto la superficie tesa."""


@dataclass
class GlossyFillParams:
    """Parametri dell'oggetto ``glossyFill`` di ``params.json``."""

    enabled: bool = False
    coverage_window_mm: float = 5.0
    coverage_threshold: float = 0.5
    islands: str = "coherent"
    min_area_mm2: float = 50.0
    island_tolerance_mm: float = 1.0
    surface: str = "membrane"

    @staticmethod
    def from_json(data: dict | None) -> "GlossyFillParams":
        """Oggetto assente o ``null``: passo spento. Oggetto presente senza ``enabled``: acceso.
        Valori non validi: predefiniti."""
        params = GlossyFillParams()
        if not isinstance(data, dict):
            return params
        params.enabled = bool(data.get("enabled", True))
        params.coverage_window_mm = max(GRID_MM * 3, float(data.get("coverageWindowMm", params.coverage_window_mm)))
        params.coverage_threshold = min(1.0, max(0.0, float(data.get("coverageThreshold", params.coverage_threshold))))
        islands = data.get("islands", params.islands)
        params.islands = islands if islands in ISLAND_MODES else params.islands
        params.min_area_mm2 = max(0.0, float(data.get("minAreaMm2", params.min_area_mm2)))
        params.island_tolerance_mm = max(0.0, float(data.get("islandToleranceMm", params.island_tolerance_mm)))
        surface = data.get("surface", params.surface)
        params.surface = surface if surface in SURFACE_MODES else params.surface
        return params

    def to_json(self) -> dict:
        return {
            "enabled": self.enabled,
            "coverageWindowMm": self.coverage_window_mm,
            "coverageThreshold": self.coverage_threshold,
            "islands": self.islands,
            "minAreaMm2": self.min_area_mm2,
            "islandToleranceMm": self.island_tolerance_mm,
            "surface": self.surface,
        }


@dataclass
class GlossyFillResult:
    """Esito del passo: raster della zona e della superficie tesa, punti da aggiungere, metriche."""

    origin: np.ndarray
    zone: np.ndarray
    height: np.ndarray
    points: np.ndarray
    normals: np.ndarray
    metrics: dict = field(default_factory=dict)
    masks: dict = field(default_factory=dict)
    """Raster intermedi (impronta, celle poco coperte, facce, isole...), per la diagnostica."""

    def cells(self, xy: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        """Indici di cella dei punti e maschera dei punti che cadono nel raster."""
        ij = np.floor((xy - self.origin) / GRID_MM).astype(np.int64)
        inside = (ij[:, 0] >= 0) & (ij[:, 0] < self.zone.shape[0]) & (ij[:, 1] >= 0) & (ij[:, 1] < self.zone.shape[1])
        ij[~inside] = 0
        return ij[:, 0], ij[:, 1], inside

    def in_zone(self, xy: np.ndarray) -> np.ndarray:
        i, j, inside = self.cells(xy)
        return inside & self.zone[i, j]

    def to_discard(self, xy: np.ndarray) -> np.ndarray:
        """Punti da togliere dalla nuvola: nella zona, e attorno alla zona dove ci sono solo dati scadenti."""
        i, j, inside = self.cells(xy)
        return inside & self.masks["discard"][i, j]

    def filled_vertices(self, vertices: np.ndarray) -> np.ndarray:
        """Vertici sopra la zona riempita: nella zona e non più di ``FILLED_BELOW_MM`` sotto la superficie tesa."""
        i, j, inside = self.cells(vertices[:, :2])
        inside &= self.zone[i, j]
        return inside & (vertices[:, 2] >= self.height[i, j] - FILLED_BELOW_MM)


def _disk(radius_cells: int) -> np.ndarray:
    r = max(1, int(radius_cells))
    y, x = np.ogrid[-r:r + 1, -r:r + 1]
    return x * x + y * y <= r * r


def _laplacian(domain: np.ndarray) -> tuple[csr_matrix, np.ndarray]:
    """Laplaciano del grafo a 4 vicini sulle celle del dominio (Neumann sul bordo del dominio).
    Restituisce la matrice (diagonale positiva) e la numerazione delle celle (−1 fuori dal dominio)."""
    index = -np.ones(domain.shape, dtype=np.int64)
    count = int(domain.sum())
    index[domain] = np.arange(count)
    rows, cols = [], []
    for di, dj in ((1, 0), (0, 1)):
        a = index[: domain.shape[0] - di, : domain.shape[1] - dj]
        b = index[di:, dj:]
        both = (a >= 0) & (b >= 0)
        rows += [a[both], b[both]]
        cols += [b[both], a[both]]
    rows = np.concatenate(rows) if rows else np.zeros(0, dtype=np.int64)
    cols = np.concatenate(cols) if cols else np.zeros(0, dtype=np.int64)
    adjacency = coo_matrix((np.ones(len(rows)), (rows, cols)), shape=(count, count)).tocsr()
    degree = np.asarray(adjacency.sum(axis=1)).ravel()
    laplacian = (coo_matrix((degree, (np.arange(count), np.arange(count))), shape=(count, count)) - adjacency).tocsr()
    return laplacian, index


def solve_tense_surface(known: np.ndarray, values: np.ndarray, unknown: np.ndarray, surface: str) -> np.ndarray:
    """Quote delle celle ``unknown`` interpolate dalle celle ``known`` (valori in ``values``).

    ``membrane``: equazione di Laplace (superficie armonica, la "membrana tesa": sul bordo dritto tra due creste
    dà la rigata che le unisce). ``biharmonic``: curvatura minima (prosegue anche la pendenza del bordo).
    Le celle che non sono né note né incognite fanno da bordo libero. Restituisce il campo intero (NaN altrove)."""
    domain = known | unknown
    laplacian, index = _laplacian(domain)
    operator = laplacian @ laplacian if surface == "biharmonic" else laplacian
    unknown_ids = index[unknown]
    known_ids = index[known & domain]
    operator = operator.tocsr()
    a = operator[unknown_ids][:, unknown_ids]
    b = -operator[unknown_ids][:, known_ids] @ values[known & domain]
    field_out = np.full(known.shape, np.nan)
    field_out[known] = values[known]
    if len(unknown_ids):
        field_out[unknown] = spsolve(a.tocsc(), b)
    return field_out


def good_triangles(vertices: np.ndarray, faces: np.ndarray) -> tuple[np.ndarray, float]:
    """Triangoli "buoni": spigolo più lungo entro ``GOOD_EDGE_FACTOR`` volte la mediana (almeno ``GRID_MM``).

    Dove la fotogrammetria fallisce i vertici sono radi e la mesh li unisce con triangoli grandi: la copertura
    contata con quei triangoli sembrerebbe piena. Restituisce la maschera e la soglia usata."""
    longest = _longest_edges(vertices, faces)
    limit = max(GRID_MM, GOOD_EDGE_FACTOR * float(np.median(longest))) if len(longest) else GRID_MM
    return longest <= limit, limit


def _longest_edges(vertices: np.ndarray, faces: np.ndarray) -> np.ndarray:
    a, b, c = vertices[faces[:, 0]], vertices[faces[:, 1]], vertices[faces[:, 2]]
    squared = [np.einsum("ij,ij->i", d, d) for d in (b - a, c - b, a - c)]
    return np.sqrt(np.maximum.reduce(squared))


def _sample_good(vertices: np.ndarray, faces: np.ndarray, spacing: float,
                 max_normal_points: int = 1_000_000, seed: int = 11) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Punti dei triangoli buoni per il raster: i loro vertici più campioni casuali sui triangoli con spigoli più
    lunghi di ``spacing``. Restituisce anche baricentri (al più ``max_normal_points``) con la componente Z della
    normale del triangolo, per la prova dei sottosquadri. Più leggero di ``meshutil.sample_surface`` (niente
    normali per vertice): le prese grandi hanno milioni di triangoli."""
    rng = np.random.default_rng(seed)
    a, b, c = vertices[faces[:, 0]], vertices[faces[:, 1]], vertices[faces[:, 2]]
    longest = _longest_edges(vertices, faces)
    used = np.zeros(len(vertices), dtype=bool)
    used[faces.ravel()] = True
    points = [vertices[used]]
    big = np.nonzero(longest > spacing)[0]
    if len(big):
        area = 0.5 * np.linalg.norm(np.cross(b[big] - a[big], c[big] - a[big]), axis=1)
        owner = np.repeat(big, np.ceil(area / (spacing * spacing)).astype(np.int64))
        u, v = rng.random(len(owner)), rng.random(len(owner))
        flip = u + v > 1
        u[flip], v[flip] = 1 - u[flip], 1 - v[flip]
        points.append(a[owner] + u[:, None] * (b[owner] - a[owner]) + v[:, None] * (c[owner] - a[owner]))
    chosen = np.arange(len(faces))
    if len(chosen) > max_normal_points:
        chosen = rng.choice(len(faces), max_normal_points, replace=False)
    centroids = (a[chosen] + b[chosen] + c[chosen]) / 3.0
    cross = np.cross(b[chosen] - a[chosen], c[chosen] - a[chosen])
    length = np.linalg.norm(cross, axis=1)
    return np.concatenate(points), centroids, cross[:, 2] / np.where(length > 0, length, 1.0)


def glossy_fill(vertices: np.ndarray, faces: np.ndarray, scanned_points: np.ndarray, params: GlossyFillParams,
                voxel_mm: float, base_xy: np.ndarray | None = None,
                contour: list[np.ndarray] | None = None,
                footprint_exclude=None) -> GlossyFillResult | None:
    """Calcola la zona lucida e la sua superficie tesa.

    ``vertices``/``faces``: mesh scansionata sopra il taglio; ``scanned_points``: tutti i punti campionati della
    superficie; ``base_xy``: punti della base (impronta a Z = 0). Questi due servono per l'impronta in pianta.
    ``footprint_exclude`` (gomma): funzione dei centri delle celle che dice quali escono dall'impronta.
    Restituisce ``None`` se non ci sono triangoli buoni."""
    good, edge_limit = good_triangles(vertices, faces)
    if not good.any() or len(scanned_points) == 0:
        return None
    cell = GRID_MM
    points, normal_points, normal_z = _sample_good(vertices, faces[good], spacing=cell / 2)
    window = max(3, int(round(params.coverage_window_mm / cell)) | 1)
    pad = window + 2
    lo = scanned_points[:, :2].min(axis=0) - pad * cell
    hi = scanned_points[:, :2].max(axis=0) + pad * cell
    shape = tuple(int(v) for v in np.ceil((hi - lo) / cell).astype(int) + 1)
    ij = np.floor((points[:, :2] - lo) / cell).astype(np.int64)
    flat = ij[:, 0] * shape[1] + ij[:, 1]

    # Quota più alta per cella dei triangoli buoni (superficie vista dall'alto) e occupazione.
    top = np.full(shape[0] * shape[1], -np.inf)
    np.maximum.at(top, flat, points[:, 2])
    top = top.reshape(shape)
    occupied = np.isfinite(top)

    # Impronta della presa: tutti i punti (anche dei triangoli grandi), chiusa con il raggio della finestra e
    # riempita; limitata al contorno.
    radius = window // 2 + 1
    all_ij = np.floor((scanned_points[:, :2] - lo) / cell).astype(np.int64)
    any_data = np.zeros(shape, dtype=bool)
    any_data[all_ij[:, 0], all_ij[:, 1]] = True
    scanned_cells = any_data.copy()
    # La base chiude l'impronta dove un buco della scansione arriva fino al bordo della presa.
    if base_xy is not None and len(base_xy):
        base_ij = np.floor((base_xy[:, :2] - lo) / cell).astype(np.int64)
        ok = (base_ij[:, 0] >= 0) & (base_ij[:, 0] < shape[0]) & (base_ij[:, 1] >= 0) & (base_ij[:, 1] < shape[1])
        any_data[base_ij[ok, 0], base_ij[ok, 1]] = True
    footprint = ndimage.binary_fill_holes(ndimage.binary_closing(any_data, structure=_disk(radius)))
    if contour or footprint_exclude is not None:
        gx, gy = np.meshgrid(lo[0] + (np.arange(shape[0]) + 0.5) * cell, lo[1] + (np.arange(shape[1]) + 0.5) * cell, indexing="ij")
        if contour:
            footprint &= meshutil.points_in_polygons(gx, gy, contour)
        if footprint_exclude is not None:
            # La chiusura morfologica non deve riportare nell'impronta le parti tolte dalla gomma.
            footprint &= ~footprint_exclude(gx, gy)
    # Copertura normalizzata sull'impronta: la finestra a cavallo del bordo della presa non conta le celle esterne.
    weight = ndimage.uniform_filter(footprint.astype(np.float64), size=window, mode="constant")
    covered = ndimage.uniform_filter((occupied & footprint).astype(np.float64), size=window, mode="constant")
    coverage = np.where(weight > 0, covered / np.maximum(weight, 1e-9), 0.0)
    # Fuori dall'impronta (pannello tagliato, margine) non c'è zona lucida.
    low = footprint & (coverage < params.coverage_threshold)

    # Parti affidabili: facce (toccano il bordo dell'impronta o sono grandi) e isole (staccate, dentro la zona).
    reliable = footprint & ~low
    # Le parti sono connesse solo tra celle vicine con salto di quota contenuto: un'isola sprofondata (riflesso)
    # attaccata alla cresta resta un'isola, non diventa parte della faccia.
    # Le celle senza quota non collegano nulla: vengono assegnate dopo, per vicinanza.
    reliable_core = ndimage.binary_erosion(reliable, iterations=1, border_value=0) & occupied  # rompe i ponticelli
    labels, count = _label_with_step_limit(reliable_core, np.where(occupied, top, np.nan), ANCHOR_MAX_STEP_MM * cell)
    anchors_core = np.zeros(shape, dtype=bool)
    if count:
        areas = np.bincount(labels.ravel(), minlength=count + 1)[1:]
        rim = footprint & ~ndimage.binary_erosion(footprint, iterations=2, border_value=0)
        touching = np.zeros(count + 1, dtype=bool)
        touching[np.unique(labels[rim & reliable_core])] = True
        anchor_labels = touching[1:] | (areas >= ANCHOR_AREA_FRACTION * areas.max())
        anchors_core = np.concatenate([[False], anchor_labels])[labels]
    anchors = reliable & ndimage.binary_dilation(anchors_core, iterations=1)
    island_cells = reliable & ~anchors

    # Zone candidate: celle poco coperte più le isole che contengono; si tengono le zone con abbastanza area poco coperta.
    candidate = low | island_cells
    zone_labels, zone_count = ndimage.label(candidate)
    min_cells = params.min_area_mm2 / (cell * cell)
    low_area = np.bincount(zone_labels[low], minlength=zone_count + 1)
    keep_zone = low_area >= max(1.0, min_cells)
    keep_zone[0] = False

    # Campo di quote: si scartano le zone il cui bordo affidabile guarda in basso (sottosquadri).
    normal_ij = np.floor((normal_points[:, :2] - lo) / cell).astype(np.int64)
    point_ij = (normal_ij[:, 0], normal_ij[:, 1])
    ring_all = anchors & ndimage.binary_dilation(candidate, iterations=2)
    skipped_undercut = 0
    skipped_holes = 0
    if zone_count:
        nearest_zone = ndimage.grey_dilation(zone_labels * keep_zone[zone_labels], size=5)
        point_zone = nearest_zone[point_ij] * ring_all[point_ij]
        downward = np.bincount(point_zone, weights=(normal_z < 0).astype(np.float64), minlength=zone_count + 1)
        total = np.bincount(point_zone, minlength=zone_count + 1)
        for label in np.nonzero(keep_zone)[0]:
            if total[label] == 0 or downward[label] / total[label] > DOWNWARD_BORDER_LIMIT:
                keep_zone[label] = False
                skipped_undercut += 1
        # Zona lucida = dove la scansione ha prodotto dati scadenti (triangoli grandi, isole), non dove manca del
        # tutto: i buchi puri li chiude già bene la Poisson, che prosegue la curvatura (su una cupola la
        # membrana si affloscerebbe).
        zone_cells = np.bincount(zone_labels.ravel(), minlength=zone_count + 1)
        junk_cells = np.bincount(zone_labels[scanned_cells], minlength=zone_count + 1)
        for label in np.nonzero(keep_zone)[0]:
            if junk_cells[label] < MIN_SCANNED_FRACTION * zone_cells[label]:
                keep_zone[label] = False
                skipped_holes += 1
    zone_all = keep_zone[zone_labels]
    # Isole: parti affidabili con dati, non facce, dentro una zona tenuta (numerate da 1).
    islands_in_zone = reliable_core & ~anchors & zone_all
    island_ids, island_labels_flat = np.unique(labels[islands_in_zone], return_inverse=True)
    island_labels = np.zeros(shape, dtype=np.int64)
    island_labels[islands_in_zone] = island_labels_flat + 1
    island_count = int(len(island_ids))

    # Valori al bordo: quota più alta delle celle affidabili (le facce), mediana 3×3 per togliere le sbavature.
    smoothed = _nan_median3(np.where(anchors & occupied, top, np.nan))
    ring = anchors & occupied & np.isfinite(smoothed) & ndimage.binary_dilation(zone_all, iterations=3)
    # Dove la zona arriva al bordo dell'impronta la presa scende fino alla base: lì la quota è quella del taglio.
    outside = ~footprint & ndimage.binary_dilation(zone_all, iterations=1)
    base_level = float(scanned_points[:, 2].min())

    island_area = np.bincount(island_labels.ravel(), minlength=island_count + 1)[1:] * cell * cell
    kept_islands = np.zeros(island_count + 1, dtype=bool)
    island_values = np.where(islands_in_zone & occupied, top, np.nan)
    island_values = _nan_median3(island_values)
    island_known = islands_in_zone & np.isfinite(island_values)

    def solve(with_islands: np.ndarray) -> np.ndarray:
        known = ring | with_islands | outside
        values = np.where(ring, smoothed, np.where(with_islands, island_values, base_level))
        unknown = zone_all & ~with_islands
        return solve_tense_surface(known, values, unknown, params.surface)

    residuals: list[float] = []
    if params.islands == "keep" and island_count:
        kept_islands[1:] = True
    elif params.islands == "coherent" and island_count:
        # Crescita per passi: superficie tesa con le facce e le isole già accettate, poi si accettano le isole
        # la cui quota mediana dista da essa al più la tolleranza; si ripete finché non se ne aggiungono altre.
        # Ogni isola è confrontata con la superficie ricavata dalle altre, mai con sé stessa.
        flat_labels = island_labels[island_known]
        values_known = island_values[island_known]
        # Prima prova: piano robusto sui dati attorno all'isola (facce e altre isole, esclusa l'isola stessa).
        # Coglie le facce piane rimaste senza bordo affidabile, dove la membrana si affloscia.
        data_values = np.where(anchors & occupied, smoothed, island_values)
        data_known = np.isfinite(data_values) & ((anchors & occupied) | island_known)
        residual_by_island = _local_plane_residuals(island_labels, island_count, island_known, island_values,
                                                    data_known, data_values, params.island_tolerance_mm, cell)
        local_residual = residual_by_island.copy()
        kept_islands[1:] = residual_by_island[1:] <= params.island_tolerance_mm
        for _ in range(COHERENT_MAX_ROUNDS):
            surface = solve(kept_islands[island_labels] & island_known)
            difference = np.abs(values_known - surface[island_known])
            for label in np.unique(flat_labels):
                if kept_islands[label]:
                    continue
                residual_by_island[label] = np.fmin(local_residual[label], float(np.median(difference[flat_labels == label])))
            accepted = (residual_by_island <= params.island_tolerance_mm) & ~kept_islands
            if not accepted.any():
                break
            kept_islands |= accepted
        residuals = [float(value) for value in residual_by_island[1:]]
    kept_mask = kept_islands[island_labels] & island_known
    height = solve(kept_mask) if zone_all.any() else np.full(shape, np.nan)
    zone = zone_all & ~kept_mask
    height[~(zone_all)] = np.nan
    height[kept_mask] = island_values[kept_mask]
    zone &= np.isfinite(height)
    # Attorno alla zona (entro la finestra) le celle senza dati buoni hanno solo triangoli scadenti: via anche quelli,
    # altrimenti la Poisson li segue sul bordo della superficie tesa.
    discard_cells = zone | (ndimage.binary_dilation(zone, structure=_disk(radius)) & ~occupied & ~kept_mask)

    # Punti della superficie tesa: griglia al passo della nuvola, normale dal gradiente della quota.
    field_full = np.where(zone_all, height, np.where(ring, smoothed, np.where(outside, base_level, np.nan)))
    filled_field = _fill_nan_nearest(field_full)
    gx_field, gy_field = np.gradient(filled_field, cell)
    step = max(0.2, float(voxel_mm))
    sub = max(1, int(round(cell / step)))
    zi, zj = np.nonzero(zone)
    offsets = (np.arange(sub) + 0.5) / sub
    oi, oj = np.meshgrid(offsets, offsets, indexing="ij")
    ui = (zi[:, None] + oi.ravel()[None, :]).ravel()
    uj = (zj[:, None] + oj.ravel()[None, :]).ravel()
    # Coordinate del raster: il centro della cella (i, j) è a (i + 0,5, j + 0,5); map_coordinates usa i centri.
    coords = np.stack([ui - 0.5, uj - 0.5])
    z = ndimage.map_coordinates(filled_field, coords, order=1, mode="nearest")
    dzdx = ndimage.map_coordinates(gx_field, coords, order=1, mode="nearest")
    dzdy = ndimage.map_coordinates(gy_field, coords, order=1, mode="nearest")
    fill_points = np.stack([lo[0] + ui * cell, lo[1] + uj * cell, z], axis=1)
    fill_normals = np.stack([-dzdx, -dzdy, np.ones_like(z)], axis=1)
    fill_normals /= np.linalg.norm(fill_normals, axis=1)[:, None]

    zone_area = float(zone.sum() * cell * cell)
    footprint_area = float(footprint.sum() * cell * cell)
    kept_count = int(kept_islands[1:].sum())
    metrics = {
        "applied": bool(zone.any()),
        "areaMm2": round(zone_area, 1),
        "footprintAreaMm2": round(footprint_area, 1),
        "footprintRatio": round(zone_area / footprint_area, 5) if footprint_area > 0 else 0.0,
        "zones": int(keep_zone.sum()),
        "skippedUndercutZones": skipped_undercut,
        "skippedHoleZones": skipped_holes,
        "noDataAreaMm2": round(float((zone_all & ~occupied).sum() * cell * cell), 1),
        "islands": {
            "found": int(island_count),
            "kept": kept_count,
            "discarded": int(island_count - kept_count),
            "keptAreaMm2": round(float(island_area[kept_islands[1:]].sum()), 1) if island_count else 0.0,
            "discardedAreaMm2": round(float(island_area[~kept_islands[1:]].sum()), 1) if island_count else 0.0,
            "medianResidualsMm": [None if not np.isfinite(r) else round(r, 3) for r in residuals],
        },
        "goodEdgeLimitMm": round(edge_limit, 3),
        "addedPoints": int(len(fill_points)),
        "heightRangeMm": [round(float(np.nanmin(height[zone])), 3), round(float(np.nanmax(height[zone])), 3)] if zone.any() else None,
        "parameters": params.to_json(),
    }
    return GlossyFillResult(lo, zone, height, fill_points, fill_normals, metrics,
                            {"footprint": footprint, "low": low, "anchors": anchors, "islands": islands_in_zone,
                             "keptIslands": kept_mask, "ring": ring, "discard": discard_cells})


def _local_plane_residuals(labels: np.ndarray, count: int, known: np.ndarray, values: np.ndarray,
                           data_known: np.ndarray, data_values: np.ndarray, tolerance: float, cell: float) -> np.ndarray:
    """Per ogni isola: scarto mediano delle sue quote da un piano robusto adattato ai dati entro
    ``LOCAL_FIT_RADIUS_MM`` dall'isola (isola esclusa). NaN se i dati attorno sono troppo pochi."""
    residuals = np.full(count + 1, np.nan)
    radius = max(1, int(round(LOCAL_FIT_RADIUS_MM / cell)))
    structure = _disk(radius)
    for label, box in enumerate(ndimage.find_objects(labels), start=1):
        if box is None:
            continue
        window = tuple(slice(max(0, s.start - radius), min(n, s.stop + radius)) for s, n in zip(box, labels.shape))
        own = labels[window] == label
        own_known = own & known[window]
        if not own_known.any():
            continue
        around = ndimage.binary_dilation(own, structure=structure) & ~own & data_known[window]
        if around.sum() < LOCAL_FIT_MIN_CELLS:
            continue
        ii, jj = np.nonzero(around)
        z = data_values[window][around]
        design = np.stack([np.ones_like(ii, dtype=np.float64), ii * cell, jj * cell], axis=1)
        use = np.ones(len(z), dtype=bool)
        coefficients = None
        for _ in range(4):
            if use.sum() < 3:
                break
            coefficients = np.linalg.lstsq(design[use], z[use], rcond=None)[0]
            fit_residual = np.abs(design @ coefficients - z)
            spread = 1.4826 * float(np.median(fit_residual[use]))
            use = fit_residual <= 2.5 * max(tolerance, spread)
        if coefficients is None:
            continue
        oi, oj = np.nonzero(own_known)
        predicted = coefficients[0] + coefficients[1] * oi * cell + coefficients[2] * oj * cell
        residuals[label] = float(np.median(np.abs(values[window][own_known] - predicted)))
    return residuals


def _label_with_step_limit(mask: np.ndarray, height: np.ndarray, max_step: float) -> tuple[np.ndarray, int]:
    """Componenti a 4 vicini delle celle di ``mask``; due celle vicine sono connesse solo se la differenza di quota
    non supera ``max_step``. Etichette da 1, 0 fuori dalla maschera."""
    index = -np.ones(mask.shape, dtype=np.int64)
    count = int(mask.sum())
    index[mask] = np.arange(count)
    rows, cols = [], []
    for di, dj in ((1, 0), (0, 1)):
        a = index[: mask.shape[0] - di, : mask.shape[1] - dj]
        b = index[di:, dj:]
        ha = height[: mask.shape[0] - di, : mask.shape[1] - dj]
        hb = height[di:, dj:]
        close = np.abs(ha - hb) <= max_step
        both = (a >= 0) & (b >= 0) & close
        rows.append(a[both])
        cols.append(b[both])
    rows_all, cols_all = np.concatenate(rows), np.concatenate(cols)
    graph = coo_matrix((np.ones(len(rows_all), dtype=np.int8), (rows_all, cols_all)), shape=(count, count))
    labels = np.zeros(mask.shape, dtype=np.int64)
    if count == 0:
        return labels, 0
    found, components = connected_components(graph, directed=False)
    labels[mask] = components + 1
    return labels, int(found)


def _nan_median3(values: np.ndarray) -> np.ndarray:
    """Mediana 3×3 che ignora i NaN (NaN dove la cella è NaN)."""
    padded = np.pad(values, 1, constant_values=np.nan)
    stack = np.stack([padded[1 + di: 1 + di + values.shape[0], 1 + dj: 1 + dj + values.shape[1]]
                      for di in (-1, 0, 1) for dj in (-1, 0, 1)])
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)  # celle con tutti i vicini NaN
        median = np.nanmedian(stack, axis=0)
    median[np.isnan(values)] = np.nan
    return median


def _fill_nan_nearest(values: np.ndarray) -> np.ndarray:
    """NaN sostituiti con il valore della cella valida più vicina (solo per interpolare vicino al bordo)."""
    missing = np.isnan(values)
    if not missing.any():
        return values
    if missing.all():
        return np.zeros_like(values)
    index = ndimage.distance_transform_edt(missing, return_distances=False, return_indices=True)
    return values[tuple(index)]
