# Paso 2: de la geometría salen los mapas para caminar: el piso de cada planta, dónde no se cabe, por dónde se sube
# y qué bloquea a la cámara. Uso: python3 -I mapas.py l.pkl mapas.npz [carpeta de láminas]
import sys, os, pickle
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, numba as nb
from scipy import ndimage as nd
R = .05; X0, Y0, Z0 = -2., -1., -34.; NX, NY, NZ = 280, 200, 780
PB, PA = .6, 3.85
VERDE = ('planta', 'plantaB', 'plantaC', 'plantaO', 'plantaV', 'mangoF', 'mangoH', 'mangoN', 'mangoV', 'plata', 'agave', 'bijao', 'flor', 'floreb', 'tallo')

@nb.njit(cache=True)
def marca(T, O):
    for t in range(len(T)):
        a, b, c = T[t, 0], T[t, 1], T[t, 2]; u = b - a; v = c - a; w = c - b
        n = int(np.sqrt(max((u * u).sum(), (v * v).sum(), (w * w).sum())) / (R * .45)) + 1
        for i in range(n + 1):
            for j in range(n + 1 - i):
                p = a + u * (i / n) + v * (j / n); x = int((p[0] - X0) / R); y = int((p[1] - Y0) / R); z = int((p[2] - Z0) / R)
                if 0 <= x < NX and 0 <= y < NY and 0 <= z < NZ: O[y, z, x] = 1

@nb.njit(cache=True)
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

def hojas(piezas):
    """las cajas de las hojas abiertas, para no chocar con lo que ya está ahí"""
    return [p for p in piezas if p['t'] == 'giro']

def main(ent, sal, lam=None):
    m = pickle.load(open(ent, 'rb')); P, F, C, Cm = m['P'], m['F'], m['C'], m['Cm']; mn = [x['name'] for x in m['mats']]; T = P[F]
    vis = lambda *n: np.isin(m['M'], [i for i, x in enumerate(mn) if x in n])
    fijo = m['mueve'][C] < 0; verde = vis(*VERDE)
    tn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); tn /= np.linalg.norm(tn, axis=1, keepdims=True) + 1e-12; plano = abs(tn[:, 1]) > .7
    V = np.zeros((NY, NZ, NX), np.uint8); marca(T[fijo & ~verde & ~vis('cortina')], V)
    # plantas de piso (troncos sí chocan; hojas no)
    e = m['B'] - m['A']; teca_esc = vis('teca') & (m['A'][C][:, 0] > 5.7) & (m['B'][C][:, 0] < 8.7) & (m['A'][C][:, 2] > -16.7) & (m['B'][C][:, 2] < -13.6) & (m['B'][C][:, 1] < 3.86)
    H0 = np.full((NZ, NX), -9.); pisos(T[fijo & plano & ~verde & ~teca_esc], H0, -.8, .75)
    esc = np.full((NZ, NX), -9.); pisos(T[teca_esc & plano], esc, .61, 3.9)
    # entre grada y grada quedan rendijas de un par de celdas: toman la altura de la vecina
    for _ in range(2):
        g = nd.maximum_filter(esc, 3); ra = (esc < 0) & (nd.binary_closing(esc > 0, np.ones((3, 3)), 2)); esc[ra] = g[ra]
    H1 = np.full((NZ, NX), -9.); pisos(T[fijo & plano & ~verde & ~teca_esc], H1, 3.7, 4.0)
    # la tina y otros muebles bajos no son piso: lo que sube más de 5 cm sobre el piso de su planta se revisa como obstáculo
    def libre(H, alto0, alto1):
        k0 = np.clip(((H + alto0 - Y0) / R).astype(int), 0, NY - 1); k1 = np.clip(((H + alto1 - Y0) / R).astype(int), 0, NY)
        S = np.concatenate([np.zeros((1, NZ, NX), np.int32), np.cumsum(V, 0, dtype=np.int32)]); jj, ii = np.mgrid[:NZ, :NX]
        return (S[k1, jj, ii] - S[k0, jj, ii]) == 0
    Vs = V.copy()  # las gradas propias no estorban al que las sube
    V2 = np.zeros_like(V); marca(T[teca_esc], V2); V[(V2 > 0)] = 0
    baja = (esc > 0) & (esc < 2.42); alta = esc > 1.40
    HB = np.where(baja, esc, np.where(H0 > -5, H0, 0.)); LB = libre(HB, .32, 1.72)
    # debajo de las gradas altas no se camina: el que está abajo se toparía la cabeza o se quedaría encerrado
    bajo = (esc >= 2.42) & (esc < 2.75); LB &= ~bajo
    tierra = np.zeros((NZ, NX), bool); T_ = T[vis('tierra')]
    Ht = np.full((NZ, NX), -9.); pisos(T_, Ht, -.8, 4.2); LB &= ~((Ht > .3) & (abs(Ht - HB) < .1))
    HA = np.where(alta, esc, H1); LA = (HA > 0) & libre(np.where(HA > 0, HA, 3.85), .32, 1.72)
    # sin piso arriba: borde de losa (vacío de la escalera, balcones)
    V[(V2 > 0)] = 1
    r = .22; dB = nd.distance_transform_edt(LB) * R; dA = nd.distance_transform_edt(LA) * R
    # recorrido: a dónde se llega desde la calle con un cuerpo de 22 cm de radio y pasos de hasta 62 cm
    def llega(D, H, sem):
        ok = D > r; V_ = np.zeros_like(ok); st = [s for s in sem if ok[s]]; 
        for s in st: V_[s] = 1
        while st:
            j, i = st.pop()
            for a, b in ((0, 1), (1, 0), (0, -1), (-1, 0)):
                y, x = j + a, i + b
                if 0 <= y < NZ and 0 <= x < NX and ok[y, x] and not V_[y, x] and abs(H[y, x] - H[j, i]) < .62: V_[y, x] = 1; st.append((y, x))
        return V_
    cel = lambda x, z: (int((z - Z0) / R), int((x - X0) / R))
    RB = llega(dB, HB, [cel(3, 3)]); top = np.argwhere(RB & (esc > 2.2) & (esc < 2.42)); print('llega a lo alto de la escalera por abajo:', len(top) > 0)
    RA = llega(dA, HA, [tuple(t) for t in np.argwhere(RB & alta & baja & (dA > r))])
    luz = {'sala': (0, 6.5, -19), 'cocina': (0, 4.6, -16.5), 'comedor': (0, 2.6, -22), 'dormitorio de huéspedes': (0, 4.0, -12), 'baño de huéspedes': (0, 2.2, -9.6), 'corredor de servicio': (0, 5, -7.5), 'cuarto de servicio': (0, 3, -5.8), 'baño social': (0, 8.5, -7), 'terraza de atrás': (0, 5, -24.5), 'patio': (0, 6, -28.5), 'garaje': (0, 3, -2.2), 'jardín del parque': (0, 10.1, -15), 'pasillo del garaje': (0, -.55, -7),
           'sala de televisión': (1, 3.2, -14), 'corredor de arriba': (1, 5.2, -10), 'dormitorio frente 1': (1, 2.4, -6), 'dormitorio frente 2': (1, 5.2, -5), 'terraza de la hamaca': (1, 7.2, -9), 'dormitorio de atrás': (1, 4.2, -19), 'dormitorio principal': (1, 6, -19), 'vestidor': (1, 2.6, -25), 'pasillo del vestidor': (1, 4.0, -23.4), 'ducha principal': (1, 4.2, -25.2), 'balcón de atrás': (1, 7.2, -23.2), 'baño arriba 1': (1, 1.5, -9.4), 'baño arriba 2': (1, 3.4, -9.6)}
    for n, (p, x, z) in luz.items():
        j, i = cel(x, z); Q = (RB, RA)[p][max(0, j - 12):j + 13, max(0, i - 12):i + 13]; print('  %-26s %s' % (n, 'sí' if Q.any() else 'NO'), int(Q.sum()))
    print('superficie que se camina: abajo %.0f m², arriba %.0f m²' % (RB.sum() * R * R, RA.sum() * R * R))
    giros = []
    for p in m['piezas']:
        if p['t'] != 'giro': continue
        hx, hz = p['eje']; a, b = p['a'], p['b']; L = max(b[0] - a[0], b[2] - a[2]); an = np.arctan2((a[2] + b[2]) / 2 - hz, (a[0] + b[0]) / 2 - hx); c = []
        for s in (1, -1):
            n = 0
            for t in np.linspace(.35, 1, 10):
                g = an + s * t * np.radians(p['g'])
                for d in np.arange(.12, L, .05):
                    j, i = cel(hx + np.cos(g) * d, hz + np.sin(g) * d); k0, k1 = int((a[1] + .1 - Y0) / R), int((b[1] - .1 - Y0) / R); n += V[k0:k1, j, i].sum() * (3 if t == 1 else 1)
            c.append(int(n))
        giros.append(1 if c[0] <= c[1] else -1); print('  puerta', p['n'], c)
    np.savez_compressed(sal, giros=np.array(giros), LB=LB, LA=LA, HB=HB, HA=HA, V=V, RB=RB, RA=RA, esc=esc)
    if lam:
        from PIL import Image, ImageDraw
        for n, L, Q, H in (('pb', LB, RB, HB), ('pa', LA, RA, HA)):
            I = np.zeros((NZ, NX, 3), np.uint8); h = np.clip((H - (0 if n == 'pb' else 3.2)) / 1.2, 0, 1); I[..., 0] = 60 + 60 * h; I[..., 1] = I[..., 2] = I[..., 0]; I[~L] = (20, 20, 25); I[Q] = np.c_[60 + 0 * h[Q], 130 + 110 * h[Q], 70 + 0 * h[Q]].astype(np.uint8); I[(esc > 0) & ~Q] //= 2
            im = Image.fromarray(I).resize((NX * 4, NZ * 4), 0); d = ImageDraw.Draw(im)
            for x in range(-2, 12): d.line([((x + 2) * 80, 0), ((x + 2) * 80, NZ * 4)], fill=(90, 40, 40)); [d.text(((x + 2) * 80 + 2, k), str(x), fill=(255, 220, 0)) for k in range(4, NZ * 4, 700)]
            for z in range(-34, 5): d.line([(0, (z + 34) * 80), (NX * 4, (z + 34) * 80)], fill=(90, 40, 40)); d.text((2, (z + 34) * 80 + 2), str(z), fill=(255, 255, 0))
            a, b = im.crop((0, 0, NX * 4, 1560)), im.crop((0, 1560, NX * 4, 3120)); o = Image.new('RGB', (NX * 8 + 20, 1560)); o.paste(a, (0, 0)); o.paste(b, (NX * 4 + 20, 0)); o.save(f'{lam}/mapa-{n}.png')
if __name__ == '__main__': main(*sys.argv[1:])
