"""Textura de la cabeza: el pelo, el degradado, la barba, las cejas y los labios se calculan en cada texel
(no en cada vértice), con las mismas reglas medidas sobre el cráneo, así los bordes salen limpios y con pelitos
en lugar de dientes de sierra. Usa las coordenadas UV de MakeHuman (isla de la cabeza)."""
import numpy as np

def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)

def hexrgb(h):
    return np.array([int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16)]) / 255.0

def vnoise(P):
    """ruido de valor 3D, 0..1"""
    i = np.floor(P); f = P - i; f = f * f * (3 - 2 * f)
    def H(o):
        q = i + o
        return np.modf(np.sin(q @ np.array([127.1, 311.7, 74.7])) * 43758.5453)[0] % 1.0
    o = np.array
    x00 = H(o([0, 0, 0])) * (1 - f[:, 0]) + H(o([1, 0, 0])) * f[:, 0]
    x10 = H(o([0, 1, 0])) * (1 - f[:, 0]) + H(o([1, 1, 0])) * f[:, 0]
    x01 = H(o([0, 0, 1])) * (1 - f[:, 0]) + H(o([1, 0, 1])) * f[:, 0]
    x11 = H(o([0, 1, 1])) * (1 - f[:, 0]) + H(o([1, 1, 1])) * f[:, 0]
    y0 = x00 * (1 - f[:, 1]) + x10 * f[:, 1]; y1 = x01 * (1 - f[:, 1]) + x11 * f[:, 1]
    return np.abs(y0 * (1 - f[:, 2]) + y1 * f[:, 2])

BOX = (0.625, 0.15, 1.0, 0.85)  # isla de la cabeza en el atlas de MakeHuman (u0, v0, u1, v1)

def in_box(uv):
    return (uv[..., 0] > BOX[0]) & (uv[..., 0] < BOX[2]) & (uv[..., 1] > BOX[1]) & (uv[..., 1] < BOX[3])

def remap(uv):
    return np.stack([(uv[:, 0] - BOX[0]) / (BOX[2] - BOX[0]), (uv[:, 1] - BOX[1]) / (BOX[3] - BOX[1])], 1)


def hairline(hx, hz):
    """altura (respecto a la articulación de la cabeza) donde empieza el pelo de arriba, según el ángulo
    alrededor de la cabeza: alta adelante con entradas, baja suave por los lados hasta media nuca"""
    th = np.abs(np.arctan2(hz, hx - 0.01))
    return np.interp(th, [0.0, 0.3, 0.55, 0.85, 1.15, 1.6, 2.3, np.pi], [0.114, 0.117, 0.12, 0.11, 0.104, 0.1, 0.09, 0.084])


def beard_mask(hx, hy, side, lips):
    """0..1: dónde va la barba (posición respecto a la articulación de la cabeza, pose de armado)"""
    # borde de arriba al centro (bigote) y a los lados (mejilla baja que sube hasta la patilla)
    top_c = -0.012 - 0.012 * smoothstep(0.02, 0.04, side)
    top_l = np.interp(hx, [0.0, 0.035, 0.045, 0.06, 0.085, 0.11, 0.14], [0.05, 0.05, 0.022, -0.004, -0.017, -0.028, -0.03])
    t = smoothstep(0.03, 0.05, side)
    top = top_c * (1 - t) + top_l * t
    m = smoothstep(top + 0.003, top - 0.004, hy)
    # por detrás: delante de la oreja, y bajo la quijada se va hacia atrás
    back = 0.014 - 0.75 * np.clip(-0.03 - hy, 0, None)
    m *= smoothstep(back - 0.003, back + 0.003, hx)
    m *= 1 - smoothstep(0.098, 0.102, hx) * smoothstep(-0.011, -0.006, hy)  # la nariz
    m *= 1 - smoothstep(0.7, 0.88, lips)
    m *= smoothstep(-0.118, -0.102, hy)  # bajo la quijada no baja por el cuello
    return m


def head_color(hl, wh, lips, PAL, base=None):
    """color de cada punto de la cabeza; hl: posición respecto a la articulación de la cabeza (pose de armado)"""
    hx, hy, hz = hl[:, 0], hl[:, 1], hl[:, 2]
    side = np.abs(hz)
    n1 = vnoise(hl * 380.0); n2 = vnoise(hl * 90.0); n3 = vnoise(hl * np.array([22.0, 260.0, 330.0])); n4 = vnoise(hl * np.array([40.0, 600.0, 700.0]))
    skin = hexrgb(PAL['skin'][0])
    C = np.tile(skin, (len(hl), 1)) * (0.96 + 0.08 * n2)[:, None]
    if base is not None:  # en el borde con el cuello, el color de vértice (sin costura)
        t = smoothstep(0.55, 0.95, wh)[:, None]
        C = base * (1 - t) + C * t
    # rubor en mejillas, nariz y orejas; sombra suave bajo los ojos
    blush = smoothstep(0.03, 0.0, np.abs(hy + 0.0)) * smoothstep(0.03, 0.06, side) * smoothstep(0.06, 0.09, hx)
    blush += smoothstep(0.115, 0.135, hx) * smoothstep(0.03, -0.0, np.abs(hy - 0.005))
    C = C * (1 - 0.12 * np.clip(blush, 0, 1)[:, None]) + np.array([0.62, 0.32, 0.26]) * (0.12 * np.clip(blush, 0, 1))[:, None]
    under = smoothstep(0.012, 0.0, np.abs(hy - 0.026)) * smoothstep(0.01, 0.02, side) * smoothstep(0.055, 0.04, side) * (hx > 0.07)
    C *= (1 - 0.13 * under)[:, None]
    # sombras y arrugas de la hoja: cuencas, ceño, frente, pómulos y surcos de la nariz
    sock = smoothstep(0.016, 0.0, np.abs(hy - 0.046)) * smoothstep(0.008, 0.016, side) * smoothstep(0.06, 0.048, side) * smoothstep(0.07, 0.09, hx)
    crease = smoothstep(0.0022, 0.0, np.abs(hy - (0.051 + 0.002 * np.sin(np.clip((side - 0.015) / 0.035, 0, 1) * np.pi)))) * smoothstep(0.014, 0.018, side) * smoothstep(0.05, 0.044, side) * (hx > 0.08)
    furrow = smoothstep(0.0014, 0.0, np.abs(side - 0.0065 - 0.04 * (hy - 0.06))) * smoothstep(0.053, 0.058, hy) * smoothstep(0.07, 0.063, hy) * (hx > 0.1)
    fhl = sum(smoothstep(0.0015, 0.0, np.abs(hy - y0 - 0.002 * np.cos(side * 40))) for y0 in (0.083, 0.094)) * smoothstep(0.045, 0.02, side) * (hx > 0.09)
    cheek = smoothstep(0.012, 0.0, np.abs(hy + 0.004 + 0.1 * (side - 0.06))) * smoothstep(0.045, 0.06, side) * smoothstep(0.085, 0.07, side) * (hx > 0.03)
    naso = smoothstep(0.0025, 0.0, np.abs(side - (0.019 + 0.35 * np.clip(-hy, 0, 0.04)))) * smoothstep(0.004, -0.004, hy) * smoothstep(-0.03, -0.022, hy) * (hx > 0.09)
    shade = 0.28 * sock + 0.4 * crease + 0.25 * furrow + 0.2 * fhl + 0.18 * cheek + 0.35 * naso
    C *= (1 - np.clip(shade, 0, 0.55))[:, None]
    head = wh > 0.6
    ear = head & (side > 0.1) & (hy > -0.06) & (hy < 0.05) & (hx < 0.03) & (hx > -0.06)
    def lay(a, col):
        a = np.clip(a, 0, 1)[:, None]
        return C * (1 - a) + np.asarray(col) * a
    # degradado: piel con puntitos oscuros que se van juntando hacia arriba
    Lh = hairline(hx, hz)
    th = np.abs(np.arctan2(hz, hx - 0.01))
    # la cara (frente, sienes delanteras, mejillas) queda sin degradado, con borde suave
    facew = smoothstep(0.066, 0.055, side) * smoothstep(0.02, 0.05, hx) * smoothstep(Lh + 0.01, Lh - 0.01, hy)
    facew = np.maximum(facew, smoothstep(0.045, 0.03, hy) * smoothstep(-0.005, 0.02, hx) * smoothstep(0.09, 0.08, side))
    low = -0.03 - 0.05 * smoothstep(0.02, -0.06, hx)  # arriba de la oreja a los lados, más abajo en la nuca
    fz = head & ~ear
    nf = vnoise(hl * 1100.0)
    dens = 0.3 + 0.68 * smoothstep(low, Lh + 0.005, hy) ** 1.2 + 0.1 * (nf - 0.5)
    fa = np.clip(dens, 0, 1) * smoothstep(low - 0.03, low, hy) * (1 - facew) * fz * smoothstep(0.6, 0.92, wh)
    C = lay(fa, hexrgb(PAL['fade'][0]) * 0.6)
    # pelo de arriba, peinado hacia atrás: mechones a lo largo y borde con pelitos
    edge = Lh + 0.0012 * (n1 - 0.5) + 0.002 * (n2 - 0.5)
    ew = 0.0015 + 0.005 * smoothstep(0.7, 1.3, th)  # adelante el borde es nítido; a los lados y atrás se funde
    hair = smoothstep(edge - ew, edge + ew, hy) * head * ~ear
    hc = hexrgb(PAL['hair'][0]) * (0.6 + 0.55 * n3 + 0.35 * n4)[:, None] * (1 + 0.9 * smoothstep(0.12, 0.17, hy) * smoothstep(-0.06, 0.04, hx))[:, None]
    C = C * (1 - hair[:, None]) + hc * hair[:, None]
    # barba recortada como en la hoja: bigote, mentón, quijada y mejillas bajas, unida a las patillas
    jitter = 0.0012 * (n1 - 0.5) + 0.0015 * (n2 - 0.5)
    beard = beard_mask(hx + jitter, hy + jitter, side, lips) * head * ~ear
    beard = np.clip(beard * (1.6 + 1.2 * (n1 - 0.5)) - 0.3 * (1 - beard), 0, 1)
    beard *= smoothstep(0.6, 0.72, wh)  # el borde con el cuello, suave
    bc = hexrgb(PAL['beard'][0]) * (0.7 + 0.7 * n1)[:, None]
    C = C * (1 - beard[:, None]) + bc * beard[:, None]
    # cejas gruesas y rectas, con pelitos inclinados hacia afuera
    bl = 0.055 + 0.004 * np.sin(np.clip((side - 0.012) / 0.05, 0, 1) * np.pi) - 0.005 * smoothstep(0.042, 0.06, side)
    bt = bl + 0.01 - 0.005 * smoothstep(0.03, 0.058, side)
    nb = vnoise(np.stack([hx * 200, (hy - side * 0.5) * 1500, hz * 200], 1))
    brow = smoothstep(bl - 0.001, bl + 0.0015, hy) * smoothstep(bt + 0.0015, bt - 0.001, hy) * \
        smoothstep(0.007, 0.011, side) * smoothstep(0.058, 0.052, side) * (hx > 0.07) * head
    brow *= 0.55 + 0.6 * nb
    C = lay(brow, hexrgb(PAL['brow'][0]))
    # labios: tono un poco más oscuro y rosado
    C = lay(smoothstep(0.66, 0.86, lips) * (1 - beard) * 0.85, hexrgb(PAL['lips'][0]) * 0.85)
    return np.clip(C, 0, 1)


def bake(Vrest, Jh, wh, lips, T, TUV, PAL, size=(1024, 1536), Cv=None):
    """pinta la textura de los triángulos T (índices a Vrest) con sus esquinas UV TUV (ya en 0..1 de la caja)"""
    W, H = size
    img = np.zeros((H, W, 3)); fill = np.zeros((H, W), bool)
    for t, uvt in zip(T, TUV):
        p = np.stack([uvt[:, 0] * W, (1 - uvt[:, 1]) * H], 1)
        x0, y0 = np.floor(p.min(0) - 1).astype(int); x1, y1 = np.ceil(p.max(0) + 1).astype(int)
        x0 = max(x0, 0); y0 = max(y0, 0); x1 = min(x1, W - 1); y1 = min(y1, H - 1)
        if x1 < x0 or y1 < y0: continue
        xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        den = (p[1, 1] - p[2, 1]) * (p[0, 0] - p[2, 0]) + (p[2, 0] - p[1, 0]) * (p[0, 1] - p[2, 1])
        if abs(den) < 1e-12: continue
        w0 = ((p[1, 1] - p[2, 1]) * (xs - p[2, 0]) + (p[2, 0] - p[1, 0]) * (ys - p[2, 1])) / den
        w1 = ((p[2, 1] - p[0, 1]) * (xs - p[2, 0]) + (p[0, 0] - p[2, 0]) * (ys - p[2, 1])) / den
        w2 = 1 - w0 - w1
        e = -0.02  # un poco más allá del borde, para que no se vean costuras
        m = (w0 >= e) & (w1 >= e) & (w2 >= e)
        if not m.any(): continue
        Wb = np.stack([w0[m], w1[m], w2[m]], 1)
        P = Wb @ (Vrest[t] - Jh)
        cols = head_color(P, Wb @ wh[t], Wb @ lips[t], PAL, None if Cv is None else Wb @ Cv[t])
        yy = (ys[m] - 0.5).astype(int); xx = (xs[m] - 0.5).astype(int)
        img[yy, xx] = cols; fill[yy, xx] = True
    # extender el color unos texeles fuera de cada isla (filtrado y mipmaps)
    for _ in range(6):
        nf = fill.copy(); acc = np.zeros_like(img); cnt = np.zeros((H, W))
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            sh = np.roll(np.roll(fill, dy, 0), dx, 1); si = np.roll(np.roll(img, dy, 0), dx, 1)
            acc += si * sh[..., None]; cnt += sh
        new = ~fill & (cnt > 0)
        img[new] = acc[new] / cnt[new][:, None]; fill |= new
    img[~fill] = hexrgb(PAL['skin'][0])
    img[-8:, -8:] = 1.0  # rincón blanco: lo usan las caras sin textura
    return img
