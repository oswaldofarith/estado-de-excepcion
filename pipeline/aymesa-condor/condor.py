# 2) El Aymesa Cóndor, según su lámina. De Tripo sale la carrocería con sus parachoques; a mano, las ruedas, los faros, las luces, los espejos, las
# plumas, las manijas, las rejillas del poste, el escape y la cabina por dentro. No lleva emblemas, letras ni placas.
# uso: W=<trabajo> PYTHONPATH=pipeline/f600-chiva python3 condor.py <salida>
import sys,numpy as np,cv2
from comun import *
from base import mx,my,mz,mza,mfy,XF,XT,RY,px as PX,py as PY,fx as FX,ax as AX_,fy as FY
from partes import dist
OUT=sys.argv[1];D=dict(np.load(f'{base.W}/p.npz'));rng=np.random.default_rng(3);Zs=(1,-1)
CREMA=(226,220,200);NEGRO=(18,18,19)
def c2(k,p,h,uv,hacia,dos=False):  # un polígono plano, mirando hacia donde se le diga
    p=np.asarray(p,float);uv=np.asarray(uv,float);n=sum(np.cross(p[i]-p[0],p[i+1]-p[0]) for i in range(1,len(p)-1));s=n@np.asarray(hacia,float)>0
    for a in abanico(p):
        for b in ((list(a) if s else list(a)[::-1]),)+((list(a)[::-1] if s else list(a),) if dos else ()): M.tri(k,p[b],uv[b],h)
lejos_=lambda p,g:dist(p/10,np.array(g,float)/10)*10  # dist() no mide más allá de 9
desde=lambda k:len(M.EX.get(k,[]))
TB=D['bodyV'][D['bodyF']];TP=np.concatenate([TB,D['doorRV'][D['doorRF']],D['doorLV'][D['doorLF']]])
def ajusta(eje,q,sg,g,tol=.012):  # una superficie suave por los puntos de la malla: f(a,b), para pegarle encima lo hecho a mano
    q=np.asarray(q,float);z=rayo(TP,eje,q,sg);o_=q.mean(0);T_=lambda u:np.stack([(u[:,0]-o_[0])**i*(u[:,1]-o_[1])**j for i in range(g+1) for j in range(g+1-i)],1);ok=np.abs(z)<5;ok&=np.abs(z-np.median(z[ok]))<.15;w=ok.copy()
    for _ in range(8): co=np.linalg.lstsq(T_(q[w]),z[w],rcond=None)[0];e=np.abs(z-T_(q)@co);w=ok&(e<max(tol,np.quantile(e[ok],.5)))
    return lambda a,b:float((T_(np.array([[a,b]],float))@co)[0])
# ---- antes de nada, lo de Tripo que queda detrás de las piezas hechas a mano se hunde un dedo, para que no asome
FX0,FY0,FX1,FY1=246,670,533,828;FM=[(14,1),(252,1),(286,157),(3,157)]
fyl=lambda p:float(mfy(p-np.interp(p,(508,675,1105),(5,15,19))));ayl=lambda p:float(mfy(p-np.interp(p,(508,675,838,903,1055),(12,15,25,31,46))))   # las vistas de frente y de atrás quedan un dedo más bajas que la de costado: manda la de costado
MIL=1000;MARCO=[(float(mz(FX0+a))*MIL,fyl(FY0+b)*MIL) for a,b in FM];COLA=[(ayl(676),ayl(780)),float(mza(1770-640)),float(mx(3506))]
FARO={};FB={};FS={};V_=D['bodyV']=D['bodyV'].astype(float).copy()
for s in Zs:
    B_=[(FX0+u*(FX1-FX0),v) for u in(-.06,.06,.2,.35,.5,.65,.8,.94,1.05) for v in(FY0-6,FY0+4,FY1-4,FY1+6)];FARO[s]=ajusta(0,[(fyl(v),s*float(mz(u))) for u,v in B_],1,2)
    (y1,y0),_a,_b=COLA;FB[s]=ajusta(0,[(y_,s*float(mza(1770-v))) for v in np.linspace(250,635,12) for y_ in np.linspace(y0+.01,y1-.01,5)],-1,2);FS[s]=ajusta(2,[(float(mx(v)),y_) for v in np.linspace(3512,3600,7) for y_ in np.linspace(y0+.01,y1-.01,5)],s,1)
    for i,(x,y,z) in enumerate(V_):
        if z*s<.2: continue
        if x>1.6 and lejos_(np.array([[z*s*MIL,y*MIL]]),MARCO)[0]>-3: V_[i,0]=min(x,FARO[s](y,z)-.014)
        if x<COLA[2]-.004 and y0-.002<y<y1+.002 and z*s>abs(COLA[1])-.004:
            V_[i,0]=max(x,FB[s](y,z)+.014)
            if abs(z)>.55: V_[i,2]=s*min(abs(z),abs(FS[s](x,y))-.012)
# el bajo de los estribos, a la altura de la lámina
k=(V_[:,1]<.196)&(V_[:,0]<XF-.34)&(V_[:,0]>XT+.34)&(np.abs(V_[:,2])>.52);V_[k,1]=.196
# qué tan afuera llega cada parachoques, para saber qué es cromo sin depender del color
ZP=np.linspace(0,.78,40);BP={}
for c,(a,b) in((1,(860,925)),(-1,(814,884))): BP[c]=np.max([c*rayo(TB,0,[(float(my(l)),z) for z in ZP],c) for l in np.linspace(a,b,9)],0);BP[c]=np.where(BP[c]<5,BP[c],0)
M=Modelo('condor',D)
# ---- mosaicos
gr=lambda a,b,n=24:np.repeat(np.linspace(a,b,n)[:,None,None],n,1)*np.ones(3)
M.hoja('cromo',np.interp(np.arange(32),(0,5,12,15,17,24,31),(206,240,214,176,104,88,120))[:,None,None]*np.ones((32,24,3)),.78);M.hoja('negro',(16,16,17),.14);M.hoja('plastico',gr(40,20),.30);M.hoja('chasis',(25,25,26),.10)
M.hoja('espejo',np.linspace((176,190,202),(120,134,146),24)[:,None]*np.ones((1,24,1)),1);M.hoja('acero',gr(96,44),.35);M.hoja('hueco',(5,5,6),.05)
class Dib:  # un lienzo con sus propias coordenadas; se dibuja grande y se achica
    def __init__(s,w,h,c,z=6): s.z=z;s.a=np.full((int(h*z),int(w*z),3),c,np.float32)
    def m(s,p,rad=0):
        m=np.zeros(s.a.shape[:2],np.uint8);p=np.array(p,float)
        if rad:  # esquinas redondeadas
            q=[]
            for i in range(len(p)):
                a,b,c=p[i-1],p[i],p[(i+1)%len(p)];u=(a-b)/np.hypot(*(a-b));v=(c-b)/np.hypot(*(c-b));A,B=b+u*rad,b+v*rad
                for t in np.linspace(0,1,9): q.append((1-t)**2*A+2*t*(1-t)*b+t*t*B)
            p=np.array(q)
        cv2.fillPoly(m,[np.round(p*s.z*16).astype(np.int32)],255,cv2.LINE_AA,4);return m[...,None]/255.
    def p(s,p,c,rad=0,c1=None):
        m=s.m(p,rad);y0,y1=min(q[1] for q in p)*s.z,max(q[1] for q in p)*s.z;t=np.clip((np.arange(s.a.shape[0])-y0)/max(y1-y0,1),0,1)[:,None,None];c=np.broadcast_to(np.array(c,np.float32),(3,));d=c if c1 is None else np.broadcast_to(np.array(c1,np.float32),(3,));s.a=s.a*(1-m)+(c*(1-t)+d*t)*m;return m[...,0]>.5
    def sale(s,w,h): return cv2.resize(s.a,(w,h),interpolation=cv2.INTER_AREA)
caja_=lambda x0,y0,x1,y1:[(x0,y0),(x1,y0),(x1,y1),(x0,y1)]
# el faro: marco negro, filo cromado, fondo negro y el lente con sus rayas (medidas de la lámina, al triple)
d=Dib(287,158,(0,0,0),5);MK=1-d.m([(14,1),(252,1),(286,157),(3,157)],24)[...,0];d.a[:]=GRIS;d.p([(14,1),(252,1),(286,157),(3,157)],(18,18,19),24);d.p([(11,6),(250,6),(280,152),(8,152)],(226,230,232),26,(190,194,198));d.p([(16,11),(246,11),(273,147),(14,147)],(22,22,23),22,(34,34,36))
L_=[(34,21),(229,21),(229,136),(34,136)];d.p(L_,(206,208,208),22,(170,172,172));k=d.p([(38,25),(225,25),(225,132),(38,132)],(150,152,152),19,(128,130,130));y,x=np.mgrid[:d.a.shape[0],:d.a.shape[1]]/d.z
f=1+.10*np.sin(x*.95)+.30*np.exp(-(((x-131)/85)**2+((y-44)/20)**2))+.22*np.exp(-(((x-70)/40)**2+((y-112)/16)**2))+.16*np.exp(-(((x-196)/30)**2+((y-112)/16)**2));d.a=np.where(k[...,None],d.a*f[...,None],d.a)
d.p(caja_(108,70,154,94),(196,198,198),3,(160,162,162));d.p(caja_(120,34,144,50),(186,188,188),2);FA=d.sale(215,118);em=np.zeros((118,215),np.float32);em[19:99,28:169]=.9;MK=cv2.resize(MK,(215,118),interpolation=cv2.INTER_AREA);M.hoja('faro',FA,np.where(MK>.5,.88,np.where(FA.mean(2)>90,.9,.25)),MK,em)
# la luz de la trompa (mitad blanca, mitad ámbar) y la de atrás
d=Dib(190,50,(14,14,15),6);P_=[(3,2),(186,2),(160,44),(46,44),(18,30)];d.p(P_,(150,140,128),4);d.p([(58,5),(181,5),(157,41),(58,41)],(196,122,62),2,(158,88,40));d.p([(8,5),(57,5),(57,41),(48,41),(22,28)],(150,146,138),2,(112,106,98));M.hoja('guino',d.sale(96,26),.6)
d=Dib(430,110,(58,6,8),5);d.p(caja_(2,2,428,108),(132,16,20),8,(104,10,14));d.p(caja_(8,8,422,102),(122,10,14),5,(150,16,18));y,x=np.mgrid[:d.a.shape[0],:d.a.shape[1]]/d.z
q=1-.10*(np.sin(y*1.5)>.2)+.35*np.exp(-(((x-122)/36)**4+((y-64)/22)**4))+.28*np.exp(-(((x-300)/22)**4+((y-64)/26)**4))-.22*np.exp(-(((x-180)/30)**4+((y-30)/18)**4))-.18*np.exp(-(((x-268)/24)**4+((y-30)/18)**4));q=np.where((x>8)&(x<345)&(y>8)&(y<102),q,1);d.a*=q[...,None]
d.p(caja_(346,14,416,100),(212,210,206),4);k=d.p(caja_(349,17,413,97),(168,166,164),3,(142,140,138));d.a=np.where(k[...,None],d.a*(1+.10*np.sin(x*1.6)*np.sin(y*1.6))[...,None],d.a);T=d.sale(258,66);em=np.zeros((66,258),np.float32);em[5:61,5:206]=.8;M.hoja('cola',T,.85,0,em)
# las rejillas del poste: nueve ranuras en la lata, con el color del carro
h,w=96,64;q=np.full((h,w,3),float(GRIS));yy=(np.arange(h)+.5)/h*9%1;v=np.interp(yy,(0,.16,.24,.44,.52,.62,1),(1.0,1.0,.34,.42,.62,1.0,1.0));xx=(np.arange(w)+.5)/w;e=np.clip(np.minimum(xx-.06,.94-xx)*40,0,1);q*=(1-(1-v[:,None])*e[None])[...,None];M.hoja('rejilla',q,.6,1)
# ---- ruedas: aro plateado de cinco brazos, con sus nervios, y la llanta
q=np.full((48,48,3),32.);q[:,::8]=15;q[6::9]=17;q[7::9]=17;M.hoja('huella',q,.05);M.hoja('hule',(26,26,27),.06)
S=1152;c=S/2;RA=.191;y,x=np.mgrid[:S,:S]+.5-c;r=np.hypot(x,y)/c*RY/RA;y=-y/c*RY/RA;x=x/c*RY/RA;an_=np.degrees(np.arctan2(y,x));a=np.full((S,S),33.)
a+=np.where(np.abs(r-1.35)<.006,8,0)+np.where(np.abs(r-1.06)<.006,-9,0);a=np.where((r>1.40)&(np.sin(np.radians(an_)*72)>.55),20,a)
def an(r0,r1,v,v1=None):
    global a
    t=np.clip((r-r0)/(r1-r0),0,1);a=np.where((r>=r0)&(r<r1),v if v1 is None else v*(1-t)+v1*t,a)
luz=1+.10*y+.05*x                                                                                       # un poco de luz de arriba, como en la lámina
an(0,.86,16);an(.70,.86,40,118);an(.855,1.0,176);an(.865,.885,118);an(.925,.975,196);an(.975,1.0,222);an(.995,1.012,14)
for i in range(5):
    t=np.radians(90+72*i);u=x*np.cos(t)+y*np.sin(t);v=-x*np.sin(t)+y*np.cos(t);hw=np.interp(u,(.38,.86),(.235,.175));k=(u>.30)&(u<.875)&(np.abs(v)<hw)&(r<.875);a=np.where(k,146-14*(u>.78),a);k2=k&(np.abs(v)>hw-.046);a=np.where(k2,186+22*(np.abs(np.abs(v)-hw+.030)<.012),a);a=np.where(k&(np.abs(np.abs(v)-hw+.054)<.010),104,a)
an(.0,.445,150);an(.40,.445,196);an(.385,.402,96);an(.437,.450,100);an(0,.385,146)
for i in range(4):
    t=np.pi/2*i;q=np.hypot(x-.265*np.cos(t),y-.265*np.sin(t));a=np.where(q<.085,86,a);a=np.where(q<.068,np.clip(196-420*np.hypot(x-.265*np.cos(t)+.015,y-.265*np.sin(t)-.02)*1.2,96,222),a)
an(0,.165,82);an(.125,.155,206);an(.118,.127,70);an(0,.118,112,66);an(0,.05,120)
a=np.where(r<1,a*luz,a);h=288;q=cv2.resize(cv2.GaussianBlur(a,(0,0),1.3).astype(np.float32),(h,h),interpolation=cv2.INTER_AREA);r=cv2.resize(r.astype(np.float32),(h,h));M.hoja('aroD',np.repeat(q[...,None],3,2)*np.array((1.,1.,.99)),np.where(r<1,np.where(q>80,.62,.25),.07))
def uvc(r,a): return .5+r/RY/2*np.cos(a),.5-r/RY/2*np.sin(a)
ZW=.688;o=.0825
def llanta(k,n,x=0,y=0,z=0,sg=1,lej=False):
    per=[(0,o-.030),(.030,o-.032),(.034,o-.040),(.074,o-.040),(.084,o-.032),(.120,o-.036),(.160,o-.026),(.166,o-.010),(.186,o-.005),(.191,o-.008),(.232,o),(.262,o-.010)] if not lej else [(0,o-.035),(.16,o-.022),(.191,o-.006),(.262,o-.010)]
    per+=[(RY,o-.030,'huella'),(RY,-o+.030,'huella'),(.262,-o+.010,'hule')]+([(.19,-o,'hule'),(0,-o+.05,'hule')] if not lej else [(0,-o+.03,'hule')]);i=desde(k);M.torno(k,[(*p,'aroD') if len(p)<3 else p for p in per],n,'aroD',(0,0,0),'z',uvc)
    for j in range(i,len(M.EX[k])):
        p,nn,uv,hh=M.EX[k][j]
        if sg<0: p=(p*[1,1,-1])[::-1];nn=(nn*[1,1,-1])[::-1];uv=uv[::-1]
        M.EX[k][j]=(p+[x,y,z],nn,uv,hh)
llanta('wheel',26);M.EX['wheelR']=list(M.EX['wheel'])
for s in Zs: llanta('far',10,XF,RY,s*ZW,s,True);llanta('far',10,XT,RY,s*ZW,s,True)
# ---- por dentro de la cabina
M.cabina(((-.08,.36),(.42,.57)),((-.26,-.10),(.54,1.03)),((.54,.74),(.64,.815)),(.37,.84,-.34),[.28,.45,.62,.78,.87,.98,1.12,1.25],.56);
for j,(p,*q) in enumerate(M.EX['body']):  # el marco de la puerta no puede asomar por encima del techo
    p=np.array(p,float);p[:,1]=np.where(np.abs(p[:,2])>.50,np.minimum(p[:,1],1.252),p[:,1]);M.EX['body'][j]=(p,*q)
M.hoja('asiento',(66,46,36),.08)
# ---- los faros, inclinados como la trompa y siguiendo su curva
for s in Zs:
    zz=lambda p:s*float(mz(p));fa=FARO[s]
    esq=lambda u,v:(FM[0][0]*(1-u)+FM[1][0]*u)*(1-v)+(FM[3][0]*(1-u)+FM[2][0]*u)*v
    for k,nu,nv,e,(u0,u1,v0,v1) in(('body',6,2,.006,(0,1,0,1)),('head',4,1,.010,(.12,.80,.15,.86)),('far',2,1,.010,(0,1,0,1))):
        U=np.linspace(u0,u1,nu+1);V_=np.linspace(v0,v1,nv+1);G=[[None]*(nv+1) for _ in U]
        for i,u in enumerate(U):
            for j,v in enumerate(V_): a_=esq(u,v);y_=fyl(FY0+1+v*156);z_=zz(FX0+a_);G[i][j]=((fa(y_,z_)+e,y_,z_),(a_/287,(1+v*156)/158))
        for i in range(nu):
            for j in range(nv): q=[G[i][j+1],G[i+1][j+1],G[i+1][j],G[i][j]];c2(k,[t[0] for t in q],'faro',[t[1] for t in q],(1,.2,0))
        if k=='body':  # el canto del marco, hasta la lata
            bo=[G[i][0] for i in range(nu+1)]+[G[nu][j] for j in range(1,nv+1)]+[G[i][nv] for i in range(nu-1,-1,-1)]+[G[0][j] for j in range(nv-1,0,-1)];c_=np.mean([t[0] for t in bo],0)
            for i in range(len(bo)):
                a_,b_=np.array(bo[i][0]),np.array(bo[(i+1)%len(bo)][0]);m_=(a_+b_)/2-c_;c2(k,[a_,b_,b_-[.022,0,0],a_-[.022,0,0]],'negro',[(.5,.5)]*4,(0,m_[1],m_[2]))
    # las luces de debajo del parachoques
    P_=np.array([(288,938),(476,938),(449,982),(334,982),(303,968)],float);yz=[(fyl(b),zz(a)) for a,b in P_];xg=max(float(np.median(rayo(TB,0,yz,1))),1.90);fa=ajusta(0,[(fyl(b),zz(a)) for a in(300,340,380,420,460) for b in(945,955,965,975)],1,1,.02)
    for k in('body','far'): c2(k,[(fa(y_,z_)+.010,y_,z_) for y_,z_ in yz],'guino',[((a-285)/194,(b-936)/50) for a,b in P_],(1,0,0))
# ---- las luces de atrás: la cara de atrás y la vuelta por el costado
for s in Zs:
    y1,y0=ayl(676),ayl(780);ym=(y0+y1)/2
    zs=[s*float(mza(1770-v)) for v in(640,560,470,380,290,240)];fb,fs=FB[s],FS[s];xs=[float(mx(v)) for v in(3600,3560,3506)]
    def col(y_,e): return [(fb(y_,z_)-e,y_,z_) for z_ in zs]+[(x_,y_,fs(x_,y_)+s*e) for x_ in xs]
    A,B=col(y1,.005),col(y0,.005);esq_=lambda Q:(Q[5][0]+.012,Q[5][1],Q[6][2]-s*.010);A.insert(6,esq_(A));B.insert(6,esq_(B));pa=np.array(A);l=np.r_[0,np.cumsum(np.linalg.norm(np.diff(pa[:,[0,2]],axis=0),axis=1))];u=1-l/l[-1]
    for k,I in(('body',range(len(A)-1)),('far',(0,2,4,6,8))):
        for i in I:
            j=i+1 if k=='body' else min(i+2,len(A)-1)
            if j>i: n_=np.array((A[j][2]-A[i][2],0,-(A[j][0]-A[i][0])))*-s;c2(k,[B[i],B[j],A[j],A[i]],'cola',[(u[i],1),(u[j],1),(u[j],0),(u[i],0)],n_)
    A,B=[[(x_-.004,y_,z_) for x_,y_,z_ in(tuple(np.array(a_)*(1-t)+np.array(b_)*t) for a_,b_ in zip(A,B))][:6] for t in(.10,.90)];lo=.20
    for i in range(5):
        if u[i]<=1-lo+1e-6 or u[i+1]<1-lo:
            a_=i if u[i]<=1-lo else None;t=0 if a_ is not None else (u[i]-(1-lo))/(u[i]-u[i+1]);p_=lambda Q:np.array(Q[i])*(1-t)+np.array(Q[i+1])*t;ua=u[i]*(1-t)+u[i+1]*t;c2('tail',[p_(B),B[i+1],A[i+1],p_(A)],'cola',[(ua,.9),(u[i+1],.9),(u[i+1],.1),(ua,.1)],(-1,0,0))
# ---- las rejillas del poste de atrás
for s in Zs:
    E=[(2750,317),(2832,317),(3020,492),(2888,492)];P=lambda u,v:tuple((np.array(E[0])*(1-u)+np.array(E[1])*u)*(1-v)+(np.array(E[3])*(1-u)+np.array(E[2])*u)*v);XY=lambda p:(float(mx(p[0])),float(my(p[1])));fz=ajusta(2,[XY(P(u,v)) for u in np.linspace(.02,.98,7) for v in np.linspace(.02,.98,9)],s,2)
    for k,nu,nv in(('body',2,4),('far',1,1)):
        for i in range(nu):
            for j in range(nv):
                q=[(i/nu,(j+1)/nv),((i+1)/nu,(j+1)/nv),((i+1)/nu,j/nv),(i/nu,j/nv)];c2(k,[(*XY(P(*t)),fz(*XY(P(*t)))+s*.004) for t in q],'rejilla',q,(0,0,s))
# ---- manijas y cerraduras
for s in Zs:
    k='doorR' if s>0 else 'doorL';z_=s*float(np.median([abs(rayo(TP,2,[(float(mx(a)),float(my(b)))],s)[0]) for a in(2030,2080,2130) for b in(596,620)]));x0,x1=float(mx(2140)),float(mx(2020));ya,yb,yc=float(my(634)),float(my(617)),float(my(592))
    M.caja(k,(x0,x1),(yb,yc),(z_-s*.01,z_+s*.022),'cromo')
    c_=(float(mx(1995)),float(my(608)));t=np.arange(8)*np.pi/4;c2(k,[(c_[0]+.012*np.cos(a),c_[1]+.012*np.sin(a),z_+s*.006) for a in t],'cromo',[(.5+.4*np.cos(a),.3-.2*np.sin(a)) for a in t],(0,0,s))
# la cerradura del baúl
c_=(ayl(611),0.);x=float(rayo(TB,0,[c_],-1)[0])-.006;t=np.arange(8)*np.pi/4;c2('body',[(x,c_[0]+.013*np.sin(a),.013*np.cos(a)) for a in t],'cromo',[(.5+.4*np.cos(a),.3-.2*np.sin(a)) for a in t],(-1,0,0))
# el pedazo de vidrio donde Tripo había pegado el espejo
M.hoja('vidrio',np.linspace(.967,.903,16)[:,None,None]*np.array((36,41,47.))*np.ones((16,16,1)),1)
for s in Zs:
    XY=lambda p:(float(mx(p[0])),float(my(p[1])));Q=[(1368,524),(1410,484),(1480,414),(1600,414),(1600,524)];fz=ajusta(2,[XY((a,b)) for a in range(1400,1900,40) for b in range(300,521,30) if a+b>1910],s,2)
    c2('doorR' if s>0 else 'doorL',[(*XY(p),fz(*XY(p))+s*.005) for p in Q],'vidrio',[((p[0]-1360)/250,(p[1]-400)/130) for p in Q],(0,0,s))
# ---- espejos negros, con su base en la puerta
def espejos(k_,lejos=False):  # van en la puerta, para que se abran con ella
    for s in Zs:
        k=k_ or ('doorR' if s>0 else 'doorL');ym=float(my(484));zm=.783;hh,hw=.052,.074;x0,x1=float(mx(1488)),float(mx(1408));n=8 if lejos else 16;t=(np.arange(n)+.5)*2*np.pi/n;f=1/np.power(np.abs(np.cos(t))**5+np.abs(np.sin(t))**5,1/5)
        A=[[(x0+(x1-x0)*q,ym+hh*e*g*np.sin(a),s*(zm+hw*e*g*np.cos(a))) for a,g in zip(t,f)] for q,e in((0,.96),(.12,1.),(.70,.90),(1.,.62))]
        for P in range(3):
            for i in range(n):
                j=(i+1)%n;q=[A[P][i],A[P][j],A[P+1][j],A[P+1][i]];nn=[normaliza(np.array(((-.2,.2,.9)[P],np.sin(a)*g,s*np.cos(a)*g))) for a,g in((t[i],f[i]),(t[j],f[j]),(t[j],f[j]),(t[i],f[i]))];v=[.5-.45*np.clip((p[1]-ym)/hh,-1,1) for p in q];c_=np.cross(np.subtract(q[1],q[0]),np.subtract(q[2],q[0]))@nn[0]>0
                for a in((0,1,2),(0,2,3)): a=a if c_ else a[::-1];M.tri(k,[q[e] for e in a],[(.3,v[e]) for e in a],'plastico',[nn[e] for e in a])
        c2(k,A[3],'plastico',[(.5,.3)]*n,(1,0,0));c2(k,A[0],'negro',[(.5,.5)]*n,(-1,0,0));c2(k,[(x-.002,ym+(y-ym)*.86,s*zm+(z-s*zm)*.90) for x,y,z in A[0]],'espejo',[(.5+.48*np.cos(a),.5-.48*np.sin(a)) for a in t],(-1,0,0))
        xa,xb,ya,yb=float(mx(1466)),float(mx(1390)),float(my(572)),float(my(543));zb=s*max(abs(float(rayo(TP,2,[(xa,y_)],s)[0])) for y_ in(ya,yb));M.caja(k,(xa,xb),(ya,yb),(zb-s*.03,zb+s*.050),'plastico',caras={} if not lejos else {})
        if not lejos: M.caja(k,(xa+.012,xb-.014),(yb-.002,ym-hh*.9),(zb+s*.012,zb+s*.046),'plastico','yY')
espejos(None);espejos('far',True)
# ---- las plumas, con su brazo
for L,r_ in([(332,486),(420,466),(510,455),(600,461)],.006),([(590,463),(700,482),(822,510)],.0055),([(805,466),(900,453),(1010,449),(1090,458),(1168,478)],.006),([(1085,456),(1200,484),(1318,515)],.0055):
    q=np.array([(float(mfy(y-4)),float(mz(x))) for x,y in L]);x=rayo(TB,0,q,1);ok=(x>.3)&(x<1.05);x=np.where(ok,x,np.median(x[ok]) if ok.any() else .8);M.tubo('body',[(float(w)+.014,y+.008,z) for w,(y,z) in zip(x,q)],r_,4,'negro')
# ---- el escape, del lado derecho, y su silenciador
ze=float(mza(1210));ye=float(my(1042));x0,x1,x2,x3=(float(mx(v)) for v in(3585,3400,3385,3120))
M.tubo('body',[(x1+.03,ye-.006,ze),(x0,ye,ze)],.026,10,'acero');M.tubo('far',[(x1,ye,ze),(x0,ye,ze)],.026,5,'acero');c2('body',[(x0-.001,ye+.022*np.cos(a),ze+.022*np.sin(a)) for a in np.arange(10)*np.pi/5],'hueco',[(.5,.5)]*10,(-1,0,0))
M.tubo('body',[(x2,ye-.008,ze),(x3,ye-.012,ze-.01)],.058,10,'chasis',tapas=True)
# ---- qué tan fino va cada retazo, y la pintura
def dens(pz,c,l):
    az=abs(c[2]);X,Y=c[0],c[1]
    if pz=='far': return .9 if l in(0,1,4,5) else .7 if l!=3 else .12
    if pz!='body': return 1. if l in(4,5) and az>.5 else .35
    if l==3: return .12
    for x in(XF,XT):
        if np.hypot(X-x,Y-RY)<.40 and az<.68 and Y<.66: return .13
    if Y<.33 and az<.66 and abs(X)<1.75: return .14
    if l==2: return .62
    return 1.
GL=dict(vent=[(1352,532),(1372,508),(1410,473),(1600,278),(1682,226),(1760,208),(1890,201),(2130,201),(2160,207),(2170,226),(2170,260),(2152,512),(2140,530)],
 tras=[(2235,225),(2246,207),(2265,203),(2370,203),(2500,222),(2570,255),(2640,320),(2770,450),(2808,490),(2806,513),(2784,526),(2240,530),(2222,520),(2218,490)],
 frente_lado=[(1183,498),(1200,511),(1240,518),(1290,505),(1330,470),(1600,240),(1636,187),(1628,162),(1612,164),(1400,318),(1230,460)],
 atras_lado=[(2748,180),(2765,188),(2840,240),(3175,458),(3160,470),(3110,482),(3075,475),(2990,420),(2840,290),(2758,212)],
 frente=[(286,497),(282,484),(296,436),(380,212),(396,190),(424,172),(480,160),(885,150)],
 atras=[(300,480),(290,466),(310,398),(378,238),(396,208),(428,192),(470,182),(885,172)])
for k_,b_ in(('frente',(1484,497,503)),('atras',(1470,480,452))): g_=GL[k_];GL[k_]=g_+[(1770-a,b) for a,b in g_[-2::-1]]+[(1290,b_[2]-2),(885,b_[2]),(480,b_[2]-2)]
def pinta(p,s,pi):
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);v=s.max(1);mn=s.min(1);gr=s.mean(1,keepdims=True);R,G,B=s.T;sat=(v-mn)/(v+1);n=len(p);g=np.full(n,.10,np.float32);em=np.zeros(n);mk=np.zeros(n,np.float32)
    az=(B>R*1.35)&(B>G*1.12)&(v>24);o=lin(np.clip(gr*.9+s*.1,6,225));lx,ly=PX(X),PY(Y);f_,fy_=FX(Z),FY(Y);atx=AX_(Z);lat=np.abs(NZ)>.35;P2=np.c_[lx,ly]
    cer=np.where(X>.2,XF,XT);rw=np.hypot(X-cer,Y-RY)+1e-6;hacia=((X-cer)*NX+(Y-RY)*NY)/rw;arco=(rw<.42)&(Y<.64)&((A<.66)|(hacia<-.5)&(np.abs(NZ)<.6))
    bajo=(Y<.188)|(Y<.33)&(A<.62)&(X<1.7)&(X>-1.72)|(NY<-.5)&(Y<.36)&(A<.72)&~((X>1.7)&(Y>.25));az&=~arco&~bajo
    bajo|=(X<-1.45)&(np.abs(atx-1210)<102)&(Y<.366);az&=~bajo
    def dentro(k,m): return (lejos_(P2 if '_' in k or k in('vent','tras') else np.c_[f_ if k=='frente' else atx,fy_],GL[k]),m)
    z_=[dentro('vent',(A>.45)&(lat|(NY>.3))&(NX<.6)),dentro('tras',(A>.45)&(lat|(NY>.3))),dentro('frente',(NX>.25)&(X<1.0)&(X>.2)&(Y>.84)),dentro('atras',(NX<-.25)&(X<-.85)&(X>-1.55)&(Y>.86)),dentro('frente_lado',lat&(A>.45)&(NX>.12)),dentro('atras_lado',lat&(A>.45)&(NX<-.12))]
    vid=np.zeros(n,bool);goma=np.zeros(n,bool);filo=np.zeros(n,bool)
    for i,(d_,m) in enumerate(z_): vid|=m&(d_>0);goma|=m&(d_<=0)&(d_>(-10 if i<2 else -8));filo|=(i==2)&m&(d_<=(-10 if i<2 else -8))&(d_>(-10 if i<2 else -12))
    goma&=~vid;filo&=~vid&~goma;fuera=vid|goma|filo;osc=~az&(v<70)&(Y>.84)&(Y<1.28)&(np.abs(X)<1.6)&~fuera;az|=osc   # lo oscuro que Tripo dejó alrededor de los vidrios vuelve a ser lata
    fuera_=lat&(A>.6)&~arco&~fuera                                                                      # remiendos: donde Tripo manchó la lata
    rem=fuera_&((lx>1985)&(lx<2175)&(ly>570)&(ly<658)|(lx>1330)&(lx<1570)&(ly>541)&(ly<602))
    rem|=(np.abs(X)<1.02)&(Y>.204)&(Y<.34)&(A>.66)&lat&~arco
    rem|=(X<-1.70)&(Y>.264)&(Y<.40)&(NY>-.9)&(A>.3)&~arco&~((np.abs(atx-1210)<102)&(Y<.366))|(X>1.66)&(Y>.222)&(Y<.33)&(NY>-.93)&~arco&~((X<1.80)&(A<.50))
    dF=np.where((X>1.60)&(A>.2),lejos_(np.c_[A*MIL,Y*MIL],MARCO),-99);rem|=(dF<0)&(dF>-24)&(Y>fyl(FY1+12));marco=dF>=0
    (y1,y0),za,xa=COLA;dC=np.minimum.reduce([y1-Y,Y-y0,A-abs(za),xa-X]);rem|=(X<-1.5)&(dC<0)&(dC>-.016)&(lat|(NX<-.2));marco|=(X<-1.5)&(dC>=0)
    az&=~marco;rem&=~marco;v=np.where(rem&(~az|(v<90)),150.,v);osc|=rem;az|=rem;bajo&=~rem
    az&=~fuera;v=np.where(osc&~rem,150.,v);k=np.nonzero(az)[0];me=media(p,v,k);r=np.clip((v[k]+3)/(me+3),.12,1.05);r=np.where(r>.88,1,r/.88);r=np.where((NY[k]>.55)&(r>.45),1,r);r=np.where(osc[k]&(v[k]>=140),1,r)
    o[k]=lin(GRIS)*np.power(r,1.4)[:,None];mk[k]=1;g[k]=.88
    o[vid]=lin(np.array((36,41,47)))*(1+.5*np.clip((Y[vid]-1.05)*3,-.4,.6))[:,None];g[vid]=1;o[goma]=lin(np.array(NEGRO));g[goma]=.25;o[filo]=lin(np.array((150,152,152)));g[filo]=.6
    re=~az&~arco&~bajo&~fuera
    # los parachoques cromados: claros arriba, la raya de luz y oscuros abajo, como en la lámina
    lim=np.where(X>0,np.interp(A,ZP,BP[1]),np.interp(A,ZP,BP[-1]));bump=np.where(X>0,(ly>855)&(ly<934),(ly>808)&(ly<893))&((X>1.66)|(X<-1.52))&((np.abs(X)>lim-np.where(A>.58,.10,.045))&(A<.745)&(np.abs(X)>1.80)|(np.abs(X)>lim-.045)&(A<.69)|(A>np.where(X>0,.741-.10*(X-1.72),.725+.10*(X+1.72)))&(np.abs(X)>1.80)&np.where(X>0,ly>862,ly>816))&~arco
    mk[bump]=0;az&=~bump
    t=np.where(X>0,(ly-857)/70,(ly-814)/72);c_=np.interp(t,(0,.10,.30,.44,.50,.60,.90,1),(168,206,226,240,158,112,92,60));o[bump]=(lin(c_)[:,None]*np.array((.97,1.,1.04)))[bump];g[bump]=.78;re&=~bump
    rest=re;o[rest]=lin(np.clip(gr[rest]*.55,10,52));g[rest]=.14;lu=rest&((X>1.6)|(X<-1.6))&((R>B*1.5)&(R>70)|(v>95)&(Y>.5));o[lu]=lin(np.array(NEGRO));g[lu]=.3
    toma=(NY>.3)&(X>.81)&(X<.92)&((f_>620)&(f_<868)|(f_>900)&(f_<1150));o[toma]=lin(np.where((f_[toma]%16)<10,20.,120.))[:,None];mk[toma]=(f_[toma]%16)>=10;g[toma]=.3
    o[arco|bajo]=lin(np.array((24,24,25.)))*(.75+.5*rng.random(((arco|bajo).sum(),1)));g[arco|bajo]=.05
    return o,g,mk,em
M.reserva(1400);print('mano',{k:len(v) for k,v in M.EX.items()})
M.hornea(dens,pinta,(840,800,760,720,680,640,600,560,520,480,440,400,360,320,280,240),.34)
R_=lambda v:[round(float(a),4) for a in v]
M.guarda(OUT,dict(negra=True,luces=1,wheel=dict(r=RY,pos=[R_((x,RY,s*ZW)) for x in(XF,XT) for s in(1,-1)]),doors=[dict(side=s,hinge=R_((M.LIN[:,0].max(),.6,s*.745))) for s in(1,-1)]),CREMA)
