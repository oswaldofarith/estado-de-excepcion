import json,struct,io,numpy as np
from PIL import Image
b=open('glb/casa.glb','rb').read();n=struct.unpack('<I',b[12:16])[0];j=json.loads(b[20:20+n]);B=b[28+n:]
print({k:(len(v) if isinstance(v,list) else v) for k,v in j.items()});print(j['nodes'][:3],j['materials'])
def acc(i):
    a=j['accessors'][i];v=j['bufferViews'][a['bufferView']];c={5126:'<f4',5125:'<u4',5123:'<u2'}[a['componentType']];k={'SCALAR':1,'VEC2':2,'VEC3':3}[a['type']]
    o=v.get('byteOffset',0)+a.get('byteOffset',0);assert v.get('byteStride') in(None,k*np.dtype(c).itemsize);return np.frombuffer(B,c,a['count']*k,o).reshape(-1,k) if k>1 else np.frombuffer(B,c,a['count'],o)
p=j['meshes'][0]['primitives'];print(len(p),p[0])
A=p[0]['attributes'];P=acc(A['POSITION']);N=acc(A['NORMAL']);UV=acc(A['TEXCOORD_0']);F=acc(p[0]['indices']).reshape(-1,3).astype('i4')
print(P.shape,F.shape,P.min(0),P.max(0),UV.min(0),UV.max(0))
np.savez('m.npz',P=P,N=N,UV=UV,F=F)
for i,im in enumerate(j['images']):
    v=j['bufferViews'][im['bufferView']];q=Image.open(io.BytesIO(B[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']]));print(i,q.size);q.convert('RGB').save(f'tex{i}.png')
