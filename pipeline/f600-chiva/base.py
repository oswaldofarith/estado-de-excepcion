# Los modelos de Tripo a metros, con las medidas que salen de las láminas: trompa hacia +X, derecha hacia +Z, el piso en 0.
# uso desde los demás: base.carga('f600' | 'chiva') con W=<carpeta de trabajo, donde está <cual>.npz>
import os,numpy as np
W=os.environ.get('W','w')
# xf, xt: eje de adelante y de atrás en el modelo; XF, XT: en metros, según la lámina; cab: dónde termina la cabina
CAMION=dict(
 f600=dict(xf=.3394,xt=-.2613,XF=2.427,XT=-1.701,cab=None,sy=6.57,sz=6.0,r=.516,ID='m_ford_f_600'),
 chiva=dict(xf=.3376,xt=-.2649,XF=2.918,XT=-1.638,cab=(.0555,1.04),sy=6.53,sz=6.75,r=.485,ID='m_chiva_fiestera'))
def carga(cual):
    c=CAMION[cual];D=np.load(f'{W}/{cual}.npz');P=D['P'].copy();X=P[:,0].copy();y0=P[:,1].min()
    if c['cab']:  # la cabina va a su medida y el chasis se estira hasta el eje de atrás
        a,A=c['cab'];k1=(c['XF']-A)/(c['xf']-a);k2=(A-c['XT'])/(a-c['xt']);x=np.where(X>a,A+(X-a)*k1,A+(X-a)*k2);sx=np.where(X>a,k1,k2)
    else: k=(c['XF']-c['XT'])/(c['xf']-c['xt']);x=c['XF']+(X-c['xf'])*k;sx=np.full(len(X),k)
    P=np.c_[x,(P[:,1]-y0)*c['sy'],(P[:,2]-(P[:,2].max()+P[:,2].min())/2)*c['sz']]
    N=D['N']/np.c_[sx,np.full(len(X),c['sy']),np.full(len(X),c['sz'])];N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-12
    return P,N,D['UV'],D['F'],c
