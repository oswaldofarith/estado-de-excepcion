# 5) La malla de lejos (carrocería, puertas y ruedas en una sola pieza de unos 2.500 triángulos) y la carpeta lista para comprimir.
# Su dibujo son cinco vistas planas de la camioneta terminada, en una franja de la misma imagen.
# Uso: python3 5-lejos.py carpeta-liviana carpeta-de-4-atlas carpeta-final
import sys, os, shutil
import numpy as np, fast_simplification as fs
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from base import *
from tejas import *
from ras import dibuja
from mira import piezas
LIV, ATL, OUT = sys.argv[1:4]; os.makedirs(OUT, exist_ok=True); lee = lambda d, k: np.fromfile(f'{d}/poer-{k}.bin', 'f4').reshape(-1, 8).astype(float)
K = 94; w, h, t = int(L * K) + 8, int(H * K) + 8, int(W * K) + 8; C = (0, H / 2, 0)      # vistas: derecha, izquierda, arriba, frente, atrás
VIS = dict(der=(0, w, h, 90, 0), izq=(w + 2, w, h, 270, 0), arr=(2 * w + 4, w, t, 90, 90), fre=(3 * w + 6, t, h, 0, 0), atr=(3 * w + t + 8, t, h, 180, 0)); assert 3 * w + 2 * t + 8 <= TEX and max(h, t) <= LEJ
im = Image.open(f'{ATL}/poer.png').convert('RGB'); T = np.asarray(im); B = np.concatenate([a for k, a in piezas(ATL, ('extra', 'head'))]); caj = lee(ATL, 'extra'); q = caj.reshape(-1, 3, 8); m = (q[..., 0].min(1) > -1.52) & (q[..., 0].max(1) < -.93) & (q[..., 1].max(1) < 1.53) & (np.abs(q[..., 2]).max(1) < .80); de = (np.abs(q[..., 0]).min(1) > 2.3) & (q[..., 1].max(1) < 1.3)
B = np.concatenate([B, q[m | de].reshape(-1, 8)]); F = np.arange(len(B)).reshape(-1, 3)
for k, (x, a, b, g, e) in VIS.items(): im.paste(dibuja(B[:, :3], B[:, 3:6], B[:, 6:8], F, T, g, e, a, b, K, C, True, 3, (236, 237, 238) if k in ('der', 'izq') else (30, 31, 33), False), (x, FRANJA))
# malla: se sueldan las piezas y se aligeran juntas; las ruedas son cilindros
A = np.concatenate([lee(LIV, k) for k in ('body', 'doorL', 'doorR')]); FA = np.arange(len(A)).reshape(-1, 3); ve = np.unique(np.concatenate([dibuja(A[:, :3], A[:, 3:6], A[:, 6:8], FA, T, g, e, 1100, 700, 170, C, True, 1, cuales=True) for g in range(0, 360, 30) for e in (0, 25, 60)]))
u, i = np.unique(np.round(A[:, :3] * 125), axis=0, return_inverse=True); I = i.ravel().reshape(-1, 3)[ve]; I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])]; m = np.zeros((len(u), 3)); np.add.at(m, i.ravel(), A[:, :3]); m /= np.bincount(i.ravel())[:, None]
v, f = fs.simplify((m * 100).astype('f4'), I.astype('i4'), target_count=2200, agg=8); v = v / 100; print('visibles', len(ve), 'de', len(A) // 3, '→', len(f)); T3 = v[f]; c = T3.mean(1); n = np.cross(T3[:, 1] - T3[:, 0], T3[:, 2] - T3[:, 0]); ar = np.linalg.norm(n, axis=1) + 1e-12; n /= ar[:, None]
ve = np.zeros_like(v); [np.add.at(ve, f[:, j], n * ar[:, None]) for j in range(3)]; nv = ve[f]; nv /= np.linalg.norm(nv, axis=2, keepdims=True) + 1e-9; dura = np.einsum('ijk,ik->ij', nv, n) < .7; nv = np.where(dura[..., None], n[:, None], nv)
G = [np.concatenate([T3, nv], 2)[(n[:, 1] > -.75) | (c[:, 1] > .7)]]
for x, _, z in RUEDAS:
    s = np.sign(z); a = np.arange(13) * np.pi / 6; p = np.c_[x + R * np.cos(a), R + R * np.sin(a)]; zo, zi = z + s * .13, z - s * .12
    for j in range(12):
        N = [[np.cos(q), np.sin(q), 0] for q in a[j:j + 2]]; P = [[*p[j], zi], [*p[j + 1], zi], [*p[j + 1], zo], [*p[j], zo]]; o = [(0, 0), (1, 1), (2, 1), (3, 0)]; cc = [(0, 1, 2), (0, 2, 3)] if s > 0 else [(0, 2, 1), (0, 3, 2)]
        for t_ in cc: G.append(np.array([[*P[i], *N[o[i][1]]] for i in t_])[None])
        t_ = [[x, R, zo, 0, 0, s], [*p[j], zo, 0, 0, s], [*p[j + 1], zo, 0, 0, s]]; G.append(np.array(t_ if s > 0 else [t_[0], t_[2], t_[1]])[None])
G = np.concatenate(G); P = G[..., :3]; n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
g = np.c_[n[:, 2], -n[:, 2], n[:, 1] * .95 - .05, n[:, 0], -n[:, 0]].argmax(1); UV = np.zeros(P.shape[:2] + (2,))
for i, (k, (x, a, b, *_)) in enumerate(VIS.items()):
    q = P[g == i]; y = (H / 2 - q[..., 1]) * K + b / 2
    if k == 'der': X_ = q[..., 0] * K + a / 2
    elif k == 'izq': X_ = -q[..., 0] * K + a / 2
    elif k == 'arr': X_ = q[..., 0] * K + a / 2; y = q[..., 2] * K + b / 2
    elif k == 'fre': X_ = -q[..., 2] * K + a / 2
    else: X_ = q[..., 2] * K + a / 2
    UV[g == i] = np.stack([x + np.clip(X_, 1.5, a - 1.5), FRANJA + np.clip(y, 1.5, b - 1.5)], -1) / TEX
ru = (np.abs(np.abs(P[..., 2]) - .8).max(1) < .14) & (np.abs(n[:, 2]) < .5) & (np.arange(len(P)) >= len(P) - 4 * 36); UV[ru] = uv_tono('caucho')
LE = np.concatenate([np.concatenate([G, UV], 2).reshape(-1, 8), lee(LIV, 'lejos')]); LE.astype('f4').tofile(f'{OUT}/poer-far.bin'); print('lejos', len(LE) // 3)
for k in ('doorL', 'doorR', 'wheel', 'fondo', 'head', 'tail'): shutil.copy(f'{ATL}/poer-{k}.bin', OUT)
np.concatenate([lee(ATL, 'body'), lee(ATL, 'extra')]).astype('f4').tofile(f'{OUT}/poer-body.bin'); im.save(f'{OUT}/poer.png'); im.save(f'{OUT}/poer.webp', quality=86, method=6); shutil.copy(f'{ATL}/poer-m.webp', OUT); shutil.copy(f'{ATL}/poer.json', OUT)
