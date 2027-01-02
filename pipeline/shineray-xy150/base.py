# El modelo de Tripo a metros: trompa hacia +X, derecha hacia +Z, el piso en 0. Mide lo de la moto real: 1,98 m de largo.
# La lámina venía un poco aplastada (su rueda de adelante es un óvalo): SY la devuelve a lo alto.
import numpy as np,os,sys
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../policia-3d'))
W=os.environ.get('W','w');D=np.load(W+'/m.npz');P0=D['P'];F=D['F'];UV=D['UV'];N0=D['N']
K=1.98/(P0[:,0].max()-P0[:,0].min());O=np.array([(P0[:,0].min()+P0[:,0].max())/2,P0[:,1].min(),0])
SY=1.035;P=(P0-O)*K;P[:,1]*=SY;N=N0/[1,SY,1];N/=np.linalg.norm(N,axis=1)[:,None]
