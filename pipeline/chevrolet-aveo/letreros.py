# Todo lo escrito, dibujado de nuevo para que se lea nítido (en las láminas y en Tripo salía deforme): los nombres del baúl, que van en las
# dos versiones, y lo del taxi: cooperativa, registro, disco, placas, adhesivos y las caras del copete. En metros sobre la carrocería.
# Las vistas de atrás y de tres cuartos de la lámina dicen «DUGGO» y «DIGCO» donde la de lado dice «DISCO»: va DISCO.
import numpy as np
from PIL import Image,ImageDraw,ImageFont
K=2000;SANS='/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf';NEGRO=(22,20,16);NARANJA=(236,126,44);AMARILLO=(248,196,34);CREMA=(250,240,196);ROJO=(178,26,24)
def letras(t,alto,ancho,tr=.02):  # el texto como mancha, estirado a ese alto y ancho
    fo=ImageFont.truetype(SANS,400);x=0;im=Image.new('L',(420*len(t)+600,700));d=ImageDraw.Draw(im)
    for c in t: d.text((100+x,100),c,255,font=fo);x+=fo.getlength(c)+tr*400
    return im.crop(im.getbbox()).resize((round(ancho*K),round(alto*K)),Image.LANCZOS)
def hoja(w,h,fondo=None,r=.012): # fondo: del color de la calcomanía, con esquinas redondas
    im=Image.new('RGBA',(round(w*K),round(h*K)),(fondo or NEGRO)+(0,))
    if fondo: m=Image.new('L',im.size);ImageDraw.Draw(m).rounded_rectangle((0,0,im.width-1,im.height-1),r*K,fill=255);im.putalpha(m)
    return im
def pon(im,t,cx,cy,ancho,alto,col=NEGRO,**k):  # centrado en (cx, cy) metros desde la esquina de arriba a la izquierda
    m=letras(t,alto,ancho,**k);q=Image.new('RGBA',m.size,col+(255,));q.putalpha(m);im.alpha_composite(q,(round(cx*K-m.width/2),round(cy*K-m.height/2)))
def marco(im,g,r=.012,col=NEGRO,ad=0): a=ad*K;ImageDraw.Draw(im).rounded_rectangle((a,a,im.width-1-a,im.height-1-a),r*K,outline=col+(255,),width=round(g*K))
def coop():
    im=hoja(.64,.38);pon(im,'COOP. DE TAXIS',.32,.050,.600,.062);pon(im,'GUAYAQUIL',.32,.152,.445,.062);pon(im,'R.M. G-04281',.32,.310,.470,.056);return im
def disco():
    im=hoja(.27,.25);marco(im,.007,.022);pon(im,'DISCO',.135,.068,.215,.052);pon(im,'45',.135,.165,.150,.100);return im
def aleta(): im=hoja(.23,.17);pon(im,'DISCO',.115,.035,.200,.050);pon(im,'45',.115,.120,.115,.074);return im
def taxi(w,h): im=hoja(w+.02,h+.02);pon(im,'TAXI',w/2+.01,h/2+.01,w,h);return im
def parachoque(): im=hoja(.33,.06);pon(im,'DISCO 45',.165,.030,.310,.044);return im
def placa(w,h):
    im=hoja(w,h,NARANJA,.012);marco(im,.004,.010,ad=.004);pon(im,'ECUADOR',w/2,h*.18,w*.36,h*.13);pon(im,'GBA-2745',w/2,h*.59,w*.86,h*.47,tr=.05);d=ImageDraw.Draw(im)
    for x in(.17,.83): d.ellipse([round(v*K) for v in(w*x-.006,h*.15-.006,w*x+.006,h*.15+.006)],fill=(120,64,26,255))
    return im
def adhesivo(): im=hoja(.25,.090,AMARILLO,.012);marco(im,.003,.012);pon(im,'TAXI',.125,.045,.200,.052);return im
def celeste():
    im=hoja(.095,.078,(120,190,226),.004);d=ImageDraw.Draw(im);d.rectangle([round(v*K) for v in(.008,.030,.087,.070)],fill=(222,240,248,255));d.rectangle([round(v*K) for v in(.014,.038,.060,.046)],fill=(70,120,170,255));d.rectangle([round(v*K) for v in(.014,.054,.075,.060)],fill=(70,120,170,255));return im
def cromo(t,w,h):  # letras plateadas con el filo de abajo en sombra
    im=hoja(w+.012,h+.012);m=letras(t,h,w,tr=.10);im.paste((24,25,27,255),(round(.0075*K),round(.0078*K)),m);g=np.linspace(236,150,m.height)[:,None].repeat(m.width,1).astype(np.uint8);im.paste(Image.merge('RGBA',[Image.fromarray(g)]*3+[Image.new('L',m.size,255)]),(round(.006*K),round(.006*K)),m);return im
def copete():  # la cara de adelante (y la de atrás) del copete, sin recortar
    im=hoja(.46,.16,CREMA,0);pon(im,'TAXI',.23,.082,.270,.088,ROJO,tr=.04);return im
_f=lambda im:np.asarray(im).astype(np.float32)/255
def todos(M):  # versión (0 las dos, 1 taxi), vista, centro (z o x, y), ancho en metros, imagen. M: los sitios (medidas.py)
    I=dict(aveo=lambda:cromo('AVEO',.150,.026),lt=lambda:cromo('1.6 LT',.135,.024),coop=coop,disco=disco,aleta=aleta,taxi=lambda:taxi(.285,.092),parachoque=parachoque,placaF=lambda:placa(.41,.150),placaT=lambda:placa(.36,.155),adhesivo=adhesivo,celeste=celeste);J={};L=[]
    for v,vista,n,x,y in M: q=J[n]=J.get(n) or I[n]();L.append((v,vista,x,y,q.width/K,_f(q)))
    return L
if __name__=='__main__':
    import sys
    c=Image.new('RGB',(2600,1000),(228,176,40));x=y=10;hm=0
    for f in(coop,disco,aleta,lambda:taxi(.285,.092),parachoque,lambda:placa(.41,.15),lambda:placa(.36,.155),adhesivo,celeste,lambda:cromo('AVEO',.15,.026),lambda:cromo('1.6 LT',.135,.024),copete):
        q=f();
        if x+q.width>2590: x=10;y+=hm+10;hm=0
        c.paste(q,(x,y),q);x+=q.width+15;hm=max(hm,q.height)
    c.save(sys.argv[1])
