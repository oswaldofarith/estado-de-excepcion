# 0) Acomoda las vistas limpias de frente y de atrás sobre el modelo, para que atlas.py saque de ahí el dibujo de la trompa y la cola (salen más
# nítidas que en el dibujo de Tripo). Primero por la silueta y luego punto por punto (flujo óptico contra el modelo visto de frente).
# uso: W=<dir con m.npz y tex0.png> python3 vistas.py <frente.png> <atras.png>   -> W/al-frente.png, W/al-atras.png (1,9 m de ancho)
import sys,os,numpy as np,cv2
from ras import *
from base import P,F,UV,N,W as WD
T=np.asarray(Image.open(WD+'/tex0.png').convert('RGB')).astype(float);E=1000
fondo=lambda a:np.abs(a.astype(int)-np.median(np.r_[a[:20].reshape(-1,3),a[-20:].reshape(-1,3)],0)).max(2)>26
for n,yaw,y0,y1,f in(('frente',0,.15,.95,sys.argv[1]),('atras',180,.20,1.15,sys.argv[2])):
    m=np.asarray(dibuja(P,N,UV,F,T,yaw,0,1900,1700,E,(0,.75,0),True,1,luz=False).convert('RGB'));v=np.asarray(Image.open(f).convert('RGB'));k=1500/v.shape[0]*2;v=cv2.resize(v,None,fx=k,fy=k,interpolation=cv2.INTER_AREA)
    def caja(a,b=fondo):  # ancho del carro a la altura de los faros y alto del techo
        s=b(a);yy=np.nonzero(s.sum(1)>40)[0];xx=np.nonzero(s.sum(0)>40)[0];return xx[0],xx[-1],yy[0],yy[-1]
    a,b=caja(m),caja(v);A=np.array([[(a[1]-a[0])/(b[1]-b[0]),0,0],[0,(a[3]-a[2])/(b[3]-b[2]),0]]);A[0,2]=a[0]-A[0,0]*b[0];A[1,2]=a[2]-A[1,1]*b[2];print(n,a,b,A.round(4).tolist())
    g=lambda q:cv2.GaussianBlur(cv2.cvtColor(q,cv2.COLOR_RGB2GRAY),(0,0),2)
    w=cv2.warpAffine(v,A,(1900,1700),flags=cv2.INTER_AREA,borderValue=(214,217,221))
    for _ in range(2):
        c,B=cv2.findTransformECC(g(m),g(w),np.eye(2,3,dtype=np.float32),cv2.MOTION_AFFINE,(3,200,1e-6),None,5);H=np.vstack([B,[0,0,1]]);A=(np.linalg.inv(H)@np.vstack([A,[0,0,1]]))[:2];w=cv2.warpAffine(v,A,(1900,1700),flags=cv2.INTER_AREA,borderValue=(214,217,221));print('ecc',round(c,4))
    d=cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM);d.setFinestScale(1);fl=cv2.GaussianBlur(d.calc(g(m),g(w),None),(0,0),14);print('flujo',np.percentile(np.hypot(fl[...,0],fl[...,1]),[50,95,99]).round(1))
    yy,xx=np.mgrid[:1700,:1900].astype(np.float32);w=cv2.remap(w,xx+fl[...,0],yy+fl[...,1],cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
    o=w[round((1.6-y1)*E):round((1.6-y0)*E)];Image.fromarray(o).save(WD+'/al-%s.png'%n);Image.fromarray(np.concatenate([o,m[round((1.6-y1)*E):round((1.6-y0)*E)]])).save(WD+'/cmp-%s.png'%n)
