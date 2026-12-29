# El retrato de los diálogos y la foto del teléfono de la señora Chelita, con la cara de frente de la lámina de Oswaldo: se recorta del papel
# y se pone en la misma calle al atardecer y con el mismo marco de su retrato anterior.
# Uso: python3 pipeline/chelita/retrato.py <lámina, 2688×1512> <retrato anterior, 600×800> <carpeta de salida>
import sys, numpy as np
from PIL import Image, ImageFilter, ImageDraw
lam, viejo, out = sys.argv[1:4]
sua = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def caja(z, r): c = np.cumsum(np.pad(z.astype(np.float64), ((r + 1, r), (0, 0)), 'edge'), 0); return (c[2 * r + 1:] - c[:-2 * r - 1]) / (2 * r + 1)
E = 1.46; p = Image.open(lam).convert('RGB').crop((1836, 328, 2189, 771)); W, H = round(p.width * E), round(p.height * E); p = p.resize((W, H), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.4, 60, 2))
a = np.asarray(p).astype(np.float32); mn = a.min(2)
# el papel: lo casi blanco que llega hasta el borde
m = Image.fromarray(((mn > 214) * 255).astype('uint8')); b = Image.new('L', (W + 2, H + 2), 255); b.paste(m, (1, 1)); d = ImageDraw.Draw(b); d.line([(0, H + 1), (W + 1, H + 1)], fill=0)
for s in ((0, 0), (W + 1, 0), (0, 150), (W + 1, 150)):
    if b.getpixel(s) == 255: ImageDraw.floodfill(b, s, 128)
papel = np.asarray(b.crop((1, 1, W + 1, H + 1))) == 128
# los rizos sueltos encierran pedacitos de papel: también se quitan, solo en el contorno del pelo
yy, xx = np.mgrid[0:H, 0:W]; papel |= (mn > 222) & (yy < 330) & ((np.hypot((xx - W / 2) / 175, (yy - 190) / 170) > .86))
cerca = np.asarray(Image.fromarray((papel * 255).astype('uint8')).filter(ImageFilter.MaxFilter(7))) > 0
al = np.where(papel, 0, np.where(cerca, 1 - sua(mn, 120, 222), 1)).astype(np.float32); al = np.where(papel, 1 - sua(mn, 120, 222), al)
col = np.clip((a - 236 * (1 - al[..., None])) / np.maximum(al[..., None], .12), 0, 255)
# el fondo: la calle de antes, rellenando donde estaba la figura
v = np.asarray(Image.open(viejo).convert('RGB')).astype(np.float32); Y, X = np.mgrid[0:800, 0:600]
k = .885
# la calle se estira hacia abajo un 13 %: así su horizonte acompaña a la figura, que ahora queda un poco más abajo
im = Image.open(viejo).convert('RGB'); cal = im.crop((0, 42, 600, 758)).transform((600, 716), Image.AFFINE, (1, 0, 0, 0, k, 0), Image.BICUBIC); im.paste(cal, (0, 42)); cal = np.asarray(im).astype(np.float32); Yo = 42 + (Y - 42) * k
fig = (np.hypot((X - 303) / 187, (Yo - 232) / 168) < 1) | ((np.abs(X - 303) < 172) & (Yo > 230) & (Yo < 470)) | (Yo > 486 + np.maximum(0, np.abs(X - 300) - 98) * .53)
dentro = (X >= 42) & (X < 558) & (Y >= 42) & (Y < 758); ok = (dentro & ~fig).astype(np.float32); f = np.zeros_like(v); falta = np.ones((800, 600), bool)
for r in (3, 8, 20, 45, 100, 220):
    g = lambda z: caja(caja(z, r).T, r).T
    w = g(ok); c = np.stack([g(cal[..., q] * ok) for q in range(3)], -1); q = falta & (w > .02); f[q] = c[q] / w[q][:, None]; falta &= ~q
f = np.where((ok > 0)[..., None], cal, f); bl = np.asarray(Image.fromarray(np.clip(f, 0, 255).astype('uint8')).filter(ImageFilter.GaussianBlur(3))).astype(np.float32)
s = np.asarray(Image.fromarray((fig * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(5))).astype(np.float32)[..., None] / 255; f = f * (1 - s) + bl * s
# la figura, con un toque de la luz de la tarde
col = col * np.array([1.0, .955, .87]); x0, y0 = 300 - W // 2, 758 - H; R = v.copy(); R[dentro] = f[dentro]
z = R[y0:y0 + H, x0:x0 + W]; z[:] = z * (1 - al[..., None]) + col * al[..., None]; R[~dentro] = v[~dentro]
R = Image.fromarray(np.clip(R, 0, 255).astype('uint8')); R.save(out + '/chelita.webp', quality=88, method=6)
R.crop((43, 102, 557, 616)).resize((256, 256), Image.LANCZOS).save(out + '/foto-chelita.webp', quality=88, method=6)
