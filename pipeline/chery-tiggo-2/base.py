# El modelo de Tripo a metros: trompa hacia +X, derecha hacia +Z, el piso en 0
import numpy as np,os
W=os.environ.get('W','w');D=np.load(W+'/m.npz');P0=D['P'];F=D['F'];UV=D['UV'];N0=D['N']
K=4.2/np.ptp(P0[:,0]);O=np.array([(P0[:,0].min()+P0[:,0].max())/2,P0[:,1].min(),(P0[:,2].min()+P0[:,2].max())/2]);P=(P0-O)*K
# venía 13 cm alto para su largo (como en la lámina): de las llantas para abajo casi no se achica y de ahí para arriba un poco más
_y=np.linspace(0,1.75,1751);_q=np.clip((_y-.60)/.20,0,1);_d=.957-(.957-.8935)*_q**2*(3-2*_q);_t=np.r_[0,np.cumsum((_d[1:]+_d[:-1])/2*.001)]
# y las ruedas, 5 cm más juntas que las de verdad (2.555 entre ejes): se corren sin deformarse y se reparte entre las puertas y las puntas
_x=np.array([-2.1,-1.62,-.94,.90,1.56,2.1]);_u=np.array([0,-.026,-.026,.026,.026,0]);_g=np.linspace(-2.11,2.11,4221);_h=np.interp(_g,_x,_u);_n=np.hanning(161);_n/=_n.sum();_h=np.convolve(np.pad(_h,80,mode='edge'),_n,'valid');_h-=np.interp(_g,[-2.1,2.1],[_h[10],_h[-11]])
S=np.stack([1+np.interp(P[:,0],_g,np.gradient(_h,_g)),np.interp(P[:,1],_y,_d),np.full(len(P),.9935)],1);P=np.stack([P[:,0]+np.interp(P[:,0],_g,_h),np.interp(P[:,1],_y,_t),P[:,2]*.9935],1)
N=N0/S;N/=np.linalg.norm(N,axis=1,keepdims=True)
