# 0b) Retoques a mano sobre las texturas de 0-texturas.py: lo que Tripo pintó mal en los nueve personajes de la segunda tanda.
# Cada punto de la textura se ubica en el cuerpo (x adelante, y arriba, z su derecha; alto 1, centrado) y se corrige por lugar y color.
# Uso: python3 -I 0b-retoques.py carpeta-de-los-glb carpeta-de-trabajo   (necesita numpy y Pillow)
import sys, os, importlib.util
import numpy as np
from PIL import Image
glbs, out = sys.argv[1:3]
aqui = os.path.dirname(os.path.abspath(__file__)); sys.argv = [sys.argv[0], glbs]
s = importlib.util.spec_from_file_location('zonas', os.path.join(aqui, '2-zonas.py')); Z = importlib.util.module_from_spec(s); s.loader.exec_module(Z)
def mapa(id, num):
    Z.F[id] = num; P, N, UV, T = Z.carga(id); p, cov = Z.raster(UV * 1024, T, np.hstack([P, N]), 1024, 1024); return p, cov
def crece(m, n=2): # un poco hacia afuera, para que la costura no conserve el borde
    for _ in range(n): m = m | np.roll(m, 1, 0) | np.roll(m, -1, 0) | np.roll(m, 1, 1) | np.roll(m, -1, 1)
    return m
def pinta(id, num, f):
    c = np.asarray(Image.open(os.path.join(out, id + '.ppm'))).astype(np.float32); p, cov = mapa(id, num)
    c = f(c, p[..., 0], p[..., 1], p[..., 2], p[..., 3:], cov); im = Image.fromarray(np.clip(c, 0, 255).astype(np.uint8))
    im.save(os.path.join(out, id + '.ppm')); im.save(os.path.join(out, id + '.webp'), quality=82, method=6)
luz = lambda c: c @ np.array([.3, .59, .11], np.float32)
def nengoso(c, x, y, z, n, cov): # la mancha café sobre la visera y las letras borrosas del broche de la gorra
    m = cov & (x > .03) & (y > .4555) & (y < .49) & (abs(z) < .045) & (luz(c) < 125) & (c[..., 0] - c[..., 2] > 3)
    k = cov & (x < -.02) & (y > .418) & (y < .4365) & (abs(z) < .042)
    c = c.copy(); c[crece(m)] = (22, 20, 22); c[k] = np.minimum(c[k], (21, 20, 22)); return c
def vendedora(c, x, y, z, n, cov): # los mechones junto a las orejas son pelo, y la raya de la pierna derecha baja entera hasta el tobillo
    c = c.copy(); r, b = c[..., 0], c[..., 2]
    m = cov & (abs(z) > .036) & (y > .345) & (y < .405) & (x > -.012) & (x < .03) & (b > r - 14) & (luz(c) < 200)
    c[crece(m, 1)] = (34, 27, 24)
    k = cov & (z > 0) & (n[..., 2] > .15) & (y > -.413) & (y < -.29) & (x > -.0185) & (x < -.0035); c[k] = (224, 225, 224); return c
def senora(c, x, y, z, n, cov): # pelo corto con canas
    cara = (x > .045) & (y < .438) & (abs(z) < .041)
    m = cov & (y > .345) & (luz(c) < 84) & (c[..., 0] - c[..., 2] < 42) & ~cara; L = luz(c); s = np.where(m, L, 0)
    med = sum(np.roll(np.roll(s, a, 0), b, 1) for a in range(-6, 7, 3) for b in range(-6, 7, 3)) / 25
    can = (np.clip((L - med) / 16 + .16, .06, .55) * (.7 + .3 * np.clip(x * 12, -1, 1)))[..., None]; g = np.stack([L * 1.2 + 62, L * 1.2 + 61, L * 1.2 + 60], -1)
    return np.where(m[..., None], c * (1 - can) + g * can, c)
def indigena(c, x, y, z, n, cov): # lo que queda tapado por el chal, de su color: de lejos puede asomarse
    m = cov & (x < 0) & (y > .12) & (y < .30) & (abs(z) < .12) & (c[..., 0] > 100) & (c[..., 1] > 60) & (c[..., 1] < 150); c = c.copy(); c[crece(m)] = (150, 14, 32); return c
if __name__ == '__main__':
    pinta('indigena-anaco', '09', indigena); pinta('nengoso', '15', nengoso); pinta('vendedora-jugos', '10', vendedora); pinta('senora-cartera', '12', senora)
