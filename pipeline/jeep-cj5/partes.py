# 1) Quita del modelo lo que se hace a mano (llantas, parachoques, parabrisas) y lo que no se ve, y lo aligera.
# uso: W=<dir con m.npz> python3 partes.py <programa aligera> <salida.npz>
import sys,subprocess,tempfile,os,struct,numpy as np
from base import P,F
from medidas import *
from ras import _r,cam
from concurrent.futures import ThreadPoolExecutor
from scipy.sparse import coo_matrix;from scipy.sparse.csgraph import connected_components
AL,OUT=sys.argv[1:3]
_,u,inv=np.unique(np.round(P*5e5).astype(np.int64),axis=0,return_index=True,return_inverse=True);V=P[u];G=inv.ravel()[F]
G=G[(G[:,0]!=G[:,1])&(G[:,1]!=G[:,2])&(G[:,0]!=G[:,2])]
# Tripo deja unos pocos triángulos al revés: en el juego serían agujeros. Se reconocen porque recorren el borde en el mismo sentido que sus vecinos
for _ in range(3):
    e=(G[:,[0,1,2]].astype(np.int64)*len(V)+G[:,[1,2,0]]);r=G[:,[1,2,0]].astype(np.int64)*len(V)+G[:,[0,1,2]];u_,n_=np.unique(e,return_counts=True)
    ig=n_[np.searchsorted(u_,e)]>1;bien=u_[np.searchsorted(u_,r).clip(0,len(u_)-1)]==r;m=((ig&~bien).sum(1)>=2)|((ig&~bien).sum(1)>=1)&(bien.sum(1)==0);print('al revés',m.sum());G[m]=G[m][:,::-1]
def comp(v,g): e=np.concatenate([g[:,:2],g[:,1:]]);return connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(len(v),)*2),False)[1][g[:,0]]
def compacta(v,g): q,i=np.unique(g,return_inverse=True);return v[q],i.reshape(-1,3)
C=V[G].mean(1);x,y,z=C.T;a=np.abs(z);fuera=np.zeros(len(G),bool)
for X in(XF,-XF): fuera|=(np.hypot(x-X,y-.391)<.407)&(a>.535)                  # llantas
fuera|=(x>1.395)&(y<.668)&(y>.455)|(x>1.22)&(a>.52)&(y<.668)&(y>.455)           # parachoques de adelante
fuera|=(x<-1.49)&(y<.662)&(y>.458)                                              # y el de atrás
fuera|=((x>1.28)|(x<-1.48))&(y<.475)                                            # con sus sobras
fuera|=(y>PB['y0'])&(x>-.25)&(x<.3)|(x>.135)&(x<XC)&(y>np.where((x<.195)|(a>.70),np.maximum(YC(z)-.012,1.205),YC(z)-.012))             # el parabrisas con su pie
print('se hace a mano',fuera.sum());K=G[~fuera];b=np.zeros(len(V),bool);b[G[fuera]]=1;c=np.zeros(len(V),bool);c[K]=1;b&=c   # el borde del corte queda derecho, no en dientes
q=b&(V[:,0]<-1.47)&(V[:,1]>.64);V[q,1]=.662;q=b&(np.abs(V[:,0]-XC)<.012)&(V[:,1]>1.1);V[q,0]=XC;q=b&(np.abs(V[:,1]-PB['y0'])<.012)&(V[:,0]<.14);V[q,1]=PB['y0'];G=K
# lo que no se ve desde ningún lado sobra. Va abierto: se mira también desde bien arriba, por encima de las latas
def visibles(V,G):
    n=np.zeros(len(G),bool);Q=V-[0,.85,0];o=np.ones(len(V));z=np.zeros(len(V));T=np.zeros((1,1,3),np.uint8);W,H=3000,1900;k=740;im=np.zeros((H,W,3))
    for e in(-50,-12,6,20,32,45,62,82):
        for a in range(0,360,20 if abs(e)<50 else 45):
            r,u,d=cam(a+e*.3,e);zb=np.full((H,W),-1e9);ids=np.full((H,W),-1,'i4');_r(Q@r*k+W/2,H/2-Q@u*k,Q@d,z,z,G,o,T,im,zb,ids,True);q=np.unique(ids);n[q[q>=0]]=1
    vv=np.zeros(len(V),bool);vv[G[n]]=1
    for _ in range(3): m=vv[G].any(1);vv[G[m]]=1   # con tres vueltas de vecinos, por los que son más chicos que un punto
    return vv[G].any(1)
ve=visibles(V,G);print('se ven',ve.sum(),'de',len(G));G=G[ve]
def pesos(v):
    w=np.ones(len(v));x,y=v[:,0],v[:,1];a=np.abs(v[:,2])
    w[(x<.12)&(x>-1.66)&(a<.66)&(y>.5)]=.55                                   # por dentro: piso, paredes y tablero
    w[(x<-.15)&(x>-.90)&(a>.13)&(a<.66)&(y>.84)]=1.15;w[(x<-1.30)&(x>-1.66)&(a<.61)&(y>1.0)]=.8   # asientos y banca
    w[(y<.64)&(x<1.60)]=.05                                                    # bajos
    for X,Y in XR: w[(np.hypot(x-X,y-Y)<.56)&(a<.735)&(y<.95)]=.05             # guardafangos por dentro
    w[(x>1.25)&(y>.67)]=1.6;w[(x<-1.64)&(y>.67)]=1.3                          # trompa y cola
    w[(x>1.39)&(a<.46)&(y>.70)&(y<1.14)]=2.0;return w
def aligera(k,g,n,w=None,quita=0):
    v,g=compacta(V,g)
    if quita: l=comp(v,g);ar=np.linalg.norm(np.cross(v[g[:,1]]-v[g[:,0]],v[g[:,2]]-v[g[:,0]]),axis=1)/2;s=np.bincount(l,ar);g=g[s[l]>quita];v,g=compacta(v,g)
    w=pesos(v) if w is None else np.full(len(v),float(w))
    with tempfile.TemporaryDirectory() as t:
        with open(t+'/a','wb') as f: f.write(struct.pack('<ii',len(v),len(g)));f.write(v.astype('<f8').tobytes());f.write(w.astype('<f8').tobytes());f.write(g.astype('<i4').tobytes())
        r=subprocess.run([AL,t+'/a',t+'/b',str(n)],capture_output=True,text=True,check=True).stdout;b=open(t+'/b','rb').read()
    q,c=struct.unpack('<ii',b[:8]);print(k,r.strip(),flush=True);return k,np.frombuffer(b,'<f8',q*3,8).reshape(-1,3),np.frombuffer(b,'<i4',c*3,8+q*24).reshape(-1,3)
J=[('body',G,int(os.environ.get('TB',13000)),None,.0006),('far',G,int(os.environ.get('TF',3000)),None,.004)]
with ThreadPoolExecutor(2) as e: res=list(e.map(lambda j:aligera(*j),J))
o={}
for k,v,g in res: o[k+'V']=v;o[k+'F']=g;print(k,len(g),v.min(0).round(3),v.max(0).round(3))
np.savez(OUT,**o)
