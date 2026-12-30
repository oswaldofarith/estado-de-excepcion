# 3a) La Ford F-600: la cabina y el chasis de Tripo, con el cajón de madera, los espejos, la antena y los nombres hechos a mano según la lámina.
# uso: W=<carpeta de trabajo> python3 f600.py <salida>
import sys,json,numpy as np
from comun import *
OUT=sys.argv[1];D=dict(np.load(f'{base.W}/f600-p.npz'));M=Modelo('f600',D);rng=np.random.default_rng(3)
MAD=(198,152,108);RY=.516;ROJO=(196,58,48);XF,XT=M.c['XF'],M.c['XT']
M.hoja('tabla',tablas(8,560,34,MAD,rng),.12);pi=tablas(12,640,30,np.array(MAD)*.98,rng)
for x in(170,330,490):  # los clavos del piso
    for i in range(12): pi[i*30+13:i*30+16,x:x+3]*=.35
M.hoja('piso',pi,.10);M.hoja('cromo',np.repeat(np.linspace(225,120,24)[:,None,None],24,1)*np.ones(3),.75);M.hoja('espejo',np.linspace((176,190,202),(120,134,146),24)[:,None]*np.ones((1,24,1)),1);M.hoja('negro',(13,13,14),.15);M.hoja('fierro',(52,52,54),.25);M.hoja('letra',(228,228,226),.75);M.hoja('sombra',(34,30,27),.04)
M.hoja('rojo',(190,34,26),.7,0,.55);M.hoja('faro',(236,236,226),.9);M.hoja('cola',(196,24,20),.8)
q=np.full((40,40,3),30.);q[::8]=16;q[:,::10]=22;M.hoja('huella',q,.05);M.hoja('hule',(27,27,28),.05)
M.cara('llantaD',XF,(.80,1.13),.525,RY,300);M.cara('llantaT',XT,(.90,1.20),.538,RY,300)
# ---- el cajón
T=M.tabla;X0,X1=-3.40,.20;ZB=1.245;f=lambda px:(622.5-px)*.00562
for s in(1,-1):
    T('body',(X0+.05,X1-.02),(.955,1.10),(s*.36,s*.47),sin='Y')                                                # las vigas de abajo
    T('body',(X0,X1),(1.10,1.25),(s*(ZB-.07),s*ZB),f=1)                                                       # el marco
    for y0,y1 in((1.262,1.42),(1.50,1.626),(1.70,1.83)): T('body',(X0+.03,.085),(y0,y1),(s*(ZB-.062),s*(ZB-.036)))      # las tablas del costado
    for px in(617,775,913,1048,1183): T('body',(f(px)-.05,f(px)+.05),(1.252,1.865),(s*(ZB-.036),s*(ZB-.002)),sin='y')  # las estacas
    for x in(.11,X0+.12): M.caja('body',(x-.06,x+.06),(1.148,1.206),(s*ZB,s*(ZB+.012)),'rojo','z' if s>0 else 'Z')    # lucecitas rojas del marco
    M.caja('body',(X0-.012,X0),(1.148,1.206),(s*1.02,s*1.14),'rojo','X')
    M.caja('body',(X0-.02,X0+.07),(1.745,1.80),(s*(ZB-.065),s*(ZB+.012)),'fierro');M.caja('body',(X0-.035,X0-.005),(1.72,1.82),(s*(ZB-.10),s*(ZB-.055)),'fierro','X')  # los pestillos
T('body',(X0,X0+.07),(1.10,1.25),(-ZB+.07,ZB-.07),sin='zZ',f=1);T('body',(X1-.07,X1),(1.10,1.25),(-ZB+.07,ZB-.07),sin='zZ')
for x in np.linspace(X0+.35,X1-.3,6): T('body',(x-.04,x+.04),(1.10,1.17),(-ZB+.07,ZB-.07),sin='YzZ')
a,b,z=X0+.07,X1-.07,ZB-.07;M.quad('body',[(a,1.245,z),(b,1.245,z),(b,1.245,-z),(a,1.245,-z)],'piso');M.quad('body',[(a,1.19,-z),(b,1.19,-z),(b,1.19,z),(a,1.19,z)],'sombra')
for y0,y1 in((1.262,1.42),(1.50,1.626),(1.70,1.83)): T('body',(X0+.034,X0+.06),(y0,y1),(-ZB+.075,ZB-.075))     # la compuerta
for zz in(-1.035,-.36,.36,1.035): T('body',(X0,X0+.034),(1.252,1.865),(zz-.05,zz+.05),sin='y')
XC=.135                                                                                                       # la cabecera
for y0,y1 in((1.25,1.455),(1.46,1.665),(1.67,1.875)): T('body',(XC-.016,XC+.016),(y0,y1),(-ZB+.004,ZB-.004))
for zz,y1 in((-1.09,2.55),(1.09,2.55),(-.42,2.44),(.42,2.44)): e=abs(zz)>1;T('body',(XC+.016,XC+(.075 if e else .05)),(1.25,y1),(zz-(.05 if e else .038),zz+(.05 if e else .038)),sin='y')
for y0,y1 in((2.02,2.085),(2.235,2.305),(2.42,2.545)): T('body',(XC-.012,XC+.016),(y0,y1),(-1.06,1.06))
# ---- por dentro
M.cabina(((.52,.98),(1.0,1.22)),((.42,.58),(1.18,1.80)),((1.36,1.62),(1.32,1.62)),(1.20,1.62,-.42),[.815,1.10,1.40,1.68,1.80,1.95,2.12,2.31],.80)
# ---- espejos de brazo, antena y plumas
for s in(1,-1):
    M.tubo('body',[(1.33,2.27,s*(M.piel(2.27)-.02)),(1.31,2.31,s*1.02),(1.29,2.30,s*1.27),(1.29,2.20,s*1.29)],.012,5,'cromo');M.tubo('body',[(1.29,1.86,s*1.29),(1.29,1.76,s*1.27),(1.33,1.66,s*(M.piel(1.66)-.01))],.012,5,'cromo');M.tubo('body',[(1.29,1.92,s*1.27),(1.36,1.72,s*(M.piel(1.72)-.01))],.009,4,'cromo')
    M.caja('body',(1.245,1.315),(1.83,2.235),(s*1.20,s*1.375),'cromo','x');z0,z1=sorted((s*1.20,s*1.375));M.quad('body',[(1.243,1.83,z0),(1.243,1.83,z1),(1.243,2.235,z1),(1.243,2.235,z0)],'cromo');M.quad('body',[(1.240,1.848,z0+.017),(1.240,1.848,z1-.017),(1.240,2.217,z1-.017),(1.240,2.217,z0+.017)],'espejo')
TB=D['bodyV'][D['bodyF']];ya=float(rayo(TB,1,[(1.80,.86)],1)[0]);print('antena',ya);M.tubo('body',[(1.80,ya-.01,.86),(1.80,ya+.03,.86)],.016,6,'cromo',True);M.tubo('body',[(1.80,ya,.86),(1.74,ya+.80,.86)],(.005,.003),3,'cromo')
# ---- FORD, bien escrito, en el capó y en la parrilla (F del lado derecho del camión: se lee de frente)
def palabra(cen,w,h,y,sale,x=None):
    for l,z in zip('FORD',cen):
        for pol in LETRA[l]:
            p=np.array(pol);zz=z+w/2-p[:,0]*w;yy=y-h/2+p[:,1]*h;xx=rayo(TB,0,np.c_[yy,zz],1)+sale if x is None else XP(yy,zz)+.006;P_=np.c_[xx,yy,zz]
            for t in abanico(pol): t=list(t);M.tri('body',P_[t],[(.5,.5)]*3,'letra')
palabra((.51,.17,-.17,-.51),.115,.075,1.665,.010);XP=lambda y,z:np.where(np.asarray(y)>1.36,3.418-.068*np.abs(z)-.012,3.340+(np.asarray(y)-1.0)*.235-.055*np.abs(z))
def barra(y0,z0,y1,z1,an,pr=.028,h='cromo',sale=0.):  # una varilla de la parrilla que sigue la curva del frente; an: ancho, pr: cuánto entra
    v=abs(z1-z0)<abs(y1-y0);e=(0,an/2) if v else (an/2,0);q=[(y0-e[0],z0+e[1]),(y1-e[0],z1+e[1]) if v else (y0-e[0],z1-e[1]),(y1+e[0],z1-e[1]),(y0+e[0],z0-e[1]) if v else (y1+e[0],z0+e[1])]
    if v: q=[(y0,z0+an/2),(y0,z0-an/2),(y1,z1-an/2),(y1,z1+an/2)]
    else: q=[(y0-an/2,z0),(y0-an/2,z1),(y1+an/2,z1),(y1+an/2,z0)]
    F_=[np.array([float(XP(y,z))+sale,y,z]) for y,z in q];G_=[p-[pr,0,0] for p in F_];M.quad('body',F_,h)
    for i in((3,2),(1,0)) if not v else ((1,2),(3,0)): M.quad('body',[F_[i[0]],F_[i[1]],G_[i[1]],G_[i[0]]] if v else [F_[i[0]],F_[i[1]],G_[i[1]],G_[i[0]]],h,dos=True)
for z0,z1 in((.39,.785),(0,.39),(-.39,0),(-.785,-.39)): q=[(1.388,z1),(1.388,z0),(1.474,z0),(1.474,z1)];M.quad('body',[(float(XP(y,z)),y,z) for y,z in q],'negro')
palabra((.52,.19,-.19,-.52),.105,.052,1.431,.0,x='franja')
C=TB.mean(1);q=(C[:,0]>3.2)&(C[:,1]>1.0)&(C[:,1]<1.305)&(np.abs(C[:,2])>.095)&(np.abs(C[:,2])<.70);D['bodyF']=D['bodyF'][~q];print('parrilla',q.sum())
for s in(1,-1):
    a,b,y0,y1=.082,.692,.985,1.318;q=[(y0,b),(y0,a),(y1,a),(y1,b)] if s>0 else [(y0,-a),(y0,-b),(y1,-b),(y1,-a)];M.quad('body',[(float(XP(y,z))-.045,y,z) for y,z in q],'negro')
    for y in(y0,y1): barra(y,s*b if s>0 else s*a,y,s*a if s>0 else s*b,.022,.045)
    for z in(a,b): barra(y0,s*z,y1,s*z,.022,.045)
    for i in(1,2,3): y=y0+(y1-y0)*i/4;barra(y,max(s*a,s*b),y,min(s*a,s*b),.012,.022,sale=-.006)
    for i in(1,2): z=a+(b-a)*i/3;barra(y0,s*z,y1,s*z,.014,.022,sale=-.003)
# ---- ruedas: una adelante, dobles atrás. (r, z) desde el centro de cada juego
def uvc(r,a): return .5+r/RY/2*np.cos(a),.5-r/RY/2*np.sin(a)
ZW=(.977,.925)
def llanta(k,n,atras,x=0,y=0,z=0,sg=1,lej=False):
    h='llantaT' if atras else 'llantaD';o=(1.168-ZW[1]) if atras else (1.097-ZW[0])
    per=[(.0,.103-.0),(.06,.10),(.085,-.02),(.17,-.018),(.235,.04),(.262,.19),(.305,.232),(.40,o),(.475,o-.012),(.508,o-.03)] if atras else [(.0,.10),(.045,.10),(.075,.15),(.165,.148),(.24,.07),(.262,.09),(.305,.092),(.40,o),(.475,o-.014),(.508,o-.03)]
    if lej: per=[(.0,0),(.25,.02),(.29,o-.02),(.508,o)] if atras else [(.0,.12),(.16,.14),(.29,.09),(.508,o)]
    b=.235;per+=[(RY,o-.05,'huella'),(RY,o-b+.05,'huella'),(.48,o-b,'hule')]
    if atras: per+=([(.30,o-b,'hule')] if not lej else [])+[(.48,-o+b,'hule'),(RY,-o+b-.05,'huella'),(RY,-o+.05,'huella'),(.48,-o,'hule')]
    per+=[(.30,-o if atras else o-b,'hule'),(.0,(-o if atras else o-b)+.05,'hule')]
    if sg>0: M.torno(k,per,n,h,(x,y,z),'z',uvc)
    else:
        i=len(M.EX.get(k,[]));M.torno(k,per,n,h,(0,0,0),'z',uvc)
        for j in range(i,len(M.EX[k])): p,nn,uv,hh=M.EX[k][j];p=p*[1,1,-1]+[x,y,z];M.EX[k][j]=(p[::-1],(nn*[1,1,-1])[::-1],uv[::-1],hh)
llanta('wheel',24,False);llanta('wheelR',22,True)
for s in(1,-1): llanta('far',10,False,XF,RY,s*ZW[0],s,True);llanta('far',10,True,XT,RY,s*ZW[1],s,True)
# ---- de lejos, el mismo cajón con menos piezas
def lejos():
    k='far';z=ZB
    for s in(1,-1):
        T(k,(X0,X1),(1.10,1.25),(s*(z-.05),s*z),sin='yxX');T(k,(X0,.1),(.96,1.10),(s*.36,s*.47),sin='YxXyz' if s>0 else 'YxXyZ')
        for y0,y1 in((1.262,1.42),(1.50,1.626),(1.70,1.83)): q=[(X0,y0,s*(z-.03)),(X1-.1,y0,s*(z-.03)),(X1-.1,y1,s*(z-.03)),(X0,y1,s*(z-.03))];M.quad(k,q if s>0 else [q[i] for i in(1,0,3,2)],'tabla',(0,.02,1,.11),dos=True)
        for px in(617,775,913,1048,1183): x=f(px);q=[(x-.05,1.252,s*z),(x+.05,1.252,s*z),(x+.05,1.865,s*z),(x-.05,1.865,s*z)];M.quad(k,q if s>0 else [q[i] for i in(1,0,3,2)],'tabla',(0,.27,.3,.36),gira=True)
        M.caja(k,(1.245,1.315),(1.83,2.235),(s*1.20,s*1.375),'cromo','y');q=[(1.29,2.27,s*.8),(1.29,2.31,s*1.3),(1.29,2.29,s*1.3),(1.29,2.24,s*.8)];M.quad(k,q,'cromo',dos=True)
    T(k,(X0,X0+.07),(1.10,1.25),(-z,z),sin='yXzZ')
    for y0,y1 in((1.262,1.42),(1.50,1.626),(1.70,1.83)): M.quad(k,[(X0+.03,y0,-z),(X0+.03,y0,z),(X0+.03,y1,z),(X0+.03,y1,-z)],'tabla',(0,.02,.9,.11),dos=True)
    for zz in(-1.035,-.36,.36,1.035): M.quad(k,[(X0,1.252,zz-.05),(X0,1.252,zz+.05),(X0,1.865,zz+.05),(X0,1.865,zz-.05)],'tabla',(0,.27,.3,.36),gira=True)
    M.quad(k,[(X0,1.245,z),(X1,1.245,z),(X1,1.245,-z),(X0,1.245,-z)],'piso');T(k,(XC-.016,XC+.03),(1.25,1.875),(-1.17,1.17),sin='y')
    for zz in(-1.09,1.09,-.42,.42): T(k,(XC,XC+.05),(1.875,2.54),(zz-.045,zz+.045),sin='y')
    for y0,y1 in((2.02,2.085),(2.235,2.305),(2.42,2.545)): M.quad(k,[(XC,y0,-1.06),(XC,y0,1.06),(XC,y1,1.06),(XC,y1,-1.06)],'tabla',(0,.02,.8,.11),dos=True)
lejos()
# ---- luces
for s in(1,-1): redondo(M,'head','faro',(1.128,s*.892),.066,.072,12,1,x=float(rayo(TB,0,[(1.128,s*.892)],1)[0])+.006);redondo(M,'tail','cola',(.872,s*.728),.050,.042,10,-1,x=float(rayo(TB,0,[(.885,s*.728)],-1)[0])-.006,cuadro=.45)
# ---- qué tan fino va cada retazo, y la pintura
def dens(pz,c,l):
    az=abs(c[2]);X,Y=c[0],c[1]
    if pz=='far': return .9 if l in(0,4,5) else .7 if l!=3 else .15
    if pz!='body': return 1. if l in(4,5) and az>.5 else .35
    if l==3: return .12
    if X<.33: return .45 if Y<1.05 and X>-1.2 else .4 if l==1 else .28
    if l==1: return .30
    if min(np.hypot(X-XF,Y-.5),9)<.68 and az<1.0 and Y<1.15: return .12
    if Y<.62 and az<.95: return .14
    if l==0: return 1.15 if X>2.9 else .8
    return .85
def pinta(p,s,pi):
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);s=s.copy()
    v=s.max(1);mn=s.min(1);gr=s.mean(1,keepdims=True);R,G,B=s.T;g=np.full(len(p),.10,np.float32);em=np.zeros(len(p));sat=(v-mn)/(v+1)
    rojo=(R>G*1.75)&(R>B*1.6)&(sat>.45)&(v>38)&(np.abs(G-B)<.22*R)&~((X<-2.5))&~((A>.95)&(X>2.6)&(G>B*1.35));nar=(R>G*1.25)&(G>B*1.35)&(sat>.45)&(v>80)&(X>2.4)
    cob=(X>.18)&(Y>.55);osc=(X>.3)&(v<70)&(sat>.35)&(R>G*1.5);rojo|=osc
    rojo&=~((np.hypot(X-XF,Y-.5)<.60)&(A<.90)&(Y<1.1))
    bl=(Y>1.70)&(X<1.62)&(v>120)&(sat<.22)&~rojo&((Y>2.30)|(X<.62)&(s.sum(1)>510))
    o=lin(np.clip(gr*.9+s*.1,8,225));k=np.nonzero(rojo)[0];me=media(p,v,k);r=np.clip((v[k]+3)/(me+3),.15,1.04);r=np.where(r>.86,1,r/.86);o[k]=lin(GRIS)*np.power(r,1.7)[:,None];g[k]=.75
    k=np.nonzero(bl)[0];me=media(p,v,k);r=np.clip((v[k]+3)/(me+3),.3,1);r=np.where(r>.9,1,r/.9);o[k]=lin((231,228,214))*np.power(r,1.8)[:,None];g[k]=.6
    vid=(Y>1.72)&~rojo&~bl&(v>70)&(X>.28)&(X<1.95)&((A<.98))&(B>=R*.97);o[vid]=lin(np.clip(s[vid]*.62-6,10,130));g[vid]=1
    cr=~rojo&~bl&~vid&(X>2.9)&(v>105)&(sat<.2);o[cr]=lin(np.clip(gr[cr]*1.08,60,232));g[cr]=.65
    k=~rojo&~bl&~vid&~cr&(v<=105);o[k]*=.8
    o[nar]=lin(np.clip(s[nar]*[1.05,1.,.8],0,245));g[nar]=.7;em[nar]=.35
    k=(X<-2.5)&(R>G*2)&(v>70);o[k]=lin(np.clip(s[k],0,235));g[k]=.7
    return o,g,(rojo).astype(np.float32),em
M.reserva(1310);M.hornea(dens,pinta,(560,540,520,500,480,460,440,420,400,380,360,340,320,300,280,260),.34)
R_=lambda v:[round(float(a),4) for a in v]
M.guarda(OUT,dict(negra=True,luces=1,wheel=dict(r=RY,pos=[R_((x,RY,s*z)) for x,z in zip((XF,XT),ZW) for s in(1,-1)]),doors=[dict(side=s,hinge=R_((M.LIN[:,0].max(),.9,s*1.0))) for s in(1,-1)]),ROJO)
