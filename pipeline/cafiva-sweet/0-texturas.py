# 0) saca las texturas del GLB (img0.jpeg…) y la de color sin comprimir (col.ppm)
import json,struct,sys,numpy as np
def load(p):
    b=open(p,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); o=20+n; m=struct.unpack('<I',b[o:o+4])[0]; return j,b[o+8:o+8+m]
def acc(j,d,i):
    a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]; t={5126:'f4',5125:'u4',5123:'u2',5121:'u1'}[a['componentType']]; c={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
    o=v.get('byteOffset',0)+a.get('byteOffset',0); assert not v.get('byteStride') or v['byteStride']==c*np.dtype(t).itemsize
    return np.frombuffer(d,t,a['count']*c,o).reshape(-1,c)
if __name__=='__main__':
    j,d=load(sys.argv[1]); print(json.dumps({k:j[k] for k in j if k!='bufferViews'})[:2500])
    pr=j['meshes'][0]['primitives'][0]; P=acc(j,d,pr['attributes']['POSITION']); print(P.min(0),P.max(0))
    for i,im in enumerate(j['images']):
        v=j['bufferViews'][im['bufferView']]; open(f'img{i}.'+im['mimeType'].split('/')[1],'wb').write(d[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']])
    from PIL import Image; Image.open('img0.jpeg').convert('RGB').save('col.ppm')
