# Dibuja las piezas de una carpeta para revisarlas. Uso: python3 mira.py carpeta salida.jpg [imagen.png] vista...  (vista = giro,alza,x,y,z,zoom)
import sys, os, json
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ras import *
def piezas(D, quita=(), luces=True):
    m = json.load(open(f'{D}/poer.json')); R = []
    for k in ('body', 'doorL', 'doorR', 'fondo', 'wheel', 'extra', 'head', 'tail'):
        if k in quita or not os.path.exists(f'{D}/poer-{k}.bin'): continue
        a = np.fromfile(f'{D}/poer-{k}.bin', 'f4').reshape(-1, 8).astype(float)
        if k == 'wheel':
            for w in m['wheel']['pos']:
                b = a.copy()
                if w[2] < 0: b[:, [2, 5]] *= -1; b = b.reshape(-1, 3, 8)[:, ::-1].reshape(-1, 8)
                b[:, :3] += w; R.append((k, b))
        else: R.append((k, a))
    return R
def pinta(R, T, v, W=1000, H=700, cull=True):
    a = np.concatenate([x for k, x in R]); g, e, x, y, z, k = v; F = np.arange(len(a)).reshape(-1, 3)
    if T is None:
        T = np.array([[[205, 205, 205], [90, 160, 230]], [[250, 120, 40], [230, 40, 40]]], 'u1'); u = {'fondo': (.7, .2), 'head': (.2, .7), 'tail': (.7, .7)}
        a[:, 6:8] = np.concatenate([np.tile(u.get(k, (.2, .2)), (len(q), 1)) for k, q in R])
    return dibuja(a[:, :3], a[:, 3:6], a[:, 6:8], F, T, g, e, W, H, k, (x, y, z), cull)
if __name__ == '__main__':
    A = sys.argv[1:]; T = None
    if A[2].endswith('.png'): T = np.asarray(Image.open(A.pop(2)).convert('RGB'))
    R = piezas(A[0], os.environ.get('QUITA', '').split(',')); ims = [pinta(R, T, [float(q) for q in v.split(',')]) for v in A[2:]]; n = 2 if len(ims) > 1 else 1
    im = Image.new('RGB', (1000 * n, 700 * -(-len(ims) // n))); [im.paste(q, (1000 * (i % n), 700 * (i // n))) for i, q in enumerate(ims)]; im.save(A[1], quality=92)
