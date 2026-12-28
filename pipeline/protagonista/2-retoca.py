# 2) retoques de la textura de Tripo: ojos cafés (color miel) en la carta de la cara, sin la trama cuadriculada en el
#    frente de los muslos del jean, y el relieve de la tela horneado desde el mapa de normales (el juego usa luz simple)
import numpy as np
from PIL import Image
N=2048
def blur(a,s):  # desenfoque gaussiano por canal
    a=np.asarray(a,np.float32); r=int(3*s+1); k=np.exp(-.5*(np.arange(-r,r+1)/s)**2); k/=k.sum()
    def ax(v,e):
        p=[(0,0)]*v.ndim; p[e]=(r,r); q=np.pad(v,p,mode='edge'); n=q.shape[e]
        F=np.fft.rfft(q,n+2*r,axis=e); K=np.fft.rfft(k,n+2*r); sh=[1]*v.ndim; sh[e]=-1
        o=np.fft.irfft(F*K.reshape(sh),n+2*r,axis=e); return np.take(o,np.arange(2*r,2*r+v.shape[e]),axis=e).astype(np.float32)
    return ax(ax(a,0),1)
def rellena(a,mk):  # extiende el color de la máscara hacia afuera
    a=a.astype(np.float32).copy(); m=mk.astype(np.float32); o=a*m[...,None]; w=m.copy()
    for s in (1.5,3,6,12,24,48):
        bo=blur(o,s); bw=blur(w,s); h=w<.5; ok=h&(bw>.02); o[ok]=bo[ok]/bw[ok][:,None]; w[ok]=1
    return o
def suave(x,a,b): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
mix=lambda a,b,t: a+(b-a)*t[...,None]
L=np.array([.3,.59,.11])

# ---- la carta de la cara: iris cafés en lugar de los grises verdosos de Tripo
c=np.asarray(Image.open('carta.ppm')).astype(np.float32); mk=np.asarray(Image.open('mask.pgm'))>0
er=blur(mk.astype(np.float32),5)>.93; c=rellena(c,er)
R=c.shape[0]; gy,gx=np.mgrid[0:R,0:R].astype(np.float32); l=c@L
rng=np.random.default_rng(3)
# centro y tamaño del iris, medidos en la carta (allí la cara va estirada a lo ancho 1,29: el iris es una elipse)
for cx,cy,rh in ((326,386,31),(704,386,30)):
    rv=rh/1.29*0.95
    d=np.hypot((gx-cx)/rh,(gy-cy)/rv); a=np.arctan2((gy-cy)*1.29,gx-cx)
    fib=.5+.5*np.sin(a*23+3*np.sin(a*7))*np.sin(a*11+1)
    col=mix(np.array([92,60,32.])[None,None]*np.ones_like(c),np.array([128,88,50.])[None,None],suave(d,.36,.62))
    col=mix(col,np.array([70,44,24.])[None,None],suave(d,.70,.92))
    col*=(0.88+0.24*fib)[...,None]
    col=mix(col,np.array([30,19,12.])[None,None],suave(d,.88,1.0))      # anillo oscuro
    col=mix(col,np.array([16,11,8.])[None,None],1-suave(d,.29,.37))     # pupila
    # sombra del párpado de arriba sobre el iris, como en el original
    col*=(1-.55*(1-suave(gy,cy-rv*.95,cy-rv*.35)))[...,None]
    # brillo chico arriba a un lado
    hd=np.hypot((gx-(cx-rh*.30))/5,(gy-(cy-rv*.15))/4); col=mix(col,np.array([236,232,226.])[None,None],.85*(1-suave(hd,.6,1.1)))
    esclera=(l>118)&(c.max(-1)-c.min(-1)<30)
    tapa=cy-17+7*((gx-cx)/rh)**2                                       # la línea de las pestañas tapa lo alto del iris
    m=(1-suave(d,.94,1.04))*(1-esclera*suave(d,.6,.8))*suave(gy,tapa-1,tapa+4)
    c=mix(c,blur(col,.8),m)
Image.fromarray(np.clip(c,0,255).astype('uint8')).save('cara.png')

# ---- la textura grande
T=np.asarray(Image.open('col.ppm')).astype(np.float32); P=np.fromfile('pos.bin',np.float32).reshape(N,N,4); hay=P[...,3]>0
x,y,z=P[...,0],P[...,1],P[...,2]; az=np.abs(z)
# frente de los muslos: la trama cuadriculada se va, queda la luz y el desteñido del jean
mu=hay&(y>-.30)&(y<-.03)&(x>-.03)&(az<.125)
mus=blur(mu.astype(np.float32),3)*mu; mus=suave(mus,.2,.8)
b=blur(T,2.6); lisa=b+.22*(T-b)
T=mix(T,lisa,mus)
# relieve: costuras y pliegues, del mapa de normales (sin la trama de los muslos)
nm=np.asarray(Image.open('img2.png').convert('RGB')).astype(np.float32)/127.5-1
cur=(np.gradient(nm[...,0],axis=1)-np.gradient(nm[...,1],axis=0)); cur=blur(cur,1.3)
esc=np.percentile(np.abs(cur[hay]),97); f=np.clip(cur/esc,-1.6,1.6)*(1-.85*mus)
l=T@L; T=T*(1+f*np.where(l<75,.16,.07))[...,None]
T=rellena(T,hay)
Image.fromarray(np.clip(T,0,255).astype('uint8')).save('cuerpo.png')
