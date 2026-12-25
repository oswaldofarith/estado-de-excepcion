import sys, numpy as np
from PIL import Image
sys.path.insert(0, '.')
from assemble import assemble
from render import render
from rig import IDX
ref = Image.open(sys.argv[1]).convert('RGB'); s = ref.width / 2000
boxes = {'front': (120, 280, 500, 800), 'q': (590, 280, 960, 800), 'side': (1060, 280, 1440, 800), 'back': (1500, 280, 1900, 800)}
top_y, chin_y = 302, 732   # coronilla y mentón (barba) en la hoja
o = assemble('/tmp/mh'); V, T, C, K = o['V'], o['T'], o['C'], o['K']
Jh = o['d']['Pk'][IDX['head']]
top = V[:, 1].max()
head = (V[:, 1] > Jh[1] - 0.2) & (np.abs(V[:, 2]) < 0.15)
chin = V[head & (V[:, 0] > Jh[0] + 0.04) & (np.abs(V[:, 2]) < 0.02) & (K == 4), 1].min()
cols = []
for view, (x0, y0, x1, y1) in boxes.items():
    crop = ref.crop((int(x0 * s), int(y0 * s), int(x1 * s), int(y1 * s))); w, h = crop.size
    ppm = (chin_y - top_y) * s / (top - chin)
    cy = top - ((y0 + y1) / 2 - top_y) * s / ppm
    render(V, T, C, '/tmp/mh/ch_%s_%s.png' % (view, sys.argv[3] if len(sys.argv) > 3 else 'x'), view, size=(w, h), center=np.array([Jh[0], cy, 0]), height=h / ppm, K=K, UV=o['UV'], tex=o['tex'])
    col = Image.new('RGB', (w, 2 * h)); col.paste(crop, (0, 0)); col.paste(Image.open('/tmp/mh/ch_%s_%s.png' % (view, sys.argv[3] if len(sys.argv) > 3 else 'x')).resize((w, h)), (0, h))
    cols.append(col)
out = Image.new('RGB', (sum(c.width for c in cols), cols[0].height)); x = 0
for c in cols: out.paste(c, (x, 0)); x += c.width
out.thumbnail((2000, 2000)); out.save(sys.argv[2])
