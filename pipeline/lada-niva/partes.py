# 1) Separa el modelo en piezas (carrocería, puertas y una rueda), quita lo que no se ve y las aligera.
# uso: W=<dir con m.npz> python3 partes.py <programa aligera> <salida.npz>
import sys,subprocess,tempfile,os,struct,numpy as np
from base import P,F
from medidas import *
from medidas import dist as _dist
from ras import _r,cam
from concurrent.futures import ThreadPoolExecutor
from scipy.sparse import coo_matrix;from scipy.sparse.csgraph import connected_components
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
for i,(x,y) in enumerate(XR): m=(np.hypot(C[:,0]-x,C[:,1]-y)<RR*1.03)&(az>ZR[0])&(az<ZR[1]);rue[m]=1+i*2+(C[m,2]<0)
# la parrilla: fuera la de Tripo, entra la tapa lisa
w_,y0,y1=PARRI;c=V_[G].mean(1);m=(rue==0)&(c[:,0]>1.60)&(c[:,0]<1.745)&(np.abs(c[:,2])<w_)&(c[:,1]>y0)&(c[:,1]<y1);print('parrilla de Tripo',m.sum());G,rue=G[~m],rue[~m]
nz,ny=22,6;zz,yy=np.meshgrid(np.linspace(-w_-.006,w_+.006,nz),np.linspace(y0-.006,y1+.006,ny));v=np.c_[parri_x(zz.ravel(),yy.ravel()),yy.ravel(),zz.ravel()];i=(np.arange(ny-1)[:,None]*nz+np.arange(nz-1)).ravel()
TAPA=np.concatenate([np.c_[i,i+nz,i+1],np.c_[i+1,i+nz,i+nz+1]]);n=np.cross(v[TAPA[:,1]]-v[TAPA[:,0]],v[TAPA[:,2]]-v[TAPA[:,0]])[:,0]<0;TAPA[n]=TAPA[n][:,::-1];G=np.concatenate([G,TAPA+len(V_)]);V_=np.concatenate([V_,v]);rue=np.concatenate([rue,np.zeros(len(TAPA),int)])
# lo que no se ve desde ningún lado (la cabina, el forro de adentro) sobra
def visibles(V,G):
    n=np.zeros(len(G),bool);Q=V-[0,.8,0];o=np.ones(len(V));z=np.zeros(len(V));T=np.zeros((1,1,3),np.uint8);W,H=3000,1900;k=720;im=np.zeros((H,W,3))
    for e in(-55,-15,5,22,45,80):
        for a in range(0,360,20 if abs(e)<50 else 60):
            r,u,d=cam(a+e*.3,e);zb=np.full((H,W),-1e9);ids=np.full((H,W),-1,'i4');_r(Q@r*k+W/2,H/2-Q@u*k,Q@d,z,z,G,o,T,im,zb,ids,True);q=np.unique(ids);n[q[q>=0]]=1
    vv=np.zeros(len(V),bool);vv[G[n]]=1
    for _ in range(3): m=vv[G].any(1);vv[G[m]]=1   # con tres vueltas de vecinos, por los que son más chicos que un punto
    return vv[G].any(1)
cu=np.nonzero(rue==0)[0];ve=visibles(V_,G[cu]);print('se ven',ve.sum(),'de',len(cu));q=np.ones(len(G),bool);q[cu[~ve]]=0;G,rue=G[q],rue[q]
C=V_[G].mean(1);az=np.abs(C[:,2]);dist=lambda p:_dist(p,LIN);sk=piel_z(C[:,1])
espejo=(C[:,0]>.28)&(C[:,0]<.60)&(C[:,1]>.99)&(C[:,1]<1.24)
es_p=(rue==0)&(az>sk-.085)&((az<sk+.030)|espejo)&(C[:,0]>-.62)&(C[:,0]<.64)&(C[:,1]>.38)&(C[:,1]<1.62)
pz=np.zeros(len(G),int) # 0 carrocería, 1 puerta der, 2 puerta izq
vs=np.unique(G[es_p]);DV=np.full(len(V_),-9.);DV[vs]=dist(V_[vs][:,:2]);DV[np.abs(DV)<1e-5]=1e-5
gi=np.nonzero(es_p)[0];sg=(DV[G[gi]]>0).sum(1);lado=1+(C[gi,2]<0);pz[gi[sg==3]]=lado[sg==3]
esp_=espejo&(rue==0)&(az>sk+.02)&(C[:,0]<.53);  # el espejo entero va con la puerta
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
def pesos(v):
    w=np.ones(len(v));a=np.abs(v[:,2]);x,y=v[:,0],v[:,1]
    w[(y<.43)&(a<.68)]=.05                                                              # bajos
    for X,Y in XR: w[(np.hypot(x-X,y-Y)<.45)&(a<.74)]=.06                               # guardafangos por dentro
    fr=(x>1.42)|(x<-1.35);w[fr&(y>.40)]=1.5;# trompa y cola
    w[(x>1.45)&(a>.43)&(y>.63)&(y<.97)]=2.4;w[(x>.4)&(x<1.6)&(y>.98)&(a<.74)]=1.3;w[(a>.77)&(y>1.0)&(y<1.2)]=1.3  # faros, capó, parabrisas y espejos
    return w
def aligera(k,g,n,w=None,quita=0):
    v,g=compacta(V,g)
    if quita: l=comp(v,g);ar=np.linalg.norm(np.cross(v[g[:,1]]-v[g[:,0]],v[g[:,2]]-v[g[:,0]]),axis=1)/2;s=np.bincount(l,ar);g=g[s[l]>quita];v,g=compacta(v,g)
    w=pesos(v) if w is None else np.full(len(v),float(w))
    with tempfile.TemporaryDirectory() as t:
        with open(t+'/a','wb') as f: f.write(struct.pack('<ii',len(v),len(g)));f.write(v.astype('<f8').tobytes());f.write(w.astype('<f8').tobytes());f.write(g.astype('<i4').tobytes())
        r=subprocess.run([AL,t+'/a',t+'/b',str(n)],capture_output=True,text=True,check=True).stdout;b=open(t+'/b','rb').read()
    a,c=struct.unpack('<ii',b[:8]);print(k,r.strip(),flush=True);return k,np.frombuffer(b,'<f8',a*3,8).reshape(-1,3),np.frombuffer(b,'<i4',c*3,8+a*24).reshape(-1,3)
tb,td,tf=(15500,1050,3600)
J=[('body',G[(rue==0)&(pz==0)],int(os.environ.get('TB',tb)),None,.0004),('doorR',G[pz==1],td,1,.0005),('doorL',G[pz==2],td,1,.0005),('far',G[rue==0],tf,None,.004)]
with ThreadPoolExecutor(4) as e: res=list(e.map(lambda j:aligera(*j),J))
o={}
for k,v,g in res:
    o[k+'V']=v;o[k+'F']=g;print(k,len(g),v.min(0).round(3),v.max(0).round(3))
# la rueda, torneada
n=32;t=np.arange(n)*2*np.pi/n+np.pi/n;v=np.concatenate([np.c_[max(r,1e-5)*np.cos(t),max(r,1e-5)*np.sin(t),np.full(n,z-CZ)] for r,z in PERFIL]);i=np.concatenate([np.stack([a*n+np.arange(n),a*n+(np.arange(n)+1)%n],1) for a in range(len(PERFIL)-1)])
g=np.concatenate([np.c_[i[:,0],i[:,0]+n,i[:,1]+n],np.c_[i[:,0],i[:,1]+n,i[:,1]][n:]]);o['wheelV'],o['wheelF']=v,g;f=np.cross(v[g[:,1]]-v[g[:,0]],v[g[:,2]]-v[g[:,0]]);print('rueda',len(g),(f[:n,2]>0).all())
np.savez(OUT,**o)
