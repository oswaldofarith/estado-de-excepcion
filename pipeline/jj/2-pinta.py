# 2) la cara de la hoja sobre la carta frontal (ojos, cejas, bigote y barba nítidos), y retoques de la textura: raya del
#    pelo, barba de los costados, tono de piel y relieve de la tela horneado desde el mapa de normales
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
# ---- la cara de la hoja, a 8x, con los ojos repintados
X0,Y0,S=2120,340,8
hoja=Image.open(sys.argv[1]).convert('RGB').crop((X0,Y0,2310,570)); hw,hh=hoja.size
h=np.asarray(hoja.resize((hw*S,hh*S),Image.BICUBIC)).astype(np.float32)
yy,xx=np.mgrid[0:h.shape[0],0:h.shape[1]].astype(np.float32); xx=xx/S+X0; yy=yy/S+Y0
OJ=[([(2171.8,434.6),(2177,431.2),(2184,429.4),(2192,430.9),(2198.8,436),(2192,437.2),(2184,437.3),(2177,436.2)],(2184.6,432.9),[(2167.5,437),(2172,434),(2177.5,430.7),(2184,428.9),(2191.5,430.2),(2196,433),(2199,435.4)]),
    ([(2228.3,437),(2234,431.8),(2243,429.4),(2250,430.6),(2255.6,434.6),(2251,436.6),(2243,438),(2234.5,437.6)],(2243.4,432.9),[(2227.5,437.2),(2230.5,434),(2235,430.9),(2243,428.9),(2250,430),(2255,433),(2260.5,437)])]
for eye,(cx,cy),pest in OJ:
    P=lambda p:[((x-X0)*S,(y-Y0)*S) for x,y in p]
    mk=Image.new('L',(h.shape[1],h.shape[0]),0); ImageDraw.Draw(mk).polygon([tuple(q) for q in P(spline(eye,cierra=True))],fill=255); K=blur(np.asarray(mk)/255.,2.4)
    r=5.0; d=np.hypot(xx-cx,yy-cy)/r; ang=np.arctan2(yy-cy,xx-cx); fib=.5+.5*np.sin(ang*21+2.5*np.sin(ang*5))
    e=np.ones(h.shape,np.float32)*np.array([226,214,204.]); e*=(1-.16*np.clip(np.abs(xx-cx)/13,0,1)**2)[...,None]
    i_=mix(np.array([104,72,42.])[None,None],np.array([66,42,25.])[None,None],np.clip((d-.35)/.5,0,1))*(.9+.2*fib)[...,None]*(1+.4*np.clip((yy-cy)/r,-.6,1))[...,None]
    i_=mix(i_,np.array([38,22,14.])[None,None],np.clip((d-.80)/.18,0,1)); i_=mix(i_,np.array([13,9,7.])[None,None],np.clip((.44-d)/.08,0,1))
    e=mix(e,i_,np.clip((1.02-d)/.07,0,1)); e*=(1-.42*np.clip((431.8-yy)/2.4,0,1))[...,None]
    e=mix(e,np.array([255,252,246.])[None,None],.9*np.clip((1.05-np.hypot(xx-cx+1.5,yy-cy+1.6))/.35,0,1))
    h=mix(h,e,K)
    ov=Image.new('L',mk.size,0); dd=ImageDraw.Draw(ov); q=spline(pest,260)
    for j,(x,y) in enumerate(q): t=j/259; w=(.3+.75*np.sin(np.pi*t)**.7)*S; X,Y=(x-X0)*S,(y-Y0)*S; dd.ellipse([X-w,Y-w,X+w,Y+w],fill=255)
    h=mix(h,np.array([24,15,12.])[None,None],blur(np.asarray(ov)/255.,2.5))
# cejas un poco más oscuras y densas
lh=h@L; cej=suave(yy,411,415)*(1-suave(yy,426,429))*np.maximum(suave(xx,2158,2161)*(1-suave(xx,2204,2209)),suave(xx,2219,2224)*(1-suave(xx,2266,2269))); h*=(1-.32*cej*suave(150-lh,0,45))[...,None]
# ---- carta ← hoja (placa delgada con puntos de referencia)
pares=[ # carta (px de 1024), hoja
 ((243,391),(2170.5,435)),((400,398),(2200,436)),((335,382),(2184.6,432.9)),((632,398),(2227.5,437)),((785,391),(2257,435)),((697,382),(2243.4,432.9)),
 ((178,334),(2160.5,426)),((238,297),(2174,415.5)),((428,347),(2204,425)),((598,347),(2222,425)),((800,300),(2254,415.5)),((868,358),(2267,426.5)),
 ((377,560),(2194,470)),((655,560),(2234,470)),((514,597),(2213.8,476.5)),((514,430),(2213.8,437)),
 ((350,693),(2186.2,498)),((678,693),(2240.6,498)),((512,693),(2213.6,498.5)),((512,752),(2213.6,509)),((512,632),(2213.6,487)),
 ((498,914),(2213,549.5)),((180,768),(2165.5,515)),((848,768),(2265,515)),((300,872),(2186,538)),((715,860),(2243,538)),
 ((134,470),(2153,434)),((898,470),(2276,434)),((142,600),(2156,470)),((886,600),(2272,470)),((514,130),(2213,378)),((200,150),(2165,383)),((830,170),(2268,385))]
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
# tono de piel: el de la hoja, algo menos encendido. Se aplica igual a la cara, las orejas, el cuello y las manos
piel_t=np.array([196,150,124.]); GAN=np.array([1.035,.955,.845]); piel=lambda a:a*GAN
c=piel(c)
med=lambda a,b:np.array([a[int(y0):int(y1),int(x0):int(x1)].reshape(-1,3).mean(0) for x0,x1,y0,y1 in b]).mean(0)
Z=[(250,330,440,560),(700,790,440,560),(380,650,180,270)]; F*=med(c,Z)/med(F,Z)*np.array([1.0,1.0,1.0])
gx=gx.astype(np.float32); gy=gy.astype(np.float32)
# dónde manda la hoja: toda la cara, menos la orilla de la carta (ahí se funde con la textura de al lado)
borde=blur(mk.astype(np.float32),16); w=suave(borde,.62,.97)
w*=1-.45*np.exp(-(((gx-514)/150)**2+((gy-520)/75)**2)**2)  # nariz: menos línea negra
w*=suave(gy,95,175)*suave(gx,150,215)*(1-suave(gx,815,875))*(1-(1-suave(gx,150,300))*0)
arr=(1-suave(gy,250,330)*suave(gx,120,190)*(1-suave(gx,840,905)))*(1-suave(gy,640,720)) # el nacimiento del pelo es el del modelo
w*=1-arr*np.clip(suave(105-F@L,0,30)+suave(blur(((c@L)<100).astype(np.float32),2.5),.1,.6),0,1)
lc=c@L; dc=np.clip((150-lc)/85,0,1)*suave(gy,560,760); c=mix(c,np.array([44,31,24.])[None,None],np.clip(dc*1.05,0,.9))
out=mix(c,F,w)
Image.fromarray(np.clip(F,0,255).astype('uint8')).save('dbg-hoja.png')
# ---- la textura grande
T=np.asarray(Image.open('col.ppm')).astype(np.float32); P=np.fromfile('pos.bin',np.float32).reshape(N,N,4); hay=P[...,3]>0; x,y,z=P[...,0],P[...,1],P[...,2]; az=np.abs(z)
nm=np.asarray(Image.open('img2.png').convert('RGB')).astype(np.float32)/127.5-1
l=T@L; rojo=T[...,0]-T[...,2]
cab=hay&(y>.325)
# raya del pelo: cierre morfológico (lo claro y angosto rodeado de pelo pasa a pelo)
pil=lambda a:Image.fromarray((a*255).astype('uint8'))
osc=pil((l<78)&cab); ce=osc
for _ in range(9): ce=ce.filter(ImageFilter.MaxFilter(3))
for _ in range(9): ce=ce.filter(ImageFilter.MinFilter(3))
zona=((y>.43)|((y>.405)&(x<.03)))&cab
raya=(np.asarray(ce)>0)&(l>=62)&zona; claro=(l>=54)|(rojo>30); raya|=cab&claro&(((y>.428)&(x<np.where(z>0,.036,.047)))|((y>.446)&(x<.052))|((y>.4535)&(x<.066)))
rb=np.clip(blur(raya.astype(np.float32),2.6)*2.3,0,1)*np.clip(blur((cab&(y>.426)).astype(np.float32),1.5)*2-1,0,1)
H=np.median(T[cab&(l<58)&(y>.42)],0); print('pelo',H); pelo=np.ones_like(T)*H
# del lado de la raya queda apenas insinuada, como en la hoja
T=mix(T,pelo*np.where(z>0,1.22,1.0)[...,None],rb)
l=T@L
# piel (cabeza, cuello, manos): tono de la hoja
arriba=((y>.350)&(x>-.012))|(y>.372)|((y>.335)&(x>.0)); q=T[...,2]/np.maximum(T[...,0],1)
esp=(T[...,0]-T[...,1]>.2*T[...,0])&(((y>.290+.9*az)&(az<.055)&((y>.365)|(x>-.012))&(l>70)&(q>np.where(arriba|(az<.03),.55,.60)))|(arriba&(y<.42)&(x>-.012)&(l>45))|((y<-.003)&(y>-.12)&(az>.125)&(l>70)&(q>.575)))
ep=blur((esp&hay).astype(np.float32),2.0); piel_m=suave(ep,.35,.75); T=mix(T,piel(T),piel_m)
# barba de los costados y bajo el mentón: lo que Tripo dejó a medias se oscurece hacia el color de la hoja
l=T@L; fr=suave(.392-y,0,.030)*suave(x,-.012,.022)*suave(y,.325,.338)
bas=blur(l,22); BAR=np.array([44,31,24.])
den=np.clip((150-l)/85,0,1)*fr; T=mix(T,BAR[None,None],np.clip(den*1.05,0,.9))
# la franja oscura que Tripo pintó como reloj vuelve a ser puño de camisa: el reloj es una pieza aparte (4-malla.mjs)
l=T@L; fran=hay&(z<-.125)&(y<.004)&(y>-.017)&(l<118)&(x>-.012)&(q<.60)
pu=np.clip(blur(fran.astype(np.float32),2.2)*2.2,0,1); T=mix(T,np.array([214,210,203.])[None,None],pu)
# relieve: hebras del pelo, costuras y pliegues, del mapa de normales
cur=(np.gradient(nm[...,0],axis=1)-np.gradient(nm[...,1],axis=0))
cur=blur(cur,1.3); print('relieve p1/p99',np.percentile(cur[hay],[1,50,99]))
esc=np.percentile(np.abs(cur[hay]),97); f=np.clip(cur/esc,-1.6,1.6)
T=T*(1+f*np.where(l<75,.22,.085))[...,None]
T=rellena(T,hay,)
T=np.clip(T,0,255); Image.fromarray(T.astype('uint8')).save('cuerpo.png')
Image.fromarray(np.clip(out,0,255).astype('uint8')).save('cara.png')
