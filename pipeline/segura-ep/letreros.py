# Los letreros de las láminas, escritos de nuevo (en las láminas unos salen deformes). Cada uno es una imagen de 1000 px por metro.
# Lo que en las láminas no se puede leer (el rayón rojo, la insignia azul de la compuerta, la placa y el
# texto del logo de atrás) no se inventa: se deja sin texto. La línea deforme sobre «D-MAX» es «LUV», el nombre del modelo.
import numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageOps
K=1000;S=4;FI='/usr/share/fonts/opentype/inter/';FC='/usr/share/fonts/truetype/crosextra/'
B='(255,)';BL=(242,244,246,255);CE=(58,160,214,255);VE=(74,150,62,255)
def texto(t,f,alto,ancho=None,col=BL,tr=0,ital=0):  # recortado al dibujo; alto (y ancho) en metros
    fo=ImageFont.truetype(f,400);x=0;im=Image.new('L',(400*len(t)+400,700));d=ImageDraw.Draw(im)
    for c in t: d.text((100+x,100),c,255,font=fo);x+=fo.getlength(c)+tr*400
    im=im.crop(im.getbbox())
    if ital: h=im.height;im=im.transform((im.width+int(h*ital),h),Image.AFFINE,(1,ital,-h*ital,0,1,0),Image.BICUBIC)
    h=round(alto*K*S);w=round(ancho*K*S) if ancho else round(im.width*h/im.height);a=im.resize((w,h),Image.LANCZOS);r=Image.new('RGBA',a.size,col[:3]+(0,));r.putalpha(a);return r
def hoja(w,h): return Image.new('RGBA',(round(w*K*S),round(h*K*S)),(255,255,255,0))
def pon(im,t,cx,cy): im.alpha_composite(t,(round(cx*K*S-t.width/2),round(cy*K*S-t.height/2)))
def estrella(d,cx,cy,r,col,gira=-90):
    a=np.radians(gira+np.arange(10)*36);R=np.where(np.arange(10)%2,r*.40,r);d.polygon([(cx+c,cy+s) for c,s in zip(R*np.cos(a),R*np.sin(a))],fill=col)
def emblema(D):  # laurel, círculo celeste y estrella; D = ancho del laurel
    im=hoja(D,D);n=im.width;d=ImageDraw.Draw(im);c=n/2;r=n*.335
    for s in(-1,1):
        for i,a in enumerate(np.linspace(100,-38,11)):
            t=np.radians(a);x,y=c+s*np.cos(t)*n*.415,c+np.sin(t)*n*.415;ta=np.degrees(np.arctan2(-np.cos(t),s*np.sin(t)))  # hacia arriba por el arco
            for g in(-32,30):
                h=np.radians(ta+g);u=np.array([np.cos(h),np.sin(h)]);v=np.array([-u[1],u[0]]);p=np.array([x,y]);l=n*.105;w=n*.026;q=[p+u*l*k+v*w*m for k,m in((0,0),(.3,.9),(.6,.8),(1,0),(.6,-.8),(.3,-.9))];d.polygon([tuple(z) for z in q],fill=VE)
    d.ellipse([c-r,c-r,c+r,c+r],fill=BL);r2=r*.955;d.ellipse([c-r2,c-r2,c+r2,c+r2],fill=CE);r3=r*.90;d.ellipse([c-r3,c-r3,c+r3,c+r3],outline=BL,width=max(2,int(n*.008)));estrella(d,c,c+r*.04,r*.80,BL)
    y=c+n*.425;q=n*.05
    for s in(-1,1): d.line([(c-s*q,y-q*.7),(c+s*q,y+q*.7)],fill=(196,44,40,255),width=int(n*.022))
    return im
def cscg():
    im=hoja(.60,.29);pon(im,texto('CSCG',FI+'InterDisplay-SemiBold.otf',.128,.30,tr=-.09),.30,.075)
    pon(im,texto('Corporación para la Seguridad',FI+'Inter-SemiBold.otf',.042,.585),.30,.188);pon(im,texto('Ciudadana de Guayaquil',FI+'Inter-SemiBold.otf',.042),.30,.243);return im
def independiente():
    im=hoja(.33,.34);pon(im,emblema(.215),.165,.112);pon(im,texto('GUAYAQUIL',FI+'Inter-Bold.otf',.034),.165,.255);pon(im,texto('INDEPENDIENTE',FI+'Inter-Bold.otf',.034,.31),.165,.306);return im
def ecu():
    im=hoja(.375,.215);d=ImageDraw.Draw(im);q=K*S;R=lambda x0,y0,x1,y1,c,r=.004:d.rounded_rectangle([x0*q,y0*q,x1*q,y1*q],r*q,fill=c)
    G=(196,201,205,255);R(.004,.004,.178,.098,G);d.polygon([(.03*q,.096*q),(.03*q,.128*q),(.062*q,.096*q)],fill=G);pon(im,texto('ECU',FI+'Inter-Bold.otf',.060,.150,col=(28,34,40,255)),.091,.051)
    ro=(204,30,38,255)
    for i,c in enumerate('911'): x=.088+i*.090;R(x,.103,x+.086,.190,ro,.003);pon(im,texto(c,FI+'Inter-Bold.otf',.058),x+.043,.1465)
    d.polygon([(.318*q,.189*q),(.346*q,.189*q),(.332*q,.213*q)],fill=ro)
    for i,t in enumerate(('Servicio Integrado','de Seguridad')): im.alpha_composite(texto(t,FI+'Inter-SemiBold.otf',.0205,(.178,.135)[i]),(round(.19*q),round((.016+i*.040)*q)))
    return im
def elite(a=.12):
    im=hoja(a*1.1,a*1.05);pon(im,texto('ELITE',FC+'Carlito-Bold.ttf',a*.33,a*.98),a*.55,a*.20);pon(im,texto('029',FC+'Carlito-Bold.ttf',a*.46,a*.98),a*.55,a*.72);return im
def solo(t): im=hoja(t.width/K/S+.01,t.height/K/S+.01);pon(im,t,im.width/K/S/2,im.height/K/S/2);return im
def alas():  # el logo de atrás: solo la estrella con el ala; su texto no se lee
    im=hoja(.30,.20);d=ImageDraw.Draw(im);q=K*S
    for k,(a,b,c) in enumerate(((.0,.0,(222,240,250,255)),(.018,.030,(120,196,232,255)),(.036,.060,(58,140,206,255)))):
        d.polygon([(x*q,y*q) for x,y in((.12+a*.5,.060+b),(.18,.030+b),(.285-a*1.6,.012+b),(.262-a*1.6,.040+b),(.19,.058+b),(.135+a*.4,.082+b))],fill=c)
    e=hoja(.16,.16);dd=ImageDraw.Draw(e);estrella(dd,.08*q,.084*q,.078*q,(236,244,250,255));estrella(dd,.08*q,.084*q,.058*q,(66,158,216,255));pon(im,e,.088,.105);return im
def rayo():  # el rayo claro que cruza la franja celeste
    im=hoja(.25,.22);d=ImageDraw.Draw(im);q=K*S
    for P in(((.240,.008),(.075,.128),(.150,.112)),((.140,.098),(.128,.132),(.010,.212),(.092,.150),(.060,.142))): d.polygon([(x*q,y*q) for x,y in P],fill=(226,244,252,255))
    return im
def capo():
    im=hoja(.60,.68);pon(im,emblema(.40),.30,.215);pon(im,texto('GUAYAQUIL',FI+'Inter-Bold.otf',.062,.42),.30,.535);pon(im,texto('INDEPENDIENTE',FI+'Inter-Bold.otf',.062,.58),.30,.625);return im
def placa():  # en blanco, con el borde recto (el original lo trae mordido)
    im=hoja(.352,.176);d=ImageDraw.Draw(im);q=K*S;d.rectangle([0,0,im.width,im.height],fill=(12,12,13,255))
    for m,c in((.018,(206,210,212,255)),(.023,(120,125,128,255)),(.0255,(206,210,212,255))): d.rounded_rectangle([m*q,m*q,im.width-m*q,im.height-m*q],.010*q,fill=c)
    return im
IB=FI+'Inter-ExtraBold.otf';PL=(196,200,204,255)
# vista, centro (x o z, y; en el capó x del borde de atrás), imagen
def todos():
    L=[];c,i,e,el,a,ra=cscg(),independiente(),ecu(),elite(),alas(),rayo();ls=solo(texto('LS',IB,.032,.12,col=PL,ital=.3))
    for v in('izq','der'):
        L+=[(v,.700,.838,c),(v,.200,.838,i),(v,-.400,.868,e),(v,1.262,1.140,el),(v,-2.19,1.0,a if v=='izq' else ImageOps.mirror(a)),(v,-1.514,1.096,ra if v=='izq' else ImageOps.mirror(ra)),(v,1.015,1.035,ls)]
    L+=[('atras',0,.835,solo(texto('SEGURA EP',FI+'Inter-Bold.otf',.082,.50))),('atras',.545,1.045,elite(.14)),('atras',-.555,.828,solo(texto('D-MAX',IB,.036,.22,col=PL))),('atras',-.62,.880,solo(texto('LUV',IB,.027,.09,col=PL)))]
    L+=[('atras',-.004,.627,placa())]
    L+=[('capo',1.745,0,capo().resize((round(.94*.60*K*S),round(.94*.68*K*S)),Image.LANCZOS))];return [(v,x,y,np.asarray(im).astype(np.float32)/255) for v,x,y,im in L]
if __name__=='__main__':
    import sys
    c=Image.new('RGB',(2400,1500),(20,20,22));x=y=20;hh=0
    for im in(cscg(),independiente(),ecu(),elite(),alas(),capo(),solo(texto('SEGURA EP',FI+'Inter-Bold.otf',.082,.50)),solo(texto('D-MAX',IB,.036,.22,col=PL)),solo(texto('LS',IB,.032,.12,col=PL,ital=.3))):
        im=im.resize((im.width//3,im.height//3),Image.LANCZOS)
        if x+im.width>2400: x=20;y+=hh+20;hh=0
        c.paste(im,(x,y),im);x+=im.width+20;hh=max(hh,im.height)
    c.save(sys.argv[1])
