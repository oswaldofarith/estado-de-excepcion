# El retrato de los diálogos y la foto del teléfono de Goyo, con la vista de frente de la lámina de Oswaldo: se recorta del papel y se pone
# en una calle al atardecer con el mismo marco de los demás (la calle y el marco salen del retrato de JJ, con la calle al revés).
# Uso: python3 pipeline/goyo/retrato.py <lámina, 2688×1512> public/personajes/jj.webp <carpeta de salida>
import sys, numpy as np
from PIL import Image, ImageFilter, ImageDraw
lam, marco, out = sys.argv[1:4]
sua = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
im8 = lambda a: Image.fromarray(np.clip(a, 0, 255).astype('uint8')); des = lambda m, r: np.asarray(im8(m * 255.).filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255
E = 2.08; X0, Y0, X1, Y1 = 283, 262, 537, 589; p = Image.open(lam).convert('RGB').crop((X0, Y0, X1, Y1)); W, H = round(p.width * E), round(p.height * E)
p = p.resize((W, H), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.6, 90, 2)); a = np.asarray(p).astype(np.float32); mn = a.min(2)
# el papel: lo claro y azulado que llega hasta el borde de arriba o de los lados, sin pasar el contorno negro
azul = a[..., 2] - a[..., 0]; m = im8(((mn > 150) & (azul > -6)) * 255.); b = Image.new('L', (W + 2, H + 2), 0); b.paste(m, (1, 1))
[ImageDraw.floodfill(b, q, 128) for q in ((4, 4), (W - 4, 4))]; papel = np.asarray(b.crop((1, 1, W + 1, H + 1))) == 128
cerca = np.asarray(im8(papel * 255.).filter(ImageFilter.MaxFilter(5))) > 0
al = np.where(papel, 1 - sua(mn, 60, 170), np.where(cerca, 1 - sua(mn, 90, 200) * sua(azul, -6, 8), 1)).astype(np.float32)
col = np.clip((a - 232 * (1 - al[..., None])) / np.maximum(al[..., None], .15), 0, 255); borde = (al < .9)[..., None]; col = np.where(borde, np.minimum(col, 70), col)
# la calle, sin la figura de antes
v = np.asarray(Image.open(marco).convert('RGB')).astype(np.float32); Y, X = np.mgrid[0:800, 0:600]; dentro = (X >= 42) & (X < 558) & (Y >= 42) & (Y < 758)
fig = (np.hypot((X - 301) / 184, (Y - 270) / 205) < 1) | ((np.abs(X - 301) < 150) & (Y > 260) & (Y < 540)) | (Y > 500 + np.maximum(0, np.abs(X - 300) - 100) * .62 - 14)
ok = dentro & ~fig; f = np.zeros_like(v); falta = np.ones((800, 600), bool)
for r in (3, 8, 20, 45, 100, 220):
    w = des(ok, r); c = np.stack([np.asarray(im8(v[..., q] * ok).filter(ImageFilter.GaussianBlur(r))).astype(np.float32) for q in range(3)], -1); q = falta & (w > .05); f[q] = c[q] / w[q][:, None]; falta &= ~q
f = np.where(ok[..., None], v, f); w = des(~ok & dentro, 9)[..., None]; f = f * (1 - w) + np.asarray(im8(f).filter(ImageFilter.GaussianBlur(16))) * w; f[42:758, 42:558] = f[42:758, 42:558][:, ::-1]; bl = np.asarray(im8(f).filter(ImageFilter.GaussianBlur(1.6))).astype(np.float32)
col = col * np.array([1.0, .955, .87]); x0, y0 = 300 - round((410 - X0) * E), 758 - H; R = v.copy(); R[dentro] = bl[dentro]
ax0, ax1 = max(0, x0), min(600, x0 + W); z = R[y0:y0 + H, ax0:ax1]; s = np.s_[:, ax0 - x0:ax1 - x0]; z[:] = z * (1 - al[s][..., None]) + col[s] * al[s][..., None]; R[~dentro] = v[~dentro]
# las esquinas del marco van cortadas en diagonal: ahí manda el marco
esq = (np.minimum(X - 42, 557 - X) + np.minimum(Y - 42, 757 - Y) < 9); R[esq] = v[esq]
R = im8(R); R.save(out + '/goyo.webp', quality=88, method=6); R.crop((93, 92, 507, 506)).resize((256, 256), Image.LANCZOS).save(out + '/foto-goyo.webp', quality=88, method=6)
