# 3) El terno sale de Tripo más oscuro que en la hoja, y con la luz del juego se veía negro: se aclara la tela (con sus zonas ya hechas) y se imprime su luz media, que va en TELA (peatonropa.js).
# Uso: python3 -I 3-terno.py carpeta-de-trabajo carpeta-de-las-zonas salida.webp [cuánto]
import sys, os
import numpy as np
from PIL import Image
tex, zonas, sale = sys.argv[1:4]; k = float(sys.argv[4]) if len(sys.argv) > 4 else 2.2; id = 'joven-terno'
c = np.asarray(Image.open(os.path.join(tex, id + '.ppm')).convert('RGB')).astype(np.float64) / 255
z = np.asarray(Image.open(os.path.join(zonas, id + '-zonas.webp')).convert('RGB'))[:512]; m = np.asarray(Image.fromarray(np.maximum(z[..., 1], z[..., 2])).resize((1024, 1024), Image.BILINEAR)).astype(np.float64)[..., None] / 255
lin = np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); lin = lin * (1 + (k - 1) * m); L = lin @ np.array([.2126, .7152, .0722])
o = np.where(lin <= .0031308, lin * 12.92, 1.055 * np.maximum(lin, 1e-9) ** (1 / 2.4) - .055)
Image.fromarray((np.clip(o, 0, 1) * 255).round().astype(np.uint8)).save(sale, quality=82, method=6)
print('luz', round(float(np.median(L[m[..., 0] > .9])), 3), os.path.getsize(sale) // 1024, 'KB')
