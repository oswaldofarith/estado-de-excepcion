# Letras, corbatín y número: van dibujados a mano, porque Tripo no los hizo y de la lámina no se copia nada.
# uso: python3 letreros.py (los guarda en letreros/). A 3000 puntos por metro.
import os,numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageFilter
AQUI=os.path.dirname(os.path.abspath(__file__))+'/letreros/';K=3000;SS=4
LET='/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'
CORBATIN=np.array([(-.5,-.16),(-.42,.20),(-.16,.20),(-.20,.5),(.14,.5),(.18,.20),(.42,.20),(.5,-.16),(.24,-.16),(.20,-.5),(-.14,-.5),(-.18,-.16)])*[1,1]  # medio alto y medio ancho 0,5
def palabra(t,alto,ancho=1.5,inc=.22,sep=.10,fu=LET):  # máscara de una palabra: alto de las mayúsculas en metros, estirada a lo ancho e inclinada
    f=ImageFont.truetype(fu,round(alto*K*SS/.69));h=round(alto*K*SS);x=0;L=[]
    for c in t: L.append((c,x));x+=f.getlength(c)*ancho+sep*h
    m=Image.new('L',(int(x+h),h*2));
    for c,x_ in L:
        q=Image.new('L',(int(f.getlength(c))+h,h*2));ImageDraw.Draw(q).text((h//4,h*1.5),c,255,font=f,anchor='ls');q=q.resize((round(q.width*ancho),q.height));b=Image.new('L',m.size);b.paste(q,(int(x_),0));m=Image.fromarray(np.maximum(np.asarray(m),np.asarray(b)))
    m=m.transform((m.width+h,m.height),Image.AFFINE,(1,inc,-inc*h*1.5,0,1,0),Image.BILINEAR);m=m.crop(m.getbbox());return m.resize((max(1,round(m.width/SS)),max(1,round(m.height/SS))),Image.LANCZOS)
def pinta(m,arriba,abajo=None,borde=None):  # color parejo o de arriba abajo, con un filo oscuro si se pide
    p=6 if borde is not None else 1;q=Image.new('L',(m.width+4*p,m.height+4*p));q.paste(m,(2*p,2*p));a=np.asarray(q).astype(np.float32)/255;t=np.linspace(0,1,q.height)[:,None,None];c=np.array(arriba)*(1-t)+np.array(abajo or arriba)*t;c=np.broadcast_to(c,a.shape+(3,)).copy();e=a
    if borde is not None: e=np.maximum(a,.6*np.asarray(q.filter(ImageFilter.GaussianBlur(p/2))).astype(np.float32)/255);c=c*a[...,None]+np.array(borde)*(1-a[...,None])
    return Image.fromarray(np.dstack([c,e*255]).clip(0,255).astype(np.uint8))
def corbatin(w,h,filo=.0035):
    W,H=round(w*K*SS),round(h*K*SS);p=round(filo*K*SS);R=[]
    for d in(0,p): m=Image.new('L',(W,H));ImageDraw.Draw(m).polygon([tuple(q) for q in (CORBATIN*[1,-1]*[W-2*d*1.6,H-2*d]+[W/2,H/2])],fill=255);R.append(np.asarray(m.resize((W//SS,H//SS),Image.LANCZOS)).astype(np.float32)/255)
    y=np.linspace(0,1,R[0].shape[0])[:,None,None];oro=np.array([240,196,92])*(1-y)+np.array([176,120,30])*y;c=np.array([196,190,176])*(1-R[1][...,None])+oro*R[1][...,None];return Image.fromarray(np.dstack([c,R[0]*255]).astype(np.uint8))
def numero(w=.185,h=.215):  # la placa del rally: blanca, gastada, con su franja
    W,H=round(w*K),round(h*K);im=Image.new('RGB',(W,H),(226,224,214));d=ImageDraw.Draw(im);d.rectangle([0,0,W,int(H*.13)],fill=(204,132,48));d.rectangle([0,0,W-1,H-1],outline=(70,68,62),width=5)
    n=palabra('04',.128,.80,0,.06);im.paste((18,18,20),((W-n.width)//2,round(H*.565-n.height/2)),n)
    r=np.random.default_rng(4);n=sum(np.asarray(Image.fromarray(r.random((max(2,H//s),max(2,W//s))).astype(np.float32)).resize((W,H),Image.BICUBIC))*s**.5 for s in(6,14,40,90));n=(n-n.mean())/n.std()
    a=np.asarray(im).astype(np.float32);t=np.clip((n-1.1)/.5,0,1)[...,None]*.55;a=a*(1-t)+np.array([120,98,70])*t;a*=(1-.05*np.clip(n,-1,1))[...,None];return Image.fromarray(np.dstack([a.clip(0,255),np.full((H,W),255)]).astype(np.uint8))
def guarda():
    os.makedirs(AQUI,exist_ok=True);G=(206,208,210);N=(16,16,18)
    for n,i in dict(vitara=pinta(palabra('VITARA',.030),(222,224,226),(168,171,175),N),vitara4x4=pinta(palabra('4x4',.030),(222,224,226),(168,171,175),N),tapa_vitara=pinta(palabra('VITARA',.046,1.45),G),tapa_4x4=pinta(palabra('4x4',.046,1.45),G),corbatin=corbatin(.180,.068),numero=numero()).items(): i.save(AQUI+n+'.png')
I=lambda n:np.asarray(Image.open(AQUI+n+'.png').convert('RGBA')).astype(np.float32)/255
def todos(ex):  # (desde dónde se ve, x o z del centro, altura del centro, imagen)
    if ex: return [('der',.425,.755,I('vitara')),('izq',.425,.755,I('vitara')),('der',.10,.905,I('numero')),('izq',.10,.905,I('numero'))]
    return [('der',.435,.700,I('vitara')),('izq',.435,.700,I('vitara')),('atras',.115,1.095,I('corbatin')),('atras',.115,.985,I('tapa_vitara')),('atras',.115,.900,I('tapa_4x4')),('atras',.535,.695,I('vitara4x4'))]
if __name__=='__main__': guarda()
