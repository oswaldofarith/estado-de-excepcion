# Lo que va escrito, como en la lámina de Oswaldo: LOGAN atrás en las dos versiones y, en el taxi, la cooperativa, los números, el escudo de la
# puerta de atrás, la placa y el copete. Se dibuja nítido con las medidas de la vista lateral y de los recuadros (en las vistas de atrás y de
# tres cuartos las letras de la lámina salen deformes). El escudo se recorta de la lámina con la orden de abajo; ni ella ni el recorte van en el repositorio (el recorte está en /mnt/project-files/carros3d/renault-logan/escudo.png).
# uso: python3 letreros.py escudo <lámina>   vuelve a recortar el escudo
#      python3 letreros.py muestra.png       los dibuja todos para mirarlos
import os,sys,numpy as np
from PIL import Image,ImageDraw,ImageFont
AQUI=os.path.dirname(os.path.abspath(__file__))+'/letreros/';K=1200;NEGRO=(20,18,14)
SANS='/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'
def mancha(t,ancho,alto,tr=.02,k=K):  # el texto, estirado a ese ancho y con ese alto de mayúscula (la cola de la Q baja)
    fo=ImageFont.truetype(SANS,400);im=Image.new('L',(420*len(t)+400,800));d=ImageDraw.Draw(im);x=100
    for c in t: d.text((x,100),c,255,font=fo);x+=fo.getlength(c)+tr*400
    a=np.asarray(im);xs=np.nonzero(a.max(0))[0];b=fo.getbbox('H');top=100+b[1];ca=b[3]-b[1];q=im.crop((xs[0],top-20,xs[-1]+1,top+ca+100));e=alto*k/ca
    return q.resize((max(2,round(ancho*k)),max(2,round(q.height*e))),Image.LANCZOS),(q.height/2-20-ca/2)*e/k  # imagen y cuánto queda su centro por debajo del centro de las mayúsculas
def rgba(m,c): a=np.asarray(m).astype(np.float32)/255;r=np.zeros(a.shape+(4,),np.float32);r[...,:3]=np.array(c)/255;r[...,3]=a;return r
def texto(v,x,y,t,ancho,alto,c=NEGRO,tr=.02): m,d=mancha(t,ancho,alto,tr);return (v,x,y-d,ancho,rgba(m,c))
def placa(k=3000,w=.42,h=.159):
    s=2;W,H=round(w*k*s/2),round(h*k*s/2);im=Image.new('RGBA',(W,H),(0,0,0,0));d=ImageDraw.Draw(im);u=W/960
    d.rounded_rectangle((0,0,W-1,H-1),44*u,(24,16,10,255));d.rounded_rectangle((6*u,6*u,W-6*u,H-6*u),38*u,(232,128,48,255));d.rounded_rectangle((18*u,18*u,W-18*u,H-18*u),28*u,(24,16,10,255));d.rounded_rectangle((25*u,25*u,W-25*u,H-25*u),23*u,(236,132,50,255))
    for x in(190,768): d.rounded_rectangle((x*u-27*u,46*u,x*u+27*u,68*u),10*u,(40,30,26,255));d.rounded_rectangle((x*u-20*u,49*u,x*u+20*u,63*u),7*u,(226,226,228,255))
    def T(t,x0,x1,y0,y1): f=H/408;m,_=mancha(t,(x1-x0)*u/1000,(y1-y0)*f/1000,k=1000);a=np.asarray(m);r=np.nonzero(a.max(1)>40)[0];m=m.crop((0,r[0],m.width,r[-1]+1)).resize((round((x1-x0)*u),round((y1-y0)*f)),Image.LANCZOS);im.paste((18,14,12,255),(round(x0*u),round(y0*f)),m)
    T('ECUADOR',283,677,56,130);T('GBA-3921',74,882,176,346)
    return np.asarray(im.resize((W//2,H//2),Image.LANCZOS)).astype(np.float32)/255
def blanca(k=1500,w=.42,h=.159):
    W,H=round(w*k),round(h*k);im=Image.new('RGBA',(W*2,H*2),(0,0,0,0));d=ImageDraw.Draw(im);d.rounded_rectangle((0,0,2*W-1,2*H-1),24,(70,72,76,255));d.rounded_rectangle((5,5,2*W-6,2*H-6),20,(232,233,235,255));return np.asarray(im.resize((W,H),Image.LANCZOS)).astype(np.float32)/255
def cartel(w=512,h=192):  # una cara del copete, crema con TAXI
    im=Image.new('RGB',(w,h),(246,236,176));m,b=mancha('TAXI',.64,.205,k=w);im.paste(NEGRO,((w-m.width)//2,round(h*.53+b*w-m.height/2)),m);return np.asarray(im).astype(np.float32)/255
def recorta(f):  # el escudo sin el amarillo de la puerta: el amarillo se despeja con el tono de alrededor
    os.makedirs(AQUI,exist_ok=True);a=np.asarray(Image.open(f).convert('RGB').crop((1078,996,1140,1070)).resize((496,592),Image.LANCZOS)).astype(np.float32);h,w=a.shape[:2]
    b=np.r_['0,2',a[:,:8].reshape(-1,3),a[:,-8:].reshape(-1,3)];y=np.r_[np.repeat(np.arange(h),8),np.repeat(np.arange(h),8)];A=np.c_[np.ones(len(y)),y/h,(y/h)**2];x=np.linalg.lstsq(A,b,rcond=None)[0];t=np.arange(h)/h;fo=(np.c_[np.ones(h),t,t*t]@x)[:,None]
    d=np.abs(a-fo).max(2);al=np.clip((d-16)/34,0,1);yy,xx=np.mgrid[:h,:w];adentro=(np.abs(xx-w*.5)<w*.265)&(yy>h*.20)&(yy<h*.72-np.abs(xx-w*.5)*.0+ (w*.265-np.abs(xx-w*.5))*.5);al=np.where(adentro,1,al)
    k=np.dstack([a,al*255]);Image.fromarray(k.round().clip(0,255).astype(np.uint8)).save(AQUI+'escudo.png')
# (vista, centro x o z, centro y, ancho en metros, imagen RGBA 0..1). atrás: z hacia la derecha del carro
PLACA_F,PLACA_A,PLACA_W,PLACA_H,PLACA_X=(0,.463),(0,.489),.42,.159,(2.178,2.142)  # centros (z, y), tamaño y a qué x va su cara
def todos(taxi):
    P=placa() if taxi else blanca();L=[('placaF',*PLACA_F,PLACA_W,P),('placaA',*PLACA_A,PLACA_W,P),texto('atras',-.01,.836,'LOGAN',.235,.030,(196,198,202),.10),texto('atras',-.375,.905,'LOGAN',.19,.027,(196,198,202),.10)]
    if taxi:
        e=np.asarray(Image.open(AQUI+'escudo.png').convert('RGBA')).astype(np.float32)/255
        for v in('izq','der'): L+=[texto(v,.451,.871,'COOP. DE TAXIS',.547,.0555),texto(v,.449,.774,'GUAYAQUIL',.534,.080),texto(v,.449,.660,'R.M. G-08412',.4615,.0625),texto(v,.451,.478,'DISCO 18',.419,.080),(v,-.518,.80,.318,e),texto(v,-1.387,1.067,'DISCO 18',.313,.056),texto(v,-1.387,.928,'TAXI',.282,.092,tr=.0)]
        L+=[texto('atras',.39,.902,'DISCO',.205,.053),texto('atras',.39,.808,'18',.112,.081)]
    return L
if __name__=='__main__':
    if sys.argv[1]=='escudo': recorta(sys.argv[2]);sys.exit()
    c=Image.new('RGB',(1500,1500),(240,186,40));y=10
    for i,(v,_,_,w,m) in enumerate(todos(True)):
        if v in('der','placaF'): continue
        q=Image.fromarray((m*255).clip(0,255).astype('u1'));q=q.resize((round(w*1000),round(w*1000*q.height/q.width)),Image.LANCZOS);c.paste(q,(20 if y<1400 else 700,y%1400),q);y+=q.height+12
    q=Image.fromarray((cartel()*255).astype('u1'));c.paste(q,(900,50));q=Image.fromarray((placa()*255).clip(0,255).astype('u1'));c.paste(q,(760,300),q);q=Image.open(AQUI+'escudo.png');c.paste(q,(900,700),q);c.save(sys.argv[-1])
