# Entre mapas.py y empaca.mjs: pasa los mapas a texto (alturas en cm, volumen a 10 cm) y hace la tira de texturas.
# uso: python3 -I vuelca.py l.pkl mapas.npz mapas.json carpeta_de_las_texturas [nombre de la casa]
import sys, json, pickle
import numpy as np
from PIL import Image
l, mz, sal, pub = sys.argv[1:5]; nom0 = sys.argv[5] if len(sys.argv) > 5 else 'casa_estribor'
m = pickle.load(open(l, 'rb')); z = np.load(mz); LB, LA, V = z['LB'], z['LA'], z['V']
def cm(H, L):
    a = np.round(np.where(L & (H > -5), H, np.nan) * 100).ravel(); i = np.where(np.isnan(a), 0, np.arange(len(a))); np.maximum.accumulate(i, out=i); a = a[i]  # donde no se camina, la de al lado (comprime mejor)
    return np.nan_to_num(a, nan=0).astype(int).tolist()
b = lambda x: ''.join('1' if q else '0' for q in np.asarray(x).ravel())
ny, nz, nx = V.shape; ox, oy, oz = z['o'].tolist() if 'o' in z else (-2, -1, -34); V2 = V.reshape(ny // 2, 2, nz // 2, 2, nx // 2, 2).max((1, 3, 5))
def limpio(v): return v.tolist() if hasattr(v, 'tolist') else [limpio(q) for q in v] if isinstance(v, (tuple, list)) else round(v, 4) if isinstance(v, float) else v
def corto(v): return [corto(q) for q in v] if isinstance(v, list) else round(v, 3) if isinstance(v, float) else v
json.dump(dict(x0=ox, y0=oy, z0=oz, nx=nx, ny=ny // 2, nz=nz, giros=z['giros'].tolist(), piezas=[{k: corto(limpio(v)) for k, v in p.items()} for p in m['piezas']],
    LB=b(LB), LA=b(LA & (z['HA'] > -5)), HB=cm(z['HB'], LB), HA=cm(z['HA'], LA), V=b(V2)), open(sal, 'w'))
for lado, nom in ((512, nom0), (256, nom0 + '-l')):
    t = Image.new('RGB', (lado, lado * len(m['imgs'])))
    for i, im in enumerate(m['imgs']): t.paste(im.convert('RGB').resize((lado, lado), Image.LANCZOS), (0, i * lado))
    t.save(f'{pub}/{nom}.webp', quality=80 if lado == 512 else 78, method=6)
print('texturas', len(m['imgs']), [im.size for im in m['imgs']])
