# 3b) La chiva fiestera: la cabina y el chasis de Tripo, y toda la carrocería hecha a mano según la lámina, con su pintura (letrero, franjas de
# flores, placas), los bombillos, los banderines, los tubos cromados de la pista de baile, los parlantes, la parrilla del techo y las gradas.
# uso: W=<carpeta de trabajo, con franjas.png y paneles.png> python3 chiva.py <salida>
import sys,numpy as np
from PIL import ImageDraw
from comun import *
OUT=sys.argv[1];D=dict(np.load(f'{base.W}/chiva-p.npz'));M=Modelo('chiva',D);rng=np.random.default_rng(3);XF,XT=M.c['XF'],M.c['XT'];RY=.473
# ---- la pintura
fr,pa=[Image.open(f'{base.W}/{n}.png').convert('RGB') for n in('franjas','paneles')]
def franja(y0,y1,h,x0=1250,p=2361,b=150,w=500):  # un tramo que calza consigo mismo: el final se funde con lo que viene antes del comienzo
    a=np.asarray(fr.crop((x0-b,y0*3,x0+p,y1*3))).astype(np.float32);q=a[:,b:].copy();t=np.linspace(0,1,b)[None,:,None];q[:,-b:]=q[:,-b:]*(1-t)+a[:,:b]*t;return np.asarray(Image.fromarray(q.astype(np.uint8)).resize((w,h),Image.LANCZOS))
def placa(x0,x1,y0,y1,w,h): return np.asarray(pa.crop((x0*3+6,y0*3+6,x1*3-6,y1*3-6)).resize((w,h),Image.LANCZOS)).astype(np.float32)
M.hoja('riel',franja(94,163,46),.30);M.hoja('ama',franja(236,446,132),.30);M.hoja('azul',franja(604,825,132),.30);M.hoja('rojo',franja(885,993,84),.30);M.hoja('oro',franja(1053,1111,48),.30)
M.hoja('letrero',placa(47,1510,140,411,940,164),.30);M.hoja('placa',(lambda q:np.where((q.min(2)>225)[...,None]&(np.arange(len(q))>len(q)*.93)[:,None,None],(120,38,34),q))(placa(47,817,468,825,320,148)),.30)
M.hoja('alto',placa(888,1086,468,825,120,210),.30);M.hoja('cuadro',placa(1147,1510,468,825,128,126),.30);M.hoja('atras',placa(47,1510,878,1011,760,64),.30);M.hoja('frente',placa(47,1510,1052,1113,760,48),.30)
MAD=(158,106,68);M.hoja('tabla',tablas(8,512,24,MAD,rng),.12);M.hoja('piso',tablas(12,512,22,(176,128,86),rng),.22);M.hoja('cielo',tablas(10,320,16,(120,80,54),rng),.10)
M.hoja('crema',(226,220,203),.35);M.hoja('cromo',np.repeat(np.linspace(232,128,24)[:,None,None],24,1)*np.ones(3),.85);M.hoja('fierro',(40,40,43),.15);M.hoja('negro',(16,16,17),.10);M.hoja('sombra',(30,26,23),.04);M.hoja('rojoliso',(186,48,44),.35);M.hoja('espejo',np.linspace((176,190,202),(120,134,146),24)[:,None]*np.ones((1,24,1)),1)
FOCOS=[(74,196,176),(88,196,104),(236,92,140),(190,222,78),(72,160,226),(66,120,214),(240,112,72),(246,196,64)]
q=np.zeros((16,16*8,3));[q.__setitem__((slice(None),slice(i*16,i*16+16)),c) for i,c in enumerate(FOCOS)];M.hoja('foco',q,.9,0,1.)
CU=[(40,96,176),(236,178,40),(204,48,44),(226,226,214),(48,140,110),(228,112,40)];q=np.zeros((12,72,3));[q.__setitem__((slice(None),slice(i*12,i*12+12)),c) for i,c in enumerate(CU)];M.hoja('cuenta',q,.6,0,.7)
q=np.ones((40,40,3))*np.array((122,186,222.));q[:3]=(84,140,180);M.hoja('banderin',q,.05,0,.18);M.hoja('ambar',(238,138,30),.8,0,.9);M.hoja('ambar2',(236,150,40),.8,0,.5);M.hoja('blanca',(224,222,210),.8,0,.3);M.hoja('stop',(196,28,24),.8,0,.6)
q=np.full((40,40,3),24.);q[::8]=12;q[:,::10]=17;M.hoja('huella',q,.05);M.hoja('hule',(23,23,24),.05)
im=Image.new('RGB',(256,440),(30,30,33));d=ImageDraw.Draw(im);d.rectangle((3,3,252,436),outline=(58,58,62),width=5)     # un parlante: corneta, medio y bajo
def cono(x,y,r):
    for f,c in((1,(66,66,70)),(.92,(20,20,22)),(.84,(46,46,50)),(.70,(34,34,37)),(.52,(24,24,26)),(.34,(58,58,62)),(.24,(40,40,44))): d.ellipse((x-r*f,y-r*f,x+r*f,y+r*f),fill=c)
d.rectangle((44,24,212,92),fill=(14,14,15),outline=(70,70,74),width=5);[d.line((x,30,128+(x-128)*.5,58),fill=(44,44,48),width=4) for x in range(56,212,22)];cono(128,168,64);cono(128,328,100);M.hoja('parlante',np.asarray(im.resize((128,220),Image.LANCZOS)),.25)
q=np.zeros((64,128,3));g=rng.random((16,32));q[:]=np.kron((96+150*g**1.5)[...,None],np.ones((4,4,1)))*np.array((.97,1,1.05));q[::4]*=.45;q[:,::4]*=.45;M.hoja('disco',q,1,0,.35)
im=Image.fromarray(tablas(9,320,26,(104,70,48),rng).clip(0,255).astype(np.uint8)).convert('RGB').rotate(90,expand=True);im=im.resize((320,226),Image.LANCZOS);d=ImageDraw.Draw(im)                # el mamparo contra la cabina, con sus ventanas
for x0,x1 in((40,104),(126,194),(216,280)): d.rectangle((x0-6,44,x1+6,112),fill=(66,44,30));d.rectangle((x0,50,x1,106),fill=(118,140,152));d.polygon([(x0,106),(x0+20,50),(x0+34,50),(x0+14,106)],fill=(150,170,180))
d.rectangle((122,124,198,226),outline=(60,40,28),width=4);M.hoja('mamparo',np.asarray(im),.12)
M.cara('llantaD',XF,(.82,1.17),.465,RY,280);M.cara('llantaT',XT,(.92,1.21),.57,RY,280)
# ---- medidas de la lámina: x de cada cosa, alturas y medio ancho
T=M.tabla;Z=1.26;XA,XB=1.0,-3.46;NR=6;PIS=.945;TEC=2.72;POS=(.965,.109,-.774,-1.669,-2.55,-3.405);PASO=(XA-XB)/NR
def cara(k,x0,x1,y0,y1,z,s,h,uv=(0,0,1,1),dos=False):  # un cuadro en el costado s; se lee de izquierda a derecha visto de afuera
    a,b=(max(x0,x1),min(x0,x1)) if s<0 else (min(x0,x1),max(x0,x1));a,b=(b,a) if s<0 else (a,b);
    q=[(a,y0,s*z),(b,y0,s*z),(b,y1,s*z),(a,y1,s*z)]
    if s<0: q=[(b,y0,s*z),(a,y0,s*z),(a,y1,s*z),(b,y1,s*z)] if b>a else q
    M.quad(k,q,h,uv,dos=dos)
def fondo(k,z0,z1,y0,y1,x,sg,h,uv=(0,0,1,1),dos=False):  # un cuadro que mira hacia adelante (sg 1) o hacia atrás (-1)
    a,b=(max(z0,z1),min(z0,z1)) if sg>0 else (min(z0,z1),max(z0,z1));M.quad(k,[(x,y0,a),(x,y0,b),(x,y1,b),(x,y1,a)],h,uv,dos=dos)
FR=((1.29,1.478,'ama'),(1.09,1.28,'azul'),(.947,1.078,'rojo'));RI=((1.73,1.818),(1.54,1.632))
def poste(k,x,z,a,y0,y1,sin=''): T(k,(x-a,x+a),(y0,y1),(z-a,z+a),sin='yY'+sin)
def costado(k,cerca=True):
    for s in(1,-1):
        for i in range(NR):
            x0,x1=XB+PASO*i,XB+PASO*(i+1)
            for y0,y1,h in FR: cara(k,x0,x1,y0,y1,Z,s,h)
            for y0,y1 in RI:
                cara(k,x0,x1,y0,y1,Z+.008,s,'riel')
                if cerca: cara(k,x0,x1,y0,y1,-(Z-.022),-s,'rojoliso')
        for y0,y1 in((1.278,1.292),(1.076,1.092)): cara(k,XB,XA,y0,y1,Z+.004,s,'tabla',(0,.02,1,.05)) if cerca else None
        cara(k,XB,XA,.93,1.49,-(Z-.05),-s,'tabla',(0,.01,1,.49))                                                    # por dentro, tablas
        M.quad(k,[(XB,1.482,s*Z),(XA,1.482,s*Z),(XA,1.482,s*(Z-.05)),(XB,1.482,s*(Z-.05))][::s],'tabla',(0,.3,1,.33))
        if cerca:
            for y0,y1 in RI: M.quad(k,[(XB,y1,s*(Z+.008)),(XA,y1,s*(Z+.008)),(XA,y1,s*(Z-.022)),(XB,y1,s*(Z-.022))][::s],'rojoliso');M.quad(k,[(XB,y0,s*(Z+.008)),(XA,y0,s*(Z+.008)),(XA,y0,s*(Z-.022)),(XB,y0,s*(Z-.022))][::-s],'rojoliso')
        for x in POS: poste(k,x,s*(Z-.068),.045,PIS,TEC) if cerca else (cara(k,x-.045,x+.045,1.48,TEC,Z-.03,s,'tabla',(0,.02,.1,.11),True),fondo(k,s*(Z-.1),s*(Z-.02),1.48,TEC,x,-1,'tabla',(0,.02,.1,.11),True))
        # el bastidor de abajo
        for a,b,xs in((-3.295,-2.22,(-3.2,-2.34)),(-1.05,1.29,(-.94,.02,.955))):
            T(k,(a,b),(.57,.645),(s*(Z-.075),s*Z),sin='' if cerca else 'xXy'+('z' if s>0 else 'Z'))
            for x in xs: T(k,(x-.033,x+.033),(.645,PIS),(s*(Z-.07),s*(Z-.005)),sin='yY') if cerca else cara(k,x-.033,x+.033,.645,PIS,Z-.005,s,'tabla',(0,.02,.1,.11))
        for a,b in((XB+.02,-2.20),(-1.08,.98)): cara(k,a,b,.70,PIS,.99,s,'negro')
        # el arco de la rueda de atrás: muerde la franja roja
        n=10 if cerca else 6;b=np.arcsin((.947-RY)/.60);an=np.linspace(b,np.pi-b,n+1);R=np.c_[XT+.60*np.cos(an),RY+.60*np.sin(an)];r_=np.c_[XT+.565*np.cos(an),RY+.565*np.sin(an)]
        for i in range(n):
            q=[(XT,.945),R[i],R[i+1]];p=np.array([(x,y,s*(Z+.004)) for x,y in q]);M.tri(k,p if s>0 else p[::-1],[(.5,.5)]*3,'negro')
        an=np.linspace(.05,np.pi-.05,n+1)
        for i in range(n): a,b=an[i],an[i+1];q=[(XT+.57*np.cos(t),min(RY+.57*np.sin(t),.935),z) for t,z in((a,s*.60),(b,s*.60),(b,s*1.235),(a,s*1.235))];M.quad(k,q,'fierro',dos=True)
        # las placas junto a la puerta
        a,b=.955,1.278;cara(k,a,b,.645,1.645,Z+.007,s,'cuadro',(0,0,.05,.05));cara(k,a,b,1.092,1.645,Z+.012,s,'alto');cara(k,a,b,.947,1.078,Z+.012,s,'rojo',(.2,0,.6,1));cara(k,a,b,.645,.94,Z+.012,s,'cuadro')
        fondo(k,s*(Z-.17),s*(Z+.012),.645,1.645,b,1,'cuadro',(0,0,.05,.05));fondo(k,s*(Z-.05),s*(Z+.012),.645,1.645,a,-1,'cuadro',(0,0,.05,.05));M.quad(k,[(a,1.645,s*(Z+.012)),(b,1.645,s*(Z+.012)),(b,1.645,s*(Z-.17)),(a,1.645,s*(Z-.17))][::s],'cuadro',(0,0,.05,.05))
costado('body');costado('far',False)
def atras(k,cerca=True):
    X=XB
    for s in(1,-1):
        z0,z1=s*.50,s*Z
        for y0,y1,h in FR: fondo(k,z0,z1,y0,y1,X,-1,h)
        for y0,y1 in RI: fondo(k,z0,z1,y0,y1,X-.008,-1,'riel');fondo(k,z0,z1,y0,y1,X+.02,1,'rojoliso')
        fondo(k,z0,z1,.93,1.485,X+.04,1,'tabla',(0,.01,.4,.49));fondo(k,s*.47,z1,.63,.947,X-.004,-1,'rojoliso')
        fondo(k,s*.62,s*.84,.755,.835,X-.010,-1,'blanca',dos=False);fondo(k,s*.63,s*.70,.765,.825,X-.014,-1,'ambar');poste(k,-3.405,s*.475,.04,.63,TEC)
        cara(k,X,X+.16,.645,.947,Z+.002,s,'rojoliso')
        M.quad(k,[(-2.36,.24,s*.62),(-2.36,.24,s*1.2),(-2.36,.93,s*1.2),(-2.36,.93,s*.62)],'fierro',dos=True)                                                     # guardabarros de caucho
    # gradas
    n=4
    for i in range(n): x=X-.02-.40*i/n;y=.90-.46*i/n;T(k,(x-.12,x+.01),(y-.025,y),(-.44,.44),sin='' if cerca else 'yzZ');fondo(k,-.44,.44,y-.115,y-.02,x-.09,-1,'tabla',(0,.14,.4,.23)) if i<n-1 else None
    for s in(1,-1): q=[(X+.02,.96),(X+.02,.72),(X-.42,.40),(X-.44,.50)];p=np.array([(x,y,s*.455) for x,y in q]);M.quad(k,p,'tabla',(0,.52,.3,.61),dos=True)
atras('body');atras('far',False)
def techo(k,cerca=True):
    a,b,w=2.19,-3.60,1.31;y0,y1=TEC,2.90
    for s in(1,-1):
        for i in range(4 if cerca else 2): n=4 if cerca else 2;cara(k,b+(a-b)*i/n,b+(a-b)*(i+1)/n,y0,y1,w,s,'oro')
        cara(k,b,a,y0,y1,-(w-.04),-s,'cielo',(0,.02,1,.09))
        cara(k,b-.02,a+.02,y1,y1+.028,w+.02,s,'crema');M.quad(k,[(b-.02,y1,s*(w+.02)),(a+.02,y1,s*(w+.02)),(a+.02,y1,s*(w-.04)),(b-.02,y1,s*(w-.04))][::-s],'crema')
    fondo(k,-w,w,y0,y1,b,-1,'atras');fondo(k,-w,w,y0,y1,a,1,'frente');fondo(k,-w,w,y0,y1,b+.04,1,'cielo',(0,.02,1,.09))
    zz=np.linspace(-w-.02,w+.02,9 if cerca else 5);al=lambda z:y1+.028+.055*(1-(z/(w+.02))**2)
    for p,q in zip(zz,zz[1:]):  # la losa de crema, apenas curva
        n=[normaliza(V3(0,1,.11*t/(w*w))) for t in(q,q,p,p)];M.quad(k,[(b-.02,al(q),q),(a+.02,al(q),q),(a+.02,al(p),p),(b-.02,al(p),p)],'crema',n=n)
        for x,sg in((b-.02,-1),(a+.02,1)): P_=[(x,y1,p),(x,y1,q),(x,al(q),q),(x,al(p),p)];M.quad(k,P_ if sg<0 else [P_[i] for i in(1,0,3,2)],'crema')
    M.quad(k,[(XB,TEC+.004,-Z),(1.0,TEC+.004,-Z),(1.0,TEC+.004,Z),(XB,TEC+.004,Z)],'cielo');M.quad(k,[(1.0,2.29,-Z),(a-.02,2.29,-Z),(a-.02,2.29,Z),(1.0,2.29,Z)],'sombra')
    # el letrero de adelante y las placas de los lados
    fondo(k,-Z,Z,2.29,TEC,a-.02,1,'letrero')
    for s in(1,-1): cara(k,1.0,a-.02,2.27,TEC,Z,s,'placa')
    # la parrilla del techo
    x0,x1,zr=-3.135,.93,1.10;yb=2.94;yt=3.33
    M.quad(k,[(x0+.06,2.992,zr-.03),(x1-.06,2.992,zr-.03),(x1-.06,2.992,-zr+.03),(x0+.06,2.992,-zr+.03)],'piso')
    pe=[(x0,zr),(x1,zr),(x1,-zr),(x0,-zr)]
    for y in(yt,3.19,3.08) if cerca else(yt,3.13):
        for (xa,za),(xb,zb) in zip(pe,pe[1:]+pe[:1]):
            if cerca: M.tubo(k,[(xa,y,za),(xb,y,zb)],.020 if y==yt else .013,5 if y==yt else 4,'cromo')
            else: M.quad(k,[(xa,y-.02,za),(xb,y-.02,zb),(xb,y+.02,zb),(xa,y+.02,za)],'cromo',(.3,.2,.7,.6),dos=True)
    up=[(x0+(x1-x0)*i/5,s*zr) for i in range(6) for s in(1,-1)]+[(x,z) for x in(x0,x1) for z in(-.37,.37)]
    for x,z in up:
        if cerca: M.tubo(k,[(x,yb,z),(x,yt,z)],.018,4,'cromo')
        elif abs(z)>1: cara(k,x-.02,x+.02,yb,yt,zr,np.sign(z),'cromo',(.3,.2,.7,.6),True)
techo('body');techo('far',False)
def bola(k,c,r,h,uv,n=5,anillos=2): M.torno(k,[(.0,r)]+[(r*np.sin(np.pi*i/(anillos+1)),r*np.cos(np.pi*i/(anillos+1))) for i in range(1,anillos+1)]+[(.0,-r)],n,h,c,'y',lambda a,b:uv)
def punto(k,c,r,s,h,uv,ej='z'):  # de lejos, un bombillo es un rombo
    x,y,z=c;q=[(x-r,y,z),(x,y-r,z),(x+r,y,z),(x,y+r,z)] if ej=='z' else [(x,y,z-r),(x,y-r,z),(x,y,z+r),(x,y+r,z)]
    M.quad(k,q,h,(*uv,*uv),dos=True)
fu=lambda i:((i%8+.5)/8,.5)
for s in(1,-1):
    for i in range(18): c=(-3.42+5.38*i/17,2.80,s*1.345);u=fu(i*3+(s<0)*2+i//5);bola('body',c,.045,'foco',u);punto('far',c,.05,s,'foco',u);M.caja('body',(c[0]-.016,c[0]+.016),(2.845,2.875),(s*1.31,s*1.352),'negro','yz' if s>0 else 'yZ')
    M.tubo('body',[(-3.58+5.75*i/9,2.862+(.0 if i%2 else -.012),s*1.318) for i in range(10)],.006,3,'negro')
    q=np.linspace(-3.42,.965,6)
    for i in range(5):  # los banderines, colgados de poste a poste
        a,b=q[i]+.05,q[i+1]-.05;f=lambda t:(a+(b-a)*t,2.66-.13*4*t*(1-t),s*1.215)
        for j in range(4): p0,p1=f(j/4),f((j+1)/4);M.quad('body',[p0,p1,(p1[0],p1[1]+.012,p1[2]),(p0[0],p0[1]+.012,p0[2])],'negro',dos=True)
        for t in(.2,.5,.8):
            x,y,z=f(t);v=[(x-.095,y+.01,z),(x+.095,y+.01,z),(x+.005,y-.22,z+.02*s)];uv=[(0,0),(1,0),(.5,1)]
            for k in('body','far'): M.tri(k,v,uv,'banderin');M.tri(k,v[::-1],uv[::-1],'banderin')
for z0,z1,n in((-1.2,-.5,2),(-.45,.45,3),(.5,1.2,2)):
    for i in range(n):
        t=(i+.5)/n;y=2.66-.10*4*t*(1-t);z=z0+(z1-z0)*t;v=[(-3.44,y,z-.095),(-3.44,y,z+.095),(-3.46,y-.22,z)];uv=[(0,0),(1,0),(.5,1)]
        for k in('body','far'): M.tri(k,v,uv,'banderin');M.tri(k,v[::-1],uv[::-1],'banderin')
# luces y bocinas de adelante, sobre el letrero
for i in range(18): z=-1.2+2.4*i/17;u=((i%6+.5)/6,.5);bola('body',(2.165,2.262,z),.036,'cuenta',u,4,1);punto('far',(2.18,2.262,z),.04,1,'cuenta',u,'x') if i%2 else None
for i in range(7): z=-1.05+2.1*i/6;M.torno('body',[(.0,.10),(.035,.085),(.048,.0)],6,'ambar2',(2.05,2.955+.04*(1-(z/1.3)**2),z),'y',lambda r,a:(.5,.5))
for s in(1,-1):
    for x,r,h in((1.62,.105,.21),(1.34,.075,.15)): y=2.95;M.caja('body',(x-r-.02,x+r+.02),(y-.02,y+.02),(s*1.02-r-.02,s*1.02+r+.02),'negro','y');M.torno('body',[(.0,h),(r*.75,h*.97),(r,h*.1),(r,.0)],8,'ambar',(x,y+.02,s*1.02),'y',lambda r_,a:(.5,.5));M.caja('far',(x-r,x+r),(y,y+h),(s*1.02-r,s*1.02+r),'ambar','y')
    c=(2.02,3.10,s*.62);M.torno('body',[(.02,-.16,'cromo'),(.035,-.02,'cromo'),(.135,.13,'cromo'),(.12,.125,'fierro'),(.0,-.02,'negro')][::-1],10,'cromo',c,'x');M.tubo('body',[(1.95,2.96,s*.62),(1.95,3.08,s*.62)],.014,4,'fierro')
# ---- la pista: piso, mamparo, parlantes, tubos y bola de espejos
for k in('body','far'):
    M.quad(k,[(XB,PIS,Z-.02),(XA,PIS,Z-.02),(XA,PIS,-Z+.02),(XB,PIS,-Z+.02)],'piso');M.quad(k,[(XB,.90,-Z+.02),(XA,.90,-Z+.02),(XA,.90,Z-.02),(XB,.90,Z-.02)],'negro')
    fondo(k,-Z+.02,Z-.02,PIS,TEC,.93,-1,'mamparo');fondo(k,-Z+.02,Z-.02,.90,TEC,.985,1,'mamparo')
    for s in(1,-1): M.caja(k,(.50,.93),(1.46,2.32),(s*.56,s*1.10),'fierro','yX',caras=dict(x='parlante'));T(k,(.44,.93),(PIS,1.46),(s*.50,s*1.18),sin='yX')
T('body',(.62,.93),(1.86,1.90),(-.56,.56),sin='X')
for x in(-.05,-.87,-1.69,-2.51):
    for s in(1,-1):
        z=s*.60;M.tubo('body',[(x,PIS,z),(x,TEC,z)],.024,8,'cromo');M.torno('body',[(.024,.035),(.075,.012),(.075,.0)],10,'cromo',(x,PIS,z),'y');M.torno('body',[(.075,.0),(.075,-.012),(.024,-.035)],10,'cromo',(x,TEC,z),'y');M.quad('far',[(x,PIS,z-.024),(x,PIS,z+.024),(x,TEC,z+.024),(x,TEC,z-.024)],'cromo',(.3,.1,.7,.5),dos=True);cara('far',x-.024,x+.024,PIS,TEC,abs(z),s,'cromo',(.3,.1,.7,.5),True)
for x,y,r in((-1.28,2.40,.16),(.30,2.50,.10)):
    u=lambda a,b:(((b/np.pi/2)%1),.5);n=12;an=6
    M.torno('body',[(r*np.sin(np.pi*i/an)+1e-4,r*np.cos(np.pi*i/an)) for i in range(an+1)],n,'disco',(x,y,0),'y',lambda a,b:(.5,.5));L=M.EX['body'];m=2*n*an-2*n*0;j=len(L)-1;c=np.array((x,y,0))
    while j>=0 and L[j][3]=='disco' and np.abs(np.linalg.norm(L[j][0]-c,axis=1)-r).max()<.01:  # los espejitos dan la vuelta a la bola
        p,nn,uv,h=L[j];d=(p-c)/r;a=np.arctan2(d[:,0],d[:,2]);a=np.where(np.hypot(d[:,0],d[:,2])<.02,np.nan,a);a0=np.nanmin(a);a=np.where(a-a0>np.pi,a-2*np.pi,a);a=np.where(np.isnan(a),np.nanmean(a),a);uv=np.c_[(a/np.pi/2+.5+1)%1 if (a>-np.pi).all() else np.clip(a/np.pi/2+.5,0,1),np.arccos(np.clip(d[:,1],-1,1))/np.pi];L[j]=(p,nn,uv,h);j-=1
    M.tubo('body',[(x,y+r-.01,0),(x,TEC,0)],.008,3,'negro')
punto('far',(-1.28,2.40,0),.16,1,'disco',(.5,.5))
# ---- escalera de atrás, pasamanos y espejos
for s in(1,-1): M.tubo('body',[(-3.47,1.78,s*.43),(-3.52,1.76,s*.43),(-3.84,1.28,s*.43),(-3.86,1.18,s*.43),(-3.86,.50,s*.43)],.018,5,'cromo')
ES=[(-3.62,.60),(-3.66,1.0),(-3.68,2.95),(-3.66,3.14),(-3.58,3.24),(-3.42,3.26),(-3.32,3.20),(-3.28,3.08),(-3.28,2.94)]
for z in(.62,1.0): M.tubo('body',[(x,y,z) for x,y in ES],.020,5,'cromo');M.tubo('body',[(-3.46,1.02,z),(-3.66,1.02,z)],.014,4,'cromo');M.quad('far',[(-3.68,.6,z-.02),(-3.68,.6,z+.02),(-3.68,3.2,z+.02),(-3.68,3.2,z-.02)],'cromo',(.3,.1,.7,.5),dos=True)
for y in np.arange(.85,3.05,.28): M.tubo('body',[(-3.67,y,.62),(-3.67,y,1.0)],.014,4,'cromo');M.quad('far',[(-3.67,y-.015,.62),(-3.67,y-.015,1.0),(-3.67,y+.015,1.0),(-3.67,y+.015,.62)],'cromo',(.3,.1,.7,.5),dos=True)
M.cabina(((1.42,1.80),(.88,1.08)),((1.32,1.46),(1.02,1.62)),((1.92,2.17),(1.18,1.50)),(1.82,1.46,-.42),[.66,.90,1.15,1.40,1.62,1.78,1.95,2.09],.84)
for s in(1,-1):
    M.tubo('body',[(2.05,2.02,s*(M.piel(2.02)-.01)),(2.05,2.16,s*1.12),(2.05,2.18,s*1.34),(2.05,2.12,s*1.42)],.013,5,'fierro');M.tubo('body',[(2.05,1.76,s*1.42),(2.05,1.66,s*1.38),(2.09,1.56,s*(M.piel(1.56)-.01))],.013,5,'fierro');z0,z1=sorted((s*1.35,s*1.52))
    M.caja('body',(2.01,2.07),(1.76,2.12),(z0,z1),'negro','x');M.quad('body',[(2.01,1.76,z0),(2.01,1.76,z1),(2.01,2.12,z1),(2.01,2.12,z0)],'negro');M.quad('body',[(2.005,1.775,z0+.014),(2.005,1.775,z1-.014),(2.005,2.105,z1-.014),(2.005,2.105,z0+.014)],'espejo');M.caja('far',(2.01,2.07),(1.76,2.12),(z0,z1),'negro','y')
    q=[(2.05,2.12,s*.95),(2.05,2.17,s*1.42),(2.05,2.15,s*1.42),(2.05,2.09,s*.95)];M.quad('far',q,'fierro',dos=True)
# ---- ruedas
def uvc(r,a): return .5+r/RY/2*np.cos(a),.5-r/RY/2*np.sin(a)
ZW=(1.0,.935)
def llanta(k,n,tr,x=0,y=0,z=0,sg=1,lej=False):
    h='llantaT' if tr else 'llantaD';o=(1.175-ZW[1]) if tr else (1.118-ZW[0]);b=.225
    per=[(.0,.015),(.055,.015),(.075,-.03),(.13,-.03),(.18,.02),(.235,.205),(.28,.225),(.36,o),(.43,o-.02),(.462,o-.04)] if tr else [(.0,-.05),(.055,-.05),(.06,.165),(.17,.165),(.225,.095),(.28,.10),(.36,o),(.43,o-.012),(.462,o-.035)]
    if lej: per=[(.0,0),(.20,.02),(.27,o-.02),(.462,o)] if tr else [(.0,.14),(.17,.15),(.28,.10),(.462,o)]
    per+=[(RY,o-.06,'huella'),(RY,o-b+.06,'huella'),(.44,o-b,'hule')]+([] if not tr else ([(.27,o-b,'hule')] if not lej else [])+[(.44,-o+b,'hule'),(RY,-o+b-.06,'huella'),(RY,-o+.06,'huella'),(.44,-o,'hule')])
    f=-o if tr else o-b;per+=[(.27,f,'hule'),(.0,f+.05,'hule')];i=len(M.EX.get(k,[]))
    if sg>0: M.torno(k,per,n,h,(x,y,z),'z',uvc)
    else:
        M.torno(k,per,n,h,(0,0,0),'z',uvc)
        for j in range(i,len(M.EX[k])): p,nn,uv,hh=M.EX[k][j];p=p*[1,1,-1]+[x,y,z];M.EX[k][j]=(p[::-1],(nn*[1,1,-1])[::-1],uv[::-1],hh)
llanta('wheel',22,False);llanta('wheelR',20,True)
for s in(1,-1): llanta('far',9,False,XF,RY,s*ZW[0],s,True);llanta('far',9,True,XT,RY,s*ZW[1],s,True)
# ---- luces: los cuatro faros y los stops
TB=D['bodyV'][D['bodyF']]
for s in(1,-1):
    for z in(.665,.875): redondo(M,'head','blanca',(1.135,s*z),.050,.052,8,1,x=float(rayo(TB,0,[(1.135,s*z)],1)[0])+.006)
    for k in('tail',): fondo(k,s*.86,s*1.06,.755,.835,XB-.010,-1,'stop');fondo(k,s*1.12,s*1.24,2.79,2.83,-3.608,-1,'stop')
def dens(pz,c,l):
    az=abs(c[2]);X,Y=c[0],c[1]
    if pz=='far': return .9 if l in(0,4,5) and X>1 else .5 if l!=3 else .15
    if pz!='body': return 1. if l in(4,5) and az>.5 else .35
    if l==3: return .12
    if X<1.0: return .28
    if l==1: return .28
    if min(np.hypot(X-XF,Y-.5),9)<.66 and az<1.0 and Y<1.1: return .12
    if Y<.52 and az<.95: return .14
    if l==0: return 1.2 if X>3.0 else .8
    if l==2 and Y>2.05: return .25
    return .85
MORADO=(166,131,188)
def pinta(p,s,pi):
    m=(p[:,0]>3.66)&(p[:,0]<3.79)&(p[:,1]>.80)&(p[:,1]<1.12)&(p[:,2]<0)&(p[:,2]>-.75);s=s.copy();s[m]=M.color(p[m,:3]*[1,1,-1],p[m,3:]*[1,1,-1])      # la mitad dañada de la parrilla se copia de la buena
    m=(p[:,0]>3.787)&(p[:,1]>.835)&(p[:,1]<1.2)&(np.abs(p[:,2])<.5);s[m]=np.clip(s[m].max(1),120,215)[:,None]                                           # el tumbaburros, cromado entero
    X,Y,Zz,NX,NY,NZ=p.T;A=np.abs(Zz);v=s.max(1);mn=s.min(1);gr=s.mean(1,keepdims=True);R,G,B=s.T;g=np.full(len(p),.10,np.float32);em=np.zeros(len(p));sat=(v-mn)/(v+1)
    mor=(B>G*1.16)&(R>G*1.10)&(sat>.16)&(v>26)&(X>1.0);nar=(R>G*1.2)&(G>B*1.35)&(sat>.45)&(v>80)&(X>2.2)
    o=lin(np.clip(gr*.9+s*.1,8,225));k=np.nonzero(mor)[0];me=media(p,v,k);r=np.clip((v[k]+3)/(me+3),.15,1.04);r=np.where(r>.88,1,r/.88);o[k]=lin(MORADO)*np.power(r,1.8)[:,None];g[k]=.70
    vid=(Y>1.58)&~mor&(v>62)&(X>1.05)&(X<2.62)&(A<1.0)&(B>=R*.98);o[vid]=lin(np.clip(s[vid]*.60-6,10,130));g[vid]=1
    cr=~mor&~vid&(X>1.2)&(v>105)&(sat<.2);o[cr]=lin(np.clip(gr[cr]*1.05,60,232));g[cr]=.7
    k=~mor&~vid&~cr&(v<=105);o[k]*=.8;o[nar]=lin(np.clip(s[nar]*[1.05,1,.8],0,245));g[nar]=.7;em[nar]=.35;return o,g,np.zeros(len(p),np.float32),em
M.reserva(2044);M.hornea(dens,pinta,(560,540,520,500,480,460,440,420,400,380,360,340,320,300,280,260),.30)
R_=lambda v:[round(float(a),4) for a in v]
M.guarda(OUT,dict(negra=True,luces=1,wheel=dict(r=RY,pos=[R_((x,RY,s*z)) for x,z in zip((XF,XT),ZW) for s in(1,-1)]),doors=[dict(side=s,hinge=R_((M.LIN[:,0].max(),.9,s*1.02))) for s in(1,-1)]))
