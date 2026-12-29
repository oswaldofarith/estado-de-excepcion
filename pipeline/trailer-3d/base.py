import os,sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image
W=os.environ.get('W','w')
ESC={'cabezal':(8.2,8.2,7.65),'chasis':(8.85,8.85,8.85),'contenedor':(8.75,8.75,8.0)}
def lee(m):
    D=np.load(f'{W}/{m}/m.npz');P,N,F,UV=D['P'],D['N'],D['F'].astype(int),D['UV']
    if m!='cabezal': P=np.c_[P[:,2],P[:,1],-P[:,0]];N=np.c_[N[:,2],N[:,1],-N[:,0]]   # Tripo los dejó con el frente hacia +Z
    S=np.array(ESC[m]);P=P*S;N=N/S;N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-12;P[:,1]-=P[:,1].min();P[:,0]-=(P[:,0].min()+P[:,0].max())/2
    return P,N,F,UV
def tex(m,i=0): return np.asarray(Image.open(f'{W}/{m}/tex{i}.png'))
