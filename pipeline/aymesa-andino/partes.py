# 1) Separa el modelo en piezas (carrocería, puertas y una rueda) y las aligera.
# uso: W=<dir con m.npz> python3 partes.py <programa aligera> <salida.npz>
import sys,subprocess,tempfile,os,struct,numpy as np
from base import P,F
from medidas import LIN,LETRAS,XR,RR,CZ,vidrio_z,dist as _dist
from concurrent.futures import ThreadPoolExecutor
from scipy.sparse import coo_matrix;from scipy.sparse.csgraph import connected_components
AL,OUT=sys.argv[1:3]
_,u,inv=np.unique(np.round(P*5e5).astype(np.int64),axis=0,return_index=True,return_inverse=True);V=P[u];G=inv.ravel()[F]
G=G[(G[:,0]!=G[:,1])&(G[:,1]!=G[:,2])&(G[:,0]!=G[:,2])]
# los nombres venían en relieve, chuecos al aligerarlos: ahí la lata queda lisa y se escriben en el dibujo
def liso(v,zona,sg):
    a,y0,y1=LETRAS[zona];m=(v[:,0]*sg>1.92)&(np.abs(v[:,2])<a)&(v[:,1]>y0)&(v[:,1]<y1);k=m.copy();f=lambda q:np.c_[np.ones(len(q)),q[:,1],q[:,2]]
    for _ in range(6): w=np.linalg.lstsq(f(v[k]),v[k,0],rcond=None)[0];r=(v[:,0]-f(v)@w)*sg;k=m&(r<np.percentile(r[k],60)+1e-4)&(np.abs(r)<.012)
    b=m&(np.abs(r)<.016);print(zona,b.sum(),r[b].min().round(4),r[b].max().round(4));v=v.copy();v[b,0]=(f(v)@w)[b];return v
for q,s in(('trompa',1),('compuerta',-1),('marca',-1)): V=liso(V,q,s)
# Tripo deja unos pocos triángulos al revés: en el juego serían agujeros. Se reconocen porque recorren el borde en el mismo sentido que sus vecinos
for _ in range(3):
    e=(G[:,[0,1,2]].astype(np.int64)*len(V)+G[:,[1,2,0]]);r=G[:,[1,2,0]].astype(np.int64)*len(V)+G[:,[0,1,2]];u_,n_=np.unique(e,return_counts=True)
    ig=n_[np.searchsorted(u_,e)]>1;bien=u_[np.searchsorted(u_,r).clip(0,len(u_)-1)]==r;m=((ig&~bien).sum(1)>=2)|((ig&~bien).sum(1)>=1)&(bien.sum(1)==0);print('al revés',m.sum());G[m]=G[m][:,::-1]
def comp(v,g): e=np.concatenate([g[:,:2],g[:,1:]]);return connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(len(v),)*2),False)[1][g[:,0]]
def compacta(v,g): q,i=np.unique(g,return_inverse=True);return v[q],i.reshape(-1,3)
C=V[G].mean(1);az=np.abs(C[:,2]);FN=np.cross(V[G[:,1]]-V[G[:,0]],V[G[:,2]]-V[G[:,0]]);FN/=np.linalg.norm(FN,axis=1,keepdims=True)+1e-15;ns=FN[:,2]*np.sign(C[:,2])
rue=np.zeros(len(G),int)
for i,(x,y) in enumerate(XR): m=(np.hypot(C[:,0]-x,C[:,1]-y)<RR+.006)&(az>.622)&(az<.90);rue[m]=1+i*2+(C[m,2]<0)
# de la puerta va la piel de afuera (con su vidrio, su manija y el espejo); la cara de adentro se queda en la cabina
dist=lambda p:_dist(p,LIN);piel=np.where(C[:,1]<1.232,.700,vidrio_z(C[:,1])-.006)
es_p=(rue==0)&(az>piel)&(ns>-.35)&(C[:,0]>-.3)&(C[:,0]<.9)&(C[:,1]>.45)&(C[:,1]<1.80)|(rue==0)&(az>.745)&(C[:,0]>-.12)&(C[:,0]<.70)&(C[:,1]>.55)&(C[:,1]<1.45)
pz=np.zeros(len(G),int) # 0 carrocería, 1 puerta der, 2 puerta izq
vs=np.unique(G[es_p]);DV=np.full(len(V),-9.);DV[vs]=dist(V[vs][:,:2]);DV[np.abs(DV)<1e-5]=1e-5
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
b=np.nonzero((pz==0)&(rue==0))[0];l=comp(V,G[b]);n=np.bincount(l);c=V[G[b]].mean(1);D_=dist(c[:,:2]);mal=np.bincount(l,(D_>-.004)&(np.abs(c[:,2])>.68))/np.maximum(n,1);m=(mal[l]>.9)&(n[l]<20000);pz[b[m]]=1+(c[m,2]<0);print('pedacitos a la puerta',m.sum())
C=V[G].mean(1);az=np.abs(C[:,2])
# lo que está dentro de la cabina: solo se ve al abrir la puerta. De lejos no va
cab=(rue==0)&(pz==0)&(C[:,0]>-.345)&(C[:,0]<.70)&(C[:,1]>.715)&(C[:,1]<1.735)&(az<np.where(C[:,1]>1.24,.684,.668))&~((C[:,1]>1.245)&(C[:,0]>.70-(C[:,1]-1.245)*.33-.035))
def pesos(v):
    w=np.ones(len(v));a=np.abs(v[:,2]);x,y=v[:,0],v[:,1]
    w[(y<.40)&(a<.86)]=.05;w[(y<.64)&(a<.64)&(x>-1.9)&(x<1.80)]=.05                 # bajos
    for X,Y in XR: w[(np.hypot(x-X,y-Y)<.46)&(a<.80)]=.06                            # guardafangos por dentro
    w[(x>1.80)|(x<-1.90)]=2.0;w[(y>1.22)&(x<-.37)]=2.5;w[(a>.88)&(y>1.2)]=1.6         # trompa, cola, barra y espejos
    w[(x>-.345)&(x<.66)&(a<.66)&(y>.715)&(y<1.73)]=.10                                # cabina por dentro
    w[(x>-1.87)&(x<-.38)&(a<.74)&(y>.72)&(y<.86)]=.5                                  # piso del balde
    w[(x>1.84)&(np.hypot(a-.538,y-.74)<.125)]=6;w[(x>1.9)&(a<.14)&(y>.55)&(y<.67)]=3                 # faros y neblinero
    w[(x>.8)&(x<1.95)&(y>.90)&(y<1.25)&(a<.70)]=1.4                                   # capó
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
J=[('body',G[(rue==0)&(pz==0)],int(os.environ.get('TB',14500)),None,.0004),('doorR',G[pz==1],1100,1),('doorL',G[pz==2],1100,1),('wheel',G[rue==1],1300,1,.0004),('far',G[(rue==0)&~cab],3700,None,.004)]
with ThreadPoolExecutor(4) as e: res=list(e.map(lambda j:aligera(*j),J))
# lo macizo detrás de la puerta (el piso y el costado del asiento), para taparlo cuando la puerta se abre
def macizo(s,z=.634,p=.02):
    g=np.stack(np.meshgrid(np.arange(-.15,.73,p)+p/2,np.arange(.48,1.78,p)+p/2,indexing='ij'),-1);T=V0[G0];T=T[(T[...,2]*s).max(1)>z];T=T[(T[...,0].max(1)>-.2)&(T[...,0].min(1)<.8)&(T[...,1].max(1)>.45)&(T[...,1].min(1)<1.8)]
    n=np.zeros(g.shape[:2],int)
    a,b,c=T[:,0],T[:,1],T[:,2];D_=(b[:,0]-a[:,0])*(c[:,1]-a[:,1])-(b[:,1]-a[:,1])*(c[:,0]-a[:,0])
    for i in range(g.shape[0]):
        x=g[i,0,0];q=np.nonzero((T[...,0].min(1)<=x)&(T[...,0].max(1)>=x)&(np.abs(D_)>1e-14))[0]
        for j in range(g.shape[1]):
            y=g[i,j,1];u=((x-a[q,0])*(c[q,1]-a[q,1])-(y-a[q,1])*(c[q,0]-a[q,0]))/D_[q];w=((b[q,0]-a[q,0])*(y-a[q,1])-(b[q,1]-a[q,1])*(x-a[q,0]))/D_[q];k=(u>=0)&(w>=0)&(u+w<=1);h=(a[q,2]+u*(b[q,2]-a[q,2])+w*(c[q,2]-a[q,2]))*s;n[i,j]=np.sum((h>z)&k)
    return g,(n%2==1)&(_dist(g.reshape(-1,2),LIN).reshape(n.shape)>-.02)
V0,G0=V,G;ma={}
for s in(1,-1):
    g,m=macizo(s);R=[]
    for j in range(g.shape[1]):  # tiras acostadas; las iguales se juntan
        i=0
        while i<g.shape[0]:
            if m[i,j]:
                k=i
                while k+1<g.shape[0] and m[k+1,j]: k+=1
                r=[g[i,j,0]-.01,g[k,j,0]+.01,g[i,j,1]-.01,g[i,j,1]+.01];h=next((q for q in R if abs(q[0]-r[0])<.012 and abs(q[1]-r[1])<.012 and abs(q[3]-r[2])<1e-6),None)
                if h: h[3]=r[3]
                else: R.append(r)
                i=k
            i+=1
    ma[s]=np.array(R);print('macizo',s,len(R))
o=dict(macizoR=ma[1],macizoL=ma[-1])
for k,v,g in res:
    if k=='wheel': v=v-[XR[0][0],XR[0][1],CZ]
    o[k+'V']=v;o[k+'F']=g;print(k,len(g),v.min(0).round(3),v.max(0).round(3))
np.savez(OUT,XR=np.array(XR),RR=RR,cz=CZ,LIN=LIN,**o)
