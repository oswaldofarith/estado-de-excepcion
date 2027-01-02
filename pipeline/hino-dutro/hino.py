# 3) Las tres Hino Dutro: el furgón cerrado, la jaula con cilindros de gas y la jaula de dos pisos con chanchos. De Tripo sale solo la cabina; a mano,
# el chasis, las ruedas, los espejos, las cajas, los cilindros y los chanchos, con las medidas de las láminas.
# uso: W=<carpeta de trabajo> LAMINAS=<carpeta con lamina-*.jpeg> python3 hino.py <furgon|gas|cerdos> <salida>
import sys,os,json,numpy as np
from comun import *
from base import mx,my,px as PX,py as PY,fz,fy,fpx,fpy,XF,XT,RY
CUAL,OUT=sys.argv[1:3];FUR=CUAL=='furgon';GAS=CUAL=='gas';CER=CUAL=='cerdos'
D=dict(np.load(f'{base.W}/p.npz'));M=Modelo('cabina',D);M.ID='m_hino_dutro_'+CUAL;rng=np.random.default_rng(3);KL=1.344
LAM=np.asarray(Image.open(f"{os.environ['LAMINAS']}/lamina-cerdos.jpeg").convert('RGB')).astype(np.float32)
def muestra(x,y,im=LAM,k=KL):  # color de la lámina en puntos de 2000
    H,W=im.shape[:2];x=np.clip(np.asarray(x)*k-.5,0,W-1.001);y=np.clip(np.asarray(y)*k-.5,0,H-1.001);a,b=x.astype(int),y.astype(int);x=(x-a)[...,None];y=(y-b)[...,None];return (im[b,a]*(1-x)+im[b,a+1]*x)*(1-y)+(im[b+1,a]*(1-x)+im[b+1,a+1]*x)*y
def recorte(x0,x1,y0,y1,w,h): x=x0+(np.arange(w)+.5)/w*(x1-x0);y=y0+(np.arange(h)+.5)/h*(y1-y0);return muestra(*np.meshgrid(x,y))
PINT=(236,239,242);Zs=(1,-1);R_=lambda v:[round(float(a),4) for a in v];XB=float(mx(941));XA=float(mx(360));ZC=1.069;YP,YT=float(my(938)),float(my(625));ZR=(.865,.765)
# ---- mosaicos
gr=lambda a,b,n=24:np.repeat(np.linspace(a,b,n)[:,None,None],n,1)*np.ones(3)
def mancha(c,h,w,am,es=6):
    from scipy.ndimage import gaussian_filter as gf
    a=gf(rng.normal(size=(h,w)),es);a/=a.std();b=gf(rng.normal(size=(h,w)),1.2);b/=b.std();return np.array(c,float)*(1+am*a+am*.5*b)[...,None]
H_=M.hoja
H_('negro',(17,18,19),.15);H_('chasis',mancha((27,28,30),32,64,.08),.12);H_('plast',mancha((46,48,51),24,24,.03),.22);H_('guarda',gr(74,58),.2);H_('espejo',np.linspace((176,190,202),(120,134,146),24)[:,None]*np.ones((1,24,1)),1);H_('bateria',gr(214,186),.3);H_('tanque',gr(46,26),.35);H_('escape',mancha((66,67,69),24,48,.03,3),.4)
H_('ambar',(238,126,26),.8,0,.55);H_('rojoluz',(186,26,24),.8,0,.55);H_('acero',gr(188,138),.5);H_('caucho',(23,23,24),.08)
q=recorte(1334,1385,414.5,435,80,32);H_('stop',np.clip(q*1.05,0,245),.8)
q=np.full((48,48,3),36.);q[::8]=20;q[:,6::9]=16;q[:,7::9]=16;H_('huella',np.transpose(q,(1,0,2)),.05)
for n,cx in(('aroD',262),('aroT',704)):
    q=recorte(cx-59,cx+59,1004-59,1004+59,200,200);y,x=np.mgrid[:200,:200]+.5;r=np.hypot(x-100,y-100)/100;q=np.where((r>.97)[...,None],(26,26,27),q);H_(n,q,np.where((r<.63)&(q.mean(2)>90),.55,.08))
# ---- herramientas
def cara2(k,p,h,uv,hacia,dos=False):  # un polígono plano convexo con sus uv, mirando hacia donde se le diga
    p=np.asarray(p,float);uv=np.asarray(uv,float);n=sum(np.cross(p[i]-p[0],p[i+1]-p[0]) for i in range(1,len(p)-1));s=n@np.asarray(hacia,float)>0
    for a in abanico(p):
        a=list(a);b=a if s else a[::-1];M.tri(k,p[b],uv[b],h)
        if dos: b=a[::-1] if s else a;M.tri(k,p[b],uv[b],h)
EJ={'z':lambda a,b,c:(a,b,c),'x':lambda a,b,c:(c,b,a)}
def prisma(k,pol,eje,c0,c1,h,f=None,sin='',lad=None):  # polígono en (x,y) o (z,y) estirado a lo largo del otro eje
    pol=np.asarray(pol,float);lo,hi=pol.min(0),pol.max(0);f=f or (lambda a,b:((a-lo[0])/(hi[0]-lo[0]),(hi[1]-b)/(hi[1]-lo[1])));E=EJ[eje];cen=pol.mean(0);uv=[f(*p) for p in pol];c0,c1=sorted((c0,c1))
    if '+' not in sin: cara2(k,[E(a,b,c1) for a,b in pol],h,uv,E(0,0,1))
    if '-' not in sin: cara2(k,[E(a,b,c0) for a,b in pol],h,uv,E(0,0,-1))
    for i in range(len(pol)):
        a,b=pol[i],pol[(i+1)%len(pol)];m=(a+b)/2-cen;n=np.array([b[1]-a[1],a[0]-b[0]]);n=n if n@m>0 else -n
        if 'y' in sin and n[1]<-.9*np.hypot(*n): continue
        cara2(k,[E(*a,c0),E(*b,c0),E(*b,c1),E(*a,c1)],lad or h,[f(*a),f(*b),f(*b),f(*a)],E(n[0],n[1],0))
rec=lambda a,b,c,d:[(a,c),(b,c),(b,d),(a,d)];L_=lambda P:[(float(mx(a)),float(my(b))) for a,b in P]
def gira(k,perf,n,h,c,a0=0.,a1=2*np.pi,fase=0.,s=None):  # torno con el dibujo a lo largo: u da la vuelta, v baja por el perfil. perf: (radio, alto) de arriba hacia abajo
    P=np.array(perf,float)
    if s is None: s=np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))];s=s/s[-1]
    d=np.diff(P,axis=0);N=np.c_[-d[:,1],d[:,0]];N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-9;t=np.linspace(a0,a1,n+1)
    def pt(r,y,a): return np.array((c[0]+r*np.cos(a),c[1]+y,c[2]+r*np.sin(a)))
    for i in range(len(P)-1):
        na=N[i] if i==0 or N[i-1]@N[i]<.5 else N[i]+N[i-1];nb=N[i] if i==len(N)-1 or N[i+1]@N[i]<.5 else N[i]+N[i+1]
        for a,b in zip(t,t[1:]):
            V=[pt(*P[i],a),pt(*P[i],b),pt(*P[i+1],b),pt(*P[i+1],a)];U=[((g+fase)/(2*np.pi)%1,s[j]) for g,j in((a,i),(b,i),(b,i+1),(a,i+1))]
            if U[1][0]<U[0][0]: U[1]=(1,U[1][1]);U[2]=(1,U[2][1])
            Q=[normaliza(np.array((m[0]*np.cos(g),m[1],m[0]*np.sin(g)))) for m,g in((na,a),(na,b),(nb,b),(nb,a))]
            for j in((0,1,2),(0,2,3)):
                j=list(j)
                if np.cross(V[j[1]]-V[j[0]],V[j[2]]-V[j[0]])@sum(Q)<0: j=j[::-1]
                M.tri(k,[V[w] for w in j],[U[w] for w in j],h,[Q[w] for w in j])
TB=D['bodyV'][D['bodyF']];TP=np.concatenate([TB,D['doorRV'][D['doorRF']],D['doorLV'][D['doorLF']]])
# ---- por dentro de la cabina, para cuando se abre una puerta
M.cabina(((1.40,1.84),(1.12,1.30)),((1.34,1.46),(1.26,1.84)),((2.02,2.30),(1.28,1.52)),(1.98,1.60,-.42),[float(my(v)) for v in(983,950,915,880,845,805,770,740)],.80)
# ---- faros: el pedazo de la lámina puesto sobre la cabina, que es lo que se prende de noche
def faros(k,sale=.005,nz=7,ny=4):
    for s in Zs:
        q=np.array([(376.5,374),(414,379),(437,418),(377,417)],float)                                               # esquinas en la vista de frente: afuera arriba, adentro arriba, adentro abajo, afuera abajo
        if s<0: q[:,0]=2*base.CF-q[:,0]
        n='faro'+('R' if s>0 else 'L')
        if n not in M.HJ: w=recorte(min(q[:,0]),max(q[:,0]),374,419,108,80);M.hoja(n,np.clip(w*1.03,0,250),.9)
        U=np.linspace(0,1,nz);V=np.linspace(0,1,ny);G=np.array([[(q[0]*(1-u)+q[1]*u)*(1-v)+(q[3]*(1-u)+q[2]*u)*v for u in U] for v in V]);zy=np.c_[fy(G[...,1]).ravel(),fz(G[...,0]).ravel()];x=rayo(TB,0,zy,1)
        x=np.where(x>1.8,x,np.median(x[x>1.8]))+sale;P_=np.c_[x,zy].reshape(ny,nz,3);uv=np.stack([(G[...,0]-q[:,0].min())/np.ptp(q[:,0]),(G[...,1]-374)/45],-1)
        for i in range(ny-1):
            for j in range(nz-1): cara2(k,[P_[i,j],P_[i,j+1],P_[i+1,j+1],P_[i+1,j]],n,[uv[i,j],uv[i,j+1],uv[i+1,j+1],uv[i+1,j]],(1,0,0))
faros('head');faros('far',.004,3,2)
# ---- espejos con su brazo, plumas, luces de los costados y las tomas de aire de atrás de la cabina
def espejos(k,lejos=False):
    for s in Zs:
        dy=0. if s>0 else -.14;x=2.865;z0,z1=(1.125,1.255) if s>0 else (1.105,1.245);y0,y1=1.53+dy,1.815+dy;n=4 if lejos else 6
        pol=[(z0+.02,y0),(z1-.03,y0),(z1,y0+.05),(z1,y1-.05),(z1-.03,y1),(z0+.02,y1),(z0,y1-.03),(z0,y0+.03)];prisma(k,[(s*a,b) for a,b in pol],'x',x-.035,x+.045,'plast');cara2(k,[(x-.037,y0+.02,s*(z0+.012)),(x-.037,y0+.02,s*(z1-.015)),(x-.037,y1-.02,s*(z1-.015)),(x-.037,y1-.02,s*(z0+.012))],'espejo',[(0,1),(1,1),(1,0),(0,0)],(-1,0,0))
        b=(2.53,1.452,s*.93);P_=[b,(2.70,1.45,s*1.05),(2.84,1.448,s*1.13),(2.865,1.47,s*1.17),(2.865,1.56,s*1.18)] if s>0 else [b,(2.66,1.45,s*1.02),(2.80,1.36,s*1.08),(2.862,1.32,s*1.14),(2.865,1.42,s*1.17)]
        M.tubo(k,P_,.014,4 if lejos else 5,'plast')
        if lejos: continue
        c=np.array((2.755,1.57+dy*.4,s*1.10));t=np.arange(10)*2*np.pi/10;e=[(c[0]-.012,c[1]+.047*np.sin(a),c[2]+.043*np.cos(a)) for a in t];cara2(k,e,'espejo',[(.5+.45*np.cos(a),.5-.45*np.sin(a)) for a in t],(-1,0,0));cara2(k,[(c[0]+.012,y,z) for _,y,z in e],'plast',[(.5,.5)]*10,(1,0,0))
        for i in range(10): A,B=e[i],e[(i+1)%10];cara2(k,[A,B,(c[0]+.012,*B[1:]),(c[0]+.012,*A[1:])],'plast',[(.5,.5)]*4,(0,A[1]+B[1]-2*c[1],A[2]+B[2]-2*c[2]))
        M.tubo(k,[c-[0,.04,0],(2.76,1.45,s*1.085)],.008,4,'plast')
espejos('body');espejos('far',True)
def sobre(P_,sale):  # puntos (x de frente, y de frente) de la lámina llevados a la cabina
    zy=np.array([(fy(b),fz(a)) for a,b in P_],float);x=rayo(TB,0,zy,1);x=np.where(x>1.5,x,np.median(x));return [(float(a)+sale,*b) for a,b in zip(x,zy)]
for a in(((514,317),(500,311),(470,301.5),(395,293)),((634,314),(615,306),(585,299.5),(515,300))):
    M.tubo('body',sobre(a,.022),(.013,.010,.008,.006),4,'negro')
for s in Zs:
    for k in(('doorR' if s>0 else 'doorL'),'far'): z=float(np.median(rayo(TP,2,[(float(mx(178)),float(my(961)))],s)))*s;M.caja(k,(float(mx(189)),float(mx(168))),(float(my(966)),float(my(956))),(s*(z-.01),s*(z+.014)),'ambar','z' if s>0 else 'Z')
    for k,n in(('body',7),('far',4)):
        M.tubo(k,[(float(mx(342)),.70,s*.80),(float(mx(342)),1.17,s*.80)],.045,n,'plast');M.tubo(k,[(float(mx(342)),1.17,s*.80),(float(mx(342)),1.25,s*.80)],.055,n,'negro',True)
# ---- ruedas al torno: adelante sencillas, atrás dobles
def uvc(r,a): return .5+r/(RY*59/58.5)/2*np.cos(a),.5-r/(RY*59/58.5)/2*np.sin(a)
def llanta(k,n,atras,x=0,y=0,z=0,sg=1,lej=False):
    b=.215;h='aroT' if atras else 'aroD';o=b/2+(.1125 if atras else 0);te=.03
    if atras: per=[(.0,o-.045),(.052,o-.045),(.060,o-.115),(.150,o-.120),(.185,o-.085),(.212,o-.015),(.236,o-.004)]
    else: per=[(.0,o+.045),(.050,o+.040),(.060,o+.008),(.130,o+.010),(.172,o-.030),(.190,o-.045),(.214,o-.012),(.236,o-.004)]
    if lej: per=[(.0,o-.10),(.19,o-.08),(.236,o-.004)] if atras else [(.0,o+.035),(.15,o-.01),(.236,o-.004)]
    per+=[(.30,o),(.355,o-.010),(RY-.004,o-te)];per+=[(RY,o-te-.005,'huella'),(RY,o-b+te,'huella'),(.355,o-b+.008,'caucho')]
    if atras: per+=([(.25,o-b,'caucho'),(.25,-o+b,'caucho')] if not lej else [])+[(.355,-o+b-.008,'caucho'),(RY,-o+b-te,'huella'),(RY,-o+te,'huella'),(.355,-o+.008,'caucho')]
    f=-o if atras else o-b;per+=[(.235,f,'caucho'),(.0,f+.05,'caucho')];i=len(M.EX.get(k,[]));M.torno(k,per,n,h,(0,0,0),'z',uvc)
    for j in range(i,len(M.EX[k])):
        p,nn,uv,hh=M.EX[k][j]
        if sg<0: p=(p*[1,1,-1])[::-1];nn=(nn*[1,1,-1])[::-1];uv=uv[::-1]
        M.EX[k][j]=(p+[x,y,z],nn,uv,hh)
    if not lej:
        rr,zt=(.095,o+.010) if not atras else (.100,o-.118)
        for j in range(6):
            a=(j+.5)*np.pi/3;cx,cy=rr*np.cos(a),rr*np.sin(a);t=np.arange(5)*2*np.pi/5;P_=[(cx+.014*np.cos(u),cy+.014*np.sin(u)) for u in t];cara2(k,[(*p,zt+.020) for p in P_],'acero',[(.5,.3)]*5,(0,0,1))
            for u in range(5): A,B=P_[u],P_[(u+1)%5];cara2(k,[(*A,zt-.01),(*B,zt-.01),(*B,zt+.020),(*A,zt+.020)],'acero',[(.5,.8)]*4,(A[0]+B[0]-2*cx,A[1]+B[1]-2*cy,0))
llanta('wheel',24,False);llanta('wheelR',22,True)
for s in Zs: llanta('far',10,False,XF,RY,s*ZR[0],s,True);llanta('far',10,True,XT,RY,s*ZR[1],s,True)
# ---- el chasis con todo lo que cuelga
def chasis(k,lejos=False):
    X0,X1=float(mx(905)),2.45;f=lambda a:float(mx(a));g=lambda a:float(my(a))
    for s in Zs: M.caja(k,(X0,X1),(.60,.815),(s*.34,s*.42),'chasis','' if not lejos else 'xX')
    M.caja(k,(1.18,2.50),(.50,1.02),(-.46,.46),'chasis','Y');M.caja(k,(2.46,2.60),(.30,.40),(-.70,.70),'chasis')
    M.tubo(k,[(XF,RY-.02,-.80),(XF,RY-.02,.80)],.05,4 if lejos else 6,'chasis');M.tubo(k,[(XT,RY,-.62),(XT,RY,.62)],.065,4 if lejos else 8,'chasis')
    if not lejos:
        for x in(.85,.1,-.55,XT-.35,-2.40): M.caja(k,(x-.035,x+.035),(.62,.79),(-.34,.34),'chasis','zZ')
        M.torno(k,[(.0,-.18),(.09,-.17),(.16,-.08),(.17,.05),(.10,.16),(.0,.18)][::-1],10,'chasis',(XT,RY,0),'x');M.tubo(k,[(.55,g(985),0),(XT+.17,RY,0)],.042,7,'chasis')
        M.tubo(k,[(f(330),g(1003),-.30),(f(436),g(1000),-.52)],.045,6,'escape')
        for s in Zs:
            for i,l in enumerate((.58,.44,.30)): y=.50-i*.02;prisma(k,[(XT-l,y+.10*(l/.58)**2),(XT,y-.01),(XT+l,y+.10*(l/.58)**2),(XT+l,y+.016+.10*(l/.58)**2),(XT,y+.007),(XT-l,y+.016+.10*(l/.58)**2)],'z',s*.43,s*.49,'chasis',sin='y')
            for dx in(-.05,.05): M.caja(k,(XT+dx-.01,XT+dx+.01),(.32,.56),(s*.42,s*.50),'chasis','Y')
            M.caja(k,(f(592),f(612)),(.56,.68),(s*.42,s*.52),'chasis')
    # izquierda: caja de baterías y escape; derecha: tanque de diésel y filtro
    M.caja(k,(f(432),f(366)),(g(1000),g(968)),(-1.0,-.62),'bateria','Y');M.caja(k,(f(434),f(364)),(g(968),g(962)),(-1.01,-.61),'negro')
    M.tubo(k,[(f(506),g(1000),-.60),(f(442),g(1000),-.60)],.105,5 if lejos else 10,'escape',True)
    if not lejos:
        cara2(k,[(f(399)-.005,g(1000),-1.002),(f(399)+.005,g(1000),-1.002),(f(399)+.005,g(968),-1.002),(f(399)-.005,g(968),-1.002)],'plast',[(.5,.5)]*4,(0,0,-1))
        for p in(446,502): M.tubo(k,[(f(p)-.012,g(1000),-.60),(f(p)+.012,g(1000),-.60)],.112,10,'chasis',True)
        M.tubo(k,[(f(506),g(1000),-.60),(f(545),g(995),-.58)],.05,6,'escape')
    y0,y1=.315,.688;r=.05;z0,z1=.53,.97;pol=[(z0+r,y0),(z1-r,y0),(z1,y0+r),(z1,y1-r),(z1-r,y1),(z0+r,y1),(z0,y1-r),(z0,y0+r)];prisma(k,pol,'x',f(567),f(424),'tanque',lambda a,b:(.5,np.clip((y1-b)/(y1-y0),0,1)))
    if not lejos:
        for p in(462,497,531): prisma(k,[(a+(.006 if a>.75 else -.006),b+(.006 if b>.5 else -.006)) for a,b in pol],'x',f(p)-.016,f(p)+.016,'plast')
        M.torno(k,[(.0,.03),(.045,.03),(.05,-.01)],10,'acero',(f(505),y1+.004,.86),'y')
    prisma(k,[(.60,.40),(.95,.40),(.97,.43),(.97,.67),(.60,.67)],'x',f(381),f(355),'plast')
    # guardafangos: el de atrás de la rueda delantera, y el arco y el faldón de las de atrás
    for s in Zs:
        prisma(k,L_([(299,934),(342,930),(341,1003),(331,1005),(322,980),(310,955)]),'z',s*.56,s*.965,'guarda',lambda a,b:(.5,.9));cara2(k,[(f(336),g(1037),s*.60),(f(336),g(1037),s*.95),(f(336),g(1003),s*.95),(f(336),g(1003),s*.60)],'caucho',[(.5,.5)]*4,(-1,0,0),True)
        n=5 if lejos else 11;t=np.radians(np.linspace(6,174,n));R=.462;q=[(XT+R*1.02*np.cos(a),RY-.01+R*.98*np.sin(a)) for a in t];zi,zo=s*.53,s*1.025
        for i in range(n-1):
            (xa,ya),(xb,yb)=q[i],q[i+1];m=((xa+xb)/2-XT,(ya+yb)/2-RY);C=[(xa,ya,zi),(xb,yb,zi),(xb,yb,zo),(xa,ya,zo)];cara2(k,C,'guarda',[(0,.1),(1,.1),(1,.5),(0,.5)],(*m,0));cara2(k,[(x-m[0]*.01,y-m[1]*.01,z) for x,y,z in C],'negro',[(.5,.5)]*4,(-m[0],-m[1],0))
            w=lambda x,y:(XT+(x-XT)*.895,RY+(y-RY)*.895,zo);cara2(k,[(xa,ya,zo),(xb,yb,zo),w(xb,yb),w(xa,ya)],'guarda',[(0,.5),(1,.5),(1,.95),(0,.95)],(0,0,s),True)
        xf=f(783);a,b=sorted((s*.535,s*1.0));cara2(k,[(xf,.17,a),(xf,.17,b),(xf,.60,b),(xf,.60,a)],'caucho',[(.5,.5)]*4,(-1,0,0),True)
        M.caja(k,(f(925),f(921)),(.575,.80),(s*.53,s*1.0),'chasis');M.caja(k,(f(933),f(925)),(.615,.75),(s*.585,s*.925),'plast');y0_,y1_=.622,.743;x=f(933)-.003;a,b=s*.92,s*.59;cara2('tail' if not lejos else k,[(x,y0_,a),(x,y0_,b),(x,y1_,b),(x,y1_,a)],'stop',[(0,1),(1,1),(1,0),(0,0)],(-1,0,0))
        prisma(k,L_([(896,944),(914,944),(926,985),(938,985),(938,1001),(924,1003)][:5]),'z',s*.36,s*.385,'chasis')
        M.caja(k,(f(928),f(922)),(.44,.66),(s*.36,s*.40),'chasis')
    M.caja(k,(f(938),f(927)),(.392,.478),(-.965,.965),'plast');M.caja(k,(f(922),f(918)),(.50,.71),(-.40,.40),'guarda')
    for s in Zs:
        t=np.arange(8)*np.pi/4;cara2(k,[(f(922)-.002,.635+.022*np.sin(a),s*.27+.03*np.cos(a)) for a in t],'negro',[(.5,.5)]*8,(-1,0,0)) if not lejos else None
    M.torno(k,[(.0,.05),(.17,.05),(.19,.10),(.34,.10),(.375,.06),(.384,.03),(.384,-.03),(.375,-.06),(.34,-.10),(.0,-.10)],8 if lejos else 16,'caucho',(-2.03,.465,0),'y')
chasis('body');chasis('far',True)
# ---- lo que llevan atrás. Las tres puertas traseras: bisagras, barras de cierre y manijas
def herrajes(k,h,lejos=False):
    x=XB-.004
    for s in Zs:
        for y in(2.487,1.80,1.11):
            prisma(k,[(s*1.062,y-.045),(s*.99,y-.045),(s*.80,y-.018),(s*.80,y+.018),(s*.99,y+.045),(s*1.062,y+.045)],'x',x-.020,x+.01,h,lambda a,b:(.5,.4))
            if not lejos: M.tubo(k,[(x-.022,y-.06,s*1.062),(x-.022,y+.06,s*1.062)],.014,5,h,True)
        z=s*.147;M.tubo(k,[(x-.032,.815,z),(x-.032,2.80,z)],.014,4 if lejos else 6,h,not lejos)
        for a,b in((2.79,.02),(2.62,.055),(1.80,.02),(.99,.055),(.825,.02)): M.caja(k,(x-.036,x),(y_:=a-b,a+b),(z-.042,z+.042),h) if not lejos or b>.03 else None
        M.caja(k,(x-.040,x-.022),(1.238,1.264),(s*.16,s*.49),h)
        if not lejos: M.caja(k,(x-.048,x),(1.185,1.325),(s*.295,s*.335),h)
        M.caja(k,(x-.012,x),(2.745,2.785),(s*.835,s*.93),'rojoluz')
        if not lejos: M.caja(k,(x+.01,x+.05),(.735,.785),(s*1.01,s*1.05),'rojoluz')
def furgon(k,lejos=False):
    X0,X1=XB,XA;p=lambda a:float(mx(a));g=lambda a:float(my(a));e=.014;f=lambda x,y:(0,0)
    M.caja(k,(X0+.012,X1-.012),(YP,YT-.012),(-ZC+e,ZC-e),'panel','y');cara2(k,[(X0,YP,-ZC+e),(X1,YP,-ZC+e),(X1,YP,ZC-e),(X0,YP,ZC-e)],'negro',[(.5,.5)]*4,(0,-1,0))
    def tira(a,b,c,d,s,h='alu',giro=False): M.caja(k,(a,b),(c,d),(s*(ZC-e-.005),s*ZC),h,'z' if s>0 else 'Z',uv=(0,0,1,1)) if not giro else prisma(k,rec(a,b,c,d),'z',s*(ZC-e-.005),s*ZC,h,lambda x,y:((y-YP)/(YT-YP),(x-a)/(b-a)),sin='-' if s>0 else '+')
    for s in Zs:
        tira(X0,X1,g(642),YT,s);tira(X0,X1,YP,g(920),s,'alub');tira(X0,p(924),g(920),g(642),s,'alu',True);tira(p(376),X1,g(920),g(642),s,'alu',True)
        for a,b in((g(648),YT+.004),(YP-.004,g(917))): M.caja(k,(p(378),X1+.006),(a,b),(s*(ZC-.10),s*(ZC+.006)),'gris')
        for a in(400,895): M.caja(k,(p(a)-.045,p(a)+.045),(g(935.5),g(929)),(s*ZC,s*(ZC+.014)),'ambar','z' if s>0 else 'Z')
        prisma(k,[(s*(ZC-.10),YP),(s*ZC,YP),(s*ZC,YT),(s*(ZC-.10),YT)],'x',X1-.016,X1,'alu',lambda z,y:((y-YP)/(YT-YP),abs(abs(z)-ZC)/.1),sin='-')
    prisma(k,rec(-ZC,ZC,YT-.10,YT),'x',X1-.016,X1+.001,'alu',lambda z,y:((z+ZC)/2/ZC,(YT-y)/.1),sin='-')
    # puertas: marco gris, dos hojas blancas y el parante del centro
    x=X0;ma=lambda a,b,c,d,s_=.0,h='marco':prisma(k,rec(a,b,c,d),'x',x+.03,x-s_,h,lambda z,y:(.5,.5),sin='+');ma(-ZC,ZC,YP,YT)
    for s in Zs:
        ma(*sorted((s*.02,s*.99)),YP+.09,YT-.13,.006,'alu2');ma(*sorted((s*.062,s*.935)),YP+.14,YT-.18,.0075,'blanco')
    ma(-.012,.012,YP+.09,YT-.13,.008,'negro' if lejos else 'plast');herrajes(k,'acero',lejos)
def jaula(k,lejos,h,gas):  # los tubos de las dos jaulas; gas: tubo cuadrado blanco, cerdos: tubo redondo gris
    p=lambda a:float(mx(a));g=lambda a:float(my(a));zo,zi=ZC,ZC-.055;yb=g(925);c=lambda x,y,z:M.caja(k,x,y,z,h);n=3 if lejos else 6
    M.caja(k,(XB,XA),(YP,yb),(-ZC-.004,ZC+.004),'plat' if gas else h);c((XB,XA),(YT-.06,YT),(zi,zo));c((XB,XA),(YT-.06,YT),(-zo,-zi));c((XA-.06,XA),(YT-.06,YT),(-zi,zi));c((XB,XB+.06),(YT-.085,YT),(-zi,zi))
    for s in Zs:
        for a,b in((XB,XB+.085),(XA-.085,XA)): c((a,b),(yb,YT-.06),(s*zi,s*zo))
    po=(463,557,651,744,837) if gas else (461,555,648,741,834);hs=(684,733,780,827,875) if gas else (663,691,718,745,813,841,868);xa,xb=XB+.08,XA-.08;zm=(zi+zo)/2+.008;zpf=(-.346,.346)
    for s in Zs:
        for a in po: (c((p(a)-.027,p(a)+.027),(yb,YT-.06),(s*zi,s*zo)) if gas else M.tubo(k,[(p(a),yb,s*zm),(p(a),YT-.05,s*zm)],.028,4 if lejos else 7,h))
        for a in hs: (c((xa,xb),(g(a)-.020,g(a)+.020),(s*(zi+.004),s*(zo-.012))) if gas else M.tubo(k,[(xa,g(a),s*(zm-.01)),(xb,g(a),s*(zm-.01))],.0135,n-(not lejos),h))
    for z in zpf: (c((XA-.055,XA),(yb,YT-.06),(z-.025,z+.025)) if gas else M.tubo(k,[(XA-.028,yb,z),(XA-.028,YT-.05,z)],.028,4 if lejos else 7,h))
    for a in hs: (c((XA-.045,XA-.01),(g(a)-.020,g(a)+.020),(-zi,zi)) if gas else M.tubo(k,[(XA-.03,g(a),-zi),(XA-.03,g(a),zi)],.0135,n-(not lejos),h))
    # las dos hojas de atrás
    for s in Zs:
        a=XB-.002
        for z0,z1 in((.014,.065),(.935,.985)): c((a,a+.04),(YP+.09,YT-.10),(s*z0,s*z1))
        for y0,y1 in((YP+.09,YP+.15),(YT-.155,YT-.10)): c((a+.001,a+.039),(y0,y1),(s*.06,s*.94))
        if not gas: M.tubo(k,[(a+.02,YP+.12,s*.54),(a+.02,YT-.12,s*.54)],.022,4 if lejos else 6,h)
        for b in hs:
            if g(b)<YT-.2: (c((a+.008,a+.032),(g(b)-.018,g(b)+.018),(s*.06,s*.94)) if gas else M.tubo(k,[(a+.02,g(b),s*.06),(a+.02,g(b),s*.94)],.0135,n-(not lejos),h))
    herrajes(k,'acero',lejos)
# ---- los cilindros de gas
TQ=[(.0,.420),(.102,.420),(.114,.512),(.104,.402),(.140,.358),(.155,.305),(.157,.20),(.156,.095),(.138,.064),(.127,.056),(.129,.0)];TS=np.r_[0,np.cumsum(np.hypot(*np.diff(np.array(TQ),axis=0).T))];TS/=TS[-1]
def hoja_gas():
    s=np.array(TQ);l=np.r_[0,np.cumsum(np.hypot(*np.diff(s,axis=0).T))];l/=l[-1];h,w=128,144;v=(np.arange(h)+.5)/h;u=(np.arange(w)+.5)/w;r=np.interp(v,l,s[:,0]);y=np.interp(v,l,s[:,1]);q=np.ones((h,w,3))*(240,156,34);q*=(1-.18*np.clip((.10-y)/.08,0,1)-.08*np.clip((y-.36)/.04,0,1)*(v>l[3]))[:,None,None]
    q*=(1-.22*np.exp(-((y-.205)/.004)**2)*(v>l[4]))[:,None,None];a=np.abs(((u*3)%1)-.5)*2                                # costura y ventanas del cuello
    col=(v>l[2])&(v<l[3]);ven=col[:,None]&(a[None]<.60)&((y>.412)&(y<.488))[:,None];q[ven]=(74,46,18);val=col[:,None]&(a[None]<.16)&((y>.415)&(y<.465))[:,None];q[val]=(178,150,84)
    pie=(v>l[9])[:,None]&(np.abs(((u*6)%1)-.5)*2<.45)[None]&((y>.02)&(y<.042))[:,None];q[pie]=(70,44,14);q[v<l[1]]=(120,78,24);return q
def hoja_lejos(os_=1.):  # la pila vista de costado, para de lejos y para lo que se adivina detrás
    w,h=26,41;y=(1-(np.arange(h)+.5)/h)*.51;x=((np.arange(w)+.5)/w-.5)*.33;s=np.array(TQ[2:][::-1]);s[:,1]+=np.arange(len(s))*1e-6;r=np.interp(y,s[:,1],s[:,0]);X=np.abs(x)[None]/r[:,None];q=np.ones((h,w,3))*(240,156,34)*(1-.38*X**2.5)[...,None];q*=(1-.25*np.clip((.09-y)/.07,0,1))[:,None,None];q[X>=1]=(58,36,14)
    q[((np.abs(x)[None]<.065)&((y>.412)&(y<.488))[:,None])]=(74,46,18);return np.tile(q,(3,11,1))*os_
def gases(k,lejos=False):
    xs=[float(mx(397.8+50.3*i)) for i in range(11)];zs=[(j-2.5)*.314 for j in range(6)];yb=float(my(925))+.005;p=.51;a,b=min(xs)-.158,max(xs)+.158;zl=.785+.156
    if not lejos: a+=.20;b-=.20;zl-=.20
    h='pila' if lejos else 'pilaO';t=yb+3*p-(.10 if lejos else .30)
    for s in Zs: cara2(k,[(a,yb,s*zl),(b,yb,s*zl),(b,yb+3*p,s*zl),(a,yb+3*p,s*zl)] if lejos else [(a,yb,s*zl),(b,yb,s*zl),(b,t,s*zl),(a,t,s*zl)],h,[(0,1),(1,1),(1,0),(0,0)],(0,0,s))
    for x,d in((a,-1),(b,1)): q=yb+3*p if lejos else t;cara2(k,[(x,yb,-zl),(x,yb,zl),(x,q,zl),(x,q,-zl)],h,[(0,1),(6/11,1),(6/11,0),(0,0)],(d,0,0))
    if lejos:
        cara2(k,[(a,t,-zl),(b,t,-zl),(b,t,zl),(a,t,zl)],'pilaT',[(0,0),(1,0),(1,1),(0,1)],(0,1,0))
        return
    for i,x in enumerate(xs):
        for j,z in enumerate(zs):
            lx=(i==10)*-1+(i==0)*1;lz=(j==5)*1+(j==0)*-1;f=np.pi/3-(np.arctan2(lz,0) if lz else np.arctan2(0,lx) if lx else rng.uniform(0,6.28))
            for c in range(3):
                y=yb+c*p
                if c==2 and (lx or lz): gira(k,TQ,10,'gas',(x,y,z),fase=f,s=TS)
                elif c==2: gira(k,TQ[:7],6,'gas',(x,y,z),fase=f,s=TS)
                elif lx and lz: w=np.arctan2(lz,lx);gira(k,TQ[2:],8,'gas',(x,y,z),w-2.3,w+2.3,fase=f,s=TS[2:])
                elif lx or lz: w=np.arctan2(lz,lx);gira(k,TQ[2:],6,'gas',(x,y,z),w-1.75,w+1.75,fase=f,s=TS[2:])
# ---- los chanchos, en dos pisos
def chancho(k,x,y,z,giro,dobla=0.,lejos=False,e=1.,tono=0):
    from chancho import CAJA
    c,s=np.cos(giro),np.sin(giro);Rg=lambda q:np.c_[q[:,0]*c-q[:,2]*s,q[:,1],q[:,0]*s+q[:,2]*c];u=lambda V:np.c_[(V[:,0]-CAJA[0])/(CAJA[1]-CAJA[0]),(CAJA[3]-V[:,1])/(CAJA[3]-CAJA[2])];h='chancho'
    def dob(V,N):
        t=np.clip((V[:,0]-.20)/.20,0,1);a=dobla*t*t*(3-2*t);cc,ss=np.cos(a),np.sin(a);d=V[:,0]-.22;f=lambda p,q:(p*cc-q*ss,p*ss+q*cc);m=V[:,0]>.20;W_=V.copy();Q=N.copy();p,q=f(d,V[:,2]);W_[m,0]=(p+.22)[m];W_[m,2]=q[m];p,q=f(N[:,0],N[:,2]);Q[:,0],Q[:,2]=p,q;return W_,Q
    pon=lambda V:Rg(V*e)+[x,y,z]
    if lejos:
        A=[(-.56,.45,.001,.001),(-.44,.43,.17,.15),(-.05,.415,.215,.19),(.25,.42,.18,.155),(.42,.37,.10,.09),(.60,.235,.05,.05)];t=np.arange(6)*np.pi/3+np.pi/6;Q=[np.c_[np.full(6,a),b+r*np.sin(t),w*np.cos(t)] for a,b,r,w in A];NN=np.c_[np.zeros(6),np.sin(t),np.cos(t)]
        for P0,P1 in zip(Q,Q[1:]):
            for i in range(6):
                j=(i+1)%6;V=np.array([P0[i],P0[j],P1[j],P1[i]]);N=NN[[i,j,j,i]];W_,N_=dob(V,N);W_,N_=pon(W_),Rg(N_)
                for q in([0,1,2],[0,2,3]): q=q if np.cross(W_[q[1]]-W_[q[0]],W_[q[2]]-W_[q[0]])@N_[q].sum(0)>0 else q[::-1];M.tri(k,W_[q],u(V)[q],h,N_[q])
        for a in(-.37,.24):
            for w in(-.09,.09): R2=pon(np.array([(a,0,w-.04),(a,0,w+.04),(a,.3,w+.05),(a,.3,w-.05)]));cara2(k,R2,h,u(np.array([(a,.08,0)]*4)),Rg(np.array([[1.,0,0]]))[0],True);V=pon(np.array([(a-.05,0,w),(a+.05,0,w),(a+.06,.3,w),(a-.06,.3,w)]));cara2(k,V,h,u(np.array([(a,.08,0)]*4)),Rg(np.array([[0,0,np.sign(w)]]))[0],True)
        return
    V,F,N=CH['Va'],CH['Fa'],CH['Na'];U=u(V);W_,N_=dob(V,N);W_,N_=pon(W_),Rg(N_)
    for f in F: M.tri(k,W_[f],U[f],h,N_[f])
    for s_ in Zs:                                                                                                  # orejas: un cuenco de cinco puntas, rosado más oscuro por dentro
        E=np.array([(.410,.495,.040),(.470,.590,.080),(.515,.640,.165),(.465,.530,.190),(.385,.450,.125),(.388,.520,.120)],float)*[1,1,s_];E,_=dob(E,np.zeros((6,3)));E=pon(E);de=Rg(np.array([[np.cos(dobla),.1,np.sin(dobla)]]))[0]
        for i in range(5):
            T=E[[i,(i+1)%5,5]];T=T if np.cross(T[1]-T[0],T[2]-T[0])@de>0 else T[::-1];M.tri(k,T,[(.5,.5)]*3,'oreja');M.tri(k,T[::-1]-de*.004,u(np.array([(.2,.5,0)]*3)),h)
    cn,_=dob(np.array([(.6005,.2335,0)]),np.zeros((1,3)));ex=np.array([np.cos(dobla)*.96,-.28,np.sin(dobla)*.96]);ez=np.array([-np.sin(dobla),0,np.cos(dobla)]);ey=np.cross(ez,ex);t=np.arange(8)*np.pi/4;cara2(k,pon(cn+ex*.004+np.outer(np.cos(t)*.050,ez)+np.outer(np.sin(t)*.044,ey)),'hocico',np.c_[.5+.48*np.cos(t),.5-.48*np.sin(t)],Rg(ex[None])[0])
    t=np.linspace(0,1,6);C=np.c_[-.555-.035*np.sin(t*np.pi),.50+.05*t,.028*np.sin(t*2*np.pi)];i=len(M.EX.get(k,[]));M.tubo(k,pon(C),.008,3,h)
    for j in range(i,len(M.EX[k])): a,b,_,d=M.EX[k][j];M.EX[k][j]=(a,b,u(np.array([(-.45,.45,0)]*3)),d)
def piara(k,lejos=False):
    PI=np.pi
    for y,o in((.935,0),(1.905,1)):
        d=-1 if o else 1
        L=[(.36,-.70,0,0),(.38,.70,0,-.35),(.30,0.,PI,0),(-2.06,-.70,PI,0),(-2.04,.70,PI,.3),(-2.00,.0,0 if o else PI,0),(-.42,-.36*d,-PI/2*d,.55*d),(-.86,.34*d,PI/2*d,-.5),(-1.30,-.34*d,-PI/2*d,-.6)]
        for i,(x,z,g,b) in enumerate(L): chancho(k,x,y,z,g+.05*np.sin(i*2.1+o),b,lejos,.97+.05*np.sin(i*1.7+o*2))
def jaula_cerdos(k,lejos=False):
    g=lambda a:float(my(a));jaula(k,lejos,'tubog',False);x0,x1=XB+.03,XA-.03
    for s in Zs: M.caja(k,(x0,x1),(g(925),g(895)),(s*(ZC-.045),s*(ZC-.02)),'chapa');M.caja(k,(x0,x1),(g(774),g(761)),(s*(ZC-.05),s*(ZC-.018)),'chapa');M.caja(k,(x0,x1),(g(787),g(774)),(s*(ZC-.06),s*(ZC-.03)),'chapaO')
    M.caja(k,(x1-.02,x1),(g(925),g(895)),(-1.0,1.0),'chapa');M.caja(k,(x1-.02,x1),(g(787),g(761)),(-1.0,1.0),'chapaO');M.caja(k,(x0-.02,x0),(g(787),g(761)),(-.97,.97),'chapaO');M.caja(k,(XB+.005,XB+.03),(YP+.13,g(895)),(-.95,.95),'chapa')
    cara2(k,[(x0,.935,-1.02),(x1,.935,-1.02),(x1,.935,1.02),(x0,.935,1.02)],'piso',[(0,0),(1,0),(1,1),(0,1)],(0,1,0));y=1.90;cara2(k,[(x0,y,-1.02),(x1,y,-1.02),(x1,y,1.02),(x0,y,1.02)],'piso',[(0,0),(1,0),(1,1),(0,1)],(0,1,0));cara2(k,[(x0,y-.05,-1.02),(x1,y-.05,-1.02),(x1,y-.05,1.02),(x0,y-.05,1.02)],'chapaO',[(.5,.5)]*4,(0,-1,0));piara(k,lejos)
if FUR:
    def rem(w,h,y_,c=(198,202,207),d=26):  # aluminio con remaches
        q=np.ones((h,w,3))*c*(1+.05*np.cos(np.arange(h)/h*6.28))[:,None,None];yy,xx=np.mgrid[:h,:w];xm=(xx%d)-d/2
        for a in y_: r=np.hypot(xm,yy-a*h);q=np.where((r<2.0)[...,None],q*.80,q);q=np.where((np.hypot(xm+.6,yy-a*h+.6)<1.1)[...,None],q*1.3,q)
        q[0]*=.8;q[-1]*=.72;return q.clip(0,250)
    H_('alu',rem(520,20,(.5,)),.45);q=rem(520,22,(.72,));q[9:11]*=.75;H_('alub',q,.45);H_('alu2',(182,186,191),.45);H_('marco',(206,209,213),.4);H_('gris',(126,130,135),.3);H_('blanco',gr(238,230),.35);q=mancha((234,238,241),64,128,.004,12);H_('panel',q.clip(0,250),.4)
    furgon('body');furgon('far',True)
if GAS:
    H_('tubo',(234,237,240),.4);H_('plat',mancha((122,126,132),16,64,.02),.35);H_('gas',hoja_gas(),.55);y,x=np.mgrid[:96,:176]/16%1-.5;r=np.hypot(x,y);H_('pilaT',np.where((r<.34)[...,None],np.where((r<.26)[...,None],(120,78,24),(240,156,34)),np.where((r<.48)[...,None],np.array((222,142,30)),np.array((58,36,14)))),.35);H_('pila',hoja_lejos(),.4);H_('pilaO',hoja_lejos(.42),.2)
    for k,l in(('body',False),('far',True)): jaula(k,l,'tubo',True);gases(k,l)
if CER:
    CH=dict(np.load(f'{base.W}/chancho.npz'));H_('tubog',(182,186,192),.45);H_('chapa',mancha((196,199,204),24,96,.015),.35);H_('chapaO',(140,144,149),.3);H_('piso',mancha((122,112,98),48,96,.10,4),.1);H_('chancho',CH['im'],.18);H_('oreja',(206,138,130),.12);y,x=np.mgrid[:32,:32]/15.5-1;q=np.ones((32,32,3))*(214,140,132)*(1-.12*(np.hypot(x,y)>.85))[...,None];q[np.hypot((np.abs(x)-.36)/.20,(y+.02)/.30)<1]=(92,46,44);H_('hocico',q,.2)
    for k,l in(('body',False),('far',True)): jaula_cerdos(k,l)
# ---- cuánto detalle lleva cada retazo de la cabina y de qué color va cada punto
VENT=[(157,860),(158.6,865),(162,867.4),(293,824),(300,818),(302,800),(303.6,760),(301,754),(295,751),(213,751.4),(201,754),(191,761),(183,773),(169,804),(161,828),(157,848)]
def dens(pz,c,l):
    az=abs(c[2]);X,Y=c[0],c[1]
    if pz=='far': return .9 if l!=3 else .12
    if pz!='body': return 1. if l in(4,5) and az>.6 else .30
    if l==3: return .10
    if Y<1.02 and az<.86 and l!=0: return .10
    if l==0: return 1.15 if X>2.2 else .12
    if l==1: return .55 if X<1.5 else .10
    return .9
def pinta(p,s,pi):
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);v=s.max(1);mn=s.min(1);gr=s.mean(1,keepdims=True);R,G,B=s.T;n=len(p);g=np.full(n,.12,np.float32);em=np.zeros(n);mk=np.zeros(n,np.float32);lx,ly=PX(X),PY(Y);az=(B>R*1.7)&(B>G*1.3)&(v>46);o=lin(np.clip(gr*.85+s*.05,6,225))
    vid=~az&((dist(np.c_[lx,ly],VENT)>-.6)&(A>.55)&(np.abs(NZ)>.3)|(pi!=1)&(v<80)&(Y>1.37)&(X>1.9)&(NX>.12)&(dist(np.c_[lx,ly],[(a*.97+229*.03,b*.97+850*.03) for a,b in PUERTAS])<0)|(NX<-.4)&(X<1.35)&(Y>1.5)&(A<.45)&(v<80))
    k=np.nonzero(az&~vid)[0];me=media(p,v,k);r=np.clip((v[k]+3)/(me+3),.12,1.05);r=np.where(r>.88,1,r/.88);o[k]=lin(GRIS)*np.power(r,1.5)[:,None];g[k]=.85;mk[k]=1
    o[vid]=lin(np.array((31,37,43)))*(1+.5*np.clip((Y[vid]-1.6)*2,-.4,.6))[:,None];g[vid]=1
    cr=~az&~vid&(v>82)&(X>2.35);o[cr]=lin(np.clip(gr[cr]*1.06,40,232));g[cr]=.75                                  # la parrilla plateada y los neblineros
    am=~az&(pi==1)&(Y<.80)&(v>70);o[am]=lin(np.array((30.,31,33)));return o,g,mk,em
from partes import PUERTA as PUERTAS
M.reserva(1500);print('mano',{k:len(v) for k,v in M.EX.items()})
M.hornea(dens,pinta,(900,860,820,780,740,700,660,620,580,540,500,460,420,380,340),.34)
M.guarda(OUT,dict(negra=True,luces=1,wheel=dict(r=RY,pos=[R_((x,RY,s*z)) for x,z in zip((XF,XT),ZR) for s in Zs]),doors=[dict(side=s,hinge=R_((M.LIN[:,0].max(),.9,s*.96))) for s in Zs]),PINT)
