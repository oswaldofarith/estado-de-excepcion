# 4) El dibujo nuevo: parte la malla liviana en retazos, los acomoda en una sola imagen y copia el color del modelo original ya
# limpio (pintura blanca pareja, vidrios oscuros, balde negro, sin manchas de colores). Los letreros van aparte, nítidos: se recorta
# su rectángulo en la carrocería y se le pone su dibujo de tejas.py, al derecho en los dos lados.
# Uso: python3 4-atlas.py carpeta-de-1-partes carpeta-liviana carpeta-de-salida lamina-1.jpg     (SS=1 para una prueba rápida)
import sys, os, json, shutil
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree
AQUI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, AQUI)
from base import *
from tejas import *
SRC, LIV, OUT, LAM = sys.argv[1:5]; SS = int(os.environ.get('SS', 2)); PAD = 3; WHO = 'poer'; os.makedirs(OUT, exist_ok=True)
t = open(os.path.join(AQUI, '../carros-tripo/3-atlas.py')).read(); exec(t[t.index('AX = '):t.index('meta = json.load')])   # retazos, raster y bari son los mismos
lee = lambda d, k: np.fromfile(f'{d}/{WHO}-{k}.bin', np.float32).reshape(-1, 3, 8).astype(float)
PZ = {k: lee(LIV, k) for k in ('body', 'doorL', 'doorR', 'wheel')}; meta = json.load(open(f'{SRC}/{WHO}.json'))
D = np.load(f'{SRC}/nube.npz'); p, n, c, o = (D[k][::2] for k in ('p', 'n', 'c', 'o')); p, n = p.astype(float), n.astype(float); X, Y, Z = p.T; az = np.abs(Z); sg = np.sign(Z)

# ---------- letreros: dibujo, por dónde se mira (1 = derecha, -1 = izquierda, 0 = atrás), centro (x o z, y) y ancho ----------
LET = [(k, s, a, b, w) for s in (1, -1) for k, a, b, w in (('logo', .628, .892, .77), ('uso', -1.228, 1.200, .36), ('servicio', -2.140, 1.215, .46), ('clave', -2.284, .857, .36))]
LET += [('logo', 0, -.435, 1.045, .49), ('clave', 0, .525, 1.09, .35), ('gwm', 0, -.600, .887, .17), ('poer', 0, .600, .887, .19)]
def lugar(k, s, a, b, w, P, borde=0.):  # u, v dentro del rectángulo (0 a 1) de cada punto y si le toca
    h = w * TEJA[k][3] / TEJA[k][2]; q = P[..., 0] if s else P[..., 2]; u = ((q - a) * (s or 1)) / w + .5; v = (b - P[..., 1]) / h + .5; lado = P[..., 2] * s > .6 if s else P[..., 0] < -2.3
    return u, v, lado, h

# ---------- color limpio ----------
g = c.astype(float) @ [.3, .59, .11] / 255; f = c.astype(float); rojo = (f[:, 0] > 1.45 * np.maximum(f[:, 1], f[:, 2])) & (f[:, 0] > 60) & (X < -2.2) & (az > .45) & (Y > .5) & (Y < 1.42)
s = np.clip(g / .843, 0, 1.05); k = np.clip((g - .34) / .26, 0, 1); k = k * k * (3 - 2 * k); v = g * .92 * (1 - k) + (.82 + (s - .5) * .24) * k   # la pintura, que vino gris, se aclara; las juntas y lo negro quedan
cr = (X > .50) & (X < 1.02) & (Y > 1.235) & (az > .885) & (n[:, 0] < -.5)                                                                 # faros, marco de la parrilla, emblemas y plásticos: con sus tonos
cr |= (X > 1.95) & (az > .40) & dentro(FARO, X, Y); cr |= (X > 2.2) & (dentro(MARCO, Z, Y) | dentro(NEBLA, Z, Y) | dentro(NEBLA_, Z, Y)); cr |= (X < -2.35) & (az < .165) & (Y > 1.135) & (Y < 1.26) | (X < -2.35) & (np.hypot(Z / .12, (Y - 1.04) / .085) < 1)
if rojo.any(): m = (X < -2.2) & (Y > .5) & (Y < 1.42) & (az > .45); q = np.nonzero(m)[0]; cr[q[cKDTree(p[rojo][::3]).query(p[q], distance_upper_bound=.022)[0] < .022]] = True
v = np.where(cr, np.clip((g - .06) * 1.18, .03, 1), v); de = (X > 1.75) & dentro(DEFENSA, Z, Y); v = np.where(de, .035 + g * .55, v)
gl = np.where(cr, .85, np.where(v > .72, .75, .25))
def pon(m, val, br):
    v[m] = val if np.ndim(val) == 0 else val[m]; gl[m] = br
r = np.min([np.hypot(X - q[0], Y - R) for q in RUEDAS[::2]], axis=0)
lu = ((n[:, 0] > .25) & (X > .2) & (X < 1.75) & dentro(PARAB, Z, Y)) | ((n[:, 0] < -.3) & (X < -.62) & (X > -1.15) & dentro(LUNETA, Z, Y)); pon(lu, .03 + g * .36, .95)   # parabrisas y luneta
ba = (X < -.93) & (X > -2.60) & (az < .765) & (Y > .60) & (Y < 1.372) & ~((n[:, 0] < -.5) & (X < -2.50)) & (r > .1); ba &= ~((Y > 1.345) & (n[:, 1] > .8) & (az > .74)); pon(ba, .055 + g * .13, .10)     # balde
li = az > .60; vd = li & (dentro(VID_A, X, Y) | dentro(VID_D, X, Y)); ne = li & dentro(NEGRO, X, Y) & ~vd & (az < .885); esp = (X > .50) & (X < 1.02) & (Y > 1.235) & (az > .885)
pon(vd & ~esp, .085 + .10 * np.clip((Y - 1.2) / .5, 0, 1) + .05 * np.clip((X + .6) / 1.8, 0, 1), .95); pon(ne & ~esp, np.full(len(v), .07), .25)
v[Y < .30] = np.minimum(v[Y < .30], .16)                                                    # por debajo
rgb = np.repeat(v[:, None], 3, 1) * [1, 1.003, 1.007]; k = rojo | cr & (X < -2.2) & (az > .45) & (f[:, 0] > 1.13 * np.maximum(f[:, 1], f[:, 2])); rgb[k] = np.clip(np.c_[.16 + f[k, 0] / 255 * .85, f[k, 1] / 255 * .42, f[k, 2] / 255 * .42], 0, 1); gl[k] = .8
for L_ in LET:  # alrededor de cada letrero la pintura llega pareja al blanco de su dibujo
    u, w_, la, h = lugar(*L_, p); du = np.maximum(0, np.abs(u - .5) - .5) * L_[4]; dv = np.maximum(0, np.abs(w_ - .5) - .5) * h; d = np.hypot(du, dv); nn = (n[:, 2] * L_[1] > .3) if L_[1] else (n[:, 0] < -.3)
    a = np.clip(1.25 - d / .11, 0, 1) * (la & nn & ((v > .70) | (d < .035)) & ~rojo); rgb = rgb * (1 - a[:, None]) + np.array(BLANCO) / 255 * a[:, None]; gl = gl * (1 - a) + .75 * a
u, w_ = Z / .20, (Y - .985) / .16; ov = (X < -2.4) & (n[:, 0] < -.2) & (np.hypot(u, w_) < .5)
NUBE = np.c_[np.power(rgb, 2.2), gl].astype('f4'); lejos_eje = az > .022   # la raya del medio es el eje dibujado en la lámina, no de la camioneta
rue = (np.hypot(X - RUEDAS[0][0], Y - R) < R * 1.06) & (Z > .60); W = p[rue] - RUEDAS[0]; WN = n[rue]; rr = np.hypot(W[:, 0], W[:, 1]); q = np.clip(g[rue], 0, 1); cr = np.where(rr > .262, .085 + q * .16, np.clip((q - .12) * 1.02 + .05, .04, .86)); WC = np.c_[np.repeat(np.power(cr, 2.2)[:, None], 3, 1), np.where(rr > .262, .06, .15 + .55 * (cr > .3))].astype('f4')
k = ~rue & lejos_eje; NP = {'body': (p[k], n[k], NUBE[k]), 'wheel': (W, WN, WC)}; print('nube', {a: len(b[0]) for a, b in NP.items()})

# ---------- normales del modelo original ----------
for z, T in PZ.items():
    P, N, _ = NP['wheel' if z == 'wheel' else 'body']; tr = cKDTree(P[::2]); V = T.reshape(-1, 8); _, i, j = np.unique(np.round(np.c_[V[:, :3] * 2e4, V[:, 3:6] * 30]), axis=0, return_index=True, return_inverse=True); j = j.ravel()
    d, q = tr.query(V[i, :3], k=16, workers=-1); m = N[::2][q]; w = (np.einsum('ijk,ik->ij', m, V[i, 3:6]) > .55) * np.exp(-(d / .006) ** 2) + 0.; s = (m * w[..., None]).sum(1) + V[i, 3:6] * .15; le = np.linalg.norm(s, axis=1, keepdims=True); s = np.where(le > 1e-6, s / (le + 1e-12), [[0, 1., 0]]); V[:, 3:6] = s[j]; PZ[z] = V.reshape(-1, 3, 8)

# ---------- se recortan los letreros ----------
def corta(pg, d):
    a, b = [], []
    for i in range(len(pg)):
        x, y, dx, dy = pg[i], pg[(i + 1) % len(pg)], d[i], d[(i + 1) % len(pg)]
        if dx >= 0: a.append(x)
        if dx <= 0: b.append(x)
        if dx * dy < 0: h = x + (y - x) * (dx / (dx - dy)); a.append(h); b.append(h)
    return a, b
LTR = {k: [] for k in PZ}
for L_ in LET:
    for z in ('body', 'doorL', 'doorR'):
        T = PZ[z]; u, w_, la, h = lugar(*L_, T[..., :3]); fn = np.cross(T[:, 1, :3] - T[:, 0, :3], T[:, 2, :3] - T[:, 0, :3]); fn /= np.linalg.norm(fn, axis=1, keepdims=True) + 1e-15
        k = la.all(1) & ((fn[:, 2] * L_[1] > .4) if L_[1] else (fn[:, 0] < -.4)) & (u.max(1) > 0) & (u.min(1) < 1) & (w_.max(1) > 0) & (w_.min(1) < 1)
        if not k.any(): continue
        fuera = []
        for tr_ in T[k]:
            pg = list(tr_)
            for lado_ in range(4):
                if len(pg) < 3: break
                a, b, *_ = lugar(*L_, np.array(pg)[:, :3]); pg, o_ = corta(pg, (a, 1 - a, b, 1 - b)[lado_]); fuera += [(o_[0], o_[i], o_[i + 1]) for i in range(1, len(o_) - 1)]
            if len(pg) > 2:
                q = np.array(pg); a, b, *_ = lugar(*L_, q[:, :3]); q[:, 6], q[:, 7] = uv_teja(L_[0], np.clip(a, 0, 1), np.clip(b, 0, 1)); LTR[z] += [(q[0], q[i], q[i + 1]) for i in range(1, len(q) - 1)]
        bien = [t_ for t_ in fuera if np.linalg.norm(np.cross(t_[1][:3] - t_[0][:3], t_[2][:3] - t_[0][:3])) > 1e-9]; PZ[z] = np.concatenate([T[~k], np.array(bien).reshape(-1, 3, 8)]); print(L_[0], L_[1], z, int(k.sum()), 'recortados')

# ---------- retazos y su lugar en la imagen ----------
CH = []
for z, T in PZ.items():
    lab, gr, fn, ar = retazos(T); C = T[..., :3].mean(1)
    for q in np.unique(gr):
        m = np.nonzero(gr == q)[0]; l = lab[m[0]]; ce = (C[m] * ar[m][:, None]).sum(0) / ar[m].sum(); e = 1.
        if z == 'wheel': e = 1.25 if l == 4 else .4
        elif z == 'body':
            if l == 3: e = .16
            elif l in (0, 1): e = 1.45 if abs(ce[0]) > 1.7 else .5
            elif l == 2: e = .30 if ce[1] < 1.0 and ce[0] < -.9 else .8
            if min(np.hypot(ce[0] - r_[0], ce[1] - R) for r_ in RUEDAS) < R * 1.15: e = .2
        CH.append((z, m, l, e))
def acomoda(k):
    L_ = []
    for i, (z, m, l, e) in enumerate(CH):
        a, b = PR[l]; P = PZ[z][m][..., :3]; lo = P[..., [a, b]].min((0, 1)); hi = P[..., [a, b]].max((0, 1)); w, h = np.ceil((hi - lo) * k * e).astype(int) + 1 + 2 * PAD; L_.append((i, w, h, lo))
    L_.sort(key=lambda r: (-min(r[1], r[2]), -max(r[1], r[2]))); cielo = np.full(TEX, FRANJA + LEJ); pos = {}
    for i, w, h, lo in L_:
        best = None
        for rot in (0, 1):
            ww, hh = (h, w) if rot else (w, h)
            if ww > TEX: continue
            a = np.lib.stride_tricks.sliding_window_view(cielo, ww).max(1); x = int(np.argmin(a)); y = int(a[x])
            if y + hh <= TEX and (best is None or y + hh < best[0]): best = (y + hh, x, y, rot, ww)
        if best is None: return None
        t_, x, y, rot, ww = best; cielo[x:x + ww] = t_; pos[i] = (x, y, rot, lo)
    return pos
lo_, hi_ = 60., 900.
for _ in range(12):
    k = (lo_ + hi_) / 2; q = acomoda(k)
    if q: lo_, POS = k, q
    else: hi_ = k
K = lo_; print('retazos', len(CH), 'puntos por metro', round(K))

# ---------- color de cada punto de la imagen ----------
N_ = TEX * SS; BUF = np.zeros((N_, N_, 4), 'f4'); LL = np.zeros((N_, N_), bool); PEND = {'body': [], 'wheel': []}; W6 = np.r_[np.ones(3), np.full(3, .02)]
for i, (z, mm, l, e) in enumerate(CH):
    a, b = PR[l]; T = PZ[z][mm]; x, y, rot, lo = POS[i]; uv = (T[..., [a, b]] - lo) * K * e + PAD + .5
    if rot: uv = uv[..., ::-1]
    uv = uv + [x, y]; T[..., 6:8] = uv / TEX; PZ[z][mm] = T
    t_, xx, yy, w = raster(uv[..., 0] * SS, uv[..., 1] * SS, .06); w = np.clip(w, 0, 1); w /= w.sum(1, keepdims=True); q = np.einsum('ij,ijk->ik', w, T[t_][..., :6]); q[:, 3:] /= np.linalg.norm(q[:, 3:], axis=1, keepdims=True) + 1e-9
    PEND['wheel' if z == 'wheel' else 'body'].append((yy, xx, q)); LL[yy, xx] = True
for z, Q in PEND.items():
    yy, xx, q = (np.concatenate([a[i] for a in Q]) for i in range(3)); P, N, C = NP[z]; arb = cKDTree(np.c_[P, N] * W6, balanced_tree=False, compact_nodes=False)
    a = np.median(C[arb.query(q * W6, k=5, workers=-1, eps=.15)[1]], 1)
    if z == 'body':  # por dentro de los pasos de rueda solo hay plástico oscuro
        for xr in (RUEDAS[0][0], RUEDAS[2][0]):
            dx, dy = q[:, 0] - xr, q[:, 1] - R; ra = np.hypot(dx, dy) + 1e-6; ha = (q[:, 3] * dx + q[:, 4] * dy) / ra; k = (np.abs(q[:, 2]) < .93) & (q[:, 1] < 1.0) & ((np.abs(q[:, 5]) < .6) & (ra < R * 1.45) & (ha < -.1) | (ra < R * 1.22)); a[k] = [.006, .006, .007, .05]
    BUF[yy, xx] = a
def achica(a, w, k):
    m = N_ // k; f_ = lambda q: q.reshape(m, k, m, k, -1).mean((1, 3)); Wt = f_(w[..., None].astype('f4')); A = f_(a * w[..., None]); ok = Wt[..., 0] > 1e-3; A[ok] /= Wt[ok]
    for _ in range(30):
        if ok.all(): break
        s = np.zeros_like(A); c_ = np.zeros(ok.shape, 'f4')
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1): q = np.roll(ok, (dy, dx), (0, 1)); s += np.roll(A, (dy, dx), (0, 1)) * q[..., None]; c_ += q
        nw = ~ok & (c_ > 0); A[nw] = s[nw] / c_[nw][..., None]; ok |= nw
    A[~ok] = .7; return A
A = achica(BUF, LL, SS); col = np.clip(np.power(np.clip(A[..., :3], 0, 1), 1 / 2.2) * 255 + .5, 0, 255).astype('u1'); br = A[..., 3]
FC, FG = franja(LAM); col[:FRANJA] = FC; br[:FRANJA] = FG
br = br.reshape(TEX // 2, 2, TEX // 2, 2).mean((1, 3)); m1 = np.zeros((TEX // 2, TEX // 2, 3), 'u1'); m1[..., 1] = np.round(np.clip(br, 0, 1) * 15) * 17
Image.fromarray(col).save(f'{OUT}/{WHO}.png'); Image.fromarray(col).save(f'{OUT}/{WHO}.webp', quality=86, method=6); Image.fromarray(m1).save(f'{OUT}/{WHO}-m.webp', lossless=True, quality=100, method=6)
for z, L_ in LTR.items():
    if L_: PZ[z] = np.concatenate([PZ[z], np.array(L_)])
PZ['fondo'] = lee(SRC, 'fondo'); PZ['fondo'][..., 6:8] = uv_tono('hueco'); PZ['extra'] = lee(LIV, 'extra'); PZ['head'] = lee(LIV, 'head'); PZ['tail'] = lee(LIV, 'tail')
for k in ('head', 'tail'): PZ[k][..., 6:8] = uv_tono({'head': 'luz', 'tail': 'rojo'}[k])
for k, a in PZ.items(): a.reshape(-1, 8).astype('f4').tofile(f'{OUT}/{WHO}-{k}.bin')
shutil.copy(f'{SRC}/{WHO}.json', OUT); print({k: len(a) for k, a in PZ.items()}, {k: os.path.getsize(f'{OUT}/{k}') // 1024 for k in (f'{WHO}.webp', f'{WHO}-m.webp')}, 'KB')
