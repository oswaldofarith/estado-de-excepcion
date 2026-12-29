# El modelo de Tripo a metros: trompa hacia +X, derecha hacia +Z, el piso en 0
import numpy as np,os
W=os.environ.get('W','w');D=np.load(W+'/m.npz');P0=D['P'];F=D['F'];UV=D['UV'];N0=D['N']
L=5.35;K=L/np.ptp(P0[:,0]);S=np.array([K,K*.975,K*.965]);O=np.array([(P0[:,0].min()+P0[:,0].max())/2,P0[:,1].min(),0])
P=(P0-O)*S;N=N0/S;N/=np.linalg.norm(N,axis=1,keepdims=True)
