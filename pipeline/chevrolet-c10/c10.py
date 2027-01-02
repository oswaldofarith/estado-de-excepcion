# 2) La Chevrolet C10 Silverado 1979, rebajada, según su lámina. De Tripo sale la lata (con su balde de verdad); a mano, la trompa con la parrilla y los
# faros hundidos, las defensas, las molduras, la compuerta, las luces, los aros de cinco brazos, los espejos, las manijas, las plumas, el escape y la cabina.
# uso: W=<trabajo> LAMINA=<lamina.jpeg> PYTHONPATH=pipeline/f600-chiva python3 c10.py <salida>
import os,sys,numpy as np,cv2
from comun import *
from base import mx,my,mz,mza,mfy,may,XF,XT,RY,px as PX,py as PY,fx as FX,ax as AX_,fy as FY,ay as AY
from partes import dist,perfil
OUT=sys.argv[1];D=dict(np.load(f'{base.W}/p.npz'));M=Modelo('c10',D);rng=np.random.default_rng(3);Zs=(1,-1);G3=(GRIS,)*3
PLATA=(172,176,182);L1=lambda p,L:np.abs(dist(np.asarray(p)/10,np.array(L,float)/10)*10)
def lejos_(p,L):  # distancia a una línea quebrada abierta
    L=np.array(L,float);d=np.full(len(p),99.)
    for a,b in zip(L,L[1:]): e=b-a;t=np.clip(((p-a)@e)/(e@e),0,1);d=np.minimum(d,np.hypot(*(p-a-t[:,None]*e).T))
    return d
def c2(k,p,h,uv,hacia,n=None,dos=False):
    p=np.asarray(p,float);uv=np.asarray(uv,float);m=sum(np.cross(p[i]-p[0],p[i+1]-p[0]) for i in range(1,len(p)-1));s=m@np.asarray(hacia,float)>0
    for a in abanico(p):
        a=list(a)
        for b,g in((a if s else a[::-1],1),)+((((a[::-1] if s else a),-1),) if dos else ()): M.tri(k,p[b],uv[b],h,None if n is None else g*np.asarray(n,float)[b])
# ---- mosaicos
gr=lambda a,b,n=24:np.repeat(np.linspace(a,b,n)[:,None,None],n,1)*np.ones(3);perf_=lambda P,n=48,w=12:np.interp(np.arange(n)/(n-1),*np.array(P,float).T)[:,None,None]*np.ones((n,w,3))
M.hoja('cromo',perf_([(0,238),(.28,246),(.42,168),(.52,92),(.7,150),(1,200)]),.8);M.hoja('azul',G3,.88,1);M.hoja('negro',(15,15,16),.12);M.hoja('chasis',(25,25,26),.10);M.hoja('espejo',np.linspace((176,190,202),(120,134,146),24)[:,None]*np.ones((1,24,1)),1)
M.hoja('moldura',perf_([(0,30),(.12,34),(.16,226),(.34,246),(.56,150),(.62,40),(.76,26),(.80,190),(.92,210),(1,120)],32),.7);M.hoja('filo',perf_([(0,70),(.25,232),(.6,214),(.8,70),(1,30)],20),.7);M.hoja('junta',perf_([(0,150),(.14,216),(.24,60),(.32,20),(1,14)],32),.3)
M.hoja('marco',perf_([(0,196),(.2,176),(.75,150),(1,214)],24),.6);M.hoja('marcoD',gr(96,62),.35);M.hoja('varilla',(150,150,148),.5);M.hoja('hueco',(9,9,10),.05);M.hoja('acero',gr(150,84),.45);M.hoja('perno',gr(236,150),.8)
M.hoja('defensa',perf_([(0,150),(.06,232),(.13,250),(.19,196),(.23,128),(.44,160),(.47,92),(.50,240),(.545,250),(.58,120),(.66,150),(.9,104),(1,60)],96),.8)
q=np.zeros((64,96,3));q[:]=12;q[:,::6]=26;q[::16]=24;M.hoja('radiador',q,.05)
class Dib:  # un lienzo con las coordenadas de la lámina
    def __init__(s,x0,y0,x1,y1,c,z): s.o=(x0,y0);s.z=z;s.a=np.full((int(round((y1-y0)*z)),int(round((x1-x0)*z)),3),c,np.float32);s.m=np.zeros(s.a.shape[:2],np.float32)
    def r(s,x0,y0,x1,y1,c,rad=0,c1=None,mk=0):
        z=s.z;x0,x1,y0,y1=[int(round((v-o)*z)) for v,o in((x0,s.o[0]),(x1,s.o[0]),(y0,s.o[1]),(y1,s.o[1]))];h,w=s.a.shape[:2];m=np.zeros((h,w),np.uint8);R=min(int(rad*z),(x1-x0)//2,(y1-y0)//2)
        if R>0:
            cv2.rectangle(m,(x0+R,y0),(x1-R-1,y1-1),255,-1);cv2.rectangle(m,(x0,y0+R),(x1-1,y1-R-1),255,-1)
            for u in(x0+R,x1-R-1):
                for v in(y0+R,y1-R-1): cv2.circle(m,(u,v),R,255,-1)
        else: m[max(y0,0):max(y1,0),max(x0,0):max(x1,0)]=255
        q=np.broadcast_to(np.array(c,np.float32),(3,));t=np.clip((np.arange(h)-y0)/max(y1-y0,1),0,1)[:,None];f=q*(1-t)+np.broadcast_to(np.array(q if c1 is None else c1,np.float32),(3,))*t;k=m>0;s.a[k]=np.broadcast_to(f[:,None],s.a.shape)[k];s.m[k]=mk;return k
    def sale(s,w,h): return cv2.resize(s.a,(w,h),interpolation=cv2.INTER_AREA),cv2.resize(s.m,(w,h),interpolation=cv2.INTER_AREA)
# la mitad izquierda de la trompa, vista de frente (70 a 314.5), que se repite en espejo
d=Dib(70,205,314.5,312,G3,8);d.r(70,205,314.5,312,G3,mk=1);d.r(70,205,400,297,(190,190,188),8,(150,150,149));d.r(70,240,141,312,(152,152,151),0,(140,140,139));d.r(141,291,150,312,G3,mk=1)
d.r(70,205,400,207.5,236);d.r(70,205,72,312,222);d.r(139,214,400,297,(168,168,166),9,(150,150,149));d.r(139,293,400,294.5,226);d.r(146,212.5,400,290,(20,20,21),5)
d.r(74.5,212.5,139.5,278.5,(224,224,222),7,(238,238,236));d.r(77,215,137,276,(54,54,56),6,(92,92,92));d.r(75.5,285,138,308.5,(228,228,226),3,(206,206,204));d.r(78,287.5,135.5,306,(40,40,41),2)
yy=(216,238,240.6,262,264.4,286.4)
for i in range(3):
    for j in range(3): a=150+66.5*j;d.r(a,yy[2*i],a+64,yy[2*i+1],(176,176,174),2,(150,150,149));d.r(a+3,yy[2*i]+3,a+61,yy[2*i+1]-3,(14,14,15))
    for j in range(3):
        a=150+66.5*j
        for t in(.33,.68): d.r(a+64*t-.5,yy[2*i]+3,a+64*t+.5,yy[2*i+1]-3,150)
        d.r(a+3,(yy[2*i]+yy[2*i+1])/2-.6,a+61,(yy[2*i]+yy[2*i+1])/2+.6,160)
for i in range(5): a=191+31.3*i;d.r(a,300.5,a+27,308.5,(12,12,13),1)
T,m=d.sale(544,238);M.hoja('trompa',T,np.where(m>.5,.88,np.where(T.mean(2)>100,.7,.15)),m)
# el faro, la direccional y la luz de atrás
S=160;y,x=(np.mgrid[:S,:S]+.5)/S*2-1;r=np.hypot(x,y);q=150+34*np.cos(y*2.2)+10*np.sign(np.sin(x*42))*(r<.93)+26*np.exp(-((y-.55)/.3)**2);q-=34*np.exp(-(x/.16)**2)*(y<-.2);k=(np.abs(x/.42)**2.4+np.abs(y/.34)**2.4)<1;q=np.where(k,np.where(y>.05,236,132),q);e_=(np.abs(x/.46)**2.4+np.abs(y/.38)**2.4)<1;q=np.where(e_&~k,84,q);q=np.where(r>.95,60,q)
M.hoja('faro',np.clip(q,20,246)[...,None]*np.array((1,1,.985)),.9);q=np.full((40,104,3),176.);q[:,::5]-=40;q[:,1::5]+=18;q[14:26,38:66]*=.8;q[:3]=120;q[-3:]=120;q[:,:3]=110;q[:,-3:]=110;M.hoja('direc',q,.85)
d=Dib(0,0,62,49,(150,8,10),5);d.r(0,0,62,49,(96,5,8),0,(150,10,14));d.r(24,0,31,49,(214,16,22),0,(226,24,26));d.r(31,0,62,49,(120,6,9),0,(168,12,16));d.r(8,33,23,46,(70,66,66));d.r(9,34,22,45,(214,210,206),0,(168,164,162));T,_=d.sale(186,147);T[:,::6]*=.90;T[::9]*=.93
em=np.full((147,186),.62,np.float32);em[99:138,24:69]=.35;em[:,93:]=.45;M.hoja('cola',T,.85,0,em);M.hoja('ambar',gr(228,186)*np.array((1,.52,.1)),.7,0,.35)
# la mitad de la compuerta, vista de atrás (57 a 313.5)
d=Dib(57,212,313.5,314,PLATA,8);d.r(57,212,400,314,PLATA,0,(158,162,168));d.r(57,213,400,219,(70,70,71));d.r(57,213.6,400,216.6,(242,242,242),0,(206,206,206));d.r(57,219,400,225,(190,193,197),0,(160,163,168));d.r(57,225,400,226.2,96)
d.r(96,227,290,283,(110,111,113),3);d.r(97,228,290,282,(224,224,224),3,(206,206,206));d.r(290,227,400,283,(110,111,113));d.r(288,228,400,282,(206,206,206));d.r(100.5,231.5,400,279,(150,153,158),2,(178,181,186))
d.r(288,226,400,252,(120,121,123),3);d.r(290,226,400,250.5,(216,216,216),3);d.r(292,227.5,400,248,(44,46,50),3,(70,72,76));d.r(297,229.5,400,239,(196,200,206),1,(150,154,160))
d.r(57,283,400,284.4,70);d.r(57,284.4,400,286,(232,232,232));d.r(57,286,400,296.5,(176,179,185),0,(160,163,169));d.r(57,297.4,400,303.4,(36,36,37));d.r(57,299.2,400,302.4,(244,244,244),0,(196,196,196));d.r(57,303.4,400,314,(150,)*3,0,(120,)*3,mk=1);d.r(92,212,93.4,314,(14,14,15))
T,m=d.sale(520,204);M.hoja('porton',T,np.where(m>.5,.88,np.where(T.mean(2)>190,.75,.5)),m)
# ---- ruedas: la cara sale de la propia lámina, sin la luz pintada; los cinco brazos son de bulto
Lm=cv2.cvtColor(cv2.imread(os.environ['LAMINA']),cv2.COLOR_BGR2RGB);H_=384;c=H_/2;m_=np.meshgrid((np.arange(H_)+.5-c)/c*91.5+80+217,(np.arange(H_)+.5-c)/c*91.5+850+337.3);a=cv2.remap(Lm,m_[0].astype(np.float32)-.5,m_[1].astype(np.float32)-.5,cv2.INTER_CUBIC).astype(np.float32).mean(2)
y,x=np.mgrid[:H_,:H_]+.5-c;r=np.hypot(x,y)/c;th=np.arctan2(y,x);R5=[a]
for i in range(1,5): R5.append(cv2.warpAffine(a,cv2.getRotationMatrix2D((c-.5,c-.5),72*i,1),(H_,H_),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE))
n5=np.median(R5,0);e_=(np.mean([cv2.flip(q,1) for q in R5],0)+n5)/2;f=a*.25+n5*.75;f=np.where(r<.745,f,cv2.GaussianBlur(n5,(0,0),3));f=np.clip((f-20)*1.28+16,8,246);f=np.where((r<.10),np.clip(200+30*(-y/c/.1),150,235),f);f=np.where(r>.752,np.clip(20+f*.22,16,46),f)
M.hoja('rin',f[...,None]*np.array((1,1,1.01)),np.where((r<.75)&(f>95),.72,.08))
q=np.full((H_//2,H_//2),11.);y2,x2=(np.mgrid[:H_//2,:H_//2]+.5)/(H_//4)-1;r2=np.hypot(x2,y2);q=np.where((r2<.47)&(r2>.2),104+18*np.sin(r2*150)*.3+20*np.cos(np.arctan2(y2,x2)*2),q);q=np.where(np.abs(r2-.47)<.012,58,q);q=np.where((r2>.40)&(r2<.56)&(np.abs(np.arctan2(y2,x2)-.5)<.42),46,q);M.hoja('disco',q[...,None]*np.ones(3),np.where(q>70,.35,.05))
q=np.full((48,64,3),34.);q[:,::16]=14;q[:,1::16]=14;q[::12]=20;q[::12,20:44]=34;M.hoja('huella',q,.05);M.hoja('hule',(26,26,27),.08);M.hoja('llantaT',gr(190,120),.6)
TB=D['bodyV'][D['bodyF']];TP=np.concatenate([TB,D['doorRV'][D['doorRF']],D['doorLV'][D['doorLF']]]);YF=float(np.median(rayo(TB,1,[(-1.2,0),(-.8,.1),(-1.6,-.1)],1)));print('piso del balde',YF)
def uvc(r,a): return .5+r/RY/2*np.cos(a),.5-r/RY/2*np.sin(a)
ZW,AN=.822,.133
def llanta(k,n,x=0,y=0,z=0,sg=1,lej=False):
    o=AN;k0=len(M.EX.get(k,[]))
    if lej: M.torno(k,[(0,o-.03),(.16,o-.03),(.272,o-.012),(RY-.02,o-.006),(RY,o-.03,'huella'),(RY,-o+.03,'huella'),(.2,-o,'hule')],n,'rin',(0,0,0),'z',uvc)
    else:
        M.torno(k,[(.226,o-.030),(.232,o-.014),(.248,o-.020),(.262,o-.004),(.274,o-.008),(.279,o-.002),(.322,o+.003),(.350,o-.006),(RY-.003,o-.022),(RY,o-.038,'huella'),(RY,-o+.038,'huella'),(.345,-o+.004,'hule'),(.27,-o+.004,'hule')],n,'rin',(0,0,0),'z',uvc)
        M.torno(k,[(.222,o-.11,'acero'),(.226,o-.030,'acero')],20,'acero');M.torno(k,[(0,o-.11),(.24,o-.11)],16,'disco',(0,0,0),'z',lambda r,a:(.5+r/.24/2*np.cos(a)*.62,.5-r/.24/2*np.sin(a)*.62))
        zc_=lambda r:o-.022-.012*np.clip((r-.06)/.17,0,1)+.006*np.exp(-(r/.05)**2);A=lambda r,g:np.array([r*np.cos(np.radians(g)),r*np.sin(np.radians(g)),zc_(r)])
        for i in range(5):
            b=90+72*i;I=[(.226,10.5),(.20,9.0),(.15,9.5),(.118,15),(.094,30),(.088,36)]
            for g in(1,-1):
                for (r0,a0),(r1,a1) in zip(I,I[1:]):
                    P=[A(r0,b),A(r0,b+g*a0),A(r1,b+g*a1),A(r1,b)];U=[uvc(r0,np.radians(b)),uvc(r0,np.radians(b+g*a0)),uvc(r1,np.radians(b+g*a1)),uvc(r1,np.radians(b))]
                    for w_ in range(4): P[w_]=P[w_]-(0,0,.010) if w_ in(1,2) else P[w_]
                    N_=[normaliza(np.array((-np.sin(np.radians(b))*g*.38*w,np.cos(np.radians(b))*g*.38*w,1.))) for w in(0,1,1,0)]
                    c2(k,P,'rin',U,(0,0,1),N_);q=[P[1],P[2],P[2]-(0,0,.055),P[1]-(0,0,.055)];c2(k,q,'acero',[(.2,.1),(.8,.1),(.8,.95),(.2,.95)],(q[0]+q[1])/2-A(.15,b+g*36)*0-np.r_[(A((r0+r1)/2,b))[:2],q[0][2]])
                c2(k,[A(.088,b),A(.088,b+g*36)-(0,0,.010),(0,0,zc_(0))],'rin',[uvc(.088,np.radians(b)),uvc(.088,np.radians(b+g*36)),(.5,.5)],(0,0,1),[(0,0,1)]*3)
            p=A(.066,b+36);M.torno(k,[(.006,.006),(.0115,.001),(.012,-.012)],6,'perno',tuple(p))
        M.torno(k,[(0,zc_(0)+.010),(.024,zc_(0)+.006),(.030,zc_(0)-.008)],12,'rin',(0,0,0),'z',uvc)
    for j in range(k0,len(M.EX[k])):
        p,nn,uv,hh=M.EX[k][j]
        if sg<0: p=(p*[1,1,-1])[::-1];nn=(nn*[1,1,-1])[::-1];uv=uv[::-1]
        M.EX[k][j]=(p+[x,y,z],nn,uv,hh)
llanta('wheel',30);M.EX['wheelR']=list(M.EX['wheel'])
for s in Zs: llanta('far',12,XF,RY,s*ZW,s,True);llanta('far',12,XT,RY,s*ZW,s,True)
# ---- la trompa: una plancha apenas curva con la parrilla y los faros hundidos
XP_=lambda z:2.374-.070*z*z;Pf=lambda x,y,d=0.:np.array((XP_(float(mz(x)))+d,float(mfy(y)),float(mz(x))));ut=lambda x,y:((min(x,629-x)-70)/244.5,(y-205)/107)
def pq(k,x0,x1,y0,y1,h,d=0.,uv=None,d1=None):
    e=d if d1 is None else d1;N_=[normaliza(np.array((1,0,.14*float(mz(x))))) for x in(x0,x1,x1,x0)];p=[Pf(x0,y1,e),Pf(x1,y1,e),Pf(x1,y0,d),Pf(x0,y0,d)];c2(k,p,h,[ut(x0,y1),ut(x1,y1),ut(x1,y0),ut(x0,y0)] if uv is None else uv,(1,0,0),N_)
U1=[(0,1),(1,1),(1,0),(0,0)];esp=lambda x:629-x
xs=[70,77,137,148,200,257,314.5,372,429,481,492,552,559];ys=[205,214,215,276,288,312]
for a,b in zip(xs,xs[1:]):
    for e,f in zip(ys,ys[1:]):
        if 148<=a and b<=481 and 214<=e and f<=288: continue
        if (a in(77,492)) and e==215: continue
        pq('body',a,b,e,f,'trompa')
for a,b in zip([70,200,314.5,429],[200,314.5,429,559]): pq('far',a,b,205,312,'trompa')
for a,b in zip([148,257,372],[257,372,481]): pq('body',a,b,214,288,'radiador',-.05,U1)
def paredes(x0,x1,y0,y1,d0,d1,h,N=1):
    for (xa,ya),(xb,yb),n in(((x0,y0),(x1,y0),(0,-1,0)),((x0,y1),(x1,y1),(0,1,0)),((x0,y0),(x0,y1),(0,0,-1)),((x1,y0),(x1,y1),(0,0,1))): c2('body',[Pf(xa,ya,d0),Pf(xb,yb,d0),Pf(xb,yb,d1),Pf(xa,ya,d1)],h,[(0,0),(1,0),(1,1),(0,1)],n)
for a,b in zip([148,257,372],[257,372,481]):
    for y_,n in((214,-1),(288,1)): c2('body',[Pf(a,y_),Pf(b,y_),Pf(b,y_,-.05),Pf(a,y_,-.05)],'hueco',U1,(0,n,0))
for x_,n in((148,-1),(481,1)): c2('body',[Pf(x_,214),Pf(x_,288),Pf(x_,288,-.05),Pf(x_,214,-.05)],'hueco',U1,(0,0,n))
def barra(x0,x1,y0,y1,d0,d1,h,hl,caras='fabid'):
    if 'f' in caras: pq('body',x0,x1,y0,y1,h,d1,U1)
    for c_,(a,b,n) in dict(a=((x0,y0),(x1,y0),(0,1,0)),b=((x0,y1),(x1,y1),(0,-1,0)),i=((x0,y0),(x0,y1),(0,0,1)),d=((x1,y0),(x1,y1),(0,0,-1))).items():
        if c_ in caras: c2('body',[Pf(*a,d1),Pf(*b,d1),Pf(*b,d0),Pf(*a,d0)],hl,[(.1,.1),(.9,.1),(.9,.9),(.1,.9)],n)
for i in range(3):
    y0,y1=yy[2*i],yy[2*i+1]
    for j in range(5):
        a=149.7+66.4*j;b=a+64;g=3.
        barra(a,b,y0,y0+g,-.032,.002,'marco','marcoD','fb');barra(a,b,y1-g,y1,-.032,.002,'marco','marcoD','fa');barra(a,a+g,y0+g,y1-g,-.032,.002,'marco','marcoD','fd');barra(b-g,b,y0+g,y1-g,-.032,.002,'marco','marcoD','fi')
        for t in(.33,.68): barra(a+64*t-.55,a+64*t+.55,y0+g,y1-g,-.03,-.010,'varilla','marcoD','f')
        ym=(y0+y1)/2;barra(a+g,b-g,ym-.6,ym+.6,-.03,-.006,'varilla','marcoD','fa')
def tubof(k,P,r,n,h,d=0.,cierra=False): M.tubo(k,[Pf(x,y,d) for x,y in P],r,n,h,cierra=cierra)
def arco_(cx,cy,r,a0,a1,n=4): return [(cx+r*np.cos(t),cy+r*np.sin(t)) for t in np.radians(np.linspace(a0,a1,n))]
tubof('body',[(71,311),(71,260)]+arco_(79,213.5,8,180,270)+[(200,205.8),(314.5,205.8),(429,205.8)]+arco_(550,213.5,8,270,360)+[(558,260),(558,311)],.0065,5,'cromo',.001)
tubof('body',[(141,282)]+arco_(150,284,9,180,90)+[(240,293.4),(314.5,293.4),(389,293.4)]+arco_(479,284,9,90,0)+[(488,282)],.005,4,'cromo',.001)
for s in(0,1):
    q=(lambda x:x) if s==0 else esp;ca,cb=sorted((q(77),q(137)));paredes(ca,cb,215,276,0,-.045,'marcoD');pq('body',ca,cb,215,276,'marcoD',-.045,U1);zc=float(mz(q(107)));yc=float(mfy(245.5));x0=XP_(zc)
    sq=arco_(ca+6,221,6,180,270,3)+arco_(cb-6,221,6,270,360,3)+arco_(cb-6,270,6,0,90,3)+arco_(ca+6,270,6,90,180,3);tubof('body',sq,.0055,4,'cromo',.001,True)
    M.torno('body',[(.083,-.010,'cromo'),(.090,.002,'cromo'),(.096,-.006,'cromo'),(.098,-.045,'marcoD')],20,'cromo',(x0-.004,yc,zc),'x')
    for k,n,xo in(('head',20,x0-.012),('far',8,x0+.004)):
        t=(np.arange(n)+.5)*2*np.pi/n;C=np.array((xo+(.014 if k=='head' else 0),yc,zc));mi=[(xo+(.010 if k=='head' else 0),yc+.05*np.sin(a),zc+.05*np.cos(a)) for a in t];bo=[(xo,yc+.085*np.sin(a),zc+.085*np.cos(a)) for a in t];uf=lambda a,f:(.5-.5*f*np.cos(a),.5-.5*f*np.sin(a))
        for i in range(n):
            j=(i+1)%n;a,b=t[i],t[j];nn=lambda a,f:normaliza(np.array((1,f*np.sin(a),f*np.cos(a))))
            if k=='far': c2(k,[C,bo[i],bo[j]],'faro',[(.5,.5),uf(a,1),uf(b,1)],(1,0,0))
            else: c2(k,[C,mi[i],mi[j]],'faro',[(.5,.5),uf(a,.59),uf(b,.59)],(1,0,0),[(1,0,0),nn(a,.18),nn(b,.18)]);c2(k,[mi[i],bo[i],bo[j],mi[j]],'faro',[uf(a,.59),uf(a,1),uf(b,1),uf(b,.59)],(1,0,0),[nn(a,.18),nn(a,.35),nn(b,.35),nn(b,.18)])
    ca,cb=sorted((q(78.5),q(135)));pq('body',ca,cb,288,305.5,'direc',.006,U1);tubof('body',[(ca-1,287),(cb+1,287),(cb+1,306.5),(ca-1,306.5)],.005,4,'cromo',.002,True)
    zz=s and -1 or 1;e0=Pf(q(70),205);e1=Pf(q(70),312);c2('body',[(2.312,e0[1]+.01,zz*.934),(2.312,e1[1]-.1,zz*.934),(2.17,e1[1]-.1,zz*.958),(2.17,e0[1]+.01,zz*.940)],'azul',U1,(0,0,zz));e0=Pf(q(70),205);e1=Pf(q(70),312);c2('body',[e0,e1,(2.312,e1[1],zz*.938),(2.312,e0[1],zz*.938)],'marco',U1,(0,0,zz));c2('far',[e0,e1,(2.312,e1[1],zz*.938),(2.312,e0[1],zz*.938)],'marco',U1,(0,0,zz))
# ---- las defensas: un perfil que barre todo el ancho y dobla en las puntas
def defensa(k,x_,sg,xfin,yt,esc,mu):  # x_: cuánto sale según z; perfil: (hacia afuera, alto, v)
    zs=np.r_[np.linspace(0,.80,4 if k=='body' else 2),[.90,.955,.99] if k=='body' else [.95]];pl=[(x_(z),z) for z in zs]+([(x_(.99)-sg*.035,1.006)] if k=='body' else [])+[(xfin,1.009)];pl=[(x,-z) for x,z in pl[:0:-1]]+pl;pl=np.array(pl)
    PF=[(-.075,.004,0),(-.012,.004,.06),(0,-.004,.12),(-.002,-.018,.2),(-.007,-.025,.24),(-.008,-.098,.46),(0,-.104,.5),(0,-.113,.56),(-.008,-.120,.6),(-.018,-.155,.82),(-.050,-.197,.97),(-.13,-.199,1)] if k=='body' else [(-.06,.004,0),(0,0,.12),(-.006,-.1,.5),(-.018,-.155,.82),(-.06,-.198,1)]
    t=np.gradient(pl,axis=0);n=np.c_[t[:,1],-t[:,0]];n/=np.linalg.norm(n,axis=1,keepdims=True);n*=np.sign(n[len(n)//2,0])*sg;P=np.array([[(a[0]+m[0]*o*(1 if 1<i<len(pl)-2 or o>-.03 else .6),yt+h*esc,a[1]+m[1]*o*(1 if 0<i<len(pl)-1 or o>-.03 else .6)) for o,h,_ in PF] for i,(a,m) in enumerate(zip(pl,n))]);pn=[]
    for j in range(len(PF)): a=PF[max(j-1,0)];b=PF[min(j+1,len(PF)-1)];w=np.array((-(b[1]-a[1]),(b[0]-a[0])));pn.append(w/np.linalg.norm(w))
    for i in range(len(pl)-1):
        for j in range(len(PF)-1):
            N_=[(n[a][0]*pn[b][0],pn[b][1],n[a][1]*pn[b][0]) for a,b in((i,j),(i+1,j),(i+1,j+1),(i,j+1))];c2(k,[P[i,j],P[i+1,j],P[i+1,j+1],P[i,j+1]],'defensa',[(.2,PF[j][2]),(.8,PF[j][2]),(.8,PF[j+1][2]),(.2,PF[j+1][2])],np.mean(N_,0)+1e-6,N_)
    for i,g in((0,-1),(len(pl)-1,1)): c2(k,P[i],'acero',[(.5,.5)]*len(PF),(0,0,g) if False else (-sg,0,0))
    if k=='body':
        for z,h in mu:
            for g in Zs: c_=(x_(abs(z))-sg*(.008 if h>-.1 else .020),yt+h,g*z);M.torno(k,[(0,sg*.010),(.008,sg*.008),(.013,0)],7,'perno',c_,'x')
xf=lambda z:float(np.interp(z,(0,.2,.4,.6,.8,.9,.93,.96,.99),(2.430,2.428,2.423,2.413,2.399,2.383,2.373,2.353,2.315)));xr=lambda z:-float(np.interp(z,(0,.4,.7,.86,.93,.96,.99),(2.426,2.424,2.419,2.413,2.405,2.392,2.345)))
B_=lambda f,L:[(abs(float(f(a))),float(h)) for a,h in L]
for k in('body','far'): defensa(k,xf,1,float(mx(62)),.524,1,B_(mz,[(95,-.068),(228,-.060),(228,-.168)]));defensa(k,xr,-1,float(mx(1177)),.521,.93,B_(mza,[(131,-.055),(217,-.055),(131,-.155),(217,-.155)]))
for x0,x1 in((2.16,2.34),(-2.34,-2.20)): M.caja('body',(x0,x1),(.365,.51),(-.84,.84),'hueco','')
M.caja('body',(1.98,2.0),(.28,.93),(-.60,.60),'hueco');M.caja('far',(2.16,2.33),(.33,.52),(-.9,.9),'hueco','');M.caja('far',(-2.34,-2.2),(.34,.51),(-.9,.9),'hueco','')
# ---- cintas que van pegadas a la lata: molduras, filos de las ruedas, junta de los vidrios
def junto(P2,eje,sg,alto=.0,mn=0.):  # puntos sobre la lata y hacia dónde mira ahí
    P2=np.asarray(P2,float);e=.012;f=lambda d:rayo(TP,eje,P2+d,sg);a=f((0,0));m=(np.abs(a)>8)|(np.abs(a)<mn)
    if m.any(): i=np.arange(len(a));a[m]=np.interp(i[m],i[~m],a[~m])
    def der(d):
        u,v=f(np.array(d)),f(-np.array(d));g=np.where((np.abs(u)<8)&(np.abs(v)<8),(u-v)/(2*e),0);return np.clip(g,-1.2,1.2)
    o=[i for i in range(3) if i!=eje];p=np.zeros((len(P2),3));n=np.zeros((len(P2),3));p[:,o]=P2;p[:,eje]=a;n[:,eje]=sg;n[:,o[0]]=-der((e,0))*sg;n[:,o[1]]=-der((0,e))*sg;n=normaliza(n);return p+n*alto,n
def parte(L,paso): 
    L=np.array(L,float);o=[L[0]]
    for a,b in zip(L,L[1:]): n=max(1,int(np.ceil(np.hypot(*(b-a))/paso)));o+=[a+(b-a)*(i+1)/n for i in range(n)]
    return np.array(o)
def cinta(k,P,N,w,h,hoja,cierra=False,inv=False):
    m=len(P);t=np.array([normaliza((P[(i+1)%m]-P[i-1]) if cierra or 0<i<m-1 else P[min(i+1,m-1)]-P[max(i-1,0)]) for i in range(m)]);l=normaliza(np.cross(t,N))*(-1 if inv else 1);S_=[(-.5,-.003,0),(-.36,h,.14),(.36,h,.86),(.5,-.003,1)]
    for i in range(m if cierra else m-1):
        j=(i+1)%m
        for (a,ha,va),(b,hb,vb) in zip(S_,S_[1:]): q=[P[i]+l[i]*a*w+N[i]*ha,P[j]+l[j]*a*w+N[j]*ha,P[j]+l[j]*b*w+N[j]*hb,P[i]+l[i]*b*w+N[i]*hb];nn=[normaliza(N[z]+l[z]*c_*.8) for z,c_ in((i,a),(j,a),(j,b),(i,b))];c2(k,q,hoja,[(.2,va),(.8,va),(.8,vb),(.2,vb)],N[i],nn)
lado=lambda L,g,paso=26:np.stack([mx(parte(L,paso)[:,0]),my(parte(L,paso)[:,1])],1)
AD=[(107,352),(107,300),(110,280),(118,266),(130,257),(150,252),(180,250),(210,249),(250,250),(275,253),(295,263),(307,280),(315,300),(325,335),(333,361)];AT=[(620+x,y) for x,y in [(207,353),(210,320),(213,295),(220,275),(232,262),(250,255),(300,251),(350,251),(390,254),(410,262),(425,280),(433,300),(438,325),(441,344)]]
def suave(L,n=5):  # por los mismos puntos, sin esquinas
    from scipy.interpolate import splprep,splev
    Q=parte(L,16);t=splprep(Q.T,s=len(Q)*.5)[0];return np.array(splev(np.linspace(0,1,n*6+1),t)).T
def fuera(L,c,d): L=np.array(L,float);t=np.gradient(L,axis=0);n=np.c_[t[:,1],-t[:,0]];n/=np.linalg.norm(n,axis=1,keepdims=True);n*=np.sign(((L-c)*n).sum(1))[:,None];return L+n*d
ARR=[(104,305),(90,305),(80,303),(75,297),(73.5,285),(73,250),(75,237),(81,227),(92,221),(110,219),(200,217)];ARR2=[(200,217),(391,215),(655,214),(682,214)];ARR3=[(691,214),(694,214),(700,214),(1192,213.3)];ABA=[(319,309),(391,309),(655,309.5)];ABA2=[(655,309.5),(682,309.5)];ABA3=[(691,309.5),(694,309.5),(700,309.5),(829,309.5)];ABA4=[(1056,287),(1100,285.5),(1192,283)]
for g in Zs:
    pu_='doorR' if g>0 else 'doorL'
    for L,k_ in((ARR+[(390.5,215)],'body'),([(392,215),(655,214)],pu_),([(656.5,214),(682,214)],'body'),(ARR3,'body'),([(319,309),(399.5,309)],'body'),([(401,309),(655,309.5)],pu_),([(656.5,309.5),(682,309.5)],'body'),(ABA3,'body'),(ABA4,'body')): P,N=junto(lado(L,g),2,g,.001);cinta(k_,P,N,.0235,.006,'moldura',inv=(g<0))
    for L,c_ in((AD,(217,337)),(AT,(945,337))): P,N=junto(lado(fuera(suave(L,7),c_,1.8),g,40),2,g,.004,.93);cinta('body',P,N,.014,.005,'filo')
    P,N=junto(lado([(402,151),(440,100),(473,56),(484,38.5),(500,33.5),(560,31.5),(600,31.5),(630,36),(640,55),(645,100),(648.5,131)],g,20),2,g,.001);cinta(pu_,P,N,.010,.006,'filo')
    P,N=junto(lado([(652,131),(682,131)],g),2,g,.001);cinta('body',P,N,.008,.004,'filo');P,N=junto(lado([(652,155),(682,155)],g),2,g,.001);cinta('body',P,N,.008,.004,'filo')
PF_=[(106,149),(100,141),(104,128),(128,60),(134,46),(146,38),(165,35),(240,33.5),(314.5,33)];PA_=[(113,132),(135,65),(140,48),(158,38),(200,35.5),(250,34),(313.5,33)]
def vidrio(L,f,h,eje,sg,c_):
    E=[(c_*2-x,y) for x,y in L[::-1][1:]];Q=suave(L+E,9);Y=np.array([float(h(v)) for v in Q[:,1]]);Z=np.array([float(f(v)) for v in Q[:,0]]);return junto(np.c_[Y,Z],0,sg,.004)
P,N=vidrio(PF_,mz,mfy,0,1,314.5);cinta('body',P,N,.026,.007,'junta',inv=True)
b_=[(.815,.918,1.172),(.775,.948,1.150),(.72,.974,1.141),(.65,.994,1.137),(.55,1.011,1.135),(.4,1.024,1.134),(.2,1.036,1.134),(0,1.041,1.135)];b_=b_+[(-z,x,y) for z,x,y in b_[::-1][1:]];P=np.array([(x,y,z) for z,x,y in b_]);N=np.array([normaliza(np.array((.77,.64,.12*np.sign(z)*(abs(z)/.7)**3))) for z,_,_ in b_]);cinta('body',P+N*.001,N,.034,.009,'junta')
P,N=vidrio(PA_+[(313.5,33)][:0],mza,may,0,-1,313.5);cinta('body',P,N,.024,.005,'junta');P,N=junto(np.c_[np.full(13,float(may(132.6))),np.linspace(-.745,.745,13)],0,-1,.004);cinta('body',P,N,.020,.005,'junta',inv=True)
for g in Zs:
    for L,c_,zi in((AD,(217,337),.60),(AT,(945,337),.58)):
        Q=fuera(suave(L,3),c_,1.);p=np.c_[mx(Q[:,0]),my(Q[:,1])];ce=p.mean(0)
        for a,b in zip(p,p[1:]): c2('body',[(*a,g*.945),(*b,g*.945),(*b,g*zi),(*a,g*zi)],'hueco',U1,(ce[0]-(a+b)[0]/2,ce[1]-.2-(a+b)[1]/2,0));c2('body',[(*a,g*zi),(*b,g*zi),(ce[0],float(my(352)),g*zi)],'hueco',[(0,0),(1,0),(.5,1)],(0,0,g))
# ---- la compuerta y las luces de atrás
xat=lambda y,z:float(rayo(TB,0,[(y,z)],-1)[0]);ZZ=[0,.3,.6,.80,.852,.90,.935,.965];YY=[213,222,250,275,300,313]
def xat2(y,z):
    x=min(xat(y+e,z-d) for d in(-.02,0,.02) for e in(-.02,0,.02,.05));return x if x<-2.2 else -2.352
GX=np.array([[xat2(float(may(y)),z) for z in ZZ] for y in YY])-.005
for g in Zs:
    for i in range(len(YY)-1):
        for j in range(len(ZZ)-1):
            P=[(GX[a,b],float(may(YY[a])),g*ZZ[b]) for a,b in((i,j),(i,j+1),(i+1,j+1),(i+1,j))];U=[((float(AX_(-ZZ[b]))-57)/256.5,(YY[a]-212)/102) for a,b in((i,j),(i,j+1),(i+1,j+1),(i+1,j))];N_=[normaliza(np.array((-1,0,g*max(0,ZZ[b]-.88)*6))) for b in(j,j+1,j+1,j)]
            for k in('body','far'): c2(k,P,'porton',U,(-1,0,0),N_)
    y0,y1=float(may(278.5)),float(may(229.5));ym=(y0+y1)/2;PL=[(xat2(ym,.855)-.012,.858),(xat2(ym,.93)-.016,.93),(-2.364,.976),(-2.336,1.006),(float(mx(1180)),1.0),(float(mx(1163)),1.0)]
    for i in(3,4,5): PL[i]=(PL[i][0],float(rayo(TB,2,[(min(PL[i][0],-2.24),ym)],1)[0])+.009 if i>3 else 1.004)
    L_=np.r_[0,np.cumsum(np.hypot(*np.diff(np.array(PL),axis=0).T))];Us=np.interp(L_,(0,L_[3],L_[5]),(31,0,-1));Us=np.where(L_<=L_[3],31-31*L_/L_[3],31+31*(L_-L_[3])/(L_[5]-L_[3]))/62;no=[(-1,0,0),(-1,0,.1),(-.9,0,.45),(-.5,0,.85),(-.05,0,1),(0,0,1)]
    for k in('tail','far'):
        for i in range(5):
            a=(Us[i],Us[i+1]) if i!=3 else (.52,Us[4]);c2(k,[(PL[i][0],y0,g*PL[i][1]),(PL[i+1][0],y0,g*PL[i+1][1]),(PL[i+1][0],y1,g*PL[i+1][1]),(PL[i][0],y1,g*PL[i][1])],'cola',[(a[0],1),(a[1],1),(a[1],0),(a[0],0)],(no[i][0]+no[i+1][0],0,g*(no[i][2]+no[i+1][2])),[(no[w][0],0,g*no[w][2]) for w in(i,i+1,i+1,i)])
    for ya,yb in((float(may(215)),float(my(213.3))),(float(may(300.8)),float(my(283)))):
        zl=float(rayo(TB,2,[(float(mx(1186)),yb)],1)[0]);x0=xat2(ya,.92);Pc=np.array([(x0-.008,ya,.90),(x0-.008,ya,.94),(x0-.001,ya,.966),(x0+.020,yb,zl-.006),(float(mx(1188)),yb,zl+.004),(float(mx(1179)),yb,zl+.003)]);Nc=np.array([(-1,0,0),(-1,0,.15),(-.85,0,.5),(-.55,0,.83),(-.1,0,1),(0,0,1.)]);cinta('body',Pc*[1,1,g],normaliza(Nc)*[1,1,g],.0235,.006,'moldura',inv=(g<0))
    O=[(x+o[0]*.002,z+o[2]*.002) for (x,z),o in zip(PL,no)]
    M.tubo('body',[(x,y0-.003,g*z) for x,z in O]+[(x,y1+.003,g*z) for x,z in O[::-1]],.0055,4,'cromo',cierra=True)
    # la lucecita ámbar del guardafango
    P,N=junto([(float(mx(x)),float(my(y))) for x,y in((88,291),(96,291),(96,245),(88,245))],2,g,.0);z_=np.median(rayo(TP,2,[(float(mx(92)),float(my(y))) for y in(255,268,280)],g));P[:,2]=z_+g*.003;c2('body',P,'ambar',[(0,1),(1,1),(1,0),(0,0)],(0,0,g),N);c2('far',P,'ambar',[(0,1),(1,1),(1,0),(0,0)],(0,0,g),N);M.tubo('body',list(P-N*.004),.004,4,'hueco',cierra=True)
# ---- espejos cromados con su base, manijas, chapas y plumas
def espejo(k0,lejos=False):
    for g in Zs:
        k=k0 if lejos else 'doorR' if g>0 else 'doorL'
        P,N=junto([(float(mx(x)),float(my(y))) for x,y in((444,156),(487,156),(480,192),(453,192))],2,g,.0);B0=P-N*.004;B1=P+N*.020;cm=B1.mean(0);B1=cm+(B1-cm)*.80
        if not lejos:
            c2(k,B1,'cromo',[(0,.1),(1,.1),(.9,.4),(.1,.4)],(0,0,g))
            for i in range(4): j=(i+1)%4;q=[B0[i],B0[j],B1[j],B1[i]];c2(k,q,'cromo',[(.2,.9),(.8,.9),(.8,.55),(.2,.55)],np.mean(q,0)-cm)
        xm,ym=float(mx(487)),float(my(133));zi,ze=1.0,1.162;x1=float(mx(505));x0=float(mx(466))                         # el vidrio mira atrás (x1); la cáscara se angosta hacia adelante
        V_=[(x1,ym+b*.079,g*((zi+ze)/2+a*.087)) for a,b in((-.72,1),(.74,1),(1,.70),(1,-.70),(.74,-1),(-.72,-1),(-1,-.70),(-1,.70))];c_=V3(x1,ym,g*(zi+ze)/2);I=[V3(x0-.05,0,0)*(1,0,0)+V3(0,1,1)*(c_+(V3(*v)-c_)*.90) for v in V_];F_=[V3(x0,0,0)*(1,0,0)+V3(0,1,1)*(c_+(V3(*v)-c_)*(.42,.55)[0]+V3(0,-.012,-g*.02)) for v in V_]
        c2(k,V_,'cromo',[(.5,.5)]*8,(-1,0,0));c2(k,[V3(-.002,0,0)+c_+(V3(*v)-c_)*.90 for v in V_],'espejo',[(.14,0),(.87,0),(1,.15),(1,.85),(.87,1),(.14,1),(0,.85),(0,.15)],(-1,0,0))
        for A_,C_ in(((V_,F_),) if lejos else ((V_,I),(I,F_))):
            for i in range(8): j=(i+1)%8;q=[V3(*A_[i]),V3(*A_[j]),V3(*C_[j]),V3(*C_[i])];c2(k,q,'cromo',[(.5,float(np.clip(.5-(w[1]-ym)/.19+.10*(w[0]<x1-.01 and w[0]>x0-.02),0,1))) for w in q],np.mean(q,0)-V3(*c_)+V3(.02,0,0))
        c2(k,F_,'cromo',[(.5,float(np.clip(.5-(w[1]-ym)/.19,0,1))) for w in F_],(1,0,0))
        q=V3(*cm);M.tubo(k,[q,q+V3(0,.03,g*.03),(float(mx(470)),ym-.062,g*(zi+.03))],.009,3 if lejos else 6,'cromo')
espejo('body');espejo('far',True)
for g in Zs:
    dk='doorR' if g>0 else 'doorL';P,N=junto([(float(mx(x)),float(my(y))) for x,y in((601,166.5),(640,166.5))],2,g,.026);M.tubo(dk,[P[0],(P[0]+P[1])/2+N[0]*.002,P[1]],(.0095,.0085,.011),6,'cromo',True)
    for p,n,r in((P[0],N[0],.010),(P[1],N[1],.014)): M.tubo(dk,[p,p-n*.030],r,6,'cromo')
    Q,N=junto([(float(mx(x)),float(my(y))) for x,y in((641,173.5),(628,226))],2,g,0)
    for p,n,r,h in((Q[0],N[0],.017,.022),(Q[1],N[1],.011,.005)): M.tubo(dk,[p-n*.004,p+n*h],r,9,'cromo',True)
def pluma(P,A_):
    def so(L,h): 
        q=np.array([(float(mfy(y)),float(mz(x))) for x,y in L]);p,n=junto(q,0,1,h);return list(p)
    M.tubo('body',so(P,.016),.0055,4,'negro');M.tubo('body',so(A_,.026),(.009,.006,.005),4,'negro')
for zs_,zp in(((.64,.43,.23),.15),((0,-.20,-.40),-.48)):
    G_=lambda z,y:V3(float(np.interp(abs(z),(0,.2,.4,.65),(1.036,1.033,1.022,.99)))-(y-1.14)*.81,y,z)+V3(.77,.64,0)*.016
    a,b,c_=[G_(z,y) for z,y in zip(zs_,(1.160,1.166,1.172))];M.tubo('body',[a,b,c_],.0055,4,'negro');p=V3(1.085,1.128,zp);M.tubo('body',[p,(p+b)/2+V3(.010,.010,0),b+V3(.008,.006,0)],(.011,.007,.005),4,'negro')
# ---- por debajo: el escape a la izquierda, el cardán con su eje y las hojas de resorte
ye=float(my(357));M.tubo('body',[(1.2,.275,-.30),(-.6,.275,-.32),(float(mx(1000)),.30,-.55),(float(mx(1045)),ye,-.84),(float(mx(1085)),ye,-.88)],(.028,.028,.03,.033,.033),7,'chasis');M.tubo('body',[(float(mx(1060)),ye,-.86),(float(mx(1112)),ye-.002,-.90)],.036,9,'acero');a=np.arange(9)*2*np.pi/9;xe=float(mx(1112))
c2('body',[(xe-.004,ye+.031*np.sin(t),-.90+.031*np.cos(t)) for t in a],'hueco',[(.5,.5)]*9,(-1,0,0));M.tubo('body',[(1.0,.27,0),(-1.33,.33,0)],.035,6,'chasis');M.tubo('body',[(XT,RY,-.7),(XT,RY,-.14),(XT,RY,0),(XT,RY,.14),(XT,RY,.7)],(.04,.05,.13,.05,.04),7,'chasis');M.tubo('body',[(XF,RY-.05,-.7),(XF,RY-.05,.7)],.045,5,'chasis')
for g in Zs: M.caja('body',(-2.1,2.1),(.265,.36),(g*.42-.04,g*.42+.04),'chasis')
M.caja('body',(-.72,1.05),(.262,.30),(-.90,.90),'hueco');M.caja('body',(-2.2,2.0),(.33,.345),(-.60,.60),'hueco')
# ---- por dentro de la cabina
LT=M.LIN.copy();LT[1:8]+=[(-.030,-.01),(-.034,-.01),(-.038,-.012),(-.03,-.03),(-.02,-.035),(0,-.035),(0,-.035)];LT[8:11,1]-=.035;M.LIN=LT;M.cabina(((.05,.62),(.50,.72)),((-.13,.06),(.62,1.20)),((.72,.95),(.86,1.06)),(.52,1.02,-.40),[float(my(343)),.46,.70,.90,1.02,1.13,1.30,1.50,1.615],.70)
M.LIN=D['LIN']
for g in Zs:
    for i in range(0,11): a,b,c_,d_=D['LIN'][i],D['LIN'][i+1],LT[i+1],LT[i];e=lambda p,d=.03:(p[0],p[1],g*(float(M.piel(p[1]))-d));c2('body',[e(a),e(b),e(c_,.05),e(d_,.05)],'fondo',U1,(0,0,g),dos=True)
M.hoja('asiento',gr(112,84),.10)
def dens(pz,c,l):
    az=abs(c[2]);X,Y=c[0],c[1]
    if pz=='far': return .95 if l in(4,5) else .6 if l!=3 else .1
    if pz!='body': return 1. if l in(4,5) and az>.6 else .2
    if l==3: return .08
    for x in(XF,XT):
        if np.hypot(X-x,Y-RY)<.48 and az<.92 and Y<.80: return .10
    if Y<.36 and az<.9: return .12
    if l==0 and X>2 or l==1 and X<-2.25 and Y<.90: return .12
    if X<-.30 and X>-2.29 and az<.84 and Y<1.08: return .36
    return 1. if l in(4,5) else .62
LV=[(430,150),(423,147),(420,139),(425,128),(488,51),(497,44),(512,41),(600,40),(618,42),(627,52),(632,75),(634,110),(632,138),(622,149),(600,150)];esf=lambda L,c_:L+[(2*c_-x,y) for x,y in L[::-1]]
BANDA=[(73,290),(73,245),(76,236),(82,227),(94,221),(110,219),(200,217),(391,215),(1192,213.5),(1230,213),(1230,282),(1055,287),(829,309.5),(319,309),(107,305),(90,305),(80,303),(75,297)]
GF=esf([(106,150),(100,141),(104,128),(128,60),(134,46),(146,37),(165,32),(314,30)],314.5);GF=GF[:-1]+[(523,150),(450,153),(314.5,155),(180,153)];GA=esf([(114,133),(135,66),(141,49),(159,38),(313,33)],313.5)
def pinta(p,s,pi):
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);v=s.max(1);n=len(p);g=np.full(n,.88,np.float32);em=np.zeros(n);mk=np.ones(n,np.float32);o=np.tile(lin(np.array(G3)),(n,1)).astype(np.float32);lx,ly=PX(X),PY(Y);q2=np.c_[lx,ly];fx_,fy_=FX(Z),FY(Y);atx,aty=AX_(Z),AY(Y);dd=lambda P,L:dist(P/10,np.array(L,float)/10)*10
    la=(np.abs(NZ)>.3)&(A>.60);lb=(A>.60)&(lx>415)&(lx<640)&(ly>36)&(ly<160)&(NY<.8)
    ban=(A>.84)&(dd(q2,BANDA)>0)
    at=(X<-.10)&(X>-.50)&(Y>1.0)&(NX<-.3)&(aty>133.5)&(aty<157);esq=la&(lx>652.5)&(lx<700)&(ly>131)&(ly<155)
    plata=ban|at|esq;o[plata]=lin(np.array(PLATA));mk[plata]=0;g[plata]=.62
    # las juntas: sale de lo oscuro que trae Tripo, menos donde se alisó la lata
    k=np.nonzero(~plata)[0];r=np.ones(n);tapado=(A>.8)&(lx>305)&(lx<392)&(ly<215)|(A>.8)&(lx>430)&(lx<560)&(ly>145)&(ly<215)|(A>.8)&(lx>585)&(lx<655)&(ly>155)&(ly<190);r[k]=(v[k]+4)/(media(p,v,k)+4);ju=(r<.62)&(NY>.4)&(X>1.2)&(Y>.9);f=np.where(ju,np.clip(r*1.15,.28,.75),1.)
    pu=la&(pi!=1)&(np.abs(dist(np.c_[X,Y],LIN_))<.0045)&(ly>28);f=np.where(pu,.18,f);ca=la&(lx>683)&(lx<689.5)&(ly>154);f=np.where(ca,.08,f);o*=np.power(f,1.5)[:,None].astype(np.float32);g=np.where(f<.5,.12,g)
    # la tapa de la gasolina, solo a la derecha
    t=(Z>.8)&(np.abs(dd(q2,[(776,254),(779,251),(806,251),(810,255),(807,296),(804,299),(778,299),(775,296)]))<.9);o[t]*=.28
    pis=(X<-.32)&(X>-2.28)&(A<.80)&(NY>.6)&(Y<YF+.035);w=(Z[pis]+1)/.098;u=w%1;c_=np.where((u<.10),.30,np.where((u>.42)&(u<.58),1.12,.9))*(1+.10*np.sin(X[pis]*7+np.floor(w)*2.1)*np.sin(X[pis]*23+np.floor(w)))*(1+.03*rng.normal(size=pis.sum()));o[pis]=lin(np.clip(np.array((116,106,94))*c_[:,None],0,255));mk[pis]=.0;g[pis]=.12
    bal=(X<-.32)&(X>-2.29)&(A<.84)&(Y<1.07)&(Y>YF-.05)&~pis&(pi!=1);o[bal]*=(.80+.20*np.clip((Y[bal]-YF)/.5,0,1))[:,None];g[bal]=.45
    cer=np.where(X>.2,XF,XT);rw=np.hypot(X-cer,Y-RY)+1e-6;ce=((X-cer)*NX+(Y-RY)*NY)/rw;arco=((rw<.60)&(Y<.82)&((ce<-.5)|(A<.90))|(A>.5)&((dd(q2,AD)>-.6)|(dd(q2,AT)>-.6)))&~bal&~pis
    bajo=((Y<.245)|(NY<-.6)&(Y<.42)|(Y<.36)&(A<.86))&~pis;ne=arco|bajo;o[ne]=lin(np.array((23,23,24.)))*(.7+.6*rng.random((ne.sum(),1)));mk[ne]=0;g[ne]=.05
    vl=lb&(dd(q2,LV)>0);vf=(NX>.25)&(X>.1)&(X<1.15)&(Y>1.07)&(dd(np.c_[fx_,fy_],GF)>0);va=(NX<.5)&(X<.15)&(X>-.45)&(Y>1.2)&(dd(np.c_[atx,aty],GA)>0);vid=vl|vf|va;o[vid]=lin(np.array((34,39,45)))*(1+.5*np.clip((Y[vid]-1.35)*3,-.4,.6))[:,None];g[vid]=1;mk[vid]=0
    gm=lb&~vl&(dd(q2,LV)>-3.4)|vl&(lejos_(q2,[(495,42),(476,118),(470,150)])<2.0);gm|=va&((np.abs(atx-249)<1.6)|(np.abs(atx-313.5)<1.6)|(np.abs(atx-377)<1.6));o[gm]=lin(np.array((17,17,18)));mk[gm]=0;g[gm]=.2
    far=(pi==3)&(A>.84)&(np.abs(NZ)>.2)&~ne;cr=np.zeros(n,bool)
    for L in(ARR,ARR2+ARR3[1:],ABA+ABA3[1:],ABA4): cr|=far&(lejos_(q2,L)<2.6)
    cr|=(pi==3)&la&(lejos_(q2,[(402,151),(473,56),(484,38.5),(500,33.5),(600,31.5),(630,36),(640,55),(648.5,131)])<1.6);o[cr]=lin(np.array((206,206,206)));mk[cr]=0;g[cr]=.7
    rej=(pi==0)&(NY>.5)&(Y>1.08)&(Y<1.16)&(X>1.075)&(X<1.115)&(A<.60)&((Z*100+500)%4.4<3.1);o[rej]=lin(np.array((14,14,15)));mk[rej]=0;g[rej]=.05
    return o,g,mk,em
LIN_=D['LIN']
M.reserva(1400);print('mano',{k:len(v) for k,v in M.EX.items()})
M.hornea(dens,pinta,(820,780,740,700,660,620,580,540,500,460,420,380,340,300),.34)
R_=lambda v:[round(float(a),4) for a in v]
M.guarda(OUT,dict(negra=True,luces=1,wheel=dict(r=RY,pos=[R_((x,RY,s*ZW)) for x in(XF,XT) for s in(1,-1)]),doors=[dict(side=s,hinge=R_((M.LIN[:,0].max(),.6,s*.95))) for s in(1,-1)]),(38,98,160))
