# La Datsun de Tripo a metros, con las medidas de la lámina: trompa hacia +X, derecha hacia +Z, el piso en 0.
# uso desde los demás: base.carga() con W=<carpeta de trabajo, donde está camioneta.npz>
import os,numpy as np
W=os.environ.get('W','w')
M=4.14/1858;MV=1.395/653;CX=963;SUELO=692;XF=(CX-311)*M;XT=(CX-1456)*M;RY=.2755               # vista de costado: metros por punto a lo largo y a lo alto
px=lambda x:CX-np.asarray(x)/M;py=lambda y:SUELO-np.asarray(y)/MV;mx=lambda p:(CX-np.asarray(p))*M;my=lambda p:(SUELO-np.asarray(p))*MV
MF=1.495/1445;MFV=1.395/1333;fx=lambda z:751.5-np.asarray(z)/MF;ax=lambda z:751.5+np.asarray(z)/MF;fy=lambda y:1369-np.asarray(y)/MFV   # de frente y de atrás
mz=lambda p:(751.5-np.asarray(p))*MF;mfy=lambda p:(1369-np.asarray(p))*MFV
EX=((-.4918,mx(1892)),(-.2612,XT),(.3354,XF),(.4899,mx(34)))                                      # a lo largo: punto del modelo, metros de la lámina
def carga(cual='camioneta'):
    D=np.load(f'{W}/camioneta.npz');P=D['P'].copy();lo,hi=P.min(0),P.max(0);SY=1.395/(hi[1]-lo[1]);SZ=1.495/(hi[2]-lo[2]);a,b=np.array(EX).T;x=np.interp(P[:,0],a,b);sx=np.interp(P[:,0],(a[1:]+a[:-1])/2,np.diff(b)/np.diff(a))
    P=np.c_[x,(P[:,1]-lo[1])*SY,(P[:,2]-(hi[2]+lo[2])/2)*SZ];N=D['N']/np.c_[sx,np.full(len(x),SY),np.full(len(x),SZ)];N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-12
    return P,N,D['UV'],D['F'],dict(XF=XF,XT=XT,r=RY,ID='m_datsun_1200')
