# El modelo de Tripo a metros: trompa hacia +X, derecha hacia +Z, el piso en 0
import numpy as np,os
W=os.environ.get('W','w');D=np.load(W+'/m.npz');P0=D['P'];F=D['F'];UV=D['UV'];N0=D['N']
K=4.07/np.ptp(P0[:,0]);O=np.array([(P0[:,0].min()+P0[:,0].max())/2,P0[:,1].min(),(P0[:,2].min()+P0[:,2].max())/2]);P=(P0-O)*K
# el palito que Tripo dejó en el techo donde iba la antena (la antena va adelante, y se pone a mano): se baja al ras
_m=(np.hypot(P[:,0]-P[P[:,1].argmax(),0],P[:,2]-P[P[:,1].argmax(),2])<.05);_q=P[_m];_b=np.hypot(*(_q[:,[0,2]]-P[P[:,1].argmax(),[0,2]]).T)>.03;TECHO=np.median(_q[_b&(_q[:,1]>1.5),1]);P[_m,1]=np.minimum(P[_m,1],TECHO)
# venía 10 cm alto y 19 cm ancho para su largo, y con los ejes a 2,44 m: de las llantas para abajo casi no se toca (así siguen redondas)
# y de ahí para arriba se achica más; a lo largo, cada llanta se corre 2 cm hacia el medio con todo su guardafango
ALTO,ANCHO,EJES=1.50,1.54,2.40
_y=np.linspace(0,1.7,1701);_e=np.clip((_y-.50)/.36,0,1)**2*(3-2*np.clip((_y-.50)/.36,0,1));_i=lambda t:np.r_[0,np.cumsum((lambda d:(d[1:]+d[:-1])/2*.001)(.994-(.994-t)*_e))]
_t=min(np.arange(.84,.95,.0005),key=lambda t:abs(np.interp(TECHO,_y,_i(t))-ALTO));_d=.994-(.994-_t)*_e
_c=(2.4447-EJES)/2;_kx,_ks=np.array([-2.035,-1.57,-.72,.86,1.72,2.035]),np.array([0,_c,_c,-_c,-_c,0]);_g=np.interp(P[:,0],(_kx[1:]+_kx[:-1])/2,1+np.diff(_ks)/np.diff(_kx))
KZ=ANCHO/np.ptp(P[:,2]);S=np.stack([_g,np.interp(P[:,1],_y,_d),np.full(len(P),KZ)],1)
P=np.stack([P[:,0]+np.interp(P[:,0],_kx,_ks),np.interp(P[:,1],_y,_i(_t)),P[:,2]*KZ],1);N=N0/S;N/=np.linalg.norm(N,axis=1,keepdims=True)
# la piel vista derecho desde un lado: a qué distancia del medio está la carrocería en cada punto (para acostar cosas encima)
_M={}
def piel(vista,a,b,k=400):
    if vista not in _M:
        from ras import _r
        A,B,C={'der':(0,1,P[:,2]),'izq':(0,1,-P[:,2]),'fre':(2,1,P[:,0]),'atr':(2,1,-P[:,0]),'arr':(0,2,P[:,1])}[vista];a0,b0=-2.1 if A==0 else -.9,-.9 if B==2 else -.05
        w,h=round((2.1 if A==0 else .9)*2*k),round((1.8 if B==2 else 1.65)*k);z=np.full((h,w),-1e9);u=np.zeros(len(P));_r((P[:,A]-a0)*k,(P[:,B]-b0)*k,C.astype('f8'),u,u,F,u,np.zeros((2,2,3),'u1'),np.zeros((h,w,3)),z,np.zeros((h,w),'i4'),False);_M[vista]=(z,a0,b0)
    z,a0,b0=_M[vista];i=np.clip(((np.asarray(b)-b0)*k).astype(int),0,z.shape[0]-1);j=np.clip(((np.asarray(a)-a0)*k).astype(int),0,z.shape[1]-1);return z[i,j]
