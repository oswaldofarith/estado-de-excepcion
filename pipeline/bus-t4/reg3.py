import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter,median_filter,map_coordinates
import os
W=os.environ.get('W','w');V=os.environ['VISTAS']+'/bus-t4-'
# (malla px) -> (lamina px) inicial: a*x+b
B={'derecha':((50,1364,53,399),(16,3386,21,896)),'izquierda':((35,1349,53,399),(23,3347,20,894)),
   'frente':((77,322,64,370),(125,990,27,1072)),'atras':((575-500,828-500,53,399),(105,985,17,1190))}
E3=np.array([1.,1,1])
def dp(C,lam):  # C[i,j] costo, desplazamientos j; suaviza
    n,m=C.shape;J=np.arange(m);pen=lam*np.abs(J[:,None]-J[None]);D=C[0].copy();bk=[]
    for i in range(1,n):
        t=D[None]+pen;k=t.argmin(1);bk.append(k);D=t[J,k]+C[i]
    r=[D.argmin()]
    for k in bk[::-1]: r.append(k[r[-1]])
    return np.array(r[::-1])
out={}
for n,(m,s) in B.items():
    o=np.asarray(Image.open(f'{W}/o-{n}.png').convert('RGB')).astype(float);o=gaussian_filter(median_filter(o,(3,3,1)),(1.2,1.2,0));h,w=o.shape[:2]
    im=np.asarray(Image.open(V+n+'.png').convert('RGB')).astype(float);im=gaussian_filter(im,(2,2,0))
    lado=w>1000
    X=np.arange(w);Y=np.arange(h);mx=(X-m[0])*(s[1]-s[0])/(m[1]-m[0])+s[0];my=(Y-m[2])*(s[3]-s[2])/(m[3]-m[2])+s[2]
    kx=(s[1]-s[0])/(m[1]-m[0]);ky=(s[3]-s[2])/(m[3]-m[2])
    rng=(60,1340,66,372) if lado else (80,320,62,385)
    def muestra(mx,my,x,y):
        yy,xx=np.meshgrid(my[y],mx[x],indexing='ij');return np.stack([map_coordinates(im[...,c],[yy,xx],order=1,mode='constant',cval=232) for c in range(3)],-1)
    R=16
    for it in range(3):
        for eje in ('y','x','y','x') if not lado else ('y','x'):
            x=np.arange(rng[0],rng[1]);y=np.arange(rng[2],rng[3]);A=o[y][:,x];C=[]
            for d in range(-R,R+1):
                q=muestra(mx+(d*kx if eje=='x' else 0),my+(d*ky if eje=='y' else 0),x,y);e=np.minimum(np.abs(A-q).mean(-1),60)
                C.append(e.mean(0 if eje=='x' else 1))
            C=np.array(C).T; z=x if eje=='x' else y; win=30 if lado else 16
            C=np.apply_along_axis(lambda v:np.convolve(np.pad(v,win,mode='edge'),np.ones(2*win+1)/(2*win+1),'valid'),0,C)
            st=6;j=dp(C[::st],.35)-R
            dd=np.convolve(np.pad(np.interp(np.arange(len(z)),np.arange(0,len(z),st),j),8,mode='edge'),np.ones(17)/17,'valid')
            full=np.interp(X if eje=='x' else Y,z,dd)
            if eje=='x': mx=mx+full*kx
            else: my=my+full*ky
            print(n,it,eje,'costo',round(C[:,R].mean(),2),'->',round(C.min(1).mean(),2),'mov',np.round(dd[::max(1,len(dd)//12)],1))
    out[n+'_mx']=mx;out[n+'_my']=my;out[n+'_r']=np.array(rng)
    q=muestra(mx,my,X,Y);Image.fromarray(np.vstack([o,q,(o+q)/2]).astype(np.uint8)).save(f'{W}/c-{n}.png')
np.savez(W+'/reg.npz',**out)
