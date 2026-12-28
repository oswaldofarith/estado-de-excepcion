# 0) del glb de Tripo a archivos sueltos en unidades del juego (alto 1.926, pies en y = 0, mira hacia +x)
# Uso: python3 0-prepara.py modelo.glb carpeta   → pos.f32 nor.f32 uv.f32 idx.u32 img0.jpeg (color) img1 (ORM) img2 (normales) col.ppm
import sys, json, struct, numpy as np
from PIL import Image
import io
src, out = sys.argv[1], sys.argv[2]
b = open(src, 'rb').read()
jl = struct.unpack_from('<I', b, 12)[0]; J = json.loads(b[20:20 + jl]); B = b[28 + jl:]
CT = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5122: np.int16, 5121: np.uint8, 5120: np.int8}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
def get(i):
    a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; T = np.dtype(CT[a['componentType']]); n = NC[a['type']]
    o = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride', n * T.itemsize)
    raw = np.frombuffer(B, np.uint8, count=st * (a['count'] - 1) + n * T.itemsize, offset=o)
    rows = np.lib.stride_tricks.as_strided(raw, (a['count'], n * T.itemsize), (st, 1)).copy()
    x = rows.view(T).reshape(a['count'], n).astype(np.float64)
    if a.get('normalized'): x /= {np.int8: 127, np.uint8: 255, np.int16: 32767, np.uint16: 65535}[T.type]
    return x
nd = [n for n in J['nodes'] if 'mesh' in n][0]
p = J['meshes'][nd['mesh']]['primitives'][0]
P = get(p['attributes']['POSITION']); N = get(p['attributes']['NORMAL']); U = get(p['attributes']['TEXCOORD_0']); I = get(p['indices']).astype(np.uint32)
# transformación del nodo (escala y traslado que pone KHR_mesh_quantization)
if 'scale' in nd: P = P * np.array(nd['scale'])
if 'translation' in nd: P = P + np.array(nd['translation'])
N /= np.linalg.norm(N, axis=1, keepdims=True)
P = P / (P[:, 1].max() - P[:, 1].min())  # alto 1
P[:, 1] -= (P[:, 1].max() + P[:, 1].min()) / 2
S = 1.926
G = P * S; G[:, 1] += S / 2
G.astype(np.float32).tofile(out + '/pos.f32'); N.astype(np.float32).tofile(out + '/nor.f32'); U.astype(np.float32).tofile(out + '/uv.f32'); I.tofile(out + '/idx.u32')
for k, im in enumerate(J['images']):
    v = J['bufferViews'][im['bufferView']]; d = B[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
    ext = 'png' if d[:4] == b'\x89PNG' else 'jpeg'; open(f'{out}/img{k}.{ext}', 'wb').write(d)
mt = J['materials'][0]['pbrMetallicRoughness']; ci = J['textures'][mt['baseColorTexture']['index']]['source']
col = np.asarray(Image.open(io.BytesIO(B[J['bufferViews'][J['images'][ci]['bufferView']]['byteOffset']:][:J['bufferViews'][J['images'][ci]['bufferView']]['byteLength']])).convert('RGB').resize((2048, 2048)))
open(out + '/col.ppm', 'wb').write(b'P6\n2048 2048\n255\n' + col.tobytes())
print('vértices', len(P), 'triángulos', len(I) // 3)
