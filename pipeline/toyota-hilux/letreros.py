# El escudo de la parrilla se recorta de la vista limpia de adelante que se le dio a Tripo; HILUX, TOYOTA y el óvalo del costado, que en la
# lámina son de pocos puntos, se escriben. Se guardan en letreros/ a 1500 puntos por metro.
# El escudo queda en la carpeta de trabajo W: sale de la lámina y no va en el repositorio.   uso: W=<trabajo> python3 letreros.py <frente.png> [vista.jpg]
import sys,os,numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageFilter,ImageChops
AQUI=os.path.dirname(os.path.abspath(__file__))+'/letreros/';W0=os.environ.get('W','.')+'/';K=1500
def texto(t,w,h,inc,n):  # letras cromadas con un borde oscuro fino
    S=6;f=ImageFont.truetype('/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',400);b=f.getbbox(t);m=Image.new('L',(b[2]-b[0]+40,b[3]-b[1]+40));ImageDraw.Draw(m).text((20-b[0],20-b[1]),t,font=f,fill=255);W,H=round(w*K*S),round(h*K*S)
    m=m.crop(m.getbbox()).resize((W,H),Image.LANCZOS);p=round(H*.25+3*S);q=Image.new('L',(W+2*p,H+2*p));q.paste(m,(p,p));q=q.transform(q.size,Image.AFFINE,(1,inc,-inc*q.height/2,0,1,0),Image.BICUBIC)
    g=q.filter(ImageFilter.MaxFilter(2*S+1));a=np.asarray(q).astype(float)/255;y=np.linspace(0,1,q.height)[:,None];c=(188-62*np.clip((y-.2)/.6,0,1))*a+46*(1-a);o=np.dstack([c,c,c*1.01,np.asarray(g)]).clip(0,255).astype(np.uint8)
    Image.fromarray(o).resize((q.width//S,q.height//S),Image.LANCZOS).save(AQUI+n+'.png')
def escudo(im,n,w,h):  # los tres óvalos
    S=8;W,H=round(w*K*S),round(h*K*S);m=Image.new('L',(W,H));d=ImageDraw.Draw(m);t=max(1,round(H*.10))
    for x0,y0,x1,y1 in((0,0,1,1),(.17,.03,.83,.47),(.37,.03,.63,.97)): d.ellipse([x0*W,y0*H,x1*W-1,y1*H-1],outline=255,width=t)
    g=m.filter(ImageFilter.MaxFilter(2*S+1));a=np.asarray(m).astype(float)/255;c=176*a+48*(1-a);Image.fromarray(np.dstack([c,c,c,np.asarray(g)]).astype(np.uint8)).resize((W//S,H//S),Image.LANCZOS).save(AQUI+n+'.png')
def recorta(f):
    os.makedirs(AQUI,exist_ok=True);im=Image.open(f).convert('RGB');cx,cy,rx,ry=ESC;q=im.crop((round(cx-rx),round(cy-ry),round(cx+rx),round(cy+ry))).resize((round(.212*K),round(.146*K)),Image.LANCZOS)
    m=Image.new('L',(q.width*4,q.height*4));ImageDraw.Draw(m).ellipse([4,4,m.width-5,m.height-5],fill=255);q=q.convert('RGBA');q.putalpha(m.resize(q.size,Image.LANCZOS));q.save(W0+'escudo-frente.png')
    texto('HILUX',.232,.042,.18,'hilux');texto('TOYOTA',.225,.036,0,'toyota');escudo(None,'ovalo',.062,.040)
ESC=(2272,1833,202,139)
def todos():  # vista, centro (z o x, y), imagen RGBA 0..1
    I=lambda n:np.asarray(Image.open((W0 if n=='escudo-frente' else AQUI)+n+'.png').convert('RGBA')).astype(np.float32)/255;E,H,T,O=(I(n) for n in('escudo-frente','hilux','toyota','ovalo'))
    return [('frente',.008,.897,E),('der',1.045,.992,H),('izq',1.045,.992,H),('der',1.282,.992,O),('izq',1.282,.992,O),('atras',.50,1.022,T),('atras',-.50,1.022,T)]
if __name__=='__main__': recorta(sys.argv[1])
