# 1) Separa el modelo en piezas (carrocería, puertas y una rueda) y las aligera.
# uso: W=<dir con m.npz> python3 partes.py <programa aligera> <salida.npz>
import sys,subprocess,tempfile,os,struct,numpy as np
from base import P,F
from medidas import LIN,EMBLEMA,XR,RR,CZ,zlata,dist as _dist
from concurrent.futures import ThreadPoolExecutor
from scipy.sparse import coo_matrix;from scipy.sparse.csgraph import connected_components
AL,OUT=sys.argv[1:3]
_,u,inv=np.unique(np.round(P*5e5).astype(np.int64),axis=0,return_index=True,return_inverse=True);V=P[u];G=inv.ravel()[F]
G=G[(G[:,0]!=G[:,1])&(G[:,1]!=G[:,2])&(G[:,0]!=G[:,2])]
# el emblema venía en relieve: ahí la lata queda lisa y va en el dibujo (el expreso lleva otra cosa en ese sitio)
def liso(v):
    z,y,a,b=EMBLEMA;e=np.hypot((v[:,2]-z)/(a+.014),(v[:,1]-y)/(b+.012));m=(v[:,0]>2.1)&(e<1);bo=(v[:,0]>2.1)&(e>=1)&(e<1.35);f=lambda q:np.c_[np.ones(len(q)),q[:,1:],q[:,1:]**2,q[:,1]*q[:,2]]
    k=bo.copy()
    for _ in range(4): w=np.linalg.lstsq(f(v[k]),v[k,0],rcond=None)[0];r=v[:,0]-f(v)@w;k=bo&(np.abs(r)<.003)
    b=m&(np.abs(r)<.03);print('emblema',b.sum(),k.sum(),r[b].min().round(4),r[b].max().round(4));v=v.copy();v[b,0]=(f(v)@w)[b];return v
V=liso(V)
# Tripo deja unos pocos triángulos al revés: en el juego serían agujeros. Se reconocen porque recorren el borde en el mismo sentido que sus vecinos
for _ in range(3):
    e=(G[:,[0,1,2]].astype(np.int64)*len(V)+G[:,[1,2,0]]);r=G[:,[1,2,0]].astype(np.int64)*len(V)+G[:,[0,1,2]];u_,n_=np.unique(e,return_counts=True)
    ig=n_[np.searchsorted(u_,e)]>1;bien=u_[np.searchsorted(u_,r).clip(0,len(u_)-1)]==r;m=((ig&~bien).sum(1)>=2)|((ig&~bien).sum(1)>=1)&(bien.sum(1)==0);print('al revés',m.sum());G[m]=G[m][:,::-1]
def comp(v,g): e=np.concatenate([g[:,:2],g[:,1:]]);return connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(len(v),)*2),False)[1][g[:,0]]
def compacta(v,g): q,i=np.unique(g,return_inverse=True);return v[q],i.reshape(-1,3)
C=V[G].mean(1);az=np.abs(C[:,2]);FN=np.cross(V[G[:,1]]-V[G[:,0]],V[G[:,2]]-V[G[:,0]]);FN/=np.linalg.norm(FN,axis=1,keepdims=True)+1e-15;ns=FN[:,2]*np.sign(C[:,2])
rue=np.zeros(len(G),int)
for i,(x,y) in enumerate(XR): m=(np.hypot(C[:,0]-x,C[:,1]-y)<RR+.006)&(az>.655)&(az<.915);rue[m]=1+i*2+(C[m,2]<0)
# la carrocería es una sola lata (los vidrios vienen pintados y no hay cabina): la puerta se lleva su pedazo entero, con la manija y el espejo
dist=lambda p:_dist(p,LIN);espejo=lambda v:(np.abs(v[:,2])>.878)&(v[:,1]>1.24)&(v[:,1]<1.56)&(v[:,0]>1.45)&(v[:,0]<1.82)
es_p=(rue==0)&(az>zlata(C[:,1])-.11)&(ns>-.35)&(C[:,0]>.70)&(C[:,0]<1.84)&(C[:,1]>.64)&(C[:,1]<1.96)|(rue==0)&(az>.80)&(C[:,0]>1.40)&(C[:,0]<1.84)&(C[:,1]>1.24)&(C[:,1]<1.56)
pz=np.zeros(len(G),int) # 0 carrocería, 1 puerta der, 2 puerta izq
vs=np.unique(G[es_p]);DV=np.full(len(V),-9.);DV[vs]=dist(V[vs][:,:2]);DV[vs[espejo(V[vs])]]=.5;DV[np.abs(DV)<1e-5]=1e-5
gi=np.nonzero(es_p)[0];sg=(DV[G[gi]]>0).sum(1);lado=1+(C[gi,2]<0);pz[gi[sg==3]]=lado[sg==3]
cr=gi[(sg>0)&(sg<3)];nV=[];nG=[];nP=[];base=len(V);memo={}
def punto(a,b):
    k=(min(a,b),max(a,b))
    if k not in memo: t=DV[k[0]]/(DV[k[0]]-DV[k[1]]);memo[k]=base+len(nV);nV.append(V[k[0]]+(V[k[1]]-V[k[0]])*t)
    return memo[k]
for f in cr:
    t=list(G[f]);s=[DV[i]>0 for i in t];k=next(i for i in range(3) if s[i]!=s[(i+1)%3] and s[i]!=s[(i+2)%3]);a,b,c=t[k],t[(k+1)%3],t[(k+2)%3];p,q=punto(a,b),punto(a,c);l=1+(C[f,2]<0)
    nG+=[(a,p,q),(p,b,c),(p,c,q)];nP+=[l if s[k] else 0]+[0 if s[k] else l]*2
q=np.ones(len(G),bool);q[cr]=0
V=np.concatenate([V,np.array(nV)]);G=np.concatenate([G[q],np.array(nG)]);pz=np.concatenate([pz[q],nP]);rue=np.concatenate([rue[q],np.zeros(len(nG),int)])
# pedacitos sueltos de la carrocería que quedaron dentro de la puerta se van con ella, si están en la piel
b=np.nonzero((pz==0)&(rue==0))[0];l=comp(V,G[b]);n=np.bincount(l);c=V[G[b]].mean(1);D_=dist(c[:,:2]);mal=np.bincount(l,(D_>-.004)&(np.abs(c[:,2])>.70))/np.maximum(n,1);m=(mal[l]>.9)&(n[l]<20000);pz[b[m]]=1+(c[m,2]<0);print('pedacitos a la puerta',m.sum())
C=V[G].mean(1);az=np.abs(C[:,2])
cab=np.zeros(len(G),bool)
def pesos(v):
    w=np.ones(len(v));a=np.abs(v[:,2]);x,y=v[:,0],v[:,1]
    w[(y<.42)&(a<.86)]=.04;w[(y<.70)&(a<.66)&(x>-2.1)&(x<2.0)]=.04            # bajos
    for X,Y in XR: w[(np.hypot(x-X,y-Y)<.41)&(a<.84)]=.05                       # guardafangos por dentro
    w[(x>1.90)|(x<-2.12)]=2.2;w[(a>.885)&(y>1.24)]=1.8                           # trompa, cola y espejos
    w[(x>1.90)&(y>.45)&(y<.72)&(a<.50)]=1.2                                      # la parrilla de abajo es pura malla: con su dibujo basta
    w[(y>1.98)&(a>.50)]=2.0                                                     # las barras del techo
    return w
def aligera(k,g,n,w=None,quita=0):
    v,g=compacta(V,g)
    if quita: l=comp(v,g);ar=np.linalg.norm(np.cross(v[g[:,1]]-v[g[:,0]],v[g[:,2]]-v[g[:,0]]),axis=1)/2;s=np.bincount(l,ar);g=g[s[l]>quita];v,g=compacta(v,g)
    w=pesos(v) if w is None else np.full(len(v),float(w))
    with tempfile.TemporaryDirectory() as t:
        with open(t+'/a','wb') as f: f.write(struct.pack('<ii',len(v),len(g)));f.write(v.astype('<f8').tobytes());f.write(w.astype('<f8').tobytes());f.write(g.astype('<i4').tobytes())
        r=subprocess.run([AL,t+'/a',t+'/b',str(n)],capture_output=True,text=True,check=True).stdout;b=open(t+'/b','rb').read()
    a,c=struct.unpack('<ii',b[:8]);print(k,r.strip(),flush=True);return k,np.frombuffer(b,'<f8',a*3,8).reshape(-1,3),np.frombuffer(b,'<i4',c*3,8+a*24).reshape(-1,3)
if os.environ.get('CORTE'): np.savez(os.environ['CORTE'],V=V,G=G,pz=pz,rue=rue,cab=cab)
J=[('body',G[(rue==0)&(pz==0)],int(os.environ.get('TB',12500)),None,.0006),('doorR',G[pz==1],1100,1),('doorL',G[pz==2],1100,1),('wheel',G[rue==1],1300,1,.0004),('far',G[rue==0],3300,None,.004)]
with ThreadPoolExecutor(4) as e: res=list(e.map(lambda j:aligera(*j),J))
o={}
for k,v,g in res:
    if k=='wheel': v=v-[XR[0][0],XR[0][1],CZ]
    o[k+'V']=v;o[k+'F']=g;print(k,len(g),v.min(0).round(3),v.max(0).round(3))
np.savez(OUT,XR=np.array(XR),RR=RR,cz=CZ,LIN=LIN,**o)
