# separa el modelo de Tripo en cabina, cola y espejos (sin ruedas ni fuelle, que se rehacen), lo aligera y lo guarda
import sys;sys.path.insert(0,'/tmp/w')
import numpy as np, fast_simplification as fs
from ras import raster
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components as cc
D=np.load('/tmp/w/o/bus.npz');P,I=D['P'],D['I']
XF,XR=-.0718,-.1366; EJES=(.331,.0215,-.3025); YE=-.0775
q=np.round(P*2e4).astype(int);_,f,w=np.unique(q,axis=0,return_index=True,return_inverse=True);V=P[f];J=w.ravel()[I]
J=J[(J[:,0]!=J[:,1])&(J[:,1]!=J[:,2])&(J[:,0]!=J[:,2])]
# paneles planos: la imagen ya trae las líneas y las rejillas
a=np.abs(V[:,2]);sg=np.sign(V[:,2]);x,y=V[:,0],V[:,1]
for x0,x1,y0,y1,z in((.243,.286,-.090,-.049,1),(-.439,-.378,-.084,-.016,-1)):
    m=(x>x0)&(x<x1)&(y>y0)&(y<y1)&(sg==z)&(a>.085);V[m,2]=z*.1040
m=(a>.1000)&(a<.1062)&(y>-.090)&(y<.018)&(x>-.42)&(x<.40);V[m,2]=sg[m]*.1040
# Tripo inventó dos espejos en la cola: se aplanan
m=(x<-.415)&(x>-.478)&(a>.1040);V[m,2]=sg[m]*.1040
# 1. solo lo que se ve desde afuera
ve=np.zeros(len(J),bool)
dirs=[(0,0,1),(0,0,-1),(1,0,0),(-1,0,0),(0,1,.01),(1,.5,1),(1,.5,-1),(-1,.5,1),(-1,.5,-1),(.5,-.15,1),(-.5,-.15,1),(.5,-.15,-1),(-.5,-.15,-1),(0,.7,1),(0,.7,-1),(2,.3,.5),(2,.3,-.5),(-2,.3,.5),(-2,.3,-.5)]
for d in dirs:
    d=np.array(d,float);d/=np.linalg.norm(d);r=np.cross((0,1.,0),d);r/=np.linalg.norm(r);u=np.cross(d,r);X,Y,Z=V@r,V@u,V@d;e=2400
    uv=np.stack([(X-X.min())*e+4,(Y.max()-Y)*e+4],-1);_,_,t,_,_=raster(uv[J],Z[J],int(np.ptp(X)*e)+8,int(np.ptp(Y)*e)+8);ve[np.unique(t)]=1
np.save('/tmp/w/o/ve.npy',ve);print('se ven',ve.sum(),'de',len(J))
for _ in range(2): vv=np.zeros(len(V),bool);vv[J[ve]]=1;ve=vv[J].any(1)
J=J[ve]
# 2. ruedas fuera
r=np.min([np.hypot(V[:,0]-x,V[:,1]-YE) for x in EJES],0);en=(r<.0385)&(np.abs(V[:,2])>.034);J=J[~en[J].all(1)]
po=(r<.0450)&(np.abs(V[:,2])>.030)&(np.abs(V[:,2])<.0985)&(V[:,1]<YE+.048);J=J[~po[J].all(1)]
low=(V[:,1]<-.1035);J=J[~low[J].any(1)]
def corta(V,J,ax,x0,s):  # deja s*(x-x0)>=0
    d=s*(V[:,ax]-x0);k=(d>=0)[J].sum(1);o=[J[k==3]];V=list(V);n0=len(V);mk={}
    def me(a,b):
        key=(min(a,b),max(a,b))
        if key not in mk: t=d[a]/(d[a]-d[b]);mk[key]=len(V);V.append(V[a]+(V[b]-V[a])*t)
        return mk[key]
    ex=[]
    for T in J[(k==1)|(k==2)]:
        g=d[T]>=0;c=int(np.argmax(g if g.sum()==1 else ~g));a,b,e=T[c],T[(c+1)%3],T[(c+2)%3];ab,ae=me(a,b),me(a,e)
        if g.sum()==1: ex.append((a,ab,ae))
        else: ex+=[(ab,b,e),(ab,e,ae)]
    return np.array(V),np.concatenate([o[0],np.array(ex).reshape(-1,3)]).astype(int)
def limpia(V,J,mn):
    e=np.concatenate([J[:,[0,1]],J[:,[1,2]]]);_,l=cc(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(len(V),)*2),directed=False)
    c=np.bincount(l[J[:,0]],minlength=l.max()+1);return J[c[l[J[:,0]]]>=mn]
def alig(V,J,n):
    u,k=np.unique(J,return_inverse=True);a,b=fs.simplify(V[u].astype('f4')*100,k.reshape(-1,3).astype('i4'),target_count=n,agg=float(sys.argv[3]));return a/100.,b
esp=(np.abs(V[:,2])>.1062)&(V[:,0]>.40)
Je=J[esp[J].all(1)];Jb=J[~esp[J].all(1)]
o={}
vf,jf=corta(V,Jb,0,XF,1);jf=limpia(vf,jf,150);print('cabina',len(jf));o['cab']=alig(vf,jf,int(sys.argv[1]))
vr,jr=corta(V,Jb,0,XR,-1);jr=limpia(vr,jr,150);print('cola',len(jr));o['cola']=alig(vr,jr,int(sys.argv[2]))
Je=limpia(V,Je,60);print('espejos',len(Je));o['esp']=alig(V,Je,500)
np.savez('/tmp/w/o/malla.npz',**{k+s:v for k,(a,b) in o.items() for s,v in(('V',a),('J',b))})
for k,(a,b) in o.items(): print(k,len(a),len(b),a.min(0).round(3),a.max(0).round(3))
