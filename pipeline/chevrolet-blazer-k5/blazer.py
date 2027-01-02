# 2) La Chevrolet K5 Blazer Silverado de 1987, según su lámina. De Tripo sale la carrocería; a mano, la parrilla, los faros, las luces, las ruedas,
# los espejos, las plumas, los estribos, el escape, el gancho y la cabina por dentro. Las bandas de la pintura van con las medidas de la lámina.
# uso: W=<trabajo> PYTHONPATH=pipeline/f600-chiva python3 blazer.py <salida>
import sys,numpy as np,cv2
from comun import *
from base import mx,my,mz,mza,mfy,XF,XT,RY,px as PX,py as PY,fx as FX,ax as AX_,fy as FY
from partes import dist
OUT=sys.argv[1];D=dict(np.load(f'{base.W}/p.npz'));M=Modelo('blazer',D);rng=np.random.default_rng(3);Zs=(1,-1)
PLATA=(142,147,151);NEGRO=(19,19,21);FIBRA=(40,40,42);ROJA=(196,38,34)
def c2(k,p,h,uv,hacia,dos=False):  # un polígono plano, mirando hacia donde se le diga
    p=np.asarray(p,float);uv=np.asarray(uv,float);n=sum(np.cross(p[i]-p[0],p[i+1]-p[0]) for i in range(1,len(p)-1));s=n@np.asarray(hacia,float)>0
    for a in abanico(p):
        for b in ((list(a) if s else list(a)[::-1]),)+((list(a)[::-1] if s else list(a),) if dos else ()): M.tri(k,p[b],uv[b],h)
lejos_=lambda p,g:dist(p/10,np.array(g,float)/10)*10  # dist() no mide más allá de 9
desde=lambda k:len(M.EX.get(k,[]))
# ---- mosaicos. Los de la trompa y la cola se dibujan al doble y se achican: las medidas son las de la lámina
gr=lambda a,b,n=24:np.repeat(np.linspace(a,b,n)[:,None,None],n,1)*np.ones(3)
M.hoja('cromo',np.interp(np.arange(32),(0,9,15,17,24,31),(236,246,168,92,150,196))[:,None,None]*np.ones((32,24,3)),.78);M.hoja('negro',(15,15,16),.12);M.hoja('chasis',(25,25,26),.10)
M.hoja('espejo',np.linspace((176,190,202),(120,134,146),24)[:,None]*np.ones((1,24,1)),1);M.hoja('acero',gr(150,84),.45);M.hoja('estribo',gr(112,66),.35);M.hoja('rojo',gr(150,70)*np.array((1,.13,.13)),.3);M.hoja('hueco',(5,5,6),.05)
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
def faro(alta):
    d=Dib(0,0,106,69,6);d.r(1.5,1.5,104.5,67.5,196,9,150);d.r(4,4,102,65,132,7,152);z=d.z;y,x=np.mgrid[:d.a.shape[0],:d.a.shape[1]]/z;k=(x>6)&(x<100)&(y>6)&(y<63)
    f=1+.22*np.exp(-(((x-53)/26)**2+((y-34)/17)**2))+.05*np.sign(np.sin(x*1.05))-.04*(np.sin(y*.9)>.6);d.a=np.where(k[...,None],d.a*f[...,None],d.a)
    for a,b,c,e,v in(((30,35,71,45,214),(34,12,68,17,150)) if alta else ((36,7,68,17,236),(35,34,70,42,205))): d.r(a,b,c,e,v,2)
    return d.sale(106,69)
FA,FB=faro(1),faro(0);M.hoja('faroA',FA,.9);M.hoja('faroB',FB,.9)
# la mitad izquierda de la trompa (217 a 767), que se repite en espejo
d=Dib(217,528,767,756,(14,14,15));d.r(219,529,900,756,172,22,128);d.r(221,531,900,539,232,9,205);d.r(224,540,900,747,118,20,150);d.r(225,743,900,747,212);d.r(217,748,900,756,13);d.r(231,546,377,742,12,10);d.r(233.5,548,375.5,740,156,9,134)
d.r(244,629,364,635,206,3,176);d.r(238,552,243,736,186,2)
for y,T_ in((558,FA),(665,FB)):
    d.r(250.5,y-2,360,y+71,8,11);z=d.z;q=cv2.resize(T_,(106*z,69*z),interpolation=cv2.INTER_LINEAR);a,b=int((252.5-217)*z),int((y-528)*z);d.a[b:b+69*z,a:a+106*z]=q;d.r(302,y-7,307,y-2,6,2);d.r(243,y+30,248,y+35,6,2)
for y0,y1,bar in((547,630,((575,588),)),(658,742,((695,704),))):
    d.r(378,y0,900,y1,148,0,122);d.r(388,y0+3,900,y1-15 if y0<600 else y1-10,7)
    if y0>600:
        k=d.r(391,y0+10,473,y1-14,(176,108,70),1,(150,98,72));yy,xx=np.nonzero(k);d.a[yy,xx]*=(1-.20*((xx//5)%2)-.10*((yy//7)%3==0)+.28*np.exp(-(((xx/d.z-36-174)/12)**2)))[:,None]
    for a,b in bar: d.r(388,a,900,b,206,0,120);d.r(388,a,900,a+3,232)
    d.r(388,y1-15 if y0<600 else y1-10,900,y1-9 if y0<600 else y1-7,120);d.r(380,y1-8 if y0<600 else y1-6,900,y1-2,226,1,170);d.r(388,y0,900,y0+4,176,0,120)
    for x in(475.5,572,667.5): d.r(x-2.2,y0+3,x+2.2,y1-10,150);d.r(x-1,y0+3,x+.6,y1-10,196)
    d.r(761,y0+3,773,y1-10,158);d.r(762.5,y0+3,765,y1-10,206)
d.r(378,632,900,657,(17,17,19))
TR=d.sale(550,228);M.hoja('trompa',TR,np.where(TR.mean(2)>90,.72,.12))
q=np.zeros((228,550),np.float32);q[140:200,174:256]=.22;M.HJ['trompa'][...,5]=q
d=Dib(0,0,80,116,(120,120,122));d.r(0,0,80,116,214,3,150);d.r(3.5,3.5,76.5,112.5,(60,6,6),3);d.r(5,5,75,111,(168,12,14),2,(190,14,16));d.r(5,5,20,111,(116,6,8),2,(150,10,12));y,x=np.mgrid[:464,:320]/4;f=1-.16*((x*1.4).astype(int)%2)+.25*np.exp(-((x-52)/9)**2-((y-44)/40)**2);d.a*=np.where(d.a[...,:1]>d.a[...,1:2]*3,f[...,None],1);d.r(14,80,42,106,(120,50,48),1);d.r(15,81,41,105,(206,186,184),1,(170,150,150))
T=d.sale(80,116);em=np.zeros((116,80),np.float32);em[6:78,8:74]=.75;em[80:110,44:74]=.6;M.hoja('cola',T,.85,0,em)
# ---- ruedas: la banda con tacos, el costado, y el aro negro con su anillo de pernos
q=np.full((96,64,3),38.);yy,xx=np.mgrid[:96,:64]
for i,(a,b,c,e) in enumerate(((4,2,26,24),(36,4,60,20),(10,30,34,50),(42,28,62,46),(2,56,24,70),(30,54,56,74),(8,76,30,94),(40,78,60,94))): cv2.rectangle(q,(a,b),(c,e),(54,)*3,-1);cv2.line(q,(a+3,(b+e)//2),(c-3,(b+e)//2+2),(26,)*3,1)
q[:,0:2]=14;q[:,30:32]-=12;q[48:51]-=10;M.hoja('huella',np.clip(q,8,60),.05)
q=np.full((40,64,3),46.);q[:,:5]=11;q[:,34:37]=14;q[20:24,8:30]=22;q[12:15,40:62]=20;M.hoja('hombro',q,.05);M.hoja('hule',(28,28,29),.08)
S=512;c=S/2;a=np.full((S,S,3),39.,np.float32);RR=lambda m:int(m/RY*c);y,x=np.mgrid[:S,:S]+.5-c;r=np.hypot(x,y)/c*RY
for m in(.36,.375,.40): a[np.abs(r-m)<.0015]=27
def an(r0,r1,v): a[(r>=r0)&(r<r1)]=v
an(0,.236,24);an(.225,.236,48);an(.168,.222,26);an(.160,.168,13);an(.0,.160,31)
def pun(m,t,rad,v,ex=1.,g=0.): cv2.ellipse(a,(int(c+m/RY*c*np.cos(t)),int(c+m/RY*c*np.sin(t))),(max(int(rad*ex/RY*c),1),max(int(rad/RY*c),1)),np.degrees(t)+90,0,360,(float(v),)*3,-1,cv2.LINE_AA)
for i in range(20): t=(i+.5)*np.pi/10;pun(.196,t,.0085,14);pun(.196,t,.0062,212)
for i in range(9): t=-np.pi/2+(i+.5)*2*np.pi/9;pun(.126,t,.0205,46,1.3);pun(.1245,t,.0185,4,1.3)
an(.072,.080,16);an(0,.072,27)
for i in range(8): t=i*np.pi/4;pun(.060,t,.0095,10);pun(.060,t,.0062,64)
an(.030,.040,12);an(.018,.030,168);an(.0,.018,120);an(.0,.012,92)
a=cv2.GaussianBlur(a,(0,0),1.1);h=300;q=cv2.resize(a,(h,h),interpolation=cv2.INTER_AREA);r=cv2.resize(r.astype(np.float32),(h,h));M.hoja('aroD',q,np.where(r<.235,np.where(q.mean(2)>90,.7,.30),.07))
def uvc(r,a): return .5+r/RY/2*np.cos(a),.5-r/RY/2*np.sin(a)
ZW=.885;o=.165
def llanta(k,n,x=0,y=0,z=0,sg=1,lej=False):
    per=[(0,o-.040),(.029,o-.042),(.032,o-.070),(.072,o-.078),(.078,o-.096),(.150,o-.104),(.166,o-.060),(.170,o-.022),(.222,o-.018),(.236,o-.026),(.262,o-.010),(.330,o),(.385,o-.008)] if not lej else [(0,o-.06),(.17,o-.04),(.24,o-.02),(.385,o-.008)]
    per+=[(.425,o-.030,'hombro'),(RY,o-.055,'hombro'),(RY,-o+.055,'huella'),(.400,-o+.012,'hombro')]+([(.235,-o+.01,'hule'),(.22,-o+.09,'negro'),(0,-o+.10,'negro')] if not lej else [(0,-o+.03,'hule')]);i=desde(k);M.torno(k,[(*p,'aroD') if len(p)<3 else p for p in per],n,'aroD',(0,0,0),'z',uvc)
    for j in range(i,len(M.EX[k])):
        p,nn,uv,hh=M.EX[k][j]
        if sg<0: p=(p*[1,1,-1])[::-1];nn=(nn*[1,1,-1])[::-1];uv=uv[::-1]
        M.EX[k][j]=(p+[x,y,z],nn,uv,hh)
llanta('wheel',24);M.EX['wheelR']=list(M.EX['wheel'])
for s in Zs: llanta('far',10,XF,RY,s*ZW,s,True);llanta('far',10,XT,RY,s*ZW,s,True)
# ---- por dentro de la cabina
M.cabina(((-.08,.44),(.92,1.14)),((-.24,-.06),(1.10,1.72)),((.56,.78),(1.16,1.40)),(.40,1.40,-.42),[.70,.90,1.10,1.30,1.42,1.56,1.76,1.965],.66);M.hoja('asiento',(46,46,48),.08)
TB=D['bodyV'][D['bodyF']];TP=np.concatenate([TB,D['doorRV'][D['doorRF']],D['doorLV'][D['doorLF']]])
# ---- la trompa: una lámina apenas curva por delante de la de Tripo, y los cuatro faros y la barra de la parrilla con su relieve
ZC=np.array((0,.20,.45,.70,.85,.912));XC=np.array((2.281,2.276,2.266,2.246,2.236,2.226));cx=lambda z:np.interp(np.abs(z),ZC,XC)
YC0,YC1=float(mfy(754)),float(mfy(528));us=lambda z:(z/base.MF)/550
for k,Zq in(('body',ZC),('far',np.array((0,.5,.912)))):
    for s in Zs:
        for a,b in zip(Zq,Zq[1:]): M.quad(k,[(cx(z),y,s*z) for z,y in((b,YC0),(a,YC0),(a,YC1),(b,YC1))][::1 if s>0 else -1] if False else ([(cx(b),YC0,s*b),(cx(a),YC0,s*a),(cx(a),YC1,s*a),(cx(b),YC1,s*b)] if s>0 else [(cx(a),YC0,s*a),(cx(b),YC0,s*b),(cx(b),YC1,s*b),(cx(a),YC1,s*a)]),'trompa',uv=(1-us(b),0,1-us(a),1) if s>0 else (1-us(a),0,1-us(b),1))
for s in Zs:
    for x0 in(.45,.62):
        pass
    for h_,y in(('faroA',558),('faroB',665)):
        z0,z1=float(mz(252.5)),float(mz(358.5));y1,y0=float(mfy(y)),float(mfy(y+69))
        for k in('head','far'): c2(k,[(cx(z)+.006,yy_,s*z) for z,yy_ in((z0,y0),(z1,y0),(z1,y1),(z0,y1))],h_,[(0,1),(1,1),(1,0),(0,0)],(1,0,0))
for y0,y1 in((574,589),(617,630),(694,705),(732,742)):  # las barras horizontales, salidas un dedo
    a,b=float(mfy(y1)),float(mfy(y0))
    for s in Zs:
        for p,q_ in((0,.35),(.35,.638)):
            X=lambda z:cx(z)+.016
            for f,n in(([(X(p),a,s*p),(X(q_),a,s*q_),(X(q_),b,s*q_),(X(p),b,s*p)],(1,0,0)),([(X(p),b,s*p),(X(q_),b,s*q_),(X(q_)-.016,b,s*q_),(X(p)-.016,b,s*p)],(0,1,0)),([(X(p),a,s*p),(X(q_),a,s*q_),(X(q_)-.016,a,s*q_),(X(p)-.016,a,s*p)],(0,-1,0))): c2('body',f,'cromo',[(0,.52),(1,.52),(1,.05),(0,.05)] if n[0] else [(.5,.1 if n[1]>0 else .6)]*4,n)
# ---- luces de atrás
for s in Zs:
    zc=float(765-184)*base.MF;b=(float(765-222.5)*base.MF,float(765-151)*base.MF);y0,y1=float(mfy(703)),float(mfy(585));x=-2.2555
    def cola(k,x,v0,v1,w0,w1):  # v: de arriba abajo; w: de afuera hacia el centro
        ya,yb=y1-(y1-y0)*v1,y1-(y1-y0)*v0;za,zb=b[1]-(b[1]-b[0])*w0,b[1]-(b[1]-b[0])*w1;c2(k,[(x,ya,s*za),(x,ya,s*zb),(x,yb,s*zb),(x,yb,s*za)],'cola',[(w0,v1),(w1,v1),(w1,v0),(w0,v0)],(-1,0,0))
    cola('body',x,0,1,0,1);cola('far',x,0,1,0,1);cola('tail',x-.004,.05,.67,.08,.94)
    c2('body',[(x,y0,s*b[1]),(x,y1,s*b[1]),(x+.10,y1,s*(b[1]+.004)),(x+.10,y0,s*(b[1]+.004))],'cola',[(.95,.95),(.95,.05),(.10,.05),(.10,.95)],(0,0,s));c2('body',[(x,y1,s*b[0]),(x,y1,s*b[1]),(x+.1,y1,s*b[1]),(x+.1,y1,s*b[0])],'cromo',[(.5,.2)]*4,(0,1,0))
# ---- molduras cromadas: el filo de los arcos, la franja del costado, el marco de la ventana de atrás y la manija
q=np.zeros((32,24,3));q[:]=np.interp(np.arange(32),(0,2,4,9,11,13,19,21,23,28,31),(60,225,236,150,70,150,128,70,150,120,40))[:,None,None];M.hoja('moldura',q,.7);M.hoja('filo',gr(222,128),.72);M.hoja('alu',gr(214,150),.5)
zl=lambda x,y:np.array([rayo(TP,2,[(a,b)],1)[0] for a,b in zip(np.atleast_1d(x),np.atleast_1d(y))],float)
def alisado(z,k=5): z=np.where(z>.5,z,np.nan);i=np.arange(len(z));ok=~np.isnan(z);z=np.interp(i,i[ok],z[ok]);q=np.pad(z,k//2,'edge');return np.array([np.median(q[j:j+k]) for j in range(len(z))])
AD=[(175,588),(174,560),(177,480),(184,455),(196,437),(215,425),(250,417),(320,412),(400,412),(450,416),(478,422),(498,434),(510,450),(518,470),(526,500),(545,588),(553,604)]
AT=[(1235,604),(1243,540),(1247,495),(1252,470),(1262,455),(1280,443),(1310,435),(1360,431),(1440,430),(1520,431),(1560,434),(1585,441),(1602,455),(1613,475),(1620,510),(1628,560),(1632,582)]
for L,c_ in((AD,(355,640)),(AT,(1435,640))):
    L=np.array(L,float);d_=np.array(c_)-L;L2=L+d_/np.linalg.norm(d_,axis=1,keepdims=True)*7;u_=d_/np.linalg.norm(d_,axis=1,keepdims=True);z=alisado(np.max([zl(mx((L+u_*e)[:,0]),my((L+u_*e)[:,1])) for e in(-6,-2,1,4)],0),3)+.006
    for s in Zs:
        for k in('body','far'):
            I_=range(len(L)-1) if k=='body' else None;Q=L if k=='body' else L[::4];Q2=L2 if k=='body' else L2[::4];zz=z if k=='body' else z[::4]
            for i in range(len(Q)-1):
                a=[(float(mx(Q[j][0])),float(my(Q[j][1])),s*zz[j]) for j in(i,i+1)];b_=[(float(mx(Q2[j][0])),float(my(Q2[j][1])),s*(zz[j]-.002)) for j in(i,i+1)]
                c2(k,[a[0],a[1],b_[1],b_[0]],'filo',[(.1,0),(.9,0),(.9,1),(.1,1)],(0,0,s))
                if k=='body':
                    n_=np.array([float(-(c_[0]-Q[i][0])),0]);e_=[(p[0],p[1],p[2]-s*.014) for p in a];h_=((a[0][0]+a[1][0])/2-float(mx(c_[0])),(a[0][1]+a[1][1])/2-float(my(c_[1])),0);c2(k,[a[0],a[1],e_[1],e_[0]],'filo',[(.5,.1)]*4,h_);e_=[(p[0],p[1],p[2]-s*.05) for p in b_];c2(k,[b_[0],b_[1],e_[1],e_[0]],'filo',[(.5,.95)]*4,(-h_[0],-h_[1],0))
for x0,x1,k_ in((524,650,'body'),(655,1073,'door'),(1078,1249,'body'),(1612,1846,'body')):
    xs=np.linspace(x0,x1,max(3,int((x1-x0)/36)));zq=lambda *y:alisado(np.max([zl(mx(xs),my(np.full(len(xs),float(v)))) for v in y],0),3);za,zb,zm_=zq(470,475),zq(496,491),zq(479,483,487);q=np.maximum(0,zm_-(za+zb)/2);za,zb=za+q,zb+q;e=.013 if x0==1078 else .007
    for s in Zs:
        for k in(k_ if k_=='body' else 'doorR' if s>0 else 'doorL','far'):
            ii=list(range(len(xs))) if k!='far' else [0,len(xs)-1]
            for i,j in zip(ii,ii[1:]):
                xa,xb=float(mx(xs[i])),float(mx(xs[j]));yt,yb=float(my(471.5)),float(my(494.5));q=[(xa,yb,s*(zb[i]+e)),(xb,yb,s*(zb[j]+e)),(xb,yt,s*(za[j]+e)),(xa,yt,s*(za[i]+e))];c2(k,q,'moldura',[(.1,1),(.9,1),(.9,0),(.1,0)],(0,0,s))
                if k!='far': c2(k,[q[3],q[2],(xb,yt,q[2][2]-s*.012),(xa,yt,q[3][2]-s*.012)],'filo',[(.5,.1)]*4,(0,1,0));c2(k,[q[0],q[1],(xb,yb,q[1][2]-s*.012),(xa,yb,q[0][2]-s*.012)],'filo',[(.5,.95)]*4,(0,-1,0))
VT=[(1143,112),(1146,97),(1162,87),(1400,87),(1626,90),(1650,98),(1664,116),(1693,208),(1692,226),(1676,238),(1400,238),(1194,238),(1173,234),(1161,215)]
VT=[tuple(np.array(a)*(1-t)+np.array(b)*t) for a,b in zip(VT,VT[1:]+VT[:1]) for t in((.25,.75) if np.hypot(a[0]-b[0],a[1]-b[1])<60 else (18/np.hypot(a[0]-b[0],a[1]-b[1]),1-18/np.hypot(a[0]-b[0],a[1]-b[1])))];vt_=np.array(VT,float);z=zl(mx(vt_[:,0]),my(vt_[:,1]));yy=my(vt_[:,1]);ok=z>.6;co=np.polyfit(yy[ok],z[ok],1);co=np.polyfit(yy[ok][np.abs(z[ok]-np.polyval(co,yy[ok]))<.03],z[ok][np.abs(z[ok]-np.polyval(co,yy[ok]))<.03],1);print('ventana',z.round(3),np.polyval(co,yy).round(3))
for s in Zs:
    for k,n in(('body',5),('far',3)): M.tubo(k,[(float(mx(a)),float(my(b)),s*(float(np.polyval(co,my(b)))+.010)) for a,b in VT],.0145,n,'alu',cierra=True)
    M.tubo('body',[(float(mx(a)),float(my(b)),s*(float(np.polyval(co,my(b)))+.004)) for a,b in((1378,92),(1402,233))],.010,4,'alu')
    for y_ in(92,232): x_=float(mx(1209));yc=float(my(y_));z_=float(np.polyval(co,yc));M.caja('body',(x_-.028,x_+.028),(yc-.011,yc+.011),(s*z_,s*(z_+.026)),'acero')
    k='doorR' if s>0 else 'doorL';z_=float(np.nanmax([zl(mx([982,1000,1020,1040,1058]),my([v]*5)).max() for v in(291,297,303,308)]));x0,x1,x2=(float(mx(v)) for v in(1064,975,1036));ya,yb,yc=(float(my(v)) for v in(288,299,311))
    M.caja(k,(x0,x1),(yb,ya),(s*(z_-.04),s*(z_+.014)),'cromo');M.caja(k,(x0,x1),(yc,yb),(s*(z_-.04),s*(z_+.002)),'negro');M.caja(k,(x0,x2),(yc,yb),(s*(z_-.04),s*(z_+.008)),'cromo')
# ---- espejos cromados con su base en la puerta
def espejos(k_,lejos=False):  # van en la puerta, para que se abran con ella
    for s in Zs:
        k=k_ or ('doorR' if s>0 else 'doorL')
        ym,zm,hh,hw=1.548,1.083,.084,.099;n=8 if lejos else 16;t=(np.arange(n)+.5)*2*np.pi/n;f=1/np.power(np.abs(np.cos(t))**4+np.abs(np.sin(t))**4,1/4)
        an_=[(.333,1.,1.),(.400,.98,.98),(.470,.80,.78),(.505,.48,.44)];A=[[(x,ym+hh*e*g*np.sin(a),s*(zm+hw*e_*g*np.cos(a))) for a,g in zip(t,f)] for x,e_,e in an_]
        for (P,i0) in zip(range(3),range(3)):
            for i in range(n):
                j=(i+1)%n;q=[A[P][i],A[P][j],A[P+1][j],A[P+1][i]];nn=[normaliza(np.array(((.1,.35,1.1)[P],np.sin(a)*f_,s*np.cos(a)*f_))) for a,f_ in((t[i],f[i]),(t[j],f[j]),(t[j],f[j]),(t[i],f[i]))];v=[.5-.45*np.clip((p[1]-ym)/hh,-1,1) for p in q];c_=np.cross(np.subtract(q[1],q[0]),np.subtract(q[2],q[0]))@nn[0]>0
                for a in((0,1,2),(0,2,3)): a=a if c_ else a[::-1];M.tri(k,[q[e] for e in a],[(.3,v[e]) for e in a],'cromo',[nn[e] for e in a])
        c2(k,A[3],'cromo',[(.5,.3)]*n,(1,0,0));c2(k,A[0],'cromo',[(.5,.62)]*n,(-1,0,0));c2(k,[(x-.002,ym+(y-ym)*.88,s*zm+(z-s*zm)*.88) for x,y,z in A[0]],'espejo',[(.5+.48*np.cos(a),.5-.48*np.sin(a)) for a in t],(-1,0,0))
        zb=lambda x,y:float(rayo(TP,2,[(x,y)],1)[0]);xs=[float(mx(v)) for v in(728,788,779,738)];ys=[float(my(v)) for v in(271,271,329,329)];P=[(x,y,s*(zb(x,y)+e)) for x,y,e in zip(xs,ys,(.030,.030,.040,.040))];B=[(x,y,s*(zb(x,y)-.004)) for x,y in zip(xs,ys)]
        xm=(xs[0]+xs[1])/2;top,bot=(xm,ys[0]+.004,P[0][2]+s*.022),(xm,ys[2],P[2][2]+s*.006)  # la base lleva un lomo al medio
        for q in([P[0],top,bot,P[3]],[top,P[1],P[2],bot]): c2(k,q,'cromo',[(.2,.05),(.8,.05),(.8,.60),(.2,.60)],(0,0,s))
        if not lejos:
            for i in range(4): j=(i+1)%4;m_=(np.add(P[i],P[j])-np.add(P[0],P[2]))/2;c2(k,[P[i],P[j],B[j],B[i]],'cromo',[(.5,.55)]*4,(m_[0],m_[1],0))
            M.tubo(k,[(xm,ys[0]-.01,P[0][2]+s*.008),(xm-.004,ys[0]+.05,P[0][2]+s*.012),(xm-.03,ym-.05,s*(zm-.07))],(.011,.010,.010),6,'cromo')
        else: M.tubo(k,[(xm,ys[0],P[0][2]),(xm-.03,ym,s*(zm-.05))],.011,3,'cromo')
espejos(None);espejos('far',True)
# ---- las plumas, con su brazo
for L in([(375,366),(500,357),(620,358)],[(492,352),(560,362),(615,374)],[(783,356),(905,356),(1022,364)],[(905,352),(1020,378),(1138,407)]):
    q=np.array([(mfy(y-4),mz(x)) for x,y in L],float);x=rayo(TB,0,q,1);ok=(x>.6)&(x<1.25);x=np.where(ok,x,np.median(x[ok]) if ok.any() else .95);M.tubo('body',[(float(w)+.016,y+.008,z) for w,(y,z) in zip(x,q)],.007,4,'negro')
# ---- estribos, escape, gancho y amortiguadores
for s in Zs:
    ya,yb=.600,.497;xa,xb=.472,.272;M.tubo('body',[(xa,ya,s*.80),(xa,ya-.01,s*.95),(xa-.008,yb+.03,s*.99),(xa-.035,yb,s*1.0),(xb+.035,yb,s*1.0),(xb+.008,yb+.03,s*.99),(xb,ya-.01,s*.95),(xb,ya,s*.80)],.021,6,'estribo')
    xe,ye=float(mx(1658)),.562;M.tubo('body',[(xe+.10,ye+.02,s*.40),(xe,ye,s*.52),(xe,ye,s*.89)],.036,10,'acero');c2('body',[(xe+.030*np.cos(a),ye+.030*np.sin(a),s*.891) for a in np.arange(10)*np.pi/5],'hueco',[(.5,.5)]*10,(0,0,s))
    for pa,pb in(((479,468),(463,548)),((1531,488),(1519,545))): M.tubo('body',[(float(mx(pa[0])),float(my(pa[1])),s*.66),(float(mx(pb[0])),float(my(pb[1])),s*.66)],.030,7,'rojo')
M.caja('body',(-2.20,-2.11),(.545,.605),(-.40,.40),'chasis','X');zt=.041;y0,y1=.495,.573
M.caja('body',(-2.25,-2.02),(y0,y1),(-zt,zt),'chasis','X');c2('body',[(-2.251,y0+.014,-.027),(-2.251,y0+.014,.027),(-2.251,y1-.014,.027),(-2.251,y1-.014,-.027)],'hueco',[(.5,.5)]*4,(-1,0,0))
# ---- qué tan fino va cada retazo, y la pintura
def dens(pz,c,l):
    az=abs(c[2]);X,Y=c[0],c[1]
    if pz=='far': return .9 if l in(0,1,4,5) else .6 if l!=3 else .12
    if pz!='body': return 1. if l in(4,5) and az>.6 else .30
    if l==3: return .12
    for x in(XF,XT):
        if np.hypot(X-x,Y-RY)<.66 and az<.88 and Y<1.1: return .13
    if Y<.66 and az<.90 and X<2.0 and X>-2.1: return .14
    if l==2: return .42 if Y>1.2 else .5
    return 1. if l in(1,4,5) else .8
GL=dict(vent=[(700,262),(697,250),(790,112),(812,92),(850,89),(1000,89),(1022,95),(1034,112),(1038,160),(1041,240),(1034,258),(1018,265),(720,265)],
 tras=[(1149,110),(1152,98),(1165,93),(1380,94),(1625,97),(1646,104),(1658,120),(1687,210),(1686,224),(1672,232),(1195,232),(1176,228),(1167,212)],
 frente_lado=[(597,250),(604,258),(622,262),(640,257),(655,240),(776,84),(770,72),(760,74)],
 frente=[(275,370),(338,160),(352,142),(380,130),(500,121),(767,117),(1034,121),(1154,130),(1182,142),(1196,160),(1259,370),(1262,394),(1245,401),(950,390),(767,376),(590,390),(290,401),(273,394)],
 atras=[(296,418),(345,200),(360,170),(385,155),(420,150),(765,142),(1110,150),(1145,155),(1170,170),(1185,200),(1234,418)])
RAYA=np.array([(60,342),(88,338),(110,336),(220,330),(340,326),(460,322),(650,320),(900,316),(1240,313),(1700,312),(1835,316),(1900,316)],float)
def pinta(p,s,pi):
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);v=s.max(1);mn=s.min(1);gr=s.mean(1,keepdims=True);R,G,B=s.T;sat=(v-mn)/(v+1);n=len(p);g=np.full(n,.10,np.float32);em=np.zeros(n);mk=np.zeros(n,np.float32)
    az=(B>R*1.35)&(B>G*1.12)&(v>24);o=lin(np.clip(gr*.9+s*.1,6,225));lx,ly=PX(X),PY(Y);f_,fy_=FX(Z),FY(Y);atx=AX_(Z);lat=np.abs(NZ)>.35
    cer=np.where(X>.2,XF,XT);rw=np.hypot(X-cer,Y-RY)+1e-6;hacia=((X-cer)*NX+(Y-RY)*NY)/rw;arco=(rw<.66)&(Y<1.12)&((A<.86)|(hacia<-.45)&(A<.97)&(np.abs(NZ)<.6))&~((np.abs(X)>2.07)&(A>.72))
    bajo=((Y<.66)&(A<.90)&(X<1.95)&(X>-2.0))|(NY<-.5)&(Y<.72)&(A<.97)|((X>1.95)&(Y<.655)|(X<-1.95)&(Y<.625))&~((v>82)&(Y>.57)&(np.abs(X)>2.05));bump=(np.abs(X)>2.05)&(Y<.86)&(Y>np.where(X>0,.650,.628));bajo&=~bump;arco&=~bump;az&=~arco&~bajo
    P2=np.c_[lx,ly];va=(dist(P2,GL['vent'])>0)&(A>.55)&lat;vb=(dist(P2,GL['tras'])>0)&(A>.55)&lat;vf=(dist(np.c_[f_,fy_],GL['frente'])>0)&(NX>.25)&(X<1.35)&(X>.3)&(Y>1.45);vt=(dist(np.c_[atx,fy_],GL['atras'])>0)&(NX<-.3)&(X<-1.75)&(Y>1.43);vid=va|vb|vf|vt
    az&=~vid;k=np.nonzero(az)[0];me=media(p,v,k);r=np.clip((v[k]+3)/(me+3),.12,1.05);r=np.where(r>.88,1,r/.88);r=np.where((NY[k]>.55)&(r>.45),1,r)
    # las bandas de la lámina: negra arriba, filo rojo, plateada, moldura, negra abajo
    yr=np.interp(lx,RAYA[:,0],RAYA[:,1]);cara=(NX>.5)&(X>2.0);col=np.zeros(n,np.int8);col[(ly>=yr+4.5)&(ly<483)]=1;col[np.abs(ly-yr)<4.5]=2
    esq=(X>2.05)&(A>.80)&(ly>yr-4.5)&(ly<500);col[esq&(lx<82)]=0;col[esq&(lx>=82)&(lx<91)]=2;col[cara&(A<.90)]=0
    col[(NX<-.5)&(X<-2.0)&(fy_>731)]=0
    fibra=(lx>1092)&(ly<274)|(lx>1092)&(ly<280)&(NY>.5)&(A<.80)
    base_=np.where(fibra[k][:,None],np.array(FIBRA,np.float32),np.array(NEGRO,np.float32));base_=np.where((col[k]==2)[:,None],np.array(ROJA,np.float32),base_);pl=col[k]==1
    o[k]=np.where(pl[:,None],lin(GRIS)*np.power(r,1.4)[:,None],lin(base_)*np.power(r,1.1)[:,None]);mk[k]=pl;g[k]=np.where(fibra[k],.22,.88)
    # vidrios; el poste del ventilete, el parante y las grapas de la ventana de atrás
    o[vid]=lin(np.array((40,48,53)))*(1+.5*np.clip((Y[vid]-1.72)*3,-.4,.6))[:,None];o[vb]=lin(np.array((26,29,32)));g[vid]=1
    t=(ly-92)/170;po=va&(np.abs(lx-(813-52*t))<7);o[po]=lin(np.array((20,20,21)));g[po]=.3;t=(ly-92)/140;po=vb&(np.abs(lx-(1378+24*t))<5.5);o[po]=lin(np.array((196,198,200)));g[po]=.6
    gp=lat&(A>.55)&(np.abs(lx-np.where(ly<160,1208,1211))<12)&(np.minimum(np.abs(ly-92),np.abs(ly-231))<6);o[gp]=lin(np.array((150,148,142)));g[gp]=.5;az|=gp
    re=~az&~arco&~bajo&~vid;cr=re&(v>78)&(sat<.22)&((X>1.95)|(X<-1.95)|(Y>.80));o[cr]=lin(np.clip(gr[cr]*1.28,60,238));g[cr]=.76
    o[arco|bajo]=lin(np.array((22,22,23.)))*(.75+.5*rng.random(((arco|bajo).sum(),1)));g[arco|bajo]=.05;de=bajo&((X>1.95)&(Y<.655)|(X<-1.95)&(Y<.625));o[de]=lin(np.clip(gr[de],12,40));g[de]=.10
    os_=re&~cr&(v<=78);o[os_]*=.8;g[os_]=.18
    # los empaques de los vidrios y las molduras de Tripo quedan oscuros: lo cromado va encima, hecho a mano
    em_=re&((A>.55)&(lejos_(P2,GL['tras'])>-26)&(Y>1.35)|lat&(A>.55)&((lejos_(P2,GL['vent'])>-17)|(lejos_(P2,GL['tras'])>-26)|(lejos_(P2,GL['frente_lado'])>-14))|(NX>.25)&(X<1.35)&(X>.2)&(Y>1.40)&(lejos_(np.c_[f_,fy_],GL['frente'])>-26)|(NX<-.3)&(X<-1.7)&(Y>1.40)&(lejos_(np.c_[atx,fy_],GL['atras'])>-26)|(NY>.25)&(X>.75)&(X<1.5)&(Y>1.35)|(X>2.0)&(fy_<540)&(fy_>440)|(X>1.9)&(NX<.5)&(A>.86)&(ly<465))
    mo=re&lat&(A>.85)&(ly>462)&(ly<505)&(lx>500)&(lx<1860);filo=re&(A>.85)&(ly<612)&((np.abs(np.hypot((lx-355)/182,(ly-600)/188)-1)<.16)|(np.abs(np.hypot((lx-1435)/196,(ly-600)/170)-1)<.16))
    q=em_|mo|filo;o[q]=lin(np.array(NEGRO));g[q]=.3;q=(mo|filo)&(ly<483)&~(ly<yr);o[q]=lin(np.array(GRIS));mk[q]=1;g[q]=.88
    bu=re&bump&(R<B*1.5);o[bu]=np.maximum(o[bu],lin(np.array((118,118,120.)))*np.clip(.55+.9*(gr[bu]/90),.55,1));g[bu]=.76
    na=re&(R>B*1.9)&(R>90)&(sat>.5)&((X>1.5)|(X<-1.8));o[na]=lin(np.clip(s[na]*[1.10,1.,.8],0,245));g[na]=.7;em[na]=np.where(X[na]>1.8,.35,0)
    return o,g,mk,em
M.reserva(1400);print('mano',{k:len(v) for k,v in M.EX.items()})
M.hornea(dens,pinta,(700,660,620,580,540,500,460,420,390,360,330,300,270,240,210,180),.34)
R_=lambda v:[round(float(a),4) for a in v]
M.guarda(OUT,dict(negra=True,luces=1,wheel=dict(r=RY,pos=[R_((x,RY,s*ZW)) for x in(XF,XT) for s in(1,-1)]),doors=[dict(side=s,hinge=R_((M.LIN[:,0].max(),1.,s*.96))) for s in(1,-1)]),PLATA)
