# 1) Lee un modelo de Tripo (una sola malla con su textura) y lo separa en las piezas del juego: carrocería, dos
# puertas de adelante, una rueda y las luces. También arma las dos texturas: la de color y la de «papeles»
# (rojo = pintura que cambia de color, verde = brillo). Solo usa numpy y Pillow.
# Uso: python3 -I 1-partes.py modelo.glb <s05|tahoe|h6|ora5|sonata> carpeta-de-salida [tamaño de la textura]
import sys, json, struct, io, os
import numpy as np
from PIL import Image

SRC, WHO, OUT = sys.argv[1:4]
TEX = int(sys.argv[4]) if len(sys.argv) > 4 else 1024
os.makedirs(OUT, exist_ok=True)

# Medidas del juego y, en unidades del modelo (largo 1, trompa hacia +X), dónde está cada cosa.
# Las puertas van en píxeles de la vista de costado de 1500 × 650 (px → x = (px − 750) / 1444,4).
CFG = {
  # el ORA 5 (Tripo H3.1): ruedas sueltas y pasos de rueda completos, así que no lleva tapa detrás de la rueda.
  # «corte» es la línea fina de la puerta en pedazos convexos; «alto», el techo sin la antena de aleta.
  'ora5': dict(L=4.47, sy=0.945, sz=0.915, axis=[(0.2945, -0.1185), (-0.3195, -0.1185)], R=0.0845, rw=0.0860, zw=0.1650, zs=0.1660, rs=0.0,
    door=[[(628, 77), (700, 75), (780, 85), (830, 108), (880, 135), (930, 170), (975, 207), (997, 235), (642, 225)],
          [(642, 225), (997, 235), (1012, 275), (1020, 325), (1020, 400), (1015, 460), (1011, 505), (660, 498)]],
    corte=[[(628, 77), (700, 75), (780, 85), (830, 108), (880, 135), (930, 170), (975, 207), (997, 235), (642, 225)],
           [(642, 225), (997, 235), (1012, 275), (1020, 325), (1020, 330), (658, 330), (650, 270)],
           [(658, 330), (1020, 330), (1020, 400), (1015, 460), (1011, 505), (660, 498), (662, 430)]],
    belt=230, mirror=(0.085, 0.165, 0.040, 0.205), zmin=0.10, tapa=0, bajo=0, alto=0.1905),
  's05': dict(L=4.62, sy=0.962, sz=0.970, axis=[(0.3090, -0.1017), (-0.3135, -0.1017)], R=0.0815, rw=0.0850, zw=0.1530, zs=0.1385, rs=0.0790,
    door=[[(648, 90), (760, 94), (830, 111), (880, 140), (977, 215), (668, 215)],
          [(668, 215), (977, 215), (1003, 235), (1021, 270), (1028, 310), (1028, 380), (1022, 474), (1019, 492), (684, 492)]],
    belt=215, mirror=(0.10, 0.165, 0.040, 0.186), zmin=0.10, tapa=0.0990, bajo=0.034),
  'tahoe': dict(L=5.30, sy=0.965, sz=0.990, axis=[(0.31486, -0.1112), (-0.2575, -0.1112)], R=0.0781, rw=0.0835, zw=0.1300, zs=0.1240, rs=0.0600,
    door=[[(741, 84), (850, 85), (905, 95), (952, 128), (1046, 215), (1063, 243), (742, 243)],
          [(742, 243), (1063, 243), (1067, 300), (1067, 400), (1063, 484), (741, 488)]],
    belt=243, mirror=(0.145, 0.20, 0.045, 0.172), zmin=0.10, tapa=0.0950, bajo=0.022),
  # el H6 mide 0,981 de largo en su archivo: L es la escala y «largo» la medida del juego. Su puerta tiene la orilla de atrás
  # curva, por eso va en cuatro pedazos («ring» es su contorno completo). La rueda buena es la de atrás a la derecha (eje 1)
  'h6': dict(L=4.7407, largo=4.65, sy=0.970, sz=0.968, axis=[(0.2856, -0.1135), (-0.27865, -0.11355)], eje=1, R=0.0788, rw=0.0830, zw=0.1500, zs=0.1485, rs=0.0830,
    door=[[(662, 84), (750, 88), (800, 94.5), (838, 108), (878, 130), (918, 155), (968, 199), (999, 237), (679.5, 237)],
          [(679.5, 237), (999, 237), (1006, 255), (1010, 278), (1010.5, 300), (684, 300)],
          [(684, 300), (1010.5, 300), (1010, 350), (1008, 400), (687, 400)],
          [(687, 400), (1008, 400), (1003, 475), (1002, 512), (685.5, 512)]],
    ring=[(662, 84), (750, 88), (800, 94.5), (838, 108), (878, 130), (918, 155), (968, 199), (999, 237), (1006, 255), (1010, 278), (1010.5, 300), (1008, 400), (1003, 475), (1002, 512), (685.5, 512), (687, 400), (684, 300), (679.5, 237)],
    belt=237, mirror=(0.088, 0.158, 0.043, 0.186), zmin=0.10, tapa=0.0965, bajo=0.022),
  # el Sonata híbrido (Tripo H3.1): 0,981 de largo en su archivo, una sola pieza con los pasos de rueda completos y la rueda pegada
  # atrás por arriba. La orilla de atrás de su puerta es curva hacia adentro, por eso va en franjas
  'sonata': dict(L=4.9496, largo=4.855, sy=0.958, sz=0.948, axis=[(0.2960, -0.0862), (-0.2719, -0.0862)], R=0.0688, rw=0.0718, zw=0.1375, zs=0.1365, rs=0.0,
    door=[[(671.5, 121.5), (700, 122), (740, 124.5), (780, 129), (820, 138), (860, 150), (900, 167), (940, 186), (970, 202), (1000, 222), (1010, 229.5), (1012.5, 238), (687, 238)],
          [(687, 238), (1012.5, 238), (1020, 262), (1025, 281), (692, 281)],
          [(692, 281), (1025, 281), (1029, 310), (1029.7, 330), (695.5, 330)],
          [(695.5, 330), (1029.7, 330), (1030, 345), (1028, 380), (696, 380)],
          [(696, 380), (1028, 380), (1024, 420), (1020, 451), (1012.5, 469), (692.5, 463.5)]],
    ring=[(671.5, 121.5), (700, 122), (740, 124.5), (780, 129), (820, 138), (860, 150), (900, 167), (940, 186), (970, 202), (1000, 222), (1010, 229.5), (1012.5, 238), (1020, 262), (1025, 281), (1029, 310), (1030, 345), (1028, 380), (1024, 420), (1020, 451), (1012.5, 469), (692.5, 463.5), (696, 380), (695.5, 330), (692, 281), (687, 238)],
    belt=238, mirror=(0.120, 0.170, 0.044, 0.1735), zmin=0.10, tapa=0.0800, bajo=0.028, alto=0.1552),
}[WHO]

# ---------- leer ----------
b = open(SRC, 'rb').read()
jl = struct.unpack_from('<I', b, 12)[0]
J = json.loads(b[20:20 + jl]); B = b[28 + jl:]
def acc(i):
    a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]
    T = {5126: '<f4', 5125: '<u4', 5123: '<u2'}[a['componentType']]; n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
    o = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride', 0) or n * np.dtype(T).itemsize
    r = np.ndarray((a['count'], n), T, B, o, (st, np.dtype(T).itemsize)).copy()
    return r[:, 0] if n == 1 else r
pr = J['meshes'][0]['primitives'][0]; at = pr['attributes']
P = acc(at['POSITION']).astype(float); N = acc(at['NORMAL']).astype(float); U = acc(at['TEXCOORD_0']).astype(float)
I = acc(pr['indices']).astype(int).reshape(-1, 3)
mat = J['materials'][pr['material']]
def img(ref):
    im = J['images'][J['textures'][ref['index']]['source']]; v = J['bufferViews'][im['bufferView']]
    return np.array(Image.open(io.BytesIO(B[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']])).convert('RGB')).astype(np.float32)
col = img(mat['pbrMetallicRoughness']['baseColorTexture']); orm = img(mat['pbrMetallicRoughness']['metallicRoughnessTexture'])
S = col.shape[0]
print(WHO, len(P), 'vértices', len(I), 'triángulos, textura', S)

# ---------- cada punto de la textura: qué triángulo lo usa y en qué lugar del carro queda ----------
own = np.full((S, S), -1, np.int32); pos = np.zeros((S, S, 3), np.float32); nor = np.zeros((S, S, 3), np.float32)
X = U[:, 0] * S; Y = U[:, 1] * S
a_, c_, d_ = I.T; ar = (X[c_] - X[a_]) * (Y[d_] - Y[a_]) - (Y[c_] - Y[a_]) * (X[d_] - X[a_])
x0 = np.maximum(0, (X[I].min(1) - .5).astype(int)); x1 = np.minimum(S - 1, (X[I].max(1) + .5).astype(int))
y0 = np.maximum(0, (Y[I].min(1) - .5).astype(int)); y1 = np.minimum(S - 1, (Y[I].max(1) + .5).astype(int))
an = x1 - x0 + 1; n = an * (y1 - y0 + 1); n[np.abs(ar) < 1e-9] = 0; cs = np.r_[0, np.cumsum(n)]; i = 0
while i < len(I):  # por tandas de triángulos: con modelos de 400 mil, uno por uno demora minutos
    j = min(len(I), max(i + 1, np.searchsorted(cs, cs[i] + 4e6)))
    t = np.repeat(np.arange(i, j), n[i:j]); k = np.arange(len(t)) - np.repeat(cs[i:j] - cs[i], n[i:j])
    xx = x0[t] + k % an[t]; yy = y0[t] + k // an[t]; gx = xx + .5; gy = yy + .5; a, c, d = a_[t], c_[t], d_[t]
    w0 = ((X[c] - gx) * (Y[d] - gy) - (Y[c] - gy) * (X[d] - gx)) / ar[t]; w1 = ((X[d] - gx) * (Y[a] - gy) - (Y[d] - gy) * (X[a] - gx)) / ar[t]; w2 = 1 - w0 - w1
    m = (w0 >= -.02) & (w1 >= -.02) & (w2 >= -.02); t, xx, yy = t[m], xx[m], yy[m]; w = np.stack([w0[m], w1[m], w2[m]], 1)
    own[yy, xx] = t; pos[yy, xx] = np.einsum('ij,ijk->ik', w, P[I[t]]); nor[yy, xx] = np.einsum('ij,ijk->ik', w, N[I[t]])
    i = j
used = own >= 0
nor /= np.linalg.norm(nor, axis=2, keepdims=True) + 1e-9
print('textura usada %.0f %%' % (used.mean() * 100))

# ---------- ruedas ----------
C3 = P[I].mean(1)
FN = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); AR = np.linalg.norm(FN, axis=1); FN /= AR[:, None] + 1e-20
kind = np.zeros(len(I), np.int8)  # 0 carrocería, 1 rueda modelo, 9 se quita (las otras ruedas y lo que las unía)
for q, (cx, cy) in enumerate(CFG['axis']):
    r = np.hypot(P[:, 0] - cx, P[:, 1] - cy); az = np.abs(P[:, 2])
    iw = (r < CFG['rw']) & (az > CFG['zw']); stub = (r < CFG['rs']) & (az > CFG['zs'])
    allw = iw[I].all(1); anyw = (iw | stub)[I].any(1)
    side = C3[:, 2] > 0
    kind[anyw] = 9
    if q == CFG.get('eje', 0): kind[allw & side] = 1
if WHO == 'tahoe':  # las de adelante vienen sueltas: la pieza entera
    comp = np.arange(len(P)); key = {}
    for i, p in enumerate(np.round(P, 6)): comp[i] = key.setdefault(tuple(p), i)
    E = comp[I]
    while True:
        m = E.copy(); lab = np.minimum.reduce([comp[m[:, 0]], comp[m[:, 1]], comp[m[:, 2]]]); n = comp.copy()
        for k in range(3): np.minimum.at(n, m[:, k], lab)
        n = n[n]
        if (n == comp).all(): break
        comp = n
    lab = comp[E[:, 0]]
    for l in np.unique(lab):
        m = lab == l
        if 2000 < m.sum() < 5000: kind[m] = 1 if C3[m, 2].mean() > 0 else 9
if WHO == 'ora5':  # las cuatro vienen sueltas: se queda la de adelante a la derecha
    kind[:] = 0; key = {}; comp = np.array([key.setdefault(tuple(p), i) for i, p in enumerate(np.round(P, 6))]); E = comp[I]
    while True:  # cada punto toma el número más bajo de los que toca, hasta que no cambia ninguno
        n = comp.copy()
        for k in range(3): np.minimum.at(n, E[:, k], comp[E].min(1))
        n = n[n]
        if (n == comp).all(): break
        comp = n
    for l in np.unique(comp[E[:, 0]]):
        m = comp[E[:, 0]] == l
        if 2000 < m.sum() < 9000: kind[m] = 1 if C3[m, 2].mean() > 0 and C3[m, 0].mean() > 0 else 9
print('rueda', (kind == 1).sum(), 'quitados', (kind == 9).sum())

# ---------- papeles de cada punto de la textura ----------
lum = col @ np.array([.3, .59, .11], np.float32); sat = col.max(2) - col.min(2)
red = (col[..., 0] > 1.5 * np.maximum(col[..., 1], col[..., 2])) & (col[..., 0] > 60)
metal = orm[..., 2]; rough = orm[..., 1]
x, y, z = pos[..., 0], pos[..., 1], pos[..., 2]; az = np.abs(z); ny = nor[..., 1]
ss = lambda v, a, c: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (c - a), 0, 1))
px = lambda q: (q - 750) / 1444.4
py = lambda q: (325 - q) / 1444.4
def inpoly(pts, X, Y):
    r = np.zeros(X.shape, bool); n = len(pts)
    for i in range(n):
        (x0, y0), (x1, y1) = pts[i], pts[(i + 1) % n]
        r ^= ((y0 > Y) != (y1 > Y)) & (X < (x1 - x0) * (Y - y0) / (y1 - y0 + 1e-12) + x0)
    return r
poly = lambda L: inpoly([(px(a), py(c)) for a, c in L], x, y)
wheelT = np.isin(kind, (1,))[own] & used
rad = np.minimum(*[np.hypot(x - c[0], y - c[1]) for c in CFG['axis']])
wh = (rad < CFG['rw']) & (az > CFG['zs'])
if WHO == 'ora5':
    sideg = poly([(316, 188), (352, 146), (400, 101), (445, 83), (530, 75), (628, 73), (700, 73), (780, 83), (830, 106), (880, 134), (930, 169), (980, 206), (1026, 237), (880, 232), (800, 229), (700, 225), (640, 221), (560, 216), (480, 210), (400, 201)]) & (az > .10) & (az < .2005)
    roof = (y > .155) & (x > -.2305) & (x < .0205) & (az < .113) & (ny > .5) & (lum < 92)
    wind = (x > .078) & (x < .2755 - .061 * (az / .180) ** 2) & (az < .1535 + (x - .082) * .198) & (y > .062) & (ny > .3)
    back = (x < -.355) & (y > .078) & (y < .152) & (az < .150) & (nor[..., 0] < -.15)
    glass = sideg & (lum > 45) | wind | back
    # el faro llega hasta el borde de afuera de su aro blanco, que se mide en la textura vuelta por vuelta
    zf, yf = az - .1665, y - .0010; rf = np.hypot(zf, yf); af = ((np.arctan2(yf, zf) / (2 * np.pi) + 1) * 72).astype(int) % 72
    aro = used & (x > .375) & (rf > .022) & (rf < .040) & (lum > 178)
    borde = np.array([np.percentile(rf[aro & (af == k)], 96) for k in range(72)])
    borde = np.median([np.roll(borde, k) for k in range(-2, 3)], 0); borde = np.mean([np.roll(borde, k) for k in range(-2, 3)], 0)
    lampz = (x > .375) & (rf < borde[af] + .0008)
    espejo = (az > .203) & (y > .035) & (x > .085) & (x < .17) & (nor[..., 0] < -.55)
    placa = (az < .0665) & ((x > .46) & (y < -.0545) & (y > -.0935) | (x < -.44) & (y < -.0165) & (y > -.0500))
    paint = used & ~wh & ~sideg & ~roof & ~wind & ~back & ~red & ~lampz & ~espejo & ~placa & (y > -.150)
    # el gris de la pintura va de 90 a 150; lo negro queda por debajo de 60 y los cromados y los letreros, por encima
    top = np.where(x < -.42, 126, 160)
    mask = paint * ss(lum, 60, 86) * (1 - ss(lum, top, top + 28)) * np.where((x > .38) & (y < -.102) & (lum > 108) & (sat < 13), ss(metal, 185, 218), 1)  # los aros de abajo son de otro metal
    ref = 120.
    shade = np.clip(lum / ref, 0, 1.12); shade = np.where(shade > .5, .5 + (shade - .5) * .70 + .14, shade)
    # vidrios polarizados: se nota la cabina que trae pintada el modelo, sin el cielo claro de fondo
    gl = np.minimum(lum, 150) * .42 + 8; g3 = np.stack([gl * .93, gl, gl * 1.05], -1)
    out = np.where((sideg & (lum > 62) | (wind | back) & ~red)[..., None], g3, col)
    out = np.where(roof[..., None], out * .42, out)
    out = np.where(placa[..., None], out * .80, out)
    out = np.where((paint & (lum > 55) & (lum < 160))[..., None], out * (55 / np.maximum(lum, 55))[..., None], out)
elif WHO == 's05':
    sideg = poly([(305, 165), (330, 135), (400, 105), (520, 92), (650, 88), (765, 93), (835, 110), (890, 140), (940, 178), (1010, 238), (960, 236), (700, 222), (450, 206), (330, 188)]) & (az > .10)
    roof = (y > .125) & (az < .128) & (x > -.318) & (x < .13) & ((az < .098) & (x > -.29) | (lum < 130))
    wind = (x > .08) & (x < .266) & (az < .168 - .47 * np.maximum(0, y - .075)) & (ny > .3) & ((y > .088) | ((y > .062) & (lum < 150)))
    back = (x < -.375) & (y > .090) & (y < .1515) & (az < .150) & (nor[..., 0] < -.2)
    glass = sideg & (lum > 40) | wind | back
    # los faros y el logo se quedan como vienen
    q = lambda L: inpoly([((a - 350) / 1300, (325 - c) / 1300) for a, c in L], az, y)
    lampz = (x > .36) & (q([(488, 310), (540, 283), (600, 260), (614, 275), (610, 300), (560, 303)]))
    paint = used & ~wh & ~sideg & ~roof & ~wind & ~back & ~red & ~lampz & (y > -.135)
    mask = paint * ss(lum, 70, 125)
    ref = 205.
    shade = np.clip(lum / ref, 0, 1.12); shade = np.where(shade > .55, .55 + (shade - .55) * .72 + .09, shade)
    # vidrios polarizados: en la textura venían con el cielo de fondo pintado
    gl = np.minimum(lum, 170) * .30 + 8; g3 = np.stack([gl * .92, gl, gl * 1.06], -1)
    out = np.where((sideg & (lum > 70) | (wind | back))[..., None], g3, col)
    out = np.where((roof & (lum < 170))[..., None], out * .55, out)  # el techo de vidrio, oscuro
    # donde la pintura se junta con el plástico no debe quedar un filo del plateado original
    out = np.where((paint & (lum > 60))[..., None], out * (60 / np.maximum(lum, 60))[..., None], out)
elif WHO == 'h6':
    # la pintura se reconoce por el mapa de metal (casi 240; plástico 0, vidrio 50) o por su gris azulado, donde ese mapa falla
    sideg = poly([(257, 172), (300, 139), (350, 109), (425, 99), (662, 93), (750, 96), (800, 102), (850, 124), (900, 156), (950, 194), (990, 235), (960, 231), (750, 223), (677, 220), (390, 204), (350, 196)]) & (az > .10) & ~((x > .088) & (az > .187)) & (lum < 185)
    roof = (x > -.243) & (x < .013) & (az < .099) & (y > .173)
    wind = (x > .06) & (x < .246) & (az < .173 - .33 * np.maximum(0, y - .072)) & (y > .068) & (ny > .25) & (metal < 150)
    back = (x < -.40) & (y > .087) & (y < .156) & (az < .150) & (nor[..., 0] < -.1) & ((az < .118) | (metal < 150))
    glass = sideg | wind | back | roof
    lampz = poly([(1246, 270), (1292, 270), (1340, 276), (1416, 287), (1416, 314), (1372, 318), (1312, 315), (1278, 302)]) & (az > .097)
    paint = used & ~wh & ~glass & ~red & ~lampz
    az_ = col[..., 2] - col[..., 1]; mask = paint * np.maximum(ss(metal, 150, 205), (y > -.075) * ss(lum, 78, 95) * ss(az_, 1, 4)) * ss(lum, 58, 88) * (1 - ss(lum, 180, 200))
    # el marco cromado con su parrilla, los faros de neblina y la luneta no llevan pintura
    marco = (x > .40) & inpoly([(-.001, .026), (.092, .026), (.126, .002), (.114, -.046), (.08, -.050), (-.001, -.048)], az, y)
    niebla = (x > .36) & inpoly([(.190, -.012), (.166, -.045), (.180, -.092), (.193, -.092)], az, y)
    mask = np.where(marco | niebla | (x < -.38) & (az < .138) & (y > .089) & (y < .1565) & (nor[..., 0] < .3), mask * ss(metal, 150, 205) * ~marco, mask)
    ref = 118.
    shade = np.clip(lum / ref, .3, 1.5); shade = np.where(shade > 1, 1 + (shade - 1) * .4, shade)
    # vidrios: se quedan con el interior dibujado de sus imágenes, más oscuros
    gl = np.minimum(lum, 165) * .44 + 5; g3 = np.stack([gl * .95, gl, gl * 1.03], -1)
    out = np.where(glass[..., None], g3, col)
    out = np.where(roof[..., None], np.stack([lum * .33, lum * .35, lum * .36], -1), out)
    out = np.where((red & (x < -.33) & (y > .03))[..., None], np.minimum(out * 1.3, 235), out)  # las luces de atrás, rojo vivo como en la hoja
    out = np.where((wh & (lum > 90))[..., None], out * .80, out)  # los aros, plata y no blancos
    out = np.where((paint & (lum > 60) & (lum < 180) & ((metal > 120) | (y > -.075)))[..., None], out * (60 / np.maximum(lum, 60))[..., None], out)
elif WHO == 'sonata':
    # todo en los píxeles de cada vista (trompa a la derecha de costado; de frente y de atrás, el centro en 750)
    vista = lambda L, a, c: inpoly([((q - 750) / 1444.4, (325 - w) / 1444.4) for q, w in L], a, c)
    lado = vista([(268, 219), (300, 231), (400, 233.5), (500, 236.5), (600, 240.5), (690, 244), (800, 250), (880, 256), (940, 259.5), (1000, 263.5), (1040, 266), (1082, 269), (1078, 262), (1040, 239), (1000, 215), (960, 194),
                  (920, 174), (880, 156.5), (840, 143), (800, 133), (760, 126), (720, 122.5), (640, 121.5), (600, 123), (560, 126), (520, 131), (480, 140), (440, 151), (400, 162.5), (360, 177), (320, 192.5), (290, 206)], x, y) & (az > .09) & (nor[..., 2] * np.sign(z) > .1)
    espejo = (x > .118) & (x < .172) & (y > .042) & (y < .086) & (az > .1735)
    sideg = lado & ~espejo & (lum < 205)
    arriba = lambda L: inpoly([((750 - q) / 1444.4, (325 - w) / 1444.4) for q, w in L], x, az)
    wind = arriba([(346, 330), (349, 300), (353, 240), (358, 200), (372, 160), (392, 120), (407, 89), (425, 87), (500, 101), (600, 124), (628, 131), (627, 140), (621, 180), (616, 230), (613, 300), (612, 330)]) & (y > .055) & (ny > .3)
    back = arriba([(1101, 330), (1100, 300), (1097, 240), (1091, 142), (1095, 139), (1180, 131), (1282, 122.5), (1287, 135), (1300, 180), (1307, 230), (1312, 290), (1312, 330)]) & (y > .070) & (ny > .3)
    glass = sideg | wind | back
    faro = vista([(1424, 368), (1425, 350), (1421, 337), (1412, 327), (1400, 317), (1382, 310), (1360, 304), (1340, 298), (1320, 291), (1300, 287), (1260, 281), (1242, 283), (1250, 293), (1300, 326), (1340, 345), (1380, 354), (1415, 366)], x, y) & (az > .104)
    niebla = vista([(1434, 430), (1430, 417), (1410, 410), (1375, 405), (1366, 410), (1330, 462), (1334, 467), (1414, 466), (1434, 442)], x, y) & (az > .100) & (x > .38)
    atraslado = vista([(208, 260), (201, 253), (170, 252), (110, 249), (90, 251), (78, 257), (70, 267), (66, 278), (66, 287), (76, 292), (82, 309), (100, 309), (140, 298), (180, 285), (197, 273)], x, y) & (x < -.36)
    atraslampa = atraslado & ((az > .137) | vista([(520, 244), (570, 250.5), (620, 261), (645, 271), (651, 280), (612, 282), (592, 293), (563, 310), (500, 310)], -az, y))
    marco = vista([(598, 332), (617, 309), (640, 306), (755, 306), (755, 441), (650, 439), (641, 431)], -az, y) & (x > .42)
    emblema = (x < -.42) & (np.hypot(az / .0205, (y - .0450) / .0096) < 1)
    # los nombres salieron deformes: se borran y 3-atlas.py los pinta de nuevo
    letras = (x > .197) & (x < .247) & (y > -.0145) & (y < .0010) & (az > .15) | (x < -.42) & (z > -.121) & (z < -.063) & (y > -.004) & (y < .008) | (x < -.42) & (z > .070) & (z < .128) & (y > -.007) & (y < .016)
    oscuro = np.median(lum[used & ~wh & (metal > 200) & (lum > 110) & (lum < 215) & ~glass]); print('gris de la pintura', oscuro)
    for zona, orilla in ((letras & (z > .15), (.194, .250, -.0175, .004)), (letras & (z < -.15), (.194, .250, -.0175, .004))):
        cerca = used & (x > orilla[0]) & (x < orilla[1]) & (y > orilla[2]) & (y < orilla[3]) & (np.sign(z) == np.sign(z[zona][0])) & (az > .15) & ~letras; lum[zona] = np.median(lum[cerca])
    for z0, z1, y0, y1, c0, c1 in ((-.121, -.063, -.004, .008, -.063, -.052), (.070, .128, -.007, .016, .058, .070)):  # con el gris de al lado, a la misma altura
        zona = letras & (x < -.42) & (z > z0) & (z < z1); cerca = used & (x < -.42) & (z > c0) & (z < c1) & (y > y0) & (y < y1)
        cerca &= np.abs(lum - np.median(lum[cerca])) < 22; k = np.polyfit(y[cerca], lum[cerca], 1); lum[zona] = np.polyval(k, y[zona])
    lente = (x < -.42) & (az > .094) & (az < .120) & (y > -.0685) & (y < -.0625)  # el vidrio claro de los reflectores de abajo
    paint = used & ~wh & ~glass & ~red & ~faro & ~niebla & ~atraslampa & ~marco & ~emblema & ~lente & ~(lado & ~espejo)
    mask = np.where(letras, 1., paint * np.maximum(ss(metal, 110, 175), ss(lum, 105, 135)) * ss(lum, 60, 95) * (1 - ss(lum, 222, 238)))
    ref = oscuro
    # las sombras de la imagen, a la mitad: el juego pone las suyas, y con las dos la plata salía oscura abajo
    shade = np.clip(lum / ref, .3, 1.3); shade = np.where(shade > 1, 1.06 + (shade - 1) * .3, 1.06 * np.where(shade > .6, shade ** .55, shade * .755 / .6))
    # vidrios polarizados: se quedan con el interior dibujado de sus imágenes, más oscuro
    gl = np.minimum(lum, 170) * .44 + 5; g3 = np.stack([gl * .94, gl, gl * 1.02], -1)
    out = np.where(glass[..., None], g3, col)
    # el techo corredizo de la vista de arriba: marco negro y vidrio oscuro
    rr = lambda a, c, r_: np.hypot(np.maximum(np.abs(x + .0106) - a + r_, 0), np.maximum(az - c + r_, 0)) + np.minimum(np.maximum(np.abs(x + .0106) - a, az - c) + r_, 0) < r_
    techo = (y > .12) & (ny > .5) & rr(.0484, .0779, .012); vid = techo & rr(.0324, .0620, .006)
    out[techo] = [17, 18, 19]; out[vid] = [30, 34, 35]; mask = np.where(techo, 0, mask); glass = glass | techo; paint = paint & ~techo
    out = np.where((atraslampa & red)[..., None], np.minimum(out * 1.25, 235), out)
    out = np.where((wh & (lum > 90))[..., None], out * .84, out)  # los aros, plata y no blancos
    # donde la pintura se junta con lo negro no debe quedar un filo del plateado original
    out = np.where((paint & (lum > 60) & (lum < 225))[..., None], out * (60 / np.maximum(lum, 60))[..., None], out)
else:
    sideg = (poly([(150, 212), (185, 100), (412, 100), (330, 208)]) | poly([(497, 222), (540, 94), (710, 94), (710, 222)]) | poly([(775, 224), (775, 100), (850, 100), (915, 125), (960, 170), (985, 225)])) & (az > .09)
    wind = (x > .13) & (x < .275) & (az < .165) & (y > .078) & (ny > .3)
    back = (x < -.41) & (y > .078) & (y < .15) & (az < .135) & (nor[..., 0] < -.3)
    glass = sideg | wind | back
    paint = used & ~wh & ~glass & ~red & (y > -.13)
    # techo y capó: el brillo del cielo venía pintado, y sigue siendo pintura
    flat = (ny > .75) & (((y > .14) & (az < .118)) | ((x > .26) & (y > .03) & (y < .1))) & (sat < 45)
    mask = paint * np.where(flat, 1 - ss(lum, 150, 190), (1 - ss(lum, 62, 95)) * (1 - ss(sat, 22, 40)))
    ref = 52.
    shade = np.clip(lum / ref, .25, 1.15); shade = np.where(flat, np.clip(shade, .8, 1.08), shade)
    gl = np.minimum(lum, 150) * .22 + 7; g3 = np.stack([gl * .94, gl, gl * 1.05], -1)
    out = np.where(glass[..., None], g3, col)
    # plásticos y llantas al mismo negro que la pintura negra
    dk = ~glass & (lum < 80) & (sat < 25) & ~red
    out = np.where(dk[..., None], out * .62, out)
chrome = used & ~glass & (lum > 120) & (sat < 45) & (mask < .4)
gloss = np.where(glass, 1., np.where(chrome, .6, np.where(red, .5, .14)))
gloss = np.where(wh, np.where(lum > 90, .42, .05), gloss)
gloss = mask * 1. + (1 - mask) * gloss
# la pintura queda en blanco con su sombra propia: el juego la multiplica por el color de cada carro
pt = np.repeat((shade * 222)[..., None], 3, 2)
out = pt * mask[..., None] + out * (1 - mask[..., None])

# ---------- achicar y rellenar los bordes ----------
def small(a, w, n):
    k = S // n if S % n == 0 else 0
    if k: f = lambda q: q.reshape(n, k, n, k, -1).mean((1, 3))
    else:
        f = lambda q: np.stack([np.array(Image.fromarray(q[..., c]).resize((n, n), Image.BOX)) for c in range(q.shape[2])], -1)
    W = f(w[..., None].astype(np.float32)); A = f((a * w[..., None]).astype(np.float32))
    ok = W[..., 0] > 1e-3; A[ok] /= W[ok]
    for _ in range(24):
        if ok.all(): break
        s = np.zeros_like(A); c = np.zeros(ok.shape, np.float32)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                o = np.roll(ok, (dy, dx), (0, 1)); s += np.roll(A, (dy, dx), (0, 1)) * o[..., None]; c += o
        nw = ~ok & (c > 0); A[nw] = s[nw] / c[nw][..., None]; ok |= nw
    A[~ok] = A[ok].mean(0)
    return A
lin = lambda a: np.power(np.clip(a, 0, 255) / 255, 2.2)
c1 = np.power(small(lin(out).astype(np.float32), used, TEX), 1 / 2.2) * 255
n2 = TEX // 2
m1 = small(np.stack([mask, gloss, np.zeros_like(mask)], -1).astype(np.float32), used, n2) * 255
Image.fromarray(np.clip(c1 + .5, 0, 255).astype(np.uint8)).save(f'{OUT}/{WHO}.png')
# la máscara (rojo: pintura, verde: brillo) va sin pérdida y con 16 niveles: con pérdida se le corren los bordes
m1 = np.round(np.clip(m1, 0, 255) / 17) * 17
Image.fromarray(m1.astype(np.uint8)).save(f'{OUT}/{WHO}-m.png')
Image.fromarray(np.clip(c1 + .5, 0, 255).astype(np.uint8)).save(f'{OUT}/{WHO}.webp', quality=82, method=6)
Image.fromarray(m1.astype(np.uint8)).save(f'{OUT}/{WHO}-m.webp', lossless=True, quality=100, method=6)
print('texturas', os.path.getsize(f'{OUT}/{WHO}.webp'), os.path.getsize(f'{OUT}/{WHO}-m.webp'))

# ---------- luces: los triángulos más encendidos, un pelo por fuera de la carrocería ----------
fl = own[used]; cnt = np.bincount(fl, minlength=len(I)) + 1e-6
tavg = lambda a: np.bincount(fl, a[used].astype(float), minlength=len(I)) / cnt
if WHO == 'ora5':  # la franja roja de lado a lado, y el aro de luz con el lente del centro
    tl = red & (col[..., 0] > 110) & (x < -.40) & (y > .016) & (y < .060)
    hd = lampz & (lum > 168)
elif WHO == 's05':
    tl = red & (col[..., 0] > 120) & (x < -.40) & (y > -.03) & (y < .09)
    hd = (lum > 175) & (x > .36) & (az > .085) & (y > .005) & (y < .045) & (metal < 95)
elif WHO == 'h6':  # la franja completa de atrás; adelante, la tira blanca y los proyectores
    tl = red & (col[..., 0] > 100) & (x < -.33) & (y > .036) & (y < .080)
    hd = lampz & (lum > 185) & (az > .118) & (y < .034)
elif WHO == 'sonata':  # el rojo de las lámparas de atrás; adelante, los proyectores y las tiras de luces de día
    tl = atraslampa & red & (col[..., 0] > 105)
    hd = faro & (np.hypot(x - px(1346.5), (y - py(320)) * .92) < .0083) | niebla & (lum > 175) & (y > py(432)) & (y < py(410))
else:
    tl = red & (col[..., 0] > 95) & (x < -.40) & (y > -.02) & (y < .09) & (az > .11)
    hd = (lum > 140) & (x > .38) & (az > .115) & (y > -.045) & (y < .030) & (rough > 45)

# ---------- puertas: se cortan por la línea de la puerta que trae pintada el modelo ----------
V = [np.concatenate([P[i], N[i], U[i]]) for i in range(len(P))]
cross2 = lambda a, c, q: (c[0] - a[0]) * (q[1] - a[1]) - (c[1] - a[1]) * (q[0] - a[0])
def clip(tri, a, c):  # parte un polígono por una recta: (adentro, afuera)
    ins, outs = [], []
    n = len(tri); d = [cross2(a, c, v) for v in tri]
    for i in range(n):
        p, q, dp, dq = tri[i], tri[(i + 1) % n], d[i], d[(i + 1) % n]
        if dp >= -1e-9: ins.append(p)
        if dp <= 1e-9: outs.append(p)
        if (dp > 1e-9 and dq < -1e-9) or (dp < -1e-9 and dq > 1e-9):
            m = p + (q - p) * (dp / (dp - dq)); ins.append(m); outs.append(m)
    return ins, outs
polys = [[(px(a), py(c)) for a, c in L][::-1] for L in CFG.get('corte', CFG['door'])]
for L in polys:  # sentido antihorario
    ar = sum(L[i][0] * L[(i + 1) % len(L)][1] - L[(i + 1) % len(L)][0] * L[i][1] for i in range(len(L)))
    if ar < 0: L.reverse()
allx = [p[0] for L in polys for p in L]; ally = [p[1] for L in polys for p in L]
bx = (min(allx), max(allx), min(ally), max(ally))
part = {k: [] for k in ('body', 'doorL', 'doorR', 'wheel', 'head', 'tail')}
mx0, mx1, my0, mz0 = CFG['mirror']
fan = lambda L: [(L[0], L[i], L[i + 1]) for i in range(1, len(L) - 1)] if len(L) > 2 else []
good = lambda t: np.linalg.norm(np.cross(t[1][:3] - t[0][:3], t[2][:3] - t[0][:3])) > 1e-9
cutn = 0
for t in np.nonzero(kind == 0)[0]:
    tri = [V[i] for i in I[t]]; T3 = P[I[t]]; c = C3[t]; sd = 'doorR' if c[2] > 0 else 'doorL'; a3 = np.abs(T3[:, 2])
    if a3.min() > mz0 and T3[:, 1].min() > my0 and mx0 < c[0] < mx1: part[sd].append(tri); continue  # el espejo va con la puerta
    if a3.min() < CFG['zmin'] or T3[:, 0].max() < bx[0] or T3[:, 0].min() > bx[1] or T3[:, 1].max() < bx[2] or T3[:, 1].min() > bx[3] or FN[t, 2] * np.sign(c[2]) < .02:
        part['body'].append(tri); continue
    rest = [tri]; moved = []
    for L in polys:
        nr = []
        for pg in rest:
            cur = pg
            for i in range(len(L)):
                if len(cur) < 3: break
                cur, o = clip(cur, L[i], L[(i + 1) % len(L)])
                if len(o) > 2: nr.append(o)
            if len(cur) > 2: moved += [q for q in fan(cur) if good(q)]
        rest = nr
    left = [q for pg in rest for q in fan(pg) if good(q)]
    if not moved: part['body'].append(tri)  # entero afuera o entero adentro: sin partir
    elif not left: part[sd].append(tri)
    else: part[sd] += moved; part['body'] += left; cutn += 1
for t in np.nonzero(kind == 1)[0]: part['wheel'].append([V[i] for i in I[t]])
if WHO == 'sonata':  # el aro es calado de verdad: un disco oscuro por dentro, para que no se vea la calle a través
    c = [np.array([CFG['axis'][0][0] + np.cos(k / 6 * np.pi) * .047, CFG['axis'][0][1] + np.sin(k / 6 * np.pi) * .047, .158, 0, 0, 1, 0, 0]) for k in range(12)]
    part['wheel'] += [[c[0], c[k], c[k + 1]] for k in range(1, 11)]
# el espejo y los pedacitos que quedaron sueltos en la carrocería al sacar la puerta se van con ella
def sueltos(tris):
    A = np.array(tris); key = {}; E = np.array([[key.setdefault(tuple(q), len(key)) for q in t] for t in np.round(A[:, :, :3], 5)])
    lab = np.arange(len(key))
    while True:
        m = lab[E].min(1); n = lab.copy()
        for k in range(3): np.minimum.at(n, E[:, k], m)
        n = n[n]
        if (n == lab).all(): return A, lab[E[:, 0]]
        lab = n
A, lab = sueltos(part['body']); keep = np.ones(len(A), bool)
cc = A[:, :, :3].mean(1); mv = {'doorL': 0, 'doorR': 0}
for l, n in zip(*np.unique(lab, return_counts=True)):
    m = lab == l; lo, hi = A[m][:, :, :3].min((0, 1)), A[m][:, :, :3].max((0, 1))
    if n < 900 and lo[0] > bx[0] - .004 and hi[0] < max(bx[1], mx1) + .01 and lo[1] > bx[2] - .004 and hi[1] < bx[3] + .004 and min(abs(lo[2]), abs(hi[2])) > CFG['zmin'] and lo[2] * hi[2] > 0:
        k = 'doorR' if lo[2] > 0 else 'doorL'; part[k] += [list(t) for t in A[m]]; keep[m] = False; mv[k] += n
part['body'] = [list(t) for t in A[keep]]
print('pedacitos que pasan a la puerta', mv)

# contorno de cada lámpara: se suaviza lo encendido de la textura y se corta la malla justo por ahí
off = .0016; CELL = .0012
def lampara(sel, cand):
    lo = np.array([pos[sel][:, 0].min(), pos[sel][:, 1].min(), az[sel].min()]) - .01
    hi = np.array([pos[sel][:, 0].max(), pos[sel][:, 1].max(), az[sel].max()]) + .01
    n = np.ceil((hi - lo) / CELL).astype(int) + 2
    Q = np.stack([x, y, az], -1); near = used & ((Q > lo) & (Q < hi)).all(-1)
    g = np.floor((Q[near] - lo) / CELL).astype(int); w = np.zeros(n, np.float32); s_ = np.zeros(n, np.float32)
    np.add.at(w, tuple(g.T), 1); np.add.at(s_, tuple(g.T), sel[near].astype(np.float32))
    ker = np.exp(-np.arange(-3, 4) ** 2 / (2 * 1.3 ** 2)); ker /= ker.sum()
    for ax_ in range(3):
        w = np.apply_along_axis(np.convolve, ax_, w, ker, 'same'); s_ = np.apply_along_axis(np.convolve, ax_, s_, ker, 'same')
    F = s_ / (w + 1e-4)
    def f(v):
        q = (np.array([v[0], v[1], abs(v[2])]) - lo) / CELL - .5; i = np.floor(q).astype(int); t = q - i
        if (i < 0).any() or (i + 2 > n).any(): return 0.
        c = F[i[0]:i[0] + 2, i[1]:i[1] + 2, i[2]:i[2] + 2]; c = c[0] * (1 - t[0]) + c[1] * t[0]; c = c[0] * (1 - t[1]) + c[1] * t[1]
        return float(c[0] * (1 - t[2]) + c[1] * t[2])
    res = []; lo2, hi2 = lo, hi
    for t in cand:
        T3 = P[I[t]]; q = np.stack([T3[:, 0], T3[:, 1], np.abs(T3[:, 2])], 1)
        if (q.max(0) < lo2).any() or (q.min(0) > hi2).any(): continue
        st = [[V[i] for i in I[t]]]
        while st:
            a, b, c = st.pop(); e = [np.linalg.norm(a[:3] - b[:3]), np.linalg.norm(b[:3] - c[:3]), np.linalg.norm(c[:3] - a[:3])]; k = int(np.argmax(e))
            if e[k] > .0045:
                if k == 1: a, b, c = b, c, a
                elif k == 2: a, b, c = c, a, b
                m = (a + b) / 2; st += [[a, m, c], [m, b, c]]; continue
            d = [f(v) - .5 for v in (a, b, c)]; tr = (a, b, c); out_ = []
            for i in range(3):
                p, q_, dp, dq = tr[i], tr[(i + 1) % 3], d[i], d[(i + 1) % 3]
                if dp >= 0: out_.append(p)
                if dp * dq < 0: out_.append(p + (q_ - p) * (dp / (dp - dq)))
            for z_ in fan(out_):
                if good(z_):
                    o = [v.copy() for v in z_]
                    for v in o: v[:3] += v[3:6] / (np.linalg.norm(v[3:6]) + 1e-9) * off
                    res.append(o)
    return res
cand = np.nonzero(kind == 0)[0]
part['head'] = lampara(hd & used, cand); part['tail'] = lampara(tl & used, cand)
print('partidos en el borde de las puertas', cutn, {k: len(v) for k, v in part.items()})

# ---------- medidas del juego: suelo en 0, largo en X ----------
L, sy, sz = CFG['L'], CFG['L'] * CFG['sy'], CFG['L'] * CFG['sz']
sw = CFG['L'] * (1 + CFG['sy']) / 2; r = CFG['R'] * sw
cy = CFG['axis'][0][1]
ox = (P[:, 0].max() + P[:, 0].min()) / 2
y0 = cy * sy - r  # el suelo, justo debajo de la llanta
def game(v, wheel=False):
    v = np.asarray(v, float).copy()
    if wheel:
        v[..., 0] = (v[..., 0] - CFG['axis'][CFG.get('eje', 0)][0]) * sw; v[..., 1] = (v[..., 1] - cy) * sw; v[..., 2] = (v[..., 2] - zc) * sz
    else:
        v[..., 0] = (v[..., 0] - ox) * L; v[..., 1] = v[..., 1] * sy - y0; v[..., 2] *= sz
        n = v[..., 3:6] / np.array([L, sy, sz]); v[..., 3:6] = n / (np.linalg.norm(n, axis=-1, keepdims=True) + 1e-12)
    return v
wz = np.array([v[2] for t in part['wheel'] for v in t]); zc = (wz.min() + wz.max()) / 2
darkuv = None
ti = np.nonzero((kind == 0) & (cnt > 30) & (np.abs(FN[:, 1]) > .9) & (C3[:, 1] < -.12))[0]
best = ti[np.argmin(tavg(lum)[ti])]; darkuv = U[I[best]].mean(0)
meta = dict(who=WHO, L=CFG.get('largo', L), W=float(np.ptp(P[np.abs(P[:, 1]) < .03][:, 2]) * sz), H=float((P[:, 1].max()) * sy - y0), dark=[float(q) for q in darkuv],
            wheel=dict(r=float(r), pos=[[float((a[0] - ox) * L), float(r), float(s * zc * sz)] for a in CFG['axis'] for s in (1, -1)]), parts={})
# bisagra: la punta de adelante de cada puerta, por fuera
doors = []
for k, s in (('doorR', 1), ('doorL', -1)):
    q = game(np.array(part[k]).reshape(-1, 8)); f = q[(q[:, 0] > q[:, 0].max() - .03)]
    doors.append(dict(side=s, hinge=[float(q[:, 0].max()), float(q[:, 1].min()), float(s * np.abs(f[:, 2]).max())], box=[q[:, :3].min(0).tolist(), q[:, :3].max(0).tolist()]))
meta['doors'] = doors
if 'alto' in CFG: meta['H'] = float(CFG['alto'] * sy - y0)
# cabina oscura detrás del hueco de cada puerta, y fondo de los pasos de rueda
def put(quads):
    for q in quads:
        q = np.array(q, float); n = np.cross(q[1] - q[0], q[2] - q[0]); n /= np.linalg.norm(n) + 1e-12
        v = [np.concatenate([p, n, darkuv]) for p in q]
        for t in fan(v): GB.append(t)
GB = []
for s in (1, -1):
    ring = []  # el contorno de la puerta sobre la piel: x, y y a qué z está la carrocería ahí
    Q = game(np.array(part['doorR' if s > 0 else 'doorL']).reshape(-1, 8))[:, :3]
    up, lo = CFG['door'][:2]; pts = CFG.get('ring') or up[:-2] + [lo[1]] + lo[2:] + [lo[0]]
    pts = [p for i, p in enumerate(pts) if i == 0 or p != pts[i - 1]]
    dens = []
    for i in range(len(pts)):
        a, c = np.array(pts[i], float), np.array(pts[(i + 1) % len(pts)], float); n = max(1, int(np.linalg.norm(c - a) / 60))
        dens += [a + (c - a) * j / n for j in range(n)]
    for a in dens:
        gx, gy = (px(a[0]) - ox) * L, py(a[1]) * sy - y0
        d = np.hypot(Q[:, 0] - gx, Q[:, 1] - gy); near = d < d.min() + .02; sk = np.abs(Q[near, 2]); ring.append((gx, gy, sk.min()))
    ins = .30
    for i in range(len(ring)):
        a, c = ring[i], ring[(i + 1) % len(ring)]
        za, zb = max(.2, a[2] - ins), max(.2, c[2] - ins)
        q = [(a[0], a[1], s * (a[2] - .004)), (c[0], c[1], s * (c[2] - .004)), (c[0], c[1], s * zb), (a[0], a[1], s * za)]
        put([q[::-1] if s > 0 else q])
    m = np.mean([(r_[0], r_[1], max(.2, r_[2] - ins)) for r_ in ring], 0)
    for i in range(len(ring)):
        a, c = ring[i], ring[(i + 1) % len(ring)]
        q = [(m[0], m[1], s * m[2]), (c[0], c[1], s * max(.2, c[2] - ins)), (a[0], a[1], s * max(.2, a[2] - ins))]
        q = q if s > 0 else q[::-1]
        put([q])
    for ax in CFG['axis'] if CFG['tapa'] else []:  # tapa detrás de la rueda, donde estaba unida
        gx, gy = (ax[0] - ox) * L, ax[1] * sy - y0; zt = (CFG['zs'] - .0015) * sz; R2 = CFG['tapa'] * L; lo_ = gy - CFG['bajo'] * L
        c = [(gx + np.cos(k / 12 * 2 * np.pi) * R2, max(lo_, gy + np.sin(k / 12 * 2 * np.pi) * R2), s * zt) for k in range(12)]
        put([[(gx, gy, s * zt), c[k], c[(k + 1) % 12]] if s > 0 else [(gx, gy, s * zt), c[(k + 1) % 12], c[k]] for k in range(12)])
print('fondos oscuros', len(GB))
arr = {k: game(np.array(v).reshape(-1, 8), k == 'wheel').astype(np.float32) for k, v in part.items()}
if WHO == 'h6':
    # la malla de rombos de la parrilla son miles de huequitos de verdad: se cambia por una lámina curva con ese mismo dibujo
    PZ = lambda y_: np.interp(y_, [.702, .893, 1.003], [.515, .555, .405])  # medio ancho por dentro del marco cromado
    T = arr['body'].reshape(-1, 3, 8); C = T[..., :3].mean(1); fuera = (C[:, 0] > 2.10) & (C[:, 1] > .702) & (C[:, 1] < 1.003) & (np.abs(C[:, 2]) < PZ(C[:, 1]))
    g = T[fuera].reshape(-1, 8); base = lambda y_, z_: np.stack([np.ones_like(y_), y_, y_ * y_, z_ * z_, y_ * z_ * z_, z_ ** 4], -1)
    cel = np.stack([(g[:, 1] / .03).astype(int), ((g[:, 2] + 1) / .03).astype(int)], 1); u, iv = np.unique(cel, axis=0, return_inverse=True); iv = iv.ravel()
    top = np.array([np.percentile(g[iv == i, 0], 85) for i in range(len(u))]); fy, fz = (u[:, 0] + .5) * .03, (u[:, 1] + .5) * .03 - 1
    ok = ~((np.abs(fz) < .2) & (fy > .86) & (fy < .99)); co = np.linalg.lstsq(base(fy[ok], fz[ok]), top[ok], rcond=None)[0]
    ys = np.linspace(.690, 1.010, 6); zs = np.linspace(-1, 1, 15); G = np.zeros((6, 15, 8))
    for i, y_ in enumerate(ys):
        zz = zs * (PZ(y_) + .012); G[i, :, 0] = base(np.full(15, y_), zz) @ co - .004; G[i, :, 1] = y_; G[i, :, 2] = zz
    e = 1e-3; n_ = np.stack([np.ones((6, 15)), -(base(G[..., 1] + e, G[..., 2]) - base(G[..., 1], G[..., 2])) @ co / e, -(base(G[..., 1], G[..., 2] + e) - base(G[..., 1], G[..., 2])) @ co / e], -1)
    G[..., 3:6] = n_ / np.linalg.norm(n_, axis=-1, keepdims=True)
    arr['parrilla'] = np.array([t for i in range(5) for j in range(14) for t in ([G[i, j], G[i, j + 1], G[i + 1, j + 1]], [G[i, j], G[i + 1, j + 1], G[i + 1, j]])])[:, ::-1].reshape(-1, 8).astype(np.float32)
    arr['body'] = T[~fuera].reshape(-1, 8); print('parrilla: quitados', fuera.sum(), 'error de la curva', np.abs(base(fy[ok], fz[ok]) @ co - top[ok]).mean())
if WHO in ('h6', 'sonata'):
    # el dibujo de estos modelos viene en miles de retazos y no aguanta aligerarse: se guarda cada punto de color con su
    # lugar en el carro, y 3-atlas.py hace un dibujo nuevo sobre la malla ya liviana
    ko = np.where(used, kind[own], 9); D = {}
    for k, sel in (('body', ko == 0), ('wheel', ko == 1)):
        g = game(np.concatenate([pos[sel], nor[sel]], 1), k == 'wheel'); g[:, 3:6] /= np.linalg.norm(g[:, 3:6], axis=1, keepdims=True) + 1e-9
        D[k] = g.astype(np.float32); D[k + 'c'] = np.concatenate([lin(out[sel]), mask[sel][:, None], gloss[sel][:, None]], 1).astype(np.float32)
    np.savez(f'{OUT}/{WHO}-tex.npz', **D)
arr['fondo'] = np.array(GB).reshape(-1, 8).astype(np.float32)
for k, v in arr.items():
    v.tofile(f'{OUT}/{WHO}-{k}.bin'); meta['parts'][k] = len(v) // 3
json.dump(meta, open(f'{OUT}/{WHO}.json', 'w'), indent=1)
print({k: meta[k] for k in ('L', 'W', 'H', 'wheel', 'doors')})
