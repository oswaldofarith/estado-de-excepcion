# 1) Saca de cada .glb de Tripo su textura de color (con un poco de su sombra de contacto) y la deja en WebP y en PPM.
# Uso: python3 -I 0-texturas.py carpeta-de-los-glb carpeta-de-trabajo [lado]
import sys, os, json, struct, io
import numpy as np
from PIL import Image
src, out = sys.argv[1:3]; lado = int(sys.argv[3]) if len(sys.argv) > 3 else 1024
os.makedirs(out, exist_ok=True)
for f in sorted(os.listdir(src)):
    if not f.endswith('.glb'): continue
    b = open(os.path.join(src, f), 'rb').read(); jl = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20 + jl]); B = b[28 + jl:]
    def img(i):
        v = j['bufferViews'][j['images'][i]['bufferView']]; o = v.get('byteOffset', 0)
        return Image.open(io.BytesIO(B[o:o + v['byteLength']])).convert('RGB')
    m = j['materials'][0]['pbrMetallicRoughness']; T = j['textures']
    c = np.asarray(img(T[m['baseColorTexture']['index']]['source'])).astype(np.float32)
    ao = np.asarray(img(T[m['metallicRoughnessTexture']['index']]['source'])).astype(np.float32)[..., 0:1] / 255
    print(f, 'sombra media', round(float(ao.mean()), 3), 'mín', round(float(ao.min()), 3))
    im = Image.fromarray(np.clip(c * (0.45 + 0.55 * ao), 0, 255).astype(np.uint8)).resize((lado, lado), Image.LANCZOS)
    n = f[:-4].split('-', 1)[1]
    im.save(os.path.join(out, n + '.webp'), quality=82, method=6)
    im.save(os.path.join(out, n + '.ppm'))
    print(n, os.path.getsize(os.path.join(out, n + '.webp')) // 1024, 'KB')
