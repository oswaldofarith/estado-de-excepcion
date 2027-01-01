# El modelo de Tripo en metros y ya con las proporciones de fábrica (2,285 entre ejes, 1,93 de alto, 1,665 de ancho, 88 cm de cola):
# trompa hacia +X, derecha hacia +Z, el piso en 0. Tripo lo entregó un poco más alto y ancho de lo que es la lámina.
import numpy as np,os
W=os.environ.get('W','w');D=np.load(W+'/m.npz');P0=D['P'];F=D['F'];UV=D['UV'];N=D['N']
O=np.array([(P0[:,0].min()+P0[:,0].max())/2,P0[:,1].min(),0]);P=(P0-O)*(3.9783/np.ptp(P0[:,0]))
RF=.3785;XT,XD=-.9333,1.3163          # los ejes en el modelo como vino
XF=2.285/2;KX=2.285/(XD-XT)
def _x(x): u=(x-(XD+XT)/2)*KX;return np.where(u<-XF,-XF+(u+XF)*.95,np.where(u>XF,XF+(u-XF)*1.035,u))
P=np.c_[_x(P[:,0]),(P[:,1]-.3728)*.9574+RF,(P[:,2]-.0082)*.979]
N=N/[KX,.9574,.979];N=N/(np.linalg.norm(N,axis=1,keepdims=True)+1e-12)
