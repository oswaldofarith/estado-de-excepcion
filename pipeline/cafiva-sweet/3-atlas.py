# 3) una sola textura de 1024×1536: la de Tripo a la mitad, y abajo la cara y el cuello
from PIL import Image
import os
a = Image.new('RGB', (1024, 1536)); g = lambda f, n: Image.open(f).convert('RGB').resize((n, n), Image.LANCZOS)
a.paste(g('tripo.png', 1024), (0, 0)); a.paste(g('cara.png', 512), (0, 1024)); a.paste(g('cuello.png', 512), (512, 1024))
a.save('atlas.ppm'); a.save('cafiva-sweet.webp', quality=84, method=6); print(os.path.getsize('cafiva-sweet.webp')//1024, 'KB')
