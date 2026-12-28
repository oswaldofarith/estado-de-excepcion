# 2) la cara de la hoja sobre la carta frontal (ojos cafés, cejas, boca y barba corta nítidos), y retoques de la textura:
#    mancha clara del cuello abierto, barba corta de la quijada, tono de piel, jean gastado y relieve horneado
import sys, json, numpy as np
from PIL import Image, ImageDraw, ImageFilter
N=2048
def blur(a,s):  # desenfoque gaussiano por canal
    a=np.asarray(a,np.float32); r=int(3*s+1); k=np.exp(-.5*(np.arange(-r,r+1)/s)**2); k/=k.sum()
    def ax(v,e):
        p=[(0,0)]*v.ndim; p[e]=(r,r); q=np.pad(v,p,mode='edge'); n=q.shape[e]
        F=np.fft.rfft(q,n+2*r,axis=e); K=np.fft.rfft(k,n+2*r); sh=[1]*v.ndim; sh[e]=-1
        o=np.fft.irfft(F*K.reshape(sh),n+2*r,axis=e); return np.take(o,np.arange(2*r,2*r+v.shape[e]),axis=e).astype(np.float32)
    return ax(ax(a,0),1)
def rellena(a,mk,n=60):  # extiende el color de la máscara hacia afuera
    a=a.astype(np.float32).copy(); m=mk.astype(np.float32); o=a*m[...,None]; w=m.copy()
    for s in (1.5,3,6,12,24,48):
        bo=blur(o,s); bw=blur(w,s); h=w<.5; ok=h&(bw>.02); o[ok]=bo[ok]/bw[ok][:,None]; w[ok]=1
    return o
def suave(x,a,b): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def spline(p,n=300,cierra=False):
    p=[np.array(q,float) for q in p]; p=[p[-1]]+p+[p[0],p[1]] if cierra else [2*p[0]-p[1]]+p+[2*p[-1]-p[-2]]; o=[]
    for i in range(1,len(p)-2):
        for t in np.linspace(0,1,40,endpoint=False):
            a,b,c,d=p[i-1:i+3]; o.append(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    o=np.array(o+[p[-2]]); s=np.r_[0,np.cumsum(np.hypot(*np.diff(o,axis=0).T))]; q=np.linspace(0,s[-1],n); return np.c_[np.interp(q,s,o[:,0]),np.interp(q,s,o[:,1])]
mix=lambda a,b,t: a+(b-a)*t[...,None]
L=np.array([.3,.59,.11])
PIEL=np.array([1.075,1.035,.985]) # del rosado de Tripo al trigueño de la hoja
# ---- barba corta: pelitos sueltos a lo largo de la quijada, dibujados según su lugar en el cuerpo (0 a 1)
def azar(a,b): v=np.sin(a*127.1+b*311.7)*43758.5453; return v-np.floor(v)
def barba(x,y,z):
    az=np.abs(z); yj=np.interp(x,[.002,.008,.020,.030,.040,.055],[.392,.368,.355,.3485,.3455,.3440]) # la orilla de la quijada
    d=y-yj+.0022*np.sin(np.arctan2(z,x)*23)+.0012*np.sin(z*2100); zona=suave(d,-.009,-.001)*(1-suave(d,.007,.019))*suave(x,.001,.010)*(1-suave(y,.386,.402))
    r=np.hypot(x,z); u=np.arctan2(z,x)*.045; v=y; pel=np.zeros_like(x)
    for k,(du,dv,inc) in enumerate(((.00125,.0052,.22),(.00155,.0043,-.14))):
        fila=np.floor(v/dv+k*.37); fv=v/dv+k*.37-fila; uu=u/du+fila*.618+(fv*inc*dv/du)*np.sign(z)*-1; col=np.floor(uu); a=azar(col+k*17,fila); b=azar(col+3.3,fila+k*7.7)
        an=np.abs(uu-col-.3-.4*a); lar=suave(fv,.05+.25*b,.2+.25*b)*(1-suave(fv,.62+.2*a,.9)); pel=np.maximum(pel,(1-suave(an,.13,.30))*lar*(.55+.45*b)*(a<.72))
    return zona,pel
BAR=np.array([62,42,32.])
def conbarba(T,x,y,z,k=1.):
    zo,pe=barba(x,y,z); T=mix(T,T*np.array([.93,.905,.89]),zo*k)
    return mix(T,BAR[None,None],np.clip(zo*1.25,0,1)*pe*.31*k)
# ---- la cara de la hoja, a 8x, con los ojos repintados
X0,Y0,S=1955,285,8
hoja=Image.open(sys.argv[1]).convert('RGB').crop((X0,Y0,2190,625)); hw,hh=hoja.size
h=np.asarray(hoja.resize((hw*S,hh*S),Image.BICUBIC)).astype(np.float32)
yy,xx=np.mgrid[0:h.shape[0],0:h.shape[1]].astype(np.float32); xx=xx/S+X0; yy=yy/S+Y0
q4=lambda p:[(X0+a/4,Y0+b/4) for a,b in p]
OJ=[(q4([(213,722),(235,706),(270,697),(310,695),(345,709),(381,745),(345,751),(300,757),(255,748)]),q4([(302,722)])[0],q4([(203,723),(235,703),(270,693),(306,690),(340,701),(365,722),(386,748)])),
    (q4([(556,745),(590,713),(625,697),(665,696),(700,707),(723,722),(700,741),(660,755),(620,757),(585,750)]),q4([(632,722)])[0],q4([(551,748),(575,722),(600,703),(635,691),(670,692),(702,704),(733,723)]))]
for eye,(cx,cy),pest in OJ:
    P=lambda p:[((x-X0)*S,(y-Y0)*S) for x,y in p]
    mk=Image.new('L',(h.shape[1],h.shape[0]),0); ImageDraw.Draw(mk).polygon([tuple(q) for q in P(spline(eye,cierra=True))],fill=255); K=blur(np.asarray(mk)/255.,2.4)
    r=8.6; d=np.hypot(xx-cx,yy-cy)/r; ang=np.arctan2(yy-cy,xx-cx); fib=.5+.5*np.sin(ang*21+2.5*np.sin(ang*5))
    e=np.ones(h.shape,np.float32)*np.array([232,226,222.]); e*=(1-.16*np.clip(np.abs(xx-cx)/21,0,1)**2)[...,None]
    i_=mix(np.array([122,82,60.])[None,None],np.array([82,52,38.])[None,None],np.clip((d-.35)/.5,0,1))*(.9+.2*fib)[...,None]*(1+.35*np.clip((yy-cy)/r,-.6,1))[...,None]
    i_=mix(i_,np.array([40,24,18.])[None,None],np.clip((d-.82)/.16,0,1)); i_=mix(i_,np.array([13,9,8.])[None,None],np.clip((.42-d)/.08,0,1))
    e=mix(e,i_,np.clip((1.02-d)/.06,0,1)); e*=(1-.42*np.clip((463.5-yy)/4.5,0,1))[...,None]
    e=mix(e,np.array([255,252,246.])[None,None],.9*np.clip((2.1-np.hypot(xx-cx+2.7,yy-cy+2.6))/.6,0,1))
    h=mix(h,e,K)
    ov=Image.new('L',mk.size,0); dd=ImageDraw.Draw(ov); q=spline(pest,260)
    for j,(x,y) in enumerate(q): t=j/259; w=(.35+1.0*np.sin(np.pi*t)**.7)*S; X,Y=(x-X0)*S,(y-Y0)*S; dd.ellipse([X-w,Y-w,X+w,Y+w],fill=255)
    h=mix(h,np.array([24,15,12.])[None,None],blur(np.asarray(ov)/255.,3))
# ---- carta ← hoja (placa delgada con puntos de referencia: px de la carta de 1024, px de la hoja a 4x)
pares=[((190,358),(212,721)),((390,380),(382,745)),((300,368),(302,722)),((300,341),(300,692)),((300,398),(300,757)),((630,375),(555,745)),((835,360),(724,721)),((713,370),(632,722)),((713,343),(640,692)),((713,400),(632,757)),
 ((160,290),(178,655)),((235,258),(240,612)),((427,325),(406,670)),((587,325),(530,670)),((765,258),(695,612)),((863,290),(760,655)),
 ((398,580),(388,925)),((614,580),(552,925)),((505,632),(470,965)),((510,380),(470,735)),
 ((345,712),(350,1068)),((668,712),(592,1068)),((508,712),(470,1062)),((508,765),(470,1118)),((508,680),(470,1033)),
 ((515,905),(470,1246)),((165,720),(204,1060)),((862,712),(742,1060)),((302,850),(322,1178)),((712,855),(626,1178)),
 ((125,395),(148,760)),((893,440),(796,790)),((155,550),(163,900)),((868,550),(780,900)),((515,150),(470,505)),((200,160),(190,515)),((850,160),(752,515))]
A=np.array([p[0] for p in pares],float)/1024; B=np.array(q4([p[1] for p in pares]),float)
def U(r2): return np.where(r2>0,r2*np.log(np.maximum(r2,1e-12)),0)
n=len(A); K=U(((A[:,None]-A[None])**2).sum(-1))+np.eye(n)*2e-4; Pm=np.c_[np.ones(n),A]; M=np.block([[K,Pm],[Pm.T,np.zeros((3,3))]]); W=np.linalg.solve(M,np.r_[B,np.zeros((3,2))])
R=1024; gy,gx=np.mgrid[0:R,0:R]; G=np.c_[gx.ravel()+.5,gy.ravel()+.5]/R; q=np.zeros((R*R,2))
for i in range(n): q+=U(((G-A[i])**2).sum(-1))[:,None]*W[i]
q+=np.c_[np.ones(len(G)),G]@W[n:]
sx=np.clip((q[:,0]-X0)*S-.5,0,h.shape[1]-1.01); sy=np.clip((q[:,1]-Y0)*S-.5,0,h.shape[0]-1.01); x0=sx.astype(int); y0=sy.astype(int); fx=(sx-x0)[:,None]; fy=(sy-y0)[:,None]
F=((h[y0,x0]*(1-fx)+h[y0,x0+1]*fx)*(1-fy)+(h[y0+1,x0]*(1-fx)+h[y0+1,x0+1]*fx)*fy).reshape(R,R,3)
c=np.asarray(Image.open('carta.ppm')).astype(np.float32); mk=np.asarray(Image.open('mask.pgm'))>0
er=blur(mk.astype(np.float32),5)>.93; c=rellena(c,er)
# tono de piel: el mismo cambio para la cara, las orejas, el cuello y los brazos
c=c*PIEL; cp=np.fromfile('carta-pos.bin',np.float32).reshape(R,R,3); cp=rellena(cp,mk)
med=lambda a,b:np.array([np.median(a[y0:y1,x0:x1].reshape(-1,3),0) for x0,x1,y0,y1 in b]).mean(0)
Z=[(200,330,440,540),(690,820,440,540),(420,600,200,250)]; print('piel carta',med(c,Z),'hoja',med(F,Z)); F*=med(c,Z)/med(F,Z)
gx=gx.astype(np.float32); gy=gy.astype(np.float32)
# dónde manda la hoja: toda la cara, menos la orilla de la carta (ahí se funde con la textura de al lado)
borde=blur(mk.astype(np.float32),16); w=suave(borde,.62,.97)
w*=1-.40*np.exp(-(((gx-508)/150)**2+((gy-560)/75)**2)**2)  # nariz: menos línea negra
w*=suave(gy,175,235)*suave(gx,150,190)*(1-suave(gx,838,880))*(1-suave(gy,868,900))
lad=suave(gy,400,460); w*=1-lad*(1-suave(gx,170,300)*(1-suave(gx,730,850)))
# la línea negra del contorno de la quijada no va: ahí queda la piel del modelo
osc=suave(118-F@L,0,30)*suave(gy,640,720)*np.maximum(suave(np.abs(gx-508),190,240),suave(gy,850,880)); w*=1-np.clip(blur(osc,4)*2.2,0,1)
out=mix(c,F,w)
# en las puntas de las cejas, que se salen de la carta, manda el modelo
out=conbarba(out,cp[...,0],cp[...,1],cp[...,2])
Image.fromarray(np.clip(F,0,255).astype('uint8')).save('dbg-hoja.png')
# ---- la textura grande
T=np.asarray(Image.open('col.ppm')).astype(np.float32); P=np.fromfile('pos.bin',np.float32).reshape(N,N,4); nr=np.fromfile('nor.bin',np.float32).reshape(N,N,3); hay=P[...,3]>0; x,y,z=P[...,0],P[...,1],P[...,2]; az=np.abs(z)
nm=np.asarray(Image.open('img2.png').convert('RGB')).astype(np.float32)/127.5-1
l=T@L; rojo=T[...,0]-T[...,2]
# la mancha del cuello: lo que es forro de la camisa (mira hacia el cuello, o es el canto de arriba) deja de ser piel
# la piel es lo primero que encuentra un rayo que sale del eje del cuello; el forro queda detrás
rr=np.hypot(x+.006,z); ang=np.arctan2(z,x+.006); zc=hay&(y>.228)&(y<.360); NA,NY=360,132
ia=np.clip(((ang+np.pi)/(2*np.pi)*NA).astype(int),0,NA-1); iy=np.clip(((y-.228)*1000).astype(int),0,NY-1); r0=np.full(NA*NY,9.,np.float32); np.minimum.at(r0,(iy*NA+ia)[zc],rr[zc]); r0=r0.reshape(NY,NA)
r0=np.max([np.roll(np.roll(r0,a,1),b,0) for a in (-1,0,1) for b in (0,1)],0); atras=rr>np.minimum(r0,1)[iy,ia]+.0022
forro=hay&(y>.235)&(y<np.interp(x,[-.02,.026],[.366,.331]))&atras&((l>62)|(rojo>12))
fb=np.clip(blur(forro.astype(np.float32),3.2)*3,0,1)*suave(y,.23,.245)
CAM=np.array([52,53,55.]); T=mix(T,CAM[None,None],fb)
Image.fromarray((np.where(forro[...,None],np.array([255,0,0]),T)).clip(0,255).astype('uint8')).save('dbg-forro.ppm')
l=T@L; rojo=T[...,0]-T[...,2]
# piel
ep=blur((hay&(l>85)&(rojo>28)).astype(np.float32),2.0); pm_=suave(ep,.35,.75); T=mix(T,T*PIEL,pm_)
# barba corta en los costados y bajo el mentón, seguida de la carta
en=hay&(y>.33)&(y<.41)&(x>-.002); Tb=conbarba(T,x,y,z); T=mix(T,Tb,en*pm_)
# jean: azul grisáceo, gastado en los muslos y las canillas; la camisa y los zapatos quedan negros
hem=-.022+.030*np.clip(az/.1,0,1.1)**2; tela=hay&(l<95)&(rojo<14)&(az<.128)
j=blur((tela&(y<hem)&(y>-.443)).astype(np.float32),1.2)*suave(-y,-.0,.02)*0+blur((tela&(y<hem)&(y>-.443)).astype(np.float32),1.2)
ru=.5*azar(np.floor(z/.0011),np.floor(y/.012))+.5*azar(np.floor(z/.0017),np.floor(y/.02+.5)); ru=blur(ru.astype(np.float32),1.6)
gas=suave(x,-.012,.03)*(suave(-y,.045,.10)*(1-suave(-y,.17,.235))+.45*suave(-y,.265,.29)*(1-suave(-y,.33,.39)))*(1-suave(np.abs(az-.066-.10*np.clip(-y-.05,0,.4)),.012,.040))
JE=np.array([.955,.985,1.01]); Tj=T*JE*(.86+.44*gas*(.66+.68*ru))[...,None]; T=mix(T,Tj,j)
# pelo un poco más oscuro, como en la hoja
pe=hay&(y>.36)&(l<82); T=mix(T,T*np.array([.86,.84,.83]),blur(pe.astype(np.float32),2))
# relieve: hebras del pelo, costuras, botones y pliegues, del mapa de normales
l=T@L; cur=(np.gradient(nm[...,0],axis=1)-np.gradient(nm[...,1],axis=0)); cur=blur(cur,1.3); esc=np.percentile(np.abs(cur[hay]),97); f=np.clip(cur/esc,-1.6,1.6)
sal=np.zeros((N,N),np.float32) # en las costuras de la textura el relieve no significa nada
for e in (0,1):
    d=np.abs(np.diff(P[...,:3],axis=e)).max(-1)>.0035; d|=np.diff(hay,axis=e)
    if e: sal[:,1:]+=d; sal[:,:-1]+=d
    else: sal[1:]+=d; sal[:-1]+=d
f*=1-np.clip(blur(sal,2.2)*5,0,1)
T=T*(1+f*np.where(l<75,.24,.075))[...,None]
T=rellena(T,hay)
Image.fromarray(np.clip(T,0,255).astype('uint8')).save('cuerpo.png'); Image.fromarray(np.clip(out,0,255).astype('uint8')).save('cara.png')
for f in ('cuerpo','cara'): Image.open(f+'.png').save(f+'.ppm')
