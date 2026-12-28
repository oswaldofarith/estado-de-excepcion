# corta la malla de Tripo: carrocería sin ruedas ni vidrio, horquilla, y arma a mano rueda, manubrio, vidrio y respaldo
from base import *
import fast_simplification as fs
a=np.load('w1/ady.npz');nm=a['nm'];c=C3
EJE_T=(-.926,.211);EJE_D=(1.159,.211)
def soldar(P,F):
    u,i=np.unique(np.round(P*20000).astype(np.int64),axis=0,return_inverse=True);i=i.ravel();Q=np.zeros((len(u),3));n=np.zeros(len(u));np.add.at(Q,i,P);np.add.at(n,i,1);F=i[F]
    F=F[(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2])];return Q/n[:,None],F
# contorno del parabrisas (z,y), redondeado
def contorno(m=0.,n=7):
    zb,zt,yb,yt,r=.462-m,.424-m,1.078+m,1.492-m,.06
    q=[(zb,yb),(zt,yt),(-zt,yt),(-zb,yb)];o=[]
    for i in range(4):
        p=np.array(q[i]);A=np.array(q[i-1]);B=np.array(q[(i+1)%4]);u=(A-p)/np.linalg.norm(A-p);v=(B-p)/np.linalg.norm(B-p)
        for t in np.linspace(0,1,n): o.append((1-t)**2*(p+u*r)+2*t*(1-t)*p+t*t*(p+v*r))
    return np.array(o)
# superficie del vidrio x(z,y)
g=np.load('w1/vidrio.npy')&(nm[:,0]>.3)
def ba(z,y): y=y-1.28;return np.stack([np.ones_like(z),y,y*y,z*z,z**4,z*z*y,z**6],-1)
gg=c[g];K=np.linalg.lstsq(ba(gg[:,2],gg[:,1]),gg[:,0],rcond=None)[0];res=ba(gg[:,2],gg[:,1])@K-gg[:,0];
for _ in range(3):
    k=abs(res)<2.5*np.median(abs(res));K=np.linalg.lstsq(ba(gg[k,2],gg[k,1]),gg[k,0],rcond=None)[0];res=ba(gg[:,2],gg[:,1])@K-gg[:,0]
xv=lambda z,y:ba(np.asarray(z,float),np.asarray(y,float))@K
if __name__=='__main__':
    print('vidrio ajuste mm',np.percentile(abs(res),[50,90,99])*1000)
    r=np.hypot(c[:,0]-EJE_T[0],c[:,1]-EJE_T[1]);Pf=P[F]
    rmax=np.hypot(Pf[...,0]-EJE_T[0],Pf[...,1]-EJE_T[1]).max(1);z=abs(c[:,2])
    q=(rmax<.223)&(fl==0);h=np.histogram(z[q],np.arange(.3,.72,.02));print('rueda atrás |z|',list(zip(h[1].round(2),h[0])))
    r2=np.hypot(Pf[...,0]-EJE_D[0],Pf[...,1]-EJE_D[1]).max(1);q=(r2<.23)&(fl==1);h=np.histogram(z[q],np.arange(0,.2,.01));print('rueda del. |z|',list(zip(h[1].round(2),h[0])))
    for nme,q in(('del',(fl==1)&(z<.02)),('tras',(fl==0)&(z>.56)&(z<.6))):
        ee=EJE_D if nme=='del' else EJE_T;rr=np.hypot(c[:,0]-ee[0],c[:,1]-ee[1]);h=np.histogram(rr[q],np.arange(.0,.3,.01));print(nme,'r',list(zip(h[1].round(2),h[0])))
    d=c[:,0]-xv(c[:,2],c[:,1]);from matplotlib.path import Path
    ins=Path(contorno()).contains_points(c[:,[2,1]])&(c[:,0]>.6)&(fl==0);h=np.histogram(d[ins],np.arange(-.05,.08,.004));print('capas vidrio',list(zip(h[1].round(3),h[0])))
    q=(c[:,1]<.012);print('suelo',q.sum(),[ (c[q&(z>k)&(z<k+.05)].min(0).round(3),c[q&(z>k)&(z<k+.05)].max(0).round(3)) for k in (0,.05,.45,.5,.55,.6) if (q&(z>k)&(z<k+.05)).any()])
