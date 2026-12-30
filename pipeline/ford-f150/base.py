# El modelo de Tripo a metros: trompa hacia +X, derecha hacia +Z, el piso en 0
import numpy as np,os
W=os.environ.get('W','w');D=np.load(W+'/m.npz');P0=D['P'];F=D['F'];UV=D['UV'];N0=D['N']
K=5.89/np.ptp(P0[:,0]);S=np.array([K,K*.965,K*.945]);O=np.array([(P0[:,0].min()+P0[:,0].max())/2,P0[:,1].min(),(P0[:,2].min()+P0[:,2].max())/2])  # venía un poco alto y ancho para su largo
P=(P0-O)*S;N=N0/S;N/=np.linalg.norm(N,axis=1,keepdims=True)
