# El modelo de Tripo a metros: trompa hacia +X, derecha hacia +Z, el piso en 0
import numpy as np,os
from scipy.interpolate import PchipInterpolator as _I
W=os.environ.get('W','w');D=np.load(W+'/m.npz');P0=D['P'];F=D['F'];UV=D['UV'];N0=D['N']
K=4.341/np.ptp(P0[:,0]);O=np.array([(P0[:,0].min()+P0[:,0].max())/2,P0[:,1].min(),(P0[:,2].min()+P0[:,2].max())/2]);P=(P0-O)*K
# venía 12 cm alto, con las ruedas 8 cm más juntas y 5 cm ancho. Las curvas salen de comparar cada altura y cada tramo del largo con la vista de costado
_y=_I([0,.375,.697,.857,1.179,1.50,1.714,1.8139,2],[0,.357,.6635,.8145,1.118,1.412,1.607,1.693,1.86])
_x=_I([-2.1705,-1.95,-1.65,-1.306,-1.05,-.75,-.45,0,.45,.75,1.05,1.290,1.65,1.95,2.1705],np.array([-2.1705,-1.972,-1.685,-1.347,-1.083,-.773,-.463,0,.463,.773,1.082,1.327,1.685,1.972,2.1705]))
RX=((1.327,.345),(-1.347,.345));X,Y,Z=P.T;S=np.stack([_x.derivative()(X),_y.derivative()(Y),np.full(len(P),.972)],1);NP=np.stack([_x(X),_y(Y),Z*.972],1)
for (x1,_),x0 in zip(RX,(1.2903,-1.3062)): m=(np.abs(Z)>.62)&(np.hypot(X-x0,Y-.3625)<.368);NP[m,0]=x1+(X[m]-x0)*.952;S[m,0]=.952
# el aro venía 1,5 cm corrido para arriba dentro de la goma y algo ovalado (al girar bailaría): al centro y redondo, sin mover el borde de la goma
for x1,y1 in RX: d=np.hypot(NP[:,0]-x1,NP[:,1]-y1);m=(np.abs(Z)>.62)&(d<.335);t=np.clip((.335-d[m])/.085,0,1);t=t*t*(3-2*t);e=NP[m,1]-y1;NP[m,1]=y1+e*(1-t)+t*(e-.0157)*.962
P=NP;N=N0/S;N/=np.linalg.norm(N,axis=1,keepdims=True)
