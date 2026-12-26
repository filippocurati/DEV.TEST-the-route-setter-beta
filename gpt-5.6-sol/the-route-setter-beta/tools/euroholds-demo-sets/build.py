"""Genera i GLB dei set dimostrativi Euroholds a partire dai contorni ricalcati dalle foto (tracce*.json).

Uso: python build.py <cartella di uscita> [idSet ...]
Convenzioni dell'applicazione: metri, Y in alto, fronte +Z, retro piano a z = 0, origine al centro della base.
"""
import json, struct, sys, io
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as nd
import shapely
from shapely.geometry import Polygon, LineString
import manifold3d as mf

HERE = Path(__file__).parent
NT = 140   # sezioni lungo la cresta
NA = 34    # campioni per lato, dalla cresta al bordo
GLOSS, GRIP, STEEL = 0, 1, 2


# ---------------------------------------------------------------- utilita
def resample(p, s):
    p = np.asarray(p, float); d = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; d /= d[-1]
    return np.c_[np.interp(s, d, p[:, 0]), np.interp(s, d, p[:, 1])]

def arcs(outline, a, b):
    """I due archi del contorno chiuso fra i punti piu vicini ad a e b (entrambi da a verso b)."""
    o = np.asarray(outline); i = np.argmin(np.hypot(*(o - a).T)); j = np.argmin(np.hypot(*(o - b).T))
    r = np.roll(o, -i, axis=0); k = (j - i) % len(o)
    return r[:k + 1], np.r_[r[:1], r[:k - 1:-1]]

def edge_round(d, r):
    return np.sqrt(np.clip(1 - (1 - np.clip(d / r, 0, 1)) ** 2, 0, 1))

def clean_profile(p, flange):
    p = np.asarray(p, float); out = [p[0]]
    for q in p[1:]:
        if q[1] < 0.06: break
        out.append(q)
    out = np.array(out + [[1, 0]]); base = 0.06
    if flange:
        flat = out[(out[:, 0] > .82) & (out[:, 0] < .95)]; base = float(np.median(flat[:, 1])) if len(flat) else .08
    out[:, 1] = np.clip((out[:, 1] - base) / (1 - base), 0, 1)
    out[:, 1] = np.r_[1, nd.gaussian_filter1d(out[:, 1], 1.2)[1:-1], 0]
    out[:, 0] = np.r_[0, nd.gaussian_filter1d(out[:, 0], 1.2)[1:-1], 1]
    return resample_xy(out, NA), base

def resample_xy(p, n):
    s = np.linspace(0, 1, n); s = 0.5 * s + 0.5 * (1 - (1 - s) ** 2)   # piu fitto verso il bordo
    q = resample(p, s); q[0] = p[0]; q[-1] = p[-1]; return q

class Builder:
    def __init__(self): self.v = []; self.f = {GLOSS: [], GRIP: []}
    def add(self, p): self.v.append(np.asarray(p, float).reshape(-1, 3)); return sum(map(len, self.v)) - self.v[-1].shape[0]
    def grid(self, idx, mat, flip):
        a, b, c, d = idx[:-1, :-1].ravel(), idx[1:, :-1].ravel(), idx[1:, 1:].ravel(), idx[:-1, 1:].ravel()
        t = np.r_[np.c_[a, b, c], np.c_[a, c, d]]
        self.f[mat].append(t[:, ::-1] if flip else t)

def to_manifold(b):
    """Salda i vertici coincidenti, elimina i triangoli collassati e costruisce il solido con due materiali."""
    V = np.concatenate(b.v); key = np.round(V, 4)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); P = V[first]
    tris, runs, ids = [], [0], []
    base = mf.Manifold.reserve_ids(2)
    for m in (GLOSS, GRIP):
        if not b.f[m]: continue
        t = inv[np.concatenate(b.f[m])]; t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
        tris.append(t); runs.append(runs[-1] + 3 * len(t)); ids.append(base + m)
    M = mf.Mesh(P.astype(np.float32), np.concatenate(tris).astype(np.uint32), run_index=np.array(runs, np.uint32), run_original_id=np.array(ids, np.uint32))
    s = mf.Manifold(M)
    if s.status() != mf.Error.NoError: raise RuntimeError(f'mesh non chiusa: {s.status()}')
    if s.volume() < 0: raise RuntimeError('orientamento invertito')
    return s, {base + m: m for m in (GLOSS, GRIP)}


# ---------------------------------------------------------------- forme (coordinate in mm)
def loft(h):
    """Presa con una cresta fra due punte: lato lucido e lato grip seguono il profilo laterale fotografato."""
    O, C = h['outline'], h['crest']; H, f, r = h['H'], h['flange'], h['round']
    poly = Polygon(O); ring = poly.exterior
    a, bb = arcs(O, C[0], C[-1]); C = np.r_[a[:1], C[1:-1], a[-1:]]
    line = LineString(C); gl, gr = (a, bb)
    if Polygon(np.r_[a, C[::-1]]).buffer(0).distance(shapely.Point(h['gripPoint'])) < Polygon(np.r_[bb, C[::-1]]).buffer(0).distance(shapely.Point(h['gripPoint'])): gl, gr = bb, a
    s = np.linspace(0, 1, NT); s = .35 * s + .65 * (1 - np.cos(np.pi * s)) / 2
    Cs = resample(C, s)
    Cs[1:-1] = nd.gaussian_filter1d(Cs, 2.5, axis=0)[1:-1]
    hs = np.sin(np.pi * s) ** h.get('power', .75)
    B = Builder()
    for mat, arc, prof in ((GLOSS, gl, h['gloss']), (GRIP, gr, h['grip'])):
        E = resample(arc, s); q = prof
        lin = np.linspace(0, 1, len(q)); lin = .5 * lin + .5 * (1 - (1 - lin) ** 2)
        k = np.clip(hs * 1.3, 0, 1)[:, None]
        bx = lin[None] * (1 - k) + q[None, :, 0] * k
        plan = Cs[:, None] * (1 - bx[..., None]) + E[:, None] * bx[..., None]
        inside = shapely.contains_xy(poly, plan[..., 0], plan[..., 1])
        d = shapely.distance(ring, shapely.points(plan)) * inside
        z = f * edge_round(d, r) + (H - f) * hs[:, None] * q[None, :, 1] * edge_round(d, 3 * r)
        z[:, -1] = 0; z[0] = z[-1] = 0; plan[0] = Cs[0]; plan[-1] = Cs[-1]
        top = np.dstack([plan, z]); n = B.add(top); idx = n + np.arange(top[..., 0].size).reshape(top.shape[:2])
        (ax, ay), (ex, ey) = Cs[NT // 2 + 1] - Cs[NT // 2 - 1], E[NT // 2] - Cs[NT // 2]; area = ax * ey - ay * ex
        B.grid(idx, mat, area < 0)
        bot = np.stack([np.c_[Cs, np.zeros(NT)], np.c_[E, np.zeros(NT)]], 1); n = B.add(bot)
        B.grid(n + np.arange(2 * NT).reshape(NT, 2), mat, area > 0)
    return B

def dome(h):
    """Goccia: falda che sale dal bordo fino alla cupola in grip."""
    O, D = np.asarray(h['outline']), np.asarray(h['dome']); H, f, r = h['H'], h['flange'], h['round']
    c = Polygon(D).centroid; c = np.array([c.x, c.y]); ring = Polygon(O).exterior
    th = np.linspace(0, 2 * np.pi, 181)[:-1]
    def ray(P):
        q = P - c; t = np.arctan2(q[:, 1], q[:, 0]); o = np.argsort(t); return np.interp(th, t[o], np.hypot(*q[o].T), period=2 * np.pi)
    RO, RD = ray(O), nd.gaussian_filter1d(ray(D), 2, mode='wrap'); u = np.c_[np.cos(th), np.sin(th)]
    RD = nd.gaussian_filter1d(np.minimum(RD, RO - 18), 1.5, mode='wrap')   # in foto la cupola puo coprire il bordo
    rim = h.get('rim', .42) * H; B = Builder()
    s = np.linspace(0, 1, 40); s = 1 - (1 - s) ** 1.7                    # 0 = cupola, 1 = bordo
    R = RD[:, None] * (1 - s) + RO[:, None] * s; plan = c + u[:, None] * R[..., None]
    d = shapely.distance(ring, shapely.points(plan)); a = 1 - s
    z = f * edge_round(d, r) + (rim - f) * (.62 * a + .38 * a ** 2.4)[None] * edge_round(d, 2 * r); z[:, -1] = 0
    wrap = lambda n, m: np.r_[np.arange(180 * m).reshape(180, m), np.arange(m)[None]] + n
    B.grid(wrap(B.add(np.dstack([plan, z])), 40), GLOSS, True)
    q = np.linspace(0, 1, 30); q = np.sin(q * np.pi / 2)
    plan = c + u[:, None] * (RD[:, None] * q)[..., None]
    base = z[:, :1] * q ** 4 + rim * (1 - q ** 4); zc = base + (H - rim) * np.clip(1 - q ** 2.25, 0, 1) ** (1 / 1.95)
    B.grid(wrap(B.add(np.dstack([plan, zc])), 30), GRIP, True)
    bot = np.stack([np.broadcast_to(c, (180, 2)), c + u * RO[:, None]], 1); B.grid(wrap(B.add(np.dstack([bot, np.zeros((180, 2))])), 2), GLOSS, False)
    return B


# ---------------------------------------------------------------- fori
def drill(s, holes, H):
    mesh = s.to_mesh(); P = np.asarray(mesh.vert_properties)[:, :3]; cut = []; steel = []
    for x, y in holes:
        near = P[(np.hypot(P[:, 0] - x, P[:, 1] - y) < 9) & (P[:, 2] > .5)]
        if len(near) == 0: near = P[np.argsort(np.hypot(P[:, 0] - x, P[:, 1] - y))[:4]]
        lo = max(float(np.percentile(near[:, 2], 25)) - 4, 2.5)
        top = float(np.percentile(near[:, 2], 60)) + 7 - lo   # basso, per non intaccare la cresta vicina
        cut.append(mf.Manifold.cylinder(top, 5.5, 5.5 + min(top * .35, 5), 28).translate([x, y, lo]))
        steel.append(mf.Manifold.cylinder(.5, 3.6, 3.6, 20).translate([x, y, lo - .15]))
    return s - mf.Manifold.batch_boolean(cut, mf.OpType.Add), steel


# ---------------------------------------------------------------- GLB
def grain_png():
    """Normal map ripetibile della grana (rumore deterministico)."""
    rng = np.random.default_rng(7); n = rng.standard_normal((256, 256))
    h = nd.gaussian_filter(n, 1.1, mode='wrap') * 2.2 + nd.gaussian_filter(n[::-1], 2.6, mode='wrap') * 3
    gx, gy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)), (np.roll(h, -1, 0) - np.roll(h, 1, 0)); v = np.dstack([-gx * .9, gy * .9, np.ones_like(h)])
    v /= np.linalg.norm(v, axis=2, keepdims=True); b = io.BytesIO(); Image.fromarray(np.uint8(np.round((v * .5 + .5) * 255))).save(b, 'PNG', optimize=True); return b.getvalue()

def lin(hexc):
    c = np.array([int(hexc[i:i + 2], 16) for i in (1, 3, 5)]) / 255; return [*np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4).round(5).tolist(), 1]

def write_glb(path, name, parts, mats, png):
    chunks, views, acc, prims = [], [], [], []
    def push(arr, target=None):
        b = arr if isinstance(arr, bytes) else arr.tobytes(); off = sum(map(len, chunks)); chunks.append(b + b'\0' * (-len(b) % 4))
        views.append({'buffer': 0, 'byteOffset': off, 'byteLength': len(b), **({'target': target} if target else {})}); return len(views) - 1
    for mi, (P, N, U, I) in parts.items():
        a = {}
        for k, arr, ty in (('POSITION', P, 'VEC3'), ('NORMAL', N, 'VEC3'), ('TEXCOORD_0', U, 'VEC2')):
            arr = arr.astype('<f4'); e = {'bufferView': push(arr, 34962), 'componentType': 5126, 'count': len(arr), 'type': ty}
            if k == 'POSITION': e |= {'min': arr.min(0).tolist(), 'max': arr.max(0).tolist()}
            a[k] = len(acc); acc.append(e)
        acc.append({'bufferView': push(I.astype('<u4').ravel(), 34963), 'componentType': 5125, 'count': I.size, 'type': 'SCALAR'})
        prims.append({'attributes': a, 'indices': len(acc) - 1, 'material': mi, 'mode': 4})
    g = {'asset': {'version': '2.0', 'generator': 'euroholds-demo-sets'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'name': name, 'mesh': 0}],
         'meshes': [{'name': name, 'primitives': prims}], 'materials': mats, 'images': [{'bufferView': push(png), 'mimeType': 'image/png'}],
         'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}], 'textures': [{'source': 0, 'sampler': 0}], 'accessors': acc, 'bufferViews': views}
    B = b''.join(chunks); g['extensionsUsed'] = ['KHR_materials_ior']; g['buffers'] = [{'byteLength': len(B)}]; J = json.dumps(g, separators=(',', ':')).encode(); J += b' ' * (-len(J) % 4)
    path.write_bytes(struct.pack('<III', 0x46546c67, 2, 28 + len(J) + len(B)) + struct.pack('<II', len(J), 0x4e4f534a) + J + struct.pack('<II', len(B), 0x004e4942) + B)

def shade(P, T, M):
    """Normali smussate sotto 50 gradi e UV a proiezione cubica (una ripetizione della grana ogni 60 mm)."""
    fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); A = np.linalg.norm(fn, axis=1); keep = A > 1e-9; T, M, fn, A = T[keep], M[keep], fn[keep], A[keep]
    u = fn / A[:, None]; corner = T.ravel(); face = np.repeat(np.arange(len(T)), 3); o = np.argsort(corner, kind='stable'); st = np.r_[0, np.flatnonzero(np.diff(corner[o])) + 1, len(o)]
    N = np.zeros((len(corner), 3)); size = np.diff(st)
    for k in np.unique(size):
        g = o[st[:-1][size == k][:, None] + np.arange(k)]; F = face[g]; w = (np.einsum('nid,njd->nij', u[F], u[F]) > np.cos(np.radians(50)))
        N[g] = np.einsum('nij,njd->nid', w.astype(float), fn[F])
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
    ax = np.argmax(np.abs(u), axis=1)[face]; Q = P[corner]; UV = np.where((ax == 0)[:, None], Q[:, [1, 2]], np.where((ax == 1)[:, None], Q[:, [0, 2]], Q[:, [0, 1]])) / 60
    parts = {}
    for m in np.unique(M):
        s = np.repeat(M == m, 3); full = np.c_[Q[s] / 1000, N[s], UV[s]].astype(np.float32); un, inv = np.unique(full.round(6), axis=0, return_inverse=True)
        parts[int(m)] = (un[:, :3], un[:, 3:6], un[:, 6:], inv.reshape(-1, 3))
    return parts

def materials(c):
    m = [{'name': 'lucido', 'pbrMetallicRoughness': {'baseColorFactor': lin(c['gloss']), 'metallicFactor': 0, 'roughnessFactor': .1}, 'extensions': {'KHR_materials_ior': {'ior': 2.0}}},
         {'name': 'grip', 'pbrMetallicRoughness': {'baseColorFactor': lin(c['grip']), 'metallicFactor': 0, 'roughnessFactor': .95}, 'normalTexture': {'index': 0, 'scale': .8}},
         {'name': 'inserto', 'pbrMetallicRoughness': {'baseColorFactor': lin('#2A2A2C'), 'metallicFactor': .3, 'roughnessFactor': .6}}]
    if c.get('matte'): m[0] = {**m[1], 'name': 'grip-base', 'pbrMetallicRoughness': {**m[1]['pbrMetallicRoughness'], 'baseColorFactor': lin(c['gloss'])}}
    return m


# ---------------------------------------------------------------- presa completa
def rotate(h, deg):
    """Porta in orizzontale una direzione inclinata di deg gradi."""
    a = np.radians(-deg); R = np.array([[np.cos(a), np.sin(a)], [-np.sin(a), np.cos(a)]])
    for k in ('outline', 'crest', 'dome', 'holes', 'gripPoint', 'patch'):
        if k in h: h[k] = np.asarray(h[k]) @ R
    return h

def prepare(raw, st, k):
    """Dalle tracce in pixel alla presa in mm: rotazione, scala e altezze."""
    F = np.array([1, -1.]); h = {'holes': np.asarray(raw['holes'], float).reshape(-1, 2) * F}
    for key in ('outline', 'crest', 'dome', 'patch'):
        if key in raw: h[key] = np.asarray(raw[key], float) * F
    if 'crest' in raw:
        o, c = h['outline'], h['crest']; g = h['holes']
        h['gripPoint'] = np.asarray(raw['gripPoint'], float) * F
        if st.get('level') is True:
            v = c[-1] - c[0]; ang = np.degrees(np.arctan2(v[1], v[0])); h = rotate(h, ang)
            if h['gripPoint'][1] < h['crest'][:, 1].mean(): h = rotate(h, 180)
        P = raw['profile']; q = P['height'] / P['width'] * raw['w']
        gl, f0 = clean_profile(P['gloss'], st['flanged']); gr, _ = clean_profile(P['grip'], st['flanged'])
        h |= {'gloss': gl, 'grip': gr, 'H': q * k, 'flange': max(f0 * q * k, 4)}
    if st.get('level') == 'rect' or 'dome' in raw:
        rc = np.array(shapely.minimum_rotated_rectangle(Polygon(h['outline'])).exterior.coords); e = np.diff(rc, axis=0)[:2]; v = e[np.argmax(np.hypot(*e.T))]
        h = rotate(h, np.degrees(np.arctan2(v[1], v[0])))
        if 'gripPoint' in h and h['gripPoint'][1] < np.median(h['crest'][:, 1]): h = rotate(h, 180)
    scale = np.array([k, k])
    if 'size' in raw:
        ext = np.ptp(h['outline'], axis=0); scale = np.array(raw['size'][:2]) / ext
        print(f"    rapporto fra le scale X/Y foto-misure: {scale[0] / scale[1]:.2f}"); h['H'] = raw['size'][2]; h['flange'] = st.get('flange', 9)
    mid = (h['outline'].max(0) + h['outline'].min(0)) / 2
    for key in ('outline', 'crest', 'dome', 'holes', 'gripPoint', 'patch'):
        if key in h: h[key] = (h[key] - mid) * scale
    h.setdefault('flange', 9); h['round'] = max(st.get('round', 9), h['flange']); h['power'] = st.get('power', .75); h['rim'] = raw.get('rim', .42); return h

def solid(h): return to_manifold(dome(h) if 'dome' in h else loft(h))

def outer_area(s):
    m = s.to_mesh(); P = np.asarray(m.vert_properties)[:, :3]; T = np.asarray(m.tri_verts); n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]) / 2
    a = np.linalg.norm(n, axis=1); return float(a[P[T][:, :, 2].max(1) > .01].sum()) / 1e6

def build(h, name, path, colors, png):
    s, ids = solid(h); s, steel = drill(s, h['holes'], h['H'] + 50)
    m = s.to_mesh(); P = np.asarray(m.vert_properties)[:, :3].astype(float); T = np.asarray(m.tri_verts).astype(int); M = np.full(len(T), -1); ri = np.asarray(m.run_index) // 3
    for i, oid in enumerate(np.asarray(m.run_original_id)): M[ri[i]:ri[i + 1]] = ids.get(int(oid), -1)
    if (M < 0).any():   # le pareti dei fori prendono il materiale della superficie circostante
        from scipy.spatial import cKDTree
        cen = P[T].mean(1); known = M >= 0; M[~known] = M[known][cKDTree(cen[known][:, :2]).query(cen[~known][:, :2])[1]]
    if 'patch' in h:   # zona grip delimitata dal contorno ricalcato: taglio netto della superficie
        W = np.asarray(h['patch']); W = W if Polygon(W).exterior.is_ccw else W[::-1]
        pr = mf.Manifold.extrude(mf.CrossSection([W]), h['H'] + 100).translate([0, 0, 1.0]); Ps, Ts, Ms, n = [], [], [], 0; pid = pr.original_id()
        for q, mat in ((s ^ pr, GRIP), (s - pr, GLOSS)):
            q = q.to_mesh(); t = np.asarray(q.tri_verts).astype(int); tri = np.zeros(len(t), int); ri = np.asarray(q.run_index) // 3
            for i, oid in enumerate(np.asarray(q.run_original_id)): tri[ri[i]:ri[i + 1]] = oid
            t = t[tri != pid]; Ps.append(np.asarray(q.vert_properties)[:, :3]); Ts.append(t + n); Ms.append(np.full(len(t), mat)); n += len(Ps[-1])
        P = np.concatenate(Ps).astype(float); _, f, inv = np.unique(np.round(P, 2), axis=0, return_index=True, return_inverse=True)
        T = inv.ravel()[np.concatenate(Ts)]; P = P[f]; M = np.concatenate(Ms)
    for c in steel:
        q = c.to_mesh(); T = np.r_[T, np.asarray(q.tri_verts).astype(int) + len(P)]; P = np.r_[P, np.asarray(q.vert_properties)[:, :3]]; M = np.r_[M, np.full(q.tri_verts.shape[0], STEEL)]
    b = P[P[:, 2] < 1e-3]; P[:, :2] -= (b[:, :2].max(0) + b[:, :2].min(0)) / 2
    parts = shade(P, T, M); write_glb(path, name, parts, materials(colors), png)
    a = {k: 0. for k in (0, 1)}
    for k in (0, 1): t = P[T[M == k]]; a[k] = np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1).sum()
    col = (np.array(lin(colors['gloss'])[:3]) * a[0] + np.array(lin(colors['grip'])[:3]) * a[1]) / (a[0] + a[1])
    col = np.where(col <= .0031308, col * 12.92, 1.055 * col ** (1 / 2.4) - .055); avg = '#' + ''.join(f'{int(round(x * 255)):02X}' for x in col)
    return np.ptp(P, axis=0).round().astype(int).tolist(), len(T), avg

def main():
    out = Path(sys.argv[1]); want = sys.argv[2:]; sets = json.loads((HERE / 'sets.json').read_text('utf8')); png = grain_png()
    for st in sets:
        if want and st['id'] not in want: continue
        raws = json.loads((HERE / st['traces']).read_text('utf8'))[st['key']]; root = out / st['id']; root.mkdir(parents=True, exist_ok=True)
        k = st.get('mmPerPx', 1)
        if 'weightKg' in st:   # scala dal peso: massa per area delle 4Drops, che hanno misure e pesi pubblicati
            for _ in range(4): k *= (st['weightKg'] / st['density'] / sum(outer_area(solid(prepare(r, st, k))[0]) for r in raws)) ** .5
            print(f"{st['id']}: scala stimata dal peso {k:.3f} mm/px")
        (root / 'set.json').write_text(json.dumps({x: st[x] for x in ('id', 'name', 'description', 'color', 'createdAt')}, ensure_ascii=False, indent=2) + '\n', 'utf8')
        tot = 0
        for i, r in enumerate(raws, 1):
            h = prepare(r, st, k); d = root / 'holds' / f'Hold{i}'; d.mkdir(parents=True, exist_ok=True); slug = f"{st['slug']}-{i}"
            a = outer_area(solid(h)[0]); tot += a
            size, n, avg = build(h, slug, d / f'{slug}.glb', st['colors'], png)
            (d / 'hold.json').write_text(json.dumps({'name': r.get('name', f"{st['label']} {i}"), 'type': r.get('type', st['type']), 'anchoring': st.get('anchoring', 'viti'), 'color': avg}, ensure_ascii=False, indent=2) + '\n', 'utf8')
            print(f'  {slug}: {size} mm, {n} triangoli, {a:.3f} m2, {avg}')
        print(f"{st['id']}: area totale {tot:.3f} m2")

if __name__ == '__main__': main()
