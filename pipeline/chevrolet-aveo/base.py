# El modelo de Tripo a metros: trompa hacia +X, derecha hacia +Z, el piso en 0
import numpy as np,os
W=os.environ.get('W','w');D=np.load(W+'/m.npz');P0=D['P'];F=D['F'];UV=D['UV'];N0=D['N']
K=4.31/np.ptp(P0[:,0]);O=np.array([(P0[:,0].min()+P0[:,0].max())/2,P0[:,1].min(),(P0[:,2].min()+P0[:,2].max())/2]);P=(P0-O)*K
# venía 12 cm alto para su largo: de las llantas para abajo se achica menos (quedan del tamaño de la lámina) y de ahí para arriba un poco más
_y=np.linspace(0,1.7,1701);_t=lambda a:(lambda t:t*t*(3-2*t))(np.clip((_y-.60)/.25,0,1))*(a-.955)+.955
_a=next(a for a in np.linspace(.88,.95,701) if np.interp(P[:,1].max(),_y,np.r_[0,np.cumsum((_t(a)[1:]+_t(a)[:-1])/2*.001)])>=1.505);_d=_t(_a);_c=np.r_[0,np.cumsum((_d[1:]+_d[:-1])/2*.001)]
ANCHO=.965;S=np.stack([np.full(len(P),1.),np.interp(P[:,1],_y,_d),np.full(len(P),ANCHO)],1);y=np.interp(P[:,1],_y,_c)
for x0 in(1.2819,-1.1467): m=(np.abs(P[:,2])>.58)&(np.hypot(P[:,0]-x0,P[:,1]-.3148)<.330);P[m,0]=x0+(P[m,0]-x0)*.955;S[m,0]=.955  # las ruedas, redondas
m=(np.abs(P[:,2])>.84)&(P[:,1]>.95);a=np.abs(P[m,2]);P[m,2]*=(.84+(a-.84)*.84)/a;S[m,2]*=.84  # los espejos salían un poco de más
P[:,1]=y;P[:,2]*=ANCHO;N=N0/S;N/=np.linalg.norm(N,axis=1,keepdims=True)
