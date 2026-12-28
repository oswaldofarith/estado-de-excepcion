# 2) la cara de la hoja sobre la carta frontal (ojos cafés, cejas, boca y barba nítidos), y retoques de la textura:
#    rizos con manchas de piel, barba de pocos días, tono de piel y relieve horneado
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
PIEL=np.array([1.0,.985,.965]) # la piel de la hoja
# ---- barba de pocos días: pelitos sueltos por la quijada, el mentón y el bigote, según su lugar en el cuerpo (0 a 1)
def azar(a,b): v=np.sin(a*127.1+b*311.7)*43758.5453; return v-np.floor(v)
def barba(x,y,z):
    az=np.abs(z); yj=np.interp(x,[-.002,.008,.018,.030,.045,.060],[.379,.363,.351,.3435,.3395,.3390]) # la orilla de la quijada
    d=y-yj+.0022*np.sin(np.arctan2(z,x)*23)+.0012*np.sin(z*2100); zona=suave(d,-.010,-.001)*(1-suave(d,.008,.027))*suave(x,-.004,.006)*(1-suave(y,.392,.406))
    u=np.arctan2(z,x)*.045; v=y; pel=np.zeros_like(x)
    for k,(du,dv,inc) in enumerate(((.00115,.0046,.22),(.00140,.0038,-.14))):
        fila=np.floor(v/dv+k*.37); fv=v/dv+k*.37-fila; uu=u/du+fila*.618+(fv*inc*dv/du)*np.sign(z)*-1; col=np.floor(uu); a=azar(col+k*17,fila); b=azar(col+3.3,fila+k*7.7)
        an=np.abs(uu-col-.3-.4*a); lar=suave(fv,.05+.25*b,.2+.25*b)*(1-suave(fv,.62+.2*a,.9)); pel=np.maximum(pel,(1-suave(an,.13,.30))*lar*(.55+.45*b)*(a<.78))
    return zona,pel
BAR=np.array([66,46,36.])
def conbarba(T,x,y,z,k=1.):
    zo,pe=barba(x,y,z); T=mix(T,T*np.array([.86,.825,.81]),zo*k)
    return mix(T,BAR[None,None],np.clip(zo*1.25,0,1)*pe*.42*k)
# ---- la cara de la hoja, a 8x, con los ojos repintados
X0,Y0,S=2145,335,8
hoja=Image.open(sys.argv[1]).convert('RGB').crop((X0,Y0,2385,660)); hw,hh=hoja.size
h=np.asarray(hoja.resize((hw*S,hh*S),Image.BICUBIC)).astype(np.float32)
yy,xx=np.mgrid[0:h.shape[0],0:h.shape[1]].astype(np.float32); xx=xx/S+X0; yy=yy/S+Y0
OJ=[([(2224.7,476),(2227.5,474),(2231,472.3),(2236,471.3),(2241,472),(2245,474.2),(2249,477.3),(2250.5,479.3),(2247,480.8),(2241,481.6),(2235,481.5),(2229,479.5)],(2236.3,475.4),[(2221,476.5),(2225,473.8),(2230,471.3),(2235.5,470.3),(2241,470.9),(2246,474),(2251.5,479.5)]),
    ([(2282,479.2),(2285,476.3),(2289,473.3),(2294,471.6),(2299,471.7),(2304,473.3),(2308,475.5),(2306,478.5),(2302,481),(2296,481.8),(2289,481),(2284.5,480.2)],(2296.4,475.4),[(2281.5,479.5),(2285,475.5),(2290,472),(2295.5,470.4),(2301,470.8),(2306,473),(2312,476.5)])]
for eye,(cx,cy),pest in OJ:
    P=lambda p:[((x-X0)*S,(y-Y0)*S) for x,y in p]
    mk=Image.new('L',(h.shape[1],h.shape[0]),0); ImageDraw.Draw(mk).polygon([tuple(q) for q in P(spline(eye,cierra=True))],fill=255); K=blur(np.asarray(mk)/255.,2.4)
    r=5.8; d=np.hypot(xx-cx,yy-cy)/r; ang=np.arctan2(yy-cy,xx-cx); fib=.5+.5*np.sin(ang*21+2.5*np.sin(ang*5))
    e=np.ones(h.shape,np.float32)*np.array([232,226,222.]); e*=(1-.16*np.clip(np.abs(xx-cx)/14.5,0,1)**2)[...,None]
    i_=mix(np.array([84,66,52.])[None,None],np.array([52,40,33.])[None,None],np.clip((d-.35)/.5,0,1))*(.9+.2*fib)[...,None]*(1+.35*np.clip((yy-cy)/r,-.6,1))[...,None]
    i_=mix(i_,np.array([40,24,18.])[None,None],np.clip((d-.82)/.16,0,1)); i_=mix(i_,np.array([13,9,8.])[None,None],np.clip((.42-d)/.08,0,1))
    e=mix(e,i_,np.clip((1.02-d)/.06,0,1)); e*=(1-.42*np.clip((474.2-yy)/3.2,0,1))[...,None]
    e=mix(e,np.array([255,252,246.])[None,None],.9*np.clip((1.45-np.hypot(xx-cx+1.8,yy-cy+1.7))/.45,0,1))
    h=mix(h,e,K)
    ov=Image.new('L',mk.size,0); dd=ImageDraw.Draw(ov); q=spline(pest,260)
    for j,(x,y) in enumerate(q): t=j/259; w=(.22+.62*np.sin(np.pi*t)**.7)*S; X,Y=(x-X0)*S,(y-Y0)*S; dd.ellipse([X-w,Y-w,X+w,Y+w],fill=255)
    h=mix(h,np.array([24,15,12.])[None,None],blur(np.asarray(ov)/255.,3))
# ---- carta ← hoja (placa delgada con puntos de referencia: px de la carta de 1024, px de la hoja a 4x)
pares=[((240,400),(2222.5,476.5)),((412,406),(2251.5,479.5)),((325,398),(2236.3,475.4)),((325,368),(2236,470.6)),((325,432),(2236,481.8)),((610,404),(2281.5,479.5)),((785,395),(2311,476.3)),((697,398),(2296.4,475.4)),((697,368),(2296.4,470.6)),((697,432),(2296.4,481.8)),
 ((462,345),(2256,466)),((210,292),(2224.5,453.5)),((330,308),(2239,457.3)),((166,332),(2211.5,465)),((566,345),(2276,466.3)),((800,292),(2306.5,453.7)),((690,306),(2292.5,457.7)),((858,328),(2320,465)),
 ((405,575),(2250,511)),((622,575),(2283,511)),((512,612),(2266.6,518.7)),((512,400),(2266.6,475)),
 ((360,725),(2243.2,541.2)),((675,725),(2289.7,541.2)),((515,713),(2266.6,539.3)),((512,690),(2266.6,535.7)),((512,775),(2266.6,551.5)),
 ((512,935),(2266.6,581)),((400,895),(2246,575)),((620,900),(2287,575)),((205,800),(2220,556)),((822,800),(2314,556)),((150,700),(2210.5,537)),((875,700),(2323.5,537)),((135,440),(2205,482)),((886,440),(2329,482)),
 ((512,145),(2266.6,413)),((250,215),(2231,440)),((770,215),(2302,440))]
A=np.array([p[0] for p in pares],float)/1024; B=np.array([p[1] for p in pares],float)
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
Z=[(210,330,470,560),(690,810,470,560),(440,590,235,285)]; print('piel carta',med(c,Z),'hoja',med(F,Z)); F*=med(c,Z)/med(F,Z)
gx=gx.astype(np.float32); gy=gy.astype(np.float32)
# dónde manda la hoja: toda la cara, menos la orilla de la carta (ahí se funde con la textura de al lado)
borde=blur(mk.astype(np.float32),16); w=suave(borde,.62,.97)
w*=1-.40*np.exp(-(((gx-512)/150)**2+((gy-560)/75)**2)**2)  # nariz: menos línea negra
w*=suave(gy,225,278)*suave(gx,140,180)*(1-suave(gx,845,885))*(1-suave(gy,885,920))
lad=suave(gy,400,460)*(1-suave(gy,600,680)); w*=1-lad*(1-suave(gx,170,300)*(1-suave(gx,730,850)))
# la línea negra del contorno de la quijada no va: ahí queda la piel del modelo con su barba
osc=suave(100-F@L,0,30)*suave(gy,640,720)*np.maximum(suave(np.abs(gx-512),215,260),suave(gy,860,885)); w*=1-np.clip(blur(osc,4)*2.2,0,1)
out=mix(c,F,w)
# en las puntas de las cejas, que se salen de la carta, manda el modelo
c2=conbarba(c,cp[...,0],cp[...,1],cp[...,2]); out=mix(c2,F,w)
Image.fromarray(np.clip(F,0,255).astype('uint8')).save('dbg-hoja.png')
# ---- la textura grande
T=np.asarray(Image.open('col.ppm')).astype(np.float32); P=np.fromfile('pos.bin',np.float32).reshape(N,N,4); nr=np.fromfile('nor.bin',np.float32).reshape(N,N,3); hay=P[...,3]>0; x,y,z=P[...,0],P[...,1],P[...,2]; az=np.abs(z)
nm=np.asarray(Image.open('img2.png').convert('RGB')).astype(np.float32)/127.5-1
l=T@L; rojo=T[...,0]-T[...,2]
# los rizos sobre la frente y las sienes traían manchas de piel: la piel se ajusta con una superficie lisa alrededor de la
# cabeza, y lo que sobresale de ella es pelo
an=np.arctan2(z,x); aa=np.abs(an); r_=np.hypot(x,z); cab=hay&(y>.40)&(y<.478)&(aa<1.35); piel=cab&(l>120)&(rojo>28); a2=(an/1.2)**2; yn=(y-.44)/.03
B_=lambda s:np.stack([a2[s]**i*yn[s]**k for i in range(4) for k in range(3)],-1)
sel=piel&(y<.46)
for it in range(12):
    co=np.linalg.lstsq(B_(sel),r_[sel],rcond=None)[0]; e=np.full((N,N),9.,np.float32); e[cab]=r_[cab]-B_(cab)@co; sel=piel&(np.abs(e)<max(.0012,.006*.75**it))
print('frente: piel ajustada',sel.sum(),'de',piel.sum(),'error',np.abs(e[sel]).mean())
pelo=(l<78)&hay&(y>.355)
rizo=cab&(l>=60)&(e>.0022)&np.where(aa<.78,(y>.4285)&~((x>.056)&(y<.44)&(az<.018)),y>np.where(aa>1.15,.418,.416))
# piel suelta entre los rizos de las sienes y del costado
rizo|=cab&(l>=60)&(aa>.95)&(y>.427)&(blur(pelo.astype(np.float32),9)>.30)
rizo|=hay&(l>=60)&(y>=.478)
rizo|=hay&(l>=60)&(y>.440)&(aa>=1.35)
# en la nuca, las puntas del pelo que quedaron claras
nuca=hay&(x<-.030)&(y>.352)&(y<.40)&(l>=78)&(nr[...,1]<.55)&(blur(pelo.astype(np.float32),7)>.38)
rz=np.maximum((rizo|nuca).astype(np.float32),np.clip(blur((rizo|nuca).astype(np.float32),1.6)*1.7-.25,0,1)); PELO=np.array([56,46,41.])
T=mix(T,PELO[None,None]*(.80+.22*np.clip(l/170,0,1.2))[...,None],rz)
Image.fromarray((np.where((rizo|nuca)[...,None],np.array([255,0,0]),T)).clip(0,255).astype('uint8')).save('dbg-rizos.ppm')
l=T@L; rojo=T[...,0]-T[...,2]
# piel
ep=blur((hay&(l>85)&(rojo>28)).astype(np.float32),2.0); pm_=suave(ep,.35,.75); T=mix(T,T*PIEL,pm_)
# barba corta en los costados y bajo el mentón, seguida de la carta
en=hay&(y>.325)&(y<.41)&(x>-.006); Tb=conbarba(T,x,y,z); T=mix(T,Tb,en*pm_)
# un solo tono de pelo: sin vetas color piel en los rizos
l=T@L; mp=np.clip(blur((hay&(y>.355)&((l<84)|rizo|nuca)).astype(np.float32),1.2)*2-.9,0,1); T=mix(T,PELO[None,None]*np.clip(l/(PELO@L),.62,1.22)[...,None],mp*.85)
# pelo un poco más oscuro, como en la hoja
pe=hay&(y>.355)&(l<82); T=mix(T,T*np.array([.88,.86,.85]),blur(pe.astype(np.float32),2))
# relieve: hebras del pelo, costuras, botones y pliegues, del mapa de normales
l=T@L; cur=(np.gradient(nm[...,0],axis=1)-np.gradient(nm[...,1],axis=0)); cur=blur(cur,1.3); esc=np.percentile(np.abs(cur[hay]),97); f=np.clip(cur/esc,-1.6,1.6)
sal=np.zeros((N,N),np.float32) # en las costuras de la textura el relieve no significa nada
for e in (0,1):
    d=np.abs(np.diff(P[...,:3],axis=e)).max(-1)>.0035; d|=np.diff(hay,axis=e)
    if e: sal[:,1:]+=d; sal[:,:-1]+=d
    else: sal[1:]+=d; sal[:-1]+=d
f*=1-np.clip(blur(sal,2.2)*5,0,1)
T=T*(1+f*np.where(l<75,.17,.045))[...,None]
T=rellena(T,hay)
Image.fromarray(np.clip(T,0,255).astype('uint8')).save('cuerpo.png'); Image.fromarray(np.clip(out,0,255).astype('uint8')).save('cara.png')
for f in ('cuerpo','cara'): Image.open(f+'.png').save(f+'.ppm')
