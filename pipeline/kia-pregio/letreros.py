# Los letreros y las franjas del expreso, como en la lámina, dibujados para que se lean nítidos: EXPRESO en la trompa y, a cada lado, las
# rayas de la puerta, las flechas que apuntan para adelante, los textos y la franja negra. (El costado de la lámina dice «BISCO H-048» y la
# vista en perspectiva «DISCO H-048»: va DISCO, que es como se llama ese número.) Todo en metros sobre la carrocería.
import numpy as np
from PIL import Image,ImageDraw,ImageFont
K=1000;S=2;NEGRO=(20,20,21);SANS='/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'
def letras(t,alto,ancho,tr=.02,cursiva=0):  # el texto como mancha, estirado a ese alto y ancho
    fo=ImageFont.truetype(SANS,400);x=0;im=Image.new('L',(420*len(t)+600,700));d=ImageDraw.Draw(im)
    for c in t: d.text((100+x,100),c,255,font=fo);x+=fo.getlength(c)+tr*400
    if cursiva: im=im.transform(im.size,Image.AFFINE,(1,cursiva,-cursiva*250,0,1,0),Image.BICUBIC)
    return im.crop(im.getbbox()).resize((round(ancho*K*S),round(alto*K*S)),Image.LANCZOS)
X0,X1,Y0,Y1=-2.20,2.00,.58,1.26  # lo que cubre el dibujo del costado
def costado(der):  # der: el lado derecho, donde la trompa queda a la derecha; lo que apunta va en espejo y lo escrito no
    q=K*S;W,H=round((X1-X0)*q),round((Y1-Y0)*q);im=Image.new('L',(W,H));d=ImageDraw.Draw(im)
    px=lambda x:(x-X0)*q if der else (X1-x)*q
    P=lambda L:d.polygon([(px(x),(Y1-y)*q) for x,y in L],fill=255)
    for i in range(5): x=1.905-i*.236;P([(x,.880),(x-.134,.880),(x-.238,1.040),(x-.104,1.040)])          # rayas de la puerta
    for i in range(11): x=.612-i*.2165;P([(x,.950),(x-.080,1.043),(x-.158,1.043),(x-.083,.950),(x-.150,.857),(x-.074,.857)])  # flechas
    P([(1.0,.803),(-2.139,.803),(-2.139,.742),(1.0,.742)])                                                    # la franja (la recorta el arco de las ruedas)
    def T(t,x0,x1,y0,y1,**k): m=letras(t,y1-y0,x0-x1,**k);im.paste(255,(round(px(x1) if der else px(x0)),round((Y1-y1)*q)),m)
    T('EXPRESO ESCOLAR E INSTITUCIONAL',.440,-1.930,1.104,1.216)
    T('COOPERATIVA DE TRANSPORTE',.490,-.680,.612,.684,tr=.03)
    T('DISCO',-1.795,-2.062,.962,1.040);T('H-048',-1.795,-2.075,.858,.936)
    return im
def trompa(): return letras('EXPRESO',.112,.545,tr=.015,cursiva=.20)
# vista, centro (z o x, y), ancho y alto en metros, mancha
def todos():
    L=[('der',(X0+X1)/2,(Y0+Y1)/2,costado(True)),('izq',(X0+X1)/2,(Y0+Y1)/2,costado(False)),('frente',.006,1.083,trompa())]
    return [(v,x,y,np.asarray(im).astype(np.float32)/255) for v,x,y,im in L]
if __name__=='__main__':
    import sys
    c=Image.new('L',(2200,1200),255);y=10
    for v,_,_,m in todos(): m=Image.fromarray((255-m*255).astype('u1')).resize((m.shape[1]//4,m.shape[0]//4),Image.LANCZOS);c.paste(m,(20,y));y+=m.height+20
    c.save(sys.argv[1])
