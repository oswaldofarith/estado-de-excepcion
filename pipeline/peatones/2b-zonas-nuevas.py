# Las zonas de los nueve personajes de la segunda tanda. Son seis en vez de tres, en una imagen de 512 × 1024: la mitad de arriba lleva
# piel (rojo), prenda de arriba (verde) y de abajo (azul); la de abajo, pelo (rojo), detalle (verde) y zapatos (azul). Lo que queda en
# negro en las dos conserva la textura del modelo: sombrero, bordados, logos, bandera, número, correa, ojos y labios.
# Uso: python3 -I 2b-zonas-nuevas.py carpeta-de-los-glb carpeta-con-los-.ppm salida [id…]   (necesita numpy y Pillow)
import sys, os, importlib.util
import numpy as np
from PIL import Image
glbs, tex, out = sys.argv[1:4]; solo = sys.argv[4:]
aqui = os.path.dirname(os.path.abspath(__file__)); sys.argv = [sys.argv[0], glbs]
s = importlib.util.spec_from_file_location('zonas', os.path.join(aqui, '2-zonas.py')); Z = importlib.util.module_from_spec(s); s.loader.exec_module(Z)
NUM = {'calvo-guayabera': '07', 'mujer-trenzas': '08', 'indigena-anaco': '09', 'vendedora-jugos': '10', 'mujer-atletica': '11', 'senora-cartera': '12', 'trabajador-cnel': '13', 'joven-terno': '14', 'nengoso': '15'}
KS = 'STBHEZ' # piel, arriba, abajo, pelo, detalle, zapatos
def caja(q, cov, k): # promedio de la vecindad, solo dentro de la malla
    f = lambda q: sum(np.roll(np.roll(q, a, 0), b, 1) for a in range(-k, k + 1) for b in range(-k, k + 1)); return f(np.where(cov, q, 0)) / np.maximum(f(cov.astype(float)), 1)
def reglas(id, L, x, y, z, cov):
    l, a, b = L[..., 0], L[..., 1], L[..., 2]; az = abs(z); ch = np.hypot(a, b); D = {}
    piel = (a > 5) & (b > 6) & (l > 14) & (b < 46) & (a < 36) # tono de piel
    if id == 'calvo-guayabera':
        D['T'] = (y > -.055) & (y < .388) & ~((y > .345) & (x > .02) & piel & (ch > 14)) & (ch < 13) & (l > 38) & ~((x > .03) & (y > .352))
        D['Z'] = (y < -.440) & (a > 8) | (y < -.475); D['B'] = (y > -.470) & (y < -.03) & (a < 8.5) & ~D['Z']
        D['S'] = (piel & ((y > .30) | ((az > .115) & (y < .19) & (y > -.2)))) | ((y > .395) & (b > 4) & (l > 25))
    elif id == 'mujer-trenzas':
        D['T'] = (y > .115) & (y < .355) & (a < 6) & (l > 12); D['Z'] = (y < -.410) & (ch < 13) & (l > 38); D['B'] = (y < .118) & (y > -.455) & (b < 4) & ~(piel & (a > 9)) & ~D['Z']
        D['H'] = (y > .355) & (l < 27) & (ch < 17) & ~((x > .042) & (y < .455) & (az < .045)); D['S'] = piel & (l > 14) & ~((y < .09) & (y > -.2) & (az < .08))
    elif id == 'indigena-anaco':
        rojo = (a > 14) & (b < a * .8) & (l < 85) & (l > 6); D['T'] = rojo & (y > -.02) & (y < .345) & ~((abs(y - .08) < .026) & (x > -.01) & (az < .125)) & ~((x > 0) & (az < (y - .222) * .55)) & ~((az > .158) & (y < .118))
        D['B'] = (y < .075) & (y > -.315) & (l < 22) & (ch < 9); D['S'] = piel & (a < 30) & ((y > .315) | ((az > .115) & (y < .13)) | (y < -.30) & (y > -.452)) & ~((y > .30) & (y < .36) & (b > 34))
        D['E'] = (l < 32) & (ch < 13) & ((y > .438) | ((y > .400) & (np.hypot(x, z) > .082)))
    elif id == 'vendedora-jugos':
        D['T'] = (y > .04) & (y < .345) & (a < -8) | ((az > .11) & (y > -.01) & (y < .30) & (a < -8)); D['E'] = (y > -.055) & (y < .13) & (b < -5) & (l < 32)
        D['B'] = (y < .075) & (y > -.425) & (ch < 9) & (l > 33) & (l < 73) & ~((x > .03) & (y > -.045) & (l > 62))
        D['H'] = (y > .18) & (l < 26) & (ch < 14) & ((x < .055) | (az > .04)) & ~((y < .345) & (x > -.03)); D['S'] = piel & (l > 22) & (a < 30) & (y > -.45)
    elif id == 'mujer-atletica':
        D['T'] = (y > .08) & (y < .355) & (b < 2) & (a < 8) & ~((y < .092) & (b > -7)); D['B'] = (y < .10) & (y > -.418) & (ch < 11) & (b > -8) & (az < .135) & ~((y > .092) & (b < -7))
        D['Z'] = (y < -.412) & (ch < 9) & (l < 45); D['H'] = (y > .19) & (l < 34) & (b < 17) & (a < 14) & (b > -1) & ~((x > .035) & (y < .465) & (az < .042)); D['S'] = piel & (l > 34)
    elif id == 'senora-cartera':
        m1 = caja(l, cov, 4); lisa = np.sqrt(np.maximum(caja(l * l, cov, 4) - m1 * m1, 0)) < 7.5 # la blusa es estampada, la piel no
        cuero = (a > 12) & (b > 16) & (l < 46) & (z > .045) & (y < .335) & (y > .005); D['E'] = cuero; D['B'] = (y < .02) & (y > -.468) & (l < 30) & (b < 2); D['Z'] = (y < -.445) & (b > 1) & (l < 32)
        izq = (z < -.095) & (y < .062) & (y > -.12); D['S'] = (piel & (l > 36) & (y > .345)) | (izq & (a > 4) & (l > 30) & (lisa | (z < -.137))) | (piel & lisa & (l > 36) & ((x > .01) | (y > .322)) & (y > .16) & (y < .36) & ~cuero)
        D['T'] = (y > -.028) & (y < .336) & ~cuero & ~D['S'] & ~D['B']; D['H'] = (y > .345) & (l < 50) & (ch < 12) & ~((x > .045) & (y < .438) & (az < .041) & ~((z > .026) & (y > .418) & (l < 30)))
    elif id == 'trabajador-cnel':
        D['S'] = piel & (l > 24) & ((y > .28) | ((y < .0) & (y > -.13) & ((z < -.163) | (z > .13)))); D['H'] = (y > .335) & (y < .425) & (x < .01) & (l < 21) & (ch < 14)
    elif id == 'joven-terno':
        D['S'] = piel & (l > 34) & ((y > .34) | (az > .11)); D['H'] = (y > .375) & (l < 40) & (b < 24) & ~((x > .042) & (y < .457) & (az < .043)) & ~(l > 36)
        D['E'] = (b < -12) & (az < .035) & (x > .02) & (y > .05) & (y < .36); D['T'] = (y > -.055) & (y < .372) & (ch < 11) & (l < 52) & ~D['E'] & ~((az < .02) & (x > .05) & (y < .14) & ((l < 14) | (l > 38))); D['B'] = (y < -.02) & (y > -.468) & (ch < 11) & (l < 52)
    elif id == 'nengoso':
        D['T'] = (y > .03) & (y < .35) & (b > 14) & (b > a * 2) & (l > 18)
        D['B'] = (y > -.462) & (a < 9) & (((y < .008) & (y > -.3) & (b < -3)) | ((y < -.024) & (y > -.41) & (b < 0)) | ((y < -.41) & (b < -7)) | ((y < -.16) & (y > -.41) & (b < 9)))
        D['S'] = piel & (l > 28) & ((y > .27) | (az > .11)) & (a > 7) & (b < a * 2.2); D['H'] = (y > .36) & (y < .425) & (l < 48) & (l > 19) & (x < .035) & (b < 26) & (az < .085)
    return D
def suaviza(m, cov, k=2, v=.5): # mayoría en la vecindad, contando solo la malla
    f = lambda q: sum(np.roll(np.roll(q, a, 0), b, 1) for a in range(-k, k + 1) for b in range(-k, k + 1)); return cov & (f(m.astype(np.float32)) > v * np.maximum(f(cov.astype(np.float32)), 1))
SUAVE = {'indigena-anaco': 'BS', 'senora-cartera': 'STBHEZ'}
def uno(id):
    Z.F[id] = NUM[id]; P, N, UV, T = Z.carga(id); p, cov = Z.raster(UV * 1024, T, np.hstack([P, N]), 1024, 1024)
    t = np.asarray(Image.open(os.path.join(tex, id + '.ppm'))).astype(np.float64) / 255; L = Z.lab(t); x, y, z = p[..., 0], p[..., 1], p[..., 2]
    D = reglas(id, L, x, y, z, cov); lab = np.zeros((1024, 1024), int)
    for i, k in enumerate(KS):
        if k in D: m = suaviza(D[k] & cov, cov, 2 if k in SUAVE.get(id, 'STBHEZ') else 1); lab = np.where(m & (lab == 0), i + 1, lab)
    sin = cov & (lab == 0) # lo que nadie tomó queda como está
    q = np.where(cov, np.where(sin, 9, lab), 0) # se rellena hacia afuera de cada pedazo de la textura
    for _ in range(8):
        for a, b in ((0, 1), (0, -1), (1, 0), (-1, 0)): r = np.roll(q, (a, b), (0, 1)); q = np.where((q == 0) & (r > 0), r, q)
    m = [np.stack([(q == i + 1) * 255 for i in c], -1).astype('u1') for c in ((0, 1, 2), (3, 4, 5))]
    im = Image.fromarray(np.vstack([np.asarray(Image.fromarray(v).resize((512, 512), Image.BOX)) for v in m])); im.save(os.path.join(out, id + '-zonas.webp'), lossless=True, quality=100, method=6)
    lum = Z.lin(t) @ Z.W; med = {k: round(float(np.median(lum[(lab == i + 1) & cov])), 3) for i, k in enumerate(KS) if ((lab == i + 1) & cov).any()}
    S = [round(float(v), 3) for v in np.percentile(Z.lin(t)[(lab == 1) & cov], 72, axis=0)]
    print(id, 'L', [med.get(k, 1) for k in 'TBHEZ'], 'S', S, os.path.getsize(os.path.join(out, id + '-zonas.webp')) // 1024, 'KB')
if __name__ == '__main__':
    os.makedirs(out, exist_ok=True)
    for id in solo or NUM: uno(id)
