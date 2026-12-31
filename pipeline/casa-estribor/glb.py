import json,struct,numpy as np,io
from PIL import Image
def carga(path):
    f=open(path,'rb').read(); n=struct.unpack('<I',f[12:16])[0]; j=json.loads(f[20:20+n]); B=f[28+n:]
    def acc(i):
        a=j['accessors'][i]; bv=j['bufferViews'][a['bufferView']]; o=bv.get('byteOffset',0)+a.get('byteOffset',0)
        dt={5126:np.float32,5123:np.uint16,5125:np.uint32,5121:np.uint8}[a['componentType']]; k={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
        st=bv.get('byteStride') or 0
        if st and st!=k*np.dtype(dt).itemsize:
            return np.stack([np.frombuffer(B,dt,k,o+q*st) for q in range(a['count'])])
        r=np.frombuffer(B,dt,a['count']*k,o); return r.reshape(-1,k) if k>1 else r
    im=[]
    for i in j['images']:
        bv=j['bufferViews'][i['bufferView']]; o=bv.get('byteOffset',0); im.append(Image.open(io.BytesIO(B[o:o+bv['byteLength']])).convert('RGB'))
    P=[];N=[];U=[];F=[];M=[];G=[];off=0;names=[]
    for nd in j['nodes']:
        if 'mesh' not in nd: continue
        gi=len(names); names.append(nd['name'])
        for p in j['meshes'][nd['mesh']]['primitives']:
            v=acc(p['attributes']['POSITION']).astype(np.float64); P.append(v); N.append(acc(p['attributes']['NORMAL']).astype(np.float64) if 'NORMAL' in p['attributes'] else np.zeros_like(v))
            U.append(acc(p['attributes']['TEXCOORD_0']).astype(np.float64) if 'TEXCOORD_0' in p['attributes'] else np.zeros((len(v),2)))
            t=acc(p['indices']).astype(np.int64).reshape(-1,3)+off; F.append(t); M.append(np.full(len(t),p['material'])); G.append(np.full(len(t),gi)); off+=len(v)
    mats=[]
    for m in j['materials']:
        pb=m.get('pbrMetallicRoughness',{}); t=pb.get('baseColorTexture')
        img=j['textures'][t['index']]['source'] if t else -1
        mats.append(dict(name=m['name'],col=pb.get('baseColorFactor',[1,1,1,1]),tex=img,blend=m.get('alphaMode')=='BLEND',emi=m.get('emissiveFactor'),rough=pb.get('roughnessFactor',1),met=pb.get('metallicFactor',1),ext=(t or {}).get('extensions')))
    return dict(P=np.concatenate(P),N=np.concatenate(N),U=np.concatenate(U),F=np.concatenate(F),M=np.concatenate(M),G=np.concatenate(G),names=names,mats=mats,imgs=im,j=j)
