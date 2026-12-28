# Último paso en Python: imágenes .webp al juego y las piezas en binario para codificar.mjs
# python3 volcar.py <carpeta public/carros3d>
import numpy as np,json,sys,os;from PIL import Image
O='/tmp/w/o/';D=np.load(O+'piezas.npz');L=np.load(O+'luces.npz');os.makedirs(O+'bin',exist_ok=True);m=json.load(open(O+'meta.json'));q={}
for k in('front','rear','frontL','rearL','wheelF','wheelR','head','tail'):
    S=L if k in('head','tail') else D;P=S[k+'P'];N=S[k+'N'];J=S[k+'J'];lo,hi=P.min(0),P.max(0)
    p=np.zeros((len(P),4),'<u2');p[:,:3]=np.round((P-lo)/(hi-lo+1e-12)*65535);n=np.zeros((len(P),4),'i1');n[:,:3]=np.round(N/(np.linalg.norm(N,axis=1,keepdims=True)+1e-12)*127)
    p.tofile(O+f'bin/{k}.pos');n.tofile(O+f'bin/{k}.nrm');J.astype('<u2').tofile(O+f'bin/{k}.idx');q[k]=dict(nv=len(P),ni=int(J.size),min=[round(float(v),5) for v in lo],max=[round(float(v),5) for v in hi])
    np.round((S[k+'U'] if k+'U' in S else np.zeros((len(P),2))).clip(0,1)*65535).astype('<u2').tofile(O+f'bin/{k}.uv')
json.dump(dict(meta=m,parts=q),open(O+'bin/partes.json','w'))
s=sys.argv[1]+'/';Image.open(O+'atlas.png').save(s+'metrovia.webp',quality=84,method=6);k=np.array(Image.open(O+'mascara.png').resize((1024,1024),Image.BOX));k[...,0]=255 # todo cuenta como «pintura»: así los golpes lo oscurecen (carpaint.js)
Image.fromarray(k).save(s+'metrovia-m.webp',quality=70,method=6)
