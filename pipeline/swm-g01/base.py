# El modelo de Tripo a metros: trompa hacia +X, derecha hacia +Z, el piso en 0
import numpy as np,os
W=os.environ.get('W','w');D=np.load(W+'/m.npz');P0=D['P'];F=D['F'];UV=D['UV'];N0=D['N']
S=np.array([4.61,1.74,2.062])/np.ptp(P0,0);O=np.array([(P0[:,0].min()+P0[:,0].max())/2,P0[:,1].min(),(P0[:,2].min()+P0[:,2].max())/2])  # largo, alto y ancho de la lámina (venía un 6 % alto y un 5 % ancho para su largo)
P=(P0-O)*S;N=N0/S;N/=np.linalg.norm(N,axis=1,keepdims=True)
