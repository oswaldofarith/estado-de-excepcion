# El modelo de Tripo a metros: trompa hacia +X, derecha hacia +Z, el piso en 0. Mide lo de la moto real: 2,19 m de largo.
import numpy as np,os,sys
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../policia-3d'))
W=os.environ.get('W','w');D=np.load(W+'/m.npz');P0=D['P'];F=D['F'];UV=D['UV'];N0=D['N']
K=2.235;O=np.array([(P0[:,0].min()+P0[:,0].max())/2,P0[:,1].min(),(P0[:,2].min()+P0[:,2].max())/2])
P=(P0-O)*K;N=N0/np.linalg.norm(N0,axis=1)[:,None]
