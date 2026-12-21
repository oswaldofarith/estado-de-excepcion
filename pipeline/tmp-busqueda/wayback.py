# Baja mosaicos de Esri Wayback (las versiones más nuevas) para ver obras recientes. Solo búsqueda.
import json, math, sys, urllib.request, io
from PIL import Image
cfg = json.load(urllib.request.urlopen('https://s3-us-west-2.amazonaws.com/config.maptiles.arcgis.com/waybackconfig.json'))
rels = sorted(cfg.items(), key=lambda kv: kv[1].get('itemTitle', ''), reverse=True)
print([v['itemTitle'] for k, v in rels[:12]])
def tile(lat, lon, z):
    n = 2 ** z; x = (lon + 180) / 360 * n; y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
    return x, y
AREAS = {'hospital': (-2.0830, -79.8230, -2.0960, -79.8060, 18), 'costa': (-2.0710, -79.8360, -2.0800, -79.8260, 18),
         'club': (-2.0620, -79.8200, -2.0745, -79.8050, 17), 'cruce': (-2.0700, -79.8290, -2.0800, -79.8180, 18)}
picks = [rels[0], rels[3], rels[8]]
for rid, v in picks:
    tmpl = v['itemURL'].replace('{level}', '{z}').replace('{row}', '{y}').replace('{col}', '{x}')
    date = v['itemTitle'].split('Wayback ')[-1].replace(')', '').strip()
    for name, (n_, w_, s_, e_, z) in AREAS.items():
        x0, y0 = tile(n_, w_, z); x1, y1 = tile(s_, e_, z)
        X0, Y0, X1, Y1 = int(x0), int(y0), int(x1), int(y1)
        img = Image.new('RGB', ((X1 - X0 + 1) * 256, (Y1 - Y0 + 1) * 256))
        for X in range(X0, X1 + 1):
            for Y in range(Y0, Y1 + 1):
                try:
                    b = urllib.request.urlopen(tmpl.format(z=z, y=Y, x=X), timeout=30).read()
                    img.paste(Image.open(io.BytesIO(b)).convert('RGB'), ((X - X0) * 256, (Y - Y0) * 256))
                except Exception as ex: print('falla', name, X, Y, ex)
        img = img.crop((int((x0 - X0) * 256), int((y0 - Y0) * 256), int((x1 - X0) * 256), int((y1 - Y0) * 256)))
        img.save(f'{name}-{date}.jpg', quality=88); print(name, date, img.size)
