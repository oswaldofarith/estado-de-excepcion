# 1) Separa el modelo en piezas (carrocería, puertas de adelante y una rueda) y las aligera.
# uso: W=<dir con m.npz> python3 partes.py <programa aligera> <salida.npz>
import sys,subprocess,tempfile,os,struct,numpy as np
from base import P,F
from franjas import LIN,dist as _dist
from concurrent.futures import ThreadPoolExecutor
AL,OUT=sys.argv[1:3]
_,u,inv=np.unique(np.round(P*5e5).astype(np.int64),axis=0,return_index=True,return_inverse=True);V=P[u];G=inv.ravel()[F]
G=G[(G[:,0]!=G[:,1])&(G[:,1]!=G[:,2])&(G[:,0]!=G[:,2])]
# el lomo del medio de la tapa (8 mm) partía las letras al verlas de frente: ahí la tapa queda lisa
def llano(v):
    m=(v[:,0]>1.30)&(v[:,0]<2.30)&(np.abs(v[:,2])<.42)&(v[:,1]>1.20)&(v[:,1]<1.40);a=m&(np.abs(v[:,2])>.13)&(np.abs(v[:,2])<.36)
    f=lambda q:np.c_[np.ones(len(q)),q[:,0],q[:,0]**2,q[:,0]**3,q[:,2],q[:,2]**2,q[:,2]**2*q[:,0]]
    for _ in range(4): w=np.linalg.lstsq(f(v[a]),v[a,1],rcond=None)[0];r=v[:,1]-f(v)@w;a&=np.abs(r)<max(.0025,2*r[a].std())
    k=m&(r>-.006)&(r<.014);h=np.clip((.40-np.abs(v[k,2]))/.10,0,1)*np.clip((v[k,0]-1.30)/.08,0,1)*np.clip((2.30-v[k,0])/.08,0,1);print('tapa',k.sum(),r[k].min().round(4),r[k].max().round(4));v=v.copy();v[k,1]-=r[k]*h;return v
V=llano(V)
# Tripo dejó unos pocos triángulos al revés: en el juego serían agujeros. Se reconocen porque recorren el borde en el mismo sentido que sus vecinos
for _ in range(3):
    e=(G[:,[0,1,2]].astype(np.int64)*len(V)+G[:,[1,2,0]]);r=G[:,[1,2,0]].astype(np.int64)*len(V)+G[:,[0,1,2]];u_,n_=np.unique(e,return_counts=True)
    ig=n_[np.searchsorted(u_,e)]>1;bien=u_[np.searchsorted(u_,r).clip(0,len(u_)-1)]==r;m=((ig&~bien).sum(1)>=2)|((ig&~bien).sum(1)>=1)&(bien.sum(1)==0);print('al revés',m.sum());G[m]=G[m][:,::-1]
C=V[G].mean(1);az=np.abs(C[:,2])
# ---- ruedas: centro (x,y) y radio, medidos en el corte
XR=((1.769,.4),(-1.3815,.4));RR=.4
rue=np.zeros(len(G),int)
for i,(x,y) in enumerate(XR): m=(np.hypot(C[:,0]-x,C[:,1]-y)<RR+.003)&(az>.655)&(az<1.02);rue[m]=1+i*2+(C[m,2]<0)
dist=lambda p:_dist(p,LIN)
# la piel del lado izquierdo (sin espejo ni tubo de aire) dice hasta dónde sale la puerta en cada punto
kx=lambda p:((p[:,0]+3)/.01).astype(int)*400+(p[:,1]/.01).astype(int).clip(0,399)
esp=lambda c,a:(c[:,0]>.84)&(c[:,0]<1.10)&(c[:,1]>1.28)&(c[:,1]<1.53)&(a>.868)  # el espejo con su brazo
iz=(C[:,2]<0)&(rue==0)&~esp(C,az);PIEL=np.zeros(400*620);np.maximum.at(PIEL,kx(C[iz]),az[iz])
from scipy.ndimage import maximum_filter
PIEL=PIEL.reshape(620,400);PIEL=(lambda a:np.where(a>0,a,maximum_filter(PIEL,25)))(maximum_filter(PIEL,5)).ravel()  # (en los triángulos grandes no hay punto cerca: se mira más lejos)
de=(C[:,2]>0)&(rue==0)&(C[:,0]>.2)&(C[:,0]<.8)&(C[:,1]>.6)&(C[:,1]<1.6)&(az>.5);print('derecha menos izquierda',np.percentile(az[de]-PIEL[kx(C[de])],[1,25,50,75,95,99]).round(4))
zona=(rue==0)&(az>.50)&(C[:,0]>-.1)&(C[:,0]<1.3)&(C[:,1]>.40)&(C[:,1]<1.85)
e1=V[G[:,1]]-V[G[:,0]];e2=V[G[:,2]]-V[G[:,0]];FN=np.cross(e1,e2);FN/=np.linalg.norm(FN,axis=1,keepdims=True)+1e-15
es_p=zona&((az<PIEL[kx(C)]+.03)|esp(C,az))&(FN[:,2]*np.sign(C[:,2])>-.95)
pz=np.zeros(len(G),int) # 0 carrocería, 1 puerta der, 2 puerta izq
vs=np.unique(G[es_p]);DV=np.full(len(V),-9.);DV[vs]=dist(V[vs][:,:2])
corre=np.abs(DV)<1e-5;DV[corre]=1e-5
gi=np.nonzero(es_p)[0];sg=(DV[G[gi]]>0).sum(1);lado=1+(C[gi,2]<0)
e_=esp(C[gi],az[gi]);pz[gi[(sg==3)|e_]]=lado[(sg==3)|e_]
cr=gi[(sg>0)&(sg<3)&~e_];nV=[];nG=[];nP=[];base=len(V);memo={}
def punto(a,b):
    k=(min(a,b),max(a,b))
    if k not in memo: t=DV[k[0]]/(DV[k[0]]-DV[k[1]]);memo[k]=base+len(nV);nV.append(V[k[0]]+(V[k[1]]-V[k[0]])*t)
    return memo[k]
for f in cr:
    t=list(G[f]);s=[DV[i]>0 for i in t];k=next(i for i in range(3) if s[i]!=s[(i+1)%3] and s[i]!=s[(i+2)%3]);a,b,c=t[k],t[(k+1)%3],t[(k+2)%3];p,q=punto(a,b),punto(a,c);l=1+(C[f,2]<0)
    nG+=[(a,p,q),(p,b,c),(p,c,q)];nP+=[l if s[k] else 0]+[0 if s[k] else l]*2
q=np.ones(len(G),bool);q[cr]=0
V=np.concatenate([V,np.array(nV)]);G=np.concatenate([G[q],np.array(nG)]);pz=np.concatenate([pz[q],nP]);rue=np.concatenate([rue[q],np.zeros(len(nG),int)]);
from scipy.sparse import coo_matrix;from scipy.sparse.csgraph import connected_components
def comp(v,g): e=np.concatenate([g[:,:2],g[:,1:]]);return connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(len(v),)*2),False)[1][g[:,0]]
def compacta(v,g): q,i=np.unique(g,return_inverse=True);return v[q],i.reshape(-1,3)
# pedacitos sueltos de la carrocería que quedaron dentro de la puerta se van con ella (y al revés)
b=np.nonzero((pz==0)&(rue==0))[0];l=comp(V,G[b]);n=np.bincount(l);c=V[G[b]].mean(1);D_=dist(c[:,:2]);mal=np.bincount(l,D_>-.004)/np.maximum(n,1);m=(mal[l]>.9)&(n[l]<60000)&(np.abs(c[:,2])>.5)&((np.abs(c[:,2])<PIEL[kx(c)]+.05)|esp(c,np.abs(c[:,2])));pz[b[m]]=1+(c[m,2]<0);print('pedacitos a la puerta',m.sum())
def pesos(v):
    w=np.ones(len(v));a=np.abs(v[:,2]);x,y=v[:,0],v[:,1];w[(y<.42)&(a<.85)]=.05;w[(y<.75)&(a<.66)&(x>-2.35)&(x<2.45)]=.05
    for X,Y in XR: w[(np.hypot(x-X,y-Y)<.52)&(a<.90)]=.08
    w[(x>2.28)|(x<-2.40)]=2.2;w[(y>1.34)&(x<-.90)]=3;w[y>1.895]=4;w[(a>.98)&(y>1.28)]=2  # trompa y tumbaburros, cola, barra del balde, luces del techo, espejos
    w[(x>1.15)&(x<2.45)&(y>1.12)&(a<.9)]=2.2  # la tapa, que lleva las letras
    w[(x>-2.40)&(x<-1.0)&(a<.73)&(y>.72)&(y<1.33)]=.35
    return w
def aligera(k,g,n,w=None,quita=0):
    v,g=compacta(V,g)
    if quita: l=comp(v,g);ar=np.linalg.norm(np.cross(v[g[:,1]]-v[g[:,0]],v[g[:,2]]-v[g[:,0]]),axis=1)/2;s=np.bincount(l,ar);g=g[s[l]>quita];v,g=compacta(v,g)
    w=pesos(v) if w is None else np.full(len(v),float(w))
    with tempfile.TemporaryDirectory() as t:
        with open(t+'/a','wb') as f: f.write(struct.pack('<ii',len(v),len(g)));f.write(v.astype('<f8').tobytes());f.write(w.astype('<f8').tobytes());f.write(g.astype('<i4').tobytes())
        r=subprocess.run([AL,t+'/a',t+'/b',str(n)],capture_output=True,text=True,check=True).stdout;b=open(t+'/b','rb').read()
    a,c=struct.unpack('<ii',b[:8]);print(k,r.strip(),flush=True);return k,np.frombuffer(b,'<f8',a*3,8).reshape(-1,3),np.frombuffer(b,'<i4',c*3,8+a*24).reshape(-1,3)
R0=G[rue==1];cz=.84
J=[('body',G[(rue==0)&(pz==0)],int(os.environ.get('TB',18000)),None,.0006),('doorR',G[pz==1],1100,1),('doorL',G[pz==2],1100,1),('wheel',R0,1300,1,.0004),('far',G[rue==0],4200,None,.006)]
with ThreadPoolExecutor(4) as e: res=list(e.map(lambda j:aligera(*j),J))
o={}
for k,v,g in res:
    if k=='wheel': v=v-[XR[0][0],XR[0][1],cz]
    o[k+'V']=v;o[k+'F']=g;print(k,len(g),v.min(0).round(3),v.max(0).round(3))
np.savez(OUT,XR=np.array(XR),RR=RR,cz=cz,LIN=LIN,**o)
