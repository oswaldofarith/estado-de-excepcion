# El modelo de Tripo a metros: trompa hacia +X, derecha hacia +Z, el piso en 0
import numpy as np,os
W=os.environ.get('W','w');D=np.load(W+'/m.npz');P0=D['P'];F=D['F'];UV=D['UV'];N0=D['N']
K=4.349/np.ptp(P0[:,0]);O=np.array([(P0[:,0].min()+P0[:,0].max())/2,P0[:,1].min(),(P0[:,2].min()+P0[:,2].max())/2]);P=(P0-O)*K
# venía 5 % alto y ancho para su largo; las ruedas se achican también a lo largo, para que sigan redondas
S=np.tile([1.,.950,.953],(len(P),1));P=P*S
for x0 in(1.309,-1.309): m=(np.abs(P[:,2])>.60)&(np.hypot((P[:,0]-x0)/.336,(P[:,1]-.3107)/.322)<1);P[m,0]=x0+(P[m,0]-x0)*.966;S[m,0]=.966
N=N0/S;N/=np.linalg.norm(N,axis=1,keepdims=True)
