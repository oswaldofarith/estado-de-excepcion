# 2) retoques sobre lo que trae Tripo: ojos cafés, la esfera del reloj, el estampado de la camiseta tomado directo de la lámina de Oswaldo
#    (Tripo lo repetía en los costados), y todo en una textura de 1024×1536: el cuerpo arriba; abajo la cara, el estampado y el reloj → goyo.webp
# Uso, en la carpeta de trabajo: python3 2-pinta.py <lámina, 2688×1512> [calidad]
import sys, numpy as np
from PIL import Image, ImageDraw, ImageFilter
L = np.array([.3, .59, .11]); lee = lambda f: np.asarray(Image.open(f)).astype(np.float32)
im8 = lambda a: Image.fromarray(np.clip(a, 0, 255).astype('uint8'))
sua = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def rellena(a, mk):  # extiende el color hacia afuera del recorte, para que no se cuele el fondo en las orillas
    o = np.clip(a, 0, 255).astype(np.float32).copy(); ok = np.asarray(im8(mk * 255.).filter(ImageFilter.MinFilter(3))) > 127
    pm = im8(o * ok[..., None]); hecho = ok.copy()
    for r in (2, 5, 12, 30, 80):
        n = np.asarray(pm.filter(ImageFilter.GaussianBlur(r))).astype(np.float32); d = np.asarray(im8(ok * 255.).filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255
        q = ~hecho & (d > .06); o[q] = np.clip(n[q] / d[q][:, None], 0, 255); hecho |= q
    return o
# ---- la cara: el iris pasa a café
c = lee('carta-cara.ppm'); mk = lee('carta-cara-m.pgm') > 0; yy, xx = np.mgrid[0:1024, 0:1024].astype(np.float32)
niv = [0, 18, 60, 110, 170, 235, 255]; caf = np.array([[8, 5, 4], [22, 13, 9], [92, 54, 30], [142, 92, 56], [186, 158, 134], [236, 226, 214], [250, 245, 238]], np.float32)
for cx, cy in ((311, 353), (678, 353)):
    d = np.hypot((xx - cx) / 42, (yy - cy) / 34); w = 1 - sua(d, .85, 1.1); l = np.clip(c @ L * 1.25, 0, 255)
    n = np.stack([np.interp(l, niv, caf[:, k]) for k in range(3)], -1); c = c + (n - c) * w[..., None]
cara = im8(rellena(c, mk)); cara.save('cara.png')
# ---- el reloj: aro de acero, esfera gris con marcas y agujas (en el cuadro se ve como en un espejo)
H = Image.open('carta-reloj.ppm').height; r = im8(rellena(lee('carta-reloj.ppm'), lee('carta-reloj-m.pgm') > 0)); S = 2; g = r.resize((1024 * S, H * S), Image.LANCZOS); d = ImageDraw.Draw(g); X, Y, A = 485, 432, 236
P = lambda a, k: ((X - np.sin(a) * A * k) * S, (Y - np.cos(a) * A * k) * S); caja = lambda k: [(X - A * k) * S, (Y - A * k) * S, (X + A * k) * S, (Y + A * k) * S]
for k, col in ((1, (24, 26, 30)), (.93, (112, 120, 130)), (.74, (40, 44, 50)), (.70, (150, 162, 172))): d.ellipse(caja(k), fill=col)
for k in range(12): a = k * np.pi / 6; d.line([P(a, .5 if k % 3 == 0 else .55), P(a, .65)], fill=(28, 32, 38), width=(20 if k % 3 == 0 else 11) * S)
for a, k, n in ((-1.03, .34, 20), (.98, .52, 14)): d.line([P(a, 0), P(a, k)], fill=(250, 250, 248), width=n * S)
d.ellipse(caja(.06), fill=(250, 250, 248)); reloj = g.resize((1024, H), Image.LANCZOS)
# ---- el estampado: se pone encima el pedazo de la lámina, calzado con las letras del centro, que Tripo sí trae bien
t = lee('carta-lema.ppm'); mk = lee('carta-lema-m.pgm') > 0; h = t.shape[0]; lam = Image.open(sys.argv[1]).convert('RGB'); az = lambda a: np.clip(a[..., 2] - a[..., 0], 0, 90)
mejor = None
def trozo(e, x0, y0): return lam.transform((1024, h), Image.AFFINE, (1 / e, 0, x0, 0, 1 / e, y0), Image.BICUBIC)
def mide(e, x0, y0):
    a = np.asarray(trozo(e, x0, y0)).astype(np.float32); z = np.s_[60:640:4, 200:800:4]; return float(np.abs(az(a[z]) - az(t[z])).mean())
e, x0, y0 = 3.82, 410 - 512 / 3.82, 640 - h / 2 / 3.82; paso = [.08, 24, 24]; v = mide(e, x0, y0)
for x in range(-60, 61, 12):
    for y in range(-60, 61, 12):
        m = mide(e, x0 + x, y0 + y)
        if mejor is None or m < mejor[0]: mejor = (m, e, x0 + x, y0 + y)
v, e, x0, y0 = mejor
while paso[1] > .1:
    mov = False
    for k in range(3):
        for s in (-1, 1):
            p = [e, x0, y0]; p[k] += s * paso[k]
            if k == 0: cx, cy = x0 + 512 / e, y0 + h / 2 / e; p[1], p[2] = cx - 512 / p[0], cy - h / 2 / p[0]
            m = mide(*p)
            if m < v: v, (e, x0, y0), mov = m, p, True
    if not mov: paso = [q / 2 for q in paso]
print('lámina → estampado: escala', round(e, 3), 'esquina', round(x0, 1), round(y0, 1), 'diferencia', round(v, 2))
a = np.asarray(trozo(e, x0, y0).filter(ImageFilter.UnsharpMask(3, 60, 2))).astype(np.float32)
claro = lambda q, m: np.median(q[m], 0); z = np.zeros_like(mk); z[20:h // 2, 60:190] = True; z[20:h // 2, 860:960] = True
crema = claro(t, z & mk & (t.min(2) > 180)); a *= crema / claro(a, z & (a.min(2) > 180)); print('crema', crema.round())
orilla = np.asarray(im8(mk * 255.).filter(ImageFilter.GaussianBlur(26))).astype(np.float32) / 255; w = sua(orilla, .62, .93)[..., None]
Y2, X2 = np.mgrid[0:h, 0:1024]; w = np.maximum(w, ((X2 > 95) & (X2 < 940) & (Y2 > 380) & (Y2 < h - 95))[..., None] * 1.)
lema = im8(rellena(t + (a - t) * w, mk)); lema.save('lema.png')
# ---- la axila: el contorno negro pasa a sombra de la tela
nit = lambda im, p: im.filter(ImageFilter.UnsharpMask(1, p, 2))
cu = np.asarray(nit(Image.open('col.ppm').resize((1024, 1024), Image.LANCZOS), 70)).astype(np.float32); l = cu @ L
w = np.asarray(Image.open('axila.pgm').filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(1))).astype(np.float32) / 255 * (1 - sua(l, 120, 175)) * (1 - sua(cu.max(2) - cu.min(2), 40, 70))
cu += (crema * (.70 + .14 * l / 175)[..., None] - cu) * w[..., None]
# ---- todo junto
T = Image.new('RGB', (1024, 1536), (150, 118, 90))
T.paste(im8(cu), (0, 0)); T.paste(nit(cara.resize((512, 512), Image.LANCZOS), 60), (0, 1024))
T.paste(nit(lema.resize((432, 406), Image.LANCZOS), 60), (512, 1024)); T.paste(nit(reloj.resize((116, 102), Image.LANCZOS), 40), (512, 1432))
T.save('goyo.webp', quality=int(sys.argv[2]) if len(sys.argv) > 2 else 82, method=6); T.save('atlas.png'); T.save('atlas.ppm')
