# 3) Lo que se hace a mano, en metros y con las medidas de las láminas: portaescalera de tubo, escalera naranja con sus peldaños,
# caja de herramientas de aluminio, pared del balde, lámina de la parrilla, pasos de rueda y placas. Deja poer-extra.bin.
# Uso: python3 3-arma.py carpeta-de-1-partes carpeta-de-salida
import sys, os
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from base import *
from tejas import uv_tono, uv_teja
SRC, OUT = sys.argv[1:3]; os.makedirs(OUT, exist_ok=True); V = []
def tri(p, n, uv): V.extend(np.r_[a, b, c] for a, b, c in zip(p, n, uv))
def cuad(p, uv, n=None):  # cuatro esquinas, antihorario visto de afuera; uv = tono o cuatro pares
    p = np.asarray(p, float); m = np.cross(p[1] - p[0], p[2] - p[0]); m = m / np.linalg.norm(m); n = [m] * 4 if n is None else n; uv = [uv] * 4 if np.ndim(uv[0]) == 0 else uv
    for t in ((0, 1, 2), (0, 2, 3)): tri([p[i] for i in t], [n[i] for i in t], [uv[i] for i in t])
def caja(x0, x1, y0, y1, z0, z1, tono, quita='', teja=None):
    c = lambda i, j, k: ((x0, x1)[i], (y0, y1)[j], (z0, z1)[k])
    C = {'x+': [(1, 0, 1), (1, 0, 0), (1, 1, 0), (1, 1, 1)], 'x-': [(0, 0, 0), (0, 0, 1), (0, 1, 1), (0, 1, 0)], 'y+': [(0, 1, 1), (1, 1, 1), (1, 1, 0), (0, 1, 0)], 'y-': [(0, 0, 0), (1, 0, 0), (1, 0, 1), (0, 0, 1)], 'z+': [(0, 0, 1), (1, 0, 1), (1, 1, 1), (0, 1, 1)], 'z-': [(1, 0, 0), (0, 0, 0), (0, 1, 0), (1, 1, 0)]}
    for k, q in C.items():
        if k in quita.split(): continue
        p = [c(*i) for i in q]
        if teja:  # el labrado se repite partiendo la cara en cuadros de «teja» metros
            a, b, d = (np.array(p[i]) for i in (0, 1, 3)); w, h = np.linalg.norm(b - a), np.linalg.norm(d - a); nu, nv = max(1, round(w / teja)), max(1, round(h / teja)); fu, fv = min(1, w / nu / teja), min(1, h / nv / teja)
            for i in range(nu):
                for j in range(nv): cuad([a + (b - a) * u / nu + (d - a) * v / nv for u, v in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))], [uv_teja('rombo', u, v) for u, v in ((.01, .99), (.01 + .98 * fu, .99), (.01 + .98 * fu, .99 - .98 * fv), (.01, .99 - .98 * fv))])
        else: cuad(p, uv_tono(tono))
def tubo(L, r, tono, k=8, cierra=False, tapa=True):  # tubo por una línea de puntos, con codos en inglete
    L = [np.asarray(p, float) for p in L]; m = len(L); uv = uv_tono(tono); A = []; ref = None
    for i in range(m):
        a = L[i] - L[i - 1] if i or cierra else L[1] - L[0]; b = L[(i + 1) % m] - L[i] if i < m - 1 or cierra else a; a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); t = a + b; t /= np.linalg.norm(t); co = t @ a
        if ref is None: ref = np.array([0, 1., 0]) if abs(t[1]) < .9 else np.array([1., 0, 0])
        u = np.cross(t, ref); u /= np.linalg.norm(u); w = np.cross(u, t); ref = w; an = np.arange(k) * 2 * np.pi / k; n = np.cos(an)[:, None] * u + np.sin(an)[:, None] * w; q = a - b; est = np.zeros(3)
        if np.linalg.norm(q) > 1e-3: est = q / np.linalg.norm(q)
        A.append((L[i] + r * (n + (n @ est)[:, None] * est * (1 / co - 1)), n, t))
    for i in range(m if cierra else m - 1):
        (P, N, _), (Q, M, _) = A[i], A[(i + 1) % m]; o = 0
        if cierra and i == m - 1: o = int(np.argmin(np.linalg.norm(Q - P[0] - (A[0][0].mean(0) - P.mean(0)), axis=1)))
        for j in range(k): j1 = (j + 1) % k; cuad([P[j], Q[(j + o) % k], Q[(j1 + o) % k], P[j1]][::-1], uv, [N[j], M[(j + o) % k], M[(j1 + o) % k], N[j1]][::-1])
    if tapa and not cierra:
        for (P, N, t), s in ((A[0], -1), (A[-1], 1)):
            for j in range(1, k - 1): q = [P[0], P[j], P[j + 1]]; tri(q if s < 0 else q[::-1], [t * s] * 3, [uv] * 3)

# ---------- portaescalera ----------
YA, YB, ZR, PX = 1.967, 2.085, .645, (-1.01, -2.37); f, a = -.18, -2.65; c = .07
tubo([(f - c, YA, -ZR), (f, YA, -ZR + c), (f, YA, ZR - c), (f - c, YA, ZR), (a + c, YA, ZR), (a, YA, ZR - c), (a, YA, -ZR + c), (a + c, YA, -ZR)], .025, 'tubo', 8, True)
for s in (1, -1):
    tubo([(f - .10, YA + .01, s * ZR), (f - .34, YB, s * ZR), (a + .20, YB, s * ZR), (a + .03, YA + .01, s * ZR)], .021, 'tubo', 6, tapa=False)
    for x in PX:
        tubo([(x, 1.37, s * .765), (x, YA, s * .625)], .034, 'tubo', 8); tubo([(x, YA, s * ZR), (x, YB, s * ZR)], .019, 'tubo', 6, tapa=False)
        d = .28 if x > -1.5 else -.28; tubo([(x, 1.78, s * .672), (x + d, YA - .012, s * ZR)], .017, 'tubo', 6, tapa=False)     # tirante
        caja(x - .075, x + .075, 1.342, 1.380, s * .765 - .048, s * .765 + .048, 'herraje', 'y-')
        for dx in (-.055, .055): caja(x + dx - .011, x + dx + .011, 1.380, 1.392, s * .765 - .011, s * .765 + .011, 'tubo', 'y-')
        caja(x - .042, x + .042, YA - .034, YA + .034, s * ZR - .034, s * ZR + .034, 'tubo')
for x in PX: tubo([(x, YA, -ZR), (x, YA, ZR)], .025, 'tubo', 8, tapa=False)

# ---------- escalera ----------
X0, X1, Y0, Y1, Z0, Z1 = -2.865, .58, 1.994, 2.146, .092, .540; e = .008; ala = .036; n = 12; PE = [X0 + .16 + i * (X1 - X0 - .32) / (n - 1) for i in range(n)]
for z, s in ((Z0, 1), (Z1, -1)):  # el riel es una canal: el alma por fuera y las alas hacia adentro
    z0, z1 = sorted((z, z + s * e)); caja(X0, X1, Y0, Y1, z0, z1, 'naranja')
    for y in (Y0, Y1 - e): z0, z1 = sorted((z + s * e, z + s * ala)); caja(X0, X1, y, y + e, z0, z1, 'naranja', 'z-' if s > 0 else 'z+')
    for x0, x1 in ((X0 - .035, X0 + .05), (X1 - .05, X1 + .035)): z0, z1 = sorted((z - s * .006, z + s * (ala + .004))); caja(x0, x1, Y0 - .006, Y1 + .006, z0, z1, 'tapon')
    for i, x in enumerate(PE):  # remache de cada peldaño, y los huecos entre uno y otro
        for xx, r, t in ((x, .017, 'peldano'), (x + (PE[1] - PE[0]) / 2, .012, 'hueco')):
            if xx > X1 - .08: continue
            o = np.array([xx, (Y0 + Y1) / 2, z - s * .0025]); q = [o + r * np.array([np.cos(g), np.sin(g), 0]) for g in np.arange(6) * np.pi / 3]
            for j in range(1, 5): w = [q[0], q[j], q[j + 1]]; tri(w if s < 0 else w[::-1], [(0, 0, -s)] * 3, [uv_tono(t)] * 3)
for x in PE: tubo([(x, (Y0 + Y1) / 2, Z0 + e), (x, (Y0 + Y1) / 2, Z1 - e)], .0165, 'peldano', 6, tapa=False)
for x in PX:  # correas que la amarran al travesaño
    for z in (Z0, Z1): caja(x - .024, x + .024, YA - .03, Y1 + .012, z - .012 if z == Z0 else z - .006, z + .006 if z == Z0 else z + .012, 'negro')
    caja(x - .024, x + .024, Y1 + .001, Y1 + .012, Z0, Z1, 'negro')

# ---------- caja de herramientas y pared del balde ----------
caja(-1.455, -.985, .84, 1.40, -.57, .57, 'alu', 'y- x+', teja=.28)
for z0, z1, q in ((-.70, -.57, 'y- x+ z+'), (.57, .70, 'y- x+ z-')): caja(-1.455, -.985, .895, 1.40, z0, z1, 'alu', q, teja=.28)   # sobre el paso de rueda
caja(-1.475, -.970, 1.40, 1.515, -.705, .705, 'alu', 'x+', teja=.235)
caja(-1.482, -1.475, 1.394, 1.412, -.705, .705, 'cierre')
for z in (-.45, .45): caja(-1.497, -1.475, 1.33, 1.46, z - .035, z + .035, 'cierre', 'x+'); caja(-1.505, -1.497, 1.36, 1.40, z - .02, z + .02, 'peldano', 'x+')
caja(-.965, -.935, .78, 1.385, -.79, .79, 'negro', 'y-')

# ---------- parrilla ----------
g = np.load(f'{SRC}/parrilla.npy'); z, y, x = g[:, 2], g[:, 1] - .9, g[:, 0]; A = lambda z, y: np.stack([np.ones_like(z), z * z, z ** 4, y, y * y], -1); ok = np.ones(len(g), bool)
for _ in range(8): k = np.linalg.lstsq(A(z, y)[ok], x[ok], rcond=None)[0]; r = x - A(z, y) @ k; ok = (r > -.02) & (r < .05)
hoja = lambda z, y: A(z, y - .9) @ k - .012; print('parrilla: curva', np.round(k, 3), 'desvío', round(float(r[ok].std()), 4))
py = np.array([p[1] for p in PARR]); pz = np.array([p[0] for p in PARR]); lev = np.linspace(py.min() + .002, py.max() - .002, 9)
def media(y): q = [pz[i] + (pz[(i + 1) % len(pz)] - pz[i]) * (y - py[i]) / (py[(i + 1) % len(py)] - py[i]) for i in range(len(py)) if (py[i] > y) != (py[(i + 1) % len(py)] > y)]; return max(map(abs, q)) + .016
gr = [[np.array([hoja(np.float64(z), np.float64(y)), y, z]) for z in np.linspace(-media(y), media(y), 15)] for y in lev]; gr[0] = [p - [0, .012, 0] for p in gr[0]]; gr[-1] = [p + [0, .012, 0] for p in gr[-1]]; cz = max(abs(p[2]) for q in gr for p in q); uvp = lambda p: uv_teja('parrilla', .5 - p[2] / cz * .495, np.clip((lev[-1] - p[1]) / (lev[-1] - lev[0]), 0, 1) * .98 + .01)
for i in range(8):
    for j in range(14): q = [gr[i][j + 1], gr[i][j], gr[i + 1][j], gr[i + 1][j + 1]]; cuad(q, [uvp(p) for p in q])

# ---------- por dentro de los pasos de rueda ----------
for x, _, zc in RUEDAS:
    s = np.sign(zc); r = .492; an = np.linspace(.16, np.pi - .16, 12); zi, zo = s * (.50 if x > 0 else .58), s * .90; uv = uv_tono('hueco')
    for g0, g1 in zip(an, an[1:]):
        P = lambda g, z: np.array([x + r * np.cos(g), R + r * np.sin(g), z]); m = lambda g: -np.array([np.cos(g), np.sin(g), 0]); q = [P(g0, zi), P(g1, zi), P(g1, zo), P(g0, zo)]; n4 = [m(g0), m(g1), m(g1), m(g0)]
        cuad(q if s > 0 else q[::-1], uv, n4 if s > 0 else n4[::-1]); w = [np.array([x, R + .07, zi]), P(g0, zi), P(g1, zi)]; tri(w if s > 0 else [w[0], w[2], w[1]], [(0, 0, s)] * 3, [uv] * 3)

# ---------- placas ----------
D = np.load(f'{SRC}/nube.npz'); p = D['p'][::7]
for s, yc in ((1, .515), (-1, .633)):
    w, h = .190, .0725; x = p[(np.abs(p[:, 2]) < w * .9) & (np.abs(p[:, 1] - yc) < h * .8) & (p[:, 0] * s > 2.2), 0] * s; xx = s * (np.percentile(x, 97) + .006); print('placa', s, len(x), round(xx, 3), round(float(np.std(x)), 4))
    q = [(xx, yc - h, s * w), (xx, yc - h, -s * w), (xx, yc + h, -s * w), (xx, yc + h, s * w)]; cuad(q, [uv_teja('placa', u, v) for u, v in ((0, 1), (1, 1), (1, 0), (0, 0))])
    b = xx - s * .010; caja(min(b, xx - s * .0005), max(b, xx - s * .0005), yc - h, yc + h, -w, w, 'herraje', 'x+' if s > 0 else 'x-')
a = np.array(V, 'f4'); a.tofile(f'{OUT}/poer-extra.bin'); print('a mano', len(a) // 3)

# ---------- lo mismo para la malla de lejos, con unas pocas cajas ----------
V = []; g = .024; f, a = -.18, -2.65
for z in (-ZR, ZR): caja(a, f, YA - g, YA + g, z - g, z + g, 'tubo', 'x+ x-'); caja(a + .2, f - .34, YB - g, YB + g, z - g, z + g, 'tubo', 'y-')
for x in (a, f, *PX): caja(x - g, x + g, YA - g, YA + g, -ZR, ZR, 'tubo', 'z+ z-')
for x in PX:
    for s in (1, -1): tubo([(x, 1.36, s * .765), (x, YA, s * .63)], .040, 'tubo', 4, tapa=False)
for z in (Z0, Z1): caja(X0, X1, Y0, Y1, z - .015, z + .015, 'naranja')
for x in PE: y = (Y0 + Y1) / 2; cuad([(x - .02, y, Z1), (x + .02, y, Z1), (x + .02, y, Z0), (x - .02, y, Z0)], uv_tono('peldano')); cuad([(x, y - .016, Z0), (x, y - .016, Z1), (x, y + .016, Z1), (x, y + .016, Z0)], uv_tono('peldano'))
caja(-1.475, -.96, .85, 1.515, -.70, .70, 'alu', 'y- x+'); caja(-.965, -.935, .85, 1.38, -.79, .79, 'negro', 'y-'); caja(-2.45, -.95, .83, .85, -.74, .74, 'negro', 'y- x+ x- z+ z-'); caja(-2.35, 2.30, .36, .62, -.74, .74, 'hueco')
for x in (RUEDAS[0][0], RUEDAS[2][0]): caja(x - .46, x + .46, .36, .875, -.60, .60, 'hueco', 'y-')
for i in range(0, 8, 2):
    for j in (0, 7): w = [gr[i][j + 7], gr[i][j], gr[i + 2][j], gr[i + 2][j + 7]]; cuad(w, [uvp(p) for p in w])
b_ = np.array(V, 'f4'); b_.tofile(f'{OUT}/poer-lejos.bin'); print('para lejos', len(b_) // 3)
