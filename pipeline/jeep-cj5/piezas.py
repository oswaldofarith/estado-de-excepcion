# Las piezas finas, hechas a mano con las medidas de la lámina: barra antivuelco, marco del parabrisas, parachoques de tubo, tumbaburros,
# neblineros, winche, espejos, volante. Así quedan redondas, derechas e iguales de los dos lados, y cuestan pocos triángulos.
# arma(lod) devuelve [(triángulos n×3×6: punto y normal, tono, pieza)]; lod 1 es la versión sencilla para verlo de lejos.
import numpy as np
from medidas import *
PIN,CRO,NEG,GOM,FON,AMA,ESP,PLA,VID='pintura','cromo','negro','goma','fondo','amarillo','espejo','plata','vidrio'
uni=lambda v:np.asarray(v,float)/(np.linalg.norm(v,axis=-1,keepdims=True)+1e-15)
def curva(pts,r,m=4):  # redondea las esquinas de una línea
    p=[np.array(q,float) for q in pts];o=[p[0]]
    for i in range(1,len(p)-1):
        a,b,c=p[i-1],p[i],p[i+1];u,v=uni(a-b),uni(c-b);al=np.arccos(np.clip(u@v,-1,1))
        if al>3.08 or r<=0 or m<1: o.append(b);continue
        t=min(r/np.tan(al/2),.49*np.linalg.norm(a-b),.49*np.linalg.norm(c-b));R=t*np.tan(al/2);ce=b+uni(u+v)*R/np.sin(al/2);e1=uni(b+u*t-ce);w=b+v*t-ce;th=np.pi-al;e2=uni(w-e1*(w@e1))
        o+=[ce+R*(np.cos(th*k/m)*e1+np.sin(th*k/m)*e2) for k in range(m+1)]
    return np.array(o+[p[-1]])
class Arma:
    def __init__(s,lod): s.L=[];s.lod=lod;s.k='body'
    def pon(s,T,N,c): s.L.append((np.concatenate([np.asarray(T,float),np.asarray(N,float)],-1),c,s.k))
    def quad(s,q,c,n=None):
        q=np.array(q,float);f=uni(np.cross(q[1]-q[0],q[2]-q[0])) if n is None else None;n=np.tile(f,(4,1)) if n is None else np.array(n,float)
        s.pon([q[[0,1,2]],q[[0,2,3]]],[n[[0,1,2]],n[[0,2,3]]],c)
    def malla(s,V,N,c,cierra=True):  # V: anillos × lados × 3
        n=V.shape[1];i=np.arange(n if cierra else n-1);j=(i+1)%n;T=[];M=[]
        for a in range(len(V)-1):
            for q in(((a,i),(a+1,j),(a+1,i)),((a,i),(a,j),(a+1,j))): T.append(np.stack([V[x] for x in q],1));M.append(np.stack([N[x] for x in q],1))
        T,M=np.concatenate(T),np.concatenate(M);k=np.linalg.norm(np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]),axis=1)>1e-9;T,M=T[k],M[k]
        f=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]);m=(f*M.mean(1)).sum(1)<0;T[m]=T[m][:,::-1];M[m]=M[m][:,::-1];s.pon(T,M,c)
    def tapa(s,A,d,c):  # A: un anillo, mirando hacia d
        n=len(A);T=np.array([A[[0,i,i+1]] for i in range(1,n-1)]);f=np.cross(T[0,1]-T[0,0],T[0,2]-T[0,0])
        if f@d<0: T=T[:,::-1]
        s.pon(T,np.broadcast_to(uni(d),T.shape),c)
    def tubo(s,pts,r,c,n=8,r_=0,m=4,tapas=(1,1)):
        if s.lod: n,m=4,1
        p=curva(pts,r_,m) if r_ else np.array(pts,float);d=np.array([uni(p[min(i+1,len(p)-1)]-p[max(i-1,0)]) for i in range(len(p))]);a=np.cross(d[0],[.11,1,.13]) if abs(d[0][1])<.9 else np.cross(d[0],[1,.1,.13]);a=uni(a);t=(np.arange(n)+.5)*2*np.pi/n;V=[];N=[]
        for q,e in zip(p,d): a=uni(a-e*(a@e));b=np.cross(e,a);h=np.cos(t)[:,None]*a+np.sin(t)[:,None]*b;V.append(q+r*h);N.append(h)
        s.malla(np.array(V),np.array(N),c)
        for k,o in((0,-1),(-1,1)):
            if tapas[k]: s.tapa(V[k],o*d[k],c)
    def torno(s,c,eje,perfil,tono,n=16):  # perfil: (radio, avance sobre el eje)
        if s.lod: n=8
        e=uni(eje);a=uni(np.cross(e,[0,1,0] if abs(e[1])<.9 else [1,0,0]));b=np.cross(e,a);t=np.arange(n)*2*np.pi/n;h=np.cos(t)[:,None]*a+np.sin(t)[:,None]*b;q=np.array(perfil,float)
        for (r0,z0),(r1,z1) in zip(q,q[1:]):  # cada tramo con su filo
            m=uni(h*(z1-z0)-e*(r1-r0)) if r1!=r0 or z1!=z0 else h;s.malla(np.array([c+e*z0+h*max(r0,1e-5),c+e*z1+h*max(r1,1e-5)]),np.array([m,m]),tono)
    def caja(s,x,y,z,c,inc=0,sin=()):  # inc: cuánto se angosta (x, z) la cara de arriba
        ix,iz=(inc,inc) if np.isscalar(inc) else inc;a=np.array([(X,Y,Z) for X in x for Y in y for Z in z],float);ce=a.mean(0);a[[2,3,6,7],0]+=np.sign(ce[0]-a[[2,3,6,7],0])*ix;a[[2,3,6,7],2]+=np.sign(ce[2]-a[[2,3,6,7],2])*iz
        for k,f in zip(('x0','x1','y0','y1','z0','z1'),((0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3))):
            if k not in sin:
                q=a[list(f)];n=np.cross(q[1]-q[0],q[2]-q[0]);s.quad(q if n@(q.mean(0)-ce)>0 else q[::-1],c)
def contorno(a0,a1,y0,y1,r,m):  # trapecio de esquinas redondas en (z,y); a0 medio ancho abajo, a1 arriba
    p=np.array([(-a0,y0),(a0,y0),(a1,y1),(-a1,y1)],float);q=np.concatenate([p[[-1]],p,p[[0]]]);return np.concatenate([curva(q[i:i+3],r,m)[1:-1] for i in range(4)])
def arma(lod=0):
    A=Arma(lod);S=(1,-1);m=1 if lod else 4
    # ---- barra antivuelco
    r=.0365;xa=-.806;yt=1.79-r
    A.tubo([(xa,.93,-.690),(xa,yt,-.648),(xa,yt,.648),(xa,.93,.690)],r,PIN,10,.13,5,(0,0))
    for s in S: A.tubo([(xa,1.549,s*.660),(-1.215,1.549,s*.664),(-1.545,1.29,s*.672),(-1.582,1.05,s*.675)],r*.94,PIN,10,.10,3,(0,0))
    if not lod:
        for s in S:
            A.caja((xa-.065,xa+.065),(.935,.955),(s*.69-.045,s*.69+.045),PIN)
    # ---- marco del parabrisas: el contorno de afuera y el del vidrio, unidos adelante y atrás
    y0,y1,X,g=PB['y0']-.02,PB['y1'],PB['x'],PB['grueso'];v0,v1=PB['vy'];e=uni(np.array([1.,.43,0]));fu=contorno(*PB['afuera'],y0,y1,.028,2 if not lod else 1);vi=contorno(*PB['vidrio'],v0,v1,.045,2 if not lod else 1)
    P3=lambda q,k:np.c_[X(q[:,1]),q[:,1],q[:,0]]+e*k;n=len(fu);h=g/2;M=np.ones((n,1))
    for k in S: A.malla(np.array([P3(fu,k*h),P3(vi,k*h)]),np.array([M*e*k]*2),PIN)
    nf=uni(np.c_[np.zeros(n),fu[:,1]-np.clip(fu[:,1],y0+.03,y1-.03),fu[:,0]-np.clip(fu[:,0],-.64,.64)]);A.malla(np.array([P3(fu,-h),P3(fu,h)]),np.array([nf,nf]),PIN)
    nv=-uni(np.c_[np.zeros(n),vi[:,1]-np.clip(vi[:,1],v0+.045,v1-.045),vi[:,0]-np.clip(vi[:,0],-.59,.59)]);A.malla(np.array([P3(vi,-h),P3(vi,h)]),np.array([nv,nv]),NEG)
    if not lod:
        ve=contorno(PB['vidrio'][0]+.013,PB['vidrio'][1]+.013,v0-.013,v1+.013,.055,2);vd=contorno(PB['vidrio'][0]-.006,PB['vidrio'][1]-.006,v0+.006,v1-.006,.040,2)
        for k in S: A.malla(np.array([P3(ve,k*(h+.003)),P3(vd,k*(h+.003))]),np.array([M*e*k]*2),NEG)          # empaque
        A.k='glass';q=P3(vi,0);A.tapa(q,e,VID);A.k='body'
        x=X(1.29)
    zz=np.array([0,.2,.36,.52,.64,.68,.715,.738]) if not lod else np.array([0,.36,.64,.738]);zz=np.r_[-zz[:0:-1],zz];yy=YC(zz)+.0015;nn=np.gradient(yy,zz);nn=uni(np.c_[0*zz,0*zz+1,-nn]);A.malla(np.array([np.c_[0*zz+x_,yy,zz] for x_ in(XC+.022,.085)]),np.array([nn,nn]),PIN,False)
    A.caja((.005,.160),(1.235,1.298),(-.712,.712),NEG,(.03,.004))                                              # el sello contra el torpedo
    if not lod:
        for s in S:   # esquineros cromados con sus tornillos, que sostienen el marco
            zz=s*.736;q=[(.135,1.205,zz+s*.012),(.030,1.205,zz+s*.012),(.018,1.285,zz+s*.010),(.0,1.415,s*.728),(.075,1.415,s*.728),(.150,1.285,zz+s*.010)]
            T=np.array(q);A.tapa(T,np.array([0,.1,s]),CRO);f=[(.172,1.19,s*.752),(.172,1.19,s*.655),(.165,1.265,s*.650),(.140,1.34,s*.668),(.108,1.415,s*.690),(.108,1.415,s*.735),(.158,1.285,s*.749)];A.tapa(np.array(f)+[.012,0,0],np.array([1,.3,0]),CRO)
            for y,z in((1.225,.70),(1.30,.70),(1.385,.712)): A.torno(np.array([.186-(y-1.19)*.28,y,s*z]),(1,.3,0),[(.007,0),(.006,.006),(0,.007)],CRO,6)
    # ---- parachoques de tubo, con sus soportes
    for y in(.630,.525): A.tubo([(1.633,y,-.752),(1.633,y,.752)],.0335,CRO,10)
    for y in(.590,.490): A.tubo([(-1.742,y,-.760),(-1.742,y,.760)],.0335,CRO,10)
    A.caja((1.20,1.605),(.470,.640),(-.44,-.33),NEG);A.caja((1.20,1.605),(.470,.640),(.33,.44),NEG);A.caja((1.36,1.50),(.47,.645),(-.34,.34),NEG)
    for s in S: A.caja((-1.715,-1.45),(.46,.62),(s*.36-.045,s*.36+.045),NEG)
    A.caja((-1.66,-1.50),(.47,.66),(-.62,.62),NEG);A.caja((-1.694,-1.655),(.655,.690),(-.762,.762),PIN)       # el filo de abajo de la compuerta
    # ---- tumbaburros
    A.tubo([(1.622,.645,-.395),(1.604,.80,-.362),(1.578,.905,-.29),(1.578,.905,.29),(1.604,.80,.362),(1.622,.645,.395)],.029,CRO,10,.10,4)
    # ---- neblineros, con sus tapas amarillas
    for s in S:
        c=np.array([1.50,1.040,s*.129]);A.torno(c,(1,0,0),[(.030,-.020),(.066,.010),(.085,.055),(.089,.060),(.089,.082)],NEG,18);A.torno(c,(1,0,0),[(.0875,.080),(.0875,.098),(.080,.106),(0,.110)],AMA,18)
        if not lod: A.caja((1.545,1.600),(.868,.955),(s*.129-.020,s*.129+.020),NEG)
    # ---- winche: motor, tambor y caja, sin letras; y el gancho
    c=np.array([1.535,.705,0]);A.caja((1.475,1.598),(.645,.668),(-.272,.272),NEG)
    if lod: A.caja((1.47,1.60),(.65,.80),(-.26,.26),NEG,(.02,.10))
    else:
        for s in S: A.torno(c+[0,0,s*.10],(0,0,s),[(.064,0),(.066,.012),(.066,.150),(.060,.168),(0,.170)],NEG,14)
        A.torno(c-[0,0,.10],(0,0,1),[(.050,0),(.050,.036),(.058,.036),(.058,.046),(.050,.046),(.050,.154),(.058,.154),(.058,.164),(.050,.164),(.050,.20)],GOM,12)
        A.caja((1.475,1.592),(.755,.826),(-.150,.150),NEG,(.018,.045));A.caja((1.48,1.585),(.738,.757),(-.262,.262),NEG,(0,.006))
        t=np.linspace(0,2*np.pi,13);A.tubo(np.c_[1.676+0*t,.668+.024*np.sin(t),.046*np.cos(t)],.0095,CRO,6,tapas=(0,0))
    # ---- espejos, los dos a la misma altura
    for s in S:
        ce=np.array([.100,1.388,s*.878]);t=(np.arange(16)+.5)*2*np.pi/16 if not lod else np.pi/4+np.arange(4)*np.pi/2;f=lambda x,a,b:np.c_[np.full(len(t),ce[0]+x),ce[1]+b*np.sign(np.sin(t))*np.abs(np.sin(t))**.45,ce[2]+a*np.sign(np.cos(t))*np.abs(np.cos(t))**.45]
        L=[(-.022,.074,.078),(-.016,.080,.084),(.006,.080,.084),(.030,.046,.050)];V=np.array([f(*l) for l in L]);rd=uni((V-ce)*[0,1,1]);N=np.array([rd[0],rd[1],uni(rd[2]+[.45,0,0]),uni(rd[3]*.6+[.8,0,0])]);A.malla(V,N,CRO);A.tapa(V[-1],np.array([1.,.35,0]),CRO)
        A.tapa(f(-.022,.074,.078),np.array([-1.,0,0]),GOM);A.tapa(f(-.0235,.066,.070),np.array([-1.,0,0]),ESP)
        if not lod: A.tubo([(.095,1.215,s*.745),(.110,1.240,s*.800),(.130,1.275,s*.868),(.136,1.335,s*.878),(.128,1.385,s*.878)],.0085,CRO,6,.03,2);A.tubo([(.10,1.205,s*.715),(.10,1.235,s*.772)],.013,CRO,6)
    # ---- volante, columna y espejo de adentro
    V_=np.array(VOLANTE['c']);e=uni(np.array(VOLANTE['eje']));R=VOLANTE['r'];a=np.array([0,0,1.]);b=uni(np.cross(a,e));b=b if b[1]>0 else -b;k=10 if lod else 22;t=np.arange(k+1)*2*np.pi/k;nn=5 if lod else 6
    V=[];N=[]
    for q in t: d=np.cos(q)*a+np.sin(q)*b;w=np.arange(nn)*2*np.pi/nn;H=np.cos(w)[:,None]*d+np.sin(w)[:,None]*e;V.append(V_+d*R+H*.0125);N.append(H)
    A.tubo([V_+e*.05,V_+e*.15],.040,CRO if not lod else NEG,10);A.tubo([V_+e*.145,V_+e*.36],.047,NEG,10)
    A.k='body' if lod else 'volante'  # de cerca va suelto: gira con las ruedas (abierto.js)
    A.malla(np.array(V),np.array(N),GOM);A.torno(V_+e*.05,-e,[(.040,-.01),(.045,.01),(.030,.025),(0,.028)],NEG,12)
    for q in(.12,np.pi-.12,-np.pi/2): A.tubo([V_+e*.035,V_+(np.cos(q)*a+np.sin(q)*b)*(R-.004)],.0085,PLA,5,tapas=(0,0))
    A.k='body'
    if not lod:
        ce=np.array([-.172,1.655,0]);A.caja((ce[0]-.010,ce[0]+.014),(1.628,1.682),(-.088,.088),NEG);A.quad([ce+[-.0115,-.022,-.082],ce+[-.0115,.022,-.082],ce+[-.0115,.022,.082],ce+[-.0115,-.022,.082]][::-1],ESP);A.tubo([ce,(-.105,1.690,0)],.007,NEG,5)
        # seguros del capó y bisagras del parabrisas
        for s in S: A.caja((1.335,1.375),(1.010,1.095),(s*.560-.012,s*.560+.012),CRO)
    # ---- soporte de la llanta de repuesto, puntas de escape, ejes y fondos oscuros
    A.caja((REP[0]+.03,-1.675),(.88,1.19),(-.13,.13),NEG);A.caja((-1.715,-1.675),(.84,1.27),(-.30,-.22),NEG) if not lod else None
    for s in S:
        if not lod: A.torno(np.array([-1.56,.388,s*.49]),(-1,0,0),[(.030,-.12),(.035,0),(.035,.07),(.030,.07),(.030,.02),(0,.02)],PLA,10)
    for x,y in XR:
        A.tubo([(x,y,-.60),(x,y,.60)],.045,FON,6,tapas=(0,0))
        for s in S: A.caja((x-.10,x+.10),(.33,.46),(s*.38-.10,s*.38+.10),FON)
        for s in S: A.torno(np.array([x,y,s*.545]),(0,0,s),[(.14,-.01),(.14,0),(0,.001)],FON,10)
        if not lod: A.torno(np.array([x,y,(.06 if x>0 else 0)]),(1,0,0),[(0,-.13),(.09,-.09),(.125,0),(.09,.09),(0,.13)],FON,8)
    return A.L
if __name__=='__main__':
    for l in(0,1): q=arma(l);print(l,sum(len(t) for t,*_ in q))
