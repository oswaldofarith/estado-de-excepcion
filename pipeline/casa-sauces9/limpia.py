# La casa esquinera de Sauces 9, paso 1: toma el modelo original y separa lo que va al juego. Qué sobra (la acera, la
# calle y el vecino), qué piezas son puertas (vienen abiertas: se cierran y el juego las vuelve a abrir igual) y las rejas,
# que en el modelo son la mitad de los triángulos y aquí se rehacen barra por barra, con su flor en cada cuadro.
# Uso: python3 -I limpia.py modelo.glb salida.pkl
import sys, os, pickle
sys.path[:0] = [os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'casa-estribor')]
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from glb import carga
m = carga(sys.argv[1]); P, U, F, M, G = m['P'].astype(float), m['U'], m['F'], m['M'], m['G']; names = list(m['names']); mats = list(m['mats']); mn = [x['name'] for x in mats]
s = ~np.isin(G, [i for i, n in enumerate(names) if n.startswith('ENT__')]); F, M, G = F[s], M[s], G[s]; n0 = len(F)
# cada triángulo con sus propias esquinas: así cortar y mover piezas es directo
T, UT = P[F], U[F]
q = np.round(T.reshape(-1, 3), 4); _, inv = np.unique(np.c_[q, np.repeat(G, 3)], axis=0, return_inverse=True); I = inv.ravel().reshape(-1, 3); nv = I.max() + 1
_, l = connected_components(coo_matrix((np.ones(2 * len(I)), (np.r_[I[:, 0], I[:, 1]], np.r_[I[:, 1], I[:, 2]])), shape=(nv, nv)), False)
_, C = np.unique(l[I[:, 0]], return_inverse=True); nc = C.max() + 1

# ---------- las rejas ----------
def cajon(a, b):
    a, b = np.array(a, float), np.array(b, float); v = np.array([[(a, b)[i >> k & 1][k] for k in range(3)] for i in range(8)])
    return v[np.array([[0, 2, 1], [1, 2, 3], [4, 5, 6], [5, 7, 6], [0, 1, 4], [1, 5, 4], [2, 6, 3], [3, 6, 7], [0, 4, 2], [2, 4, 6], [1, 3, 5], [3, 7, 5]])]
def flor(n):
    """el camino de la flor dentro de un cuadro de lado 2: cuatro medios círculos unidos por esquinas en escalera"""
    c = [(np.sin(t) * .42, -.53 - np.cos(t) * .42) for t in np.linspace(0, np.pi / 2, n + 1)]; e = [(.584, -.555), (.565, -.42)]; d = [(-y, -x) for x, y in c[::-1]]
    p = c[:-1] + [(.42, -.555)] + e + d[1:]; r = []
    for k in range(4): r += p[:-1] if k == 0 else [(np.cos(k * np.pi / 2) * x - np.sin(k * np.pi / 2) * y, np.sin(k * np.pi / 2) * x + np.cos(k * np.pi / 2) * y) for x, y in p[:-1]]
    return np.array(r)
rj = [i for i, n in enumerate(names) if n.endswith('__reja')]; S = 500
mats.append(dict(mats[mn.index('reja')], name='rejaflor')); mn.append('rejaflor')
nT, nM, nG, nC, quita, flores, barras = [], [], [], [], np.zeros(len(T), bool), 0, 0
for c in np.unique(C[np.isin(G, rj)]):
    s = C == c
    if s.sum() < 100: continue
    t = T[s]; g = G[s][0]; a, b = t.min((0, 1)), t.max((0, 1)); k = int((b - a).argmin()); u = 2 - k
    n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); n /= np.linalg.norm(n, axis=1, keepdims=True); W, H = int(round((b[u] - a[u]) * S)) + 3, int(round((b[1] - a[1]) * S)) + 3
    im = Image.new('1', (W, H)); d = ImageDraw.Draw(im)
    for q in t[n[:, k] > .99]: d.polygon([((p[u] - a[u]) * S + 1, (p[1] - a[1]) * S + 1) for p in q], fill=1)
    I_ = np.asarray(im); L = int(.13 * S); usa = np.zeros_like(I_)
    for forma in ((1, L), (L, 1)):
        lab, nn = nd.label(nd.binary_opening(I_, np.ones(forma)))
        for y, x in nd.find_objects(lab):
            y0, y1, x0, x1 = y.start, y.stop, x.start, x.stop; usa[y0:y1, x0:x1] = True
            p, q = a.copy(), b.copy(); p[1], q[1], p[u], q[u] = a[1] + (y0 - 1) / S, a[1] + (y1 - 2) / S, a[u] + (x0 - 1) / S, a[u] + (x1 - 2) / S
            nT.append(cajon(p, q)); nM += [M[s][0]] * 12; nG += [g] * 12; nC += [nc] * 12; nc += 1; barras += 1
    if s.sum() > 4000:  # las que llevan flor: un cuadro por hueco
        lab, nn = nd.label(~usa); m_ = (a[k] + b[k]) / 2; an = .0052
        for y, x in nd.find_objects(lab):
            h, w = y.stop - y.start, x.stop - x.start
            if not (.12 * S < h < .3 * S and .12 * S < w < .3 * S): continue
            cy, cx = a[1] + ((y.start + y.stop) / 2 - 1.5) / S, a[u] + ((x.start + x.stop) / 2 - 1.5) / S
            nT.append((k, u, m_, cy, cx, h / S / 2, w / S / 2, an)); flores += 1; nC.append((nc, g)); nc += 1
    quita |= s
cajas = [x for x in nT if isinstance(x, np.ndarray)]; fl = [x for x in nT if not isinstance(x, np.ndarray)]; fc = [x for x in nC if isinstance(x, tuple)]; nC = [x for x in nC if not isinstance(x, tuple)]
def pon_flores(n):
    f = flor(n); w = np.roll(f, -1, 0) - np.roll(f, 1, 0); w = np.c_[-w[:, 1], w[:, 0]]; w /= np.linalg.norm(w, axis=1, keepdims=True); TT, CC, GG = [], [], []
    for (k, u, m_, cy, cx, h, wd, an), (c, g) in zip(fl, fc):
        p = np.zeros((2, len(f), 3)); p[..., k] = m_
        for e, sg in ((0, 1), (1, -1)): p[e, :, 1] = cy + f[:, 1] * h + sg * an * w[:, 1]; p[e, :, u] = cx + f[:, 0] * wd + sg * an * w[:, 0]
        o, i = p; o2, i2 = np.roll(o, -1, 0), np.roll(i, -1, 0); TT.append(np.concatenate([np.stack([o, i, i2], 1), np.stack([o, i2, o2], 1)])); CC += [c] * 2 * len(f); GG += [g] * 2 * len(f)
    return np.concatenate(TT), np.array(CC), np.array(GG)
print('rejas', quita.sum(), 'triángulos →', barras, 'barras y', flores, 'flores de', 2 * len(flor(3)))
T = np.concatenate([T[~quita], *cajas]); UT = np.concatenate([UT[~quita], np.zeros((12 * len(cajas), 3, 2))]); M = np.r_[M[~quita], np.array(nM, int)]; G = np.r_[G[~quita], np.array(nG, int)]; C = np.r_[C[~quita], np.array(nC, int)]
FL = {}
for v, n in (('pc', 3), ('tel', 1)): t, c, g = pon_flores(n); FL[v] = dict(T=t, C=c, G=g)

# ---------- las puertas ----------
def limites():
    A = np.full((nc, 3), 1e9); B = -A; np.minimum.at(A, C, T.min(1)); np.maximum.at(B, C, T.max(1))
    Cm = np.zeros(nc, int); Cm[C] = M; Cg = np.zeros(nc, int); Cg[C] = G
    for i, (c, g) in enumerate(fc): k, u, m_, cy, cx, h, w, _ = fl[i]; A[c, k] = B[c, k] = m_; A[c, 1], B[c, 1], A[c, u], B[c, u] = cy - h, cy + h, cx - w, cx + w; Cm[c] = mn.index('rejaflor'); Cg[c] = g
    return A, B, Cm, Cg
def parte(cs, x):
    """parte cajas en dos por el plano x (para el portón de dos hojas)"""
    global T, UT, M, G, C, nc
    for c in cs:
        s = C == c; t = T[s]; a, b = t[..., 0].min(), t[..., 0].max(); t2 = t.copy(); t[..., 0] = np.where(t[..., 0] > (a + b) / 2, x, t[..., 0]); t2[..., 0] = np.where(t2[..., 0] < (a + b) / 2, x, t2[..., 0]); T[s] = t
        T = np.r_[T, t2]; UT = np.r_[UT, UT[s]]; M = np.r_[M, M[s]]; G = np.r_[G, G[s]]; C = np.r_[C, np.full(len(t2), nc)]; nc += 1
A, B, Cm, Cg = limites(); gr = lambda *n: np.isin(Cg, [i for i, x in enumerate(names) if x in n]); caja = lambda a, b, e=.015: (A >= np.array(a) - e).all(1) & (B <= np.array(b) + e).all(1)
XG = -4.8; parte(np.where(gr('PB__porton') & (A[:, 0] < -6) & (B[:, 0] > -4) & (A[:, 2] > 4))[0], XG); A, B, Cm, Cg = limites()
HO = ('PB__madera', 'PB__madera2', 'PA__madera', 'PA__madera2', 'PB__caoba', 'PB__caoba2', 'PB__porton', 'PA__maderaext', 'PA__cromo')
# las que vienen abiertas: [nombre, caja de la hoja abierta, centro (x, z) de su marco]
AB = [('principal', (-3.27, 0, -1.92), (-2.38, 2.02, -1.86), (-3.33, -1.45)), ('bano0', (-2.83, 0, -2.16), (-2.29, 1.97, -2.12), (-2.22, -2.38)), ('cocina', (2.56, 0, -1.06), (3.18, 1.99, -1.0), (3.24, -1.33)),
      ('ala', (3.62, 0, -.83), (3.68, 1.99, -.06), (4.0, -.9)), ('banoala0', (6.36, 0, .79), (6.41, 1.98, 1.55), (6.75, 1.61)), ('bano1', (-2.93, 2.65, -.95), (-2.24, 4.64, -.89), (-2.17, -1.25)),
      ('dorm1', (-2.05, 2.65, -.7), (-1.27, 4.65, -.65), (-1.21, -.3)), ('tele', (.06, 2.65, -.98), (.85, 4.65, -.93), (0, -1.32)), ('dorm2', (.06, 2.65, -.69), (.85, 4.65, -.63), (0, -.28)),
      ('paso', (2.4, 2.65, -.99), (3.17, 4.65, -.94), (3.23, -1.32)), ('banoala1', (5.33, 2.85, -1.01), (6.01, 4.77, -.96), (5.28, -1.28))]
# las que vienen cerradas: [nombre, caja, bisagra (x, z), hacia dónde queda abierta]
CE = [('reja', (-8.42, -.07, -1.89), (-8.36, 1.92, -.96), (-8.39, -1.88), (1, 0)), ('garajeA', (-6.2, -.16, 4.70), (XG + .03, 2.61, 4.75), (-6.19, 4.725), (0, -1)), ('garajeB', (XG - .03, -.16, 4.70), (-3.41, 2.61, 4.75), (-3.42, 4.725), (0, -1)),
      ('lateral', (3.33, 0, 3.63), (3.35, 1.9, 4.5), (3.35, 4.49), (1, 0)), ('altaext', (3.30, 2.67, 2.61), (3.38, 4.62, 3.46), (3.36, 2.62), (1, 0))]
mueve = np.full(nc, -1); piezas, giros = [], []
def gira(s, h, a):
    c, d = np.cos(a), np.sin(a); x, z = T[s][..., 0] - h[0], T[s][..., 2] - h[1]; t = T[s].copy(); t[..., 0] = h[0] + c * x - d * z; t[..., 2] = h[1] + d * x + c * z; T[s] = t
ang = lambda v: np.arctan2(v[1], v[0])
for n, a, b, mc in AB:
    s = caja(a, b) & gr(*HO); w = s[C]; lo, hi = T[w].min((0, 1)), T[w].max((0, 1)); k = 0 if hi[0] - lo[0] > hi[2] - lo[2] else 2; ce = (lo + hi) / 2; f = [mc[0], 0, mc[1]]
    h = ce.copy(); h[k] = lo[k] if abs(lo[k] - f[k]) < abs(hi[k] - f[k]) else hi[k]; h = (h[0], h[2]); ab = ang((ce[0] - h[0], ce[2] - h[1])); v = [0, 0]; v[1 if k == 0 else 0] = np.sign(f[2 - k] - ce[2 - k]); ci = ang(v)
    g = np.degrees((ab - ci + np.pi) % (2 * np.pi) - np.pi); gira(w, h, ci - ab); mueve[s] = len(piezas); giros.append(int(np.sign(g))); lo, hi = T[w].min((0, 1)), T[w].max((0, 1)); piezas.append(dict(n=n, t='giro', a=lo.tolist(), b=hi.tolist(), eje=h, g=abs(g))); print('  %-9s' % n, s.sum(), 'piezas, cerrada', np.round(lo, 2), np.round(hi, 2), 'gira', round(g))
for n, a, b, h, v in CE:
    s = caja(a, b, .03) & gr(*HO) & (mueve < 0); w = s[C]; lo, hi = T[w].min((0, 1)), T[w].max((0, 1)); ce = (lo + hi) / 2; ci = ang((ce[0] - h[0], ce[2] - h[1])); e = [0, 0]; e[int(abs(np.sin(ci)) > .7)] = np.sign((np.cos(ci), np.sin(ci))[int(abs(np.sin(ci)) > .7)]); ci = ang(e)
    g = np.degrees((ang(v) - ci + np.pi) % (2 * np.pi) - np.pi); mueve[s] = len(piezas); giros.append(int(np.sign(g))); piezas.append(dict(n=n, t='giro', a=lo.tolist(), b=hi.tolist(), eje=h, g=abs(g))); print('  %-9s' % n, s.sum(), 'piezas, cerrada', np.round(lo, 2), np.round(hi, 2), 'gira', round(g))
A, B, Cm, Cg = limites()

# ---------- las normales ----------
def normales(T, C, ang=42):
    """el modelo no las trae: cada esquina junta las caras vecinas de su pieza que forman menos de ang grados"""
    g = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); u = g / (np.linalg.norm(g, axis=1, keepdims=True) + 1e-15); co = np.cos(np.radians(ang)); q = np.c_[np.round(T.reshape(-1, 3), 4), np.repeat(C, 3)]; _, inv = np.unique(q, axis=0, return_inverse=True); inv = inv.ravel(); t = np.repeat(np.arange(len(T)), 3)
    o = np.argsort(inv, kind='stable'); lim = np.searchsorted(inv[o], np.arange(inv.max() + 2)); N = np.zeros((len(inv), 3))
    tam = np.diff(lim)
    for d in np.unique(tam):
        k = np.where(tam == d)[0]; e = o[lim[k][:, None] + np.arange(d)]; uu, gg = u[t[e]], g[t[e]]; w = np.einsum('kix,kjx->kij', uu, uu) > co; N[e.ravel()] = np.einsum('kij,kjx->kix', w.astype(float), gg).reshape(-1, 3)
    return (N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-15)).reshape(-1, 3, 3)
N = normales(T, C)
pickle.dump(dict(T=T, N=N, U=UT, M=M, G=G, C=C, A=A, B=B, Cm=Cm, Cg=Cg, mueve=mueve, piezas=piezas, giros=giros, flores=FL, names=names, mats=mats, imgs=m['imgs']), open(sys.argv[2], 'wb'))
print('triángulos', n0, '→', len(T), '+ flores', len(FL['pc']['T']), 'o', len(FL['tel']['T']), 'en el teléfono')
