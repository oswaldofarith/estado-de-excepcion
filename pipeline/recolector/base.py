# El modelo de Tripo a metros: trompa hacia +X, derecha hacia +Z, el piso en 0
import numpy as np,os
from PIL import Image
W=os.environ.get('W','w');D=np.load(W+'/m.npz');P0=D['P'];F=D['F'];UV=D['UV'];N0=D['N']
x0,x1=-0.48947,0.49013;L=10.0
S=np.array([L/(x1-x0),float(os.environ.get('SY',3.4/.3485)),float(os.environ.get('SZ',9.45))]);O=np.array([(x0+x1)/2,P0[:,1].min(),0])
P=(P0-O)*S;N=N0/S;N/=np.linalg.norm(N,axis=1,keepdims=True)
