# El nombre: Tripo lo sacó en relieve y borroso. Se recorta de las vistas limpias que se le dieron a Tripo (hechas de la lámina) y se
# guarda en letreros/ sin el fondo, para que debajo quede la pintura del color que toque.   uso: python3 letreros.py <dir de vistas limpias>
import sys,os,numpy as np
from PIL import Image
AQUI=os.path.dirname(os.path.abspath(__file__))+'/letreros/'
def recorta(d):
    os.makedirs(AQUI,exist_ok=True)
    for n,(x0,y0,x1,y1),alto in(('frente',(2100,1700,2560,1810),.90),('atras',(2130,1625,2540,1720),.875)):  # alto: lo que se achicó el modelo de arriba abajo
        q=np.asarray(Image.open(d+'/%s.png'%n).convert('RGB')).astype(np.float32)[y0:y1,x0:x1];v=q.max(2);az=(q[...,2]-q[...,0])/(v+12)
        al=np.clip((v-112)/50,0,1)*np.clip((.24-az)/.12,0,1);ys,xs=np.nonzero(al>.5);s=slice(max(0,ys.min()-2),ys.max()+3),slice(max(0,xs.min()-2),xs.max()+3)
        g=np.maximum(q[s].mean(2,keepdims=True),150)*np.array([1,1,1.01]);k=Image.fromarray(np.dstack([np.clip(g,0,240),al[s]*255]).round().astype(np.uint8));k=k.resize((k.width,round(k.height*alto)),Image.LANCZOS);print(n,k.size);k.save(AQUI+n+'.png')
def todos():  # vista, centro (z o x, y), ancho en metros, imagen RGBA 0..1
    I=lambda n:np.asarray(Image.open(AQUI+n+'.png').convert('RGBA')).astype(np.float32)/255
    return [('frente',0,.8475,.249,I('frente')),('atras',0,.980,.244,I('atras'))]
if __name__=='__main__': recorta(sys.argv[1])
