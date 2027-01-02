# La cabeza: la trompa con la cara sale de Tripo (corta.py) y todo lo demás está hecho a mano sobre la lámina.
# uso: python3 cabeza.py <carpeta con trompa.npz> <tex0.png> <foto del aro> <salida>
import sys,json,numpy as np
from piezas import *
W_,TEXF,AROF,OUT=sys.argv[1:5]
X=lambda p:(618-np.asarray(p,float))/275
Y=lambda p:(638-np.asarray(p,float))/275
T=np.load(W_+'/trompa.npz');s=Pieza('gusanito_cabeza');s.P,s.N,s.UV,s.F=T['P'],T['N'],T['UV'],T['F'].astype(np.int64);s.TX=np.asarray(Image.open(TEXF).convert('RGB'))
D={k:T[k] for k in('bodyV','bodyF','farV','farF')};no=np.array([[1.,.9,.0],[1.01,.9,0],[1.,.91,0]])
for k in('doorR','doorL'): D[k+'V'],D[k+'F']=no,np.array([[0,1,2]])
s.D=D
# ---- el contorno de medio casco: recto por el costado y redondo en la esquina de atrás
W,XF,XR,RC=.805,.606,-2.050,.27
t=np.linspace(0,np.pi/2,40);c=np.vstack([[(XF,W)],np.c_[XR+RC-RC*np.sin(t),W-RC+RC*np.cos(t)],[(XR-.01,0)]]);S=np.r_[0,np.cumsum(np.hypot(*np.diff(c,axis=0).T))];q=np.linspace(0,S[-1],600);xz=np.c_[np.interp(q,S,c[:,0]),np.interp(q,S,c[:,1])]
t=np.gradient(xz,axis=0);N=normaliza(np.c_[t[:,1],-t[:,0]]);N*=np.sign((N*(xz-[-.7,0])*[.3,1]).sum(1))[:,None];con=dict(s=q,x=xz[:,0],z=xz[:,1],nx=N[:,0],nz=N[:,1]);SM=q[-1]
U=lambda px:XF-X(px)  # los puntos de la lámina, desenrollados hacia atrás
def met(S_,Y_,nx,nz): a=np.abs(nx)**1.5;e=np.interp(Y_,[.37,.55,.80,.95,1.05,1.14],[.03,.0,.0,.02,.05,.11]);la=np.interp(Y_,[.26,.5,.8,1.0,1.2],[.03,0,0,.006,.035]);return a*e+(1-a)*la
TOPE=[(452,302),(480,301),(494,301),(501,306),(504,325),(506,350),(508,372),(514,392),(526,406),(545,412),(590,413),(622,412),(645,407),(660,395),(668,378),(672,352),(678,336),(690,325),(710,320),(740,318),(780,317),(788,322),(790,340),(790,400),(791,435),(797,449),(815,452),(832,449),(848,436),(868,412),(892,388),(906,366),(916,346),(930,330),(950,321),(985,318),(1040,319),(1100,323),(1140,328),(1180,338),(1220,347),(1260,350)]
tp=suaviza([(float(U(a)),float(Y(b))) for a,b in TOPE],8);tp[:,0]=np.maximum.accumulate(np.maximum(tp[:,0],0));tp=np.vstack([tp,[SM,tp[-1,1]]]);YM,YB=1.26,.262
XA,YA,RA=-1.233,.327,.395
def bajo(S_):
    x=XF-S_;b=np.full(len(S_),YB);m=np.abs(x-XA)<RA;b[m]=YA+np.sqrt(RA**2-(x[m]-XA)**2);b=np.where(x<XA-RA,.375,b);return b
# ---- el dibujo del costado, del filo de la trompa a la mitad de la compuerta
L=lambda p:np.asarray(p,float)/2+[440,0]
def a(p): p=np.asarray(p,float);return np.stack([U(p[...,0]),Y(p[...,1])],-1)
up=[(0,848),(40,870),(80,912),(130,938),(200,942),(270,945),(330,955),(380,945),(420,925),(460,912),(530,905),(590,905),(640,915),(690,940),(740,952),(780,945),(820,910),(850,865),(890,825),(930,805),(980,792),(1040,778),(1090,757),(1130,768),(1170,800),(1230,815),(1290,850),(1330,863),(1390,870),(1430,898),(1490,935),(1560,958),(1640,968),(1760,972),(1880,974),(2000,974)]
dn=[(0,935),(40,965),(80,990),(130,1012),(180,1022),(230,1015),(280,990),(330,990),(380,995),(420,985),(465,980),(520,1000),(570,1012),(630,1003),(680,990),(740,1000),(790,990),(820,940),(850,890),(900,850),(960,825),(1040,805),(1120,808),(1180,840),(1230,875),(1290,910),(1340,915),(1400,915),(1440,940),(1490,965),(1560,984),(1640,993),(1760,997),(1880,1000),(2000,1000)]
li=Lienzo(SM,YB,YM,440,lambda p:a(L(p)));u_,d_=[suaviza(a(L(np.array(z))),12) for z in(up,dn)];u_=np.vstack([[(-1,u_[0,1])],u_]);d_=np.vstack([[(-1,d_[0,1])],d_])
li.poli(np.vstack([u_,[(9,0),(-1,0)]]),AMAR);li.poli(np.vstack([d_,[(9,0),(-1,0)]]),ROSA);m=1/550
li.raya(a(L(suaviza([(35,600),(35,840),(35,1020),(48,1062),(90,1072),(400,1073),(790,1073)],8))),(90,30,64),4);li.raya(a(L(suaviza([(127,750),(126,880),(128,970),(150,1018),(200,1030),(268,1030)],8))),(40,60,24),5)
li.flor((575,777),57*m,33*m,27*m,ROSA);li.flor((205,925),37*m,22*m,17*m,ROSA);li.flor((1038,729),42*m,25*m,20*m,ROSA)
li.gota((76,822),(104,892),23*m,AMAR);li.gota((372,892),(332,957),24*m,ROSA);li.gota((1183,712),(1181,788),26*m,AZUL);li.gota((1312,728),(1241,803),33*m,AMAR);li.gota((1375,806),(1302,838),25*m,AZUL);li.circ((480,911),31*m,AZUL);li.circ((582,938),44*m,AZUL)
# la compuerta de atrás: su línea
h=SM-.51;li.raya(suaviza([(h,1.2),(h,.90),(h+.012,.70),(h+.06,.625),(h+.16,.605),(SM,.60)],8),(46,84,24),5)
im=li.listo(.10)
# el verde y el rosa de la mano, llevados a los de la trompa donde se juntan
C_=s.P[s.F].mean(1);fn=normaliza(np.cross(s.P[s.F[:,1]]-s.P[s.F[:,0]],s.P[s.F[:,2]]-s.P[s.F[:,0]]));col=lambda k:np.median(s.TX[(s.UV[s.F[k]].mean(1)[:,1]*4096).astype(int).clip(0,4095),(s.UV[s.F[k]].mean(1)[:,0]*4096).astype(int).clip(0,4095)],0)
ca=(C_[:,0]<.80)&(np.abs(fn[:,2])>.5);print('verde de la trompa',col(ca&(C_[:,1]>.90)&(C_[:,1]<1.02)),'amarillo',col(ca&(C_[:,1]>.68)&(C_[:,1]<.74)),'rosa',col(ca&(C_[:,1]<.45)))
s.hoja('flanco',im,.5);s.hoja('verdin',tuple(np.array(VERDE)*.55),.12);s.cenefa(True);s.rueda('wheel',.327,.25,Image.open(AROF))
def inc(g): g=np.radians(g);return np.array([[np.cos(g),-np.sin(g),0],[np.sin(g),np.cos(g),0],[0,0,1]])
def arma(k,cerca):
    fz=[XF-x for x in(XA+RA-.001,XA+RA*.97,XA+RA*.85,XA+RA*.5,XA,XA-RA*.5,XA-RA*.85,XA-RA*.97,XA-RA+.001)]
    s.casco(k,con,tp,bajo,met,'flanco',YM,YB,.56,filas=6 if cerca else 2,e=.0035 if cerca else .02,vueltas=4 if cerca else 2,forzados=fz[::1 if cerca else 2]+([2.55,2.62,2.7,2.78,2.86,3.0,3.2] if cerca else [2.6,2.75,2.9]))
    s.arco(k,XA,YA,.385,.490,.78,.905,-4,184,14 if cerca else 6,dentro=.45)
    s.arco(k,1.091,YA,.386,.455,.76,.868,34,182,14 if cerca else 6,dentro=.45)  # debajo de la aleta de la trompa: su hueco
    s.caja(k,(.56,.606),(.265,1.08),(-.72,.72),'sombra','xyY');i0=s.desde(k);s.bloque(k,(.585,.66),(.262,.345),(.60,.870),.02,'rosa');s.espejo(k,i0)
    i0=s.desde(k);s.bloque(k,(XA+.40,.60),(.262,.345),(.60,.875),.022,'rosa')
    if cerca:
        for u0,u1 in((572,663),(768,835)): s.bloque(k,(X(u1),X(u0)),(.428,.484),(.76,.930),.017,'rosa')
    s.espejo(k,i0);s.bloque(k,(-2.145,XA-.44),(.372,.530),(-.895,.895),.032,'rosa')
    # el tablero, la caja del volante, el capó de atrás del parabrisas y la cubierta de la cola
    i0=s.desde(k);s.quad(k,[V3(.66,1.195,0),V3(.66,1.17,.77),V3(.44,1.205,.77),V3(.44,1.225,0)],'verde');s.espejo(k,i0)
    s.caja(k,(.30,.455),(.93,1.205),(-.74,.74),'negro');s.caja(k,(.42,.455),(.56,1.0),(-.74,.74),'negro')
    s.caja(k,(-1.84,-1.40),(.60,1.02),(-.735,.735),'verdin','yz');s.caja(k,(-1.985,-1.84),(.60,1.02),(-.60,.60),'verdin','yz')
    # bancas: la de adelante con su espaldar verde y la de atrás
    R=inc(11)
    for xb,ya,bq in((-.515,1.345,(-.565,-.52)),(-1.31,1.345,(-1.43,-1.335))):
        if cerca:
            s.bloque(k,(-.06,.06),(-.04,.39),(-.62,.62),.05,'mora',R=R,t=(xb+.095,.965,0),sin='y');s.bloque(k,(xb+.10,xb+.565),(.815,.958),(-.62,.62),.05,'mora');s.caja(k,(xb+.06,xb+.52),(.56,.83),(-.62,.62),'verdin','y')
        else: s.caja(k,(xb-.02,xb+.10),(.60,1.34),(-.62,.62),'mora','y');s.caja(k,(xb+.10,xb+.56),(.56,.955),(-.62,.62),'mora','yx')
    s.bloque(k,(-.625,-.535),(.57,1.40),(-.765,.765),.035,'verde',sin='y')
    s.bloque(k,(-1.435,-1.345),(.90,1.345),(-.66,.66),.04,'verde',sin='y')
    # parabrisas: dos parantes inclinados, el travesaño y el marco negro; el vidrio va aparte
    yt=Y(122);g=np.array([X(545)-X(494),yt-1.20]);gr=np.degrees(np.arctan2(-g[0],g[1]));gl=float(np.hypot(*g));Rp=inc(gr);o=(X(494)-.045,1.20,0)
    i0=s.desde(k);s.bloque(k,(-.055,.055),(-.06,gl),(.665,.755),.022,'verde',R=Rp,t=o,sin='yY');s.espejo(k,i0)
    s.bloque(k,(-.05,.05),(.50,gl),(-.70,.70),.02,'verde',R=Rp,t=o);s.bloque(k,(-.05,.05),(-.06,.05),(-.70,.70),.02,'verde',R=Rp,t=o)
    if cerca:
        for b in(((.03,.055),(.045,.075),(-.672,.672)),((.03,.055),(.475,.505),(-.672,.672))): s.bloque(k,*b,.01,'negro',R=Rp,t=o)
        i0=s.desde(k);s.bloque(k,(.03,.055),(.045,.505),(.645,.672),.01,'negro',R=Rp,t=o);s.espejo(k,i0)
        s.bloque(k,(-.10,-.075),(.40,.46),(-.13,.13),.012,'cromo',R=Rp,t=o)
    q=[V3(.035,.05,-.66),V3(.035,.05,.66),V3(.035,.495,.66),V3(.035,.495,-.66)];q=[Rp@v+V3(*o) for v in q]
    if cerca: s.quad('glass',q[::-1],'vidrio',dos=True)
    else: s.quad(k,q[::-1],'vidrio',dos=True)
    # postes de atrás
    i0=s.desde(k)
    if cerca: s.bloque(k,(-1.895,-1.800),(1.0,yt+.02),(.655,.745),.02,'verde',sin='yY')
    else: s.caja(k,(-1.895,-1.80),(1.0,yt),(.655,.745),'verde','yY')
    s.espejo(k,i0)
    nn=dict(nz=9,nr=5,na=3,nc=4) if cerca else dict(nz=4,nr=3,na=1,nc=2);s.seg=6 if cerca else 2;XX=lambda p:float(X(p))
    s.techo(k,XX(462),XX(1203),.855,yt,Y(22)-yt,(XX(462)-XX(608),XX(1072)-XX(1203)),[(XX(608),'a'),(XX(725),'y'),(XX(842),'y'),(XX(960),'a')],('yar','yar'),.140,True,.19 if cerca else .38,comba=.014,**nn)
    # espejos
    i0=s.desde(k)
    if cerca:
        s.bloque(k,(.315,.385),(1.18,1.475),(.785,.925),.03,'negro');s.quad(k,[V3(.313,1.20,.80),V3(.313,1.20,.91),V3(.313,1.455,.91),V3(.313,1.455,.80)],'cromo');s.tubo(k,[(.36,1.55,.72),(.36,1.55,.80),(.36,1.53,.83),(.36,1.44,.835)],.012,5,'negro');s.tubo(k,[(.38,1.10,.74),(.37,1.11,.82),(.36,1.14,.835),(.36,1.22,.835)],.012,5,'negro')
    else: s.caja(k,(.315,.385),(1.18,1.475),(.785,.925),'negro')
    s.espejo(k,i0)
    # antenas
    i0=s.desde(k);pu=suaviza([(1.548,1.33,.165),(1.575,1.45,.205),(1.615,1.565,.262),(1.69,1.665,.342),(1.81,1.735,.447),(1.945,1.748,.575)],6)
    if not cerca: pu=pu[::6]
    for i,(u,v) in enumerate(zip(pu,pu[1:])): s.tubo(k,[u,v],(.032,.031),8 if cerca else 4,'verde' if (i//2 if cerca else i)%2 else 'bola')
    s.torno(k,[(1e-4,.068)]+[(.068*np.sin(b),.068*np.cos(b)) for b in np.linspace(0,np.pi,9 if cerca else 5)[1:-1]]+[(1e-4,-.068)],12 if cerca else 6,'bola',cen=pu[-1]);s.espejo(k,i0)
    if cerca:
        # volante (a la izquierda), columna, palanca
        ce=V3(X(585),Y(307),-.36);d=normaliza(V3(.72,-.42,0));e2=np.cross(d,V3(0,0,1));A=np.arange(18)*2*np.pi/18;s.tubo(k,[ce+.175*(np.cos(b)*V3(0,0,1)+np.sin(b)*e2) for b in A],.014,5,'negro',cierra=True)
        for b in(90,210,330): b=np.radians(b);s.tubo(k,[ce+d*.03,ce+.17*(np.cos(b)*V3(0,0,1)+np.sin(b)*e2)],.011,4,'negro')
        s.tubo(k,[ce-d*.01,ce+d*.05],.045,8,'negro',tapas=True);s.tubo(k,[ce+d*.04,ce+d*.24],.04,6,'negro');s.tubo(k,[(.10,.58,.02),(.05,.90,.02)],.012,5,'negro');s.bloque(k,(.02,.08),(.89,.94),(-.01,.05),.02,'negro')
        # chasis, ejes y gancho de bola
        s.caja(k,(-1.62,.98),(.225,.285),(-.45,-.35),'negro');s.caja(k,(-1.62,.98),(.225,.285),(.35,.45),'negro')
        for xe in(1.091,XA): s.tubo(k,[(xe,.327,-.72),(xe,.327,.72)],.042,8,'negro');xe<0 and s.torno(k,[(1e-4,.12),(.07,.11),(.11,0),(.07,-.11),(1e-4,-.12)],10,'negro',cen=(xe,.327,0),eje='x')
        i0=s.desde(k);s.tubo(k,[(XA+.50,.29,.50),(XA,.345,.50),(XA-.50,.30,.50)],.022,5,'negro');s.espejo(k,i0)
        s.bloque(k,(-2.165,-2.14),(.40,.53),(-.075,.075),.01,'negro');s.tubo(k,suaviza([(-2.15,.455,0),(-2.20,.44,0),(-2.245,.45,0),(-2.262,.49,0),(-2.255,.525,0)],3),.024,6,'negro');s.torno(k,[(1e-4,.034)]+[(.034*np.sin(b),.034*np.cos(b)) for b in(.8,1.6,2.4)]+[(1e-4,-.034)],8,'negro',cen=(-2.253,.548,0))
        s.bloque(k,(-2.09,-2.055),(.655,.685),(-.065,.065),.01,'negro')
        # el piso debajo de la trompa
        s.caja(k,(.42,.60),(.45,.60),(-.60,.60),'sombra','yX')
    # faros de atrás
    zl,yl,rl=.635,.725,.066;i=np.abs(xz[300:,1]-zl).argmin()+300;n=normaliza(V3(con['nx'][i],0,con['nz'][i])+V3(-.25,0,0));p=V3(con['x'][i],yl,con['z'][i])+n*.004;Rm=np.stack([np.cross(V3(0,1,0),n),V3(0,1,0),n],1);i0=s.desde(k)
    if cerca:
        s.torno(k,[(rl,.030),(rl+.010,.034),(rl+.020,.020),(rl+.022,-.06)],16,'cromo');s.torno(k,[(1e-4,.029),(rl,.027)],16,'rojo');s.mueve(k,i0,Rm,p);s.espejo(k,i0);i0=s.desde('tail');s.torno('tail',[(1e-4,.044),(rl*.6,.040),(rl,.030)],14,'rojo');s.mueve('tail',i0,Rm,p);s.espejo('tail',i0)
        V=D['bodyV'][D['bodyF']]
        for g_ in(1,-1): C.redondo(s,'head','faro',(.617,g_*.663),.070,.070,14,1,T=V,alto=.012)
        # siete bombillos de la cenefa: su base de cromo
        for z in(-.585,-.39,-.195,0,.195,.39,.585): x=float(np.interp(-abs(z),-np.array(s.cen['xz'][:,1])[:len(s.cen['xz'])//2][::-1],s.cen['xz'][:len(s.cen['xz'])//2,0][::-1]));s.torno(k,[(.030,.022),(.040,.018),(.043,-.01)],12,'cromo',cen=(x+.014,yt-.067,z),eje='x')
    else: s.torno(k,[(1e-4,.03),(rl+.02,.02)],8,'rojo');s.mueve(k,i0,Rm,p);s.espejo(k,i0)
arma('body',True);ce=s.cen;arma('far',False)
def focos(ce,y,paso,d=.030,r=.020):
    Q=ce['q'];o=[]
    for v in np.arange(paso/2+.76,Q[-1],paso): x,z=[float(np.interp(v,Q,ce['xz'][:,i])) for i in(0,1)];n=[float(np.interp(v,Q,ce['N'][:,i])) for i in(0,1)];o.append([round(x+n[0]*d,3),y,round(z+n[1]*d,3),round(n[0],2),round(n[1],2),r])
    return o
yt=float(Y(122));h=len(ce['xz'])//2;del7=[[round(float(np.interp(-abs(z),-ce['xz'][:h,1][::-1],ce['xz'][:h,0][::-1]))+.032,3),round(yt-.067,3),z,1,0,.033] for z in(-.585,-.39,-.195,0,.195,.39,.585)]
s.reserva(2000)
def densidad(pz,c,l): return (1.5 if c[0]>1.45 and l==0 else 1.15 if c[0]>1.3 else .8) if c[1]>.30 else .5
def pinta(p,sr,pi):  # los colores de la trompa traen luz pintada: cerca de la junta se llevan a los de la mano
    c=lin(sr);l=c@np.array([.3,.59,.11],np.float32);h=c/(l[:,None]+1e-4);w=np.interp(p[:,0],[.60,.75,1.35,1.70],[1,.92,.62,.45]);o=c.copy()
    for col in(VERDE,ROSA,AMAR):
        q=lin(col);lq=q@np.array([.3,.59,.11]);d=np.linalg.norm(h-q/lq,axis=1);r,g,b=c.T
        m={VERDE:(g>r*1.25)&(g>b*1.5),ROSA:(r>g*2.2)&(b>g*1.25)&(p[:,0]<1.55)&(p[:,1]<.95),AMAR:(r>b*3.5)&(g>b*2.5)&(g<r*1.1)&(p[:,0]<1.55)&(p[:,1]<1.0)}[col]
        k=np.power(np.clip(l/lq,.15,3),.45 if col==VERDE else .35);t=q*k[:,None];o[m]=(c*(1-w[:,None])+t*w[:,None])[m]
    return o,np.full(len(p),.42,np.float32),np.zeros(len(p),np.float32),np.zeros(len(p),np.float32)
s.hornea(densidad,pinta,[700,670,640,600,560,520,480,440,400,360],far=.35);del s.PZ['doorR'],s.PZ['doorL']
s.guarda(OUT,dict(wheel=dict(r=.327,pos=[[1.091,.327,.765],[1.091,.327,-.765],[XA,.327,.765],[XA,.327,-.765]]),hitch=dict(atras=-2.253),delante=del7,focos=focos(ce,round(yt-.035,3),.38),asientos=[[-.515+.33,.958,z] for z in(-.36,.0,.40)]+[[-1.31+.33,.958,z] for z in(-.41,0,.41)]))
