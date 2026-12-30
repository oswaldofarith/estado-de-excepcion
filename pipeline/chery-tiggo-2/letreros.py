# Los óvalos de Chery se recortan de las vistas limpias (Tripo los sacó borrosos) y «TIGGO 2» va dibujado a mano, con las funciones del
# SWM G01: Tripo no lo puso y en la lámina sí está.   uso: python3 letreros.py <dir con frente.png y atras.png> (los óvalos quedan en la carpeta de trabajo W, no en el repositorio)
import sys,os,importlib.util,numpy as np
from PIL import Image
DIR=os.path.dirname(os.path.abspath(__file__));AQUI=DIR+'/letreros/';W=os.environ.get('W','.')+'/';D_=lambda n:(AQUI if n=='tiggo2' else W)+n+'.png'
def ovalo(f,cx,cy,a,b):  # centro y medios ejes, en una vista de 1500 de ancho
    im=Image.open(f).convert('RGB');u=im.width/1500;q=np.asarray(im.crop([round(v*u) for v in(cx-a,cy-b,cx+a,cy+b)])).astype(np.float32);h,w=q.shape[:2];y,x=np.mgrid[:h,:w];r=np.hypot((x+.5)/w*2-1,(y+.5)/h*2-1)
    g=q.mean(2);g=np.clip((g-14)*1.10+8,8,246);return Image.fromarray(np.dstack([g,g,g*1.01,np.clip((1-r)*b*u,0,1)*255]).clip(0,255).astype(np.uint8))
def nombre():
    s=importlib.util.spec_from_file_location('g01',DIR+'/../swm-g01/letreros.py');g=importlib.util.module_from_spec(s);s.loader.exec_module(g);e=.17;h=e/2
    T=(1.0,[[(0+h*.3,h),(1-h*.3,h)],[(.5,h),(.5,1-h*.3)]]);I=(e,[[(h,h*.3),(h,1-h*.3)]]);w=1.12
    G=(w,[[(w-h,h),(.24,h),(h,.27),(h,.73),(.24,1-h),(w-h,1-h),(w-h,.52),(.60,.52)]]);O=(w,[[(.24,h),(w-.24,h),(w-h,.27),(w-h,.73),(w-.24,1-h),(.24,1-h),(h,.73),(h,.27),(.24,h)]])
    D=(1.0,[[(h,h),(.85,h),(1-h,.24),(1-h,.40),(.85,.5),(.20,.5),(h,.60),(h,1-h),(1-h,1-h)]])
    return g.cromo(g.letras([T,I,G,G,O,(.18,[]),D],.031,.19,e),238,168,62)
I=lambda n:np.asarray(Image.open(D_(n)).convert('RGBA')).astype(np.float32)/255
def todos():  # vista, centro (z o x, y), ancho en metros, imagen RGBA 0..1
    return [('frente',0,.7915,.226,I('ovalo-frente')),('atras',0,1.0245,.246,I('ovalo-atras')),('atras',-.437,.770,.225,I('tiggo2'))]
if __name__=='__main__':
    os.makedirs(AQUI,exist_ok=True);d=sys.argv[1]
    for n,q in dict([('ovalo-frente',ovalo(d+'/frente.png',750,571.6,58,19.6)),('ovalo-atras',ovalo(d+'/atras.png',750,474.5,55,18.5)),('tiggo2',nombre())]).items(): q.save(D_(n));print(n,q.size)
