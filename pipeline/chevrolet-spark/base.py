# El modelo de Tripo a metros: trompa hacia +X, derecha hacia +Z, el piso en 0. Las medidas son las del Spark de verdad: 3,635 de largo,
# 1,595 de ancho sin espejos, 1,485 de alto y 2,385 entre ejes
import numpy as np,os
W=os.environ.get('W','w');D=np.load(W+'/m.npz');P0=D['P'];F=D['F'];UV=D['UV'];N0=D['N']
K=3.635/np.ptp(P0[:,0]);O=np.array([(P0[:,0].min()+P0[:,0].max())/2,P0[:,1].min(),(P0[:,2].min()+P0[:,2].max())/2]);P=(P0-O)*K
_s=lambda t:np.clip(t,0,1)**2*(3-2*np.clip(t,0,1))
def _tabla(a,d): t=np.r_[0,np.cumsum((d[1:]+d[:-1])/2*np.diff(a))];return t
# venía 14 cm alto para su largo: de las llantas para abajo casi no se achica (así siguen redondas) y de ahí para arriba, más
_y=np.linspace(0,1.65,1651);_f=lambda q:.967-(.967-q)*_s((_y-.62)/.22);_q=.88
for _ in range(20): _q+=(1.485-np.interp(P[:,1].max(),_y,_tabla(_y,_f(_q))))/1.0
_dy=_f(_q);_ty=_tabla(_y,_dy)
# y las llantas venían 4 cm muy juntas: se alarga solo el tramo entre los dos guardafangos
_x=np.linspace(-1.83,1.83,3661);_dx=.967+(1.0420-.967)*_s((_x+.94)/.16)*_s((.73-_x)/.16);_tx=_tabla(_x,_dx)
_a,_b=np.interp([-1.2745,1.066],_x,_tx);_k=1+(2.385-(_b-_a))/(_b-_a);_m=(_dx-.967)/(1.042-.967);_dx=_dx+_m*(2.385-(_b-_a))/_tabla(_x,_m)[-1];_tx=_tabla(_x,_dx);_tx-=(np.interp(P[:,0].min(),_x,_tx)+np.interp(P[:,0].max(),_x,_tx))/2
S=np.stack([np.interp(P[:,0],_x,_dx),np.interp(P[:,1],_y,_dy),np.full(len(P),.979)],1)
P=np.stack([np.interp(P[:,0],_x,_tx),np.interp(P[:,1],_y,_ty),P[:,2]*.979],1);N=N0/S;N/=np.linalg.norm(N,axis=1,keepdims=True)
if __name__=='__main__': print('largo, alto y ancho',np.ptp(P,0),'escala de arriba',_q,'ejes',np.interp([1.066,-1.2745],_x,_tx),'estira',_dx.max())
