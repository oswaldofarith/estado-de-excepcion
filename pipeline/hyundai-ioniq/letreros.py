# Los nombres: Tripo los sacó deformes. Se recortan de la vista limpia de atrás que se le dio a Tripo (hecha de la lámina) y se guardan
# en <trabajo>/letreros/, no en el repositorio, sin el fondo azul, para que debajo quede la pintura del color que toque.
# uso: W=<trabajo> python3 letreros.py <vista de atrás grande>
import sys,os,numpy as np
from PIL import Image
AQUI=os.path.dirname(os.path.abspath(__file__));sys.path.append(AQUI+'/..');W0=os.environ.get('W','.')+'/letreros/'
from fuera import fuera
def recorta(f):
    os.makedirs(W0,exist_ok=True);im=Image.open(f).convert('RGB');a=np.asarray(im).astype(np.float32);u=im.width/float(sys.argv[2]) if len(sys.argv)>2 else 1
    x0,y0,x1,y1=[float(v) for v in sys.argv[3:7]] if len(sys.argv)>6 else(0,0,0,0)
    for n,(l,t,r,b) in dict(ionic=(775,672,982,704),hybrid=(1092,598,1192,632),ovalo=(817,575,942,640)).items():
        q=a[round(y0+t*u):round(y0+b*u),round(x0+l*u):round(x0+r*u)];v=q.max(2);az=(q[...,2]-q[...,0])/(v+12);al=np.clip((.40-az)/.22,0,1)*np.clip((v-(70 if n!='ovalo' else 40))/30,0,1)
        if n=='ovalo': h,w=al.shape;yy,xx=np.mgrid[:h,:w];al[yy>h*.93]=0
        ys,xs=np.nonzero(al>.5);s=slice(max(0,ys.min()-2),ys.max()+3),slice(max(0,xs.min()-2),xs.max()+3);g=q[s].mean(2,keepdims=True)*np.array([1,1,1.01]);k=np.dstack([np.clip(g*1.08+6,0,250),al[s]*255])
        print(n,k.shape);Image.fromarray(k.round().clip(0,255).astype(np.uint8)).save(W0+n+'.png')
def todos():  # vista, centro (z o x, y), ancho en metros, imagen RGBA 0..1
    I=lambda n:np.asarray(Image.open(fuera(f'hyundai-ioniq/letreros/{n}.png',W0+n+'.png')).convert('RGBA')).astype(np.float32)/255;h=I('hybrid')
    return [('atras',.001,.768,.318,I('ionic')),('atras',.405,.866,.146,h),('atras',0,.877,.188,I('ovalo')),('izq',.984,.736,.112,h),('der',.984,.736,.112,h)]
if __name__=='__main__': recorta(sys.argv[1])
