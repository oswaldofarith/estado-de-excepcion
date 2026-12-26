"""Arma la malla del protagonista (src/herobody-data.js) a partir del cuerpo humano de MakeHuman (CC0).

Uso: python3 pipeline/human/build.py [carpeta de caché] [--preview carpeta]
(hace falta numpy, scipy y fast-simplification; la malla base se baja de GitHub si no está)

Pasos: forma atlética (shape.py) → esqueleto de 25 huesos y pesos (rig.py) → pose de armado con los brazos
colgando → ropa sobre el mismo cuerpo (jean, botas, camisa metida, chaqueta abierta con su cuello, puños y
ruedo de punto, correa), pelo, barba, cejas y ojos → menos triángulos donde no hacen falta → datos."""
import sys, os, json, base64, zlib
import numpy as np
import scipy.sparse as sp
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mh import Base, data_dir, skeleton
from shape import build_shape
from rig import NAMES, PARENT, IDX, to_game, joints, bind, fk, map_weights, bake_pose, skin_dq

HEIGHT = 1.9  # coronilla (sin pelo) en unidades del modelo, como el personaje anterior

# colores (sRGB) y tipo de tela (para la textura del sombreador en hero.js)
PAL = {
    'skin': ('#c08f72', 0), 'skinDark': ('#a7785d', 0), 'lips': ('#8a5242', 0), 'white': ('#e9e3d8', 9), 'iris': ('#2a1a10', 9),
    'shirt': ('#242228', 1), 'pants': ('#2b3449', 2), 'hair': ('#17110d', 3), 'fade': ('#3a2d25', 3), 'beard': ('#1d1510', 4),
    'boots': ('#30231a', 5), 'sole': ('#1b1612', 5), 'belt': ('#5b3b22', 5), 'jacket': ('#1e1c1c', 6), 'rib': ('#121111', 7),
    'zip': ('#3a3836', 6), 'gold': ('#c9a03c', 8), 'buckle': ('#8f8a7c', 8), 'brow': ('#1d140e', 4),
}

def hexrgb(h):
    return np.array([int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16)]) / 255.0

def tris_of(F):
    T = []
    for f in F:
        T.append([f[0], f[1], f[2]])
        if len(f) == 4: T.append([f[0], f[2], f[3]])
    return np.array(T, int)

def normals(V, T):
    n = np.zeros_like(V)
    fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    for k in range(3): np.add.at(n, T[:, k], fn)
    l = np.linalg.norm(n, axis=1, keepdims=True); l[l == 0] = 1
    return n / l

def adjacency(T, n):
    r = np.concatenate([T[:, 0], T[:, 1], T[:, 2], T[:, 1], T[:, 2], T[:, 0]])
    c = np.concatenate([T[:, 1], T[:, 2], T[:, 0], T[:, 0], T[:, 1], T[:, 2]])
    A = sp.coo_matrix((np.ones(len(r)), (r, c)), shape=(n, n)).tocsr()
    A.data[:] = 1
    d = np.asarray(A.sum(1)).ravel(); d[d == 0] = 1
    return sp.diags(1 / d) @ A

def smooth_field(L, f, it):
    for _ in range(it): f = L @ f
    return f

def smooth_pos(L, V, mask, it, lam=0.5):
    """suaviza (Laplaciano) solo los vértices con máscara > 0, en proporción a la máscara"""
    V = V.copy(); m = mask[:, None] * lam
    for _ in range(it): V = V + m * (L @ V - V)
    return V

def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)


def build(cache, preview=None):
    b = Base(data_dir(cache))
    build_shape(b)
    bones, W = skeleton(b)
    groups = np.array(b.G)
    Fb = [f for f, g in zip(b.F, b.G) if g == 'body']
    Tb = tris_of(Fb); used = np.unique(Tb)
    V = to_game(b.v); lo = V[used, 1].min(); top = V[used, 1].max(); s = HEIGHT / (top - lo)
    xf = lambda p: (to_game(p) - np.array([0, lo, 0])) * s
    V = xf(b.v)
    J = joints(bones, xf)
    off, loc, _ = bind(J)
    idx, w, acc = map_weights(W, len(V))
    # pose de armado: brazos colgando (cuaterniones duales, para que el hombro no se aplaste)
    Rk, Pk = bake_pose(J, off, loc, 0.07, 1.1)  # hombros rectos y anchos, como la hoja
    V = skin_dq(V, idx, w, fk(off, loc), (Rk, Pk))
    # esqueleto en esa pose: posiciones y giros locales
    nb = len(NAMES)
    boff = [Pk[i] - (Pk[PARENT[i]] if PARENT[i] >= 0 else 0) for i in range(nb)]
    boff = [(Rk[PARENT[i]].T @ boff[i]) if PARENT[i] >= 0 else boff[i] for i in range(nb)]
    bloc = [(Rk[PARENT[i]].T @ Rk[i]) if PARENT[i] >= 0 else Rk[i] for i in range(nb)]

    # ---------------- el cuerpo y sus zonas ----------------
    n = len(V)
    L = adjacency(Tb, n)
    N = normals(V, Tb)
    A = acc / np.maximum(acc.sum(1, keepdims=True), 1e-9)  # peso de cada hueso nuestro
    col = lambda *names: sum(A[:, IDX[k]] for k in names)
    w_head = col('head'); w_neck = col('neck')
    w_hand = col('handL', 'handR', 'fingL', 'fingR', 'fing2L', 'fing2R', 'thumbL', 'thumbR')
    w_arm = col('armL', 'armR', 'foreL', 'foreR', 'clavL', 'clavR') + w_hand
    w_leg = col('thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR', 'toeL', 'toeR')
    y = V[:, 1]
    Jh = Pk[IDX['head']]; Jn = Pk[IDX['neck']]
    WAIST = Pk[IDX['hips']][1] + 0.035  # pretina del jean
    WRIST = {s_: Pk[IDX['hand' + s_]] for s_ in 'LR'}
    ANK = Pk[IDX['footL']][1]

    # distancia a la muñeca a lo largo del brazo (para el puño de la chaqueta)
    def along_arm(v, s_):
        e = Pk[IDX['fore' + s_]]; h = Pk[IDX['hand' + s_]]; d = (h - e) / np.linalg.norm(h - e)
        return (v - h) @ d  # >0: más allá de la muñeca (mano)
    aw = np.where(V[:, 2] < 0, along_arm(V, 'L'), along_arm(V, 'R'))

    is_arm = w_arm > 0.5
    is_head = (w_head + w_neck) > 0.5
    is_leg = (w_leg > 0.5) | ((y < WAIST) & ~is_arm)
    # tronco cubierto por la chaqueta: lo que no es brazo, ni pierna, ni cabeza, por encima de la pretina
    torso = ~is_arm & ~is_head & ~is_leg & (y > WAIST - 0.06)
    # chaqueta: tronco desde un poco abajo de la pretina, brazos hasta antes de la muñeca, cuello hasta su base
    neck_line = Jn[1] + 0.01 - 0.03 * smoothstep(0.0, 0.08, V[:, 0] - Jn[0])  # por delante baja un poco
    low = ~is_arm & ~is_head & (y > WAIST - 0.06) & (y <= WAIST + 0.01) & (w_leg < 0.6)
    jk = ((torso & (y < neck_line + 0.02)) | low | (is_arm & (aw < -0.055))) & (y > WAIST - 0.06)

    # ---------------- colores ----------------
    C = np.tile(hexrgb(PAL['skin'][0]), (n, 1)); K = np.zeros(n)
    def paint(mask, key, amt=None, soft=0):
        c = hexrgb(PAL[key][0])
        a = mask.astype(float) if amt is None else np.clip(amt, 0, 1)
        if soft: a = smooth_field(L, a, soft)
        a = a[:, None]
        C[:] = C * (1 - a) + c * a; K[a[:, 0] > 0.5] = PAL[key][1]

    # ---------------- jean y botas: el mismo cuerpo, más grueso y sin músculos marcados ----------------
    legs = is_leg & ~is_arm & (y < WAIST + 0.005)
    boot = legs & (y < ANK + 0.12)
    jean = legs & ~boot
    offs = np.zeros(n)
    offs[jean] = 0.009; offs[boot] = 0.012
    # corte recto del jean: debajo de la rodilla no se pega a la pantorrilla
    offs = smooth_field(L, offs, 6)
    V2 = V + N * offs[:, None]
    V2 = smooth_pos(L, V2, jean.astype(float) * 0.8, 6)
    # botas: sin dedos, punta redondeada, suela plana
    V2 = smooth_pos(L, V2, smoothstep(ANK + 0.16, ANK + 0.04, y) * boot, 25, 0.5)
    bot = boot & (V2[:, 1] < 0.035)
    V2[bot, 1] = np.minimum(V2[bot, 1], 0.004) * 0 + np.where(V2[bot, 1] < 0.018, 0.0, V2[bot, 1])
    paint(jean, 'pants'); paint(boot, 'boots'); paint(boot & (V2[:, 1] < 0.022), 'sole')

    # ---------------- cabeza: pelo, barba, cejas, labios ----------------
    hl = V - Jh  # respecto a la articulación de la cabeza
    hx, hy, hz = hl[:, 0], hl[:, 1], hl[:, 2]
    head = w_head > 0.6
    brow = b.mag('eyebrows/eyebrows-trans-up.target'); brow = brow / brow.max()
    lips = np.maximum(b.mag('mouth/mouth-upperlip-volume-incr.target'), b.mag('mouth/mouth-lowerlip-volume-incr.target'))
    lips = lips / lips.max()
    # (respecto a la articulación de la cabeza: nariz ≈ 0, cejas ≈ 0,09, coronilla ≈ 0,16, labios ≈ −0,03)
    side = np.abs(hz)
    ear = head & (side > 0.1) & (hy > -0.06) & (hy < 0.05) & (hx < 0.03) & (hx > -0.06)
    # (ojos a 0,043 sobre la articulación de la cabeza; frente hasta 0,118; coronilla a 0,16)
    # arriba: pelo corto peinado hacia atrás, con algo de volumen adelante
    # pelo de arriba como en la hoja: línea del pelo alta adelante con entradas, a los lados empieza arriba
    # de la sien (abajo queda el degradado) y atrás baja hasta media nuca
    from headtex import hairline
    HAIR_SIDE_CUT = 0.75   # cuánto se adelgaza el pelo en la sien
    Lh = hairline(hx, hz)
    top_amt = smoothstep(Lh - 0.004, Lh + 0.004, hy) * head * ~ear
    vol = smoothstep(Lh - 0.004, Lh + 0.022, hy) * head * ~ear  # el volumen crece desde el borde, sin escalón
    top_hair = top_amt > 0.5
    # rebajado alto: de casi piel abajo (arriba de la oreja) a oscuro donde empieza el pelo de arriba
    fade_zone = head & ~ear & ~top_hair & (hy > -0.065) & ((hx < 0.065) | (hy > 0.1))
    fade_zone &= ~((hx > 0.0) & (hy < 0.035) & (side < 0.07))  # la cara no
    fade_amt = np.where(fade_zone, 0.3 + 0.5 * smoothstep(-0.05, 0.1, hy), 0)
    paint(None, 'fade', fade_amt, 1)
    paint(None, 'hair', np.clip(smooth_field(L, top_amt, 1) * 1.5 - 0.25, 0, 1), 0)
    # a los lados, cerca del borde del pelo, el pelo es corto (como en la hoja): sin esto la esquina de la frente
    # y la sien quedaban abultadas, con un escalón donde empieza el pelo de arriba
    th_ = np.abs(np.arctan2(hz, hx - 0.01))
    taper = 1 - HAIR_SIDE_CUT * smoothstep(0.6, 1.2, th_) * (1 - smoothstep(Lh, Lh + 0.055, hy))
    hair_off = vol * taper * (0.017 + 0.058 * smoothstep(-0.03, 0.11, hx) * smoothstep(0.06, 0.15, hy) + 0.006 * smoothstep(0.0, 0.05, hz)) + fade_amt * 0.0015
    hair_off = smooth_field(L, hair_off, 4)
    V2 += N * hair_off[:, None]
    # barba recortada: bigote, mentón, quijada y patillas; las mejillas altas quedan libres
    from headtex import beard_mask
    beard = head & ~ear & (beard_mask(hx, hy, side, lips) > 0.5)
    paint(beard, 'beard', smooth_field(L, beard.astype(float), 1) * 1.6)
    V2 += N * (smooth_field(L, beard.astype(float), 3) * (0.003 + 0.002 * smoothstep(0.0, -0.06, hy)))[:, None]
    # cejas tupidas, rectas, un poco caídas hacia afuera
    bl = 0.055 + 0.004 * np.sin(np.clip((side - 0.012) / 0.05, 0, 1) * np.pi) - 0.005 * smoothstep(0.042, 0.06, side)
    brows = head & (hx > 0.07) & (side > 0.011) & (side < 0.06) & (hy > bl) & (hy < bl + 0.012 - 0.004 * smoothstep(0.04, 0.06, side))
    paint(brows, 'brow', smooth_field(L, brows.astype(float), 1) * 1.6)
    V2 += N * (brows * 0.0025)[:, None]
    paint(head & (lips > 0.3), 'lips', soft=1)

    # ---------------- camisa: lo que queda del tronco a la vista en la abertura de la chaqueta ----------------
    paint(torso & ~jk | (torso & (y < neck_line + 0.02)), 'shirt')
    V2 += N * ((torso & ~is_head) * 0.004)[:, None]

    # ---------------- la chaqueta: una capa sobre tronco y brazos, abierta adelante ----------------
    # cara de la chaqueta = las del cuerpo con todos sus vértices en la zona
    Tj = Tb[jk[Tb].all(1)]
    # la abertura: adelante y cerca del centro (más ancha abajo)
    def opening(P):
        gap = 0.055 + 0.035 * smoothstep(1.35, WAIST, P[:, 1])
        return (P[:, 0] > 0) & (np.abs(P[:, 2]) < gap) & (P[:, 1] < neck_line_at(P) + 0.03)
    def neck_line_at(P):
        return Jn[1] + 0.01 - 0.03 * smoothstep(0.0, 0.08, P[:, 0] - Jn[0])
    cen = V[Tj].mean(1)
    Tj = Tj[~opening(cen) | (cen[:, 0] < 0.02) | np.zeros(len(Tj), bool)]
    jv = np.unique(Tj)
    jo = np.zeros(n); jo[jv] = np.where(is_arm[jv], 0.017, 0.026)
    jo = smooth_field(L, jo, 3)
    VJ = V + N * jo[:, None]
    m = np.zeros(n); m[jv] = 1
    VJ = smooth_pos(L, VJ, m, 12, 0.5)  # cuero liso: sin abdominales ni pectorales
    return dict(V=V, V2=V2, C=C, K=K, Tb=Tb, Tj=Tj, VJ=VJ, idx=idx, w=w, boff=boff, bloc=bloc, Pk=Pk, Rk=Rk, jk=jk, torso=torso,
                is_arm=is_arm, groups=groups, b=b, w_head=w_head, w_neck=w_neck, lips=lips, Fb=Fb)

if __name__ == '__main__':
    build(sys.argv[1] if len(sys.argv) > 1 else '/tmp/mh')

def landmarks(d):
    V = d['V']; b = d['b']; Jh = d['Pk'][IDX['head']]
    head = np.zeros(len(V), bool); head[np.unique(d['Tb'])] = True
    hl = V - Jh
    brow = b.mag('eyebrows/eyebrows-trans-up.target'); lips = b.mag('mouth/mouth-upperlip-volume-incr.target')
    out = {'top': hl[head, 1].max(), 'brow': hl[brow > brow.max() * 0.6].mean(0), 'lips': hl[lips > lips.max() * 0.5].mean(0)}
    face = head & (hl[:, 1] > -0.2) & (hl[:, 1] < 0.2) & (np.abs(hl[:, 2]) < 0.1)
    i = np.argmax(np.where(face, hl[:, 0], -9)); out['nose'] = hl[i]
    return out
