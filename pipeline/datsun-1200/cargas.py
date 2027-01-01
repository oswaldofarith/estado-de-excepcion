# Lo que llevan en el balde, hecho a mano con las medidas de las láminas: los cachivaches de la chatarrera, y los cocos y los sacos de la coquera.
import numpy as np
from comun import *
Zs=(1,-1);I=lambda n:np.asarray(Image.open(f'{base.W}/{n}.png').convert('RGB')).astype(np.float32)
def ruido(rng,h,w,es=6):
    from scipy.ndimage import gaussian_filter as gf
    a=gf(rng.normal(size=(h,w)),es);a/=a.std();b=gf(rng.normal(size=(h,w)),1.1);return a*.8+b/b.std()*.35
def oxida(c,h,w,rng,am=.04,umbral=1.,ox=(112,62,40)):
    q=np.array(c,float)*(1+am*ruido(rng,h,w))[...,None];k=np.clip((ruido(rng,h,w,4)-umbral)*1.3,0,.85)[...,None];return q*(1-k)+np.array(ox,float)*k*(1+.12*ruido(rng,h,w,2))[...,None]
def cara2(M,k,p,h,uv,hacia,dos=False):  # un polígono plano convexo con sus uv, mirando hacia donde se le diga
    p=np.asarray(p,float);uv=np.asarray(uv,float);n=sum(np.cross(p[i]-p[0],p[i+1]-p[0]) for i in range(1,len(p)-1));s=n@np.asarray(hacia,float)>0
    for a in abanico(p):
        a=list(a);b=a if s else a[::-1];M.tri(k,p[b],uv[b],h)
        if dos: b=b[::-1];M.tri(k,p[b],uv[b],h)
def desde(M,k): return len(M.EX.get(k,[]))
def cambia(M,k,i,f=None,R=None,t=(0,0,0)):  # a lo recién hecho: uv nuevas según el punto, o girarlo y moverlo
    for j in range(i,len(M.EX.get(k,[]))):
        p,n,uv,h=M.EX[k][j]
        if f is not None: uv=np.array([f(*q) for q in p])
        if R is not None: p=p@R.T+np.asarray(t,float);n=n@R.T
        M.EX[k][j]=(p,n,uv,h)
def rot(eje,g): g=np.radians(g);c,s=np.cos(g),np.sin(g);return np.array({'x':[[1,0,0],[0,c,-s],[0,s,c]],'y':[[c,0,s],[0,1,0],[-s,0,c]],'z':[[c,-s,0],[s,c,0],[0,0,1]]}[eje])
# ---------------- chatarra
def telas_chatarra(M):
    rng=np.random.default_rng(8)
    M.hoja('nevera',I('nevera'),.35);M.hoja('crema',oxida((214,204,166),96,96,rng,.03,1.15),.3);q=I('tele');g=np.full(q.shape[:2],.18);y,x=np.mgrid[:184,:240];g[(x>40)&(x<203)&(y>16)&(y<146)]=.95;M.hoja('tele',q,g);M.hoja('plastico',np.array((46,49,50))*(1+.05*ruido(rng,32,32))[...,None],.15)
    M.hoja('lavadora',I('lavadora'),.4);M.hoja('blanco',oxida((206,204,198),64,64,rng,.02,1.2,(140,84,52)),.35);M.hoja('gas',I('gas'),.25);M.hoja('tanque',np.concatenate([I('tanque'),I('tanque')[::-1]*.62]),.2)
    M.hoja('hierro',oxida((62,60,56),64,64,rng,.16,.7,(84,52,38)),.16);M.hoja('tapaval',oxida((104,112,104),40,64,rng,.07,1.2,(80,60,46)),.25);M.hoja('acero',oxida((118,116,112),40,96,rng,.09,.9),.35);M.hoja('cartera',veta(64,40,(104,74,48),rng),.08)
    q=oxida((138,142,142),64,64,rng,.08,1.25,(120,96,80));q*=(.86+.20*np.sin((np.arange(64)+.5)/64*2*np.pi*4))[None,:,None];M.hoja('zinc',q,.35);M.hoja('revoltijo',oxida((40,36,33),64,96,rng,.35,.6,(78,50,36)),.06)
def chatarra(M,k,Y0,lejos=False):
    c=lambda *a,**o:cara2(M,k,*a,**o);cen=[(.5,.5)]*4
    # la refrigeradora, de pie a la izquierda y pegada a la cabina, con las puertas mirando atrás
    x0,x1,z0,z1,yt=-.755,-.325,-.60,-.17,1.60;r=.05;pol=[(z0,Y0),(z1,Y0),(z1,yt-r),(z1-.3*r,yt-.3*r),(z1-r,yt),(z0+r,yt),(z0+.3*r,yt-.3*r),(z0,yt-r)];u=lambda z,y:(np.clip((z-z0)/(z1-z0),.01,.99),np.clip((yt-y)/(yt-.60),.01,.99))
    c([(x0,y,z) for z,y in pol],'nevera',[u(*p) for p in pol],(-1,0,0));c([(x1,y,z) for z,y in pol],'crema',[u(*p) for p in pol],(1,0,0))
    for i in range(1,8):
        (za,ya),(zb,yb)=pol[i],pol[(i+1)%8];nn=(0,(ya+yb)/2-.9 if i in(2,3,4,5,6) else 0,(za+zb)/2-(z0+z1)/2);d=0 if abs(ya-yb)<.01 else 1;L=lambda y,z:(np.clip((yt-y)/1.1,0,1) if d else np.clip((z-z0)/.43,0,1));c([(x0,ya,za),(x1,ya,za),(x1,yb,zb),(x0,yb,zb)],'crema',[(.02,L(ya,za)),(.9,L(ya,za)),(.9,L(yb,zb)),(.02,L(yb,zb))],nn)
    if not lejos:
        M.caja(k,(x0+.055,x0+.062),(Y0,yt-.02),(z0-.004,z1+.004),'plastico','xX')
        for v in(.37,.565): y=yt-v*(yt-.60);M.tubo(k,[(x0-.002,y,z0+.05),(x0-.035,y,z0+.06),(x0-.035,y,z0+.155),(x0-.012,y-.004,z0+.18)],(.016,.013,.010,.006),5,'cromo')
    # el televisor de tubo sobre su caja de madera
    M.caja(k,(-1.25,-.80),(Y0,1.12),(-.15,.28),'cartera','y');a,b,y0,y1=-.185,.315,1.12,1.53;xf=-1.285
    f=[(a,y0),(b,y0),(b,y1),(a,y1)];c([(xf,y,z) for z,y in f],'tele',[(0,1),(1,1),(1,0),(0,0)],(-1,0,0))
    at=[(a+.0,y0),(b-.0,y0),(b,y1),(a,y1)];P=[(-1.20,f,),(-1.02,[(a+.02,y0),(b-.02,y0),(b-.02,y1-.03),(a+.02,y1-.03)]),(-.80,[(a+.10,y0+.02),(b-.10,y0+.02),(b-.12,y1-.13),(a+.12,y1-.13)])];pv=(xf,f)
    for q in P:
        for i in range(1,4): (za,ya),(zb,yb)=pv[1][i],pv[1][(i+1)%4];(zc,yc),(zd,yd)=q[1][i],q[1][(i+1)%4];c([(pv[0],ya,za),(pv[0],yb,zb),(q[0],yd,zd),(q[0],yc,zc)],'plastico',[(.1,.1),(.9,.1),(.9,.9),(.1,.9)],(.3,[0,0,1,0][i],[0,1,0,-1][i]))
        pv=q
    c([(pv[0],y,z) for z,y in pv[1]],'plastico',cen,(1,0,0))
    # la lavadora con la ventana hacia la derecha, y encima el cilindro de gas
    x0,x1,z0,z1,yt=-.83,-.33,.29,.615,1.235;M.caja(k,(x0,x1),(Y0,yt),(z0,z1),'blanco','yZ');c([(x0,yt-.29,z1),(x1,yt-.29,z1),(x1,yt,z1),(x0,yt,z1)],'lavadora',[(0,1),(1,1),(1,0),(0,0)],(0,0,1));c([(x0,Y0,z1),(x1,Y0,z1),(x1,yt-.29,z1),(x0,yt-.29,z1)],'blanco',[(0,1),(1,1),(1,.5),(0,.5)],(0,0,1))
    cx,cz,rr=-.56,.455,.13;n=8 if lejos else 16;i=desde(M,k);per=[(.05,.262),(.10,.245),(.125,.20),(rr,.15),(rr,.075),(.122,.03),(.10,.012),(.10,0)] if not lejos else [(.0,.26),(.11,.235),(rr,.15),(rr,.05),(.10,0)];M.torno(k,per if lejos else [(0,.265)]+per,n,'gas',(cx,yt,cz),'y');cambia(M,k,i,lambda x,y,z:(.5+.47*np.clip((z-cz if abs(z-cz)<abs(x-cx) else x-cx)/rr,-1,1),np.clip(1-(y-yt)/.27,.02,.98)))
    if not lejos:
        t=np.arange(9)*2*np.pi/9;M.tubo(k,[(cx+.066*np.cos(a),yt+.325,cz+.066*np.sin(a)) for a in t],.011,4,'acero',cierra=True);M.tubo(k,[(cx,yt+.25,cz),(cx,yt+.30,cz)],(.02,.012),5,'hierro',True)
        for g in(.5,2.07,3.64,5.21): a=V3(np.cos(g),0,np.sin(g));e=V3(-np.sin(g),0,np.cos(g))*.025;o=V3(cx,yt,cz)+a*.068;M.quad(k,[o-e+V3(0,.24,0),o+e+V3(0,.24,0),o+e+V3(0,.325,0),o-e+V3(0,.325,0)],'acero',dos=True)
    # los dos tanques acostados
    for s in Zs:
        i=desde(M,k);rr=.145;xa,xb=-1.40,-.86;zc=s*.435;yc=.955;per=[(0,xb),(.08,xb-.012),(.128,xb-.05),(rr,xb-.10),(rr,xa+.10),(.128,xa+.05),(.08,xa+.012),(0,xa)];M.torno(k,per if not lejos else [per[i_] for i_ in(0,2,3,4,5,7)],n,'tanque',(0,yc,zc),'x')
        cambia(M,k,i,lambda x,y,z:(np.clip((xb-x)/(xb-xa),.13,.87),np.clip(.25*(1-(y-yc)/rr)+(0 if y>=yc-1e-4 else .0),.02,.48)))
    # el revoltijo de abajo: sin huecos
    c([(-1.98,.84,-.61),(-.32,.84,-.61),(-.32,.84,.61),(-1.98,.84,.61)],'revoltijo',[(0,0),(1,0),(1,1),(0,1)],(0,1,0))
    # los aros viejos, ladeados, uno sobre otro
    for (x,y,z),g,h in(((-1.53,1.015,-.13),14,-6),((-1.56,1.185,-.10),-11,8)):
        i=desde(M,k);w=.085;rr=.158;per=[(0,w-.05),(.045,w-.05,'aroD'),(.11,w-.055,'aroD'),(.132,w-.05,'aroD'),(.140,w-.006,'acero'),(rr,w),(rr,w-.012),(.136,w-.03),(.130,-w+.04),(rr,-w+.012),(rr,-w),(.13,-w+.01),(0,-w+.05)]
        if lejos: per=[(0,w-.04),(.13,w-.04,'aroD'),(rr,w,'acero'),(.134,0),(rr,-w)]
        M.torno(k,per,8 if lejos else 18,'acero',(0,0,0),'y',lambda r,a:(.5+.5*.62*r/.14*np.cos(a),.5+.5*.62*r/.14*np.sin(a)));cambia(M,k,i,R=rot('x',h)@rot('z',g),t=(x,y,z))
    # el motor, con su tapa de válvulas, las bocas del escape y las poleas
    i=desde(M,k);M.caja(k,(-.15,.15),(-.22,.03),(-.20,.20),'hierro','y');M.caja(k,(-.11,.11),(.03,.10),(-.205,.205),'acero','y');M.caja(k,(-.075,.075),(.10,.165),(-.19,.19),'tapaval','y')
    if not lejos:
        for z in(-.15,-.05,.05,.15): M.tubo(k,[(-.10,.055,z),(-.17,.05,z)],.032,7,'hierro',True)
        for z in(-.13,.0,.13): M.caja(k,(-.085,.085),(.16,.172),(z-.008,z+.008),'hierro','y')
        for y,rr in((.045,.062),(-.12,.075)): M.tubo(k,[(-.03,y,.195),(-.03,y,.215),(-.03,y,.235),(-.03,y,.255)],(rr*.8,rr,rr,rr*.8),10,'hierro',True)
    cambia(M,k,i,R=rot('y',-9)@rot('x',-7),t=(-1.60,.965,.245))
    # las planchas de zinc, abiertas en las dos esquinas de atrás
    for s in Zs:
        for (o,wv,uv_),on in((((-1.72,.76,.26),(-.26,-.01,.29),(-.13,.46,.13)),4),(((-1.60,.74,.31),(-.30,.02,.19),(-.20,.40,.22)),4)):
            o,wv,uv_=(np.array(a,float)*[1,1,s] for a in(o,wv,uv_));nn=normaliza(np.cross(wv,uv_));m=on*(2 if lejos else 4)
            for j in range(m):
                q=lambda g,v:o+wv*g/m+uv_*v+nn*.014*np.sin(g/m*on*2*np.pi);N=lambda g:normaliza(nn-normaliza(wv)*1.1*np.cos(g/m*on*2*np.pi));M.quad(k,[q(j,0),q(j+1,0),q(j+1,1),q(j,1)],'zinc',(j/m,0,(j+1)/m,1),[N(j),N(j+1),N(j+1),N(j)],True)
# ---------------- cocos
def telas_cocos(M):
    rng=np.random.default_rng(4);h,w=72,96;v=(np.arange(h)+.5)[:,None]/h;a=(np.arange(w)+.5)[None]/w*2*np.pi
    for n,c in(('coco0',(139,156,70)),('coco1',(122,142,60)),('coco2',(152,160,78))):
        q=np.ones((h,w,3))*np.array(c,float);q*=(1+.09*np.cos(a*3)*np.sin(v*np.pi)+.022*np.sin(a*17+3*np.sin(a*2))*np.sin(v*np.pi)+.05*ruido(rng,h,w,3))[...,None];q*=(1.06-.20*np.abs(v-.45)*2)[...,None]   # rayas a lo largo
        m=np.clip((ruido(rng,h,w,3)-1.55)*.9,0,.5)[...,None];q=q*(1-m)+np.array((128,104,62))*m
        st=.135+.055*np.cos(a*6)+.02*np.cos(a*3+1);k=np.clip((st-v)*14,0,1)[...,None];q=q*(1-k)+np.array((122,98,62.))*(1+.2*ruido(rng,h,w,1.5))[...,None]*k;k=np.clip((.05-v)*40,0,1)[...,None];q=q*(1-k)+np.array((72,54,36.))*k
        k=np.clip((v-.93)*12,0,1)[...,None];q=q*(1-k*.35);M.hoja(n,q,.30)
    q=I('yuta');M.hoja('yuta',np.concatenate([q,q[::-1],q])[:,:,:],.04);M.hoja('borde',I('borde'),.04);M.hoja('carne',np.array((232,212,184))*(1+.035*ruido(rng,32,48,3))[...,None]*np.where(np.arange(32)<4,.72,1)[:,None,None],.2);M.hoja('cascara',np.array((124,142,62))*(1+.07*ruido(rng,32,48,3))[...,None],.3);M.hoja('sombra',np.array((34,42,20))*(1+.2*ruido(rng,32,48,3))[...,None],.04)
def coco(M,k,c,eje,r,l,h,n=9,m=5,desde_=None):  # ovoide: el cabo hacia 'eje'
    e=normaliza(np.asarray(eje,float));a=normaliza(np.cross(e,V3(.1,1,.2) if abs(e[1])<.9 else V3(1,0,0)));b=np.cross(e,a);R=[]
    for i in range(m+1):
        g=np.pi*i/m;rr=r*np.sin(g)*(1+.10*np.cos(g));z=l*np.cos(g);R.append([(np.array(c)+e*z+rr*(np.cos(t)*a+np.sin(t)*b)*(1+.035*np.cos(3*t)),normaliza(e*np.cos(g)/l+(np.cos(t)*a+np.sin(t)*b)*np.sin(g)/r)) for t in np.arange(n+1)*2*np.pi/n])
    for i in range(m):
        for j in range(n):
            q=[R[i][j],R[i][j+1],R[i+1][j+1],R[i+1][j]];U=[(j/n,i/m),((j+1)/n,i/m),((j+1)/n,(i+1)/m),(j/n,(i+1)/m)]
            for t in((0,1,2),(0,2,3)):
                if i==0 and t==(0,1,2) or i==m-1 and t==(0,2,3): continue
                t=list(t);P=np.array([q[x][0] for x in t]);N=np.array([q[x][1] for x in t])
                if np.cross(P[1]-P[0],P[2]-P[0])@N.sum(0)<0: t=t[::-1]
                M.tri(k,[q[x][0] for x in t],[U[x] for x in t],h,[q[x][1] for x in t])
def sitios():  # dónde va cada coco: capas al tresbolillo con forma de montón, dejando libre la esquina de los sacos
    rng=np.random.default_rng(11);S=[];alto=lambda x,z:min(1.0,(x+2.13)/.55)*(1-.55*max(0,(abs(z)-.30)/.33))*(1 if x<-.55 else 1-.30*(x+.55)/.25)
    for c in range(4):
        y=.900+c*.138
        for i in range(12):
            for j in range(8):
                x=-.44-i*.205-(.102 if j%2 else 0)-.07*(c%2);z=-.505+j*.202+(.101 if c%2 else 0)
                if x<-1.90 or abs(z)>.535: continue
                if x<-1.37 and z>-.18: continue
                if y-.900>.44*alto(x,z): continue
                S.append([x+rng.normal()*.012,y+rng.normal()*.010,z+rng.normal()*.012,c])
    S=np.array(S);ok=[]
    for p in S:  # los que quedan tapados del todo no se hacen
        d=S[:,:3]-p[:3];cub=(d[:,1]>.07)&(np.hypot(d[:,0],d[:,2])<.20);ang=np.sort(np.degrees(np.arctan2(d[cub,2],d[cub,0])));borde=abs(p[2])>.40 or p[0]<-1.72;hueco=360 if len(ang)<2 else max(np.diff(np.r_[ang,ang[0]+360]));ok.append(hueco>125 or borde and p[3]>0 or len(ang)<4)
    return S[np.array(ok)]
def saco(M,k,cx,cz,lx,lz,y0,y1,lejos,g=0):  # un saco lleno: cuadrado de puntas redondas, barrigón, con la boca doblada hacia afuera
    n=12 if lejos else 20;t=(np.arange(n)+.5)*2*np.pi/n;rng=np.random.default_rng(int(abs(cz)*999));on=rng.normal(size=(8,n))*.006;on=(on+np.roll(on,1,1)+np.roll(on,-1,1))/2
    f=1/np.power(np.abs(np.cos(t))**3.2+np.abs(np.sin(t))**3.2,1/3.2);P=[(1.0,0),(1.05,.35),(1.0,.72),(1.02,.76),(1.07,.80),(1.08,.90),(1.03,.985),(.95,1.0),(.90,.90)] if not lejos else [(1.02,0),(1.0,.76),(1.07,.80),(1.05,.97),(.92,.98)]
    V=[np.c_[cx+lx*f*np.cos(t)*e*(1+on[i%8]/.15*.5),np.full(n,y0+(y1-y0)*a)+on[(i+3)%8]*(1.4 if 0<i else 0),cz+lz*f*np.sin(t)*e*(1+on[i%8]/.15*.5)] for i,(e,a) in enumerate(P)];V=np.array(V);N=np.zeros_like(V)
    for i in range(len(P)):
        a=V[min(i+1,len(P)-1)]-V[max(i-1,0)];b=np.roll(V[i],-1,0)-np.roll(V[i],1,0);q=normaliza(np.cross(a,b));N[i]=q*np.sign((q*(np.c_[np.cos(t),np.zeros(n),np.sin(t)]+(0,.0,0))).sum(1)+1e-9)[:,None] if i<len(P)-2 else normaliza(q*np.sign(q[:,1]+1e-9)[:,None])
    for i in range(len(P)-1):
        bo=P[i][1]>=.76;h='borde' if bo else 'yuta'
        for j in range(n):
            l=(j+1)%n;u0=(j*4/n)%1;u1=u0+4/n;v=(lambda a:np.clip(1-(a-.76)/.24,.05,.95)) if bo else (lambda a:np.clip(1-a/.76,.02,.98));q=[(i,j,u0),(i,l,u1),(i+1,l,u1),(i+1,j,u0)]
            for a in((0,1,2),(0,2,3)):
                a=list(a);p=np.array([V[q[x][0],q[x][1]] for x in a]);nn=np.array([N[q[x][0],q[x][1]] for x in a])
                if np.cross(p[1]-p[0],p[2]-p[0])@nn.sum(0)<0: a=a[::-1]
                M.tri(k,[V[q[x][0],q[x][1]] for x in a],[(q[x][2],v(P[q[x][0]][1])) for x in a],h,[N[q[x][0],q[x][1]] for x in a])
    cara2(M,k,[(x,y0+(y1-y0)*.965,z) for x,_,z in V[-1]],'cascara',[(.5+.4*np.cos(a),.5+.4*np.sin(a)) for a in t],(0,1,0))
def casco(M,k,c,R,r=.10,ab=(-62,62),lejos=False):  # un pedazo de coco partido: verde por fuera, la pulpa blanca por dentro
    nu,nv=(3,2) if lejos else (5,4);us=np.radians(np.linspace(*ab,nu+1));vs=np.linspace(-1,1,nv+1);R=np.asarray(R)
    def p(u,v,e): b=np.arccos(np.clip(v*.90,-1,1));w=(1-.16*abs(u)*(v*v));return np.array(c)+R@(np.array([np.sin(b)*np.sin(u),-np.sin(b)*np.cos(u),1.15*np.cos(b)])*r*e*w)
    for i in range(nu):
        for j in range(nv):
            q=[(us[i],vs[j]),(us[i+1],vs[j]),(us[i+1],vs[j+1]),(us[i],vs[j+1])];U=[(.1+.8*(a-us[0])/(us[-1]-us[0]),.5-.4*b) for a,b in q]
            for e,h,s in((1,'cascara',1),(.80,'carne',-1)):
                P=[p(a,b,e) for a,b in q];N=[normaliza(s*(x-np.array(c))) for x in P]
                for t in((0,1,2),(0,2,3)):
                    if np.cross(P[t[1]]-P[t[0]],P[t[2]]-P[t[0]])@sum(N[x] for x in t)<0: t=t[::-1]
                    M.tri(k,[P[x] for x in t],[U[x] for x in t],h,[N[x] for x in t])
    br=[(u,vs[0]) for u in us]+[(us[-1],v) for v in vs[1:]]+[(u,vs[-1]) for u in us[::-1][1:]]+[(us[0],v) for v in vs[::-1][1:]]
    for a,b in zip(br,br[1:]): cara2(M,k,[p(*a,1),p(*b,1),p(*b,.80),p(*a,.80)],'carne',[(.2,.5),(.6,.5),(.6,.6),(.2,.6)],np.array(c)*0+R@np.array([0,1,0]),True)
def cocos(M,k,Y0,lejos=False):
    rng=np.random.default_rng(7);S=sitios();print('cocos',len(S))
    for x,y,z,c in S:
        fuera=V3((x+1.05)*.35+rng.normal()*.5,rng.normal()*.30,np.sign(z)*(.9 if abs(z)>.33 else .1)+rng.normal()*.6);h=f'coco{rng.integers(3)}'
        if lejos and c<2 and abs(z)<.3 and x>-1.6: continue
        coco(M,k,(x,y,z),fuera,.106+rng.normal()*.004,.134+rng.normal()*.006,h,*((5,3) if lejos else (10,6)))
    cara2(M,k,[(-1.98,.90,-.61),(-.32,.90,-.61),(-.32,.90,.61),(-1.98,.90,.61)],'sombra',[(0,0),(1,0),(1,1),(0,1)],(0,1,0))
    M.caja(k,(-1.40,-.44),(.90,1.02),(-.45,.45),'sombra','y');M.caja(k,(-1.25,-.52),(1.02,1.15),(-.28,.28),'sombra','y')
    for cz in(.045,.415):
        saco(M,k,-1.685,cz,.215,.170,.70,1.17,lejos);r2=np.random.default_rng(int(cz*1000))
        for dx,dz,g,i,y in((-.10,-.085,20,38,1.20),(-.09,.08,-25,-40,1.205),(.09,-.07,160,35,1.20),(.08,.085,200,-36,1.20),(0,0,80,8,1.235)):
            casco(M,k,(-1.685+dx,y+.02,cz+dz),rot('y',g+r2.normal()*15)@rot('z',i)@rot('x',r2.normal()*12),.088,(-66,66),lejos)
