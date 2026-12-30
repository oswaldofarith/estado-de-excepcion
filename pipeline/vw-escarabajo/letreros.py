# El nombre de la tapa del motor, escrito a mano alzada con trazos propios, y las dos placas.   uso: python3 letreros.py <muestra.png>
import numpy as np
from PIL import Image,ImageDraw,ImageFont
from scipy.interpolate import splprep,splev
S=4;K=1000;SANS='/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'  # K: puntos por metro
# cada letra: trazos (x, y) con la base en 0 y las chiquitas de alto 1; el ancho al final
L=dict(V=([[(0,1.75),(.22,1.95),(.40,1.7),(.62,0),(1.02,1.35),(1.32,1.95),(1.55,1.85)]],1.25),o=([[(.62,.95),(.25,.85),(.10,.42),(.35,0),(.68,.25),(.72,.72),(.52,.98),(.60,.80),(1.0,.86)]],.95),
 l=([[(-.02,.55),(.35,1.1),(.50,1.8),(.32,1.95),(.20,1.4),(.22,.3),(.42,0),(.72,.35)]],.62),k=([[(.02,.5),(.38,1.2),(.45,1.85),(.26,1.95),(.20,1.2),(.18,0)],[(.20,.45),(.55,.95),(.62,.72),(.30,.52),(.60,.05),(.92,.35)]],.85),
 s=([[(-.05,.30),(.38,1.0),(.40,.75),(.58,.30),(.32,0),(.08,.10)],[(.32,0),(.62,.08),(.84,.40)]],.75),w=([[(-.05,.45),(.15,.95),(.18,.30),(.38,0),(.62,.35),(.68,.92),(.68,.30),(.90,0),(1.15,.40),(1.18,.95),(1.42,.80)]],1.35),
 a=([[(.70,.85),(.42,1.0),(.12,.62),(.20,.06),(.48,.12),(.70,.85),(.70,.25),(.86,0),(1.08,.35)]],1.0),g=([[(.70,.85),(.42,1.0),(.12,.62),(.20,.10),(.48,.15),(.72,.90),(.66,-.35),(.36,-.80),(.12,-.50),(.55,-.10),(1.05,.40)]],1.0),
 e=([[(-.05,.32),(.35,.45),(.55,.80),(.38,1.0),(.14,.70),(.20,.12),(.45,0),(.82,.40)]],.75),n=([[(-.05,.45),(.15,.95),(.16,.05)],[(.16,.30),(.45,.95),(.66,.80),(.64,.20),(.82,0),(1.10,.40)]],1.0))
def nombre(t,ancho,incl=.22,sube=.21,grosor=.0032,col=(214,215,213)):
    T=[];x=0
    for c in t:
        for q in L[c][0]:
            u=np.linspace(0,1,40);a,b=splev(u,splprep(np.array(q,float).T,s=0,k=min(3,len(q)-1))[0]);T.append(np.c_[a+x+b*incl,b])
        x+=L[c][1]
    T=[np.c_[q[:,0],q[:,1]+q[:,0]*sube] for q in T];todo=np.concatenate(T);lo,hi=todo.min(0),todo.max(0);k=(ancho-2*grosor)/(hi[0]-lo[0]);w,h=ancho,(hi[1]-lo[1])*k+2*grosor
    m=Image.new('L',(round(w*K*S),round(h*K*S)));d=ImageDraw.Draw(m)
    for q in T:
        p=[tuple(v) for v in np.c_[(q[:,0]-lo[0])*k+grosor,(hi[1]-q[:,1])*k+grosor]*K*S];r=grosor*K*S/2;d.line(p,255,round(2*r),'curve')
        for a,b in p: d.ellipse([a-r,b-r,a+r,b+r],fill=255)
    som=Image.new('L',m.size);som.paste(m,(round(.0010*K*S),round(.0016*K*S)));o=Image.new('RGBA',m.size,(10,10,12,0));o.putalpha(som.point(lambda v:v*150//255));f=Image.new('RGBA',m.size,col+(0,));f.putalpha(m);o.alpha_composite(f);return o,w,h
def texto(t,alto,ancho,col,tr=0):
    fo=ImageFont.truetype(SANS,400);x=0;im=Image.new('L',(400*len(t)+400,700));d=ImageDraw.Draw(im)
    for c in t: d.text((100+x,100),c,255,font=fo);x+=fo.getlength(c)+tr*400
    a=im.crop(im.getbbox()).resize((round(ancho*K*S),round(alto*K*S)),Image.LANCZOS);r=Image.new('RGBA',a.size,col+(0,));r.putalpha(a);return r
def placa(w,h):
    q=K*S;im=Image.new('RGBA',(round(w*q),round(h*q)),(226,227,225,255));d=ImageDraw.Draw(im);n=(26,27,30);d.rounded_rectangle([.004*q,.004*q,(w-.004)*q,(h-.004)*q],.008*q,outline=(40,41,44),width=round(.0022*q))
    im.alpha_composite(texto('ECUADOR',.017,.115,n,.03),(round((w/2-.0575)*q),round(.0125*q)));im.alpha_composite(texto('GHV-368',.060,.255,n,.01),(round((w/2-.1275)*q),round(.040*q)));return im
PLACA=(.300,.115);PLACA_Y=(.374,.640)  # tamaño, y a qué altura va el medio de cada una (adelante, atrás)
def todos():  # vista, centro (z, y), ancho y alto en metros, imagen RGBA 0..1, y hasta dónde llega hacia adentro (x mínimo)
    A=lambda im:np.asarray(im.resize((max(1,im.width//S*2),max(1,im.height//S*2)),Image.LANCZOS)).astype(np.float32)/255
    n,w,h=nombre('Volkswagen',.235);p=placa(*PLACA)
    return [('frente',0.,PLACA_Y[0],*PLACA,A(p),2.010),('atras',0.,PLACA_Y[1],*PLACA,A(p),1.72),('atras',-.19,.857,w,h,A(n),1.5)]
if __name__=='__main__':
    import sys
    c=Image.new('RGB',(1300,900),(30,80,150));y=20
    for _,_,_,w,h,im,_x in todos(): im=Image.fromarray((im*255).astype('u1'));im=im.resize((round(w*4000),round(h*4000)));c.paste(im,(20,y),im);y+=im.height//1+10 if y>20 else 0
    n=nombre('Volkswagen',.235)[0];c.paste(n,(20,500),n);c.save(sys.argv[1])
