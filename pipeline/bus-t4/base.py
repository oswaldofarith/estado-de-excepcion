import numpy as np,sys
from PIL import Image
import os
D=np.load(os.environ.get('W','w')+'/m.npz');P0=D['P'];F=D['F'];UV=D['UV'];N0=D['N']
x0,x1=-0.4902,0.4796; L,W,H=13.0,2.6,3.5
S=np.array([L/(x1-x0),3.47/.27502,2.6/.2352]);O=np.array([(x0+x1)/2,P0[:,1].min(),0])
P=(P0-O)*S;N=N0/S;N/=np.linalg.norm(N,axis=1,keepdims=True)
