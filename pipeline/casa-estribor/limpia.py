# Paso 1: toma el modelo original y separa lo que va al juego: qué sobra (calle, acera y césped de afuera),
# qué piezas son puertas u hojas corredizas (se mueven) y qué hojas de planta se quedan.
# Uso: python3 -I limpia.py Casa_Estribor_v8.glb salida.pkl
import sys, os, pickle
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from glb import carga
m = carga(sys.argv[1]); P, F, M, G = m['P'], m['F'], m['M'], m['G']; names = m['names']; mn = [x['name'] for x in m['mats']]
# componentes: vértices en el mismo sitio y dentro de la misma malla
q = np.round(P, 4); vg = np.zeros(len(P), int); vg[F.ravel()] = np.repeat(G, 3)
_, inv = np.unique(np.c_[q, vg], axis=0, return_inverse=True); inv = inv.ravel(); T = inv[F]; nv = inv.max() + 1
_, l = connected_components(coo_matrix((np.ones(2 * len(T)), (np.r_[T[:, 0], T[:, 1]], np.r_[T[:, 1], T[:, 2]])), shape=(nv, nv)), False)
_, C = np.unique(l[T[:, 0]], return_inverse=True); nc = C.max() + 1
A = np.full((nc, 3), 1e9); B = -A
for k in range(3): np.minimum.at(A, C, P[F[:, k]]); np.maximum.at(B, C, P[F[:, k]])
Cm = np.zeros(nc, int); Cm[C] = M; Cg = np.zeros(nc, int); Cg[C] = G
de = lambda *n: np.isin(Cg, [i for i, x in enumerate(names) if x in n]); mat = lambda *n: np.isin(Cm, [i for i, x in enumerate(mn) if x in n])
caja = lambda a, b, e=.02: (A >= np.array(a) - e).all(1) & (B <= np.array(b) + e).all(1)
# lo de afuera que ya pone el juego
fuera = de('terreno__acera', 'terreno__calle', 'terreno__cesped2') | (de('terreno__cesped') & (B[:, 0] - A[:, 0] > 60))
franja = de('terreno__cesped') & (B[:, 0] - A[:, 0] > 15) & ~fuera
for c in np.where(franja)[0]:
    v = np.unique(F[C == c]); P[v, 0] = np.clip(P[v, 0], -1.2, 10.6)
# el respaldo de los listones del dormitorio de huéspedes tapa su puerta: se parte en tres y el pedazo del medio gira con la hoja
def parte(c, cortes):
    global P, F, M, G, C, A, B, Cm, Cg, nc
    t = np.where(C == c)[0]; a, b = A[c].copy(), B[c].copy(); v0, f0 = P, F
    zs = [a[2], *cortes, b[2]]; keep = C != c; nv0 = len(P); idx = F[t]; base = P[idx.ravel()]
    for k in range(len(zs) - 1):
        v = base.copy(); v[:, 2] = np.where(abs(v[:, 2] - a[2]) < abs(v[:, 2] - b[2]), zs[k], zs[k + 1]); off = len(P)
        P = np.r_[P, v]; m['N'] = np.r_[m['N'], m['N'][idx.ravel()]]; m['U'] = np.r_[m['U'], m['U'][idx.ravel()]]
        F = np.r_[F, off + np.arange(len(v)).reshape(-1, 3)]; M = np.r_[M, M[t]]; G = np.r_[G, G[t]]; C = np.r_[C, np.full(len(t), nc)]
        A = np.r_[A, [v.min(0)]]; B = np.r_[B, [v.max(0)]]; Cm = np.r_[Cm, Cm[c]]; Cg = np.r_[Cg, Cg[c]]; nc += 1
    k = np.r_[keep, np.ones(len(F) - len(keep), bool)]; F, M, G, C = F[k], M[k], G[k], C[k]
s = mat('madera2') & caja((4.57, .59, -13.73), (4.60, 3.41, -8.16), .005); assert s.sum() == 1, s.sum()
parte(np.where(s)[0][0], [-11.28, -10.33])
# la hoja abierta del cuarto de servicio deja 37 cm hasta la cama: se abre hasta quedar contra la pared
s = mat('puerta') & caja((1.12, .59, -6.93), (1.18, 2.71, -6.13), .005); assert s.sum() == 1
c = np.where(s)[0][0]; v = np.unique(F[C == c]); x, z = P[v, 0] - 1.15, P[v, 2] + 6.92; P[v, 0] = 1.17 + z; P[v, 2] = -6.90 - x + .02; m['N'][v] = m['N'][v][:, [2, 1, 0]] * [1, 1, -1]; A[c] = P[v].min(0); B[c] = P[v].max(0)
# puertas que giran: [nombre, caja de lo que se mueve, bisagra (x,z), giro abierta en grados, y del piso]
hoja = lambda: mat('puerta', 'madera', 'madera2', 'madext', 'madext2', 'aluminio')
PU = [('entrada', (6.35, .59, -6.08), (7.95, 3.31, -5.85), (6.36, -6.0), 88), ('lateral', (.09, .59, -7.95), (.15, 3.01, -7.03), (.12, -7.94), 90),
      ('garaje', (4.57, .59, -4.87), (5.49, 3.01, -4.81), (4.58, -4.84), 90), ('corredor', (4.68, .59, -8.14), (5.59, 3.01, -8.08), (4.69, -8.11), 90),
      ('huesped', (4.49, .59, -11.29), (4.63, 3.41, -10.32), (4.52, -11.25), 90), ('bano', (8.09, .59, -8.15), (8.82, 3.01, -8.09), (8.10, -8.12), 90),
      ('altaizq', (1.77, 3.84, -8.45), (1.83, 6.26, -7.72), (1.80, -8.44), 90), ('altader', (4.49, 3.84, -8.45), (4.55, 6.26, -7.70), (4.52, -8.44), 90)]
# hojas corredizas de vidrio: [nombre, eje, plano, desde, hasta, cortes, cuál se abre, hacia dónde corre, y0, y1, componente de vidrio a quitar]
CO = [('fondo', 'x', -22.7, .83, 8.9, [2.85, 4.87, 6.88], 2, -1), ('jardin', 'z', 9.4, -16.58, -13.72, [-15.15], 0, 1), ('jardin2', 'z', 9.49, -12.98, -9.6, [-11.29], 0, 1),
      ('hamaca', 'z', 6.11, -10.27, -8.58, [-9.42], 0, 1), ('balcon', 'x', -22.54, 5.98, 9.26, [7.62], 0, 1)]
mueve = np.full(nc, -1)
piezas = []
for i, (n, a, b, h, g) in enumerate(PU):
    s = caja(a, b, .005) & hoja() & ~(mat('madext') & (A[:, 0] > 7.93)); mueve[s] = i; piezas.append(dict(n=n, t='giro', a=A[s].min(0).tolist(), b=B[s].max(0).tolist(), eje=h, g=g)); print(n, s.sum(), 'piezas', np.round(A[s].min(0), 2), np.round(B[s].max(0), 2))
quita = np.zeros(nc, bool)
for n, e, p, u0, u1, cor, cual, hacia in CO:
    k = 0 if e == 'x' else 2; o = 2 - k; y = 3.85 if n in ('hamaca', 'balcon') else .6
    s = mat('vidrio') & (abs((A[:, o] + B[:, o]) / 2 - p) < .12) & (A[:, k] > u0 - .15) & (B[:, k] < u1 + .15) & (B[:, k] - A[:, k] > 1) & (abs(A[:, 1] - y) < .4)
    print(n, np.where(s)[0], [np.round(A[c], 2).tolist() + np.round(B[c], 2).tolist() for c in np.where(s)[0]]); quita |= s
    v0, v1 = A[s].min(0), B[s].max(0); L = [v0[k], *cor, v1[k]]
    piezas.append(dict(n=n, t='corre', e=e, p=float((v0[o] + v1[o]) / 2), y0=float(v0[1]), y1=float(v1[1]), L=[float(x) for x in L], cual=cual, hacia=hacia))
fuera = np.r_[fuera, np.zeros(nc - len(fuera), bool)]
sel = ~(fuera | quita)[C]
# un paño del enchape tapa el paso al vestidor del dormitorio principal: se quita
t = P[F]; x = (t[:, :, 0] > 3.37).all(1) & (t[:, :, 0] < 3.40).all(1) & (t[:, :, 2] > -24.65).all(1) & (t[:, :, 2] < -23.83).all(1) & (t[:, :, 1] > 3.8).all(1) & np.isin(M, [i for i, n in enumerate(mn) if n == 'dorstone'])
print('paño del vestidor', x.sum()); sel &= ~x
pickle.dump(dict(P=P, N=m['N'], U=m['U'], F=F[sel], M=M[sel], G=G[sel], C=C[sel], A=A, B=B, Cm=Cm, Cg=Cg, mueve=mueve, piezas=piezas, names=names, mats=m['mats'], imgs=m['imgs']), open(sys.argv[2], 'wb'))
print('triángulos', len(F), '→', sel.sum())
