# arma todas las piezas -> w1/piezas.npz  (cada pieza: P, F, L etiqueta por triángulo)
from partes import *
from matplotlib.path import Path
NC=int(sys.argv[1]) if len(sys.argv)>1 else 10500
z=abs(c[:,2]);Pf=P[F]
rt=np.hypot(Pf[...,0]-EJE_T[0],Pf[...,1]-EJE_T[1]);rd=np.hypot(Pf[...,0]-EJE_D[0],Pf[...,1]-EJE_D[1])
q_t=(fl==0)&(rt.max(1)<.262)&(z>.532)&~((rt.min(1)>.222)&(c[:,1]>.12))      # ruedas de atrás y planchitas del suelo
q_t|=(fl==0)&(c[:,1]<.02)
q_d=(fl==1)&(rd.max(1)<.232)&(z<.0665)
q_d|=(fl==1)&(c[:,1]<.02)
q_m=(fl==0)&(c[:,0]>.5)&(c[:,0]<.655)&(c[:,1]>.88)&(c[:,1]<1.02)&(c[:,2]<-.15)&(c[:,2]>-.4)&(c[:,0]<.648)  # muñón del manubrio
cp=(fl==0)&~q_t&~q_m
# --- recorte exacto del parabrisas
def corta(P,F,o,cerca):
    """quita de la malla lo que cae dentro del contorno convexo o (z,y) entre los triángulos marcados"""
    P=[*map(tuple,P)];din=[list(t) for t in F[cerca]];fuera=[list(t) for t in F[~cerca]];n=len(o);area=sum(o[i][0]*o[(i+1)%n][1]-o[(i+1)%n][0]*o[i][1] for i in range(n));sg=1 if area>0 else -1
    for i in range(n):
        A,B=o[i],o[(i+1)%n];e=B-A;no=np.array([-e[1],e[0]])*sg;no/=np.linalg.norm(no);nd=[];cache={}
        def dd(v): p=P[v];return (p[2]-A[0])*no[0]+(p[1]-A[1])*no[1]
        def mid(a,b,da,db):
            k=(min(a,b),max(a,b))
            if k not in cache: t=da/(da-db);cache[k]=len(P);P.append(tuple(np.array(P[a])*(1-t)+np.array(P[b])*t))
            return cache[k]
        for t in din:
            d=[dd(v) for v in t];s=[x>1e-9 for x in d]
            if all(s): nd.append(t);continue
            if not any(s): fuera.append(t);continue
            k=next(k for k in range(3) if s[k]!=s[(k+1)%3] and s[k]!=s[(k+2)%3]);a,b,cc=t[k],t[(k+1)%3],t[(k+2)%3];da,db,dc=d[k],d[(k+1)%3],d[(k+2)%3]
            ab=mid(a,b,da,db);ac=mid(a,cc,da,dc);solo=[[a,ab,ac]];dos=[[ab,b,cc],[ab,cc,ac]]
            if s[k]: nd+=solo;fuera+=dos
            else: nd+=dos;fuera+=solo
        din=nd
    return np.array(P),np.array(fuera)
W,FW=soldar(P,F[cp]);cw=W[FW].mean(1);dv=cw[:,0]-xv(cw[:,2],cw[:,1])
o=contorno(.0);near=(cw[:,0]>.55)&(cw[:,1]>1.03)&(cw[:,1]<1.54)&(dv>-np.where(cw[:,1]>1.4,.06,.032))&(dv<.02)&(abs(cw[:,2])<.5)
W,FW=corta(W,FW,o,near)
# lo que quedó suelto dentro del contorno (restos del vidrio y el limpiaparabrisas, que se hace de nuevo)
cw=W[FW].mean(1);dv=cw[:,0]-xv(cw[:,2],cw[:,1]);wip=Path(contorno(-.03)).contains_points(cw[:,[2,1]])&(dv>.012)&(cw[:,0]>.6)&(dv<.09)&(cw[:,1]>1.09)
ins=Path(contorno(.004)).contains_points(cw[:,[2,1]])&(cw[:,0]>.6)&(dv>-.05)
FW=FW[~(ins|wip)]
from scipy.sparse import coo_matrix;from scipy.sparse.csgraph import connected_components
def comps(P,F):
    E=np.r_[F[:,:2],F[:,1:]];_,l=connected_components(coo_matrix((np.ones(len(E)),E.T),(len(P),len(P))),False);return l[F[:,0]]
l=comps(W,FW);n=np.bincount(l);print('trozos',sorted(n[n>0])[::-1][:20]);FW=FW[n[l]>150]
def compacta(P,F): u,i=np.unique(F,return_inverse=True);return P[u],i.reshape(-1,3)
def simplifica(P,F,n,agg=4):
    P,F=compacta(P,F);p,f=fs.simplify(P.astype(np.float32),F.astype(np.int32),target_count=n,agg=agg);return compacta(p.astype(float),f)
B=simplifica(W,FW,NC);Hq=soldar(P,F[(fl==1)&~q_d]);l=comps(*Hq);n=np.bincount(l);Hq=(Hq[0],Hq[1][n[l]>60]);H=simplifica(*Hq,1000)
print('cuerpo',len(B[1]),'horquilla',len(H[1]))
np.savez('w1/cortado.npz',W=W,FW=FW,HP=Hq[0],HF=Hq[1])
np.savez('w1/simp.npz',BP=B[0],BF=B[1],HP=H[0],HF=H[1])
