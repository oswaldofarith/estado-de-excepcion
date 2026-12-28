# Los dibujos que van nítidos en una franja de arriba de la imagen: letreros, placa, malla de la parrilla, aluminio labrado y los
# tonos lisos de lo que se hace a mano. Cada letrero se escribe de nuevo; el logo sale del de las láminas, limpio y ampliado.
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy.ndimage import label
TEX, FRANJA, LEJ = 2048, 640, 192        # LEJ: debajo, las cinco vistas para la malla de lejos
BLANCO = (238, 239, 240)
TEJA = dict(logo=(6, 6, 996, 410), parrilla=(1014, 6, 1000, 326), rombo=(1014, 342, 288, 288), placa=(1312, 342, 440, 168), clave=(6, 426, 516, 150),
            uso=(532, 426, 470, 84), servicio=(532, 520, 470, 60), gwm=(1312, 520, 200, 62), poer=(1522, 520, 226, 62), ovalo=(1762, 342, 250, 200))
TONO = dict(tubo=((30, 31, 33), .30), naranja=((226, 88, 34), .35), peldano=((176, 180, 184), .55), tapon=((58, 60, 63), .2), herraje=((92, 95, 98), .5), negro=((15, 15, 17), .06),
            hueco=((7, 7, 8), .02), alu=((168, 172, 176), .6), cierre=((40, 42, 45), .4), blanco=(BLANCO, .75), cromo=((150, 153, 157), .9), caucho=((24, 24, 26), .08), luz=((214, 226, 236), .9), rojo=((150, 18, 20), .8), vidrio=((22, 26, 30), .95))
LUG = {k: (6 + 30 * i, 604) for i, k in enumerate(TONO)}
def uv_tono(k): x, y = LUG[k]; return ((x + 12) / TEX, (y + 12) / TEX)
def uv_teja(k, u, v): x, y, w, h = TEJA[k]; return (x + np.asarray(u) * w) / TEX, (y + np.asarray(v) * h) / TEX   # u hacia la derecha, v hacia abajo
F = lambda n: [p for p in (f'/usr/share/fonts/truetype/{d}/{n}' for d in ('inter', 'liberation', 'dejavu', 'liberation2')) if os.path.exists(p)][0]
def logo(lamina, w, h):
    # recorte de la puerta en la lámina 1; cada punto es fondo + tinta, y se queda con la tinta que mejor lo explica
    k = Image.open(lamina); e = k.size[0] / 1400; c = k.crop([int(round(v * e)) for v in (766, 239, 880, 293)]).convert('RGB').resize((1824, 864), 3)
    a = np.asarray(c).astype(float); bg = np.array([222, 222, 221.]); T = dict(am=(240, 178, 12), az=(22, 88, 168), ro=(196, 26, 34)); q = a - bg; al = {}
    for n, t in T.items(): d = np.array(t) - bg; s = np.clip((q @ d) / (d @ d), 0, 1.1); r = np.linalg.norm(q - s[..., None] * d, axis=2) + 25 * (s < .15); al[n] = (s, r)
    n = list(T); g = np.stack([al[i][1] for i in n]).argmin(0)
    yy, xx = np.mgrid[:864, :1824]; X = 766 + xx / 16; Y = 239 + yy / 16
    lema = (X > 785.7) & (X < 861.5) & (Y > 264.6) & (Y < 269.6)      # el lema de la lámina no se entiende: se vuelve a escribir
    im = np.ones(a.shape) * 255.
    for i, m in enumerate(n):
        s = np.where((g == i) & ~lema & ~((X > 830) & (Y < 246)), al[m][0], 0); lb, nn = label(s > .3); s = s * (np.bincount(lb.ravel())[lb] > 6000)  # sin manchitas sueltas
        s = np.asarray(Image.fromarray((np.clip(s, 0, 1) * 255).astype('u1')).filter(ImageFilter.MedianFilter(9)).filter(ImageFilter.GaussianBlur(5))) / 255.
        s = np.clip((s - .40) / .16, 0, 1); im = im * (1 - s[..., None]) + np.array(T[m]) * s[..., None]
    im = Image.fromarray(im.astype('u1')); d = ImageDraw.Draw(im); t = 'CORPORACIÓN NACIONAL DE ELECTRICIDAD'; x0, x1, y = (787 - 766) * 16, (861 - 766) * 16, (264.9 - 239) * 16
    z = 20
    while d.textlength(t, ImageFont.truetype(F('LiberationSans-Bold.ttf'), z + 1)) < x1 - x0: z += 1
    d.text((x0, y), t, (40, 60, 92), ImageFont.truetype(F('LiberationSans-Bold.ttf'), z))
    a = np.asarray(im).astype(float) / 255 * BLANCO; return Image.fromarray(a.astype('u1')).resize((w, h), 1)
def texto(t, w, h, alto=.80, color=(26, 27, 30), fuente='LiberationSans-Bold.ttf', fondo=BLANCO, negra=0):
    im = Image.new('RGB', (w * 4, h * 4), fondo); d = ImageDraw.Draw(im); z = 10
    while True:
        b = d.textbbox((0, 0), t, ImageFont.truetype(F(fuente), z + 4), stroke_width=negra)
        if b[2] - b[0] > w * 4 * .97 or b[3] - b[1] > h * 4 * alto: break
        z += 4
    f = ImageFont.truetype(F(fuente), z); b = d.textbbox((0, 0), t, f, stroke_width=negra); d.text((w * 2 - (b[0] + b[2]) / 2, h * 2 - (b[1] + b[3]) / 2), t, color, f, stroke_width=negra, stroke_fill=color); return im.resize((w, h), 1)
def placa(w, h):
    im = Image.new('RGB', (w * 4, h * 4), (242, 243, 243)); d = ImageDraw.Draw(im); d.rounded_rectangle([14, 14, w * 4 - 14, h * 4 - 14], 40, outline=(30, 31, 34), width=14)
    im = im.resize((w, h), 1); im.paste(texto('ECUADOR', 170, 32, .86, fondo=(242, 243, 243)), (w // 2 - 85, 13)); im.paste(texto('GYE-1428', w - 40, h - 62, .92, fondo=(242, 243, 243)), (20, 50)); return im
def parrilla(w, h):  # panal de aros claros sobre negro, con la luz de arriba
    im = Image.new('RGB', (w * 3, h * 3), (9, 9, 10)); d = ImageDraw.Draw(im); mm = w * 3 / 1.10; a, b = .040 * mm, .0265 * mm
    for tono, dy, gr in (((40, 41, 43), 5, 30), ((92, 95, 99), 0, 22), ((150, 154, 158), -5, 7)):
        for i in range(-1, 40):
            for j in range(-1, 24):
                x, y = i * a * 1.5, (j + (i & 1) / 2) * b * 2 + dy; p = [(x + a * c, y + b * s * 1.1547) for c, s in ((1, 0), (.5, .866), (-.5, .866), (-1, 0), (-.5, -.866), (.5, -.866))]; d.line(p + p[:2], tono, gr, 'curve')
    return im.resize((w, h), 1)
def rombo(w, h):  # aluminio labrado: rayitas en relieve, cruzadas
    im = Image.new('RGB', (w * 4, h * 4), (158, 162, 166)); d = ImageDraw.Draw(im); q = w * 4 // 12
    for i in range(-1, 13):
        for j in range(-1, 13):
            x, y = i * q + q / 2, j * q + q / 2; s = 1 if (i + j) & 1 else -1
            for t, o, g in (((108, 112, 116), 4, 15), ((206, 210, 213), -2, 11)): d.line([(x - q * .3 + o, y - s * q * .3 + o), (x + q * .3 + o, y + s * q * .3 + o)], t, g)
    return im.resize((w, h), 1)
def ovalo(w, h):  # el emblema de atrás: aro ovalado con la punta al centro
    im = Image.new('RGB', (w * 4, h * 4), BLANCO); d = ImageDraw.Draw(im); W, H = w * 4, h * 4
    for o, c in ((10, (120, 123, 127)), (0, (176, 179, 183))):
        d.ellipse([60 + o, 60 + o, W - 60 + o, H - 60 + o], outline=c, width=62); d.polygon([(W * .5 + o, H * .30 + o), (W * .64 + o, H * .50 + o), (W * .57 + o, H * .80 + o), (W * .43 + o, H * .80 + o), (W * .36 + o, H * .50 + o)], c)
    return im.resize((w, h), 1)
def franja(lamina):
    C = np.zeros((FRANJA, TEX, 3), 'u1') + np.array(BLANCO, 'u1'); G = np.full((FRANJA, TEX), .75, 'f4')
    im = dict(logo=logo(lamina, *TEJA['logo'][2:]), clave=texto('C-1428', *TEJA['clave'][2:]), uso=texto('USO OFICIAL', *TEJA['uso'][2:]), servicio=texto('SERVICIO PÚBLICO', *TEJA['servicio'][2:], .9),
              gwm=texto('GWM', *TEJA['gwm'][2:], .8, (112, 115, 119)), poer=texto('POER', *TEJA['poer'][2:], .8, (112, 115, 119)), placa=placa(*TEJA['placa'][2:]), parrilla=parrilla(*TEJA['parrilla'][2:]), rombo=rombo(*TEJA['rombo'][2:]), ovalo=ovalo(*TEJA['ovalo'][2:]))
    br = dict(placa=.35, parrilla=.45, rombo=.55)
    for k, q in im.items(): x, y, w, h = TEJA[k]; C[y - 4:y + h + 4, x - 4:x + w + 4] = np.pad(np.asarray(q), ((4, 4), (4, 4), (0, 0)), 'edge'); G[y - 4:y + h + 4, x - 4:x + w + 4] = br.get(k, .75)
    for k, (c, g) in TONO.items(): x, y = LUG[k]; C[y - 2:y + 26, x - 2:x + 26] = c; G[y - 2:y + 26, x - 2:x + 26] = g
    return C, G
if __name__ == '__main__':
    import sys
    Image.fromarray(franja(sys.argv[1])[0]).save(sys.argv[2])
