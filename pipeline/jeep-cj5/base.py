# El modelo de Tripo en metros y a la medida de la lámina (2,121 entre ejes): trompa hacia +X, derecha hacia +Z, el piso en 0.
# La tina y los guardafangos salieron un 5 % más angostos que en la lámina; el parabrisas y el torpedo, no: el ancho se corrige por altura.
import numpy as np,os
W=os.environ.get('W','w');D=np.load(W+'/m.npz');P0=D['P'];F=D['F'];UV=D['UV'];N=D['N']
KX,KY=3.292,3.36;XF=2.121/2;RF=.40
def _kz(y): t=np.clip((y-1.08)/.17,0,1);return 3.36*(1.05-.05*t*t*(3-2*t))
_y=(P0[:,1]-P0[:,1].min())*KY
P=np.c_[(P0[:,0]-.022475)*KX,_y,P0[:,2]*_kz(_y)]
N=N/np.c_[np.full(len(N),KX),np.full(len(N),KY),_kz(_y)];N=N/(np.linalg.norm(N,axis=1,keepdims=True)+1e-12)
