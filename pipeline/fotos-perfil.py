# Fotos de perfil del teléfono (QuéFue): recortes cuadrados y livianos, centrados en la cara y sin el marco de metal,
# para que el círculo del chat no corte la cara. Salen a public/personajes/foto-<quien>.webp (story.js, campo foto).
# (la de la señora Chelita sale de su lámina: pipeline/chelita/retrato.py)
# Uso: python3 pipeline/fotos-perfil.py <retrato de Cafiva Baby de Oswaldo, 1728×2304>   (necesita pillow)
import sys
from PIL import Image
P = 'public/personajes/'
#        origen, x, y, lado del recorte
FOTOS = {
    'baby': (sys.argv[1], 370, 262, 1010),
    'jj': (P + 'jj.webp', 48, 50, 506),
}
for quien, (src, x, y, s) in FOTOS.items():
    im = Image.open(src).convert('RGB').crop((x, y, x + s, y + s)).resize((256, 256), Image.LANCZOS)
    im.save(f'{P}foto-{quien}.webp', quality=86, method=6)
