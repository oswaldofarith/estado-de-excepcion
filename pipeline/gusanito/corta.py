# La trompa de Tripo a metros, sin tapa de atrás ni lo que no se ve, y aligerada (cerca y lejos).
import sys,struct,subprocess,tempfile,numpy as np
sys.path.insert(0,'/home/claude/estado-de-excepcion/pipeline/f600-chiva')
from ras import dibuja
D=np.load('glb/crudo.npz');P,N,UV,F=D['P'],D['N'],D['UV'],D['F'].astype(np.int64)
S=np.array([1.768,1.735,1.80]);a,b=P.min(0),P.max(0)
P=np.c_[2.113-(b[0]-P[:,0])*S[0],1.367-(b[1]-P[:,1])*S[1],(P[:,2]-(a[2]+b[2])/2)*S[2]];N=N/S;N/=np.linalg.norm(N,axis=1,keepdims=True)
T=np.zeros((2,2,3),np.uint8);ve=np.zeros(len(F),bool)
for y in range(-150,151,15):
    for p in(-35,-8,0,12,35,65): ve[dibuja(P,N,UV,F,T,y,p,900,900,380,P.mean(0),False,2,cuales=True)]=1
for y in range(0,360,45): ve[dibuja(P,N,UV,F,T,y,-60,900,900,380,P.mean(0),False,2,cuales=True)]=1
C=P[F].mean(1);fn=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]);fn/=np.linalg.norm(fn,axis=1,keepdims=True)+1e-12
_,u,inv=np.unique(np.round(P*2e5).astype(np.int64),axis=0,return_index=True,return_inverse=True);V=P[u];gg=inv.ravel()[F]
for _ in range(5): m=np.zeros(len(V),bool);m[gg[ve]]=1;ve=m[gg].any(1)  # y lo de al lado, para que al aligerar no se abran huecos
k=ve&(C[:,0]>.604);print('quedan',k.sum());G=gg[k];G=G[(G[:,0]!=G[:,1])&(G[:,1]!=G[:,2])&(G[:,0]!=G[:,2])]
from scipy.sparse import coo_matrix;from scipy.sparse.csgraph import connected_components
e=np.concatenate([G[:,:2],G[:,1:]]);l=connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(len(V),)*2),False)[1][G[:,0]];ar=np.linalg.norm(np.cross(V[G[:,1]]-V[G[:,0]],V[G[:,2]]-V[G[:,0]]),axis=1)/2;s=np.bincount(l,ar);G=G[s[l]>.0008];print('sueltas fuera',(s<=.0008).sum(),'quedan',len(G))
def al(G,n,w):
    q,i=np.unique(G,return_inverse=True);v=V[q];g=i.reshape(-1,3)
    with tempfile.TemporaryDirectory() as t:
        open(t+'/a','wb').write(struct.pack('<ii',len(v),len(g))+v.astype('<f8').tobytes()+w(v).astype('<f8').tobytes()+g.astype('<i4').tobytes());print(subprocess.run(['./aligera',t+'/a',t+'/b',str(n)],capture_output=True,text=True,check=True).stdout.strip());b=open(t+'/b','rb').read()
    a,m=struct.unpack('<ii',b[:8]);return np.frombuffer(b,'<f8',a*3,8).reshape(-1,3),np.frombuffer(b,'<i4',m*3,8+a*24).reshape(-1,3)
w=lambda v:np.where(v[:,0]>1.25,2.2,.8)
b_,f_=al(G,9500,w),al(G,1100,lambda v:np.ones(len(v)))
np.savez('trompa.npz',P=P,N=N,UV=UV,F=F[k],bodyV=b_[0],bodyF=b_[1],farV=f_[0],farF=f_[1]);print(len(b_[1]),len(f_[1]),b_[0].min(0),b_[0].max(0))
