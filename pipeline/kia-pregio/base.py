# El modelo de Tripo a metros: trompa hacia +X, derecha hacia +Z, el piso en 0. Largo y ancho de la Pregio de verdad (4,82 × 1,83 sin espejos)
import numpy as np,os
W=os.environ.get('W','w');D=np.load(W+'/m.npz');P0=D['P'];F=D['F'];UV=D['UV'];N0=D['N'];LARGO,ANGOSTA=4.82,.955
K=LARGO/np.ptp(P0[:,0]);O=np.array([(P0[:,0].min()+P0[:,0].max())/2,P0[:,1].min(),(P0[:,2].min()+P0[:,2].max())/2+.0015/K])
P=(P0-O)*K*[1,1,ANGOSTA];N=N0*[1,1,1/ANGOSTA];N=N/np.linalg.norm(N,axis=1)[:,None]
