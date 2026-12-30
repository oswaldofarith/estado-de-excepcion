# El modelo de Tripo a metros: trompa hacia +X, derecha hacia +Z, el piso en 0
import numpy as np,os
W=os.environ.get('W','w');D=np.load(W+'/m.npz');P0=D['P'];F=D['F'];UV=D['UV'];N0=D['N']
K=4.10/np.ptp(P0[:,0]);O=np.array([(P0[:,0].min()+P0[:,0].max())/2,P0[:,1].min(),(P0[:,2].min()+P0[:,2].max())/2-.0077/(4.10/np.ptp(P0[:,0]))])  # (centrado entre las ruedas)
P=(P0-O)*K;N=N0/np.linalg.norm(N0,axis=1)[:,None]
