# La puerta del conductor vista de costado, para la hoja que se abre al subir (src/puerta.js): color de la textura (lineal)
# y cuánto es pintura, en una cuadrícula. La agrega a meta.json.  python3 puerta.py <dir del cabezal> <textura.webp> <máscara.webp>
import base64,json,sys
import numpy as np
from PIL import Image
d,tx,mk=sys.argv[1:4]
CAB=dict(hx=1.95,len=.8,y0=1.28,y1=2.64);X0,X1,Y0,Y1=1.13,1.99,1.24,2.68;NX,NY=24,36
P=json.load(open(d+'/partes.json'))['body'];v,u,f=(np.array(P[k]) for k in 'PUF')
S=100;W,H=round((X1-X0)*S),round((Y1-Y0)*S);z=np.full((H,W),9.);UV=np.zeros((H,W,2))
for t in f:
    p=v[t]
    if p[:,2].min()>-.75 or p[:,2].min()<-1: continue  # sin el espejo ni el escape
    q=np.c_[(p[:,0]-X0)*S,(p[:,1]-Y0)*S];a=np.maximum(np.floor(q.min(0)).astype(int),0);b=np.minimum(np.ceil(q.max(0)).astype(int)+1,[W,H])
    if (b<=a).any(): continue
    X,Y=np.meshgrid(np.arange(a[0],b[0])+.5,np.arange(a[1],b[1])+.5)
    e=(q[1,1]-q[2,1])*(q[0,0]-q[2,0])+(q[2,0]-q[1,0])*(q[0,1]-q[2,1])
    if abs(e)<1e-9: continue
    A=((q[1,1]-q[2,1])*(X-q[2,0])+(q[2,0]-q[1,0])*(Y-q[2,1]))/e;B=((q[2,1]-q[0,1])*(X-q[2,0])+(q[0,0]-q[2,0])*(Y-q[2,1]))/e;C=1-A-B
    zz=A*p[0,2]+B*p[1,2]+C*p[2,2];s=z[a[1]:b[1],a[0]:b[0]];m=(A>=-1e-6)&(B>=-1e-6)&(C>=-1e-6)&(zz<s);s[m]=zz[m]
    UV[a[1]:b[1],a[0]:b[0]][m]=(A[...,None]*u[t[0]]+B[...,None]*u[t[1]]+C[...,None]*u[t[2]])[m]
def lee(n,lin):
    im=np.array(Image.open(n).convert('RGB'),float)/255
    if lin: im=np.where(im<=.04045,im/12.92,((im+.055)/1.055)**2.4)
    h,w=im.shape[:2];return im[np.clip((UV[...,1]*h).astype(int),0,h-1),np.clip((UV[...,0]*w).astype(int),0,w-1)]
c=np.dstack([lee(tx,True),lee(mk,False)[...,:1]]);hay=z<8;o=np.zeros((NY,NX,4))
for j in range(NY):
    for i in range(NX):
        s=np.s_[j*H//NY:(j+1)*H//NY,i*W//NX:(i+1)*W//NX];m=hay[s];o[j,i]=c[s][m].mean(0) if m.any() else [.05,.05,.05,0]
m=json.load(open(d+'/meta.json'));m['puerta']=dict(cab=CAB,x=[X0,X1],y=[Y0,Y1],z=round(float(np.median(z[hay])),3),n=[NX,NY],c=base64.b64encode(np.clip(np.round(o*255),0,255).astype(np.uint8).tobytes()).decode())
json.dump(m,open(d+'/meta.json','w'));print('puerta z',m['puerta']['z'],'lleno',round(hay.mean(),2))
