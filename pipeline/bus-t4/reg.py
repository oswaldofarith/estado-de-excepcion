from base import *
from ver import dibuja
import os
W=os.environ.get('W','w');V=os.environ['VISTAS']+'/bus-t4-'
tex=np.asarray(Image.open(W+'/tex0.png')).astype(float);T=P[F];U=UV[F]
def bb(im,bg=232):
    m=(np.abs(im.astype(float)-bg).max(-1)>22);y=np.nonzero(m.any(1))[0];x=np.nonzero(m.any(0))[0];return x[0],x[-1],y[0],y[-1]
k=100
r={}
for nm,d,an,wh in (('derecha',(0,0,1),14,(1400,400)),('izquierda',(0,0,-1),14,(1400,400)),('frente',(1,0,0),4,(400,400)),('atras',(-1,0,0),4,(400,400))):
    im=dibuja(T,U,tex,d,(0,1,0),an,wh,2e6,centro=(0,2,0),sombra=False);Image.fromarray(im).save(f'{W}/o-{nm}.png')
    s=np.asarray(Image.open(V+nm+'.png').convert('RGB'));print(nm,'malla',bb(im),'lámina',bb(s,255),s.shape)
