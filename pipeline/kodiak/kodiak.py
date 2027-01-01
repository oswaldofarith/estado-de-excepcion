# 3) Las tres Chevrolet Kodiak: la camioneta 4x4 restaurada, la volqueta vieja y el tanquero medio oxidado. De Tripo salen la cabina y el platón; a
# mano, la parrilla, los faros, los espejos, las ruedas, el chasis de los camiones, el balde, el tanque y lo demás, con las medidas de la lámina.
# uso: W=<carpeta de trabajo> python3 kodiak.py <camioneta|volqueta|tanquero> <salida>
import sys,json,numpy as np
from comun import *
from base import mx,my,MF,px as PX,py as PY
CUAL,OUT=sys.argv[1:3];CAM=CUAL=='camioneta';VOL=CUAL=='volqueta';TAN=CUAL=='tanquero'
D=dict(np.load(f'{base.W}/p.npz'))
if not CAM:
    for a,b in(('body','cab'),('far','cabfar')): D[a+'V'],D[a+'F']=D[b+'V'],D[b+'F']
M=Modelo('camioneta',D);M.ID='m_chevrolet_kodiak_'+('4x4' if CAM else CUAL);rng=np.random.default_rng(3);RY=.5;XF,XT=M.c['XF'],M.c['XT']
I=lambda n:np.asarray(Image.open(f'{base.W}/{n}.png').convert('RGB')).astype(np.float32)
fz=lambda p:(307.5-p)*MF;fy=lambda p:(590-p)*MF;az_=lambda p:(p-302)*MF                                          # frente: z, alto; atrás: z
PINT=dict(camioneta=(38,100,202),volqueta=(74,116,172),tanquero=(206,200,182))[CUAL]
# ---- mosaicos
gr=lambda a,b,n=24:np.repeat(np.linspace(a,b,n)[:,None,None],n,1)*np.ones(3)
def mancha(c,h,w,am,es=6):
    from scipy.ndimage import gaussian_filter as gf
    a=gf(rng.normal(size=(h,w)),es);a/=a.std();b=gf(rng.normal(size=(h,w)),1.2);b/=b.std();return np.array(c,float)*(1+am*a+am*.5*b)[...,None]
M.hoja('cromo',gr(226,122) if CAM else gr(178,112),.75 if CAM else .35);M.hoja('negro',(15,15,16),.12);M.hoja('chasis',mancha((33,32,31),48,96,.10) if not CAM else (26,26,27),.10);M.hoja('espejo',np.linspace((176,190,202),(120,134,146),24)[:,None]*np.ones((1,24,1)),1);M.hoja('concha',gr(206,160) if CAM else gr(178,140),.55)
M.hoja('ambar',(240,140,34),.8,0,.55);M.hoja('rojoluz',(196,28,24),.8,0,.55)
q=np.full((48,64,3),232.);yy,xx=np.mgrid[:48,:64];bo=(yy<4)|(yy>43)|(xx<4)|(xx>59);q[bo]=(96,98,102);q[((yy>15)&(yy<33)&(xx>20)&(xx<44))]=250
for cy,cx in((11,13),(11,51),(37,13),(37,51)): q[np.hypot(yy-cy,xx-cx)<6.5]=212
q[~bo]*=.93+.07*((xx[~bo]//4)%2)[:,None];M.hoja('faro',q,.9)
q=np.full((40,40,3),(198.,26,22));q[:3]=q[-3:]=(110,12,10);q[:,:3]=q[:,-3:]=(110,12,10);q[3:-3:4]*=.86;M.hoja('cola',q,.8)
q=np.full((48,48,3),26.)
if CAM:                                                                                                          # huella de tacos
    q[:]=13
    for i,(a,b) in enumerate(((2,13),(15,23),(25,33),(35,46))): o=(i%2)*12;[q.__setitem__((slice(max(0,j+o),max(0,j+o+17)),slice(a,b)),33) for j in(-24,0,24,48)]
else: q[::8]=15;q[:,6::9]=14;q[:,7::9]=14
M.hoja('huella',np.transpose(q,(1,0,2)),.05);M.hoja('hule',(24,24,25),.05)
if CAM: M.cara('aroD',XF,(.82,1.32),.5,RY,240);M.cara('aroT',XT,(.80,1.32),.5,RY,240)
else:
    for n,k in(('aroD','aro1'),('aroT','aro2')):
        q=I(f'{k}-{CUAL}');h=240;y,x=np.mgrid[:h,:h]+.5;r=np.hypot(x-h/2,y-h/2)/(h/2)*102/99.5;f=q.copy();m=(r>.60)|(q.min(2)>200);g=np.full(h,40.)
        for i in range(55,110): k_=(np.abs(r*100-i)<1.2)&(q.max(2)<120);g[i]=np.median(q[k_].mean(1)) if k_.sum()>20 else g[i-1]
        f[m]=np.interp(r[m]*100,np.arange(h),g)[:,None]*(.96+.08*rng.random((m.sum(),1)));M.hoja(n,f,np.where((r<.56)&(q.mean(2)>70),.30,.06))
if not CAM:
    M.hoja('tanques',I('tanques-'+CUAL),.22);im=np.repeat(np.repeat(mancha((118,122,120),12,40,.10,2),2,0),2,1);M.hoja('galv',im,.3)
if VOL:
    M.hoja('lado',I('v-lado'),.14);M.hoja('visera',np.where((I('v-visera')[...,2]>120)[...,None]|(I('v-visera')[...,2]>I('v-visera')[...,0])[...,None],(176,136,62),I('v-visera')),.14);M.hoja('atras',I('v-atras'),.14);M.hoja('dentro',I('v-dentro'),.10);M.hoja('faldon',I('v-faldon'),.06)
    q=mancha((128,104,66),96,160,.10,7);r=mancha((112,78,50),96,160,.10,4);k=np.clip((mancha((1,),96,160,.5,5)-1.1)*1.2,0,.6);M.hoja('piso',q*(1-k)+r*k,.14);M.hoja('ocre',mancha((172,132,60),24,48,.05,4),.14)
if TAN:
    M.hoja('tanque',I('t-tanque'),.24);M.hoja('tapa',I('t-tapa'),.24);M.hoja('falda',I('t-falda'),.18);M.hoja('faldon',I('t-faldon'),.06);M.hoja('riel',I('t-riel'),.2);M.hoja('tapon',I('t-tapon'),.25);M.hoja('celeste',mancha((112,140,150),32,64,.06,5),.22);M.hoja('gris',mancha((128,128,124),24,96,.09,4),.3)
# ---- herramientas
Zs=(1,-1);R_=lambda v:[round(float(a),4) for a in v]
def cara2(k,p,h,uv,hacia,dos=False):  # un polígono plano convexo con sus uv, mirando hacia donde se le diga
    p=np.asarray(p,float);uv=np.asarray(uv,float);n=sum(np.cross(p[i]-p[0],p[i+1]-p[0]) for i in range(1,len(p)-1));s=n@np.asarray(hacia,float)>0
    for a in abanico(p):
        a=list(a)
        b=a if s else a[::-1];M.tri(k,p[b],uv[b],h)
        if dos: b=a[::-1] if s else a;M.tri(k,p[b],uv[b],h)
EJ={'z':lambda a,b,c:(a,b,c),'x':lambda a,b,c:(c,b,a)}
def prisma(k,pol,eje,c0,c1,h,f=None,sin='',lad=None):  # polígono en (x,y) o (z,y) estirado a lo largo del otro eje; f: punto -> uv
    pol=np.asarray(pol,float);f=f or (lambda a,b:(.5,.5));E=EJ[eje];cen=pol.mean(0);uv=[f(*p) for p in pol];c0,c1=sorted((c0,c1));d=lambda s:E(0,0,s)
    if '+' not in sin: cara2(k,[E(a,b,c1) for a,b in pol],h,uv,d(1))
    if '-' not in sin: cara2(k,[E(a,b,c0) for a,b in pol],h,uv,d(-1))
    for i in range(len(pol)):
        a,b=pol[i],pol[(i+1)%len(pol)];m=(a+b)/2-cen;n=np.array([b[1]-a[1],a[0]-b[0]]);n=n if n@m>0 else -n
        if 'y' in sin and n[1]<-.9*np.hypot(*n): continue
        a2,b2=a+(cen-a)*.04,b+(cen-b)*.04;cara2(k,[E(*a,c0),E(*b,c0),E(*b,c1),E(*a,c1)],lad or h,[f(*a),f(*b),f(*b2),f(*a2)],E(n[0],n[1],0))
rec=lambda a,b,c,d:[(a,c),(b,c),(b,d),(a,d)]
TB=D['bodyV'][D['bodyF']];TP=np.concatenate([TB,D['doorRV'][D['doorRF']],D['doorLV'][D['doorLF']]])
# ---- por dentro de la cabina, para cuando se abre una puerta
M.cabina(((.40,.95),(1.02,1.27)),((.28,.46),(1.24,1.86)),((1.22,1.46),(1.42,1.72)),(1.10,1.70,-.42),[.895,1.15,1.42,1.62,1.79,1.95,2.15,2.345],.78)
# ---- la parrilla con sus cuatro faros: marco cromado, varillas y fondo negro
XG=lambda z:2.779-.058*abs(z)
def barra(k,z0,z1,y0,y1,h,sale=0.,pr=.05,v=(0,1)):  # z0>z1 en la lámina, de izquierda a derecha visto de frente
    a,b=max(z0,z1),min(z0,z1);cs=[a]+([0.] if a>.05 and b<-.05 else [])+[b]
    for a,b in zip(cs,cs[1:]):
        F_=[np.array((XG(a)+sale,y0,a)),np.array((XG(b)+sale,y0,b)),np.array((XG(b)+sale,y1,b)),np.array((XG(a)+sale,y1,a))];U=[(0,v[1]),(1,v[1]),(1,v[0]),(0,v[0])];cara2(k,F_,h,U,(1,0,0))
        if pr:
            Gp=[p-[pr,0,0] for p in F_];cara2(k,[F_[0],F_[1],Gp[1],Gp[0]],h,[(0,.9),(1,.9),(1,1),(0,1)],(0,-1,0));cara2(k,[F_[3],F_[2],Gp[2],Gp[3]],h,[(0,.1),(1,.1),(1,0),(0,0)],(0,1,0))
    if pr:
        for z,s in((z0,1),(z1,-1)):
            z=max(z0,z1) if s>0 else min(z0,z1);cara2(k,[(XG(z)+sale,y0,z),(XG(z)+sale,y1,z),(XG(z)+sale-pr,y1,z),(XG(z)+sale-pr,y0,z)],h,[(.5,.8),(.5,.2),(.5,.2),(.5,.8)],(0,0,s))
def parrilla(k,lejos=False):
    y=lambda p:fy(p);z=lambda p:fz(p);P=0 if lejos else .05
    barra(k,z(119),z(496),y(338),y(246),'negro',-.055,0)
    barra(k,z(120),z(495),y(253),y(247),'cromo',0,P);barra(k,z(120),z(495),y(337),y(330),'cromo',0,P);barra(k,z(178),z(437),y(299.5),y(285.5),'cromo',0,P)
    for s in(0,1):
        e=lambda a,b:(z(a),z(b)) if not s else (z(615-b),z(615-a))
        barra(k,*e(120,128),y(330),y(253),'cromo',0,P);barra(k,*e(176,183.5),y(330),y(253),'cromo',0,P);barra(k,*e(128,176),y(297),y(289),'cromo',0,P)
        for a,b in((288,254),(329,298)):
            barra(k,*e(128,176),y(a),y(b),'concha',-.045,0);barra('far' if lejos else 'head',*e(131,173),y(a-2.5),y(b+2.5),'faro',-.022,0)
    if lejos:
        for c in(263,274.5,308,319.5): barra(k,z(183),z(432),y(c+1),y(c-1),'cromo',-.01,0)
        return
    for c in(263.5,274.5,308.5,319.5): barra(k,z(183),z(432),y(c+1.1),y(c-1.1),'cromo',-.008,.022)
    for c in(213,244,275.5,307.5,341,372.5,403):
        for a,b in((285.5,253),(330,299.5)): an=1.7 if c==307.5 else 1.0;barra(k,z(c-an),z(c+an),y(a),y(b),'cromo',-.004,.022)
parrilla('body')
# ---- espejos altos de dos brazos, luces del techo, luces del guardafango, plumas y el riel de la puerta
def espejos(k,lejos=False):
    for s in Zs:
        z0,z1=s*1.165,s*1.352;M.caja(k,(.945,1.03),(1.852,2.308),(z0,z1),'cromo','x');a,b=sorted((z0,z1));cara2(k,[(.944,1.852,a),(.944,1.852,b),(.944,2.308,b),(.944,2.308,a)],'cromo',[(0,1),(1,1),(1,0),(0,0)],(-1,0,0));cara2(k,[(.941,1.875,a+.02),(.941,1.875,b-.02),(.941,2.285,b-.02),(.941,2.285,a+.02)],'espejo',[(0,1),(1,1),(1,0),(0,0)],(-1,0,0))
        if lejos: cara2(k,[(.985,2.30,s*.80),(.985,2.325,s*1.34),(.985,2.30,s*1.34),(.985,2.27,s*.80)],'cromo',[(.5,.5)]*4,(-1,0,0),True);cara2(k,[(1.09,1.56,s*1.0),(.985,1.85,s*1.25),(.985,1.83,s*1.26),(1.05,1.54,s*1.0)],'cromo',[(.5,.5)]*4,(0,0,s),True);continue
        zi=lambda y:M.piel(y)-.012
        M.tubo(k,[(1.0,2.285,s*(zi(2.285))),(.99,2.335,s*(zi(2.30)+.05)),(.985,2.33,s*1.33),(.985,2.29,s*1.366),(.985,1.87,s*1.366),(.985,1.83,s*1.33),(.985,1.822,s*1.19)],.011,5,'cromo')
        pa=(1.085,1.80,s*1.10);M.tubo(k,[(.985,1.826,s*1.24),pa],.011,4,'cromo');M.tubo(k,[pa,(1.222,1.56,s*zi(1.56)),(.952,1.555,s*zi(1.555)),pa],.011,5,'cromo')
espejos('body')
def extras(k,lejos=False):
    for p in(170,271,307.5,344,445):
        z=fz(p);x=.965-.10*abs(z)**2;y=float(rayo(TP,1,[(x,z)],1)[0])
        if lejos: M.caja(k,(x-.045,x+.045),(y-.01,y+.042),(z-.05,z+.05),'ambar','y')
        else: prisma(k,[(x-.055,y-.012),(x+.065,y-.02),(x+.045,y+.03),(x+.01,y+.045),(x-.03,y+.04)],'z',z-.052,z+.052,'ambar',sin='y')
    for s in Zs: M.caja(k,(2.562,2.632),(1.285,1.405),(s*1.0,s*1.165),'ambar','z' if s>0 else 'Z')
extras('body')
for s in Zs:
    pts=[(377,117),(378.5,107),(383,99),(392,92.5),(405,88.5),(425,86.5),(446,86),(500,86.5),(514,89.5),(524,97),(530.5,110),(534.5,135),(537.5,165),(539.5,195)];z=rayo(np.concatenate([TP]),2,[(mx(a),my(b)) for a,b in pts],s);u=np.arange(len(z));z=np.maximum(s*z,np.polyval(np.polyfit(u,s*z,4),u))*s;M.tubo('body',[(mx(a),my(b),float(w)+s*.014) for (a,b),w in zip(pts,z)],.010,4,'cromo')
for a in(((162,181),(228,178.5),(275,198)),((314,181),(380,178.5),(438,202))):
    q=np.array([(fy(y),fz(x)) for x,y in a]);x=rayo(TB,0,q,1);x=np.where(x>0,x,np.median(x));M.tubo('body',[(float(w)+.02,y,z) for w,(y,z) in zip(x,q)],(.008,.008,.011),3,'negro')
# ---- ruedas al torno. (r, z) desde el centro de cada juego
def uvc(r,a): return .5+r/RY/2*np.cos(a),.5-r/RY/2*np.sin(a)
ZW=(1.075,1.075) if CAM else (1.074,.930)
def llanta(k,n,atras,x=0,y=0,z=0,sg=1,lej=False):
    h='aroT' if atras else 'aroD';dob=atras and not CAM;b=.32 if CAM else .305;o=b/2 if not dob else .296
    if atras: per=[(.0,o-.10),(.075,o-.10),(.085,o-.19),(.17,o-.19),(.215,o-.17),(.245,o-.04),(.285,o-.012)]
    else: per=[(.0,o+.10),(.06,o+.10),(.075,o+.055),(.155,o+.05),(.235,o-.03),(.25,o-.045),(.285,o-.012)]
    if lej: per=[(.0,o-.10),(.24,o-.05),(.285,o-.012)] if atras else [(.0,o+.08),(.16,o+.04),(.285,o-.012)]
    per+=[(.37,o),(.455,o-.012),(.487,o-.035)];te=.05
    per+=[(RY,o-te,'huella'),(RY,o-b+te,'huella'),(.475,o-b+.01,'hule')]
    if dob: per+=([(.30,o-b,'hule'),(.30,-o+b,'hule')] if not lej else [])+[(.475,-o+b-.01,'hule'),(RY,-o+b-te,'huella'),(RY,-o+te,'huella'),(.475,-o+.01,'hule')]
    f=-o if dob else o-b;per+=[(.29,f,'hule'),(.0,f+.06,'hule')]
    i=len(M.EX.get(k,[]));M.torno(k,per,n,h,(0,0,0),'z',uvc)
    for j in range(i,len(M.EX[k])):
        p,nn,uv,hh=M.EX[k][j]
        if sg<0: p=(p*[1,1,-1])[::-1];nn=(nn*[1,1,-1])[::-1];uv=uv[::-1]
        M.EX[k][j]=(p+[x,y,z],nn,uv,hh)
    if not lej:                                                                                                    # las tuercas
        rr,zt=(.118,o+.05) if not atras else (.128,o-.19)
        for j in range(8 if CAM or atras else 10):
            a=(j+.5)*2*np.pi/(8 if CAM or atras else 10);cx,cy=rr*np.cos(a),rr*np.sin(a);t=np.arange(5)*2*np.pi/5;P_=[(cx+.016*np.cos(u),cy+.016*np.sin(u)) for u in t];cara2(k,[(*p,zt+.026) for p in P_],'concha',[(.5,.3)]*5,(0,0,1))
            for u in range(5): A,B=P_[u],P_[(u+1)%5];cara2(k,[(*A,zt-.01),(*B,zt-.01),(*B,zt+.026),(*A,zt+.026)],'concha',[(.5,.8)]*4,(A[0]+B[0]-2*cx,A[1]+B[1]-2*cy,0))
llanta('wheel',24,False);llanta('wheelR',22,True)
for s in Zs: llanta('far',10,False,XF,RY,s*ZW[0],s,True);llanta('far',10,True,XT,RY,s*ZW[1],s,True)
# ---- luces de atrás de la camioneta
def farol(k,x,y,z,ry,rz,h,s=-1): cara2(k,[(x,y-ry,z-rz),(x,y-ry,z+rz),(x,y+ry,z+rz),(x,y+ry,z-rz)],h,[(0,1),(1,1),(1,0),(0,0)],(s,0,0))
if CAM:
    for s in Zs:
        y,z=1.235,s*1.072;x=float(np.median(rayo(TB,0,[(y+a,z+b) for a in(-.07,0,.07) for b in(-.04,0,.04)],-1)))-.006;print('farol',x);farol('tail',x,y,z,.098,.080,'cola');farol('far',x-.02,y,z,.098,.080,'cola')
# ---- el chasis de los camiones
def chasis(k,lejos=False):
    XA=mx(1040) if VOL else mx(1110)
    for s in Zs: M.caja(k,(XA,1.62),(.745,.975),(s*.33,s*.42),'chasis','' if not lejos else 'xXyY')
    if lejos: M.caja(k,(XT-.05,XT+.05),(.42,.58),(-.66,.66),'chasis','zZ');return
    for x in(1.1,.2,-.65,XT-.45,XA+.05): M.caja(k,(x-.04,x+.04),(.76,.95),(-.33,.33),'chasis','zZ')
    M.caja(k,(.35,1.5),(.50,.82),(-.20,.24),'chasis');M.tubo(k,[(.35,.66,0),(-.35,.62,0),(XT+.25,.50,0)],.045,6,'chasis');M.torno(k,[(.0,-.21),(.10,-.20),(.18,-.09),(.19,.05),(.11,.18),(.0,.2)][::-1],10,'chasis',(XT,RY-.02,0),'x')
    M.tubo(k,[(XT,RY,-.68),(XT,RY,.68)],.062,8,'chasis')
    for s in Zs:                                                                                                   # las hojas de resorte
        for i,l in enumerate((.62,.50,.38,.26)): y=.60-i*.022;prisma(k,[(XT-l,y+.10*(l/.62)**2),(XT,y-.01),(XT+l,y+.10*(l/.62)**2),(XT+l,y+.018+.10*(l/.62)**2),(XT,y+.008),(XT-l,y+.018+.10*(l/.62)**2)],'z',s*.50,s*.57,'chasis',sin='y')
        for dx in(-.05,.05): M.caja(k,(XT+dx-.01,XT+dx+.01),(.40,.66),(s*.485,s*.585),'chasis','Y')
def tanques(k,lejos=False):                                                                                        # tanque de diésel a cada lado, bajo la puerta
    x0,x1=mx(559),mx(346);y0,y1=my(477),my(398);f=lambda x,y:(np.clip((x1-x)/(x1-x0),0,1),np.clip((y1-y)/(y1-y0),.05,.93));r=.05
    for s in Zs:
        P_=[(-1,y0+r),(-1,y1-r),(-1+.3,y1),(1-.3,y1),(1,y1-r),(1,y0+r),(1-.3,y0),(-1+.3,y0)];zc,zr=.865,.215;pol=[(zc*1+zr*a,b) for a,b in P_];E=lambda a,b,x:(x,b,s*a)
        for i in range(8):
            a,b=pol[i],pol[(i+1)%8];n=np.array([b[1]-a[1],a[0]-b[0]]);m=np.array([(a[0]+b[0])/2-zc,(a[1]+b[1])/2-(y0+y1)/2]);n=n if n@m>0 else -n;cara2(k,[E(*a,x0),E(*b,x0),E(*b,x1),E(*a,x1)],'tanques',[f(x0,a[1]),f(x0,b[1]),f(x1,b[1]),f(x1,a[1])],(0,n[1],s*n[0]))
        for x,d in((x0,-1),(x1,1)): cara2(k,[E(*p,x) for p in pol],'tanques',[(.03+.2*(p[0]-.65)/.43,f(x,p[1])[1]) for p in pol],(d,0,0))
        if lejos: continue
        for p in(394,514): M.caja(k,(mx(p)-.03,mx(p)+.03),(y0-.03,y1+.012),(s*.64,s*1.092),'chasis','z' if s>0 else 'Z')
        M.torno(k,[(.0,.05),(.034,.05),(.036,-.01)],8,'galv',(mx(538),y1+.01,s*.93),'y')
        M.caja(k,(.5,.9),(.80,.86),(s*.42,s*.75),'chasis')
def trasera_cabina(k):                                                                                            # la espalda de la cabina, que en la camioneta tapa el platón
    x=.092;y=[.815,.90,1.30,1.50,1.80];w=[.93,.985,1.01,.985,.90];P_=[(w[i],y[i]) for i in range(5)]
    for i in range(4): cara2(k,[(x,y[i],-w[i]),(x,y[i],w[i]),(x,y[i+1],w[i+1]),(x,y[i+1],-w[i+1])],'chapa',[(.02,1-i/4),(.98,1-i/4),(.98,.75-i/4),(.02,.75-i/4)],(-1,0,0))
    cara2(k,[(x,.815,-.9),(x,.815,.9),(1.25,.815,.9),(1.25,.815,-.9)],'negro',[(.5,.5)]*4,(0,-1,0))
if not CAM:
    q=mancha(PINT,48,96,.03,6)
    if TAN: k=np.clip(mancha((1,),48,96,.5,4)-1.35+np.linspace(-.3,.55,48)[:,None,None],0,.8);q=q*(1-k)+np.array((122,74,46.))*k
    M.hoja('chapa',lin(q).clip(0,None)**(1/2.2)*255 if False else q,.25)
    for k,l in(('body',False),('far',True)): chasis(k,l);tanques(k,l);trasera_cabina(k)
# ---- el balde de la volqueta
def balde(k,lejos=False):
    X0,X1=589,1118;Y0,Y1=161,355;f=lambda x,y:(np.clip((PX(x)-X0)/(X1-X0),.004,.996),np.clip((PY(y)-Y0)/(Y1-Y0),.006,.994));Z=1.10;ZR=1.155;ZP=1.212
    x0,x1=mx(1066),mx(590);yb,yt=my(333),my(162)
    for s in Zs:
        h=lambda a,b,c,d,z:prisma(k,rec(mx(b),mx(a),my(d),my(c)),'z',s*(Z-.01),s*z,'lado',f,sin='-' if s>0 else '+')
        cara2(k,[(x0,yb,s*Z),(x1,yb,s*Z),(x1,yt,s*Z),(x0,yt,s*Z)],'lado',[f(x0,yb),f(x1,yb),f(x1,yt),f(x0,yt)],(0,0,s))
        if not lejos:
            h(590,1066,162,178,ZR);h(590,1066,312,333,ZR)
            for a,b in((699,721),(823,845),(947,970)): h(a,b,178,314,ZR-.008)
        prisma(k,[(mx(1066),my(333)),(mx(1090),my(345)),(mx(1099),my(354)),(mx(1117),my(354)),(mx(1117),my(152)),(mx(1085),my(135)),(mx(1066),my(135))],'z',s*(Z-.06),s*ZP,'lado',lambda x,y:f(x,min(y,my(165))),lad='ocre')
        zi=s*(Z-.05);cara2(k,[(x0-.2,yb+.16,zi),(x1-.05,yb+.16,zi),(x1-.05,yt,zi),(x0-.2,yt,zi)],'dentro',[(0,1),(1,1),(1,0),(0,0)],(0,0,-s))       # por dentro
        cara2(k,[(x0,yt+.002,s*ZR),(x1,yt+.002,s*ZR),(x1,yt+.002,zi),(x0,yt+.002,zi)],'lado',[f(x0,yt-.02),f(x1,yt-.02),f(x1,yt-.06),f(x0,yt-.06)],(0,1,0))
        prisma(k,[(mx(636),my(161)),(mx(590),my(161)),(mx(590),my(131)),(mx(618),my(131))],'z',s*(Z-.06),s*(Z+.03),'visera',lambda x,y:(np.clip((PX(x)-488)/149,0,.98),.84),lad='ocre')
        for p,c,h_ in((609,287,'ambar'),(1092,321,'rojoluz')): M.torno(k,[(.0,.022),(.034,.022),(.046,.0)],6 if lejos else 10,h_,(0,0,0),'z') if False else redondez(k,mx(p),my(c),s*(ZP+.006 if p>1000 else Z+.006),.044,h_,s,6 if lejos else 10)
        if not lejos:
            M.tubo(k,[(mx(594),my(241),s*(Z+.06)),(mx(697),my(241),s*(Z+.06))],.011,5,'ocre');M.tubo(k,[(mx(638),my(333),s*(Z-.02)),(mx(638),my(378),s*(Z-.02)),(mx(690),my(378),s*(Z-.02)),(mx(690),my(333),s*(Z-.02))],.018,5,'ocre')
    # la compuerta y el marco de atrás
    g=lambda z,y:(np.clip((302+z/MF-45)/512,.004,.996),np.clip((590-y/MF-160)/212,.006,.994));xa=mx(1112);esc=(my(162)-my(333))/((342-162)*MF);yy=lambda p:my(162)-(p-162)*MF*esc;gy=lambda z,y:g(z,fy(162+(my(162)-y)/MF/esc))
    zc=lambda p:az_(p);cara2(k,[(xa+.03,yy(330),zc(78)),(xa+.03,yy(330),zc(526)),(xa+.03,yt,zc(526)),(xa+.03,yt,zc(78))],'atras',[gy(zc(78),yy(330)),gy(zc(526),yy(330)),gy(zc(526),yt),gy(zc(78),yt)],(-1,0,0))
    t=lambda a,b,c,d,pr=.03:prisma(k,[(zc(a),yy(d)),(zc(b),yy(d)),(zc(b),yy(c)),(zc(a),yy(c))],'x',xa+.04,xa+.03-pr,'atras',gy,sin='+',lad='ocre')
    t(72,534,162,184);t(72,534,322,342)
    if not lejos:
        for a,b in((72,92),(214,240),(366,392),(514,534)): t(a,b,184,324)
    prisma(k,[(-1.21,my(354)),(1.21,my(354)),(1.21,yy(342)),(-1.21,yy(342))],'x',xa+.1,xa-.005,'atras',lambda z,y:g(z,fy(345+24*(yy(342)-y)/(yy(342)-my(354)))))
    cara2(k,[(x0-.2,yb+.16,-Z+.05),(x1-.05,yb+.16,-Z+.05),(x1-.05,yb+.16,Z-.05),(x0-.2,yb+.16,Z-.05)],'piso',[(0,0),(1,0),(1,1),(0,1)],(0,1,0));cara2(k,[(x0,yb,-Z),(x1,yb,-Z),(x1,yb,Z),(x0,yb,Z)],'chasis',[(0,0),(1,0),(1,1),(0,1)],(0,-1,0))
    cara2(k,[(xa+.05,yb+.16,-Z+.05),(xa+.05,yb+.16,Z-.05),(xa+.05,yt,Z-.05),(xa+.05,yt,-Z+.05)],'dentro',[(0,1),(1,1),(1,0),(0,0)],(1,0,0));cara2(k,[(xa+.05,yt,-Z),(xa+.05,yt,Z),(xa,yt,Z),(xa,yt,-Z)],'atras',[(.05,.04),(.95,.04),(.95,.01),(.05,.01)],(0,1,0))
    # la cabecera y la visera que tapa la cabina
    ZV=1.045;cara2(k,[(x1,yb,-Z),(x1,yb,Z),(x1,my(131),Z),(x1,my(131),-Z)],'dentro',[(0,1),(1,1),(1,0),(0,0)],(1,0,0));v=lambda x,y:(np.clip((PX(x)-488)/149,.01,.99),np.clip((PY(y)-28)/133,.01,.99))
    a=[(mx(c),my(d)) for c,d in((487.5,28),(487.5,48),(567,67.5),(588,161))];b=[(mx(c),my(d)) for c,d in((487.5,28),(594.7,31),(601,37),(636,161))]      # de abajo y de arriba
    for s in Zs: z=s*ZV;[cara2(k,[(*p,z) for p in q],'visera',[v(*p) for p in q],(0,0,s)) for q in([a[0],a[1],a[2],b[1]],[b[1],a[2],b[2]],[a[2],a[3],b[3],b[2]])];[cara2(k,[(*p,s*(ZV-.05)) for p in q],'visera',[v(*p) for p in q],(0,0,-s)) for q in([a[0],a[1],a[2],b[1]],[b[1],a[2],b[2]],[a[2],a[3],b[3],b[2]])]
    u=lambda p,q,h_,n,o=(0,0),vv=(1,0):cara2(k,[(p[0]+o[0],p[1]+o[1],-ZV),(p[0]+o[0],p[1]+o[1],ZV),(q[0]+o[0],q[1]+o[1],ZV),(q[0]+o[0],q[1]+o[1],-ZV)],h_,[(0,vv[0]),(1,vv[0]),(1,vv[1]),(0,vv[1])],n)
    u(a[0],b[1],'dentro',(0,1,0),vv=(.1,.8));u(b[1],b[2],'dentro',(-1,1,0),vv=(.8,.9));u(a[1],a[0],'ocre',(1,0,0));u(a[1],a[2],'ocre',(0,-1,0))
    # la pared inclinada, delgada, entre las dos costillas
    u(b[3],b[2],'dentro',(-1,.3,0));cara2(k,[(b[3][0],yb+.16,-Z+.05),(b[3][0],yb+.16,Z-.05),(b[3][0],b[3][1],Z-.05),(b[3][0],b[3][1],-Z+.05)],'dentro',[(0,1),(1,1),(1,.2),(0,.2)],(-1,0,0));cara2(k,[(b[3][0],b[3][1],-Z),(b[3][0],b[3][1],Z),(x1,b[3][1],Z),(x1,b[3][1],-Z)],'ocre',[(0,0),(1,0),(1,1),(0,1)],(0,1,0));u(a[3],a[2],'ocre',(1,-.3,0))
    if lejos: M.caja(k,(mx(1040),x1),(my(367),yb),(-.42,.42),'chasis','Y')
    else:
        M.caja(k,(mx(1040),x1-.02),(my(367),yb),(-.42,.42),'chasis','Y')
        for s in Zs:
            M.caja(k,(mx(1100),mx(1131)),(my(172),my(128)),(s*.99,s*1.06),'ocre');M.caja(k,(mx(1113),mx(1135)),(my(200),my(189)),(s*1.06,s*1.13),'ocre');M.caja(k,(mx(1117),mx(1134)),(my(328),my(280)),(s*1.0,s*1.05),'ocre')
            M.tubo(k,[(xa-.02,fy(296)-.0,s*.95),(xa-.045,fy(296),s*.95),(xa-.045,fy(296),s*.80)],.012,4,'ocre')
        M.caja(k,(mx(1040),mx(1066)),(my(455),my(362)),(-.45,.45),'chasis');t=np.arange(9)*2*np.pi/9;M.tubo(k,[(mx(1085)+.045*np.cos(a_),my(440)+.045*np.sin(a_),0) for a_ in t],.018,5,'galv',cierra=True);M.caja(k,(mx(1077),mx(1064)),(my(447),my(433)),(-.03,.03),'galv')
    for s in Zs:
        farol('tail' if not lejos else k,mx(1118)-.006,1.63,s*1.158,.088,.034,'cola');z0,z1=sorted((s*.63,s*1.2))
        cara2(k,[(mx(1028),my(503),z0),(mx(1028),my(503),z1),(mx(1028),my(352),z1),(mx(1028),my(352),z0)],'faldon',[(0,1),(1,1),(1,0),(0,0)],(-1,0,0),True);M.caja(k,(mx(1032),mx(1022)),(my(360),my(340)),(z0,z1),'chasis')
def redondez(k,x,y,z,r,h,s,n):
    t=(np.arange(n)+.5)*2*np.pi/n;P_=[(x+r*np.cos(a),y+r*np.sin(a),z) for a in t];C=[(x+r*.7*np.cos(a),y+r*.7*np.sin(a),z+s*.014) for a in t];cara2(k,C,h,[(.5,.5)]*n,(0,0,s))
    for i in range(n): j=(i+1)%n;cara2(k,[P_[i],P_[j],C[j],C[i]],h,[(.5,.5)]*4,(np.cos(t[i])*.3,np.sin(t[i])*.3,s))
if VOL: balde('body');balde('far',True)
# ---- el tanque del tanquero
def cisterna(k,lejos=False):
    n=14 if lejos else 30;yc,ry,rz=1.725,.672,1.065;t=np.pi/2-np.arange(n+1)*2*np.pi/n;S=lambda x,e,a:np.array((x,yc+ry*e*np.sin(a),rz*e*np.cos(a)));x0,x1=mx(1073),mx(605)
    N_=lambda a,nx=0.:normaliza(np.array((nx,np.sin(a)/ry,np.cos(a)/rz))*np.array((1,ry,ry)));va=lambda a:(90-np.degrees(np.arcsin(np.clip(np.sin(a),-1,1))))/180
    for i in range(n):
        a,b=t[i],t[i+1];va0,vb=va(a),va(b);P_=[S(x1,1,a),S(x0,1,a),S(x0,1,b),S(x1,1,b)];U=[(0,va0),(1,va0),(1,vb),(0,vb)];NN=[N_(a),N_(a),N_(b),N_(b)]
        for q in((0,1,2),(0,2,3)):
            q=list(q);q=q if np.cross(P_[q[1]]-P_[q[0]],P_[q[2]]-P_[q[0]])@NN[0]>0 else q[::-1];M.tri(k,[P_[j] for j in q],[U[j] for j in q],'tanque',[NN[j] for j in q])
        for x,d in((x0,-1),(x1,1)):                                                                              # los fondos abombados
            an=[(1,0,.12),(.93,.055,.55),(.72,.105,.9),(.40,.135,1.),(0,.145,1.)] if not lejos else [(1,0,.3),(.72,.10,.9),(0,.145,1.)]
            for (e0,h0,_),(e1,h1,_1) in zip(an,an[1:]):
                q=[S(x+d*h0,e0,a),S(x+d*h0,e0,b),S(x+d*h1,e1,b)]+([S(x+d*h1,e1,a)] if e1 else []);z=[(e0,a),(e0,b),(e1,b),(e1,a)];u=lambda e,g:(.5+.5*e*np.cos(g)*(1 if d<0 else -1)*.985,.5-.5*e*np.sin(g)*.97);nn=lambda e,g:normaliza(np.array((d*(1.05-e*.75),np.sin(g)*e,np.cos(g)*e*.65)))
                for c in([0,1,2],[0,2,3])[:2 if e1 else 1]: c=c if np.cross(q[c[1]]-q[c[0]],q[c[2]]-q[c[0]])[0]*d>0 else c[::-1];M.tri(k,[q[j] for j in c],[u(*z[j]) for j in c],'tapa',[nn(*z[j]) for j in c])
    def aro(p,an,sale,h='celeste'):
        for i in range(n):
            a,b=t[i],t[i+1];e=1+sale/.8;x=mx(p);q=lambda g,xx,e_:S(xx,e_,g);cara2(k,[q(a,x-an,e),q(a,x+an,e),q(b,x+an,e),q(b,x-an,e)],h,[(i/n,0),(i/n,1),((i+1)/n,1),((i+1)/n,0)],N_((a+b)/2))
            for d in(-1,1): cara2(k,[q(a,x+d*an,e),q(b,x+d*an,e),q(b,x+d*an,1),q(a,x+d*an,1)],h,[(.5,.5)]*4,(d,0,0))
    if not lejos:
        for p in(610.5,757.5,916.5,1067): aro(p,.032,.016)
    for s in Zs:
        f=lambda x,y:(np.clip((PX(x)-604)/470,.003,.997),np.clip((PY(y)-273)/27,.02,.98));prisma(k,rec(mx(1074),mx(604),my(300),my(273)),'z',s*(1.02),s*1.20,'riel',f)
        for p in(621,1057): redondez(k,mx(p),my(289),s*1.205,.038,'ambar',s,6 if lejos else 10)
        for p in((625,1040) if not lejos else ()):  # los brazos que lo sostienen
            prisma(k,[(s*.42,.98),(s*.42,1.10),(s*1.17,my(300)),(s*1.17,my(300)-.06)],'x',mx(p)-.05,mx(p)+.05,'celeste')
        for p in(640,1020): M.caja(k,(mx(p)-.06,mx(p)+.06),(.97,1.30),(s*.33,s*.62),'celeste')
        M.caja(k,(mx(1075),mx(597)),(.97,1.085),(s*.33,s*.45),'celeste')
        # guardafango de arco, falda con su luz y faldón
        c=(XT,RY);an=np.radians(np.linspace(-8,188,13 if not lejos else 7)) if True else 0;R=.672;zi,zo=s*.64,s*1.235
        pt=[(c[0]+R*np.cos(g),c[1]+R*np.sin(g)) for g in an];pt=[p for p in pt if p[1]>.60]
        for i in range(len(pt)-1):
            (xa,ya),(xb,yb_)=pt[i],pt[i+1];u0,u1=i/len(pt),(i+1)/len(pt);m=((xa+xb)/2-c[0],(ya+yb_)/2-c[1]);q=[(xa,ya,zi),(xb,yb_,zi),(xb,yb_,zo),(xa,ya,zo)];cara2(k,q,'gris',[(u0,0),(u1,0),(u1,.8),(u0,.8)],(*m,0));cara2(k,[(x-.012*0,y-.004,z) for x,y,z in q],'negro',[(.5,.5)]*4,(-m[0],-m[1],0))
            cara2(k,[(xa,ya,zo),(xb,yb_,zo),(c[0]+(xb-c[0])*.93,c[1]+(yb_-c[1])*.93,zo),(c[0]+(xa-c[0])*.93,c[1]+(ya-c[1])*.93,zo)],'gris',[(u0,.8),(u1,.8),(u1,1),(u0,1)],(0,0,s),True)
        a,b=sorted((s*.655,s*1.235));xf=XT-.70;cara2(k,[(xf,.645,a),(xf,.645,b),(xf,1.12,b),(xf,1.12,a)],'falda',[(0 if s<0 else 1,1),(1 if s<0 else 0,1),(1 if s<0 else 0,0),(0 if s<0 else 1,0)],(-1,0,0),True);cara2(k,[(xf-.01,.24,a+.02),(xf-.01,.24,b-.02),(xf-.01,.65,b-.02),(xf-.01,.65,a+.02)],'faldon',[(0,1),(1,1),(1,0),(0,0)],(-1,0,0),True)
        farol('tail' if not lejos else k,xf-.012,fy(421),s*.672,.088,.068,'cola')
        if not lejos: M.tubo(k,[(xf-.05,fy(380),s*.50),(xf-.05,fy(380),s*1.15)],.013,5,'galv');M.caja(k,(xf-.06,xf),(fy(385),fy(374)),(s*.80,s*.83),'galv')
    M.caja(k,(mx(1111),mx(1099)),(my(410),my(369)),(-.45,.45),'chasis')
    c=mx(835);m=10 if lejos else 18;uvt=lambda r,g:(.5+.45*np.cos(g),.5+.45*np.sin(g))
    M.torno(k,[(.0,.20),(.10,.195),(.235,.165),(.27,.145)],m,'celeste',(c,2.36,0),'y');M.torno(k,[(.27,.145),(.27,.115),(.225,.11),(.225,-.02)],m,'tapon',(c,2.36,0),'y')                        # la boca de llenado
    if not lejos:
        M.tubo(k,[(c-.27,2.52,0),(c+.24,2.535,0)],.014,5,'galv');M.caja(k,(c-.31,c-.25),(2.44,2.56),(-.035,.035),'galv')
        for p in((c,2.49,.24),(c,2.49,-.24)): M.caja(k,(p[0]-.03,p[0]+.03),(2.40,2.545),(p[2]-.03,p[2]+.03),'galv')
    xe=mx(1116);ys=np.linspace(fy(304),fy(97),5)*1.0;ys=np.linspace(1.35,2.27,5)
    if lejos: [M.caja(k,(xe-.015,xe+.015),(1.08,2.45),(s*.208-.015,s*.208+.015),'galv') for s in Zs]
    else:
        for s in Zs: M.tubo(k,[(xe,1.10,s*.208),(xe,2.42,s*.208),(xe+.03,2.49,s*.208),(xe+.09,2.515,s*.208),(mx(1060),2.515,s*.208),(mx(1047),2.48,s*.208),(mx(1045),2.37,s*.208)],.019,6,'galv')
        for y in ys: M.tubo(k,[(xe,y,-.208),(xe,y,.208)],.013,5,'galv')
        for y in(1.16,2.2): [M.tubo(k,[(xe,y,s*.208),(mx(1088)+.02,y,s*.208)],.012,4,'galv') for s in Zs]
        # la válvula de salida con su brida y su llave
        yv=my(333);M.torno(k,[(.0,-.0),(.055,0),(.06,.0),(.105,.0),(.105,.04),(.07,.045),(.07,.13),(.092,.14),(.092,.19),(.062,.20),(.062,.36)][::1],12,'galv',(0,0,0),'x') if False else tubo_valvula(k,yv)
def tubo_valvula(k,y):
    M.tubo(k,[(mx(1075),y,0),(mx(1140),y,0)],.066,10,'galv')
    for p,a,r in((1105,.02,.095),(1147,.028,.098)): M.tubo(k,[(mx(p)-a,y,0),(mx(p)+a,y,0)],r,12,'galv',True)
    cara2(k,[(mx(1157),y+.064*np.sin(a),.064*np.cos(a)) for a in np.arange(10)*np.pi/5],'negro',[(.5,.5)]*10,(-1,0,0));M.tubo(k,[(mx(1129),y+.05,0),(mx(1129),y+.17,0)],.02,6,'galv');M.caja(k,(mx(1136),mx(1122)),(y+.15,y+.175),(-.05,.05),'rojoluz' if False else 'galv')
if TAN: cisterna('body');cisterna('far',True)
# ---- de lejos
parrilla('far',True);espejos('far',True);extras('far',True)
# ---- qué tan fino va cada retazo, y la pintura
def dens(pz,c,l):
    az=abs(c[2]);X,Y=c[0],c[1]
    if pz=='far': return .9 if l in(0,1,4,5) else .7 if l!=3 else .12
    if pz!='body': return 1. if l in(4,5) and az>.5 else .35
    if l==3: return .12
    if CAM and X<.05:
        if az<.80 and Y>.8 and l!=1: return .30
        if Y<.75: return .16
        return .85 if l in(1,4,5) else .5
    if l==1: return .7 if Y>1.7 else .2
    for x in(XF,XT):
        if np.hypot(X-x,Y-.5)<.72 and az<.98 and Y<1.16: return .12
    if Y<.62 and az<.95 and X<2.6: return .14
    if l==0: return 1. if X>2.3 else .8
    return .85
GL=dict(lado=[(333,199),(332.5,189),(376,123),(389,109),(402,104.5),(420,102),(500,102),(510,105.5),(516.5,116),(521,190),(517.5,198.5),(508,201),(338,201)],frente=[(126,193),(124,186),(135,145),(149,104),(156,95),(230,91.5),(307,90.5),(385,91.5),(459,95),(466,104),(480,145),(491,186),(489,193),(390,192),(307,191.5),(225,192)],atras=[(160,104),(302,101.5),(444,104),(450,108),(472,178),(470,182),(134,182),(132,178),(154,108)])
def muestra(im,x,y):
    H,W=im.shape[:2];x=np.clip(x-.5,0,W-1.001);y=np.clip(y-.5,0,H-1.001);a,b=x.astype(int),y.astype(int);x=(x-a)[:,None];y=(y-b)[:,None];return (im[b,a]*(1-x)+im[b,a+1]*x)*(1-y)+(im[b+1,a]*(1-x)+im[b+1,a+1]*x)*y
def pinta(p,s,pi):
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);s=s.copy();v=s.max(1);mn=s.min(1);gr=s.mean(1,keepdims=True);R,G,B=s.T;sat=(v-mn)/(v+1);n=len(p);g=np.full(n,.10,np.float32);em=np.zeros(n);mk=np.zeros(n,np.float32)
    az=(B>R*1.35)&(B>G*1.12)&(v>24);o=lin(np.clip(gr*.9+s*.1,6,225));lx,ly=PX(X),PY(Y);frx,fry=307.5-Z/MF,590-Y/MF*(590-78)/(562-76)*MF/.00501 if False else 590-Y/MF
    rw=np.hypot(X-np.where(X>.3,XF,XT),Y-RY)+1e-6;arco=(rw<.86)&(Y<1.45)&(((X-np.where(X>.3,XF,XT))*NX+(Y-RY)*NY)/rw<-.12)&(A<1.27)|((Y<.86)&(NY<-.25)&(X<.1))                                        # por dentro de los guardafangos
    dentro=(X<.06)&(X>-2.64)&(A<.95)&(Y>.8)&(Y<1.735)&((NY>.5)&(Y<1.55)|(Z*NZ<-.3*A)|(NX<-.5)&(X>-.3)|(NX>.5)&(X<-2.3)) if CAM else np.zeros(n,bool)
    az&=~arco&~dentro&~((X>2.5)&(Y<.955))&~((Y<.72)&(A<.80))&~((X<-2.62)&(Y<.98));techo_=0
    from partes import dist
    vid=((dist(np.c_[lx,ly],GL['lado'])>0)&(A>.6)&(np.abs(NZ)>.35))|((dist(np.c_[frx,fry*1.0],GL['frente'])>-1)&(NX>.25)&(X<1.9)&(X>1.0)&(Y>1.84))|((dist(np.c_[302+Z/MF,fry],GL['atras'])>0)&(NX<-.5)&(X<.4)&(X>.02))
    osc=(az|((v<60)&(Y>1.0)&(NY<.5)))&~vid
    techo=(NY>.55)&(((Y>2.28))|((X>1.45)&(X<2.62)&(Y>1.55)&(A<.95)))                                             # las rejillas inventadas del capó y el techo no se pintan
    k=np.nonzero(az&~vid)[0];me=media(p,v,k)
    r=np.clip((v[k]+3)/(me+3),.12,1.05);r=np.where(r>.88,1,r/.88);r[techo[k]]=1
    bd=np.nonzero((v<75)&~az&techo&~vid&(X>.05))[0]
    if CAM:
        o[k]=lin(GRIS)*np.power(r,1.6)[:,None];g[k]=.85;mk[k]=1;o[bd]=lin(GRIS);g[bd]=.85;mk[bd]=1
        fo=np.nonzero(dentro|arco)[0];o[fo]=lin(np.clip(21+gr[fo]*.09,18,40))*np.ones(3);g[fo]=.14                     # el platón va con forro negro
    else:
        L_,F_=I('lado-'+CUAL),I('frente-'+CUAL);a=muestra(L_,lx-20,ly-40);b=muestra(F_,frx,fry);w=np.clip(np.abs(NZ)-.25,0,1)**2;u=np.clip(NX-.15,0,1)**2*(X>1.5);base_=np.array(PINT,np.float32)
        ok=(ly>99)&(lx<566);w=w*ok*(A>.5);okf=(fry>203)&(fry<392);u=u*okf;t=np.clip(NY-.35,0,1)**1.5*1.2+.004;c=(a*w[:,None]+b*u[:,None]+base_*t[:,None])/(w+u+t)[:,None]
        c=np.where((c.min(1)>202)[:,None]&(not TAN),base_,c)
        rr=np.ones(n,np.float32);rr[k]=r;c=c*np.where(w+u<.02,np.power(rr,1.2),1)[:,None]                                # donde la lámina no muestra nada quedan las juntas de Tripo
        ruido=mancha((1,),256,256,.5,5)[...,0];q=ruido[((X*90).astype(int))%256,((Z*90).astype(int))%256]-1;ox=np.clip((q-(.95 if VOL else .78))*2.,0,.75)*np.clip(NY-.3,0,1);c=c*(1-ox[:,None])+np.array((118,70,44.))*ox[:,None]
        z=np.nonzero(az&~vid|techo&~vid&(v<75))[0];cz=c[z];bri=cz.max(1);me=media(p,c.max(1),z,90);f=np.clip(1.0/np.clip((me+6)/(base_.max()+6),.55,1.2),.85,1.35);cz=cz*f[:,None]
        oxi=np.clip((cz[:,0]/(cz[:,2]+4)-(1.0 if VOL else 1.42))*(2.2 if VOL else 2.6),0,1)*(bri>35);ne=(bri<48)
        o[z]=lin(np.clip(cz,0,250));m=(1-oxi)*(~ne);ra=np.clip(lin(cz)/lin(base_)*lin(GRIS),0,1);o[z]=o[z]*(1-m[:,None])+ra*m[:,None];mk[z]=m;g[z]=.42*(1-oxi)+.06
    o[vid]=lin(np.array((34,40,47)))*(1+.5*np.clip((Y[vid]-2.1)*2,-.4,.6))[:,None];g[vid]=1;mk[vid]=0
    cr=~az&~arco&~dentro&~vid&~(mk>0)&(v>82)&(sat<.20)&((X>2.3)|(X<-2.3)|((Y<.84)&(A>.72)))
    if CAM: o[cr]=lin(np.clip(gr[cr]*1.25,70,236));g[cr]=.75
    elif cr.any():
        b=muestra(I('frente-'+CUAL),frx,fry);a=muestra(I('lado-'+CUAL),lx-20,ly-40);q=np.where((np.abs(NZ)>.75)[:,None],a,b);ok=cr&(fry>388)&(fry<460)&(NX+np.abs(NZ)>.5);o[cr]=lin(np.clip(gr[cr]*.95,30,190));o[ok]=lin(np.clip(q[ok],20,215));g[cr]=.30
    if not CAM: o[arco]=lin(np.array((26,25,24.)))*(.7+.6*rng.random((arco.sum(),1)));mk[arco]=0;g[arco]=.05
    os_=~az&~arco&~dentro&~vid&~cr&(mk==0)&(v<=82);o[os_]*=.85
    ro=CAM&(X<-2.3)&(R>G*1.9)&(v>60);o[ro]=lin(np.clip(s[ro]*1.1,0,235));g[ro]=.7;mk[ro]=0
    na=(X>2.3)&(R>G*1.3)&(G>B*1.3)&(v>80)&(sat>.5)&CAM;o[na]=lin(np.clip(s[na]*[1.05,1.,.8],0,245));g[na]=.7;em[na]=.35;mk[na]=0
    return o,g,mk,em
M.reserva(1500);print('mano',{k:len(v) for k,v in M.EX.items()})
M.hornea(dens,pinta,(560,540,520,500,480,460,440,420,400,380,360,340,320,300,280,260,240,220),.34)
M.guarda(OUT,dict(**(dict(negra=True) if True else {}),luces=1,wheel=dict(r=RY,pos=[R_((x,RY,s*z)) for x,z in zip((XF,XT),ZW) for s in(1,-1)]),doors=[dict(side=s,hinge=R_((M.LIN[:,0].max(),.9,s*1.0))) for s in(1,-1)]),PINT)
