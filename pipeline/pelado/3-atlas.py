# 3) atlas 1024×1536: el cuerpo arriba, la carta de la cara abajo a la izquierda y la cadena de plata en el espacio libre
import sys, numpy as np
from PIL import Image, ImageDraw, ImageFilter
A=Image.new('RGB',(1024,1536),(58,59,61))
A.paste(Image.open('cuerpo.png').convert('RGB').resize((1024,1024),Image.LANCZOS).filter(ImageFilter.UnsharpMask(1,60,2)),(0,0))
A.paste(Image.open('cara.png').convert('RGB').resize((512,512),Image.LANCZOS).filter(ImageFilter.UnsharpMask(1,50,2)),(0,1024))
# cadena: eslabones de plata a lo largo (512 × 24 px, 20 eslabones), con su sombra entre uno y otro
S=4; W=Image.new('RGB',(512*S,24*S),(92,92,96)); d=ImageDraw.Draw(W)
for k in range(-1,21):
    x=(k*25.6+12.8)*S; e=lambda a,b,f,dx=0,dy=0: d.polygon([(x+(dx+np.cos(t)*a+np.sin(t)*b*.38)*S,(12+dy+np.sin(t)*b)*S) for t in np.linspace(0,2*np.pi,40)],fill=f)
    e(15.8,11.5,(62,62,66)); e(14.6,10.4,(176,178,185)); e(13.2,8.6,(226,228,233),-.5,-.8); e(9.6,6.0,(150,152,158),0,.3); e(7.2,3.6,(74,72,72),0,.4)
A.paste(W.resize((512,24),Image.LANCZOS),(512,1032))
A.paste(W.resize((512,24),Image.LANCZOS).crop((0,0,512,1)).resize((512,8)),(512,1024)); A.paste(W.resize((512,24),Image.LANCZOS).crop((0,23,512,24)).resize((512,8)),(512,1056))
A.save('pelado-sambo.webp',quality=int(sys.argv[1]) if len(sys.argv)>1 else 80,method=6); A.save('atlas.ppm'); A.save('atlas.png')
