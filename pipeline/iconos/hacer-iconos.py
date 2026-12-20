#!/usr/bin/env python3
# Dibuja el ícono de "Estado de excepción": atardecer de la portada, la E blanca con borde negro y
# dorado como el título, y (en tamaños grandes) el cerro Santa Ana con el faro.
# Uso: python3 pipeline/iconos/hacer-iconos.py public/iconos  (necesita Pillow y la letra Inter Black)
# Luego mover iconos/favicon.ico a public/favicon.ico.
import sys, os
from PIL import Image, ImageDraw, ImageFont

OUT = sys.argv[1]
FONT = '/usr/share/fonts/opentype/inter/Inter-Black.otf'
os.makedirs(OUT, exist_ok=True)

STOPS = [(0.0, (28, 18, 40)), (0.42, (74, 34, 102)), (0.72, (184, 69, 106)), (1.0, (242, 154, 69))]

def lerp(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))

def grad(S):
    im = Image.new('RGB', (S, S))
    d = ImageDraw.Draw(im)
    for y in range(S):
        t = y / (S - 1)
        for i in range(len(STOPS) - 1):
            t0, c0 = STOPS[i]; t1, c1 = STOPS[i + 1]
            if t0 <= t <= t1:
                d.line([(0, y), (S, y)], fill=lerp(c0, c1, (t - t0) / (t1 - t0)))
                break
    return im

def draw_E(im, S, cx, cy, h, gold=True, stroke=0.05, gstroke=0.04, glyph='E'):
    """E centrada en (cx,cy) con altura de mayúscula h (fracciones de S)."""
    # buscar el tamaño de letra que da esa altura de mayúscula
    size = int(h * S / 0.727)
    f = ImageFont.truetype(FONT, size)
    sw = max(1, int(round(stroke * h * S)))
    gw = int(round(gstroke * h * S)) if gold else 0
    l, t, r, b = f.getbbox(glyph)
    x = cx * S - (l + r) / 2
    y = cy * S - (t + b) / 2
    d = ImageDraw.Draw(im)
    if gold:
        d.text((x, y + sw * 0.35), glyph, font=f, fill=(0, 0, 0), stroke_width=sw + gw, stroke_fill=(232, 178, 66))
    d.text((x, y), glyph, font=f, fill=(255, 255, 255), stroke_width=sw, stroke_fill=(10, 6, 14))

def scene(S, full=True, ex=0.37, ey=0.37, eh=0.48, gold=True, inset=0.0):
    """inset: margen para íconos 'maskable' (todo lo importante dentro del círculo seguro)."""
    im = grad(S)
    d = ImageDraw.Draw(im, 'RGBA')
    k = 1 - 2 * inset
    P = lambda x, y: (S * (inset + x * k), S * (inset + y * k))
    # sol bajo, detrás del cerro
    sx, sy, sr = 0.60, 0.78, 0.13
    for i in range(6, 0, -1):
        rr = sr * (1 + i * 0.18)
        a = int(22 - i * 3)
        x0, y0 = P(sx - rr, sy - rr); x1, y1 = P(sx + rr, sy + rr)
        d.ellipse([x0, y0, x1, y1], fill=(255, 200, 120, a))
    x0, y0 = P(sx - sr, sy - sr); x1, y1 = P(sx + sr, sy + sr)
    d.ellipse([x0, y0, x1, y1], fill=(255, 214, 130, 255))
    if full:
        dark = (21, 12, 30, 255)
        # edificios a la izquierda
        blds = [(0.00, 0.70, 0.07), (0.06, 0.62, 0.08), (0.135, 0.74, 0.06), (0.19, 0.66, 0.07), (0.255, 0.78, 0.07), (0.32, 0.83, 0.08)]
        for bx, by, bw in blds:
            d.rectangle([*P(bx - 0.5, by), *P(bx + bw, 1.5)], fill=dark)
            # ventanitas encendidas
            for wy in [by + 0.035 + j * 0.05 for j in range(5)]:
                for wx in [bx + 0.015, bx + bw - 0.03]:
                    if wy < 0.97 and bx >= 0:
                        d.rectangle([*P(wx, wy), *P(wx + 0.014, wy + 0.02)], fill=(255, 196, 110, 150))
        # cerro Santa Ana
        hill = [(0.42, 1.5), (0.46, 0.92), (0.56, 0.86), (0.66, 0.79), (0.75, 0.735), (0.80, 0.725), (0.85, 0.735), (0.94, 0.77), (1.5, 0.80), (1.5, 1.5)]
        d.polygon([P(x, y) for x, y in hill], fill=dark)
        def hy(x):
            for (x0, y0), (x1, y1) in zip(hill[1:-2], hill[2:-1]):
                if x0 <= x <= x1: return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
            return 0.8
        # casitas de colores en la ladera
        cols = [(242, 107, 94), (255, 196, 80), (94, 180, 214), (140, 200, 110), (236, 120, 180), (255, 150, 70)]
        ci = 0
        for row in range(4):
            hx = 0.50 + row * 0.01
            while hx < 1.0:
                top = hy(hx + 0.02) + 0.03 + row * 0.055
                if top < 0.97 and abs(hx + 0.02 - 0.80) > 0.045 + 0 * row or row > 0:
                    if top < 0.97:
                        c = cols[ci % len(cols)]
                        d.rectangle([*P(hx, top), *P(hx + 0.036, top + 0.03)], fill=c + (225,))
                ci += 1; hx += 0.052
        # faro: torre, balcón, linterna y luz
        fx = 0.80
        T = 0.73
        d.polygon([P(fx - 0.026, T), P(fx - 0.018, 0.57), P(fx + 0.018, 0.57), P(fx + 0.026, T)], fill=(240, 236, 228, 255))
        for sy_ in (0.60, 0.66):
            d.polygon([P(fx - 0.024, sy_ + 0.03), P(fx - 0.022, sy_), P(fx + 0.022, sy_), P(fx + 0.024, sy_ + 0.03)], fill=(40, 70, 130, 255))
        d.rectangle([*P(fx - 0.032, 0.555), *P(fx + 0.032, 0.572)], fill=dark)
        d.rectangle([*P(fx - 0.016, 0.515), *P(fx + 0.016, 0.555)], fill=(255, 226, 140, 255))
        d.polygon([P(fx - 0.024, 0.517), P(fx, 0.485), P(fx + 0.024, 0.517)], fill=dark)
        # haz de luz
        d.polygon([P(fx, 0.535), P(fx + 0.35, 0.46), P(fx + 0.35, 0.58)], fill=(255, 230, 160, 55))
    draw_E(im, S, inset + ex * k, inset + ey * k, eh * k, gold=gold)
    if full:
        # cinta dorada «GUAYAQUIL» bajo la E, como en la portada
        d = ImageDraw.Draw(im, 'RGBA')
        cy = ey + eh / 2 + 0.105; w = 0.50; hh = 0.105
        x0, y0 = P(ex - w / 2, cy - hh / 2); x1, y1 = P(ex + w / 2, cy + hh / 2)
        lw = max(2, int(0.012 * S))
        # puntas de la cinta
        for sgn in (-1, 1):
            xa = ex + sgn * w / 2; xb = xa + sgn * 0.06
            d.polygon([P(xa, cy - hh / 2 + 0.03), P(xb, cy - hh / 2 + 0.03), P(xb - sgn * 0.025, cy + 0.015 + 0.03), P(xb, cy + hh / 2 + 0.03), P(xa, cy + hh / 2 + 0.03)], fill=(176, 124, 34, 255), outline=(10, 6, 14, 255), width=lw)
        d.rounded_rectangle([x0, y0, x1, y1], radius=int(0.015 * S), fill=(236, 190, 84, 255), outline=(10, 6, 14, 255), width=lw)
        f = ImageFont.truetype(FONT, int(hh * k * S * 0.78))
        t = 'GUAYAQUIL'
        l, tt, r, b = f.getbbox(t)
        tw = r - l
        if tw > (x1 - x0) * 0.88:
            f = ImageFont.truetype(FONT, int(hh * k * S * 0.78 * (x1 - x0) * 0.88 / tw))
            l, tt, r, b = f.getbbox(t)
        d.text(((x0 + x1) / 2 - (l + r) / 2, (y0 + y1) / 2 - (tt + b) / 2), t, font=f, fill=(24, 14, 30, 255))
    return im

def rounded(im, r=0.2):
    S = im.size[0]
    m = Image.new('L', (S, S), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, S - 1, S - 1], radius=int(r * S), fill=255)
    out = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    out.paste(im, (0, 0), m)
    return out

M = 1024
big = scene(M, full=True)
small = scene(M, full=False, ex=0.5, ey=0.5, eh=0.76, gold=False)
mid = scene(M, full=False, ex=0.5, ey=0.5, eh=0.70, gold=True)
mask = scene(M, full=True, inset=0.10)

def save(im, name, size):
    im.resize((size, size), Image.LANCZOS).save(os.path.join(OUT, name), optimize=True)

R = lambda im: rounded(im, 0.22)
save(R(small), 'favicon-16.png', 16)
save(R(small), 'favicon-32.png', 32)
save(R(mid), 'favicon-48.png', 48)
save(big, 'apple-touch-icon.png', 180)          # iOS redondea solo: va cuadrado y sin transparencia
save(R(big), 'icon-192.png', 192)
save(R(big), 'icon-512.png', 512)
save(mask, 'icon-maskable-512.png', 512)
ico = [R(small).resize((16, 16), Image.LANCZOS), R(small).resize((32, 32), Image.LANCZOS), R(mid).resize((48, 48), Image.LANCZOS)]
ico[2].save(os.path.join(OUT, 'favicon.ico'), sizes=[(16, 16), (32, 32), (48, 48)], append_images=ico[:2])
# 16 px a mano, píxel por píxel, para que la E quede nítida en la pestaña
def pixel16():
    S = 16
    g = grad(S).convert('RGBA')
    px = g.load()
    white = set()
    for y in range(2, 14):
        for x in range(4, 7): white.add((x, y))
    for y in range(2, 5):
        for x in range(4, 12): white.add((x, y))
    for y in range(7, 9):
        for x in range(4, 11): white.add((x, y))
    for y in range(11, 14):
        for x in range(4, 12): white.add((x, y))
    for y in range(S):
        for x in range(S):
            if (x, y) in white: px[x, y] = (255, 255, 255, 255)
            elif any((x + dx, y + dy) in white for dx in (-1, 0, 1) for dy in (-1, 0, 1)): px[x, y] = (10, 6, 14, 255)
    for (x, y) in [(0, 0), (15, 0), (0, 15), (15, 15)]:
        px[x, y] = (0, 0, 0, 0)
    for (x, y) in [(1, 0), (0, 1), (14, 0), (15, 1), (0, 14), (1, 15), (15, 14), (14, 15)]:
        r, gg, b, _ = px[x, y]; px[x, y] = (r, gg, b, 140)
    return g

p16 = pixel16()
p16.save(os.path.join(OUT, 'favicon-16.png'), optimize=True)
ico = [p16, R(small).resize((32, 32), Image.LANCZOS), R(mid).resize((48, 48), Image.LANCZOS)]
ico[2].save(os.path.join(OUT, 'favicon.ico'), sizes=[(16, 16), (32, 32), (48, 48)], append_images=ico[:2])
