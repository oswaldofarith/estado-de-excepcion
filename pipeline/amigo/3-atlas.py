# 3) atlas 1024×1536: el cuerpo arriba y la carta de la cara abajo a la izquierda
import sys, numpy as np
from PIL import Image, ImageDraw, ImageFilter
A=Image.new('RGB',(1024,1536),(58,59,61))
A.paste(Image.open('cuerpo.png').convert('RGB').resize((1024,1024),Image.LANCZOS).filter(ImageFilter.UnsharpMask(1,60,2)),(0,0))
A.paste(Image.open('cara.png').convert('RGB').resize((512,512),Image.LANCZOS).filter(ImageFilter.UnsharpMask(1,50,2)),(0,1024))
A.save('amigo-pelado.webp',quality=int(sys.argv[1]) if len(sys.argv)>1 else 80,method=6); A.save('atlas.ppm'); A.save('atlas.png')
