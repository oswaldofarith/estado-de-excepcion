# El Cóndor de Tripo a metros, con las medidas de la lámina: trompa hacia +X, derecha hacia +Z, el piso en 0.
# uso desde los demás: base.carga() con W=<carpeta de trabajo, donde están condor.npz y condor-tex.png>
# Los puntos (px, py...) son los de las vistas recortadas de la lámina, al triple: de costado con la trompa a la izquierda, y de frente y de atrás.
import os,numpy as np
W=os.environ.get('W','w')
ANCHO,ALTO,LARGO=1.58,1.34,4.127
M=LARGO/3588;MV=ALTO/1191;CX=1893;SUELO=1305;RY=.287
XF=(CX-746)*M;XT=(CX-2818)*M
px=lambda x:CX-np.asarray(x)/M;py=lambda y:SUELO-np.asarray(y)/MV;mx=lambda p:(CX-np.asarray(p))*M;my=lambda p:(SUELO-np.asarray(p))*MV
MF=ANCHO/1449;MFV=ALTO/1191;CF=885;CA=885.5;SF=1293
fx=lambda z:CF-np.asarray(z)/MF;ax=lambda z:CA+np.asarray(z)/MF;fy=lambda y:SF-np.asarray(y)/MFV   # de frente y de atrás
mz=lambda p:(CF-np.asarray(p))*MF;mza=lambda p:(np.asarray(p)-CA)*MF;mfy=lambda p:(SF-np.asarray(p))*MFV
AZ=1.64
# Tripo lo hizo casi igual: estos puntos de costado (los del modelo y dónde están en la lámina) lo terminan de ajustar con una deformación suave
PUNTOS=[(210,672,205,655),(250,648,250,633),(300,630,300,610),(400,602,400,590),(500,582,500,572),(700,557,700,545),(900,540,900,528),(1100,531,1080,514),(1150,530,1140,511),(140,800,145,800),(195,690,190,690),(272,682,237,672),(218,818,190,808),(232,680,213,668),(190,812,163,805),(135,838,137,822),
 (97,890,97,890),(360,890,320,888),(200,862,200,856),(200,915,200,926),(245,970,230,978),(195,1000,200,995),(305,1100,300,1090),(430,1100,425,1088),(470,1080,428,1085),(482,1000,442,1000),(530,890,497,880),(640,808,605,798),(750,786,740,775),(870,805,850,795),(980,862,960,860),(1050,960,1022,950),(1078,1100,1052,1100),
 (1100,1132,1100,1130),(1600,1132,1600,1130),(2100,1132,2100,1128),(1300,570,1262,570),(1250,690,1220,690),(1247,850,1218,850),(1265,1110,1240,1110),(1700,203,1700,193),(1500,385,1488,372),(1400,480,1372,467),(1290,522,1268,516),(1205,502,1205,500),(1400,332,1400,330),(1620,172,1615,166),(1640,165,1640,156),(1800,125,1800,125),(1950,117,1950,117),(2200,115,2200,115),
 (1900,190,1900,177),(1900,217,1900,209),(1700,540,1700,533),(2100,540,2100,534),(1400,542,1355,536),(2185,540,2183,540),(2207,700,2208,700),(2202,950,2202,950),(2220,530,2220,528),(2790,530,2806,525),(2750,420,2768,420),
 (2500,125,2500,122),(2700,162,2700,150),(2745,188,2748,178),(2900,296,2900,279),(3000,360,3000,342),(3100,425,3100,410),(3200,492,3195,472),(3300,515,3300,490),(3400,533,3400,510),(3500,550,3500,530),(3550,560,3550,538),(3660,545,3668,527),(3645,610,3650,620),(3640,650,3650,655),(3485,680,3510,670),(3475,778,3500,770),(3645,680,3650,672),(3640,770,3640,770),
 (3445,853,3478,845),(3685,855,3690,845),(3600,830,3600,814),(3620,888,3620,883),(3605,895,3608,890),(3525,1040,3540,1012),(3110,1065,3135,1052),(3470,1040,3475,1022),(2515,1100,2515,1100),(2530,970,2524,970),(2700,802,2692,795),(2800,786,2800,775),(2900,787,2900,777),(3000,840,3018,832),(3060,930,3080,920),(3085,1000,3105,990),(3100,1060,3120,1052),
 (0,1305,0,1305),(750,1305,750,1305),(1800,1305,1800,1305),(2800,1305,2800,1305),(3800,1305,3800,1305),(0,0,0,0),(1900,0,1900,0),(3800,0,3800,0)]
def carga(cual='condor'):
    from scipy.interpolate import RBFInterpolator
    f=f'{W}/condor-metros.npz';D=np.load(f'{W}/condor.npz')
    if os.path.exists(f) and os.path.getmtime(f)>os.path.getmtime(__file__): E=np.load(f);P,N=E['P'],E['N']
    else:
        P=D['P'];lo,hi=P.min(0),P.max(0);e=np.array([LARGO/(hi[0]-lo[0]),ALTO/(hi[1]-lo[1]),AZ/(hi[2]-lo[2])]);P=(P-[(lo[0]+hi[0])/2,lo[1],(lo[2]+hi[2])/2])*e
        if PUNTOS:
            A=np.array(PUNTOS,float);a=np.c_[mx(A[:,0]),my(A[:,1])];b=np.c_[mx(A[:,2]),my(A[:,3])];g=RBFInterpolator(a,b-a,smoothing=2e-4,kernel='thin_plate_spline');q=np.concatenate([g(p) for p in np.array_split(P[:,:2],40)]);P=np.c_[P[:,:2]+q,P[:,2]]
            a=np.abs(P[:,2])/MF;tr=np.interp(a,(0,365,623,715,760),(0,360,639,700,735));t=np.clip((P[:,0]-1.45)/.3,0,1);t=t*t*(3-2*t);P[:,2]=np.sign(P[:,2])*MF*(a*.972*(1-t)+tr*t)  # el ancho: un poco menos en todo el carro, y los faros en su sitio
        N=D['N']/e;N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-12;np.savez(f,P=P,N=N)
    return P,N,D['UV'],D['F'],dict(XF=XF,XT=XT,r=RY,ID='m_aymesa_condor')
