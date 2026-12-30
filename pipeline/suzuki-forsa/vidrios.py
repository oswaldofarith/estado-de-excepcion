# Tripo dejó sin vidrio las ventanas del original (son huecos con la cabina adentro). Aquí se les pone uno, oscuro, con lo que se alcanza
# a ver de los asientos, y se guarda en vid.npz y tex0b.png; base.py los suma solo.   uso: W=<trabajo> CARRO=original python3 vidrios.py
import os,sys,numpy as np
os.environ['SIN_VIDRIO']='1'
from base import P,N,F,UV,W;from medidas import *;from ras import *
from scipy.spatial import Delaunay
from PIL import ImageFilter
T=np.asarray(Image.open(W+'/tex0.png').convert('RGB'));H0=len(T);K=1500;ALTO=1344;tira=np.zeros((ALTO,T.shape[1],3),np.uint8)
def lamina(yaw,x0,x1,y0,y1,fila,top,bot,k=K):
    w,h=int((x1-x0)*k),int((y1-y0)*k);r,u,d=cam(yaw,0);im=np.asarray(dibuja(P,N,UV,F,T,yaw,0,w,h,k,r*(x0+x1)/2+u*(y0+y1)/2,True,luz=False,bg=(255,0,255))).astype(float)
    v=im.max(2);s=Image.fromarray(((v<58)*255).astype(np.uint8)).filter(ImageFilter.MedianFilter(9)).filter(ImageFilter.GaussianBlur(3));s=np.asarray(s)[...,None]/255.
    y=y1-(np.arange(h)+.5)/k;q=np.interp(y,[y0,(y0+y1)/2-.004,(y0+y1)/2+.004,y1],[bot,bot+6,top-8,top])[:,None,None]*np.array([.97,1.02,1.03]);c=q*(1-s)+np.array([21,22,23])*s
    tira[fila:fila+h,:w]=c.clip(0,255);return lambda a,b:np.stack([(a-x0)*k/T.shape[1],(H0+fila+(y1-b)*k)/(H0+ALTO)],1)
lado=lamina(90,-1.38,.60,.84,1.28,0,70,44);atras=lamina(180,-.62,.62,.90,1.28,680,66,42)
def malla(L,paso=.014):
    q=np.roll(L,-1,0);b=np.concatenate([a+(c-a)*np.linspace(0,1,max(1,int(np.ceil(np.hypot(*(c-a))/paso))),endpoint=False)[:,None] for a,c in zip(L,q)]);g=np.stack(np.meshgrid(*[np.arange(L[:,i].min(),L[:,i].max(),paso) for i in(0,1)]),-1).reshape(-1,2);g=np.concatenate([b,g[dist(g,L)>paso*.5]]);t=Delaunay(g).simplices;return g,t[dist(g[t].mean(1),L)>1e-4]
def ajusta(a,b,h):  # superficie suave que pasa por el marco
    f=lambda a,b:np.c_[np.ones(len(a)),a,b,a*a,a*b,b*b];k=np.ones(len(a),bool)
    for _ in range(12): x=np.linalg.lstsq(f(a[k],b[k]),h[k],rcond=None)[0];r=h-f(a,b)@x;k=np.abs(r)<max(.006,2*np.median(np.abs(r[k])))
    print('marco',k.sum(),'de',len(k),'desvío',r[k].std().round(4));return lambda a,b:f(a,b)@x
sal=[];X,Y,Z=P.T;ya=0
for s in(1,-1):
    for L in VENT:
        m=(Z*s>.45)&(N[:,2]*s>.5)&(X>L[:,0].min()-.06)&(X<L[:,0].max()+.06)&(Y>L[:,1].min()-.03)&(Y<L[:,1].max()+.03);q=np.nonzero(m)[0];d=dist(P[q][:,:2],L);q=q[(d<0)&(d>-.035)&(np.abs(Z[q])<piel_z(Y[q])+.02)&~((X[q]>.33)&(Y[q]<1.0))]
        g,t=malla(L);z=ajusta(X[q],Y[q],np.abs(Z[q]))(g[:,0],g[:,1])-.012;v=np.c_[g,z*s];uv=lado(g[:,0],g[:,1]);sal.append((v,t,uv,np.array([0,0,s])))
L=np.concatenate([LUNETA[1:-1],[(0,LUNETA[-1][1])],LUNETA[1:-1][::-1]*[-1,1],[(0,LUNETA[0][1])]])
m=np.nonzero((X<-1.15)&(N[:,0]<-.2)&(Y>.88)&(Y<1.29)&(np.abs(Z)<.66))[0];d=dist(P[m][:,[2,1]],L);m=m[(d<0)&(d>-.03)];g,t=malla(L);x=ajusta(Z[m],Y[m],X[m])(g[:,0],g[:,1])+.012;sal.append((np.c_[x,g[:,1],g[:,0]],t,atras(g[:,0],g[:,1]),np.array([-1,0,0])))
VP,VN,VF,VU=[],[],[],[]
for v,t,uv,d in sal:
    n=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]]);f=n@d<0;t=t.copy();t[f]=t[f][:,::-1];n[f]*=-1;vn=np.zeros_like(v);[np.add.at(vn,t[:,i],n) for i in range(3)];vn/=np.linalg.norm(vn,axis=1,keepdims=True)+1e-12;VP.append(v);VN.append(vn);VF.append(t+ya);VU.append(uv);ya+=len(v)
np.savez(W+'/vid.npz',P=np.concatenate(VP),N=np.concatenate(VN),F=np.concatenate(VF),UV=np.concatenate(VU),esc=H0/(H0+ALTO));Image.fromarray(np.concatenate([T,tira])).save(W+'/tex0b.png');Image.fromarray(tira).save(W+'/tira.png');print('vidrios',ya)
