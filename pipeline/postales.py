#!/usr/bin/env python3
"""Postales de Guayaquil para el fondo de las escenas de diálogo de las misiones.

Uso:  python3 pipeline/postales.py <imagen> <id> [foco_x] [foco_y]
  foco_x, foco_y: dónde está lo importante de la postal (0 a 1, por defecto 0.5 0.45);
  el recorte vertical del celular se centra ahí.
Escribe public/postales/<id>.webp (1920x1080, compu) y public/postales/<id>-tel.webp (900x1600, celular).
Después agrega la postal a src/postales.js (y, si quieres, ponla en una misión con postal: '<id>' en src/story.js).
"""
import sys, os
from PIL import Image

def cover(img, w, h, fx, fy):
    W, H = img.size
    s = max(w / W, h / H)
    cw, ch = w / s, h / s
    x = min(max(fx * W - cw / 2, 0), W - cw)
    y = min(max(fy * H - ch / 2, 0), H - ch)
    return img.crop((round(x), round(y), round(x + cw), round(y + ch))).resize((w, h), Image.LANCZOS)

def main():
    if len(sys.argv) < 3:
        print(__doc__); sys.exit(1)
    src, pid = sys.argv[1], sys.argv[2]
    fx = float(sys.argv[3]) if len(sys.argv) > 3 else 0.5
    fy = float(sys.argv[4]) if len(sys.argv) > 4 else 0.45
    out = os.path.join(os.path.dirname(__file__), '..', 'public', 'postales')
    os.makedirs(out, exist_ok=True)
    img = Image.open(src).convert('RGB')
    for name, (w, h), q in ((pid, (1920, 1080), 70), (pid + '-tel', (900, 1600), 70)):
        p = os.path.join(out, name + '.webp')
        cover(img, w, h, fx, fy).save(p, 'WEBP', quality=q, method=6)
        print(p, os.path.getsize(p) // 1024, 'KB')

if __name__ == '__main__':
    main()
