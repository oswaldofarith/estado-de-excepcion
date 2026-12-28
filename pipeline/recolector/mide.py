# mira el modelo desde los ángulos de las láminas: 100 px por metro
from base import *
from ver import dibuja
from concurrent.futures import ProcessPoolExecutor
VS=(('derecha',(0,0,1),11,(1100,400),(0,2,0)),('izquierda',(0,0,-1),11,(1100,400),(0,2,0)),('frente',(1,0,0),4,(400,400),(0,2,0)),('atras',(-1,0,0),4,(400,400),(0,2,0)),('arriba',(0,1,0),11,(1100,400),(0,2,0)))
def uno(v):
    nm,d,an,wh,c=v;tex=np.asarray(Image.open(W+'/tex0.png')).astype(float)
    im=dibuja(P[F],UV[F],tex,d,(0,1,0) if nm!='arriba' else (0,0,-1),an,wh,3e6,centro=c,sombra=False);Image.fromarray(im).save(f'{W}/o-{nm}.png');m=np.abs(im.astype(float)-232).max(-1)>22;y=np.nonzero(m.any(1))[0];x=np.nonzero(m.any(0))[0];return nm,x[0],x[-1],y[0],y[-1]
if __name__=='__main__':
    with ProcessPoolExecutor(5) as e: print(*e.map(uno,VS),sep='\n')
