import json,struct,sys,numpy as np
b=open(sys.argv[1],'rb').read();n=struct.unpack('<I',b[12:16])[0];j=json.loads(b[20:20+n]);d=b[28+n:]
print({k:j[k] for k in j if k not in('bufferViews',)})
def acc(i):
    a=j['accessors'][i];v=j['bufferViews'][a['bufferView']];t={5126:'f4',5125:'u4',5123:'u2'}[a['componentType']];c={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
    o=v.get('byteOffset',0)+a.get('byteOffset',0);assert not v.get('byteStride') or v['byteStride']==c*np.dtype(t).itemsize
    return np.frombuffer(d,t,a['count']*c,o).reshape(-1,c)
p=j['meshes'][0]['primitives'][0];A={k:acc(i) for k,i in p['attributes'].items() if k!='TANGENT'};I=acc(p['indices']).reshape(-1,3)
P=A['POSITION'];print(P.shape,I.shape,P.min(0),P.max(0))
np.savez('m.npz',P=P,N=A['NORMAL'],U=A['TEXCOORD_0'],I=I)
for i,im in enumerate(j['images']):
    v=j['bufferViews'][im['bufferView']];o=v.get('byteOffset',0);open(f'img{i}.'+im['mimeType'].split('/')[1],'wb').write(d[o:o+v['byteLength']])
