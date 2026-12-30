# El modelo de Tripo a metros: trompa hacia +X, derecha hacia +Z, el piso en 0. V=calle (el de siempre) o V=extremo (el 4x4 levantado)
import numpy as np,os
V=os.environ.get('V','calle');W=os.environ.get('W','w');D=np.load(W+'/m.npz');P0=D['P'];F=D['F'];UV=D['UV'];N=D['N']
O=np.array([(P0[:,0].min()+P0[:,0].max())/2,P0[:,1].min(),(P0[:,2].min()+P0[:,2].max())/2]);P=(P0-O)*(dict(calle=3.62,extremo=3.74)[V]/np.ptp(P0[:,0]))
if V=='extremo': P[:,2]+=.0063  # el tubo de escape corría el centro
