# La cabina y la camioneta de Tripo a metros, con las medidas que salen de las láminas: trompa hacia +X, derecha hacia +Z, el piso en 0.
# uso desde los demás: base.carga() con W=<carpeta de trabajo, donde está camioneta.npz>
import os,numpy as np
W=os.environ.get('W','w')
M=.00501;XF=(587-188)*M;XT=(587-889)*M;SUELO=562                                  # de la lámina: metros por punto de la vista de costado
px=lambda x:587-np.asarray(x)/M;py=lambda y:SUELO-np.asarray(y)/M;mx=lambda p:(587-np.asarray(p))*M;my=lambda p:(SUELO-np.asarray(p))*M
MF=.00473;fx=lambda z:307.5-np.asarray(z)/MF;fy=lambda y:590-np.asarray(y)/MF;ax=lambda z:302+np.asarray(z)/MF  # vistas de frente y de atrás
SY,SZ=5.587,5.78
EX=((-.490,-2.836),(-.2697,XT),(-.1,-.4936),(.3348,2.0),(.38,2.254),(.4896,2.836))  # a lo largo: punto del modelo, metros de la lámina
def carga(cual='camioneta'):
    D=np.load(f'{W}/camioneta.npz');P=D['P'].copy();y0=P[:,1].min();a,b=np.array(EX).T;x=np.interp(P[:,0],a,b);sx=np.interp(P[:,0],(a[1:]+a[:-1])/2,np.diff(b)/np.diff(a))
    P=np.c_[x,(P[:,1]-y0)*SY,(P[:,2]-(P[:,2].max()+P[:,2].min())/2)*SZ];N=D['N']/np.c_[sx,np.full(len(x),SY),np.full(len(x),SZ)];N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-12
    return P,N,D['UV'],D['F'],dict(XF=XF,XT=XT,r=.5,cab=None,sy=SY,ID='m_chevrolet_kodiak_4x4')
