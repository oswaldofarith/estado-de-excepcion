# Los letreros de la lámina, dibujados para que se lean nítidos: ANDINO en la trompa, AYMESA y ANDINO en la compuerta, y las dos placas.
# (El «or» que la lámina trae antes de ANDINO en la compuerta es un error del dibujo: no va, y la palabra queda al centro.)
# Cada uno es una imagen de 1000 puntos por metro (por S).
import numpy as np
from PIL import Image,ImageDraw,ImageFont
K=1000;S=4;Q=600;PLATA=(176,178,180);SANS='/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'
def _hoja(w): return Image.new('L',(round(w*Q),Q))
def _r(d,x0,y0,x1,y1,f=255,r=0,e=(1,1,1,1)): d.rounded_rectangle([x0*Q,y0*Q,x1*Q-1,y1*Q-1],r*Q,fill=f,corners=tuple(map(bool,e)))
_p=lambda *V:[(x*Q,y*Q) for x,y in V]
def ancha(c):  # letra ancha de la compuerta, alto 1
    h,v=.20,.27;w={'A':1.42,'N':1.26,'D':1.26,'I':.27,'O':1.30}[c];g=_hoja(w);d=ImageDraw.Draw(g)
    if c=='A': d.polygon(_p((0,1),(.50,0),(.92,0),(w,1),(w-.31,1),(w-.40,.80),(.40,.80),(.31,1)),fill=255);d.polygon(_p((.485,.61),(.71,.17),(.935,.61)),fill=0)
    if c=='N': _r(d,0,0,w,1);d.polygon(_p((v,1),(v,.30),(w-v-.10,1)),fill=0);d.polygon(_p((v+.10,0),(w-v,0),(w-v,.70)),fill=0)
    if c=='I': _r(d,0,0,w,1)
    if c=='D': _r(d,0,0,w,1,255,.30,(0,1,1,0));_r(d,v,h,w-v,1-h,0,.13,(0,1,1,0))
    if c=='O': _r(d,0,0,w,1,255,.30);_r(d,v,h,w-v,1-h,0,.13)
    return g
def trompa(c):  # las de la trompa: A sin travesaño, N de una sola curva y D con un corte
    h,v=.19,.21;w={'A':.96,'N':.88,'D':.86,'I':.21,'O':.90}[c];g=_hoja(w);d=ImageDraw.Draw(g)
    if c=='A': d.polygon(_p((0,1),(.34,0),(.72,0),(w,1),(w-.225,1),(.565,.21),(.485,.21),(.225,1)),fill=255)
    if c=='N': _r(d,0,0,w,1,255,.20,(0,1,0,0));_r(d,v,h,w-v,1.01,0,.06,(0,1,0,0))
    if c=='I': _r(d,0,0,w,1)
    if c=='D': _r(d,0,0,w,1,255,.24,(0,1,1,0));_r(d,v,h,w-v,1-h,0,.09,(0,1,1,0));_r(d,-.01,h,v+.02,.33,0)
    if c=='O': _r(d,0,0,w,1,255,.24);_r(d,v,h,w-v,1-h,0,.09)
    return g
def _pinta(a,w,h,col): a=a.resize((round(w*K*S),round(h*K*S)),Image.LANCZOS);r=Image.new('RGBA',a.size,col+(0,));r.putalpha(a);return r
def palabra(t,f,alto,ancho,col=PLATA,sep=.16):
    G=[f(c) for c in t];W=int(sum(g.width for g in G)+sep*Q*(len(t)-1));im=Image.new('L',(W+2,Q));x=0
    for g in G: im.paste(255,(round(x),0),g);x+=g.width+sep*Q
    return _pinta(im,ancho,alto,col)
def texto(t,alto,ancho,col,tr=0):
    fo=ImageFont.truetype(SANS,400);x=0;im=Image.new('L',(400*len(t)+400,700));d=ImageDraw.Draw(im)
    for c in t: d.text((100+x,100),c,255,font=fo);x+=fo.getlength(c)+tr*400
    return _pinta(im.crop(im.getbbox()),ancho,alto,col)
def pon(im,t,x,y): im.alpha_composite(t,(round(x*K*S),round(y*K*S)))
def placa(w,h):
    q=K*S;im=Image.new('RGBA',(round(w*q),round(h*q)),(24,25,27,255));d=ImageDraw.Draw(im);R=lambda m,c,r:d.rounded_rectangle([m*q,m*q,(w-m)*q,(h-m)*q],r*q,fill=c)
    R(.003,(222,223,221,255),.012);R(.0075,(34,35,37,255),.010);R(.0100,(226,227,225,255),.009);n=(26,27,30)
    pon(im,texto('ECUADOR',.022,.150,n,.03),w/2-.075,.019);pon(im,texto('PDZ-279',.080,.345,n,.01),w/2-.1725,.056)
    for x in(.070,w-.070): d.ellipse([(x-.007)*q,.023*q,(x+.007)*q,.037*q],fill=(120,122,124,255));d.ellipse([(x-.0035)*q,.0265*q,(x+.0035)*q,.0335*q],fill=(60,61,63,255))
    return im
# vista, centro (z, y), imagen
def todos():
    L=[('frente',0.,.9665,palabra('ANDINO',trompa,.080,.436,sep=.17)),('atras',0.,.910,palabra('ANDINO',ancha,.114,.765)),('atras',0.,1.068,texto('AYMESA',.058,.335,PLATA,.02)),
       ('frente',0.,.4355,placa(.404,.160)),('atras',0.,.5185,placa(.408,.162))]
    return [(v,x,y,np.asarray(im).astype(np.float32)/255) for v,x,y,im in L]
if __name__=='__main__':
    import sys
    c=Image.new('RGB',(900,900),(46,48,52));y=15
    for v,_,_,im in todos(): im=Image.fromarray((im*255).astype('u1'));im=im.resize((im.width//4,im.height//4),Image.LANCZOS);c.paste(im,(20,y),im);y+=im.height+18
    c.save(sys.argv[1])
