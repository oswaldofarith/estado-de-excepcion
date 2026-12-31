#!/usr/bin/env python3
"""Dibuja por código la lámina de detalles del asfalto (src/asfalto.js): arte propio, sin fotos.

Mitad izquierda: tiras que se repiten a lo largo de la calle (desgaste del carril, grietas, cuneta, zanja, llanta).
Mitad derecha: sellos sueltos (parches, baches, tapas, sumidero, aceite, flechas, PARE).
Las medidas de cada recuadro están también en src/asfalto.js (LAMINA): si se cambia una, se cambian las dos.

Uso: python3 pipeline/genera-asfalto.py   → public/calzada/asfalto.webp (2048) y asfalto-1k.webp (teléfono)
Necesita numpy y Pillow.
"""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

S = 2048
R = np.random.default_rng(1809)
rgb = np.zeros((S, S, 3), np.float32)
rgb[:] = 0.16
alfa = np.zeros((S, S), np.float32)


def ruido(h, w, escala, semilla, octavas=4):
    """ruido suave 0..1 que se repite en los dos sentidos; escala: tamaño de la mancha en píxeles"""
    r = np.random.default_rng(semilla)
    fy = np.fft.fftfreq(h)[:, None]
    fx = np.fft.rfftfreq(w)[None, :]
    f = np.sqrt(fx * fx + fy * fy)
    out = np.zeros((h, w))
    a = 1.0
    for o in range(octavas):
        e = escala / 2 ** o
        if e < 1.5:
            break
        n = np.fft.irfft2(np.fft.rfft2(r.standard_normal((h, w))) * np.exp(-((f * e * 0.9) ** 2) * 6), s=(h, w))
        out += a * n / (n.std() + 1e-9)
        a *= 0.55
    out = out / (out.std() + 1e-9)
    return np.clip(0.5 + out * 0.2, 0, 1)


def paso(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mezcla(a, b, k):
    k = np.asarray(k)[..., None] if np.ndim(k) else k
    return a * (1 - k) + np.asarray(b) * k


def pon(x, y, c, a):
    h, w = a.shape
    if np.ndim(c) == 1:
        c = np.broadcast_to(np.asarray(c, np.float32), (h, w, 3))
    rgb[y:y + h, x:x + w] = c
    alfa[y:y + h, x:x + w] = a


def malla(h, w):
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    return (xx + 0.5) / w, (yy + 0.5) / h


def lienzo(w, h, k=3):
    im = Image.new('L', (w * k, h * k), 0)
    return im, ImageDraw.Draw(im)


def baja(im, w, h):
    return np.asarray(im.resize((w, h), Image.LANCZOS), np.float32) / 255


def camino(n, amp, suave, semilla, cierra=True):
    """vaivén de una grieta: n puntos, vuelve a donde empezó para que la tira se repita"""
    r = np.random.default_rng(semilla)
    f = np.fft.rfftfreq(n)
    v = np.fft.irfft(np.fft.rfft(r.standard_normal(n)) * (1 / (1 + (f * suave) ** 1.6)), n)
    v -= v.mean()
    v = v / (np.abs(v).max() + 1e-9) * amp
    return v


# ============ tiras (altura completa, se repiten) ============
def desgaste(x0, w):
    # carril de 3,5 m por 12 m: dos huellas pulidas más claras, el centro con goteo de aceite, vetas a lo largo
    u, v = malla(S, w)
    vetas = ruido(S, w, 60, 11)
    # vetas muy estiradas a lo largo
    lar = np.array(Image.fromarray((ruido(128, w, 14, 12) * 255).astype(np.uint8)).resize((w, S), Image.BICUBIC), np.float32) / 255
    lar = (lar + np.roll(lar, S // 2, 0)) / 2
    huella = np.exp(-((np.abs(u - 0.5) - 0.25) / 0.085) ** 2)
    centro = np.exp(-((u - 0.5) / 0.075) ** 2)
    goteo = centro * (0.45 + 0.9 * (ruido(S, w, 90, 13) - 0.3)) * (0.6 + 0.8 * lar)
    # gotas sueltas de aceite
    im, d = lienzo(w, S, 2)
    r = np.random.default_rng(14)
    for _ in range(170):
        gx = (0.5 + r.normal(0, 0.045)) * w * 2
        gy = r.uniform(12, S - 12) * 2
        t = r.uniform(1.2, 5.5) * 2
        d.ellipse([gx - t, gy - t, gx + t, gy + t], fill=int(r.uniform(90, 230)))
    gotas = baja(im.filter(ImageFilter.GaussianBlur(1.6)), w, S)
    osc = np.clip(goteo * 0.55 + gotas * 0.5, 0, 0.8)
    cla = np.clip(huella * (0.16 + 0.34 * lar) * (0.55 + 0.9 * vetas), 0, 0.42)
    borde = paso(0.0, 0.1, u) * paso(1.0, 0.9, u)
    a = np.clip(osc + cla, 0, 0.85) * borde
    k = (osc / (osc + cla + 1e-4))
    c = mezcla(np.full((S, w, 3), (0.50, 0.50, 0.485), np.float32), (0.085, 0.083, 0.08), k)
    pon(x0, 0, c, a)


def traza(w, m, ancho_m, puntos, grosores, k=3):
    im, d = lienzo(w, S, k)
    for pts, g in zip(puntos, grosores):
        for i in range(len(pts) - 1):
            gi = g[i] if np.ndim(g) else g
            (ax, ay), (bx, by) = pts[i], pts[i + 1]
            for dy in (-S, 0, S):  # lo que se sale por un extremo entra por el otro
                if max(ay, by) + dy < -20 or min(ay, by) + dy > S + 20:
                    continue
                d.line([ax * k, (ay + dy) * k, bx * k, (by + dy) * k], fill=255, width=max(1, int(round(gi * k))))
                e = gi * k / 2
                if e > 1.2:
                    d.ellipse([bx * k - e, (by + dy) * k - e, bx * k + e, (by + dy) * k + e], fill=255)
    return im


def grietas(w, semilla, amp, fino, ramas):
    n = 160
    v = w * 0.5 + camino(n, w * amp, 9, semilla) + camino(n, w * 0.03, 1.5, semilla + 1)
    ys = np.arange(n + 1) * S / n
    principal = [(float(v[i % n]), float(ys[i])) for i in range(n + 1)]
    r = np.random.default_rng(semilla + 2)
    g0 = fino * (0.6 + 0.8 * np.clip(0.5 + camino(n, 0.5, 12, semilla + 3), 0, 1))
    pts, gr = [principal], [g0]
    for _ in range(ramas):
        i = r.integers(0, n)
        x, y = principal[i]
        a = r.choice([-1, 1]) * r.uniform(0.5, 1.35) + (0 if r.random() < 0.5 else np.pi)
        L = r.uniform(0.18, 0.5) * w
        q, m = [(x, y)], 9
        for j in range(m):
            a += r.normal(0, 0.32)
            x += np.sin(a) * L / m
            y += np.cos(a) * L / m
            if not (w * 0.07 < x < w * 0.93):
                break
            q.append((x, y))
        if len(q) > 2:
            pts.append(q)
            gr.append(np.linspace(fino * 0.75, fino * 0.25, len(q)))
    return pts, gr


def sellada(x0, w):
    # grieta sellada con brea: banda negra lisa, un poco derramada, con la orilla irregular
    pts, gr = grietas(w, 31, 0.22, 13, 5)
    im = traza(w, 8, 1, pts, gr)
    a = baja(im.filter(ImageFilter.GaussianBlur(7)), w, S)
    a = paso(0.34, 0.62, a + (ruido(S, w, 20, 33) - 0.5) * 0.5)
    b = ruido(S, w, 26, 34)
    c = mezcla(np.full((S, w, 3), (0.075, 0.077, 0.082), np.float32), (0.15, 0.152, 0.158), b)
    pon(x0, 0, c, a * 0.94)


def abierta(x0, w):
    pts, gr = grietas(w, 41, 0.2, 3.4, 58)
    p2, g2 = grietas(w, 47, 0.3, 2.2, 26)
    im = traza(w, 8, 1, pts + p2, gr + g2)
    dura = baja(im, w, S)
    halo = baja(im.filter(ImageFilter.GaussianBlur(16)), w, S)
    a = np.clip(dura * 0.95 + paso(0.02, 0.4, halo) * 0.42, 0, 0.96)
    k = np.clip(dura * 1.3, 0, 1)
    c = mezcla(np.full((S, w, 3), (0.25, 0.245, 0.235), np.float32), (0.05, 0.05, 0.05), k)
    # filo claro a un lado de la grieta: se lee como hendidura
    filo = np.clip(np.roll(dura, 3, 1) - dura, 0, 1)
    c = mezcla(c, (0.56, 0.55, 0.52), filo * 0.8)
    a = np.maximum(a, filo * 0.42)
    pon(x0, 0, c, a)


def cuneta(x0, w):
    # mugre junto al bordillo (u = 0 es el bordillo): tierra, agua seca, hojas
    u, v = malla(S, w)
    n1, n2 = ruido(S, w, 120, 51), ruido(S, w, 18, 52)
    lim = 0.42 + (n1 - 0.5) * 1.15
    a = paso(lim + 0.28, lim - 0.22, u) * (0.5 + 0.55 * n2) * 0.84
    c = mezcla(np.full((S, w, 3), (0.135, 0.125, 0.108), np.float32), (0.42, 0.375, 0.30), paso(0.5, 0.8, n1) * paso(0.42, 0.62, n2 + 0.12) * 0.75)
    im, d = lienzo(w, S, 3)
    r = np.random.default_rng(53)
    for _ in range(210):
        x, y, t = abs(r.normal(0, 0.24)) * w * 3, r.uniform(4, S - 4) * 3, r.uniform(1.0, 3.6) * 3
        an = r.uniform(0, 3.14)
        d.polygon([(x + np.cos(an + q) * t * s, y + np.sin(an + q) * t * s) for q, s in ((0, 1.6), (1.57, 0.6), (3.14, 1.6), (4.71, 0.6))], fill=int(r.uniform(120, 255)))
    h = baja(im, w, S)
    c = mezcla(c, (0.44, 0.38, 0.25), h * 0.8)
    a = np.maximum(a, h * 0.72 * paso(1, 0.8, u))
    pon(x0, 0, c, a)


def zanja(x0, w):
    # corte largo de tubería vuelto a tapar: asfalto de otro tono (lo pone el vértice) con las dos juntas de brea
    u, v = malla(S, w)
    n = np.asarray([camino(S, 0.012, 60, 61 + i) + camino(S, 0.006, 6, 71 + i) for i in range(2)])
    m = 0.1
    iz, de = m + n[0][:, None], 1 - m + n[1][:, None]
    e = 1.4 / w
    dentro = paso(iz - e, iz + e, u) * paso(de + e, de - e, u)
    gr = ruido(S, w, 5, 62, 2)
    man = ruido(S, w, 80, 63)
    val = 0.80 + 0.04 * (gr - 0.5) + 0.17 * (man - 0.5)
    d = np.minimum(np.abs(u - iz), np.abs(u - de))
    brea = paso(0.055, 0.012, d + (ruido(S, w, 40, 64) - 0.5) * 0.05)
    c = np.repeat(np.clip(val, 0, 1)[..., None], 3, 2)
    c = mezcla(c, (0.2, 0.2, 0.21), brea * 0.85)
    # cruces de pala: cada pocos metros una junta atravesada
    for q in (0.23, 0.61, 0.84):
        c = mezcla(c, (0.32, 0.32, 0.33), paso(0.0022, 0.0006, np.abs(v - q + (n[0][:, None]) * 0.05)) * 0.7)
    pon(x0, 0, c, np.maximum(dentro * 0.97, brea * paso(0.0, 0.03, u) * paso(1, 0.97, u) * 0.9 * (d < 0.06)))


def llanta(x0, w):
    # una goma de 26 cm por 2 m: dos bandas marcadas por los hombros, el centro más flojo, dibujo partido
    u, v = malla(S, w)
    hombro = np.exp(-((np.abs(u - 0.5) - 0.24) / 0.09) ** 2)
    medio = paso(0.36, 0.28, np.abs(u - 0.5)) * 0.55
    surco = 1 - 0.75 * np.maximum(paso(0.03, 0.008, np.abs(np.abs(u - 0.5) - 0.12)), 0)
    lar = np.array(Image.fromarray((ruido(64, w, 5, 81) * 255).astype(np.uint8)).resize((w, S), Image.BICUBIC), np.float32) / 255
    gr = ruido(S, w, 4, 82, 2)
    a = np.clip(np.maximum(hombro, medio) * surco * (0.62 + 0.75 * lar) * (0.72 + 0.6 * gr), 0, 1)
    pon(x0, 0, (0.045, 0.045, 0.048), a * paso(0, 0.12, u) * paso(1, 0.88, u))


def junta(x0, w):
    # junta de construcción a lo largo de la calle
    u, v = malla(S, w)
    m = 0.5 + camino(S, 0.09, 30, 91)[:, None]
    f = ruido(S, w, 70, 92)
    a = paso(0.09, 0.03, np.abs(u - m)) * (0.35 + 0.6 * paso(0.3, 0.6, f))
    pon(x0, 0, (0.07, 0.07, 0.075), a)


# ============ sellos ============
def parche(x, y, t, semilla, cortes, brea=1.0):
    # parche de asfalto: bordes rectos cortados a sierra, algo chuecos; el tono lo pone el vértice
    k = 3
    im = Image.new('L', (t * k, t * k), 0)
    d = ImageDraw.Draw(im)
    r = np.random.default_rng(semilla)
    for c in cortes:
        p = [((a + r.normal(0, 0.006)) * t * k, (b + r.normal(0, 0.006)) * t * k) for a, b in c]
        d.polygon(p, fill=255)
    m0 = np.asarray(im.resize((t, t), Image.LANCZOS), np.float32) / 255
    bl = np.asarray(im.filter(ImageFilter.GaussianBlur(5 * k)).resize((t, t), Image.LANCZOS), np.float32) / 255
    dx = (ruido(t, t, 26, semilla + 1) - 0.5) * 0.10
    m = paso(0.44, 0.56, bl + dx)
    m = np.minimum(m, paso(0, 0.02, np.minimum.reduce([*malla(t, t), 1 - malla(t, t)[0], 1 - malla(t, t)[1]])))
    gr, man = ruido(t, t, 4, semilla + 2, 2), ruido(t, t, 120, semilla + 3)
    # casi liso: el grano lo pone el juego en metros (superficies.js); dibujado aquí se estiraba con el parche
    val = 0.8 + 0.04 * (gr - 0.5) + 0.17 * (man - 0.5)
    c = np.repeat(np.clip(val, 0, 1)[..., None], 3, 2)
    orilla = np.exp(-((bl + dx - 0.5) / 0.13) ** 2) * brea * (0.55 + 0.7 * (ruido(t, t, 50, semilla + 4)))
    c = mezcla(c, (0.17, 0.17, 0.18), np.clip(orilla, 0, 0.9))
    halo = paso(0.12, 0.5, bl + dx) * 0.45 * brea
    pon(x, y, c, np.maximum(m * 0.97, halo * (1 - m)))


def bache(x, y, t, semilla, hondo):
    u, v = malla(t, t)
    px, py = u - 0.5, v - 0.5
    an = np.arctan2(py, px)
    r = np.random.default_rng(semilla)
    rad = 0.27 + sum(0.05 / (i + 1) * np.sin(an * (i + 2) + r.uniform(0, 6.28)) for i in range(5))
    n1, n2, n3 = ruido(t, t, 46, semilla + 1), ruido(t, t, 9, semilla + 2, 3), ruido(t, t, 90, semilla + 3)
    q = np.hypot(px, py) / rad + (n1 - 0.5) * 0.62 + (n2 - 0.5) * 0.2  # 1 = orilla
    hoyo = paso(1.03, 0.97, q)
    fondo = mezcla(np.full((t, t, 3), (0.36, 0.33, 0.285), np.float32), (0.60, 0.55, 0.46), paso(0.3, 0.75, n1 * 0.6 + n3 * 0.4))
    fondo *= (0.78 + 0.5 * (n2 - 0.2))[..., None] * (1 - 0.16 * hondo)
    # piedras sueltas adentro y regadas alrededor
    im, d = lienzo(t, t, 3)
    so, ds = lienzo(t, t, 3)
    for _ in range(1500):
        a, e = r.uniform(0, 6.28), abs(r.normal(0, 0.24))
        gx, gy, g = (0.5 + np.cos(a) * e) * t * 3, (0.5 + np.sin(a) * e) * t * 3, r.uniform(0.8, 3.1) * 3 * (1.2 if e < 0.25 else 0.85)
        pol = [(gx + np.cos(b + r.uniform(-.3, .3)) * g * r.uniform(.7, 1.1), gy + np.sin(b) * g * r.uniform(.7, 1.1)) for b in np.linspace(0, 5.2, 6)]
        ds.polygon([(p + 4, q_ + 5) for p, q_ in pol], fill=255)
        d.polygon(pol, fill=int(r.uniform(90, 255)))
    pie, som = baja(im, t, t), baja(so, t, t)
    c = fondo
    # escalón: sombra del lado de la luz (arriba a la izquierda) y filo claro del otro
    gy_, gx_ = np.gradient(np.asarray(Image.fromarray((paso(1.1, 0.8, q) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(4)), np.float32) / 255)
    luz = gx_ * 0.7 + gy_ * 0.7
    luz = luz / (np.abs(luz).max() + 1e-6)
    c = mezcla(c, (0.05, 0.05, 0.05), np.clip(luz, 0, 1) * 0.95)
    c = mezcla(c, (0.66, 0.63, 0.57), np.clip(-luz, 0, 1) * 0.6)
    # capa vieja de asfalto que asoma en escalones
    capa = paso(0.98, 0.9, q) * paso(0.70, 0.78, q)
    c = mezcla(c, (0.17, 0.17, 0.172), capa * 0.72)
    c = mezcla(c, (0.10, 0.098, 0.09), som * 0.55)
    tono = np.stack([0.38 + 0.36 * pie, 0.37 + 0.34 * pie, 0.35 + 0.31 * pie], -1)
    c = np.where((pie > 0.12)[..., None], tono, c)
    # alrededor: asfalto cuarteado y polvo
    fuera = paso(1.75, 1.0, q)
    p2 = np.random.default_rng(semilla + 9).uniform(0, 1, (150, 2))
    f1 = np.full((t, t), 9.0)
    f2 = f1.copy()
    for a, b in p2:
        e = np.hypot(u - a + (n2 - .5) * .02, v - b)
        f2 = np.where(e < f1, f1, np.minimum(f2, e))
        f1 = np.minimum(f1, e)
    gri = paso(0.0055, 0.0015, f2 - f1) * paso(1.95, 1.2, q)
    a = np.maximum(hoyo * 0.98, fuera * 0.34 * (0.6 + 0.8 * n1))
    c = np.where((hoyo < 0.5)[..., None], mezcla(mezcla(np.full((t, t, 3), (0.40, 0.375, 0.33), np.float32), (0.06, 0.06, 0.06), gri), (0.62, 0.59, 0.53), (pie > 0.12) * 0.9), c)
    a = np.maximum(a, np.maximum(gri * 0.85, (pie > 0.12) * paso(2.3, 1.2, q) * 0.92))
    lim = paso(0.0, 0.05, np.minimum.reduce([u, v, 1 - u, 1 - v]))
    pon(x, y, np.clip(c, 0, 1).astype(np.float32), a * lim)


def cocodrilo(x, y, t):
    u, v = malla(t, t)
    r = np.random.default_rng(121)
    n1, n2 = ruido(t, t, 90, 122), ruido(t, t, 10, 123, 3)
    pts = r.uniform(-0.05, 1.05, (330, 2))
    f1 = np.full((t, t), 9.0)
    f2 = f1.copy()
    uu, vv = u + (n2 - .5) * .02, v + (np.roll(n2, 40, 0) - .5) * .02
    for a, b in pts:
        e = np.hypot(uu - a, vv - b)
        f2 = np.where(e < f1, f1, np.minimum(f2, e))
        f1 = np.minimum(f1, e)
    q = np.hypot((u - 0.5) * 1.05, (v - 0.5)) / 0.46 + (n1 - 0.5) * 0.7
    den = paso(1.0, 0.45, q)
    gro = 0.0012 + 0.0042 * den
    l = paso(gro + 0.0022, gro * 0.5, f2 - f1) * paso(1.0, 0.82, q)
    filo = np.clip(np.roll(l, (2, 2), (0, 1)) - l, 0, 1)
    c = mezcla(np.full((t, t, 3), (0.215, 0.21, 0.2), np.float32), (0.05, 0.05, 0.05), l)
    c = mezcla(c, (0.55, 0.53, 0.5), filo * 0.7)
    pon(x, y, c, np.maximum(np.maximum(l * 0.94, filo * 0.4), den * 0.34 * (0.6 + n1 * 0.6)))


def hierro(t, semilla):
    n = ruido(t, t, 40, semilla)
    f = ruido(t, t, 4, semilla + 1, 2)
    c = mezcla(np.full((t, t, 3), (0.25, 0.245, 0.24), np.float32), (0.36, 0.285, 0.215), paso(0.5, 0.85, n) * 0.6)
    return c * (0.86 + 0.32 * f)[..., None]


def relieve(c, alto, fuerza):
    gy, gx = np.gradient(alto)
    l = -(gx + gy)
    c = mezcla(c, (0.66, 0.65, 0.62), np.clip(l * fuerza, 0, 0.8))
    return mezcla(c, (0.04, 0.04, 0.04), np.clip(-l * fuerza, 0, 0.85))


def collar(t, d, semilla, ancho, tono=0.8):
    # remiendo irregular alrededor de una tapa (d: distancia en 0..1 al borde de hierro)
    n = ruido(t, t, 34, semilla)
    a = paso(ancho, ancho * 0.62, d + (n - 0.5) * ancho * 1.1)
    f = ruido(t, t, 4, semilla + 1, 2)
    c = np.repeat((0.15 * tono + 0.09 * (f - 0.3))[..., None], 3, 2).astype(np.float32)
    return c, a


def tapa_redonda(x, y, t, tipo, semilla):
    u, v = malla(t, t)
    px, py = (u - 0.5) * 2, (v - 0.5) * 2
    r = np.hypot(px, py)
    R0 = 0.66
    c, a = collar(t, r - R0, semilla, 0.27)
    alto = np.zeros((t, t), np.float32)
    if tipo == 0:  # rejilla de cuadros en diagonal
        q = (np.abs(((px + py) * 7.5) % 1 - 0.5) < 0.30) & (np.abs(((px - py) * 7.5) % 1 - 0.5) < 0.30)
        alto += np.where(r < R0 * 0.80, q * 1.0, 0)
    else:  # aros y radios
        an = np.arctan2(py, px)
        aro = np.abs((r / R0 * 5.5) % 1 - 0.5) < 0.27
        rad = np.abs((an / (2 * np.pi) * 16) % 1 - 0.5) < 0.42
        alto += np.where((r < R0 * 0.82) & (r > R0 * 0.2), aro & rad, 0)
        alto += (r < R0 * 0.14) * 1.0
    alto += ((r > R0 * 0.86) & (r < R0 * 1.0)) * 0.9
    alto = np.asarray(Image.fromarray((np.clip(alto, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.1)), np.float32) / 255
    h = relieve(hierro(t, semilla + 2), alto, 2.6)
    # mugre en los huecos y la ranura del marco
    h = mezcla(h, (0.075, 0.07, 0.065), (1 - alto) * 0.55)
    h = mezcla(h, (0.03, 0.03, 0.03), paso(0.022, 0.008, np.abs(r - R0 * 0.85)))
    for a0 in (0.6, 3.74):  # dos huecos para levantarla
        h = mezcla(h, (0.02, 0.02, 0.02), paso(0.05, 0.035, np.hypot(px - np.cos(a0) * R0 * 0.68, py - np.sin(a0) * R0 * 0.68)))
    # está un poco hundida: sombra del borde arriba a la izquierda
    som = paso(0.10, 0.0, R0 - r) * np.clip(-(px + py) / (r + 1e-3), 0, 1) * (r < R0)
    h = mezcla(h, (0.03, 0.03, 0.03), som * 0.6)
    den = paso(R0 + 0.008, R0 - 0.008, r)
    pon(x, y, mezcla(c, h, den) if False else c * (1 - den[..., None]) + h * den[..., None], np.maximum(a * 0.9, den))


def caja_d(px, py, a, b):
    qx, qy = np.abs(px) - a, np.abs(py) - b
    return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0)


def tapa_cuadrada(x, y, t, semilla):
    # marco de hormigón cuadrado con una tapa redonda adentro
    u, v = malla(t, t)
    px, py = (u - 0.5) * 2, (v - 0.5) * 2
    d = caja_d(px, py, 0.74, 0.74)
    c, a = collar(t, d, semilla, 0.2)
    n, f = ruido(t, t, 50, semilla + 3), ruido(t, t, 4, semilla + 4, 2)
    hor = mezcla(np.full((t, t, 3), (0.52, 0.51, 0.48), np.float32), (0.34, 0.325, 0.30), paso(0.35, 0.75, n)) * (0.88 + 0.26 * f)[..., None]
    hor = mezcla(hor, (0.05, 0.05, 0.05), paso(0.03, 0.0, np.abs(d + 0.02)) * 0.8)
    r = np.hypot(px, py)
    R0 = 0.55
    q = (np.abs((px * 6.5) % 1 - 0.5) < 0.32) & (np.abs((py * 6.5) % 1 - 0.5) < 0.32)
    alto = np.where(r < R0 * 0.84, q * 1.0, 0) + ((r > R0 * 0.88) & (r < R0)) * 0.9
    alto = np.asarray(Image.fromarray((alto * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.1)), np.float32) / 255
    h = mezcla(relieve(hierro(t, semilla + 5), alto, 2.6), (0.075, 0.07, 0.065), (1 - alto) * 0.5)
    den = paso(R0 + 0.008, R0 - 0.008, r)[..., None]
    hor = mezcla(hor, (0.05, 0.05, 0.05), paso(0.05, 0.01, np.abs(r - R0 - 0.02)) * 0.8)
    cc = hor * (1 - den) + h * den
    de = paso(0.008, -0.008, d)
    pon(x, y, c * (1 - de[..., None]) + cc * de[..., None], np.maximum(a * 0.9, de))


def tapa_rect(x, y, t, semilla):
    # telefonía o energía: plancha larga con rombos y marco (la proporción 1:1,7 la da la malla)
    u, v = malla(t, t)
    px, py = (u - 0.5) * 2, (v - 0.5) * 2
    d = caja_d(px, py, 0.80, 0.86)
    c, a = collar(t, d, semilla, 0.16)
    X, Y = px * 1.0, py * 1.7
    q = np.abs(((X + Y) * 6.2) % 1 - 0.5) < 0.17
    q2 = np.abs(((X - Y) * 6.2) % 1 - 0.5) < 0.17
    hu = (np.floor((X + Y) * 3.1) + np.floor((X - Y) * 3.1)) % 2 < 1
    alto = np.where(d < -0.12, np.where(hu, q, q2) * 1.0, 0) + ((d > -0.09) & (d < 0)) * 0.95
    alto = np.asarray(Image.fromarray((np.clip(alto, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.0)), np.float32) / 255
    h = mezcla(relieve(hierro(t, semilla + 5), alto, 2.4), (0.08, 0.076, 0.07), (1 - alto) * 0.42)
    h = mezcla(h, (0.03, 0.03, 0.03), paso(0.03, 0.01, np.abs(d + 0.105)))
    h = mezcla(h, (0.03, 0.03, 0.03), paso(0.018, 0.006, np.abs(py)) * 0.9)
    de = paso(0.008, -0.008, d)
    pon(x, y, c * (1 - de[..., None]) + h * de[..., None], np.maximum(a * 0.9, de))


def sumidero(x, y, t, semilla):
    # rejilla junto al bordillo, con el marco de hormigón manchado
    u, v = malla(t, t)
    px, py = (u - 0.5) * 2, (v - 0.5) * 2
    d = caja_d(px, py, 0.86, 0.88)
    n, f = ruido(t, t, 44, semilla), ruido(t, t, 4, semilla + 1, 2)
    hor = mezcla(np.full((t, t, 3), (0.46, 0.45, 0.42), np.float32), (0.25, 0.235, 0.205), paso(0.3, 0.7, n)) * (0.86 + 0.3 * f)[..., None]
    g = caja_d(px, py, 0.62, 0.74)
    barra = np.abs((py * 6.0) % 1 - 0.5) < 0.24
    alto = np.where(g < -0.05, barra * 1.0, 1.0)
    alto = np.where(np.abs(px) < 0.035, 1.0, alto)
    alb = np.asarray(Image.fromarray((alto * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2)), np.float32) / 255
    h = relieve(hierro(t, semilla + 3), alb, 1.6)
    h = mezcla(h, (0.012, 0.012, 0.014), 1 - alb)
    # hojas atoradas
    ho = paso(0.72, 0.8, ruido(t, t, 14, semilla + 5)) * paso(0.2, -0.3, px)
    h = mezcla(h, (0.30, 0.25, 0.15), ho * 0.8)
    de = paso(0.008, -0.008, g)[..., None]
    pon(x, y, hor * (1 - de) + h * de, paso(0.01, -0.01, d + (n - 0.5) * 0.05))


def aceite(x, y, t, semilla, gotas):
    u, v = malla(t, t)
    r = np.random.default_rng(semilla)
    m = np.zeros((t, t))
    for i in range(gotas):
        cx, cy = (0.5, 0.5) if i == 0 else (0.5 + r.normal(0, 0.15), 0.5 + r.normal(0, 0.17))
        ra = r.uniform(0.13, 0.24) if i == 0 else r.uniform(0.015, 0.09)
        m += np.exp(-((np.hypot(u - cx, v - cy) / ra) ** 2) * 1.2) * (1 if i == 0 else 0.9)
    n, n2 = ruido(t, t, 40, semilla + 1), ruido(t, t, 8, semilla + 2, 3)
    a = paso(0.28, 0.8, m + (n - 0.5) * 0.7 + (n2 - 0.5) * 0.2)
    halo = paso(0.05, 0.5, m + (n - 0.5) * 0.4) * 0.38
    c = mezcla(np.full((t, t, 3), (0.115, 0.11, 0.105), np.float32), (0.045, 0.044, 0.046), a)
    lim = paso(0.0, 0.08, np.minimum.reduce([u, v, 1 - u, 1 - v]))
    pon(x, y, c, np.maximum(a * 0.86, halo) * lim)


def gastada(m, semilla, resto=0.6):
    # pintura vieja: se descascara por donde pasan las llantas
    h, w = m.shape
    n, n2 = ruido(h, w, 40, semilla), ruido(h, w, 6, semilla + 1, 3)
    return m * paso(0.30, 0.52, n * 0.45 + n2 * 0.55 + (resto - 0.5) * 0.4)


def flecha(x, y, w, h, combinada, semilla):
    k = 4
    im = Image.new('L', (w * k, h * k), 0)
    d = ImageDraw.Draw(im)
    W, H = w * k, h * k
    cx = W * (0.5 if not combinada else 0.36)
    tw = 0.075 * (128 / w) * W
    pw = 0.33 * (128 / w) * W
    d.rectangle([cx - tw, H * 0.34, cx + tw, H * 0.97], fill=255)
    d.polygon([(cx, H * 0.03), (cx - pw, H * 0.38), (cx + pw, H * 0.38)], fill=255)
    if combinada:
        y0 = H * 0.70
        d.polygon([(cx, y0), (cx, y0 + H * 0.085), (W * 0.70, H * 0.60), (W * 0.70, H * 0.52)], fill=255)
        d.polygon([(W * 0.97, H * 0.50), (W * 0.66, H * 0.415), (W * 0.66, H * 0.70)], fill=255)
    m = np.asarray(im.resize((w, h), Image.LANCZOS), np.float32) / 255
    pon(x, y, (0.80, 0.79, 0.75), gastada(m, semilla) * 0.92)


def pare(x, y, t, semilla):
    k = 4
    im = Image.new('L', (t * k, t * k), 0)
    d = ImageDraw.Draw(im)
    T = t * k
    g = 0.045 * T
    A, B = 0.06 * T, 0.94 * T
    an = 0.185 * T
    for i, l in enumerate('PARE'):
        x0 = (0.06 + i * 0.235) * T
        x1 = x0 + an
        m = (A + B) / 2
        if l in 'PR':
            d.rectangle([x0, A, x0 + g, B], fill=255)
            d.rectangle([x0, A, x1, A + g * 1.6], fill=255)
            d.rectangle([x1 - g, A, x1, m], fill=255)
            d.rectangle([x0, m - g * 1.6, x1, m], fill=255)
            if l == 'R':
                d.polygon([(x0 + an * 0.35, m), (x0 + an * 0.65, m), (x1, B), (x1 - g * 1.1, B)], fill=255)
        elif l == 'A':
            d.polygon([(x0 + an / 2 - g * 0.6, A), (x0 + an / 2 + g * 0.6, A), (x0 + g, B), (x0, B)], fill=255)
            d.polygon([(x0 + an / 2 - g * 0.6, A), (x0 + an / 2 + g * 0.6, A), (x1, B), (x1 - g, B)], fill=255)
            d.rectangle([x0 + an * 0.24, T * 0.62, x1 - an * 0.24, T * 0.62 + g * 1.6], fill=255)
        else:
            d.rectangle([x0, A, x0 + g, B], fill=255)
            for q in (A, m - g * 0.8, B - g * 1.6):
                d.rectangle([x0, q, x1, q + g * 1.6], fill=255)
    m = np.asarray(im.resize((t, t), Image.LANCZOS), np.float32) / 255
    pon(x, y, (0.80, 0.79, 0.75), gastada(m, semilla, 0.62) * 0.92)


def gravilla(x, y, t, semilla):
    u, v = malla(t, t)
    r = np.random.default_rng(semilla)
    n = ruido(t, t, 50, semilla + 1)
    im, d = lienzo(t, t, 3)
    for _ in range(420):
        a, e, g = r.uniform(0, 6.28), abs(r.normal(0, 0.2)), r.uniform(0.7, 2.3) * 3
        gx, gy = (0.5 + np.cos(a) * e) * t * 3, (0.5 + np.sin(a) * e) * t * 3
        d.ellipse([gx - g, gy - g * 0.8, gx + g, gy + g * 0.8], fill=int(r.uniform(110, 255)))
    p = baja(im, t, t)
    pol = paso(0.42, 0.05, np.hypot(u - .5, v - .5) + (n - .5) * .4) * 0.42
    c = mezcla(np.full((t, t, 3), (0.50, 0.455, 0.38), np.float32), (0.68, 0.65, 0.58), p)
    lim = paso(0.0, 0.08, np.minimum.reduce([u, v, 1 - u, 1 - v]))
    pon(x, y, c, np.maximum(pol, (p > 0.15) * 0.9) * lim)


def valvula(x, y, t, semilla):
    u, v = malla(t, t)
    r = np.hypot(u - .5, v - .5) * 2
    c, a = collar(t, r - 0.5, semilla, 0.4)
    al = ((r > 0.38) & (r < 0.5)) * 1.0 + (np.abs(u - .5) < 0.05) * (r < 0.3)
    al = np.asarray(Image.fromarray((np.clip(al, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1)), np.float32) / 255
    h = mezcla(relieve(hierro(t, semilla + 2), al, 2), (0.07, 0.07, 0.07), (1 - al) * 0.5)
    de = paso(0.52, 0.49, r)[..., None]
    pon(x, y, c * (1 - de) + h * de, np.maximum(a * 0.9, de[..., 0]) * paso(1.0, 0.9, r))


# --- tiras: x0, ancho (LAMINA en src/asfalto.js) ---
desgaste(0, 256)
sellada(264, 128)
abierta(400, 192)
cuneta(600, 128)
zanja(736, 160)
llanta(904, 64)
junta(976, 40)
# --- sellos ---
D = 1024
parche(D, 0, 512, 101, [[(.06, .06), (.94, .055), (.945, .94), (.055, .945)]])
parche(D + 512, 0, 512, 111, [[(.06, .30), (.60, .29), (.61, .94), (.06, .94)], [(.38, .06), (.94, .06), (.94, .66), (.38, .665)]], 1.25)
bache(D, 512, 512, 131, 1.0)
bache(D + 512, 512, 512, 151, 0.6)
cocodrilo(D, 1024, 512)
flecha(D + 512, 1024, 128, 512, False, 161)
flecha(D + 640, 1024, 192, 512, True, 163)
gravilla(D + 832, 1024, 192, 171)
valvula(D + 832, 1216, 96, 173)
tapa_redonda(D, 1536, 256, 0, 181)
tapa_redonda(D + 256, 1536, 256, 1, 187)
tapa_cuadrada(D + 512, 1536, 256, 191)
tapa_rect(D + 768, 1536, 256, 197)
sumidero(D, 1792, 256, 201)
aceite(D + 256, 1792, 256, 211, 14)
aceite(D + 512, 1792, 256, 221, 26)
pare(D + 768, 1792, 256, 231)

# el color sigue debajo de lo transparente (si no, al achicar la textura sale un borde de otro color)
c = np.clip(rgb, 0, 1)
im = Image.fromarray((np.dstack([c, np.clip(alfa, 0, 1)]) * 255 + 0.5).astype(np.uint8), 'RGBA')
im.save('public/calzada/asfalto.webp', quality=82, alpha_quality=88, method=6, exact=True)
p = np.asarray(im, np.float32) / 255
a4 = p[..., 3].reshape(1024, 2, 1024, 2).mean((1, 3))
c4 = p[..., :3].reshape(1024, 2, 1024, 2, 3).mean((1, 3))
Image.fromarray((np.dstack([c4, a4]) * 255 + 0.5).astype(np.uint8), 'RGBA').save('public/calzada/asfalto-1k.webp', quality=80, alpha_quality=86, method=6, exact=True)
print('listo')
