# 1) Lee el modelo de Tripo, lo aligera a unos 360 mil triángulos y lo separa en carrocería, dos puertas de adelante, una rueda y
# las luces. Quita la escalera, el portaescalera y la caja de herramientas, que 3-arma.py vuelve a hacer con sus peldaños.
# Uso: python3 1-partes.py camioneta-cnel-original.glb carpeta     (numpy, Pillow, scipy, numba y fast-simplification)
import sys, os, json, struct, io
import numpy as np, numba as nb, fast_simplification as fs
from PIL import Image
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from base import *
SRC, OUT = sys.argv[1:3]; os.makedirs(OUT, exist_ok=True)
b = open(SRC, 'rb').read(); jl = struct.unpack_from('<I', b, 12)[0]; J = json.loads(b[20:20 + jl]); B = b[28 + jl:]
def acc(i):
    a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; T = {5126: '<f4', 5125: '<u4', 5123: '<u2'}[a['componentType']]
    n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]; z = np.dtype(T).itemsize; o = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    return np.ndarray((a['count'], n), T, B, o, (v.get('byteStride', 0) or n * z, z)).copy()
pr = J['meshes'][0]['primitives'][0]; at = pr['attributes']; mat = J['materials'][pr['material']]['pbrMetallicRoughness']
P0 = acc(at['POSITION']); N0 = acc(at['NORMAL']); U0 = acc(at['TEXCOORD_0']); F0 = acc(pr['indices']).reshape(-1, 3).astype(np.int64)
def img(ref):
    v = J['bufferViews'][J['images'][J['textures'][ref['index']]['source']]['bufferView']]; o = v.get('byteOffset', 0)
    return np.asarray(Image.open(io.BytesIO(B[o:o + v['byteLength']])).convert('RGB'))
col = img(mat['baseColorTexture']); orm = img(mat['metallicRoughnessTexture']); S = col.shape[0]
print(len(F0), 'triángulos, imagen', S)

# ---------- nube de colores: cada punto de la imagen con su lugar en la camioneta ----------
@nb.njit(cache=True)
def nube(U, F, S):
    own = np.full((S, S), -1, np.int32); w = np.zeros((S, S, 2), np.float32)
    for t in range(len(F)):
        a, c, d = F[t]; ax, ay, bx, by, cx, cy = U[a, 0] * S, U[a, 1] * S, U[c, 0] * S, U[c, 1] * S, U[d, 0] * S, U[d, 1] * S
        q = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(q) < 1e-9: continue
        for y in range(max(0, int(min(ay, by, cy) - .5)), min(S - 1, int(max(ay, by, cy) + .5)) + 1):
            for x in range(max(0, int(min(ax, bx, cx) - .5)), min(S - 1, int(max(ax, bx, cx) + .5)) + 1):
                u = ((by - cy) * (x + .5 - cx) + (cx - bx) * (y + .5 - cy)) / q; v = ((cy - ay) * (x + .5 - cx) + (ax - cx) * (y + .5 - cy)) / q
                if u > -.02 and v > -.02 and 1 - u - v > -.02: own[y, x] = t; w[y, x, 0] = u; w[y, x, 1] = v
    return own, w
own, w = nube(U0.astype(float), F0, S); sel = own >= 0; t = own[sel]; w = w[sel]; w = np.c_[w, 1 - w.sum(1)]
p = metros(np.einsum('ij,ijk->ik', w, P0[F0[t]])); n = np.einsum('ij,ijk->ik', w, N0[F0[t]]) / ESC; n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
np.savez(f'{OUT}/nube.npz', p=p.astype('f4'), n=n.astype('f4'), c=col[sel], o=orm[sel]); print('puntos de color', len(p))

# ---------- malla liviana ----------
q = np.round(P0 * 2e5).astype(np.int64); k = (q[:, 0] + 2**19) * 2**40 + (q[:, 1] + 2**19) * 2**20 + q[:, 2] + 2**19
_, ix, wl = np.unique(k, return_index=True, return_inverse=True); E = wl[F0]; E = E[(E[:, 0] != E[:, 1]) & (E[:, 1] != E[:, 2]) & (E[:, 0] != E[:, 2])]
v, f = fs.simplify(P0[ix].astype('f4') * 100, E.astype('i4'), target_count=360000, agg=3); P = metros(v / 100)
# los vidrios de costado traen rayas en relieve: se alisan con una lámina curva
for s in (1, -1):
    for V_ in (VID_A, VID_D):
        m = (P[:, 2] * s > .55) & (P[:, 2] * s < .92) & dentro(V_, P[:, 0], P[:, 1]); a = P[m]; x, y = a[:, 0] - .3, a[:, 1] - 1.5; A = np.c_[np.ones(len(a)), x, y, x * x, x * y, y * y]; ok = np.ones(len(a), bool)
        for _ in range(6): g = np.linalg.lstsq(A[ok], a[ok, 2], rcond=None)[0]; e = np.abs(A @ g - a[:, 2]); ok = e < max(.004, 2 * np.median(e))
        u = e < .035; a[u, 2] = (A @ g)[u]; P[m] = a; print('vidrio', m.sum(), u.sum(), round(float(np.median(e)), 4))
fn = np.cross(P[f[:, 1]] - P[f[:, 0]], P[f[:, 2]] - P[f[:, 0]]); N = np.zeros_like(P)
for i in range(3): np.add.at(N, f[:, i], fn)
N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
C = P[f].mean(1); az = np.abs(C[:, 2]); X, Y, Z = C.T; Vx = np.c_[P, N, np.zeros((len(P), 2))]
kind = np.zeros(len(f), int)
# portaescalera, escalera y caja: todo lo que pasa de la baranda del balde detrás de la cabina, y lo que pasa del techo
kind[(Y > 1.915) | ((X < -.945) & (Y > 1.372))] = 9
kind[(X < -.98) & (X > -1.44) & (Y > .84) & (Y < 1.40) & (az < .728) & (kind == 0)] = 9
for i, (x, y, _) in enumerate(RUEDAS[::2]):
    r = np.hypot(P[:, 0] - x, P[:, 1] - y); a = np.abs(P[:, 2]); iw = (r < R * np.where(P[:, 1] < R * .75, 1.15, 1.032)) & (a > .655); kind[iw[f].any(1)] = 9
    if i == 0: kind[iw[f].all(1) & (Z > 0)] = 1
kind[(kind == 0) & (X > 2.40) & dentro(PARR, Z, Y) & ~emblema(Z, Y)] = 8  # la malla de la parrilla son miles de huequitos: la reemplaza una lámina
g = P[f[kind == 8]].reshape(-1, 3); np.save(f'{OUT}/parrilla.npy', g)
print({int(k): int((kind == k).sum()) for k in np.unique(kind)})

# ---------- puertas ----------
def corta(pg, d):  # parte un polígono por el signo de d
    ins, outs = [], []; m = len(pg)
    for i in range(m):
        a, c, da, dc = pg[i], pg[(i + 1) % m], d[i], d[(i + 1) % m]
        if da >= 0: ins.append(a)
        if da <= 0: outs.append(a)
        if da * dc < 0: h = a + (c - a) * (da / (da - dc)); ins.append(h); outs.append(h)
    return ins, outs
fan = lambda L: [(L[0], L[i], L[i + 1]) for i in range(1, len(L) - 1)] if len(L) > 2 else []
good = lambda t: np.linalg.norm(np.cross(t[1][:3] - t[0][:3], t[2][:3] - t[0][:3])) > 1e-8
T = P[f]; esp = (T[..., 0].min(1) > .50) & (T[..., 0].max(1) < 1.02) & (T[..., 1].min(1) > 1.235) & (np.abs(T[..., 2]).min(1) > .885) & (T[..., 1].max(1) < 1.60)  # el espejo se va con la puerta
cerca = (kind == 0) & (az > .55) & (T[..., 1].max(1) > NIV[0]) & (T[..., 1].min(1) < NIV[-1]) & (T[..., 0].max(1) > ATRAS[:, 1].min()) & (T[..., 0].min(1) < ADEL[:, 1].max()) & (fn[:, 2] * np.sign(Z) > .02 * np.linalg.norm(fn, axis=1))
part = {'body': [Vx[f[(kind == 0) & ~cerca & ~esp]].reshape(-1, 8)], 'doorL': [], 'doorR': [], 'wheel': [Vx[f[kind == 1]].reshape(-1, 8)]}
for s, k in ((1, 'doorR'), (-1, 'doorL')): part[k].append(Vx[f[esp & (kind == 0) & (np.sign(Z) == s)]].reshape(-1, 8))
for t in np.nonzero(cerca & ~esp)[0]:
    tri = list(Vx[f[t]]); d = 'doorR' if Z[t] > 0 else 'doorL'; quedan = [tri]; metidos = []; ys = [v[1] for v in tri]
    for i in range(len(NIV) - 1):
        a, c = NIV[i], NIV[i + 1]
        if max(ys) < a or min(ys) > c: continue
        nr = []
        for pg in quedan:
            for g in (lambda v: v[1] - a, lambda v: c - v[1], lambda v: v[0] - xa(a) - (xa(c) - xa(a)) * (v[1] - a) / (c - a), lambda v: xd(a) + (xd(c) - xd(a)) * (v[1] - a) / (c - a) - v[0]):
                if len(pg) < 3: break
                pg, o = corta(pg, [g(v) for v in pg])
                if len(o) > 2: nr.append(o)
            if len(pg) > 2: metidos += [q for q in fan(pg) if good(q)]
        quedan = nr
    fuera = [q for pg in quedan for q in fan(pg) if good(q)]
    if not metidos: part['body'].append(np.array(tri))
    elif not fuera: part[d].append(np.array(tri))
    else: part[d].append(np.array(metidos).reshape(-1, 8)); part['body'].append(np.array(fuera).reshape(-1, 8))
arr = {k: np.concatenate(v).astype('f4') for k, v in part.items()}
arr['wheel'][:, :3] -= RUEDAS[0]

# ---------- cabina oscura detrás del hueco de cada puerta ----------
GB = []
def put(q):
    q = np.array(q, float); n = np.cross(q[1] - q[0], q[2] - q[0]); n /= np.linalg.norm(n) + 1e-12
    for t in fan([np.r_[p, n, 0, 0] for p in q]): GB.extend(t)
ring = [(xa(y), y) for y in NIV] + [(xd(y), y) for y in NIV[::-1]]
for s, k in ((1, 'doorR'), (-1, 'doorL')):
    Q = arr[k][:, :3]; tr = cKDTree(Q[:, :2]); g = [(x, y, np.abs(Q[tr.query_ball_point((x, y), .03) or [tr.query((x, y))[1]], 2]).min()) for x, y in ring]; ins = .32
    for i in range(len(g)):
        a, c = g[i], g[(i + 1) % len(g)]; q = [(a[0], a[1], s * (a[2] - .004)), (c[0], c[1], s * (c[2] - .004)), (c[0], c[1], s * max(.3, c[2] - ins)), (a[0], a[1], s * max(.3, a[2] - ins))]; put(q if s < 0 else q[::-1])
        m = (.45, 1.05, .5); q = [(m[0], m[1], s * m[2]), (c[0], c[1], s * max(.3, c[2] - ins)), (a[0], a[1], s * max(.3, a[2] - ins))]; put(q[::-1] if s < 0 else q)
arr['fondo'] = np.array(GB, 'f4')

# ---------- luces: lo rojo de atrás y las tiras y el lente de adelante, un pelo por fuera ----------
PM = metros(P0); C0 = PM[F0].mean(1); cc = col[np.minimum((U0[F0].mean(1)[:, 1] * S).astype(int), S - 1), np.minimum((U0[F0].mean(1)[:, 0] * S).astype(int), S - 1)].astype(float); a0 = np.abs(C0[:, 2])
rojo = (cc[:, 0] > 1.6 * np.maximum(cc[:, 1], cc[:, 2])) & (cc[:, 0] > 85) & (C0[:, 0] < -2.25) & (a0 > .60) & (C0[:, 1] > .70) & (C0[:, 1] < 1.40)
faro = (a0 > .50) & (C0[:, 0] > 2.05) & (dentro(LENTE, C0[:, 0], C0[:, 1]) | dentro(TIRA, C0[:, 0], C0[:, 1])) & (np.einsum('ij,ij->i', N0[F0].mean(1), np.c_[np.ones(len(C0)), np.zeros(len(C0)), np.sign(C0[:, 2])]) > .5)
def luz(sel, n):
    F = F0[sel]; u, i = np.unique(F, return_inverse=True); V = PM[u] + N0[u] / np.linalg.norm(N0[u], axis=1, keepdims=True) * .0025
    _, a, w = np.unique(np.round(V * 2e4), axis=0, return_index=True, return_inverse=True); V = V[a]; I = w.ravel()[i.reshape(-1, 3)]; I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])]
    v, f = fs.simplify(V.astype('f4') * 100, I.astype('i4'), target_count=n, agg=5); v = v / 100; m = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); m /= np.linalg.norm(m, axis=1, keepdims=True) + 1e-12
    return np.c_[v[f].reshape(-1, 3), np.repeat(m, 3, 0), np.zeros((len(f) * 3, 2))].astype('f4')
arr['tail'] = luz(rojo, 500); arr['head'] = luz(faro, 200)
hin = [dict(side=s, hinge=[float(arr[k][:, 0].max()), float(NIV[0]), float(s * np.abs(arr[k][arr[k][:, 0] > ADEL[:, 1].max() - .05][:, 2]).min())]) for s, k in ((1, 'doorR'), (-1, 'doorL'))]
for h in hin: h['hinge'][0] = float(ADEL[:, 1].max())
json.dump(dict(who='poer', L=L, W=W, H=H, wheel=dict(r=R, pos=RUEDAS), doors=hin), open(f'{OUT}/poer.json', 'w'), indent=1)
for k, v in arr.items(): v.tofile(f'{OUT}/poer-{k}.bin')
print({k: len(v) // 3 for k, v in arr.items()}, hin)
