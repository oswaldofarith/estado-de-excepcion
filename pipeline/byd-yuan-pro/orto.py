# dibuja el modelo de lado, de frente y de atrás, sin perspectiva, a 1000 puntos por metro (mo-*.png)
import sys,numpy as np
sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from base import P,N,F,UV
from ras import *
from PIL import Image;T=np.asarray(Image.open('m/tex0.png').convert('RGB'));e=1000
def orto(yaw,W,H,c): return dibuja(P,N,UV,F,T,yaw,0,W,H,e,c,True,ss=1,luz=False,bg=(255,255,255))
orto(-90,4400,1700,(0,.85,0)).save('mo-lado.png')      # izquierda, trompa a la izquierda
orto(0,2300,1700,(0,.85,0)).save('mo-frente.png');orto(180,2300,1700,(0,.85,0)).save('mo-atras.png')
