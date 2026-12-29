# Los letreros de la lámina, dibujados a mano para que se lean nítidos y al derecho en los dos lados: POLICÍA en el frente y el tanque, 911 en
# los costados, el escudo con el cóndor y la placa. Usa las letras cuadradas de la camioneta (../policia-3d/letreros.py).
import importlib.util,os
import numpy as np
from PIL import Image,ImageDraw
_s=importlib.util.spec_from_file_location('letras_policia',os.path.join(os.path.dirname(os.path.abspath(__file__)),'../policia-3d/letreros.py'));_l=importlib.util.module_from_spec(_s);_s.loader.exec_module(_l)
K,S,FI=_l.K,_l.S,_l.FI;palabra,texto,hoja,pon=_l.palabra,_l.texto,_l.hoja,_l.pon
AZ=(27,62,158);BL=(240,242,244);CAFE=(92,58,30);ORO=(196,146,52)
def escudo(alto=.085):  # el cóndor con las alas abiertas sobre el escudo tricolor
    n=1200;im=Image.new('RGBA',(n,n),(0,0,0,0));d=ImageDraw.Draw(im);c=n/2
    for s in(1,-1):
        P=lambda *V:[(c+s*x*n,y*n) for x,y in V]
        for i in range(6):  # las plumas, de afuera hacia adentro
            a=i/5;d.polygon(P((.06,.30+.05*a),(.46-.27*a,.02+.10*a),(.49-.27*a,.15+.13*a),(.40-.25*a,.33+.12*a),(.10,.50+.02*a)),fill=CAFE if i%2 else ORO)
        d.polygon(P((.02,.24),(.14,.27),(.16,.46),(.04,.52)),fill=CAFE)
        d.polygon(P((.10,.62),(.27,.66),(.22,.80),(.08,.86)),fill=(36,96,52));d.line(P((.12,.64),(.24,.70),(.14,.84)),fill=ORO,width=16)
    d.ellipse([c-.055*n,.10*n,c+.055*n,.22*n],fill=CAFE);d.polygon([(c-.05*n,.15*n),(c-.12*n,.19*n),(c-.04*n,.20*n)],fill=ORO);d.rectangle([c-.05*n,.205*n,c+.05*n,.24*n],fill=BL)
    d.ellipse([c-.17*n,.36*n,c+.17*n,.92*n],fill=ORO);d.ellipse([c-.14*n,.39*n,c+.14*n,.89*n],fill=(116,178,222))
    m=Image.new('L',(n,n));ImageDraw.Draw(m).ellipse([c-.14*n,.39*n,c+.14*n,.89*n],fill=255);q=Image.new('RGBA',(n,n));e=ImageDraw.Draw(q)
    e.rectangle([0,.64*n,n,n],fill=(44,112,72));e.polygon([(c-.15*n,.66*n),(c-.02*n,.50*n),(c+.15*n,.66*n)],fill=(240,240,244));e.rectangle([0,.76*n,n,.82*n],fill=(38,84,166));e.rectangle([0,.82*n,n,n],fill=(190,36,40));e.ellipse([c-.03*n,.42*n,c+.03*n,.48*n],fill=(244,196,48));e.rectangle([0,0,n,.40*n],fill=(244,196,48))
    im.paste(q,(0,0),Image.composite(q.getchannel('A'),Image.new('L',(n,n)),m));im=im.crop(im.getbbox());h=round(alto*K*S);return im.resize((round(im.width*h/im.height),h),Image.LANCZOS)
def policia(ancho,col=AZ):  # ancho en metros; alto de letra según la lámina
    return palabra('POLICÍA',ancho*.178,ancho,col)[0]
def placa(w=.21,h=.155):
    im=hoja(w,h);d=ImageDraw.Draw(im);q=K*S;R=lambda m,c,r:d.rounded_rectangle([m*q,m*q,(w-m)*q,(h-m)*q],r*q,fill=c);R(0,(40,44,52,255),.012);R(.003,(238,241,244,255),.010);R(.007,AZ+(255,),.008);R(.0095,(238,241,244,255),.007)
    pon(im,texto('ECUADOR',FI+'Inter-SemiBold.otf',.020,.105,AZ),w/2-.0525,.027);pon(im,texto('POLICÍA',FI+'InterDisplay-ExtraBold.otf',.056,.160,AZ),w/2-.080,.066)
    for x in(.028,w-.028): d.ellipse([(x-.004)*q,.022*q,(x+.004)*q,.030*q],fill=(120,124,130,255))
    return im
def condor(alto):  # el de la tapa del motor, dorado
    a=np.asarray(escudo(alto)).astype(float);g=.55+.75*a[...,:3].mean(-1,keepdims=True)/255;return Image.fromarray(np.concatenate([np.clip(g*np.array([172,138,70]),0,255),a[...,3:]],-1).astype('u1'))
def n911(alto,pre='',col=BL): return texto(pre+'911',FI+'InterDisplay-ExtraBold.otf',alto,None,col,.02)
# vista, centro (x en los costados, z atrás y adelante; y), imagen. En los costados el letrero sube o baja con la franja azul.
def todos():
    gira=lambda im,a:im.rotate(a,resample=Image.BICUBIC,expand=True);L=[]
    for v,s in(('izq',1),('der',-1)):
        L+=[(v,.115,.960,gira(policia(.29),-19*s)),(v,.135,1.052,gira(escudo(.075),-10*s)),(v,.338,.712,gira(n911(.034,'L '),-10*s)),(v,-.628,.823,gira(n911(.032,'L '),27*s))]
    L+=[('izq',.100,.415,condor(.055)),('frente',0.,1.075,policia(.125)),('frente',0.,1.150,escudo(.085)),('atras',0.,.765,placa(.19,.132))]
    return [(v,x,y,np.asarray(im).astype(np.float32)/255) for v,x,y,im in L]
if __name__=='__main__':
    import sys
    c=Image.new('RGB',(1500,900),(170,176,184));x=y=10
    for im in(escudo(),policia(.33),placa(),n911(.05,'L ')): im=im.copy();im.thumbnail((700,420));c.paste(im,(x,y),im);x,y=(x+740,y) if x<700 else (10,y+440)
    c.save(sys.argv[1])
