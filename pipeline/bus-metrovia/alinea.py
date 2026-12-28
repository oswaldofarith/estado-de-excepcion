import sys; sys.path.insert(0,'/tmp/w')
import numpy as np, cv2; from ras import *; from PIL import Image
D=np.load('/tmp/w/o/bus.npz'); P,N,U,I,t=[D[k] for k in 'PNUIt']; t=t.astype(float)
V='/tmp/w/v/'; R='/mnt/project-files/referencias/bus-metrovia/'
lee=lambda f:np.array(Image.open(f).convert('RGB'))
# escalas del modelo: largo 0.9796 <-> 1910 px de lámina (a 2x: 3820)
E=3820/0.9796; ZE=E*0.91; YE=E*(353/355)*(1910/1875)/(1910/1875)
c=(P.min(0)+P.max(0))/2
def render(r,u,W,H,ex,ey,cen):
    r=np.array(r,float);u=np.array(u,float);fw=np.cross(r,u);Q=P-cen
    uv=np.stack([W/2+(Q@r)*ex,H/2-(Q@u)*ey],-1)[I]
    fn=np.cross(P[I[:,1]]-P[I[:,0]],P[I[:,2]]-P[I[:,0]]); 
    yy,xx,tt,w,_=raster(uv,(Q@fw)[I],W,H); o=np.full((H,W,3),255.); o[yy,xx]=bil(t,*(np.einsum('ij,ijk->ik',w,U[I[tt]]).T)); return o.astype('uint8')
arr=lee(R+'arriba.png'); print('arriba',arr.shape)
Image.fromarray(arr).save('/tmp/w/o/arr.png')
views={'der':((1,0,0),(0,1,0),V+'bus-derecha.png',(3966,910),E,E),'izq':((-1,0,0),(0,1,0),V+'bus-izquierda.png',(3966,910),E,E),
 'fre':((0,0,-1),(0,1,0),V+'bus-frente.png',(1284,1365),E*1.5*.91,E*1.5),'atr':((0,0,1),(0,1,0),V+'bus-atras.png',(1284,1368),E*1.5*.91,E*1.5)}
def bbox(a): m=(a.astype(int).sum(-1)<690); m=cv2.morphologyEx(m.astype('uint8'),cv2.MORPH_OPEN,np.ones((5,5))); y,x=np.nonzero(m); return x.min(),x.max(),y.min(),y.max()
for k,(r,u,f,(W,H),ex,ey) in views.items():
    s=lee(f); s=cv2.resize(s,(W,H)); m=render(r,u,W,H,ex,ey,c); print(k,'modelo',bbox(m),'lámina',bbox(s)); Image.fromarray(m).save(f'/tmp/w/o/m-{k}.png')
