# El vagón, todo hecho a mano sobre las medidas de la lámina. uso: python3 vagon.py <foto del aro> <salida>
import sys,json,numpy as np
from piezas import *
AROF,OUT=sys.argv[1:3]
X=lambda p:(996-np.asarray(p,float))/409.2
Y=lambda p:(945-np.asarray(p,float))/409.2
s=Pieza('gusanito_vagon')
# ---- el contorno de medio casco visto de arriba: la proa redonda y la cola más cuadrada
W,XF,XR=.81,1.645,-1.655
def curva(x0,sg,E,p,n=60): a=np.linspace(0,np.pi/2,n);return np.c_[x0-sg*E+sg*E*np.cos(a)**(2/p),W*np.sin(a)**(2/p)]
c=np.vstack([curva(XF,1,.80,2.35),curva(XR,-1,.50,3.0)[::-1]]);S=np.r_[0,np.cumsum(np.hypot(*np.diff(c,axis=0).T))];q=np.linspace(0,S[-1],500);xz=np.c_[np.interp(q,S,c[:,0]),np.interp(q,S,c[:,1])]
t=np.gradient(xz,axis=0);N=normaliza(np.c_[t[:,1],-t[:,0]])*-1;N*=np.sign(N[:,0:1]*0+(N*(xz/[2,1])).sum(1,keepdims=True));N[0]=(1,0);N[-1]=(-1,0)
con=dict(s=q,x=xz[:,0],z=xz[:,1],nx=N[:,0],nz=N[:,1]);SM=q[-1];sx=lambda x:np.interp(-np.asarray(x,float),-xz[:,0],q)
YM,YB=1.10,.340
yy=Y([805,790,770,740,700,680,640,600,560,500]);fr=np.array([.44,.37,.30,.20,.08,.05,.01,0,.01,.07]);tr=np.array([.32,.22,.15,.08,.02,0,0,0,.01,.05]);la=np.interp(yy,[.34,.40,.46,.55,.66,.9,1.05],[.15,.09,.05,.018,0,0,.018])
def met(S_,Y_,nx,nz): a=np.abs(nx)**1.5;e=np.where(nx>0,np.interp(Y_,yy,fr),np.interp(Y_,yy,tr));return a*e+(1-a)*np.interp(Y_,yy,la)
TOPE=[(355,500),(385,508),(430,519),(540,538),(600,546),(640,549),(655,556),(662,575),(667,600),(675,625),(695,645),(725,652),(752,649),(775,635),(790,605),(800,575),(815,555),(838,544),(900,536),(945,530),(958,536),(963,560),(967,590),(974,615),(988,635),(1020,645),(1048,641),(1072,622),(1088,590),(1100,562),(1118,543),(1160,532),(1235,523),(1250,529),(1257,555),(1262,582),(1276,598),(1310,604),(1342,600),(1368,585),(1385,560),(1400,537),(1425,521),(1480,514),(1560,508),(1645,505)]
tp=suaviza([(float(sx(X(a))),float(Y(b))) for a,b in TOPE],8);tp[:,0]=np.maximum.accumulate(tp[:,0]);tp=np.vstack([[0,Y(497)],[.2,Y(498)],tp[tp[:,0]>.34],[SM-.3,Y(505)],[SM,Y(505)]])
# ---- el dibujo del costado, desde la mitad de la proa hasta la mitad de la cola
def a(p): p=np.asarray(p,float);return np.stack([sx(X(p[...,0])),Y(p[...,1])],-1)
DEN=430;li=Lienzo(SM,YB,YM,DEN,a)
def ola(pts,f,r): l=np.array(a(pts));l=l[(l[:,0]>.47)&(l[:,0]<SM-.47)];return suaviza(np.vstack([[(-.37,f[1]),(0,f[0]),(.37,f[1])],l,[(SM-.41,r[1]),(SM,r[0]),(SM+.4,r[1])]]),14)
up=ola([(400,660),(450,678),(500,672),(560,663),(620,680),(680,715),(730,727),(780,718),(830,695),(880,688),(940,700),(1000,725),(1050,727),(1110,712),(1170,683),(1230,650),(1290,630),(1350,626),(1410,640),(1470,672),(1520,685),(1570,672),(1620,650)],(.660,.765),(.670,.757))
dn=ola([(400,695),(450,709),(500,702),(560,691),(620,706),(680,740),(730,752),(780,745),(830,722),(880,714),(940,727),(1000,750),(1050,752),(1110,740),(1170,716),(1230,690),(1290,672),(1350,668),(1410,675),(1470,702),(1520,713),(1570,702),(1620,681)],(.590,.695),(.600,.687))
li.poli(np.vstack([up,[(SM,0),(0,0)]]),AMAR);li.poli(np.vstack([dn,[(SM,0),(0,0)]]),ROSA)
f=(70,52,30);m=1/409.2
li.flor((870,610),31*m,17*m,13*m,ROSA,f,0);li.flor((1162,606),31*m,17*m,13*m,AZUL,f,90);li.flor((1510,606),39*m,21*m,17*m,ROSA,f,90)
li.gota((532,583),(560,627),16*m,AMAR,f);li.gota((490,632),(551,648),16*m,ROSA,f);li.gota((597,604),(650,683),22*m,AZUL,f);li.gota((1054,692),(1108,643),19*m,ROSA,f)
for p,r,col in(((793,675),20,AMAR),((716,699),15,AZUL),((561,725),19,AZUL),((935,670),14,AZUL),((928,563),12,AMAR),((997,693),11,AMAR),((1220,559),13,AMAR),((1430,561),13,AMAR),((1576,551),12,AMAR)): li.circ(p,r*m,col,f)
im=li.listo();s.hoja('flanco',im,.5);s.hoja('verdin',tuple(np.array(VERDE)*.55),.12);s.cenefa(False);s.rueda('wheel',.293,.235,Image.open(AROF))
# ---- lo que se arma: cerca (body) y lejos (far)
XA,YA=-.81,.300
def arma(k,cerca):
    r0=.345
    def bajo(S_): x=np.interp(S_,q,xz[:,0]);b=np.full(len(S_),YB);m=np.abs(x-XA)<r0;b[m]=np.maximum(YB,YA+np.sqrt(r0**2-(x[m]-XA)**2));return b
    s.casco(k,con,tp,bajo,met,'flanco',YM,YB,.44,filas=6 if cerca else 2,e=.0035 if cerca else .02,vueltas=4 if cerca else 2,forzados=[float(sx(x)) for x in((1.4,1.1,.8,XA+r0,XA+r0*.97,XA+r0*.85,XA+r0*.5,XA,XA-r0*.5,XA-r0*.85,XA-r0*.97,XA-r0,-1.45) if cerca else(1.2,.8,XA+r0,XA+r0*.8,XA,XA-r0*.8,XA-r0,-1.4))]+[.25,.5,SM-.25,SM-.5]+([.12,.38,.62,SM-.12,SM-.38,SM-.62] if cerca else []))
    i0=s.desde(k);e=[V3(con['x'][i]-con['nx'][i]*float(met(q[i],YB,con['nx'][i],con['nz'][i])),YB+.002,max(con['z'][i]-con['nz'][i]*float(met(q[i],YB,con['nx'][i],con['nz'][i])),0)) for i in np.linspace(0,499,24 if cerca else 10).astype(int)]
    for u,v in zip(e,e[1:]): s.quad(k,[u,v,v*[1,1,0],u*[1,1,0]][::-1] if u[0]>v[0] else [u,v,v*[1,1,0],u*[1,1,0]],'sombra')
    s.espejo(k,i0)
    s.arco(k,XA,YA,.345,.435,.72,.885,11,169,14 if cerca else 6)
    i0=s.desde(k);s.bloque(k,(X(1182),X(600)),(Y(812),Y(771)),(.60,.880),.022,'rosa')
    if cerca: s.bloque(k,(-1.22,-1.13),(.335,.42),(.60,.84),.02,'rosa')
    s.espejo(k,i0)
    # bancas
    for xb in(.150,-.567,-1.270):
        L=np.array([[1,-.20,0],[.20,1,0],[0,0,1.]]);L[:2]/=np.hypot(1,.20)
        if cerca: s.bloque(k,(-.055,.055),(-.02,.46),(-.66,.66),.045,'mora',R=L,t=(xb+.07,.77,0),sin='y');s.bloque(k,(xb+.06,xb+.50),(.70,.83),(-.66,.66),.045,'mora');s.caja(k,(xb+.02,xb+.44),(.44,.71),(-.66,.66),'verdin','y');s.caja(k,(xb-.03,xb+.02),(.44,.84),(-.70,.70),'verdin','y')
        else: s.caja(k,(xb-.05,xb+.06),(.45,1.22),(-.66,.66),'mora','y');s.caja(k,(xb+.06,xb+.50),(.45,.82),(-.66,.66),'mora','yx')
    # postes y tornapuntas
    yt=Y(178)
    for xp in(.875,-1.348):
        i0=s.desde(k)
        if cerca: s.bloque(k,(xp-.042,xp+.042),(.60,yt+.02),(.655,.735),.018,'verde',sin='yY')
        else: s.caja(k,(xp-.042,xp+.042),(.60,yt),(.655,.735),'verde','yY')
        if cerca:
            for g in(1,-1): esq=xp*g>0; s.tubo(k,[(xp,1.49,.695),(xp+g*(.20 if esq else .30),yt-.03,.60 if esq else .695)],.028,6,'verde') # el de la esquina, metido: la cenefa va en curva
            s.tubo(k,[(xp,1.50,.69),(xp,yt-.005,.44)],.026,6,'verde')
        s.espejo(k,i0)
        if cerca: s.caja(k,(xp-.03,xp+.03),(yt-.03,yt+.02),(-.70,.70),'verde')
    nn=dict(nz=9,nr=5,na=3,nc=4) if cerca else dict(nz=4,nr=3,na=1,nc=2);s.seg=6 if cerca else 2
    R=[float(X(x)) for x in(632,804,980,1158,1333,1505)]
    s.techo(k,X(352),X(1740),.855,yt,Y(37)-yt,(X(352)-R[0],R[5]-X(1740)),[(R[0],'a'),(R[1],'y'),(R[2],'r'),(R[3],'a'),(R[4],'y')],('yar','yar'),.140,False,.155 if cerca else .31,p=2.1,**nn)
    # chasis, lanza, eje y gancho
    s.caja(k,(X(1190),X(604)),(.272,.345),(-.52,.52),'negro');s.caja(k,(X(480),X(128)),(.335,.420),(-.045,.045),'negro')
    if cerca:
        s.bloque(k,(X(133),X(115)),(.320,.435),(-.06,.06),.01,'negro');s.tubo(k,[(2.15,.378,0),(2.235,.378,0)],.02,6,'negro');a_=np.linspace(0,2*np.pi,13)[:-1];s.tubo(k,[(2.285+.055*np.cos(t),.378,.055*np.sin(t)) for t in a_],.018,6,'negro',cierra=True)
        s.bloque(k,(X(182),X(172)),(.305,.435),(-.02,.02),.005,'negro')
        s.caja(k,(1.28,1.34),(.42,.47),(-.08,.08),'negro')
        s.bloque(k,(-1.625,-1.60),(.40,.56),(-.07,.07),.01,'negro');s.tubo(k,[(-1.61,.49,0),(-1.70,.49,0)],.030,6,'negro');ga=suaviza([(-1.69,.49,0),(-1.712,.43,0),(-1.760,.408,0),(-1.800,.440,0),(-1.805,.50,0),(-1.775,.545,0),(-1.735,.55,0)],3);s.tubo(k,ga,.022,6,'negro',tapas=True)
        s.tubo(k,[(XA,.293,-.70),(XA,.293,.70)],.038,8,'negro');s.torno(k,[(1e-4,.11),(.06,.10),(.095,0),(.06,-.10),(1e-4,-.11)],10,'negro',cen=(XA,.293,0),eje='x')
        i0=s.desde(k);s.bloque(k,(XA-.045,XA+.045),(.21,.34),(.47,.55),.01,'negro');s.tubo(k,[(XA+.50,.285,.50),(XA,.325,.50),(XA-.50,.30,.50)],.02,5,'negro');s.bloque(k,(XA-.53,XA-.47),(.26,.35),(.46,.54),.01,'negro');s.espejo(k,i0)
    # faros de atrás: aro de cromo y lente
    zl,yl,rl=.63,.885,.060;i=np.abs(xz[250:,1]-zl).argmin()+250;n=V3(con['nx'][i],0,con['nz'][i]);n=normaliza(n+V3(-.35,0,0));p=V3(con['x'][i],yl,con['z'][i])-V3(con['nx'][i],0,con['nz'][i])*float(met(q[i],yl,con['nx'][i],con['nz'][i]))
    Rm=np.stack([np.cross(V3(0,1,0),n),V3(0,1,0),n],1)
    if cerca:
        i0=s.desde(k);s.torno(k,[(rl,.022),(rl+.010,.026),(rl+.020,.016),(rl+.022,-.03)],16,'cromo');s.mueve(k,i0,Rm,p);s.espejo(k,i0);i0=s.desde(k);s.torno(k,[(1e-4,.021),(rl,.019)],16,'rojo');s.mueve(k,i0,Rm,p);s.espejo(k,i0)
        i0=s.desde('tail');s.torno('tail',[(1e-4,.034),(rl*.6,.031),(rl,.022)],14,'rojo');s.mueve('tail',i0,Rm,p);s.espejo('tail',i0)
    else: i0=s.desde(k);s.torno(k,[(1e-4,.02),(rl+.02,.015)],8,'rojo');s.mueve(k,i0,Rm,p);s.espejo(k,i0)
arma('body',True);ce=s.cen;arma('far',False)
# bombillos: uno en cada punta de la cenefa (los enciende el juego)
def focos(ce,y,paso,d=.030,r=.020):
    Q=ce['q'];o=[]
    for v in np.arange(paso/2,Q[-1],paso): x,z=[float(np.interp(v,Q,ce['xz'][:,i])) for i in(0,1)];n=[float(np.interp(v,Q,ce['N'][:,i])) for i in(0,1)];o.append([round(x+n[0]*d,3),y,round(z+n[1]*d,3),round(n[0],2),round(n[1],2),r])
    return o
s.reserva(2000);s.ocupa()
s.guarda(OUT,dict(wheel=dict(r=.293,pos=[[XA,.293,.765],[XA,.293,-.765]]),hitch=dict(ojo=2.33,atras=-1.755),focos=focos(ce,round(float(Y(178))-.035,3),.31),asientos=[[xb+.26,.83,z] for xb in(.150,-.567,-1.270) for z in(-.43,0,.43)]),alto=640)
