# 3) una sola textura de 1024×1536: la de Tripo a la mitad, y abajo la cara y el cuello
from PIL import Image
D='./'
a=Image.new('RGB',(1024,1536))
a.paste(Image.open(D+'img0.jpeg').convert('RGB').resize((1024,1024),Image.LANCZOS),(0,0))
a.paste(Image.open(D+'cara.png').resize((512,512),Image.LANCZOS),(0,1024)); a.paste(Image.open(D+'cuello.png').resize((512,512),Image.LANCZOS),(512,1024))
a.save(D+'atlas.ppm'); a.save(D+'cafiva-baby.webp',quality=84,method=6); import os; print(os.path.getsize(D+'cafiva-baby.webp')//1024,'KB')
