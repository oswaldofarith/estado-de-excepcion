# 1) pasa el modelo de Tripo a metros en el marco de la casa: x = derecha del que la mira desde la calle, y = arriba, z = hacia la calle
import numpy as np,sys;sys.path.insert(0,'.')
from ras import dibuja
m=np.load('m.npz');P,N,UV,F=[m[k] for k in('P','N','UV','F')]
P=P.astype('f8');P=np.c_[-P[:,2],P[:,1],P[:,0]];N=np.c_[-N[:,2],N[:,1],N[:,0]].astype('f8')
# ancho de la pared (sin aleros): percentiles a media altura
y=(P[:,1]-P[:,1].min())/np.ptp(P[:,1]);
for a,b in((0,.2),(.3,.5),(.45,.6),(.66,.7),(.72,.9),(.9,1)):
    k=(y>a)&(y<b);print(a,b,P[k,0].min(),P[k,0].max(),P[k,2].min(),P[k,2].max())
S=np.array([8.0/float(sys.argv[1]),12.5/np.ptp(P[:,1]),19.6/np.ptp(P[:,2])]) if len(sys.argv)>1 else None
if S is None: sys.exit()
c=np.array([(P[y<.2,0].min()+P[y<.2,0].max())/2,P[:,1].min(),P[:,2].max()]);P=(P-c)*S;N=N/S;N/=np.linalg.norm(N,axis=1,keepdims=True)
print(S,P.min(0),P.max(0))
# lo que no se ve desde ningún lado se quita
T=np.zeros((4,4,3),'u1');v=np.zeros(len(F),bool)
for p in(-25,0,25,55,89):
    for yaw in range(0,360,20 if p<89 else 90):
        v[dibuja(P,N,UV,F,T,yaw,p,1900,1500,75,c=(0,6,-9.8),ss=1,cuales=True)]=1
print('vistos',v.mean())
# y sus vecinos (dos anillos)
_,W=np.unique(P.round(5),axis=0,return_inverse=True);W=W.ravel()
for _ in range(3):
    q=np.zeros(W.max()+1,bool);q[W[F[v]]]=1;v=q[W[F]].any(1)
print('quedan',v.sum(),len(F))
np.savez('casa.npz',P=P,N=N,UV=UV,F=F[v],W=W)
