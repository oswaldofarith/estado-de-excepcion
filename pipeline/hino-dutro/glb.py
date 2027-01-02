# Saca la malla y los dibujos del modelo de Tripo. uso: python3 -I glb.py <modelo.glb> <carpeta de trabajo>
import json,struct,io,sys,numpy as np
from PIL import Image
src,out=sys.argv[1:3];B0=open(src,'rb').read();n=struct.unpack('<I',B0[12:16])[0];j=json.loads(B0[20:20+n]);B=B0[28+n:]
Ty={5121:'u1',5123:'<u2',5125:'<u4',5126:'<f4',5122:'<i2',5120:'i1'};K={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
def acc(i):
    a=j['accessors'][i];v=j['bufferViews'][a['bufferView']];dt=np.dtype(Ty[a['componentType']]);k=K[a['type']];st=v.get('byteStride',dt.itemsize*k);o=v.get('byteOffset',0)+a.get('byteOffset',0);r=np.ndarray((a['count'],k),dt,B,o,(st,dt.itemsize)).astype(float)
    return r/np.iinfo(dt).max if a.get('normalized') else r
p=j['meshes'][0]['primitives'][0];A=p['attributes'];print(j['nodes'],[m.get('pbrMetallicRoughness') for m in j['materials']],list(A));P=acc(A['POSITION']);N=acc(A['NORMAL']);UV=acc(A['TEXCOORD_0']);F=acc(p['indices'])[:,0].astype(int).reshape(-1,3)
for i,im in enumerate(j['images']):
    v=j['bufferViews'][im['bufferView']];o=v.get('byteOffset',0);q=Image.open(io.BytesIO(B[o:o+v['byteLength']])).convert('RGB');print(i,q.size);q.save(f'{out}/tex{i}.png',compress_level=1)
print('vértices',len(P),'triángulos',len(F),P.min(0).round(3),P.max(0).round(3));np.savez(f'{out}/crudo.npz',P=P,N=N,UV=UV,F=F)
