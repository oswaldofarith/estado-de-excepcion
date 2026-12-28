import sys;sys.path.insert(0,'/tmp/w')
import numpy as np;from ras import *;from PIL import Image
D=np.load('/tmp/w/o/bus.npz');P,N,U,I,t=[D[k] for k in 'PNUIt'];t=t.astype(float)
E=3820/.9796;c=(P.min(0)+P.max(0))/2
# desde arriba, trompa a la izquierda: derecha de la imagen = -X, arriba de la imagen = derecha del bus (+Z)
r=np.array((-1.,0,0));u=np.array((0,0,1.));fw=np.cross(r,u);print(fw)
Q=P-c;W,H=3966,804
uv=np.stack([W/2+(Q@r)*E,H/2-(Q@u)*E*.91],-1)[I]
yy,xx,tt,w,_=raster(uv,(Q@fw)[I],W,H);o=np.full((H,W,3),255.);o[yy,xx]=bil(t,*(np.einsum('ij,ijk->ik',w,U[I[tt]]).T))
Image.fromarray(o.astype('uint8')).save('/tmp/w/o/m-tec.png')
a=Image.open('/mnt/project-files/referencias/bus-metrovia/arriba.png').convert('RGB')
im=Image.new('RGB',(1983,810));im.paste(Image.fromarray(o.astype('uint8')).resize((1983,402)),(0,0));im.paste(a,(0,406));im.save('/tmp/w/o/tec.png')
