# 3) atlas 1024×1536: el cuerpo arriba, la carta de la cara abajo a la izquierda y el reloj en el espacio libre → jj.webp
import sys, numpy as np
from PIL import Image, ImageDraw, ImageFilter
A=Image.new('RGB',(1024,1536),(96,72,44))
A.paste(Image.open('cuerpo.png').convert('RGB').resize((1024,1024),Image.LANCZOS).filter(ImageFilter.UnsharpMask(1,60,2)),(0,0))
A.paste(Image.open('cara.png').convert('RGB').resize((512,512),Image.LANCZOS).filter(ImageFilter.UnsharpMask(1,50,2)),(0,1024))
S=4; W=Image.new('RGB',(256*S,300*S),(120,122,126)); d=ImageDraw.Draw(W); R=lambda *q:[v*S for v in q]
# correa de acero: tres hileras de eslabones
d.rectangle(R(0,0,66,300),fill=(92,95,100))
for k in range(0,300,8):
    d.rectangle(R(4,k+1,18,k+7),fill=(150,154,160)); d.rectangle(R(20,k-3,44,k+3),fill=(196,200,205)); d.rectangle(R(46,k+1,60,k+7),fill=(150,154,160))
# canto y bisel
for x in range(68,96): v=int(120+90*np.sin((x-68)/28*np.pi)); d.line(R(x,0,x,130),fill=(v,v+3,v+8),width=S+1)
# esfera oscura con marcas y agujas
cx,cy=180,64
e=lambda r,f:d.ellipse(R(cx-r,cy-r,cx+r,cy+r),fill=f)
e(66,(176,180,186)); e(54,(24,28,36)); e(47,(32,38,50))
for k in range(12):
    a=k*np.pi/6; r0=36 if k%3 else 32; d.line(R(cx+np.sin(a)*r0,cy-np.cos(a)*r0,cx+np.sin(a)*45,cy-np.cos(a)*45),fill=(232,232,226),width=(3 if k%3 else 5)*S)
for a,l,g in ((-1.02,25,5),(.95,38,4)): d.line(R(cx,cy,cx+np.sin(a)*l,cy-np.cos(a)*l),fill=(240,240,234),width=g*S)
e(4,(240,240,234))
A.paste(W.resize((256,300),Image.LANCZOS),(512,1024))
A.save('jj.webp',quality=int(sys.argv[1]) if len(sys.argv)>1 else 80,method=6); A.save('atlas.ppm'); A.save('atlas.png')
