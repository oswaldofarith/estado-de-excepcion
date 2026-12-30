# 1) Le quita al modelo de servicio lo que un carro de civil no lleva y tapa los huecos: barras de luces, focos y sirenas, y en la
# D-Max también las barandas con espaldar de la tropa. Lee y escribe el mismo m.npz de pipeline/<modelo>/carga.py.
# uso: W=<dir con m.npz> python3 corta.py <dmax|z9|moto> <dir de salida>
import sys,os,numpy as np
QUE,OUT=sys.argv[1:3];AQUI=os.path.dirname(os.path.abspath(__file__))
sys.path[:0]=[AQUI+'/../'+dict(dmax='segura-ep',z9='policia-3d',moto='moto-policia')[QUE]]+([AQUI+'/../policia-3d'] if QUE=='moto' else [])
import base
from base import P,F,UV,N0,O;ESC=getattr(base,'S',None);ESC=base.K if ESC is None else ESC
_,u,inv=np.unique(np.round(P*5e5).astype(np.int64),axis=0,return_index=True,return_inverse=True);inv=inv.ravel();G=inv[F];P=P.copy();V=P[u]
C=P[F].mean(1);X,Y,Z=C.T;A=np.abs(Z)
n=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]);NY=n[:,1]/(np.linalg.norm(n,axis=1)+1e-15)
fuera=np.zeros(len(F),bool);plano=None
def techo(x0,x1,z,tope):  # superficie del techo por debajo de la barra: lo más bajo que mira hacia arriba, con un ajuste suave
    q=(NY>.75)&(X>x0)&(X<x1)&(A<z)&(Y>1.7)&(Y<tope);k=((X[q]-x0)/.01).astype(int)*1000+((Z[q]+z)/.01).astype(int);o=np.lexsort((Y[q],k));_,i=np.unique(k[o],return_index=True);i=np.nonzero(q)[0][o[i]]
    b=lambda x,z:np.stack([x**a*z**c for a in range(5) for c in range(7-a)],1);w=np.ones(len(i))
    for _ in range(12): s=np.sqrt(w)[:,None];co=np.linalg.lstsq(b(X[i],Z[i])*s,Y[i]*s[:,0],rcond=None)[0];e=Y[i]-b(X[i],Z[i])@co;w=1/(1+(e/.0012)**2)
    print('techo: a menos de 2 mm del ajuste %.0f %%'%((np.abs(e)<.002).mean()*100));return lambda x,z:b(x,z)@co
if QUE!='moto':
    if QUE=='dmax': x0,x1,zz=-.21,.31,.66;h=techo(-.21,.60,.60,1.82)
    else: x0,x1,zz=-.14,.32,.68;h=techo(-.60,.62,.60,1.885)
    en=lambda x,z:(x>x0)&(x<x1)&(np.abs(z)<zz)
    dentro=np.abs(Z)<.60;y0=np.where(dentro,h(X,np.clip(Z,-.60,.60)),1.838 if QUE=='dmax' else 1.88)
    fuera|=en(X,Z)&(Y>y0+.003)
    q=en(P[:,0],P[:,2])&(np.abs(P[:,2])<.60);r=h(P[:,0],P[:,2]);q&=np.abs(P[:,1]-r)<.03;P[q,1]=r[q]  # lo que queda de las patas, a ras
    if QUE=='z9': q=(np.abs(P[:,2])<.12)&(P[:,0]>.28)&(P[:,0]<.45)&(P[:,1]>1.8);P[q,1]=h(P[q,0],P[q,2])  # y la tapita de adelante
if QUE=='dmax':
    # la baranda y el espaldar; se quedan los dos tubos de la barra antivuelco (el inclinado y el de abajo, que los tocan)
    tubo=lambda s,a,b:np.linalg.norm(np.cross(np.c_[X,Y,Z*s]-a,(np.array(b)-a)/np.linalg.norm(np.array(b)-a)),axis=1)
    for s,o in((1,0.),(-1,.0098)):
        d=tubo(s,(-1.68,1.4055,.7242+o),(-1.46,1.6511,.6519+o))<.0442;d&=(X>-1.76)&(X<-1.34);e=(tubo(s,(-1.7,1.3604,.7637+o),(-1.25,1.3585,.7634+o))<.0351)&(X>-1.80)
        fuera|=(Y>1.302)&(X>-2.42)&(X<-1.14)&(Z*s>.55)&~d&~e&~((Y<1.33)&(A>.722+o)&(X>-1.80))&(Y<1.64)
if QUE=='dmax':  # los dos logos en relieve, a ras de la lata de alrededor
    for x0,z1,y0,y1,s in((-2.45,.165,.915,1.055,-1),(2.2,.135,.915,1.030,1)):
        a=np.abs(P[:,2]);ca=(P[:,0]*s>abs(x0))&(P[:,1]>y0-.04)&(P[:,1]<y1+.04)&(a<z1+.07);de=ca&(P[:,1]>y0)&(P[:,1]<y1)&(a<z1);w=ca&~de&(N0[:,0]*s>.3)
        k=np.nonzero(w)[0];d,i=__import__('scipy.spatial').spatial.cKDTree(P[k,1:]).query(P[de,1:],k=60);h=1/(d+.004)**2;f=np.median(P[k,0][i],1);x=P[k,0][i];h=h*(np.abs(x-f[:,None])<.02);r=(x*h).sum(1)/(h.sum(1)+1e-9);j=np.nonzero(de)[0];q=(P[j,0]-r)*s;print('logo',s,de.sum(),'relieve %.3f a %.3f'%(q.min(),q.max()));q=(q>0)&(q<.05);P[j[q],0]=r[q]
if QUE=='moto':
    fuera|=(X>.34)&(X<.52)&(Y>.594)&(Y<.70)&(A>.300)      # las dos cajas de luz
    im=np.asarray(__import__('PIL.Image').Image.open(os.environ.get('W','w')+'/tex0.png').convert('RGB'));q=UV[F].mean(1);q=im[(q[:,1]*im.shape[0]).astype(int).clip(0,im.shape[0]-1),(q[:,0]*im.shape[1]).astype(int).clip(0,im.shape[1]-1)].astype(int)
    fuera|=(X>.34)&(X<.52)&(Y>.594)&(Y<.70)&(A>.278)&((q[:,0]>60)&(q[:,0]>q[:,2]*1.5)|(q[:,2]>90)&(q[:,2]>q[:,0]*1.6))  # y su espalda, pegada al tubo
    fuera|=(X>.352)&(X<.43)&(Y>.40)&(Y<.548)&(A>.254)     # las dos bocinas de la sirena
# solo se va lo que hace un bulto grande: las migas sueltas del borde se quedan
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
def comp(g): e=np.concatenate([g[:,:2],g[:,1:]]);return connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(len(V),)*2),False)[1][g[:,0]]
i=np.nonzero(fuera)[0];l=comp(G[i]);nn=np.bincount(l);fuera[i[nn[l]<150]]=False
# y lo que quedó flotando
i=np.nonzero(~fuera)[0];l=comp(G[i]);nn=np.bincount(l);fuera[i[l!=nn.argmax()]]=True;print('se van',fuera.sum(),'de',len(F),'· sueltos',(l!=nn.argmax()).sum())
# ---- tapas: cada borde nuevo, cerrado con un abanico a su centro
def bordes(g):
    e=np.concatenate([g[:,[0,1]],g[:,[1,2]],g[:,[2,0]]]);k=np.sort(e,1);_,i,c=np.unique(k,axis=0,return_inverse=True,return_counts=True);return e[c[i.ravel()]==1]
antes={tuple(sorted(e)) for e in bordes(G)};E=[e for e in bordes(G[~fuera]) if tuple(sorted(e)) not in antes];sig={}
for a,b in E: sig.setdefault(int(a),[]).append(int(b))
lazos=[]
while sig:
    a=next(iter(sig));r=[a]
    while True:
        b=sig[r[-1]].pop()
        if not sig[r[-1]]: del sig[r[-1]]
        if b in r: j=r.index(b);lazos.append(r[j:]);r=r[:j+1]
        else: r.append(b)
        if r[-1] not in sig: break
V=np.zeros_like(V);V[inv]=P
repr_=np.zeros(len(V),int);repr_[inv]=np.arange(len(P));nP,nUV,nN,nF=[P],[UV],[N0],[F[~fuera]];ba=len(P)
osc=dict(dmax=(-1.9,.95,0),z9=(0,.35,0),moto=(-.05,.45,.12))[QUE];ref=np.argmin(((P-osc)**2).sum(1))  # de dónde toma el color la tapa: un plástico oscuro
for r in lazos:
    if len(r)<3: continue
    q=V[r];c=q.mean(0)
    # por capas hacia el centro, para que el aligerado tenga de dónde escoger
    p=[q]+[c+(q-c)*k for k in((.6,.25) if len(r)>24 else ())]+[c[None]];p_=np.concatenate(p);m=len(r);t=[]
    for a in range(len(p)-1):
        for i in range(m):
            j=(i+1)%m;x,y=a*m+i,a*m+j
            if a+1==len(p)-1: t.append((y,x,(a+1)*m))
            else: t+=[(y,x,x+m),(y,x+m,y+m)]
    t=np.array(t);fn=np.cross(p_[t[:,1]]-p_[t[:,0]],p_[t[:,2]]-p_[t[:,0]]);nr=fn.sum(0);nr/=np.linalg.norm(nr)+1e-15
    nP.append(p_);nUV.append(np.tile(UV[ref],(len(p_),1)));nN.append(np.tile(nr,(len(p_),1)));nF.append(t+ba);ba+=len(p_)
    if m>12: print('tapa',m,c.round(3),nr.round(2),'ancho',np.ptp(q,0).round(3))
P=np.concatenate(nP);F=np.concatenate(nF);UV=np.concatenate(nUV);N0=np.concatenate(nN)
us,i=np.unique(F,return_inverse=True);P,UV,N0=P[us],UV[us],N0[us];F=i.reshape(-1,3)
os.makedirs(OUT,exist_ok=True);np.savez(OUT+'/m.npz',P=P/ESC+O,N=N0,UV=UV,F=F);t=os.path.abspath(os.environ.get('W','w')+'/tex0.png')
if not os.path.exists(OUT+'/tex0.png'): os.symlink(t,OUT+'/tex0.png')
