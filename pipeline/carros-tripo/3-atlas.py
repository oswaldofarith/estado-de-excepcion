# 3) (el H6 y el Sonata) Dibujo nuevo para la malla ya aligerada: parte cada pieza en retazos según hacia dónde mira, los acomoda en
# una sola imagen y copia el color, la máscara y el brillo desde el modelo original (<quién>-tex.npz de 1-partes.py). Necesita scipy.
# Uso: python3 -I 3-atlas.py carpeta-de-1-partes carpeta-liviana carpeta-de-salida [tamaño]
import sys, os, json, shutil, glob
AQUI = os.path.dirname(os.path.abspath(__file__)); sys.path.append(os.path.join(AQUI, '..'))
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from fuera import fuera  # los recortes de las láminas están fuera del repositorio
SRC, LIV, OUT = sys.argv[1:4]; TEX = int(sys.argv[4]) if len(sys.argv) > 4 else 1536; SS = 2; PAD = 3
os.makedirs(OUT, exist_ok=True)
WHO = os.path.basename(glob.glob(f'{SRC}/*-tex.npz')[0])[:-8]; PARR = os.path.exists(f'{SRC}/{WHO}-parrilla.bin')
lee = lambda d, k: np.fromfile(f'{d}/{WHO}-{k}.bin', np.float32).reshape(-1, 3, 8).astype(float)
PZ = {k: lee(LIV, k) for k in ('body', 'doorL', 'doorR', 'wheel')}
if PARR: PZ['parrilla'] = lee(SRC, 'parrilla')
AX = np.array([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], float)
PR = [(2, 1), (2, 1), (0, 2), (0, 2), (0, 1), (0, 1)]  # ejes de la imagen de cada dirección

def unir(n, a, b):  # etiquetas de grupos conectados
    lab = np.arange(n)
    while True:
        m = np.minimum(lab[a], lab[b]); q = lab.copy(); np.minimum.at(q, a, m); np.minimum.at(q, b, m); q = q[q]
        if (q == lab).all(): return lab
        lab = q
def retazos(T):
    P = T[..., :3]; fn = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); ar = np.linalg.norm(fn, axis=1) + 1e-15; fn /= ar[:, None]
    _, E = np.unique(np.round(P.reshape(-1, 3) * 2e4), axis=0, return_inverse=True); E = E.ravel().reshape(-1, 3)
    e = np.sort(np.concatenate([E[:, [0, 1]], E[:, [1, 2]], E[:, [2, 0]]]), 1); t = np.tile(np.arange(len(T)), 3)
    o = np.lexsort((e[:, 1], e[:, 0])); s = (e[o][1:] == e[o][:-1]).all(1); A, B = t[o][:-1][s], t[o][1:][s]
    d = fn @ AX.T; lab = d.argmax(1)
    for _ in range(12):  # los triángulos sueltos se pasan al lado de sus vecinos si miran más o menos igual
        v = np.zeros((len(T), 6)); np.add.at(v, (A, lab[B]), 1); np.add.at(v, (B, lab[A]), 1)
        v[np.arange(len(T)), lab] += .6; v[d < .42] = -1; n = v.argmax(1); n = np.where(v.max(1) > 0, n, lab)
        if (n == lab).all(): break
        lab = n
    for tope in (.0004, .0015, .004):  # y los retazos chiquitos se juntan con el vecino aunque miren algo de lado
        k = lab[A] == lab[B]; g = unir(len(T), A[k], B[k]); chico = np.bincount(g, ar / 2, len(T))[g] < tope; v = np.zeros((len(T), 6))
        x = ~k & chico[A] & (~chico[B] | (g[B] < g[A])); np.add.at(v, (g[A[x]], lab[B[x]]), 1); x = ~k & chico[B] & (~chico[A] | (g[A] < g[B])); np.add.at(v, (g[B[x]], lab[A[x]]), 1)
        peor = np.full((len(T), 6), 9.); np.minimum.at(peor, g, d); v[peor < .10] = 0; n = v[g].argmax(1); lab = np.where(v[g].max(1) > 0, n, lab)
    # la luneta, inclinada, va entera mirando hacia atrás: desde arriba la tapa el alerón y tomaría su pintura
    C = P.mean(1)
    if WHO == 'h6': lab[(C[:, 0] < -1.80) & (np.abs(C[:, 2]) < .62) & (C[:, 1] > 1.29) & (C[:, 1] < 1.60) & (d[:, 1] > .10)] = 1
    capa = np.zeros(len(T), int)
    for _ in range(5):  # si un retazo se tapa a sí mismo, lo de más atrás se va aparte
        k = (lab[A] == lab[B]) & (capa[A] == capa[B]); g = unir(len(T), A[k], B[k]); R = 250.; mov = 0
        for l in range(6):
            m = np.nonzero(lab == l)[0]
            if not len(m): continue
            i, j = PR[l]; u = P[m][:, :, i] * R; v = P[m][:, :, j] * R; dep = P[m].mean(1) @ AX[l]
            tt, xx, yy = raster(u, v); gg = g[m][tt]
            key = np.stack([gg, xx, yy], 1); q = np.lexsort((-dep[tt], yy, xx, gg)); key = key[q]; tq = tt[q]
            seg = np.r_[False, (key[1:] == key[:-1]).all(1)]; tapados = np.bincount(tq[seg], minlength=len(m)); tot = np.bincount(tq, minlength=len(m))
            mal = (tapados > .35 * tot) & (tapados >= 3)
            capa[m[mal]] += 1; mov += mal.sum()
        if not mov: break
    k = (lab[A] == lab[B]) & (capa[A] == capa[B]); return lab, unir(len(T), A[k], B[k]), fn, ar / 2
def raster(u, v, holgura=0.):  # centros de punto dentro de cada triángulo (y un pelito por fuera)
    x0 = np.floor(u.min(1) - .5).astype(int); x1 = np.ceil(u.max(1) + .5).astype(int); y0 = np.floor(v.min(1) - .5).astype(int); y1 = np.ceil(v.max(1) + .5).astype(int)
    w = x1 - x0 + 1; n = w * (y1 - y0 + 1); t = np.repeat(np.arange(len(u)), n); c = np.r_[0, np.cumsum(n)]; k = np.arange(len(t)) - np.repeat(c[:-1], n)
    xx = x0[t] + k % w[t]; yy = y0[t] + k // w[t]; ar = (u[:, 1] - u[:, 0]) * (v[:, 2] - v[:, 0]) - (v[:, 1] - v[:, 0]) * (u[:, 2] - u[:, 0]); ar = np.where(np.abs(ar) < 1e-12, 1e-12, ar)
    W = bari(u, v, t, xx + .5, yy + .5, ar); m = (W >= -holgura).all(1); return (t[m], xx[m], yy[m]) if not holgura else (t[m], xx[m], yy[m], W[m])
def bari(u, v, t, x, y, ar):
    w0 = ((u[t, 1] - x) * (v[t, 2] - y) - (v[t, 1] - y) * (u[t, 2] - x)) / ar[t]; w1 = ((u[t, 2] - x) * (v[t, 0] - y) - (v[t, 2] - y) * (u[t, 0] - x)) / ar[t]
    return np.stack([w0, w1, 1 - w0 - w1], 1)

meta = json.load(open(f'{SRC}/{WHO}.json')); RU = meta['wheel']['pos']; RR = meta['wheel']['r']
CH = []  # (pieza, triángulos, dirección, tamaño relativo)
for pz, T in PZ.items():
    if pz == 'parrilla': CH.append((pz, np.arange(len(T)), 0, 1.5)); continue
    lab, g, fn, ar = retazos(T); C = T[..., :3].mean(1)
    for q in np.unique(g):
        m = np.nonzero(g == q)[0]; l = lab[m[0]]; c = (C[m] * ar[m][:, None]).sum(0) / ar[m].sum(); s = 1.
        if pz == 'wheel': s = 1.15 if l == 4 else .3
        elif pz == 'body':
            if l == 3: s = .16
            elif l in (0, 1): s = 1.4 if abs(c[0]) > 1.7 else .4
            elif l == 2: s = .8
            if min(np.hypot(c[0] - r[0], c[1] - r[1]) for r in RU) < RR * 1.15 and (np.hypot(C[m][:, 0] - (RU[0][0] if c[0] > 0 else RU[2][0]), C[m][:, 1] - RR).max() < RR * 1.30): s = .2  # adentro del paso de rueda
        CH.append((pz, m, l, s))
print('retazos', len(CH))
def acomoda(k):  # rectángulos en una línea de cielo; None si no caben
    L = []
    for i, (pz, m, l, s) in enumerate(CH):
        a, b = PR[l]; P = PZ[pz][m][..., :3]; lo = P[..., [a, b]].min((0, 1)); hi = P[..., [a, b]].max((0, 1)); w, h = np.ceil((hi - lo) * k * s).astype(int) + 1 + 2 * PAD
        L.append([i, w, h, lo, h > w])
    L.sort(key=lambda r: (-min(r[1], r[2]), -max(r[1], r[2]))); sky = np.zeros(TEX, int); sky[:16] = 16; pos = {}  # esquina: el tono oscuro del fondo
    for i, w, h, lo, gira in L:
        best = None
        for rot in (0, 1):
            ww, hh = (h, w) if rot else (w, h)
            if ww > TEX: continue
            v = np.lib.stride_tricks.sliding_window_view(sky, ww).max(1); x = int(np.argmin(v)); y = int(v[x])
            if y + hh <= TEX and (best is None or y + hh < best[0]): best = (y + hh, x, y, rot, ww)
        if best is None: return None
        t, x, y, rot, ww = best; sky[x:x + ww] = t; pos[i] = (x, y, rot, lo)
    return pos
lo, hi = 60., 900.
for _ in range(13):
    k = (lo + hi) / 2; r = acomoda(k)
    if r: lo, POS = k, r
    else: hi = k
K = lo; print('puntos por metro', round(K))

D = np.load(f'{SRC}/{WHO}-tex.npz'); N = TEX * SS; BUF = np.zeros((N, N, 5), np.float32); LL = np.zeros((N, N), bool)
W6 = np.r_[np.ones(3), np.full(3, .02)]; PEND = {'body': [], 'wheel': []}
LOGO = np.asarray(Image.open(fuera('carros-tripo/h6-logos.png') if WHO == 'h6' else os.path.join(AQUI, f'{WHO}-logos.png'))).astype(float)
def pega(a, u, v):  # lee el logo con suavizado; u hacia la derecha, v hacia abajo, de 0 a 1
    h, w = a.shape; x = np.clip(u * w - .5, 0, w - 1.001); y = np.clip(v * h - .5, 0, h - 1.001); i, j = y.astype(int), x.astype(int); f, g = y - i, x - j
    return (a[i, j] * (1 - g) + a[i, j + 1] * g) * (1 - f) + (a[i + 1, j] * (1 - g) + a[i + 1, j + 1] * g) * f
aLin = lambda a: np.power(np.clip(a, 0, 255) / 255, 2.2)
if PARR: G = D['body']; m = (G[:, 0] > 2.05) & (G[:, 1] > .68) & (G[:, 1] < 1.02) & (np.abs(G[:, 2]) < .58); CE = .0028
if PARR: gi = ((G[m, 1] - .67) / CE).astype(int); gj = ((G[m, 2] + .6) / CE).astype(int); o = np.argsort(G[m, 0]); FR = np.zeros((140, 440, 5), np.float32); FR[..., :3] = .004; FR[gi[o], gj[o]] = D['bodyc'][m][o]
for i, (pz, mm, l, s) in enumerate(CH):
    a, b = PR[l]; T = PZ[pz][mm]; x, y, rot, lo = POS[i]; uv = (T[..., [a, b]] - lo) * K * s + PAD + .5
    if rot: uv = uv[..., ::-1]
    uv = uv + [x, y]; T[..., 6:8] = uv / TEX; PZ[pz][mm] = T
    t, xx, yy, W = raster(uv[..., 0] * SS, uv[..., 1] * SS, .06); W = np.clip(W, 0, 1); W /= W.sum(1, keepdims=True); ok = (xx >= 0) & (yy >= 0) & (xx < N) & (yy < N); t, xx, yy, W = t[ok], xx[ok], yy[ok], W[ok]
    p = np.einsum('ij,ijk->ik', W, T[t][..., :6]); p[:, 3:] /= np.linalg.norm(p[:, 3:], axis=1, keepdims=True) + 1e-9
    if pz == 'parrilla':
        c = FR[((p[:, 1] - .67) / CE).astype(int).clip(0, 139), ((p[:, 2] + .6) / CE).astype(int).clip(0, 439)]; c[:, 3] = 0
        u, v = (.172 - p[:, 2]) / .344, (.962 - p[:, 1]) / .098; k = (u > 0) & (u < 1) & (v > 0) & (v < 1); L = aLin(pega(LOGO[:24, :106], u[k], v[k])); c[k, :3] = L[:, None]; c[k, 4] = .5; BUF[yy, xx] = c
    else: PEND['wheel' if pz == 'wheel' else 'body'].append((yy, xx, p, np.full(len(p), l if pz != 'wheel' else 9)))
    LL[yy, xx] = True
for w, Q in PEND.items():
    yy, xx, p, atras = (np.concatenate([q[i] for q in Q]) for i in range(4)); arb = cKDTree(D[w] * W6, balanced_tree=False)
    c = D[w + 'c'][arb.query(p * W6, k=5, workers=-1, eps=.1)[1]]; c = np.median(c, 1)
    if w == 'body':
            for xr in (RU[0][0], RU[2][0]):  # por dentro de los pasos de rueda no hay pintura, solo plástico oscuro
                dx, dy = p[:, 0] - xr, p[:, 1] - RR; ra = np.hypot(dx, dy) + 1e-6; ha = (p[:, 3] * dx + p[:, 4] * dy) / ra
                k = (c[:, 3] > .12) & (np.abs(p[:, 2]) < .97) & ((ra < RR * (1.17 if WHO == 'h6' else 1.12)) | (ra < RR * 1.32) & (np.abs(p[:, 2]) < .90) | (ra < RR * 1.6) & (np.abs(p[:, 2]) < .87) & (ha < 0)) & ((WHO == 'h6') | (np.abs(p[:, 5]) < .6)); c[k] = [.008, .008, .009, 0, .05]
            for (z0, z1, y1, y0), R_ in () if WHO != 'h6' else (((-.370, .362, 1.103, 1.043), (24, 44, 238)), ((-.606, -.522, .862, .826), (44, 57, 27))):
                u, v = (p[:, 2] - z0) / (z1 - z0), (y1 - p[:, 1]) / (y1 - y0); o = .03 / (z1 - z0); k = (atras == 1) & (u > -o) & (u < 1 + o) & (v > -.25) & (v < 1.25) & (p[:, 0] < -2.0)
                if not k.any(): continue
                li = c[k & (c[:, 3] > .95)]; c[k] = np.median(li, 0) if len(li) else c[k]; al = pega(LOGO[R_[0]:R_[1], :R_[2]], u[k], v[k]) * ((u[k] > 0) & (u[k] < 1) & (v[k] > 0) & (v[k] < 1)) / 255
                al = al[:, None]; c[k] = c[k] * (1 - al) + np.array([.60, .61, .62, 0, .6]) * al
            if WHO == 'sonata':  # la parrilla y su marco salieron con las barras rotas: se pinta la de la vista de frente de la hoja, que calza encima
                SY, SZ = 4.9496 * .958, 4.9496 * .948; my, mz = (p[:, 1] - .0862 * SY - RR) / SY, -p[:, 2] / SZ; adel = (p[:, 0] > 2.05) & (p[:, 3] > -.3)
                V = [(-.1045, -.0050), (-.0918, .0104), (-.0760, .0122), (.0760, .0122), (.0918, .0104), (.1045, -.0050), (.0755, -.0722), (.0685, -.0780), (-.0685, -.0780), (-.0755, -.0722)]
                def dentro(V):
                    r = np.zeros(len(p), bool)
                    for i in range(len(V)): (x0, y0), (x1, y1) = V[i], V[(i + 1) % len(V)]; r ^= ((y0 > my) != (y1 > my)) & (mz < (x1 - x0) * (my - y0) / (y1 - y0 + 1e-12) + x0)
                    return r
                k = dentro(V) & adel; borde = dentro([(a * 1.05, (b + .033) * 1.07 - .033) for a, b in V]) & adel & ~k; FOTO = np.asarray(Image.open(fuera('carros-tripo/sonata-parrilla.png'))).astype(float)
                c[borde & (c[:, 3] < .95)] = np.median(c[borde & (c[:, 3] > .95)], 0)  # la orilla del marco viejo que asoma, del color del carro
                q = np.stack([pega(FOTO[..., i], (.112 + mz[k]) / .224, (.0135 - my[k]) / .0945) for i in range(3)], 1); lu = q @ [.3, .59, .11]
                c[k] = np.concatenate([aLin(q), np.zeros((len(q), 1)), np.clip((lu - 50) / 160, .08, .7)[:, None]], 1)
            if WHO == 'sonata':  # los letreros, vueltos a escribir: (dónde está, hacia dónde se lee, centro, alto del centro, ancho, recorte)
                for k0, eje, ini, cen, alto_, ancho, (r0, r1, c0, c1) in (((atras == 1), 2, 1, -.4305, .7520, .223, (0, 40, 0, 240)), ((atras == 1), 2, 1, .4640, .7600, .160, (0, 110, 250, 450)),
                                                                   ((atras == 4), 0, 1, 1.095, .7160, .200, (0, 64, 456, 756)), ((atras == 5), 0, -1, 1.095, .7160, .200, (0, 64, 456, 756))):
                    A4 = LOGO[r0:r1, c0:c1]; f_, k_ = np.nonzero(A4[..., 3] > 40); A4 = A4[f_.min():f_.max() + 1, k_.min():k_.max() + 1]; h_ = ancho * A4.shape[0] / A4.shape[1]
                    u = (p[:, eje] - cen) * ini / ancho + .5; v = (alto_ - p[:, 1]) / h_ + .5; k = k0 & (u > 0) & (u < 1) & (v > 0) & (v < 1) & ((p[:, 0] < -2.0) if eje == 2 else (np.abs(p[:, 2]) > .8))
                    if not k.any(): print('letrero sin lugar'); continue
                    if r1 == 40:  # el cromado sobre plateado no se lee sin su sombra
                        so = np.zeros((A4.shape[0] + 16, A4.shape[1] + 16)); so[8:-8, 8:-8] = A4[..., 3]; so = sum(np.roll(so, (i, j), (0, 1)) for i, j in ((3, 2), (5, 3), (-2, 0), (0, -2), (2, 4))) / 3
                        us = (u - .5) * A4.shape[1] / so.shape[1] + .5; vs = (v - .5) * A4.shape[0] / so.shape[0] + .5; ks = k0 & (us > 0) & (us < 1) & (vs > 0) & (vs < 1) & (p[:, 0] < -2.0)
                        sa = np.clip(pega(so, us[ks], vs[ks]) / 255, 0, 1)[:, None] * .75; c[ks] = c[ks] * (1 - sa) + np.array([.045, .047, .052, 0, .3]) * sa
                    q = np.stack([pega(A4[..., i], u[k], v[k]) for i in range(4)], 1); al = q[:, 3:] / 255; c[k] = c[k] * (1 - al) + np.concatenate([aLin(q[:, :3]), np.zeros_like(al), np.full_like(al, .55)], 1) * al
    BUF[yy, xx] = c
print('imagen usada %.0f %%' % (LL.mean() * 100))
BUF[:14 * SS, :14 * SS] = [.0035, .0035, .004, 0, .05]; LL[:14 * SS, :14 * SS] = True
def achica(a, w, k):
    n = N // k; f = lambda q: q.reshape(n, k, n, k, -1).mean((1, 3)); W = f(w[..., None].astype(np.float32)); A = f(a * w[..., None]); ok = W[..., 0] > 1e-3; A[ok] /= W[ok]
    for _ in range(40):
        if ok.all(): break
        s = np.zeros_like(A); c = np.zeros(ok.shape, np.float32)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1): o = np.roll(ok, (dy, dx), (0, 1)); s += np.roll(A, (dy, dx), (0, 1)) * o[..., None]; c += o
        nw = ~ok & (c > 0); A[nw] = s[nw] / c[nw][..., None]; ok |= nw
    A[~ok] = 0; return A
c1 = np.clip(np.power(np.clip(achica(BUF[..., :3], LL, SS), 0, 1), 1 / 2.2) * 255 + .5, 0, 255).astype(np.uint8)
m1 = achica(np.concatenate([BUF[..., 3:], np.zeros_like(BUF[..., :1])], -1), LL, SS * 2) * 255; m1 = (np.round(np.clip(m1, 0, 255) / 17) * 17).astype(np.uint8)
Image.fromarray(c1).save(f'{OUT}/{WHO}.png'); Image.fromarray(m1).save(f'{OUT}/{WHO}-m.png')
Image.fromarray(c1).save(f'{OUT}/{WHO}.webp', quality=84, method=6); Image.fromarray(m1).save(f'{OUT}/{WHO}-m.webp', lossless=True, quality=100, method=6)
if PARR: PZ['body'] = np.concatenate([PZ['body'], PZ.pop('parrilla')])
f = lee(SRC, 'fondo'); f[..., 6:8] = 7 / TEX
for k, v in list(PZ.items()) + [('fondo', f)]: v.reshape(-1, 8).astype(np.float32).tofile(f'{OUT}/{WHO}-{k}.bin')
for k in ('head', 'tail'): shutil.copy(f'{LIV}/{WHO}-{k}.bin', OUT)
shutil.copy(f'{SRC}/{WHO}.json', OUT); print({k: os.path.getsize(f'{OUT}/{k}') // 1024 for k in (f'{WHO}.webp', f'{WHO}-m.webp')}, 'KB')
