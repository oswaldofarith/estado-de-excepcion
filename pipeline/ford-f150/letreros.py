# Los logos y nombres: Tripo los sacó deformes. Se recortan de las vistas limpias que se le dieron a Tripo (hechas de la lámina) y se
# guardan en <trabajo>/letreros/ a 1500 puntos por metro, no en el repositorio.   uso: W=<trabajo> python3 letreros.py <carpeta con las vistas limpias>
import sys,os,numpy as np
from PIL import Image,ImageDraw
from scipy.ndimage import gaussian_filter
AQUI=os.path.dirname(os.path.abspath(__file__));sys.path.append(AQUI+'/..');W0=os.environ.get('W','.')+'/letreros/';K=1500
from fuera import fuera
lee=lambda n:Image.open(fuera(f'ford-f150/letreros/{n}.png',W0+n+'.png'))  # lo recién recortado en W o, si no, la copia guardada
def ovalo(im,cx,cy,rx,ry,w,h):  # óvalo de medio ancho rx y medio alto ry → w × h metros
    q=im.crop((round(cx-rx),round(cy-ry),round(cx+rx),round(cy+ry))).resize((round(w*K),round(h*K)),Image.LANCZOS);m=Image.new('L',(q.width*4,q.height*4));ImageDraw.Draw(m).ellipse([4,4,m.width-5,m.height-5],fill=255);q=q.convert('RGBA');q.putalpha(m.resize(q.size,Image.LANCZOS));return q
def recorta(D):
    os.makedirs(W0,exist_ok=True);f,a,l,r=[Image.open(f'{D}/v-{n}.png').convert('RGB') for n in('frente','atras','izq','der')]
    q=f.copy();d=ImageDraw.Draw(q);o=ovalo(f,2272.5,1932.5,254,113,.324,.1446);px=np.asarray(o).copy()  # sin la cámara de abajo: se tapa con el aro de al lado
    h,w=px.shape[:2];y0=int(h*.86);x0,x1=int(w*.455),int(w*.545);t=np.linspace(0,1,x1-x0)[None,:,None];px[y0:,x0:x1,:3]=px[y0:,x0-6:x0-5,:3]*(1-t)+px[y0:,x1+5:x1+6,:3]*t;Image.fromarray(px).save(W0+'ovalo-frente.png')
    ovalo(a,2270,1666.5,205,82,.268,.0975).save(W0+'ovalo-atras.png')
    q=np.asarray(a.crop((1422,1775,3125,2005)).convert('L')).astype(np.float32);me=gaussian_filter(q,(38,38));z=np.clip(q/me,.45,1.16);Image.fromarray((z*200).clip(0,255).astype(np.uint8)).resize((round(1.108*K),round(.1452*K)),Image.LANCZOS).save(W0+'relieve-atras.png')
    u=6122/1600;x0,y0=378.6,281.5
    PL=[(380.6,284.6),(382,283.2),(422,282.4),(424.3,284),(424.3,298.6),(423,300.3),(412.9,300.6),(412.9,318),(424.4,354.5),(423,358.3),(413,358),(382,318.5),(380.3,313)]  # la placa con su branquia
    for n,im,s in(('izq',l,1),('der',r,-1)):
        c=(x0*u,y0*u,(x0+48)*u,(y0+79)*u);c=tuple(round(v) for v in(c if s>0 else (6122-c[2],c[1],6122-c[0],c[3])));q=im.crop(c);m=Image.new('L',(q.width*4,q.height*4));P=[((x-x0)*u*4,(y-y0)*u*4) for x,y in PL]
        ImageDraw.Draw(m).polygon([(x if s>0 else m.width-x,y) for x,y in P],fill=255);q=q.convert('RGBA');q.putalpha(m.resize(q.size,Image.LANCZOS));q=q.resize((round(48*.0038*K),round(79*.00365*K)),Image.LANCZOS)
        d=0 if s>0 else 4;t=q.crop((40+d,28,238+d,66)).resize((198,54),Image.LANCZOS);ImageDraw.Draw(q).rectangle([40+d,27,238+d,90],fill=(38,40,42,255));q.paste(t,(40+d,31))  # debajo del nombre había una rayita de letras sin sentido: el nombre ocupa toda la placa
        q.save(W0+f'placa-{n}.png')
def todos():  # vista, centro (z o x, y), imagen RGBA 0..1
    I=lambda n:np.asarray(lee(n).convert('RGBA')).astype(np.float32)/255;P=lambda n:I(n)
    return [('frente',.007,.972,I('ovalo-frente')),('atras',-.012,1.100,I('ovalo-atras')),('izq',1.4475,1.0868,P('placa-izq')),('der',1.4475,1.0868,P('placa-der'))]
def relieve(): return -.012,.9605,np.asarray(lee('relieve-atras')).astype(np.float32)/200
if __name__=='__main__': recorta(sys.argv[1])
