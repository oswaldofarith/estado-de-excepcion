# La textura del fusil del militar (src/fusil.js): recorta el perfil, llena el fondo blanco con el color del borde y lo deja en 1024 × 340.
# Uso: python3 -I 6-fusil.py fusil-perfil.png salida.webp
import sys
import numpy as np
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGB'); k = im.width / 2000
a = np.asarray(im.crop([round(v * k) for v in (100, 230, 1900, 910)]).resize((1024, 387), Image.LANCZOS)).astype(np.float32) # lo mismo que CAJA en src/fusil.js
fondo = a.min(-1) > 120
m = ~fondo
for _ in range(2): m = m & np.roll(m, 1, 0) & np.roll(m, -1, 0) & np.roll(m, 1, 1) & np.roll(m, -1, 1) # el filo, mezclado con el blanco, tampoco sirve
c, v = np.where(m[..., None], a, 0), m.astype(np.float32)
for _ in range(400): # se extiende hacia afuera lo que hay en el borde
    if v.min() > 0: break
    s = sum(np.roll(c, d, e) for d, e in ((1, 0), (-1, 0), (1, 1), (-1, 1))); n = sum(np.roll((v > 0).astype(np.float32), d, e) for d, e in ((1, 0), (-1, 0), (1, 1), (-1, 1)))
    f = (v == 0) & (n > 0); c = np.where(f[..., None], s / np.maximum(n, 1)[..., None], c); v = np.where(f, 1, v)
o = np.clip((c / 255) ** .86 * 255 * 1.08, 0, 255).astype(np.uint8) # algo más claro: en el juego el negro se come los detalles
Image.fromarray(o).save(sys.argv[2], quality=84, method=6); Image.fromarray(o).save(sys.argv[2].replace('.webp', '.ppm'))
