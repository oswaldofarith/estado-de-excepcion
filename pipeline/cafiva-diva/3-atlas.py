# 3) una sola textura de 1024×1536: la de Tripo a la mitad, y abajo la cara y el cuello
from PIL import Image
D='./'
a=Image.new('RGB',(1024,1536))
a.paste(Image.open(D+'col.ppm').resize((1024,1024),Image.LANCZOS),(0,0))
a.paste(Image.open(D+'cara.png').resize((512,512),Image.LANCZOS),(0,1024)); a.paste(Image.open(D+'cuello.png').resize((512,512),Image.LANCZOS),(512,1024))
# la malla simplificada se asoma un par de puntos fuera del borde de la pierna, donde ya es cabello: ahí sigue la piel
px=a.load()
for x in range(680,722):
    for y in range(948,968):
        if px[x,y][0]<205: px[x,y]=px[x,945]
a.save(D+'atlas.ppm'); a.save(D+'cafiva-diva.webp',quality=84,method=6); import os; print(os.path.getsize(D+'cafiva-diva.webp')//1024,'KB')
