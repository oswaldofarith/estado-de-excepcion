"""El arte de la hoja del protagonista proyectado sobre la malla, como en un taller de modelado: la vista de
frente, la de espalda y la de lado se pegan sobre el cuerpo puesto en la misma pose de la hoja (brazos un poco
abiertos), y cada vértice mezcla las vistas según cuánto las mira de frente y si las ve sin nada delante.

Devuelve, para cada vértice, su coordenada en un atlas (frente, espalda, lado) y el peso de cada vista. El
lado izquierdo usa la misma vista de lado (la hoja dibuja solo uno). Las manos quedan con su color liso.

Uso desde export.py: proyectar(o) → dict(atlas=imagen, uv=(n,3,2) en [0,1], w=(n,3), a=(n,) cuánto pesa).
"""
import os, sys, numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from scipy.ndimage import maximum_filter
from perfil import mascara
from rig import IDX
from render import vnormals

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.append(os.path.join(HERE, '..'))
from fuera import fuera
REF = 'human/ref/hoja-protagonista.jpg'   # la hoja no va en el repositorio: ver ../fuera.py
# recuadros de las vistas en la hoja (coordenadas a 2000 de ancho)
BOX = {'front': (80, 160, 540, 1060), 'side': (1110, 160, 1370, 1060), 'back': (1470, 160, 1920, 1060)}
ANGV = {'front': 0.0, 'side': -np.pi / 2, 'back': np.pi}
ATLAS_H = 1024
# la cara de la hoja está ~1,9 cm más arriba que la de la malla (frente más corta): para que los ojos, la nariz
# y la boca pintados caigan en los de la malla, la altura de la cabeza se corre por tramos al proyectar
# (pares altura de la malla → altura en la hoja, en el marco de assemble; debajo de la primera, igual)
# la coronilla de la malla se baja (assemble: CROWN_Y, CROWN_K) para que la frente tenga la altura de la hoja del
# rostro; el arte sigue pegado al mismo punto de la cabeza
CROWN_Y, CROWN_K = 1.83, 0.82
WARP = [(1.60, 1.60), (1.647, 1.659), (1.712, 1.7305), (1.797, 1.8155), (CROWN_Y, 1.8452),
        (round(CROWN_Y + (1.973 - CROWN_Y) * CROWN_K, 4), 1.973)]


def warp_y(y):
    a = np.array(WARP)
    return np.where(y > a[0, 0], np.interp(y, a[:, 0], a[:, 1]), y)


def apose(V, I, Wt, Pk, ANG=0.36, LEG=0.085):
    """la pose de la hoja: brazos abiertos ANG y piernas LEG (radianes) desde la pose de reposo"""
    Vn = np.zeros_like(V)
    for s_, sg in (('L', 1), ('R', -1)):
        for root, ang, chain in (('arm', ANG, ('arm', 'fore', 'hand', 'fing', 'fing2', 'thumb')),
                                 ('thigh', LEG, ('thigh', 'shin', 'foot', 'toe'))):
            Sx = np.asarray(Pk[IDX[root + s_]]); a = sg * ang
            R = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
            w = sum((I == IDX[k + s_]) * Wt for k in chain).sum(1)
            Vn += w[:, None] * ((V - Sx) @ R.T + Sx - V)
    return V + Vn


def sheet_frames(mask, S):
    F = {}
    for v, (x0, y0, x1, y1) in BOX.items():
        X0, X1 = int(x0 * S), int(x1 * S)
        sub = mask[:, X0:X1]
        rows = np.where(sub.any(1))[0]; top, bot = rows.min(), rows.max()
        r = int(top + 0.17 * (bot - top)); cols = np.where(sub[r])[0]
        F[v] = dict(top=top, bot=bot, cx=X0 + (cols.min() + cols.max()) / 2)
    return F


def project(V, view, fr, top, bot):
    a = ANGV[view]; c, s = np.cos(a), np.sin(a)
    zc = V[:, 0] * s + V[:, 2] * c; depth = V[:, 0] * c - V[:, 2] * s
    k = (fr['bot'] - fr['top']) / (top - bot)
    return fr['cx'] - zc * k, fr['top'] + (top - V[:, 1]) * k, depth


def zbuffer(T, u, v, dep, shape, scale=0.5):
    H, W = int(shape[0] * scale), int(shape[1] * scale)
    zb = np.full((H, W), -1e9)
    us, vs = u * scale, v * scale
    for t in T:
        p = np.stack([us[t], vs[t]], 1)
        x0, y0 = np.floor(p.min(0)).astype(int); x1, y1 = np.ceil(p.max(0)).astype(int)
        x0 = max(x0, 0); y0 = max(y0, 0); x1 = min(x1, W - 1); y1 = min(y1, H - 1)
        if x1 < x0 or y1 < y0: continue
        xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        den = (p[1, 1] - p[2, 1]) * (p[0, 0] - p[2, 0]) + (p[2, 0] - p[1, 0]) * (p[0, 1] - p[2, 1])
        if abs(den) < 1e-12: continue
        w0 = ((p[1, 1] - p[2, 1]) * (xs - p[2, 0]) + (p[2, 0] - p[1, 0]) * (ys - p[2, 1])) / den
        w1 = ((p[2, 1] - p[0, 1]) * (xs - p[2, 0]) + (p[0, 0] - p[2, 0]) * (ys - p[2, 1])) / den
        w2 = 1 - w0 - w1
        m = (w0 >= -0.01) & (w1 >= -0.01) & (w2 >= -0.01)
        dz = w0 * dep[t[0]] + w1 * dep[t[1]] + w2 * dep[t[2]]
        sub = zb[y0:y1 + 1, x0:x1 + 1]
        sub[m] = np.maximum(sub[m], dz[m])
    return zb


def albedo(ref, mask, sigma=150, amt=0.35):
    """quita parte de la luz de estudio de la hoja (el juego pone la suya): divide por el brillo muy suavizado"""
    lum = ref.mean(2); m = mask.astype(float)
    bl = nd.gaussian_filter(lum * m, sigma) / np.maximum(nd.gaussian_filter(m, sigma), 1e-3)
    g = (bl / np.median(bl[mask])) ** amt
    return np.clip(ref / g[:, :, None], 0, 1)


def skin_px(px):
    mx = px.max(1); mn = px.min(1); sat = (mx - mn) / (mx + 1e-6)
    return (px[:, 0] > px[:, 2] * 1.25) & (px[:, 0] > 0.38) & (sat > 0.22) & (px[:, 1] < px[:, 0] * 0.9) & (px[:, 0] - px[:, 1] > 0.06)


COLLAR_TOP, COLLAR_GAP = 1.625, 0.012   # desde aquí arriba el cuello de la chaqueta toma el cuero de la hoja de más abajo (doblado hacia abajo, y cuánto más)


def proyectar(o, sharp=3.0):
    V0, T, K = o['V'], o['T'], o['K']
    Pk = o['d']['Pk']
    V = apose(V0, o['I'], o['W'], Pk)
    hoja = fuera(REF); ref = np.asarray(Image.open(hoja).convert('RGB')).astype(float) / 255
    mask = mascara(hoja); S = mask.shape[1] / 2000
    F = sheet_frames(mask, S)
    dist, (iy, ix) = nd.distance_transform_edt(~nd.binary_erosion(mask, iterations=3), return_indices=True)
    img = albedo(ref[iy, ix], mask)
    img = np.nan_to_num(img)          # fuera de la figura, el color del borde más cercano
    # lejos de la figura, el relleno se difumina (las rayas del relleno pesan mucho en JPEG y nadie las ve)
    far = dist > 6
    blur = np.stack([nd.gaussian_filter(img[:, :, c], 12) for c in range(3)], 2)
    img = np.where(far[:, :, None], blur, img)
    top, bot = float(warp_y(V[:, 1].max())), V[:, 1].min()   # el marco de la hoja: la coronilla de antes
    N = vnormals(V, T)
    V = V.copy()
    fold = np.isin(K, (6, 7)) & (V0[:, 1] > COLLAR_TOP)
    V[fold, 1] -= 2 * (V[fold, 1] - COLLAR_TOP) + COLLAR_GAP
    V[:, 1] = warp_y(V[:, 1])
    head = (V0[:, 1] > 1.62) & (np.abs(V0[:, 2]) < 0.16)
    neck = (K == 0) & (V0[:, 1] > 1.55) & (V0[:, 1] < 1.66) & (np.abs(V0[:, 2]) < 0.16) & (V0[:, 0] > -0.02)   # garganta: la hoja pinta ahí el cuello de la camisa
    # el cuello de la camisa y el oro (cadena, reloj, pulsera) se quedan con su color: en la hoja no calzan al
    # centímetro y salían rayas de piel y de cuello
    shirt_collar = (K == 1) & (V0[:, 1] > 1.57)
    arms = sum((o['I'] == IDX[k + s_]) * o['W'] for k in ('arm', 'fore', 'hand', 'fing', 'fing2', 'thumb') for s_ in 'LR').sum(1)
    legs = sum((o['I'] == IDX[k + s_]) * o['W'] for k in ('thigh', 'shin', 'foot', 'toe') for s_ in 'LR').sum(1)
    # piel sin proyectar: manos (y cualquier piel de brazos o piernas), garganta y cuello de la camisa; el pecho
    # que deja ver la camisa abierta sí toma la hoja (vello y cadena dibujados)
    gold_band = (K == 8) & (arms > 0.3)           # reloj y pulsera
    hand = ((K == 0) & ~head & ((arms > 0.3) | (legs > 0.3))) | neck | shirt_collar | gold_band
    # el canto de la chaqueta en lo alto de la abertura (junto a la garganta) se ve de lado: la hoja lo pintaba
    # estirado, como astillas con rayas claras; queda del cuero liso
    hand |= (K == 9) & (V0[:, 1] > 1.45)
    hand |= (K == 6) & (V0[:, 0] > 0) & (np.abs(V0[:, 2]) < 0.075) & (V0[:, 1] > 1.52)
    # lo alto del cuello de la chaqueta (cuero y tejido de punto) sube más que en la hoja: ahí la hoja pinta la piel
    # del cuello y la barba, con una raya recta donde acaba su cuello. Ahí se toma el cuero de la hoja de justo debajo,
    # como si el cuello se doblara hacia abajo (el juego dobla igual la altura con que lee la hoja): queda con la misma
    # textura de cuero que el resto, sin piel encima
    fold = np.isin(K, (6, 7)) & (V0[:, 1] > COLLAR_TOP)
    # la suela: caucho oscuro parejo (la de la hoja no calza al milímetro con la de la malla y salía a manchas)
    hand |= (K == 5) & (legs > 0.3) & (V0[:, 1] < V0[:, 1].min() + 0.034)
    collar = (K == 1) & (V0[:, 1] > 1.52)
    dirs = {'front': np.array([1., 0, 0]), 'back': np.array([-1., 0, 0]), 'side': np.array([0, 0, 1.]), 'sideL': np.array([0, 0, -1.])}
    UV = {}; W = {}; A_ = {}; Hh, Ww = mask.shape
    for vn, dirn in dirs.items():
        base = 'side' if vn.startswith('side') else vn
        u, v, dep = project(V, base, F[base], top, bot)
        if vn == 'sideL': dep = -dep
        Tz = T[~fold[T].any(1)]   # (el cuello doblado queda detrás del pecho: no tapa nada)
        zb = zbuffer(Tz, u, v, dep, mask.shape)   # con la cabeza corrida igual que las coordenadas
        zbd = maximum_filter(zb, size=9)
        ui = np.clip((u * 0.5).astype(int), 0, zb.shape[1] - 1); vi = np.clip((v * 0.5).astype(int), 0, zb.shape[0] - 1)
        # visible: delante en el z-buffer, y no pegado al borde de algo que lo tapa (la hoja y la malla no calzan
        # al milímetro: la mano delante del muslo pintaría el muslo de piel)
        vis = (dep >= zb[vi, ui] - 0.012) & (dep >= zbd[vi, ui] - 0.12)
        vis |= fold   # el cuello doblado no se mira contra el z-buffer: lo que lee es el cuero de delante
        uc = np.clip(u.astype(int), 0, Ww - 1); vc = np.clip(v.astype(int), 0, Hh - 1)
        ins = dist[vc, uc] < 30
        sk = skin_px(ref[iy, ix][vc, uc])
        okc = np.where(head | collar, True, ~sk | (K >= 8))   # piel de la hoja solo sobre piel
        # y al revés junto al cuello: la piel de la malla que asoma entre la chaqueta y la garganta solo toma piel
        # de la hoja (la hoja pinta ahí el cuello de la camisa y la chaqueta, y salían astillas oscuras)
        okc &= ~((K == 0) & ~head & (V0[:, 1] > 1.47)) | sk
        # el cuello doblado solo lee cuero (oscuro): atrás la hoja aún pinta la nuca un poco más abajo
        okc &= ~fold | ((ref[iy, ix][vc, uc] @ np.array([0.3, 0.55, 0.15]) < 0.42) & ~sk)
        ok = vis * ins * okc * ~hand
        W[vn] = (np.abs(N @ dirn) + 0.03) ** np.where(head, 2 * sharp, sharp) * ok
        A_[vn] = (np.abs(N @ dirn) + 0.03) ** sharp * ok   # para cuánto manda la hoja (sin el afilado de la cabeza)
        UV[base] = np.stack([u, v], 1)
    # atlas: los tres recuadros de la hoja uno al lado del otro, a ATLAS_H de alto
    tiles = []; off = {}; x = 0
    for vn in ('front', 'back', 'side'):
        x0, y0, x1, y1 = [int(c * S) for c in BOX[vn]]
        tiles.append((vn, x0, y0, x1, y1)); off[vn] = x; x += x1 - x0
    hgt = tiles[0][4] - tiles[0][2]
    sc = ATLAS_H / hgt
    AW = int(np.ceil(x * sc / 4) * 4)
    atlas = np.zeros((ATLAS_H, AW, 3))
    for vn, x0, y0, x1, y1 in tiles:
        crop = Image.fromarray((img[y0:y1, x0:x1] * 255).astype(np.uint8)).resize((int(round((x1 - x0) * sc)), ATLAS_H), Image.LANCZOS)
        a = np.asarray(crop) / 255; ox = int(round(off[vn] * sc))
        atlas[:, ox:ox + a.shape[1]] = a[:, :AW - ox]
    uvs = np.zeros((len(V), 3, 2))
    for j, vn in enumerate(('front', 'back', 'side')):
        x0, y0, x1, y1 = [int(c * S) for c in BOX[vn]]
        uvs[:, j, 0] = ((UV[vn][:, 0] - x0) * sc + off[vn] * sc) / AW
        uvs[:, j, 1] = ((UV[vn][:, 1] - y0) * sc) / ATLAS_H
        # (el juego la recorta al recuadro de cada vista, para que no muestree el vecino)
    w3 = np.stack([W['front'], W['back'], W['side'] + W['sideL']], 1)
    tot = w3.sum(1)
    wn = w3 / np.maximum(tot, 1e-9)[:, None]
    a = np.clip(sum(A_.values()) / 0.002, 0, 1)
    # en la cabeza, lo que mira arriba o abajo (coronilla, bajo la mandíbula) no lo ve ninguna vista: queda la
    # textura propia de la cabeza
    a *= np.where(head, 1 - np.clip((-N[:, 1] - 0.6) / 0.3, 0, 1), 1)
    # la cabeza y los ojos ya traen la hoja del rostro en su propia textura (rostro.py), más nítida
    if 'tex_parts' in o: a *= ~np.isin(o['P'], o['tex_parts'])
    # color de piel de la hoja (para las manos, que no se proyectan): la piel del frente
    fu = UV['front']; vc = np.clip(fu[:, 1].astype(int), 0, Hh - 1); uc = np.clip(fu[:, 0].astype(int), 0, Ww - 1)
    px = ref[vc, uc]; hs = head & skin_px(px) & (W['front'] > 0.3)
    skin = np.median(px[hs], 0) if hs.sum() > 20 else None
    return dict(atlas=atlas, uv=uvs, w=wn, a=a, skin=skin, Va=V, warp=WARP,
                clamp=[[(off[vn] * sc + 1) / AW, ((off[vn] + int(BOX[vn][2] * S) - int(BOX[vn][0] * S)) * sc - 1) / AW] for vn in ('front', 'back', 'side')])


def fit_uv(Va, uv):
    """la coordenada del atlas es lineal en la posición en pose de hoja: u, v = a0 + a·(x, y, z). Devuelve los 3×2
    juegos de 4 coeficientes (el juego los aplica al cargar, sobre la misma pose calculada con los huesos)"""
    X = np.c_[np.ones(len(Va)), Va]
    out = []
    for j in range(3):
        row = []
        for c in range(2):
            cf, *_ = np.linalg.lstsq(X, uv[:, j, c], rcond=None); row.append([float(x) for x in cf])
        out.append(row)
    return out
