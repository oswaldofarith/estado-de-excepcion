# El corbatín dorado y el nombre: Tripo saca deformes las cosas chicas. El corbatín se recorta de la vista limpia de frente que se le dio
# a Tripo (hecha de la lámina) y SPARK, que en esa vista no salió, se escribe. Se guardan en $W/letreros/, fuera del repositorio, sin fondo, para que debajo quede la
# pintura del color que toque.   uso: python3 letreros.py <vista de frente grande>
import sys,os,numpy as np
from PIL import Image,ImageDraw,ImageFont
AQUI=os.environ['W']+'/letreros/'
def recorta(f):
    os.makedirs(AQUI,exist_ok=True);q=Image.open(f).convert('RGB').crop((2070,1830,2472,1975))
    pol=np.array([(131,234),(161,168),(261,168),(261,141),(381,141),(381,168),(511,168),(478,234),(384,234),(384,265),(262,265),(262,234)])-[120,130]
    m=Image.new('L',(q.width*4,q.height*4));ImageDraw.Draw(m).polygon([tuple(map(float,p*4)) for p in pol],fill=255);m=m.resize(q.size,Image.LANCZOS);q.putalpha(m);q=q.crop((9,9,393,137));q.save(AQUI+'corbatin.png');print(q.size)
    im=Image.new('L',(1400,260));D=ImageDraw.Draw(im);fu=ImageFont.truetype('/usr/share/fonts/opentype/inter/Inter-Bold.otf',200);x=20
    for c in 'SPARK': D.text((x,10),c,font=fu,fill=255);x+=D.textlength(c,font=fu)+34
    a=np.asarray(im.crop(im.getbbox()).resize((520,72),Image.LANCZOS)).astype(float);h=np.linspace(0,1,72)[:,None];g=205-70*np.clip((h-.35)*1.6,0,1)+20*(h<.12);b=np.zeros_like(a);b[2:,2:]=a[:-2,:-2];k=np.zeros((76,524,4));k[2:-2,2:-2,3]=np.maximum(a,b*.75);k[2:-2,2:-2,:3]=(np.where(a>90,g,45))[...,None]
    Image.fromarray(k.clip(0,255).astype(np.uint8)).save(AQUI+'spark.png')
def todos():  # vista, centro (z, y), ancho en metros, imagen RGBA 0..1
    I=lambda n:np.asarray(Image.open(AQUI+n+'.png').convert('RGBA')).astype(np.float32)/255;c=I('corbatin')
    return [('frente',0,.752,.197,c),('atras',0,.985,.200,c),('atras',-.452,.935,.125,I('spark'))]
if __name__=='__main__': recorta(sys.argv[1])
