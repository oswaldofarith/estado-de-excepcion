# Dibuja la lámina de los caminos de tierra (public/tierra/huellas.webp). Arte propio, todo por fórmula.
#   python3 pipeline/genera-tierra.py [carpeta donde dejar una vista previa]
#
# Es barro que se secó: las llantas lo marcaron cuando estaba blando y así quedó. La lámina mide 12 × 12 m y son dos
# tramos de 6 m de ancho, uno al lado del otro, con las dos huellas de siempre en el mismo sitio (así se pasa del uno al
# otro sin que se note). El de la izquierda es el camino con sus dos huellas; el de la derecha tiene además huellas que
# se cruzan y un charco que se secó y se partió. A lo largo se repite.
# En gris: arriba la altura y abajo el tono. tierramat.js saca de ahí el relieve.
import sys, os
import numpy as np
from PIL import Image

W, H = 768, 1536            # un tramo: 6 × 12 m
PX = 6.0 / W                # m por píxel
X = (np.arange(W) + 0.5) * PX - 3.0
Y = (np.arange(H) + 0.5) * PX
XX, YY = np.meshgrid(X, Y)

def ruido(escala, semilla, octavas=1, h=H, w=W, an=1.0):
    """Ruido suave que empalma en los bordes. escala: tamaño de la mancha en m; an: cuánto se estira a lo largo."""
    r = np.random.default_rng(semilla)
    fy = np.fft.fftfreq(h, PX)[:, None] * an
    fx = np.fft.fftfreq(w, PX)[None, :]
    f = np.hypot(fx, fy)
    out = np.zeros((h, w))
    for o in range(octavas):
        k = 2.0 ** o / escala
        e = np.exp(-((f - k) / (0.55 * k)) ** 2)
        n = np.fft.ifft2(np.fft.fft2(r.normal(size=(h, w))) * e).real
        out += n / n.std() * 0.55 ** o
    return out / out.std()

def linea(escala, semilla, n=H):
    r = np.random.default_rng(semilla)
    f = np.abs(np.fft.fftfreq(n, PX))
    v = np.fft.ifft(np.fft.fft(r.normal(size=n)) * np.exp(-(f * escala) ** 2)).real
    return v / v.std()

def esc(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)

def blur(a, m):
    """desenfoque de m metros (gaussiano, empalma)"""
    fy = np.fft.fftfreq(a.shape[0], PX)[:, None]; fx = np.fft.fftfreq(a.shape[1], PX)[None, :]
    return np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * (np.pi * m) ** 2 * (fx ** 2 + fy ** 2))).real

def placas(tam, semilla):
    """barro partido: distancia al borde de cada placa (m) y un número por placa"""
    r = np.random.default_rng(semilla)
    nx, ny = int(round(6 / tam)), int(round(12 / tam))
    cx = (np.arange(nx)[None, :] + 0.5 + r.uniform(-.42, .42, (ny, nx))) * (6 / nx)
    cy = (np.arange(ny)[:, None] + 0.5 + r.uniform(-.42, .42, (ny, nx))) * (12 / ny)
    val = r.uniform(size=(ny, nx))
    x = XX + 3 + ruido(0.09, semilla + 1, 2) * 0.008; y = YY + ruido(0.09, semilla + 2, 2) * 0.008
    ix = np.floor(x / (6 / nx)).astype(int); iy = np.floor(y / (12 / ny)).astype(int)
    f1 = np.full(x.shape, 9.0); f2 = np.full(x.shape, 9.0); v = np.zeros(x.shape)
    for dj in range(-2, 3):
        for di in range(-2, 3):
            jx, jy = (ix + di) % nx, (iy + dj) % ny
            dx = np.abs(x - cx[jy, jx]); dx = np.minimum(dx, 6 - dx)
            dy = np.abs(y - cy[jy, jx]); dy = np.minimum(dy, 12 - dy)
            d = np.hypot(dx, dy)
            m = d < f1
            f2 = np.where(m, f1, np.minimum(f2, d)); v = np.where(m, val[jy, jx], v); f1 = np.where(m, d, f1)
    return (f2 - f1) / 2, v

def labrado(q, s, tipo):
    """dibujo de la llanta: q = m desde el centro de la huella, s = m a lo largo. 1 = taco (hundido), 0 = canal"""
    if tipo == 'moto':        # tacos sueltos
        a = np.abs(((s / 0.055) % 1) - 0.5); b = np.abs((((q + 0.02 * (np.floor(s / 0.055) % 2)) / 0.036) % 1) - 0.5)
        return esc(0.10, 0.22, a) * esc(0.08, 0.2, b)
    if tipo == 'todo':        # camioneta: tacos grandes en espiga
        p = 0.078; d = (s + np.abs(q) * 0.75) / p + (q > 0) * 0.5
        a = np.abs((d % 1) - 0.5)
        return esc(0.12, 0.24, a) * esc(0.006, 0.014, np.abs(q)) * esc(0.0, 0.008, np.abs(np.abs(q) - 0.055) - 0.004)
    p = 0.046; d = (s + np.abs(q) * 0.45) / p   # auto: canales a lo largo y cortes finos
    a = np.abs((d % 1) - 0.5)
    r = np.abs(((q / 0.042) % 1) - 0.5)
    return esc(0.06, 0.18, a) * esc(0.10, 0.20, r)

class Tramo:
    def __init__(s, sem):
        s.sem = sem
        s.h = np.zeros((H, W)); s.t = np.zeros((H, W)); s.liso = np.zeros((H, W))
    def huella(s, xc, ancho, hondo, tipo, sem, marca=1.0, hombro=1.0, donde=None, gast=0.0):
        """una llanta que pasó: xc(y) en m. Aplasta lo que había, levanta el barro a los lados y deja su dibujo"""
        d = np.gradient(xc, PX)
        q = (XX - xc[:, None]) / np.sqrt(1 + d[:, None] ** 2)
        a = ancho / 2
        donde = np.ones((H, W)) if donde is None else donde
        borde = ruido(0.16, sem, 2) * 0.007 + ruido(0.5, sem + 5) * 0.010
        den = 1 - esc(a - 0.030, a + 0.018, np.abs(q) + borde)
        den *= donde
        var = 1 + 0.28 * linea(0.8, sem + 1)[:, None]
        fondo = blur(s.h, 0.10) - hondo * var
        s.h = s.h * (1 - den * 0.86) + fondo * den * 0.86
        lado = np.abs(q) + borde - a
        alto = np.clip(0.80 + 0.55 * ruido(0.45, sem + 2, 4, an=0.6), 0.05, 2.4)
        lom = np.exp(-((lado - 0.050) / 0.040) ** 2) * alto * hombro * hondo * 0.62 * donde
        lom += np.exp(-((lado - 0.012) / 0.012) ** 2) * hombro * hondo * 0.20 * donde * esc(-0.6, 1.4, ruido(0.28, sem + 3, 3))
        s.h += lom
        ver = esc(gast - 0.35, gast + 0.45, ruido(0.85, sem + 4, 2, an=0.6)) * marca * den
        lab = labrado(q, YY + 0.0 * q, tipo)
        s.h += (0.5 - lab) * 0.0150 * ver
        s.t += (0.5 - lab) * -0.16 * ver
        s.liso = s.liso * (1 - den) + den
        return den

def tramo(b):
    s = Tramo(b)
    # el terreno: lomitas, terrones y grano
    s.h += 0.011 * ruido(1.6, 11, 2) + 0.0055 * ruido(0.32, 12, 2) + 0.0026 * ruido(0.075, 13, 2)
    s.h += 0.022 * np.exp(-(XX / 0.42) ** 2) - 0.012 * esc(1.5, 2.6, np.abs(XX)) * 0
    s.h += 0.030 * esc(1.45, 2.2, np.abs(XX))    # el camino está hundido: a los lados el terreno es más alto
    # huellas viejas, medio borradas (las mismas en los dos tramos)
    wa = linea(2.6, 21) * 0.10
    k = 2 * np.pi * Y / 12
    s.huella(wa - 1.02 + 0.13 * np.sin(k + 1), 0.21, 0.020, 'auto', 31, 0.35, 0.8, gast=0.5)
    s.huella(wa + 0.56 + 0.13 * np.sin(k + 1), 0.21, 0.020, 'auto', 32, 0.35, 0.8, gast=0.5)
    s.huella(wa - 0.30 + 0.35 * np.sin(k + 3.4), 0.20, 0.014, 'auto', 33, 0.5, 0.6, gast=0.35)
    s.huella(wa + 1.36 + 0.16 * np.sin(k + 3.4), 0.20, 0.016, 'auto', 34, 0.5, 0.6, gast=0.35)
    if b:
        # un carro que se abrió y volvió, y otro que cruzó en diagonal
        sal = 0.95 * np.sin(k / 2) ** 2
        s.huella(-0.62 + sal, 0.225, 0.026, 'todo', 61, 0.9, 1.0, gast=-0.2)
        s.huella(0.92 + sal, 0.225, 0.026, 'todo', 62, 0.9, 1.0, gast=-0.2)
        s.huella(1.25 * np.sin(k + 2.2), 0.095, 0.017, 'moto', 63, 1.0, 0.9, gast=-0.5)
    else:
        s.huella(0.10 + 0.55 * np.sin(k + 0.4), 0.09, 0.013, 'moto', 41, 0.9, 0.8, gast=-0.2)
    # las dos huellas hondas: por donde pasan todos
    wb = linea(3.0, 22) * 0.055
    s.huella(wb - 0.80, 0.27, 0.046, 'todo', 51, 1.0, 1.15, gast=-0.45)
    s.huella(wb + 0.80, 0.27, 0.044, 'todo', 52, 1.0, 1.15, gast=-0.45)
    # el charco que se secó
    cx = np.zeros((H, W))
    seco = np.zeros((H, W))
    if b:
        for (px, py, rx, ry) in [(-0.72, 4.0, 0.62, 1.15), (0.85, 9.4, 0.42, 0.85)]:
            dy = (YY - py + 6) % 12 - 6
            r = np.hypot((XX - px) / rx, dy / ry) + 0.13 * ruido(0.5, 71, 2)
            seco = np.maximum(seco, 1 - esc(0.72, 1.0, r))
        piso = blur(s.h, 0.25) - 0.012
        s.h = s.h * (1 - 0.72 * seco) + piso * 0.72 * seco
    # grietas del barro seco: placas grandes en el charco, y en el fondo de las huellas donde se quedó el agua
    e1, v1 = placas(0.135, 81); e2, v2 = placas(0.075, 91)
    donde = np.clip(seco * 1.2 + s.liso * esc(0.35, 1.0, ruido(1.1, 82, 2, an=0.5)) * 0.9, 0, 1)
    g1 = 1 - esc(0.0015, 0.0062, e1); g2 = 1 - esc(0.0010, 0.0036, e2)
    g = np.clip(g1 + 0.45 * g2 * esc(0.1, 0.7, ruido(0.6, 83)), 0, 1) * donde
    s.h += donde * (0.0035 * esc(0.0, 0.03, e1) * -1 + 0.002 + 0.003 * (v1 - 0.5)) - 0.014 * g
    # piedritas: en el lomo del medio y en las orillas; en las huellas quedan pocas
    r = np.random.default_rng(101)
    ph = np.zeros((H, W)); pt = np.zeros((H, W))
    probs = np.clip(0.30 + 0.75 * np.exp(-(X / 0.40) ** 2) + 0.75 * esc(1.25, 1.9, np.abs(X)), 0, 1)
    for _ in range(6200):
        x = r.uniform(-3, 3); y = r.uniform(0, 12)
        i, j = int((x + 3) / PX) % W, int(y / PX) % H
        if r.uniform() > probs[i] * (1 - 0.86 * s.liso[j, i]) * (1 - 0.8 * seco[j, i]): continue
        a = 0.007 + 0.024 * r.uniform() ** 3.4; bb = a * r.uniform(0.6, 1); an = r.uniform(0, np.pi); ca, sa = np.cos(an), np.sin(an)
        n = int(a / PX) + 2
        jj, ii = np.mgrid[j - n:j + n + 1, i - n:i + n + 1]
        dx = (ii + 0.5) * PX - 3 - x; dy = (jj + 0.5) * PX - y
        q = ((dx * ca + dy * sa) / a) ** 2 + ((-dx * sa + dy * ca) / bb) ** 2
        al = np.sqrt(np.clip(1 - q, 0, 1)) * bb * 0.75
        ii %= W; jj %= H
        m = al > ph[jj, ii]
        ph[jj, ii] = np.where(m, al, ph[jj, ii]); pt[jj, ii] = np.where(m, r.uniform(0.35, 1.0) * (1 if r.uniform() < 0.72 else -0.8), pt[jj, ii])
    s.h += ph
    s.h += 0.0011 * ruido(0.022, 14)
    piedra = esc(0.0, 0.004, ph)
    # tono: la tierra pisada queda más clara y lisa, la suelta más oscura; polvo claro en los lomos, sombra en lo hondo
    hondo = s.h - blur(s.h, 0.045); hondo2 = s.h - blur(s.h, 0.20)
    s.t += 0.075 * ruido(0.9, 15, 3) + 0.030 * ruido(0.05, 16, 2)
    s.t += 0.16 * s.liso + 0.10 * seco + 0.05 * donde * (v1 - 0.5) * 2
    s.t += np.clip(hondo * 14, -0.34, 0.16) + np.clip(hondo2 * 4.2, -0.30, 0.14)
    s.t -= 0.42 * g
    s.t = s.t * (1 - 0.7 * piedra) + 0.52 * pt * piedra
    return s.h, s.t, piedra

A, B = tramo(0), tramo(1)
h = np.concatenate([A[0], B[0]], 1); t = np.concatenate([A[1], B[1]], 1)
LO, HI = -0.085, 0.075      # m: tierramat.js usa los mismos
print('altura', h.min(), h.max(), 'tono', t.min(), t.max(), t.mean())
hb = np.clip((h - LO) / (HI - LO), 0, 1); tb = np.clip(0.5 + 0.72 * (t - t.mean()), 0, 1)
img = Image.fromarray((np.concatenate([hb, tb], 0) * 255 + 0.5).astype(np.uint8), 'L')
os.makedirs('public/tierra', exist_ok=True)
img.save('public/tierra/huellas.webp', quality=76, method=6)
print('KB', os.path.getsize('public/tierra/huellas.webp') // 1024, img.size)

if len(sys.argv) > 1:
    im = np.asarray(Image.open('public/tierra/huellas.webp').convert('L')).astype(float) / 255
    hh = im[:H] * (HI - LO) + LO; tt = im[H:]
    nx = -(np.roll(hh, -1, 1) - np.roll(hh, 1, 1)) / (2 * PX); ny = -(np.roll(hh, -1, 0) - np.roll(hh, 1, 0)) / (2 * PX)
    l = np.sqrt(nx ** 2 + ny ** 2 + 1); S = np.array([0.55, -0.45, 0.70]); S /= np.linalg.norm(S)
    lam = np.clip((nx * S[0] + ny * S[1] + S[2]) / l, 0, 1)
    c0, c1, c2 = np.array([92, 68, 46.]), np.array([164, 134, 98.]), np.array([206, 181, 142.])
    k = tt[..., None]
    col = np.where(k < 0.5, c0 + (c1 - c0) * k * 2, c1 + (c2 - c1) * (k - .5) * 2) / 255
    col = (col ** 2.2) * (0.35 + 0.95 * lam[..., None] / S[2])
    Image.fromarray((np.clip(col, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).save(sys.argv[1] + '/vista.png')
