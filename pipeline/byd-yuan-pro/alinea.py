# lleva las vistas limpias a metros del carro ya corregido (1000 puntos por metro)
import numpy as np
from PIL import Image
KY=1.675/1.797
def fx(x): return np.interp(x,[-2.155,-1.370,1.3266,2.155],[-2.155,-1.325,1.295,2.155])   # x de la vista -> x final
def inv(x): return np.interp(x,[-2.155,-1.325,1.295,2.155],[-2.155,-1.370,1.3266,2.155])
def toma(n,X,Y,fu,fv):  # muestrea la imagen
    im=Image.open('v/%s.png'%n).convert('RGB');a=np.asarray(im).astype(np.float32);u=fu(X).clip(0,a.shape[1]-2);v=fv(Y).clip(0,a.shape[0]-2)
    i,j=v.astype(int),u.astype(int);p=(v-i)[...,None];q=(u-j)[...,None];return ((a[i,j]*(1-q)+a[i,j+1]*q)*(1-p)+(a[i+1,j]*(1-q)+a[i+1,j+1]*q)*p)
if __name__=='__main__':
    D=1000
    x=np.arange(2.2,-2.2,-1/D);y=np.arange(1.70,-.02,-1/D);X,Y=np.meshgrid(x,y)
    s=4754/4.31;Image.fromarray(toma('izquierda2',X,Y,lambda x:2718-inv(x)*s,lambda y:2550-y/KY*s).astype(np.uint8)).save('al-lado.png')
    z=np.arange(-1.15,1.15,1/D);Z,Y=np.meshgrid(z,y)  # de frente: la izquierda de la foto es la derecha del carro (+z)
    s=2920/1.797;Image.fromarray(toma('frente',Z,Y,lambda z:2340.5+z*s*1.02/.915,lambda y:3217-y/KY*s).astype(np.uint8)).save('al-frente.png')
    s=2759/1.797;Image.fromarray(toma('atras',Z,Y,lambda z:2332.5+z*s*1.0/.915,lambda y:3260-y/KY*s).astype(np.uint8)).save('al-atras.png')
