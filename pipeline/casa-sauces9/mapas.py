# Paso 2: los mapas para caminar por la casa de Sauces 9: el piso de cada planta, dónde no se cabe, las dos escaleras (la
# de adentro y la del patio) y qué tapa a la cámara. Uso: python3 -I mapas.py l.pkl mapas.npz [carpeta de láminas]
import sys, pickle
import numpy as np, numba as nb
from scipy import ndimage as nd
R = .05; X0, Y0, Z0 = -9.6, -1., -4.8; NX, NY, NZ = 360, 160, 220; r = .22
PISO0 = ('PB__porcelanato', 'PB__piso', 'PB__baldosasala', 'PB__baldosacocina', 'PB__patio', 'PB__ceramica'); PISO1 = ('PA__porcelanato', 'PA__teca', 'PA__ceramica'); GRADAS = ('PB__teca', 'PB__tecalisa', 'PB__escalera', 'PB__huella', 'PB__concreto')

@nb.njit(cache=False)
def marca(T, O):
    for t in range(len(T)):
        a, b, c = T[t, 0], T[t, 1], T[t, 2]; u = b - a; v = c - a; w = c - b
        n = int(np.sqrt(max((u * u).sum(), (v * v).sum(), (w * w).sum())) / (R * .45)) + 1
        for i in range(n + 1):
            for j in range(n + 1 - i):
                p = a + u * (i / n) + v * (j / n); x = int((p[0] - X0) / R); y = int((p[1] - Y0) / R); z = int((p[2] - Z0) / R)
                if 0 <= x < NX and 0 <= y < NY and 0 <= z < NZ: O[y, z, x] = 1

@nb.njit(cache=False)
def pisos(T, H, ymin, ymax):
    """lo más alto que mira hacia arriba, entre ymin e ymax, en el centro de cada celda"""
    for t in range(len(T)):
        a, b, c = T[t, 0], T[t, 1], T[t, 2]; d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2])
        if abs(d) < 1e-10: continue
        i0 = max(0, int((min(a[0], b[0], c[0]) - X0) / R)); i1 = min(NX - 1, int((max(a[0], b[0], c[0]) - X0) / R)); j0 = max(0, int((min(a[2], b[2], c[2]) - Z0) / R)); j1 = min(NZ - 1, int((max(a[2], b[2], c[2]) - Z0) / R))
        for j in range(j0, j1 + 1):
            for i in range(i0, i1 + 1):
                x = X0 + (i + .5) * R; z = Z0 + (j + .5) * R; l1 = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d; l2 = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d
                if l1 < -1e-6 or l2 < -1e-6 or l1 + l2 > 1 + 1e-6: continue
                y = l1 * a[1] + l2 * b[1] + (1 - l1 - l2) * c[1]
                if ymin <= y <= ymax and y > H[j, i]: H[j, i] = y

LUGARES = {'patio de adelante': (0, -6, 0), 'patio del costado': (0, -2.4, 3.8), 'baño de abajo': (0, -2.8, -3.0), 'sala': (0, -2, 1), 'comedor': (0, .3, 1), 'cocina': (0, 1.2, -2), 'patio de atrás': (0, 5, -2.5), 'cuarto del ala, abajo': (0, 5.4, 1.5), 'baño del ala, abajo': (0, 6.9, .6), 'descanso de la escalera de afuera': (0, .3, 4), 'al pie de la escalera de afuera': (0, 2.7, 4.1),
    'corredor de arriba': (1, -.8, -1.3), 'cuarto de la tele': (1, 1, -2), 'baño de arriba': (1, -2.6, -1.3), 'dormitorio 1': (1, -1.8, .8), 'dormitorio 2': (1, .7, 1), 'dormitorio del ala': (1, 5.5, 2), 'baño del ala, arriba': (1, 6.4, -1.5)}

def main(ent, sal, lam=None):
    m = pickle.load(open(ent, 'rb')); T, C, G = m['T'], m['C'], m['G']; names = m['names']; mn = [x['name'] for x in m['mats']]
    gr = lambda *n: np.isin(G, [i for i, x in enumerate(names) if x in n]); fijo = m['mueve'][C] < 0; A, B = m['A'][C], m['B'][C]
    tn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); tn /= np.linalg.norm(tn, axis=1, keepdims=True) + 1e-12; plano = tn[:, 1] > .7
    grada = gr(*GRADAS) & (B[:, 1] > .1) & (A[:, 1] < 2.66)
    V = np.zeros((NY, NZ, NX), np.uint8); marca(T[fijo & ~grada], V); F = m['flores']['tel']['T']; marca(F, V); Ve = np.zeros_like(V); marca(T[fijo & grada], Ve)
    vacio = lambda: np.full((NZ, NX), -9.)
    H0 = vacio(); pisos(T[gr(*PISO0) & plano], H0, -.3, .3); H1 = vacio(); pisos(T[gr(*PISO1) & plano], H1, 2.6, 2.9)
    esc = vacio(); pisos(T[grada & plano], esc, .1, 2.7)
    for _ in range(2): g = nd.maximum_filter(esc, 3); ra = (esc < 0) & nd.binary_closing(esc > 0, np.ones((3, 3)), 2); esc[ra] = g[ra]
    g = nd.maximum_filter(H1, 5); ra = (H1 < 0) & (g > 0); H1[ra] = g[ra]  # las juntas bajo las puertas
    H0 = np.where(H0 > -5, H0, np.where(nd.binary_erosion(nd.binary_closing(H0 > -5, np.ones((9, 9)))), 0, -.15))  # los umbrales, a la altura del piso; la calle, 15 cm más abajo
    def libre(H, alto0, alto1, V):
        k0 = np.clip(((H + alto0 - Y0) / R).astype(int), 0, NY - 1); k1 = np.clip(((H + alto1 - Y0) / R).astype(int), 0, NY)
        S = np.concatenate([np.zeros((1, NZ, NX), np.int32), np.cumsum(V, 0, dtype=np.int32)]); jj, ii = np.mgrid[:NZ, :NX]
        return (S[k1, jj, ii] - S[k0, jj, ii]) == 0
    baja = (esc > 0) & (esc < 1.95); alta = esc > 1.
    HB = np.where(baja, esc, H0); LB = np.where(baja, libre(HB, .28, 1.7, V), libre(HB, .28, 1.7, V | Ve))
    HA = np.where(alta, esc, H1); LA = (HA > 0) & np.where(alta, libre(np.where(HA > 0, HA, 2.65), .28, 1.7, V), libre(np.where(HA > 0, HA, 2.65), .28, 1.7, V | Ve))
    dB = nd.distance_transform_edt(LB) * R; dA = nd.distance_transform_edt(LA) * R
    def llega(D, H, sem):
        ok = D > r + .001; V_ = np.zeros_like(ok); st = [tuple(s) for s in sem if ok[tuple(s)]]
        for s in st: V_[s] = 1
        while st:
            j, i = st.pop()
            for a, b in ((0, 1), (1, 0), (0, -1), (-1, 0)):
                y, x = j + a, i + b
                if 0 <= y < NZ and 0 <= x < NX and ok[y, x] and not V_[y, x] and abs(H[y, x] - H[j, i]) < .6: V_[y, x] = 1; st.append((y, x))
        return V_
    cel = lambda x, z: (int((z - Z0) / R), int((x - X0) / R))
    RB = llega(dB, HB, [cel(-9, 5.8)]); RA = llega(dA, HA, np.argwhere(RB & alta & baja)); RB |= llega(dB, HB, np.argwhere(RA & alta & baja))
    falta = []
    for n, (p, x, z) in LUGARES.items():
        j, i = cel(x, z); Q = (RB, RA)[p][max(0, j - 8):j + 9, max(0, i - 8):i + 9]; print('  %-34s %s' % (n, 'sí' if Q.any() else 'NO'), int(Q.sum())); falta += [] if Q.any() else [n]
    print('superficie que se camina: abajo %.0f m², arriba %.0f m²' % (RB.sum() * R * R, RA.sum() * R * R), 'faltan', falta)
    dentro = np.zeros((NZ, NX), bool); a, b = cel(-8.6, -4.4), cel(7.8, 4.9); dentro[a[0]:b[0], a[1]:b[1]] = True
    cerca = lambda Q: nd.distance_transform_edt(~Q) * R < r + .06
    LB &= cerca(RB) | ~dentro; LA &= cerca(RA)  # a donde no se llega, no hay sitio
    np.savez_compressed(sal, o=np.array([X0, Y0, Z0]), giros=np.array(m['giros']), LB=LB, LA=LA, HB=HB, HA=HA, V=V | Ve, RB=RB, RA=RA, esc=esc)
    if lam:
        from PIL import Image, ImageDraw
        o = Image.new('RGB', (NX * 5, NZ * 10 + 20))
        for k, (L, Q, H, b) in enumerate(((LB, RB, HB, 0), (LA, RA, HA, 1.2))):
            h = np.clip((H - b) / 1.8, 0, 1); I = np.stack([60 + 100 * h] * 3, -1).astype(np.uint8); I[~L] = (20, 20, 25); I[Q] = np.c_[60 + 150 * h[Q], 130 + 110 * h[Q], 70 + 0 * h[Q]].astype(np.uint8)
            im = Image.fromarray(I).resize((NX * 5, NZ * 5), 0); d = ImageDraw.Draw(im)
            for x in range(-9, 9): u = (x - X0) / R * 5; d.line([(u, 0), (u, NZ * 5)], fill=(90, 40, 40)); d.text((u + 2, 4), str(x), fill=(255, 220, 0))
            for z in range(-4, 7): u = (z - Z0) / R * 5; d.line([(0, u), (NX * 5, u)], fill=(90, 40, 40)); d.text((2, u + 2), str(z), fill=(255, 255, 0))
            for p in m['piezas']:
                if (p['a'][1] > 2) == bool(k): d.rectangle([(p['a'][0] - X0) / R * 5, (p['a'][2] - Z0) / R * 5, (p['b'][0] - X0) / R * 5, (p['b'][2] - Z0) / R * 5], fill=(230, 60, 60)); d.text(((p['a'][0] - X0) / R * 5, (p['a'][2] - Z0) / R * 5), p['n'], fill=(255, 160, 160))
            o.paste(im, (0, k * (NZ * 5 + 20)))
        o.save(f'{lam}/mapa.png')
if __name__ == '__main__': main(*sys.argv[1:])
