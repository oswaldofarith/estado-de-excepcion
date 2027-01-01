# 1) Separa el modelo en piezas (carrocería, puertas y una rueda), quita lo que no se ve y las aligera.
# uso: W=<dir con m.npz> python3 partes.py <programa aligera> <salida.npz>
import sys,subprocess,tempfile,os,struct,numpy as np
from base import P,F
from medidas import *
from medidas import dist as _dist,dist as dist_
from ras import _r,cam
from concurrent.futures import ThreadPoolExecutor
from scipy.spatial import cKDTree;from scipy.sparse import coo_matrix;from scipy.sparse.csgraph import connected_components
AL,OUT=sys.argv[1:3]
_,u,inv=np.unique(np.round(P*5e5).astype(np.int64),axis=0,return_index=True,return_inverse=True);V_=P[u];G=inv.ravel()[F]
G=G[(G[:,0]!=G[:,1])&(G[:,1]!=G[:,2])&(G[:,0]!=G[:,2])]
# Tripo deja unos pocos triángulos al revés: en el juego serían agujeros. Se reconocen porque recorren el borde en el mismo sentido que sus vecinos
for _ in range(3):
    e=(G[:,[0,1,2]].astype(np.int64)*len(V_)+G[:,[1,2,0]]);r=G[:,[1,2,0]].astype(np.int64)*len(V_)+G[:,[0,1,2]];u_,n_=np.unique(e,return_counts=True)
    ig=n_[np.searchsorted(u_,e)]>1;bien=u_[np.searchsorted(u_,r).clip(0,len(u_)-1)]==r;m=((ig&~bien).sum(1)>=2)|((ig&~bien).sum(1)>=1)&(bien.sum(1)==0);print('al revés',m.sum());G[m]=G[m][:,::-1]
def comp(v,g): e=np.concatenate([g[:,:2],g[:,1:]]);return connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(len(v),)*2),False)[1][g[:,0]]
def compacta(v,g): q,i=np.unique(g,return_inverse=True);return v[q],i.reshape(-1,3)
C=V_[G].mean(1);az=np.abs(C[:,2]);rue=np.zeros(len(G),int)
for i,(x,y) in enumerate(XR): m=(np.hypot(C[:,0]-x,C[:,1]-y)<RR*1.045)&(az>ZR[0])&(az<ZR[1]);rue[m]=1+i*2+(C[m,2]<0)
# la parrilla: Tripo hizo las varillas de bulto, torcidas; el fondo se aplana a su superficie suave y quedan dibujadas
TOC=np.zeros(len(V_),bool);zy=np.c_[np.abs(V_[:,2]),V_[:,1]];k=np.nonzero(V_[:,0]>2.3)[0];d=reja(zy[k]);k,d=k[d>-.004],d[d>-.004];x=V_[k,0]
B=lambda p:np.stack([a*b for a in(np.ones(len(p)),p[:,0]/.9,(p[:,0]/.9)**2,(p[:,0]/.9)**4) for b in(np.ones(len(p)),(p[:,1]-.7)*5)],1);A=B(zy[k]);b=x>np.percentile(x,10)
for _ in range(8): w=np.linalg.lstsq(A[b],x[b],rcond=None)[0];r=x-A@w;b=np.abs(r)<max(.012,1.6*np.median(np.abs(r[b])))
t=(np.abs(r)<.06)&(d>0);V_[k[t],0]-=(r*np.clip(d/.006,0,1))[t];TOC[k[t&(d>.005)]]=1;print('parrilla',t.sum(),'de',(d>0).sum(),'sobran',np.abs(r[b]).mean().round(4))
# lo que no se ve desde ningún lado (la cabina, el forro de adentro) sobra
def visibles(V,G):
    n=np.zeros(len(G),bool);Q=V-[0,.7,0];o=np.ones(len(V));z=np.zeros(len(V));T=np.zeros((1,1,3),np.uint8);W,H=3000,1700;k=600;im=np.zeros((H,W,3))
    for e in(-55,-15,5,22,45,80):
        for a in range(0,360,20 if abs(e)<50 else 60):
            r,u,d=cam(a+e*.3,e);zb=np.full((H,W),-1e9);ids=np.full((H,W),-1,'i4');_r(Q@r*k+W/2,H/2-Q@u*k,Q@d,z,z,G,o,T,im,zb,ids,True);q=np.unique(ids);n[q[q>=0]]=1
    vv=np.zeros(len(V),bool);vv[G[n]]=1
    for _ in range(3): m=vv[G].any(1);vv[G[m]]=1   # con tres vueltas de vecinos, por los que son más chicos que un punto
    return vv[G].any(1)
cu=np.nonzero(rue==0)[0];ve=visibles(V_,G[cu]);print('se ven',ve.sum(),'de',len(cu));q=np.ones(len(G),bool);q[cu[~ve]]=0;G,rue=G[q],rue[q]
C=V_[G].mean(1);az=np.abs(C[:,2]);dist=lambda p:_dist(p,LIN);sk=piel_z(C[:,1])
espejo=(C[:,0]>.50)&(C[:,0]<.73)&(C[:,1]>.955)&(C[:,1]<1.15)
es_p=(rue==0)&(az>sk-.10)&((az<sk+.085)|espejo)&(C[:,0]>-.42)&(C[:,0]<1.05)&(C[:,1]>.27)&(C[:,1]<1.42)
pz=np.zeros(len(G),int) # 0 carrocería, 1 puerta der, 2 puerta izq
vs=np.unique(G[es_p]);DV=np.full(len(V_),-9.);DV[vs]=dist(V_[vs][:,:2]);DV[np.abs(DV)<1e-5]=1e-5
gi=np.nonzero(es_p)[0];sg=(DV[G[gi]]>0).sum(1);lado=1+(C[gi,2]<0);pz[gi[sg==3]]=lado[sg==3]
esp_=espejo&(rue==0)&(az>sk+.02);  # el espejo entero va con la puerta
pz[esp_]=1+(C[esp_,2]<0)
cr=gi[(sg>0)&(sg<3)&~esp_[gi]];nV=[];nG=[];nP=[];base=len(V_);memo={}
def punto(a,b):
    k=(min(a,b),max(a,b))
    if k not in memo: t=DV[k[0]]/(DV[k[0]]-DV[k[1]]);memo[k]=base+len(nV);nV.append(V_[k[0]]+(V_[k[1]]-V_[k[0]])*t)
    return memo[k]
for f in cr:
    t=list(G[f]);s=[DV[i]>0 for i in t];k=next(i for i in range(3) if s[i]!=s[(i+1)%3] and s[i]!=s[(i+2)%3]);a,b,c=t[k],t[(k+1)%3],t[(k+2)%3];p,q=punto(a,b),punto(a,c);l=1+(C[f,2]<0)
    nG+=[(a,p,q),(p,b,c),(p,c,q)];nP+=[l if s[k] else 0]+[0 if s[k] else l]*2
q=np.ones(len(G),bool);q[cr]=0
V=np.concatenate([V_,np.array(nV)]);G=np.concatenate([G[q],np.array(nG)]);pz=np.concatenate([pz[q],nP]);rue=np.concatenate([rue[q],np.zeros(len(nG),int)])
# pedacitos sueltos de la carrocería que quedaron dentro de la puerta se van con ella, si están en la piel
b=np.nonzero((pz==0)&(rue==0))[0];l=comp(V,G[b]);n=np.bincount(l);c=V[G[b]].mean(1);D_=dist(c[:,:2]);mal=np.bincount(l,(D_>-.004)&(np.abs(c[:,2])>piel_z(c[:,1])-.06)&(np.abs(c[:,2])<piel_z(c[:,1])+.012))/np.maximum(n,1);m=(mal[l]>.9)&(n[l]<20000);pz[b[m]]=1+(c[m,2]<0);print('pedacitos a la puerta',m.sum())
C=V[G].mean(1);az=np.abs(C[:,2])
_toc=cKDTree(V_[TOC]);TOCV=lambda v:_toc.query(v,distance_upper_bound=1e-6)[0]<1e-5
def pesos(v):
    w=np.ones(len(v));a=np.abs(v[:,2]);x,y=v[:,0],v[:,1]
    w[(y<.27)&(a<.84)]=.05                                                              # bajos
    for X,Y in XR: w[(np.hypot(x-X,y-Y)<.42)&(a<.90)&(y<.69)]=.06                       # guardafangos por dentro
    fr=(x>2.2)|(x<-2.35);w[fr&(y>.28)]=1.6                                              # trompa y cola
    q=np.c_[a,y];w[(x>2.3)&(farol(q)<.006)]=6;w[(x<-2.4)&(np.min([np.hypot(*(q-c).T) for c in LUCES],0)<.075)]=3   # faros y luces
    w[(a>.86)&(y>.955)&(y<1.15)&(x>.5)&(x<.73)]=1.6;w[TOCV(v)]=.15                        # espejos y parrilla
    return w
    return w
def aligera(k,g,n,w=None,quita=0):
    v,g=compacta(V,g)
    if quita: l=comp(v,g);ar=np.linalg.norm(np.cross(v[g[:,1]]-v[g[:,0]],v[g[:,2]]-v[g[:,0]]),axis=1)/2;s=np.bincount(l,ar);g=g[s[l]>quita];v,g=compacta(v,g)
    w=pesos(v) if w is None else np.full(len(v),float(w))
    with tempfile.TemporaryDirectory() as t:
        with open(t+'/a','wb') as f: f.write(struct.pack('<ii',len(v),len(g)));f.write(v.astype('<f8').tobytes());f.write(w.astype('<f8').tobytes());f.write(g.astype('<i4').tobytes())
        r=subprocess.run([AL,t+'/a',t+'/b',str(n)],capture_output=True,text=True,check=True).stdout;b=open(t+'/b','rb').read()
    a,c=struct.unpack('<ii',b[:8]);print(k,r.strip(),flush=True);return k,np.frombuffer(b,'<f8',a*3,8).reshape(-1,3),np.frombuffer(b,'<i4',c*3,8+a*24).reshape(-1,3)
tb,td,tf=(16400,1000,3700)
J=[('body',G[(rue==0)&(pz==0)],int(os.environ.get('TB',tb)),None,.0004),('doorR',G[pz==1],td,1,.0005),('doorL',G[pz==2],td,1,.0005),('far',G[rue==0],tf,None,.004)]
with ThreadPoolExecutor(4) as e: res=list(e.map(lambda j:aligera(*j),J))
o={}
for k,v,g in res:
    o[k+'V']=v;o[k+'F']=g;print(k,len(g),v.min(0).round(3),v.max(0).round(3))
# la rueda: el perfil torneado, con el centro tapado
n=32;t=np.arange(n)*2*np.pi/n;v=np.concatenate([np.c_[r*np.cos(t),r*np.sin(t),np.full(n,z)] for r,z in PERFIL]);i=np.concatenate([np.stack([a*n+np.arange(n),a*n+(np.arange(n)+1)%n],1) for a in range(len(PERFIL)-1)])
g=np.concatenate([np.c_[i[:,0],i[:,0]+n,i[:,1]+n],np.c_[i[:,0],i[:,1]+n,i[:,1]],[(0,j,j+1) for j in range(1,n-1)]]);o['wheelV'],o['wheelF']=v-[0,0,CZ],g
f=np.cross(v[g[:,1]]-v[g[:,0]],v[g[:,2]]-v[g[:,0]]);c=v[g].mean(1);e=(np.abs(f[:,2])>.5*np.linalg.norm(f,axis=1))&(c[:,2]>.85);print('rueda',len(g),'mal puestos',(f[e,2]<0).sum())
np.savez(OUT,**o)
