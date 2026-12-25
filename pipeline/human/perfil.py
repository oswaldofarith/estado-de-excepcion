"""Saca de la hoja de referencia (vistas de frente y de lado) el contorno de la figura, en metros y a la
altura del modelo: para cada altura, los tramos ocupados (brazo, tronco, piernas). Lo usa assemble.py para
que la chaqueta, el jean y las botas tengan el mismo volumen que la hoja.
Uso: python3 perfil.py hoja.jpg  →  hoja_perfil.json"""
import sys, json, numpy as np
from PIL import Image
from scipy import ndimage as nd

def mascara(path):
    im = np.asarray(Image.open(path).convert('RGB')).astype(float) / 255
    mx = im.max(2); mn = im.min(2); sat = (mx - mn) / (mx + 1e-6); lum = im.mean(2)
    fg = ~((sat < 0.08) & (lum > 0.72))
    fg = nd.binary_opening(fg, iterations=1)
    lab, n = nd.label(fg); sz = nd.sum(fg, lab, range(1, n + 1))
    keep = np.zeros_like(fg)
    for i in np.argsort(sz)[::-1][:6]:
        if sz[i] > 100000 * (im.shape[1] / 2576) ** 2: keep |= lab == (i + 1)
    return nd.binary_fill_holes(keep)

def tramos(row):
    c = np.where(row)[0]
    if len(c) == 0: return []
    br = np.where(np.diff(c) > 1)[0]
    return list(zip(np.r_[c[0], c[br + 1]], np.r_[c[br], c[-1]]))

if __name__ == '__main__':
    m = mascara(sys.argv[1]); s = m.shape[1] / 2000
    # recuadros de las vistas en la hoja (a 2000 de ancho)
    boxes = {'front': (80, 540), 'side': (1110, 1370)}
    H = 1.95  # altura del modelo (coronilla a suela), en metros
    out = {'altura': H, 'paso': 0.005}
    for v, (x0, x1) in boxes.items():
        X0, X1 = int(x0 * s), int(x1 * s); sub = m[:, X0:X1]
        rows = np.where(sub.any(1))[0]; top, bot = rows.min(), rows.max(); k = (bot - top) / H
        if v == 'front':
            r = int(top + 0.17 * (bot - top)); cs = np.where(sub[r])[0]; cx = (cs.min() + cs.max()) / 2
        else:
            # de lado: el centro es el de la cadera (a 0,97 m)
            r = int(top + (H - 0.97) * k); cs = np.where(sub[r])[0]; cx = (cs.min() + cs.max()) / 2
        prof = []
        for y in np.arange(0, H + 1e-9, 0.005):
            rr = int(round(top + (H - y) * k))
            t = tramos(sub[rr]) if 0 <= rr < sub.shape[0] else []
            # de frente: z = (cx − u)/k (el lado derecho del personaje queda a la izquierda de la imagen);
            # de lado: x = (u − cx)/k (mira hacia la derecha de la imagen)
            if v == 'front': t = [[round((cx - b) / k, 4), round((cx - a) / k, 4)] for a, b in t]
            else: t = [[round((a - cx) / k, 4), round((b - cx) / k, 4)] for a, b in t]
            prof.append(sorted(t))
        out[v] = prof
    json.dump(out, open('hoja_perfil.json', 'w'), separators=(',', ':'))
    print('ok', len(out['front']))
