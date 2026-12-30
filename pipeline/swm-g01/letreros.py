# El emblema y las letras: en la lámina salen deformes y Tripo no escribe bien. Van dibujados a mano como en el carro de verdad: óvalo
# negro con aro plateado y SWM adelante; SWM y G01 en letras cromadas atrás. A 3000 puntos por metro.   uso: python3 letreros.py (los guarda en letreros/)
import os,numpy as np
from PIL import Image,ImageDraw,ImageFilter
AQUI=os.path.dirname(os.path.abspath(__file__))+'/letreros/';K=3000;SS=4
def arco(cx,cy,r,a,b,n=14): t=np.radians(np.linspace(a,b,n));return [(cx+r*np.cos(q),cy+r*np.sin(q)) for q in t]
# cada letra: su ancho y sus trazos, en unidades de la altura (y hacia abajo, 0 arriba y 1 abajo); los trazos van por el centro de la línea
G=.20;h=G/2;R_=.17
S=(1.02,[[(1.02-h-.01,h)]+arco(h+R_,h+R_,R_,270,180)[0:]+arco(h+R_,.5-R_,R_,180,90)+arco(1.02-h-R_,.5+R_,R_,270,360)+arco(1.02-h-R_,1-h-R_,R_,0,90)+[(h+.01,1-h)]])
W=(1.30,[[(h,h)]+arco(h+R_,1-h-R_,R_,180,90)+arco(1.30-h-R_,1-h-R_,R_,90,0)+[(1.30-h,h)],[(.65,h),(.65,1-h)]])
M=(1.30,[[(h,1-h)]+arco(h+R_,h+R_,R_,180,270)+arco(1.30-h-R_,h+R_,R_,270,360)+[(1.30-h,1-h)],[(.65,h),(.65,1-h)]])
Gz=(.92,[[(.92-h,h),(.26,h),(h,.30),(h,1-h),(.92-h,1-h),(.92-h,.54),(.50,.54)]])
O=(.92,[[(.26,h),(.92-h,h),(.92-h,.74),(.66,1-h),(h,1-h),(h,.26),(.26,h)]])
U=(.34,[[(h-.02,h),(.34-h,h),(.34-h,1-h)]])
def letras(L,alto,sep=.20,grueso=G):  # máscara en grises de una palabra
    a=round(alto*K*SS);an=sum(l[0] for l in L)+sep*(len(L)-1);m=Image.new('L',(round(an*a),a));d=ImageDraw.Draw(m);x=0;g=grueso*a
    for w,T in L:
        for t in T:
            p=[((x+u)*a,v*a) for u,v in t];d.line(p,fill=255,width=round(g),joint='curve')
            for q in p[1:-1] if p[0]!=p[-1] else p: d.ellipse([q[0]-g/2,q[1]-g/2,q[0]+g/2,q[1]+g/2],fill=255)
            for q in(p[0],p[-1])*(p[0]!=p[-1]): d.rectangle([q[0]-g/2,q[1]-g/2,q[0]+g/2,q[1]+g/2],fill=255)
        x+=w+sep
    return m.resize((round(an*a/SS),round(a/SS)),Image.LANCZOS)
def cromo(m,arriba=236,abajo=150,borde=60):  # letra cromada: clara arriba, más oscura abajo, con un filo oscuro alrededor
    p=max(2,round(.0011*K));q=Image.new('L',(m.width+4*p,m.height+4*p));q.paste(m,(2*p,2*p));a=np.asarray(q).astype(np.float32)/255;e=np.asarray(q.filter(ImageFilter.MaxFilter(2*p+1)).filter(ImageFilter.GaussianBlur(p/2))).astype(np.float32)/255
    y=np.linspace(0,1,q.height)[:,None];y=y*y*(3-2*y);t=arriba+(abajo-arriba)*y;c=t*a+borde*(1-a);r=np.zeros(a.shape+(4,),np.uint8);r[...,:3]=c[...,None].clip(0,255);r[...,2]=np.minimum(255,r[...,2]*1.02);r[...,3]=np.maximum(a,e*.55)*255;return Image.fromarray(r)
def ovalo(w,h_,alto,aro=.0065):  # óvalo negro con aro cromado y las letras adentro
    W_,H_=round(w*K),round(h_*K);q=Image.new('L',(W_*SS,H_*SS));ImageDraw.Draw(q).ellipse([0,0,W_*SS-1,H_*SS-1],fill=255);af=np.asarray(q.resize((W_,H_),Image.LANCZOS)).astype(np.float32)/255
    def den(b): m=Image.new('L',q.size);b=b*K*SS;ImageDraw.Draw(m).ellipse([b,b,q.width-1-b,q.height-1-b],fill=255);return np.asarray(m.resize((W_,H_),Image.LANCZOS)).astype(np.float32)/255
    y,x=np.mgrid[0:H_,0:W_];y=y/H_;t=228-105*np.clip((y-.12)/.76,0,1)+40*np.exp(-((y-.93)/.07)**2);i=den(aro);f=den(aro*.22);c=t*f+70*(1-f);n=13+16*np.clip(.5-y,0,1);c=c*(1-i)+n*i
    r=np.dstack([c,c,c*1.015,af*255]).clip(0,255).astype(np.uint8);r=Image.fromarray(r);l=cromo(letras([S,W,M],alto,.22),240,176,8);r.alpha_composite(l,((W_-l.width)//2,(H_-l.height)//2));return r
def recorta():
    os.makedirs(AQUI,exist_ok=True);ovalo(.212,.112,.042).save(AQUI+'emblema.png');cromo(letras([S,W,M],.042,.24)).save(AQUI+'swm-atras.png');cromo(letras([Gz,O,U],.036,.22)).save(AQUI+'g01-atras.png')
I=lambda n:np.asarray(Image.open(AQUI+n+'.png').convert('RGBA')).astype(np.float32)/255
def todos():  # (desde dónde se ve, z del centro, altura del centro, imagen)
    return [('frente',0.,.842,I('emblema')),('atras',0.,1.157,I('swm-atras')),('atras',.525,.868,I('g01-atras'))]
if __name__=='__main__': recorta()
