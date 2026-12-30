# El modelo de Tripo a metros: trompa hacia +X, derecha hacia +Z, el piso en 0
import numpy as np,os
W=os.environ.get('W','w');D=np.load(W+'/m.npz');P0=D['P'];F=D['F'];UV=D['UV'];N0=D['N']
K=4.47/np.ptp(P0[:,0]);O=np.array([(P0[:,0].min()+P0[:,0].max())/2,P0[:,1].min(),(P0[:,2].min()+P0[:,2].max())/2]);P=(P0-O)*K
# venía 13 cm alto para su largo: de las llantas para abajo casi no se achica (así siguen redondas) y de ahí para arriba un poco más
_y=np.linspace(0,1.7,1701);_d=.93-(.93-.9045)*np.clip((_y-.60)/.20,0,1)**2*(3-2*np.clip((_y-.60)/.20,0,1));_t=np.r_[0,np.cumsum((_d[1:]+_d[:-1])/2*.001)]
S=np.stack([np.full(len(P),1.),np.interp(P[:,1],_y,_d),np.full(len(P),.985)],1);y=np.interp(P[:,1],_y,_t)
for x0 in(1.3395,-1.3337): m=(np.abs(P[:,2])>.62)&(np.hypot((P[:,0]-x0)/.348,(P[:,1]-.3516)/.362)<1);P[m,0]=x0+(P[m,0]-x0)*.973;S[m,0]=.973
P[:,1]=y;P[:,2]*=.985;N=N0/S;N/=np.linalg.norm(N,axis=1,keepdims=True)
