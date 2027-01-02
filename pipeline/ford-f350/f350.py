# 2) La Ford F-350 Crew Cab de balde largo de 1994, según su lámina. De Tripo sale la carrocería con el balde; a mano, la parrilla, los faros, las
# luces, la defensa de tubos, las ruedas, los espejos, las plumas, los estribos, el escape, las molduras y la cabina por dentro. Las bandas de la
# pintura van con las medidas de la lámina: la roja es la que se pinta de otro color; lo blanco se queda blanco.
# uso: W=<trabajo> PYTHONPATH=pipeline/f600-chiva python3 f350.py <salida>
import sys,numpy as np,cv2
from comun import *
import base
from base import mx,my,mz,mza,mfy,XF,XT,RY,MF,px as PX,py as PY,fx as FX,ax as AX_,fy as FY
from partes import dist
OUT=sys.argv[1];D=dict(np.load(f'{base.W}/p.npz'));
q=D['bodyV'][D['bodyF']];k=np.ones(len(q),bool)
for x in(XF,XT): k&=~((np.hypot(q[...,0]-x,q[...,1]-RY).max(1)<.47)&(np.abs(q[...,2]).min(1)>.56))                        # los pedazos de rueda que Tripo dejó pegados al eje
D['bodyF']=D['bodyF'][k];print('restos de rueda',(~k).sum());M=Modelo('f350',D);rng=np.random.default_rng(3);Zs=(1,-1);F_=float
ROJA=(186,22,26);BLANCO=(238,237,232);NEGRO=(20,20,21);FILO=(150,152,156)
def c2(k,p,h,uv,hacia,dos=False):  # un polígono plano, mirando hacia donde se le diga
    p=np.asarray(p,float);uv=np.asarray(uv,float);n=sum(np.cross(p[i]-p[0],p[i+1]-p[0]) for i in range(1,len(p)-1));s=n@np.asarray(hacia,float)>0
    for a in abanico(p):
        for b in ((list(a) if s else list(a)[::-1]),)+((list(a)[::-1] if s else list(a),) if dos else ()): M.tri(k,p[b],uv[b],h)
lejos_=lambda p,g:dist(p/10,np.array(g,float)/10)*10  # dist() no mide más allá de 9
desde=lambda k:len(M.EX.get(k,[]))
P_,N_=M.P,M.N.copy()                                                                               # el parche donde iba la base del espejo de Tripo: la luz le pega como al resto de la puerta
for s in Zs:
    f=(P_[:,2]*s>.80)&(N_[:,2]*s>-.2);a=f&(P_[:,0]>.85)&(P_[:,0]<.90)&(P_[:,1]>1.0)&(P_[:,1]<1.56)&(N_[:,2]*s>.6);m=np.nonzero(f&(P_[:,0]>.885)&(P_[:,0]<1.30)&(P_[:,1]>1.045)&(P_[:,1]<1.50))[0];y=P_[m,1];T_=np.linspace(1.04,1.51,48);T_=np.array([t for t in T_ if (np.abs(P_[a,1]-t)<.02).any()]);nn=np.stack([N_[a][np.abs(P_[a,1]-t)<.02].mean(0) for t in T_]);N_[m]=normaliza(np.stack([np.interp(y,T_,nn[:,i]) for i in range(3)],-1)*np.array((0,1,1.)));print('parche',len(m),len(T_))
M.N=N_
# ---- mosaicos. Los de la trompa y las luces se dibujan con las medidas de la lámina
gr=lambda a,b,n=24:np.repeat(np.linspace(a,b,n)[:,None,None],n,1)*np.ones(3)
M.hoja('cromo',np.interp(np.arange(32),(0,9,15,17,24,31),(236,246,168,92,150,196))[:,None,None]*np.ones((32,24,3)),.78);M.hoja('negro',(15,15,16),.12);M.hoja('chasis',(25,25,26),.10);M.hoja('hueco',(5,5,6),.05)
M.hoja('espejo',np.linspace((132,142,150),(70,77,83),24)[:,None]*np.ones((1,24,1)),1);M.hoja('acero',gr(150,84),.45);M.hoja('estribo',gr(206,150),.4);M.hoja('escape',gr(118,62)*np.array((1,.93,.84)),.35);M.hoja('rojo',gr(150,70)*np.array((1,.13,.13)),.3)
M.hoja('tubo',gr(62,24),.42);M.hoja('placa',gr(36,24),.30)
q=np.full((72,160,3),27.)                                                                          # la lata con rombos de las puntas del parachoques
for i in range(5):
    for j in range(12): cv2.line(q,(4+j*13+(i%2)*6,8+i*14),(4+j*13+(i%2)*6+(5 if (i+j)%2 else -5),12+i*14),(112,)*3,2,cv2.LINE_AA)
M.hoja('rombos',q,.35)
class Dib:  # un lienzo con las coordenadas de la lámina
    def __init__(s,x0,y0,x1,y1,c,z=4): s.o=(x0,y0);s.z=z;s.a=np.full((int((y1-y0)*z),int((x1-x0)*z),3),c,np.float32)
    def r(s,x0,y0,x1,y1,c,rad=0,c1=None):
        z=s.z;x0,x1,y0,y1=[int(round((v-o)*z)) for v,o in((x0,s.o[0]),(x1,s.o[0]),(y0,s.o[1]),(y1,s.o[1]))];h,w=s.a.shape[:2];m=np.zeros((h,w),np.uint8);R=int(rad*z)
        if R:
            cv2.rectangle(m,(x0+R,y0),(x1-R-1,y1-1),255,-1);cv2.rectangle(m,(x0,y0+R),(x1-1,y1-R-1),255,-1)
            for u in(x0+R,x1-R-1):
                for v in(y0+R,y1-R-1): cv2.circle(m,(u,v),R,255,-1)
        else: m[max(y0,0):max(y1,0),max(x0,0):max(x1,0)]=255
        q=np.broadcast_to(np.array(c,np.float32),(3,));t=np.clip((np.arange(h)-y0)/max(y1-y0,1),0,1)[:,None];f=q*(1-t)+np.broadcast_to(np.array(q if c1 is None else c1,np.float32),(3,))*t;k=m>0;s.a[k]=np.broadcast_to(f[:,None],s.a.shape)[k];return k
    def sale(s,w,h): return cv2.resize(s.a,(w,h),interpolation=cv2.INTER_AREA)
def lente(w,h,corte=None):  # el vidrio de un faro: cromo por detrás, estrías finas y el foco
    d=Dib(0,0,w,h,150);z=d.z;y,x=np.mgrid[:d.a.shape[0],:d.a.shape[1]]/z;f=188+26*np.exp(-(((x-w*.56)/(w*.24))**2+((y-h*.48)/(h*.34))**2))+2.5*np.sin(x*.62)-3*(np.sin(y*.34)>.8);k=(x>w*.42)&(x<w*.72)&(y>h*.26)&(y<h*.70);f=np.where(k,f-16+5*np.sign(np.sin(x*.21)*np.sin(y*.21)),f)
    f=f-26*(y/h)*(y/h);d.a=np.stack([f,f*1.005,f*.985],-1)
    if corte: k=x<corte;d.a=np.where(k[...,None],d.a*.94+4,d.a);d.a[np.abs(x-corte)<1.2]=104
    return d
# la mitad izquierda de la trompa (238 a 876), que se repite en espejo
d=Dib(238,702,876,912,(14,14,15));d.r(238,702,900,912,188,0,150);d.r(238,702,900,706,226)
d.r(241,718,467,836,26,10);d.r(244,721,464,833,206,8,172);FR=lente(214,104,34);z=d.z;a,b_=int((247-238)*z),int((725-702)*z);d.a[b_:b_+104*z,a:a+214*z]=FR.a;d.r(238,836,474,844,(64,64,66))
d.r(240,845,472,886,28,6);AM=Dib(0,0,226,34,(222,112,20));y,x=np.mgrid[:AM.a.shape[0],:AM.a.shape[1]]/z;AM.a=AM.a*(1+.05*np.sin(x*.8)-.22*(y/34)**2+.14*(np.abs(y-12)<4))[...,None];a,b_=int((243-238)*z),int((848-702)*z);d.a[b_:b_+34*z,a:a+226*z]=AM.a
d.r(238,887,474,912,70,0,40);d.r(474,706,478,912,92)
d.r(480,710,900,906,150,3,104);d.r(487,718,900,899,9,2)
for y in(771,834): d.r(487,y,900,y+9,176,0,92);d.r(487,y,900,y+2,216)
for y in(744,803,866): d.r(487,y,900,y+2.5,44)
d.r(487,718,584,899,26)
for x in(727,876): d.r(x-5,718,x+5,899,120);d.r(x-5,718,x-2,899,176)
TR=d.sale(638,210);M.hoja('trompa',TR,np.where(TR.mean(2)>90,.70,.12));e=np.zeros((210,638),np.float32);e[146:180,6:230]=.25;M.HJ['trompa'][...,5]=e;M.hoja('faro',FR.sale(214,104),.9)
d=Dib(91,314,160,393,(150,151,153));d.r(91,314,160,368,40,5);d.r(93,317,157.5,366,206,5,176);q=lente(60,46,30);d.a[int((318.5-314)*4):int((318.5-314)*4)+46*4,int((95-91)*4):int((95-91)*4)+60*4]=q.a;d.r(91,367,160,393,30,3);d.r(92,370,158,389,(222,112,20),3,(190,88,14));d.r(92,376,158,379,(240,146,50))
M.hoja('faroL',d.sale(138,158),.85);e=np.zeros((158,138),np.float32);e[112:150]=.25;M.HJ['faroL'][...,5]=e
d=Dib(0,0,74,218,(150,10,14));d.r(0,0,74,218,(60,8,8),5);d.r(2,2,72,216,(190,22,24),5,(168,14,18));d.r(2,2,72,46,(214,62,60),5,(200,44,44));d.r(6,50,68,150,(170,10,14),2,(206,26,26));y,x=np.mgrid[:872,:296]/4;d.a*=(1-.10*((x*.9).astype(int)%2)+.20*np.exp(-((x-40)/14)**2-((y-104)/46)**2))[...,None];d.r(4,182,70,213,(206,186,182),3,(176,150,146))
T=d.sale(74,218);e=np.zeros((218,74),np.float32);e[6:176,4:70]=.75;e[184:212,6:68]=.4;M.hoja('cola',T,.85,0,e)
d=Dib(0,0,182,30,(30,30,31));d.r(2,2,180,28,(190,20,24),2,(150,10,14));d.r(20,7,48,23,(206,196,192),2);d.r(134,7,162,23,(206,196,192),2);e=np.zeros((30,182),np.float32);e[3:27,4:178]=.7;M.hoja('tercera',d.sale(182,30),.8,0,e)
q=np.zeros((32,24,3));q[:]=np.interp(np.arange(32),(0,3,5,11,13,18,20,26,29,31),(30,46,190,206,120,96,176,150,40,26))[:,None,None];M.hoja('moldura',q,.5);M.hoja('filo',gr(200,120),.6)
# ---- ruedas: la banda con tacos, el costado, y el aro negro de ocho rayos con los filos maquinados y su anillo de pernos
q=np.full((96,64,3),38.);yy,xx=np.mgrid[:96,:64]
for i,(a,b,c,e) in enumerate(((4,2,26,24),(36,4,60,20),(10,30,34,50),(42,28,62,46),(2,56,24,70),(30,54,56,74),(8,76,30,94),(40,78,60,94))): cv2.rectangle(q,(a,b),(c,e),(54,)*3,-1);cv2.line(q,(a+3,(b+e)//2),(c-3,(b+e)//2+2),(26,)*3,1)
q[:,0:2]=14;q[:,30:32]-=12;q[48:51]-=10;M.hoja('huella',np.clip(q,8,60),.05)
q=np.full((40,64,3),46.);q[:,:5]=11;q[:,34:37]=14;q[20:24,8:30]=22;q[12:15,40:62]=20;M.hoja('hombro',q,.05);M.hoja('hule',(28,28,29),.08)
S=1024;c=S/2;K=c/RY;a=np.full((S,S,3),38.,np.float32);y,x=np.mgrid[:S,:S]+.5-c;r=np.hypot(x,y)/K;t=np.arctan2(y,x)
for m in(.318,.335,.392): a[np.abs(r-m)<.0016]=24
a[np.abs(r-.386)<.0011]=58
def an(r0,r1,v): a[(r>=r0)&(r<r1)]=v
an(0,.296,20);an(.286,.293,64);an(.250,.286,31);an(.243,.250,12);an(0,.243,32)
def gira(p,g): p=np.asarray(p,float);return np.c_[p[:,0]*np.cos(g)-p[:,1]*np.sin(g),p[:,0]*np.sin(g)+p[:,1]*np.cos(g)]
def arco_(p,q,w,n=6): return [tuple((1-u)**2*np.array(p)+2*u*(1-u)*np.array(q)+u*u*np.array(w)) for u in np.linspace(0,1,n)]
an_=.0262;ce=an_/np.tan(np.pi/8);e1=np.array((1,0.));e2=np.array((np.cos(np.pi/4),np.sin(np.pi/4)));v=np.array((ce,an_))            # la ventana entre dos rayos: las dos orillas y el codo de adentro
A0,A1=v+e1*.155,v+e1*.052;B0,B1=v+e2*.155,v+e2*.052;co=[tuple(A0),*arco_(A1,v+(e1+e2)*.018,B1),tuple(B0)]
ven=co+[(.238*np.cos(u),.238*np.sin(u)) for u in np.linspace(np.arctan2(B0[1],B0[0]),np.arctan2(A0[1],A0[0]),8)]
for i in range(8):
    g=i*np.pi/4;cv2.fillPoly(a,[np.round(gira(ven,g)*K+c).astype(np.int32)],(7.,7.,8.),cv2.LINE_AA);m=np.zeros((S,S),np.uint8);cv2.fillPoly(m,[np.round(gira(ven,g)*K+c).astype(np.int32)],255);a[(m>0)&(r<.165)&(r>.1)]=34;a[(m>0)&(np.abs(r-.165)<.004)]=18
    cv2.polylines(a,[np.round(gira(co,g)*K+c).astype(np.int32)],False,(206.,207.,210.),int(.0052*K*1.3),cv2.LINE_AA)
def pun(m,t,rad,v): cv2.circle(a,(int(c+m*K*np.cos(t)),int(c+m*K*np.sin(t))),max(int(rad*K),1),(float(v),)*3,-1,cv2.LINE_AA)
for i in range(18): t_=(i+.5)*np.pi/9;pun(.268,t_,.0098,10);pun(.268,t_,.0070,222)
for i in range(8): t_=i*np.pi/4;pun(.077,t_,.0125,9);pun(.077,t_,.0085,70)
an(.046,.052,12);an(0,.046,40);an(.030,.033,70)
a=cv2.GaussianBlur(a,(0,0),1.6);h=320;q=cv2.resize(a,(h,h),interpolation=cv2.INTER_AREA);r=cv2.resize(r.astype(np.float32),(h,h));M.hoja('aroD',q,np.where(r<.293,np.where(q.mean(2)>90,.7,.34),.07))
def uvc(r,a): return .5+r/RY/2*np.cos(a),.5-r/RY/2*np.sin(a)
ZW=.922;o=.147
def llanta(k,n,x=0,y=0,z=0,sg=1,lej=False):
    per=[(0,o-.030),(.045,o-.032),(.049,o-.056),(.088,o-.060),(.150,o-.052),(.236,o-.026),(.243,o-.014),(.288,o-.010),(.296,o-.016),(.322,o-.004),(.372,o)] if not lej else [(0,o-.05),(.24,o-.03),(.29,o-.012),(.372,o)]
    per+=[(.420,o-.016,'hombro'),(RY,o-.042,'hombro'),(RY,-o+.042,'huella'),(.400,-o+.008,'hombro')]+([(.290,-o+.01,'hule'),(.275,-o+.07,'negro'),(0,-o+.08,'negro')] if not lej else [(0,-o+.03,'hule')]);i=desde(k);M.torno(k,[(*p,'aroD') if len(p)<3 else p for p in per],n,'aroD',(0,0,0),'z',uvc)
    for j in range(i,len(M.EX[k])):
        p,nn,uv,hh=M.EX[k][j]
        if sg<0: p=(p*[1,1,-1])[::-1];nn=(nn*[1,1,-1])[::-1];uv=uv[::-1]
        M.EX[k][j]=(p+[x,y,z],nn,uv,hh)
llanta('wheel',24);M.EX['wheelR']=list(M.EX['wheel'])
for s in Zs: llanta('far',10,XF,RY,s*ZW,s,True);llanta('far',10,XT,RY,s*ZW,s,True)
# ---- por dentro de la cabina
M.cabina(((.56,1.08),(.94,1.16)),((.40,.58),(1.12,1.74)),((1.22,1.44),(1.18,1.42)),(1.05,1.42,-.42),[.664,.90,1.10,1.30,1.42,1.56,1.76,1.970],.66);M.hoja('asiento',(92,40,40),.08)
TB=D['bodyV'][D['bodyF']];TP=np.concatenate([TB,D['doorRV'][D['doorRF']],D['doorLV'][D['doorLF']]])
# ---- la trompa: una lámina apenas curva por delante de la de Tripo, que dobla en la esquina; los faros encima y las barras con su relieve
ZC=np.array((0,.20,.40,.60,.78,.88,.935,.962));XC=np.array((3.054,3.046,3.036,3.028,3.022,3.014,3.004,2.984));cx=lambda z:np.interp(np.abs(z),ZC,XC);YC0,YC1=F_(mfy(912)),F_(mfy(702));us=lambda z:(z/MF)/638
for k,Zq in(('body',ZC),('far',np.array((0,.6,.935,.962)))):
    for s in Zs:
        for a,b in zip(Zq,Zq[1:]): c2(k,[(cx(b),YC0,s*b),(cx(a),YC0,s*a),(cx(a),YC1,s*a),(cx(b),YC1,s*b)],'trompa',[(1-us(b),1),(1-us(a),1),(1-us(a),0),(1-us(b),0)],(1,0,0));k=='body' and c2(k,[(cx(b),YC1,s*b),(cx(a),YC1,s*a),(cx(a)-.10,YC1+.012,s*a),(cx(b)-.06,YC1+.012,s*b*.985)],'trompa',[(.9,.01)]*4,(0,1,0))
for s in Zs:
    z0,z1=F_(mz(461)),F_(mz(247));y0,y1=F_(mfy(829)),F_(mfy(725))
    for k in('head','far'):
        for a,b in((z0,.78),(.78,.88),(.88,z1)): u=lambda z:1-(z-z0)/(z1-z0);c2(k,[(cx(a)+.005,y0,s*a),(cx(b)+.005,y0,s*b),(cx(b)+.005,y1,s*b),(cx(a)+.005,y1,s*a)],'faro',[(u(a),1),(u(b),1),(u(b),0),(u(a),0)],(1,0,0))
    # el costado del faro, de la esquina hacia atrás
    xs=np.array((94,112,135,159.5));X=mx(xs);z_=np.array((.966,.972,.977,.980));y0,y1=F_(my(393)),F_(my(314));X[0]=2.984;z_[0]=.962;v=lambda p:(p-91)/69
    for k in('body','far'):
        ii=(0,1,2,3) if k=='body' else (0,3)
        for i,j in zip(ii,ii[1:]): c2(k,[(X[i],y0,s*z_[i]),(X[j],y0,s*z_[j]),(X[j],y1,s*z_[j]),(X[i],y1,s*z_[i])],'faroL',[(v(xs[i]),1),(v(xs[j]),1),(v(xs[j]),0),(v(xs[i]),0)],(0,0,s))
    for i in range(3): c2('body',[(X[i],y1,s*z_[i]),(X[i+1],y1,s*z_[i+1]),(X[i+1],y1+.004,s*(z_[i+1]-.05)),(X[i],y1+.004,s*(z_[i]-.05))],'filo',[(.5,.3)]*4,(0,1,0))
    c2('body',[(X[3],y0,s*z_[3]),(X[3],y1,s*z_[3]),(X[3],y1,s*(z_[3]-.03)),(X[3],y0,s*(z_[3]-.03))],'negro',[(.5,.5)]*4,(-1,0,0))
    zb=F_(mz(487))
    for ya,yb in((771,780),(834,843)):
        a,b=F_(mfy(yb)),F_(mfy(ya));X2=lambda z:cx(z)+.012
        for p,q_ in((0,.3),(.3,zb)):
            for f,n in(([(X2(p),a,s*p),(X2(q_),a,s*q_),(X2(q_),b,s*q_),(X2(p),b,s*p)],(1,0,0)),([(X2(p),b,s*p),(X2(q_),b,s*q_),(X2(q_)-.013,b,s*q_),(X2(p)-.013,b,s*p)],(0,1,0))): c2('body',f,'filo',[(0,.9),(1,.9),(1,.1),(0,.1)] if n[0] else [(.5,.1)]*4,n)
# ---- luces de atrás y la tercera luz
for s in Zs:
    b=((887-298)*MF,1.0215);y0,y1=F_(mfy(914)),F_(mfy(696));x=-3.1415
    def cola(k,x,v0,v1,w0,w1):
        ya,yb=y1-(y1-y0)*v1,y1-(y1-y0)*v0;za,zb=b[1]-(b[1]-b[0])*w0,b[1]-(b[1]-b[0])*w1;c2(k,[(x,ya,s*za),(x,ya,s*zb),(x,yb,s*zb),(x,yb,s*za)],'cola',[(w0,v1),(w1,v1),(w1,v0),(w0,v0)],(-1,0,0))
    cola('body',x,0,1,0,1);cola('far',x,0,1,0,1);cola('tail',x-.004,.03,.81,.06,.94);xb=F_(mx(1834))
    for k in('body','far'): c2(k,[(x,y0,s*b[1]),(x,y1,s*b[1]),(xb,y1,s*(b[1]-.002)),(xb,y0,s*(b[1]-.002))],'cola',[(.02,.99),(.02,.01),(.98,.01),(.98,.99)],(0,0,s))
    c2('body',[(x,y1,s*b[0]),(x,y1,s*b[1]),(xb,y1,s*b[1]),(xb,y1,s*b[0])],'cola',[(.5,.1)]*4,(0,1,0));c2('body',[(xb,y0,s*b[1]),(xb,y1,s*b[1]),(xb,y1,s*(b[1]-.05)),(xb,y0,s*(b[1]-.05))],'negro',[(.5,.5)]*4,(1,0,0))
yc=F_(mfy(233));xr=F_(np.nanmin([v for v in rayo(TB,0,[(yc+e,z) for e in(-.012,0,.012) for z in(-.1,0,.1)],-1) if v>-1.2]))-.006;print('tercera',xr,yc);hw,hh=91*MF,15*MF
for k,e,w,v in(('body',0,1,(0,0,1,1)),('far',0,1,(0,0,1,1)),('tail',.003,.96,(.02,.1,.98,.9))): c2(k,[(xr-e,yc-hh*(v[3]-v[1]),hw*w),(xr-e,yc-hh*(v[3]-v[1]),-hw*w),(xr-e,yc+hh*(v[3]-v[1]),-hw*w),(xr-e,yc+hh*(v[3]-v[1]),hw*w)],'tercera',[(v[0],v[3]),(v[2],v[3]),(v[2],v[1]),(v[0],v[1])],(-1,0,0))
c2('body',[(xr,yc+hh,-hw),(xr,yc+hh,hw),(xr+.05,yc+hh,hw),(xr+.05,yc+hh,-hw)],'negro',[(.5,.5)]*4,(0,1,0))
zl=lambda x,y:np.array([rayo(TP,2,[(a,b)],1)[0] for a,b in zip(np.atleast_1d(x),np.atleast_1d(y))],float)
def alisado(z,k=5): z=np.where(z>.5,z,np.nan);i=np.arange(len(z));ok=~np.isnan(z);z=np.interp(i,i[ok],z[ok]);q=np.pad(z,k//2,'edge');return np.array([np.median(q[j:j+k]) for j in range(len(z))])
# ---- las molduras del costado, las manijas, la cerradura y la manija de la compuerta
for x0,x1,k_ in((450,521,'body'),(526,855,'door'),(860,1124,'body'),(1172,1372,'body')):
    xs=np.linspace(x0,x1,max(3,int((x1-x0)/60)));xd=np.linspace(x0,x1,161);zd=np.max([rayo(TP,2,np.c_[mx(xd),my(np.full(161,F_(v)))],1) for v in(424,428,432,436,440)],0);zd=np.where((zd>.9)&(zd<1.02),zd,np.median(zd));zq=np.array([zd[np.abs(xd-x)<=(x1-x0)/(len(xs)-1)*.75].max() for x in xs]);za=zb=zq;e=.006
    for s in Zs:
        for k in(k_ if k_=='body' else 'doorR' if s>0 else 'doorL','far'):
            ii=list(range(len(xs))) if k!='far' else [0,len(xs)-1]
            for i,j in zip(ii,ii[1:]):
                xa,xb=F_(mx(xs[i])),F_(mx(xs[j]));yt,yb=F_(my(425)),F_(my(440));q=[(xa,yb,s*(zb[i]+e)),(xb,yb,s*(zb[j]+e)),(xb,yt,s*(za[j]+e)),(xa,yt,s*(za[i]+e))];c2(k,q,'moldura',[(.1,1),(.9,1),(.9,0),(.1,0)],(0,0,s))
                if k!='far': c2(k,[q[3],q[2],(xb,yt,q[2][2]-s*.014),(xa,yt,q[3][2]-s*.014)],'negro',[(.5,.5)]*4,(0,1,0));c2(k,[q[0],q[1],(xb,yb,q[1][2]-s*.014),(xa,yb,q[0][2]-s*.014)],'negro',[(.5,.5)]*4,(0,-1,0))
for s in Zs:
    for x0,x1,k in((776,842,'doorR' if s>0 else 'doorL'),(1048,1113,'body')):
        z_=F_(np.median(zl(mx(np.linspace(x0,x1,5)),my(np.full(5,292.)))));xa,xb=F_(mx(x0)),F_(mx(x1));ya,yb,yc=(F_(my(v)) for v in(283,292,301))
        M.caja(k,(xa,xb),(yb,ya),(s*(z_-.02),s*(z_+.016)),'cromo','z' if s>0 else 'Z');M.caja(k,(xa,xb),(yc,yb),(s*(z_-.02),s*(z_+.003)),'negro','z' if s>0 else 'Z');M.caja(k,(xa,F_(mx(x0+20))),(yc,yb),(s*(z_-.02),s*(z_+.010)),'cromo','z' if s>0 else 'Z')
    k='doorR' if s>0 else 'doorL';z_=F_(zl(mx(842),my(335))[0])+.003;c2(k,[(F_(mx(842))+.011*np.cos(a),F_(my(335))+.011*np.sin(a),s*z_) for a in np.arange(8)*np.pi/4],'filo',[(.5,.3)]*8,(0,0,s))
y0,y1,w=F_(mfy(683)),F_(mfy(642)),54*MF;M.caja('body',(-3.10,-3.142),(y0,y1),(-w,w),'cromo','X');c2('body',[(-3.1425,y0+.010,-w*.82),(-3.1425,y0+.010,w*.82),(-3.1425,y0+.020,w*.82),(-3.1425,y0+.020,-w*.82)],'negro',[(.5,.5)]*4,(-1,0,0))
# ---- la defensa de tubos: las dos planchas paradas, los tubos entre ellas y los lazos que rodean los faros
PL=[(50,507),(28,501),(21,488),(17,462),(16,420),(20,362),(31,300),(35,292),(44,290),(54,294),(59,304),(58,420),(53,470)];pl=[(F_(mx(a)),F_(my(b))) for a,b in PL];zi,ze=F_(mz(529.5)),F_(mz(502.5));XG=F_(mx(45))
for s in Zs:
    for k in('body','far'):
        c2(k,[(x,y,s*ze) for x,y in pl],'placa',[(.5,.1+.8*i/12) for i in range(13)],(0,0,s));c2(k,[(x,y,s*zi) for x,y in pl],'placa',[(.5,.5)]*13,(0,0,-s))
        for i in range(13):
            a,b=pl[i],pl[(i+1)%13];m=((a[0]+b[0])/2-F_(mx(38)),(a[1]+b[1])/2-F_(my(400)))
            if k=='far' and m[0]<0: continue
            c2(k,[(*a,s*zi),(*a,s*ze),(*b,s*ze),(*b,s*zi)],'tubo',[(.2,.35)]*4,(b[1]-a[1],a[0]-b[0],0) if (b[1]-a[1])*m[0]+(a[0]-b[0])*m[1]>0 else (a[1]-b[1],b[0]-a[0],0))
    yt,ym,yb=F_(mfy(697)),F_(mfy(832)),F_(mfy(910));pla=[(XG,ze-.01),(XG-.006,.78),(3.10,.92),(2.98,1.018)];xa=F_(mx(166));r_=.0185
    laz=[(x,yt,s*z) for x,z in pla]+[(xa+.075,yt,s*1.046),(xa+.022,yt-.018,s*1.049),(xa,yt-.065,s*1.05),(xa,yb+.075,s*1.05),(xa+.022,yb+.022,s*1.049),(xa+.085,yb,s*1.046)]+[(x,yb,s*z) for x,z in pla[::-1]]
    M.tubo('body',laz,r_,7,'tubo',tapas=True);M.tubo('body',[(x,ym,s*z) for x,z in pla]+[(xa+.012,ym,s*1.046)],r_,7,'tubo');M.tubo('far',[laz[i] for i in(0,2,4,7,9,11,13)],r_,3,'tubo');M.tubo('far',[(XG,ym,s*ze),(3.0,ym,s*1.0),(xa,ym,s*1.046)],r_,3,'tubo')
for y,r_ in((697,.0185),(773,.0105),(832,.0185),(910,.0185),(1120,.0185)):
    y=F_(mfy(y));M.tubo('body',[(XG,y,-zi),(XG,y,zi)],r_,7 if r_>.012 else 5,'tubo')
    if r_>.012: M.tubo('far',[(XG,y,-zi),(XG,y,zi)],r_,3,'tubo')
# la punta del parachoques, con la lata de rombos
B=[(64,440),(70,430),(196,428),(172,466),(160,471),(80,471)];bz=lambda a,b:max(F_(rayo(TP,2,[(F_(mx(a)),F_(my(b)))],1)[0]),1.0)
zz=max(bz(a,b) for a,b in((90,445),(120,450),(150,450),(165,445)) )+.006;print('punta',zz)
for s in Zs:
    for k in('body','far'): c2(k,[(F_(mx(a)),F_(my(b)),s*zz) for a,b in B],'rombos',[((a-62)/136,(b-426)/47) for a,b in B],(0,0,s))
    for (a,b),(c_,d_) in zip(B,B[1:]+B[:1]): m=(-(a+c_)/2+120,450-(b+d_)/2);c2('body',[(F_(mx(a)),F_(my(b)),s*zz),(F_(mx(c_)),F_(my(d_)),s*zz),(F_(mx(c_)),F_(my(d_)),s*(zz-.05)),(F_(mx(a)),F_(my(b)),s*(zz-.05))],'negro',[(.5,.5)]*4,(m[0],m[1],0))
for z in(815,935): c2('body',[(3.1995+.0,F_(mfy(1030))+.012*np.sin(a),F_(mz(z))+.012*np.cos(a)) for a in np.arange(8)*np.pi/4],'filo',[(.5,.3)]*8,(1,0,0))
for z in((625,737),(1016,1128)):
    xh=F_(np.nanmax(rayo(TB,0,[(mfy(y),mz(a)) for y in np.linspace(988,1054,9) for a in np.linspace(z[0],z[1],9)],1)))+.004;print('hueco',xh);c2('body',[(xh,F_(mfy(1050)),F_(mz(z[0]))),(xh,F_(mfy(1050)),F_(mz(z[1]))),(xh,F_(mfy(992)),F_(mz(z[1]))),(xh,F_(mfy(992)),F_(mz(z[0])))],'hueco',[(.5,.5)]*4,(1,0,0))
# la punta del parachoques de atrás
q=[(1857,447),(1900,447),(1904,460),(1900,490),(1857,490)];zz=np.nanmax([F_(v) for v in rayo(TP,2,[(F_(mx(a)),F_(my(b))) for a in(1868,1880,1892) for b in(455,468,482)],1) if v<1.1])+.005;print('punta de atrás',zz)
for s in Zs:
    c2('body',[(F_(mx(a)),F_(my(b)),s*zz) for a,b in q],'rombos',[((a-1850)/130,(b-445)/47) for a,b in q],(0,0,s))
    # la tapa negra del filo del balde, y la maza donde va cada rueda
    xa,xb=-.772,-3.075;ya,yb=F_(my(263.5)),F_(my(250.5));zz_=[F_(np.max([v for v in rayo(TB,2,[(x+e,ya+h) for e in(-.15,-.1,-.05,0,.05,.1,.15) for h in(-.006,.004,.012,.02,.03)],1) if v<1.0]))+.011 for x in np.linspace(xa-.07,xb+.07,7)];X7=np.linspace(xa,xb,7)
    for k,ii in(('body',range(6)),('far',(0,))):
        for i in ii:
            j=i+1 if k=='body' else 6;P=[(X7[i],ya,s*zz_[i]),(X7[j],ya,s*zz_[j]),(X7[j],yb-.008,s*(zz_[j]-.003)),(X7[i],yb-.008,s*(zz_[i]-.003)),(X7[i],yb,s*(zz_[i]-.014)),(X7[j],yb,s*(zz_[j]-.014)),(X7[j],yb,s*.845),(X7[i],yb,s*.845),(X7[i],ya-.05,s*.842),(X7[j],ya-.05,s*.842)]
            for f,n in(((0,1,2,3),(0,0,s)),((3,2,5,4),(0,1,s)),((4,5,6,7),(0,1,0)),((7,6,9,8),(0,0,-s))): c2(k,[P[a] for a in f],'chasis',[(.5,.4)]*4,n)
        for i,n in((6,-1),(0,1)): c2(k,[(X7[i],ya,s*zz_[i]),(X7[i],yb-.006,s*(zz_[i]-.006)),(X7[i],yb,s*.845),(X7[i],ya,s*.845)],'chasis',[(.5,.4)]*4,(n,0,0))
    for x in(XF,XT): M.tubo('body',[(x,RY,s*.50),(x,RY,s*.80)],.075,7,'chasis');M.torno('body',[(0,.03,'negro'),(.15,.03,'negro'),(.15,-.03,'negro'),(0,-.03,'negro')],9,'negro',(x,RY,s*.76),'z',uvc)
# ---- los espejos cromados, altos, con su varilla doble
def espejos(k_,lejos=False):  # van en la puerta, para que se abran con ella
    for s in Zs:
        k=k_ or ('doorR' if s>0 else 'doorL');xf,xr=F_(mx(641)),F_(mx(681));ym,zm,hh,hw=1.562,1.098,.073,.095;n=8 if lejos else 14;t=(np.arange(n)+.5)*2*np.pi/n;f=1/np.power(np.abs(np.cos(t))**4.5+np.abs(np.sin(t))**4.5,1/4.5);L=xf-xr
        an_=[(xr,1.,1.),(xr+.55*L,.97,.97),(xr+.90*L,.84,.84),(xf,.62,.60)];A=[[(x,ym+hh*e*g*np.sin(a),s*(zm+hw*e_*g*np.cos(a))) for a,g in zip(t,f)] for x,e_,e in an_]
        for P in range(3):
            for i in range(n):
                j=(i+1)%n;q=[A[P][i],A[P][j],A[P+1][j],A[P+1][i]];nn=[normaliza(np.array(((.1,.35,1.1)[P],np.sin(a)*f_,s*np.cos(a)*f_))) for a,f_ in((t[i],f[i]),(t[j],f[j]),(t[j],f[j]),(t[i],f[i]))];v=[.5-.45*np.clip((p[1]-ym)/hh,-1,1) for p in q];c_=np.cross(np.subtract(q[1],q[0]),np.subtract(q[2],q[0]))@nn[0]>0
                for a in((0,1,2),(0,2,3)): a=a if c_ else a[::-1];M.tri(k,[q[e] for e in a],[(.3,v[e]) for e in a],'cromo',[nn[e] for e in a])
        c2(k,A[3],'cromo',[(.5,.5-.40*(p[1]-ym)/hh) for p in A[3]],(1,0,0));c2(k,A[0],'negro',[(.5,.5)]*n,(-1,0,0));c2(k,[(x-.002,ym+(y-ym)*.90,s*zm+(z-s*zm)*.90) for x,y,z in A[0]],'espejo',[(.5+.48*np.cos(a),.5-.48*np.sin(a)) for a in t],(-1,0,0))
        zb=lambda x,y:F_(rayo(TP,2,[(x,y)],1)[0]);xa,ya=F_(mx(650)),F_(my(269));xb_,yb=F_(mx(651)),F_(my(339.5));za,zc=zb(xa,ya),zb(xb_,yb);xm=F_(mx(659))
        if not lejos:
            M.caja(k,(F_(mx(633)),F_(mx(667))),(ya-.016,ya+.016),(s*(za-.01),s*(za+.022)),'cromo','z' if s>0 else 'Z');M.caja(k,(F_(mx(637)),F_(mx(665))),(yb-.011,yb+.011),(s*(zc-.01),s*(zc+.018)),'cromo','z' if s>0 else 'Z')
            M.tubo(k,[(xm,ya+.004,s*(za+.014)),(xm,ya+.022,s*(zm-.06)),(xm,ya+.026,s*(zm-.012)),(xm,ym-.06,s*(zm-.004))],.0085,6,'estribo');M.tubo(k,[(xm,ya+.026,s*(zm-.014)),(xm-.002,ya-.006,s*(zm-.004)),(xm-.006,ya-.045,s*(zm-.016)),(xb_,yb+.004,s*(zc+.012))],.0085,6,'estribo')
        else: M.tubo(k,[(xm,ya,s*za),(xm,ym-.06,s*zm),(xb_,yb,s*zc)],.010,3,'estribo')
espejos(None);espejos('far',True)
# ---- las plumas
for L in([(360,548),(545,538),(755,532)],[(977,522),(1140,532),(1299,552)]):
    q=np.array([(mfy(y-4),mz(x)) for x,y in L],float);x=rayo(TB,0,q,1);ok=(x>1.2)&(x<2.1);x=np.where(ok,x,np.median(x[ok]) if ok.any() else 1.66);print('pluma',x.round(3));M.tubo('body',[(F_(w)+.018,y+.010,z) for w,(y,z) in zip(x,q)],.0075,4,'negro')
# ---- estribos, escape, gancho y amortiguadores
for s in Zs:
    for x0,x1 in((664,738),(970,1042)):
        xa,xb=F_(mx(x0)),F_(mx(x1));yt,yb=.655,F_(my(546));z=.945;M.tubo('body',[(xa,yt,s*(z-.03)),(xa,yb+.04,s*z),(xa-.010,yb+.010,s*z),(xa-.04,yb,s*z),(xb+.04,yb,s*z),(xb+.010,yb+.010,s*z),(xb,yb+.04,s*z),(xb,yt,s*(z-.03))],.0165,6,'estribo');M.tubo('far',[(xa,yt,s*(z-.03)),(xa,yb,s*z),(xb,yb,s*z),(xb,yt,s*(z-.03))],.0165,3,'estribo')
    M.tubo('body',[(F_(mx(325)),F_(my(392)),s*.70),(F_(mx(312)),F_(my(478)),s*.72)],.032,7,'rojo')
xe,ye=F_(mx(1690)),.515;M.tubo('body',[(xe+.45,ye+.05,.36),(xe+.14,ye+.03,.46),(xe+.02,ye,.62),(xe-.03,ye-.004,.90)],(.036,.036,.044,.046),9,'escape');c2('body',[(xe-.03+.010*np.cos(a)*0+.040*np.cos(a),ye-.004+.040*np.sin(a),.901) for a in np.arange(10)*np.pi/5],'hueco',[(.5,.5)]*10,(0,0,1))
zt,y0,y1=.036,F_(mfy(1256)),F_(mfy(1204));xh=F_(mx(1872));M.caja('body',(xh,-2.70),(y0,y1),(-zt,zt),'chasis','X');c2('body',[(xh-.001,y0+.014,-.022),(xh-.001,y0+.014,.022),(xh-.001,y1-.014,.022),(xh-.001,y1-.014,-.022)],'hueco',[(.5,.5)]*4,(-1,0,0))
# ---- qué tan fino va cada retazo, y la pintura
def dens(pz,c,l):
    az=abs(c[2]);X,Y=c[0],c[1]
    if pz=='far': return .9 if l in(0,1,4,5) else .6 if l!=3 else .12
    if pz!='body': return 1. if l in(4,5) and az>.6 else .30
    if l==3: return .12
    for x in(XF,XT):
        if np.hypot(X-x,Y-RY)<.64 and az<.88 and Y<1.06: return .13
    if Y<.66 and az<.95 and X<2.95 and X>-3.05: return .14
    if X<-.77 and X>-3.08 and az<.86 and Y<1.45: return .34
    if l==2: return .42 if Y>1.2 else .5
    if l==0 and X>2.9 and Y>.97: return .3
    return 1. if l in(1,4,5) else .8
esp=lambda g,c:g+[(2*c-x,y) for x,y in g[::-1]]
GL=dict(vent=[(563,247),(567,239),(660,127),(671,120),(802,120),(812,129),(818,180),(819,249),(810,257),(570,258)],tras=[(894,126),(902,118),(1071,118),(1082,131),(1091,240),(1084,255),(907,255),(899,244)],frente=esp([(326,556),(322,550),(392,272),(404,261),(640,256)],876),atras=esp([(412,530),(446,304),(462,286),(700,276)],887),marco=esp([(384,530),(384,505),(424,300),(440,272),(470,262),(700,258)],887)[:6]+esp([(384,530),(384,505),(424,300),(440,272),(470,262),(700,258)],887)[6:]+[(1374,556),(1344,562),(430,562),(400,556)])
R1=np.array([(0,334),(172,333),(517,327),(855,322),(1159,321),(1832,319),(1950,319)],float);R2=np.array([(0,451),(430,451),(640,450),(855,448),(1159,446),(1387,445),(1643,433),(1950,423)],float)
TAP=[(1317,1368,355,404),(1667,1718,355,404)]
def caja_r(x,y,b,r=8): a=np.maximum(np.maximum(b[0]+r-x,x-b[1]+r),0);c_=np.maximum(np.maximum(b[2]+r-y,y-b[3]+r),0);return np.hypot(a,c_)-r
def pinta(p,s,pi):
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);v=s.max(1);mn=s.min(1);gr=s.mean(1,keepdims=True);R,G,B=s.T;n=len(p);g=np.full(n,.10,np.float32);em=np.zeros(n);mk=np.zeros(n,np.float32)
    az=(B>R*1.35)&(B>G*1.12)&(v>24);o=lin(np.clip(gr*.9+s*.1,6,225));lx,ly=PX(X),PY(Y);f_,fy_=FX(Z),FY(Y);atx=AX_(Z);lat=np.abs(NZ)>.35
    cer=np.where(X>.2,XF,XT);rw=np.hypot(X-cer,Y-RY)+1e-6;hacia=((X-cer)*NX+(Y-RY)*NY)/rw;arco=(rw<.66)&(Y<1.03)&((A<.86)|(hacia<-.45)&(A<.985)&(np.abs(NZ)<.6))&(X<2.93)&(X>-3.05)
    dentro=(X<-.745)&(X>-3.09)&(A<.965)&(Y>.80)&((NY>.35)&(A<.86)|(Z*NZ<-.25*A)|(NX>.4)&(X<-2.9)|(NX<-.35)&(X>-.95))&~((X>-.80)&(Y>1.50));arco&=~dentro
    riel=(X<-.752)&(X>-3.09)&(Y>1.446)&(A>.80)|(X<-.752)&(X>-3.06)&(Y>1.43)&((A<.90)|(NY>.6))|(X<=-3.06)&(Y>1.478)
    filo=(X<-.752)&(X>-3.075)&(A>.90)&(Y>1.37)&(Y<1.4475)&(Z*NZ>-.3);riel&=~filo                          # la lata de afuera del balde, hasta donde la tapa la cubre: blanca y derecha
    defd=(X>2.99)&(Y<.915)|(X>2.6)&(Y<.915)&(A>.90)&~az|(X<-3.10)&(Y<.86)&~az|(X<-3.145)&(Y<.88)
    bajo=((Y<.655)&(A<.93))|(NY<-.5)&(Y<.70)&(A<.99)|(Y<.62);sil=lat&(A>.90)&(X>-1.95)&(X<1.85)&(Y>.640)&(Y<.72)&(rw>.60);bajo&=~sil;bajo&=~defd;arco&=~defd;az&=~arco&~bajo&~dentro&~defd&~riel
    az|=sil|(X<-3.0)&lat&(A>.88)&(Y>1.2)&(Y<1.445)|(X<-.80)&(X>-3.05)&lat&(A>.90)&(Z*NZ>0)&(Y>1.37)&(Y<1.447);tras=(NX<-.5)&(X<-3.0)&(X>-3.145)&(A<.99);az|=filo&~dentro;az|=tras&(fy_>575)&(fy_<988)&(np.abs(atx-300)>4)&(np.abs(atx-1475)>4)
    P2=np.c_[lx,ly]
    def contra(P,pol): return np.maximum(dist(P/50,np.array(pol)/50),-9)*50                             # + dentro, − fuera, en puntos de la lámina
    la=(A>.60)&(X<1.45)&(X>-.60)&(Y>1.40);de_=(NX>-.5)&(X<2.0)&(X>.85)&(Y>1.45)&(np.abs(NZ)<.80);tr=(NX<.3)&(X>-1.)&(X<-.45)&(Y>1.45)&(np.abs(NZ)<.9);Qf=np.c_[f_,fy_];Qt=np.c_[atx,fy_]
    da,db=(np.where(la,contra(P2,GL[k]),-999) for k in('vent','tras'));dl=np.maximum(da,db);df=np.where(de_,contra(Qf,GL['frente']),-999);dt=np.where(tr,contra(Qt,GL['atras']),-999);dm=np.where(tr,contra(Qt,GL['marco']),-999)
    va,vb,vf,vt=da>0,db>0,df>0,dt>0;goma=(dl<=0)&(dl>-5)|(df>0)&(df<8)|(dm>0)&~vt;vf&=~goma;blan=~goma&((dl<=-5)&(dl>-17)|(df<=0)&(df>-24)&(fy_<560)&(dl<-5)|(dm<=0)&(dm>-22)&(dl<-5));ma=goma&~(va|vb|vf|vt);ven=va|vb|vf|vt
    vid=va|vb|vf|vt;blan|=~goma&~vid&((X>.85)&(X<1.95)&(Y>1.42)&(A>.45)&(NY>-.6)|(X>-1.)&(X<-.45)&(Y>1.50)&(NX<.3)&(dl<-5));az|=blan&~vid;az&=~vid&~ma;costado=pi<3;k=np.nonzero(az)[0];me=media(p,v,k);r=np.clip((v[k]+3)/(me+3),.12,1.05);r=np.where(r>.86,1,r/.86)
    r=np.where(r>.40,np.minimum(1,.72+(r-.40)*.62),r);r=np.where(blan[k],1,r)
    r=np.where((NY[k]>.55)&(r>.45),1,r)
    r=np.where(filo[k]&(Y[k]>1.425),1,r)
    r=np.where(sil[k]&(r<.7),.85,r);r=np.where(tras[k]&(fy_[k]>575)&(r<.9),.95,r)
    xc=1024-X[k]*282;yc_=1430-Y[k]*282-(1430-380-1.05*282)                                           # donde Tripo infló la base del espejo y la manija no va su sombra
    r=np.where((xc>660)&(xc<776)&(yc_>258)&(yc_<380)&lat[k],1,r);r=np.where((NX[k]<-.5)&(A[k]<.4)&(Y[k]>.93),1,r)
    jun=np.abs(dist(np.c_[X[k],Y[k]],M.LIN));cj=(np.abs(NZ[k])>.55)&(A[k]>.6)&(jun<.018);r=np.where(cj,np.interp(jun,(.003,.0075),(.34,1)),r)
    # las bandas de la lámina: blanca arriba, filo gris, roja, filo gris, blanca abajo
    y1=np.interp(lx,R1[:,0],R1[:,1]);y2=np.interp(lx,R2[:,0],R2[:,1]);col=np.zeros(n,np.int8);col[(ly>y1)&(ly<y2)]=1;col[(np.abs(ly-y1)<2.6)|(np.abs(ly-y2)<2.2)]=2;col[(ly>y2+2.2)&(ly<y2+4)]=4
    de=(NX>.5)&(X>2.9);col[de]=np.where((fy_[de]>914)&(fy_[de]<951),1,np.where(fy_[de]>=951,4,0));at=((NX<-.5)&(X<-3.0)|(NX<-.15)&(X<-3.07))&(A<.985);c_=np.where((fy_>916)&(fy_<968),1,0);c_=np.where((np.abs(fy_-970)<2.5)|(np.abs(fy_-917)<2.5),2,c_);ti=(atx>301)&(atx<1474);c_=np.where(ti&(fy_>710)&(fy_<914),3,c_);c_=np.where(ti&(fy_>812)&(fy_<881),4,c_);c_=np.where(~ti&(fy_>728)&(fy_<968),1,c_);c_=np.where(ti&(fy_>986),4,c_);col=np.where(at,c_,col)
    ck=col[k];b_=np.array((BLANCO,ROJA,FILO,(196,198,201),(22,22,23)),np.float32)[ck];fin=np.zeros(n,bool)
    al=ck==3;tono=np.ones(len(k));tono[al]=1-.18*((fy_[k][al]-710)/204)+.05*np.sin(atx[k][al]*.011)
    o[k]=np.where((ck==1)[:,None],lin(GRIS)*np.power(r,1.35)[:,None],lin(b_)*(np.power(r,np.where(ck==0,1.0,1.2))*tono)[:,None]);mk[k]=ck==1;g[k]=np.select([ck==3,ck==4,ck==2],[.55,.35,.6],.88)
    def raya(m,c,b): o[m]=lin(np.array(c,float));mk[m]=0;g[m]=b
    raya(at&az&ti&(np.abs(fy_-707)<2.2),(96,97,98),.3);raya(at&az&((np.abs(atx-300)<3)|(np.abs(atx-1475)<3))&(fy_<990),(30,30,31),.2)
    iz=az&(Z<-.5)&lat
    for b in TAP: m=iz&(np.abs(caja_r(lx,ly,b))<1.3);o[m]=o[m]*.18;
    # vidrios: el poste del ventilete, los marcos de la corrediza de atrás y los empaques
    o[vid]=lin(np.array((40,48,53)))*(1+.5*np.clip((Y[vid]-1.72)*3,-.4,.6))[:,None];o[vb|vt]=lin(np.array((26,29,32)));g[vid]=1
    t=(ly-120)/138;raya(va&(np.abs(lx-(668-9*t))<4.5),(18,18,19),.3);raya(vt&(np.minimum.reduce([np.abs(atx-718),np.abs(atx-887),np.abs(atx-1055)])<4),(16,16,17),.3);raya(ma,(20,20,21),.3)
    re=~az&~arco&~bajo&~vid&~ma&~dentro&~defd&~riel;em_=re&((A>.5)&lat&(Y>1.36)|(Y>1.42)|(NX>.2)&(X<1.95)&(X>.9)&(Y>1.36));raya(em_,(19,19,20),.25);re&=~em_
    os_=re&(v<=78);o[os_]*=.8;g[os_]=.18;cl=re&(v>78);o[cl]=lin(np.clip(gr[cl]*.5,20,90));g[cl]=.3
    o[arco|bajo]=lin(np.array((22,22,23.)))*(.75+.5*rng.random(((arco|bajo).sum(),1)));g[arco|bajo]=.05
    di=np.nonzero(dentro)[0];o[di]=lin(np.clip(20+gr[di]*np.where(B[di]>R[di]*1.5,.25,.85)[:,None],14,52));g[di]=.10;raya(riel,(24,24,25),.18)
    q=np.clip(.70+.75*(gr[defd]/48),.62,1.25);o[defd]=lin(np.array((44,44,46.)))*q;g[defd]=.34;hu=defd&(X>3.0)&(v<22)&(np.abs(NX)>.3)&(A<.6);o[hu]*=.35
    return o,g,mk,em
M.reserva(1400);print('mano',{k:len(v) for k,v in M.EX.items()})
M.hornea(dens,pinta,(560,520,480,450,420,390,360,330,300,270,240,210,180),.34)
R_=lambda v:[round(float(a),4) for a in v]
M.guarda(OUT,dict(negra=True,luces=1,wheel=dict(r=RY,pos=[R_((x,RY,s*ZW)) for x in(XF,XT) for s in(1,-1)]),doors=[dict(side=s,hinge=R_((M.LIN[:,0].max(),1.,s*.965))) for s in(1,-1)]),ROJA)
