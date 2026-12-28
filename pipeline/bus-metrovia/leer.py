import sys,json,struct,io,numpy as np
from PIL import Image
b=open(sys.argv[1],'rb').read(); jl=struct.unpack_from('<I',b,12)[0]; J=json.loads(b[20:20+jl]); B=b[28+jl:]
def acc(i):
    a=J['accessors'][i]; v=J['bufferViews'][a['bufferView']]; T={5126:'<f4',5125:'<u4',5123:'<u2'}[a['componentType']]; n={'SCALAR':1,'VEC2':2,'VEC3':3}[a['type']]
    o=v.get('byteOffset',0)+a.get('byteOffset',0); st=v.get('byteStride',0) or n*np.dtype(T).itemsize
    r=np.ndarray((a['count'],n),T,B,o,(st,np.dtype(T).itemsize)).copy(); return r[:,0] if n==1 else r
print([ (len(m['primitives'])) for m in J['meshes']],J.get('nodes'))
pr=J['meshes'][0]['primitives'][0]; at=pr['attributes']; P=acc(at['POSITION']);N=acc(at['NORMAL']);U=acc(at['TEXCOORD_0']);I=acc(pr['indices']).reshape(-1,3).astype(int)
m=J['materials'][pr['material']]; im=J['images'][J['textures'][m['pbrMetallicRoughness']['baseColorTexture']['index']]['source']]; v=J['bufferViews'][im['bufferView']]
t=np.array(Image.open(io.BytesIO(B[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']])).convert('RGB'))
print(P.shape,I.shape,t.shape,P.min(0),P.max(0)); np.savez('/tmp/w/o/bus.npz',P=P.astype(float),N=N.astype(float),U=U.astype(float),I=I,t=t)
