# La cabina de Tripo a metros, con las medidas que salen de la lámina: trompa hacia +X, derecha hacia +Z, el piso en 0.
# uso desde los demás: base.carga() con W=<carpeta de trabajo, donde está cabina.npz>
import os,numpy as np
W=os.environ.get('W','w')
M=.006555;CX=520.7;SUELO=1063;MF=.0064;CF=522.7                                       # metros por punto de la lámina (ancho de 2000): costado y frente
mx=lambda p:(CX-np.asarray(p))*M;my=lambda p:(SUELO-np.asarray(p))*M;px=lambda x:CX-np.asarray(x)/M;py=lambda y:SUELO-np.asarray(y)/M
fz=lambda p:(CF-np.asarray(p))*MF;fy=lambda p:(531-np.asarray(p))*MF;fpx=lambda z:CF-np.asarray(z)/MF;fpy=lambda y:531-np.asarray(y)/MF
XF,XT,RY=float(mx(262)),float(mx(704)),.384
CAB=dict(x=(float(mx(348.3)),float(mx(100.4))),y=(float(my(1005)),float(my(725.6))),z=.982)  # de dónde a dónde va la cabina
def carga(cual='cabina'):
    D=np.load(f'{W}/cabina.npz');P=D['P'].copy();a,b=P.min(0),P.max(0);s=np.array([(CAB['x'][1]-CAB['x'][0])/(b[0]-a[0]),(CAB['y'][1]-CAB['y'][0])/(b[1]-a[1]),2*CAB['z']/(b[2]-a[2])])
    P=(P-[a[0],a[1],(a[2]+b[2])/2])*s+[CAB['x'][0],CAB['y'][0],0];N=D['N']/s;N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-12
    return P,N,D['UV'],D['F'],dict(XF=XF,XT=XT,r=RY,cab=None,ID='m_hino_dutro')
