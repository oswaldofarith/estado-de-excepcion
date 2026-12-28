# 2) sobre los cuadros de cara y cuello: ojos cafés nítidos, la sonrisa y los dos collares de plata.
#    Y sobre la textura de Tripo: el rojo de la hoja con las lentejuelas marcadas y las sandalias champán.
import json, struct, numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import distance_transform_edt, binary_erosion, gaussian_filter
def inpaint(a, mk):
    i = distance_transform_edt(mk == 0, return_distances=False, return_indices=True); return a[i[0], i[1]]
def spline(p, n):
    p = [np.array(q, float) for q in p]; p = [2*p[0]-p[1]]+p+[2*p[-1]-p[-2]]; o = []
    for i in range(1, len(p)-2):
        for t in np.linspace(0, 1, 60, endpoint=False):
            a, b, c, d = p[i-1:i+3]; o.append(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    o = np.array(o+[p[-2]]); s = np.r_[0, np.cumsum(np.hypot(*np.diff(o, axis=0).T))]
    q = np.linspace(0, s[-1], n); return np.c_[np.interp(q, s, o[:, 0]), np.interp(q, s, o[:, 1])]
mix = lambda a, b, t: a+(np.asarray(b, np.float32)-a)*t[..., None]
def lee(k, e):
    c = np.array(Image.open(f'carta{k}.ppm')); m = np.array(Image.open(f'mask{k}.pgm')); return inpaint(c, binary_erosion(m > 0, iterations=e)).astype('uint8')

# ---------- cara (1024 → se trabaja a S veces) ----------
S = 3; face = Image.fromarray(lee(0, 4)); W = 1024*S
im = face.resize((W, W), Image.LANCZOS); AX = 510.  # eje de la cara
Y, X = np.mgrid[0:W, 0:W].astype(np.float32)/S
def capa(dib, blur=0):
    l = Image.new('L', (W, W), 0); dib(ImageDraw.Draw(l)); l = l.filter(ImageFilter.GaussianBlur(blur*S)) if blur else l
    return np.asarray(l).astype(np.float32)/255
def trazo(p, w):  # línea de ancho variable
    def d(dr):
        for i, (x, y) in enumerate(spline(p, 260)):
            r = w(i/259)*S; dr.ellipse([x*S-r, y*S-r, x*S+r, y*S+r], fill=255)
    return d
esp = lambda p: [(2*AX-x, y) for x, y in p]
A = np.asarray(im).astype(np.float32)
for lado in (0, 1):
    f = esp if lado else (lambda p: p)
    ojo = f([(222, 441), (250, 423), (300, 413), (345, 421), (383, 446), (407, 466), (362, 473), (308, 477), (256, 465), (222, 441)])
    cx, cy, r = (2*AX-309 if lado else 309) , 442., 33.
    # limpia el ojo de Tripo: piel del párpado alrededor
    bor = capa(lambda d: d.polygon([(x*S, y*S) for x, y in f([(188, 428), (198, 398), (250, 392), (300, 388), (350, 398), (392, 428), (420, 462), (408, 482), (300, 488), (240, 480), (200, 456)])], fill=255), 4)
    pi = np.median(A[int(500*S):int(520*S), int((cx-50)*S):int((cx+50)*S)].reshape(-1, 3), 0)
    A = mix(A, pi*np.array([.93, .88, .86]), bor)
    mk = capa(lambda d: d.polygon([(x*S, y*S) for x, y in spline(ojo, 300)], fill=255), 1.1)
    d = np.hypot(X-cx, Y-cy)/r; ang = np.arctan2(Y-cy, X-cx)
    e = np.ones_like(A)*np.array([233, 225, 219.]); e = e*(1-.12*np.clip(np.abs(X-cx-0)/95, 0, 1)**2)[..., None]
    ir = mix(np.ones_like(A)*np.array([122, 72, 36.]), [72, 39, 20.], np.clip((d-.35)/.5, 0, 1)); ir = ir*(.92+.16*(.5+.5*np.sin(ang*23+3*np.sin(ang*7))))[..., None]*(1+.35*np.clip((Y-cy)/r, -.6, 1))[..., None]
    ir = mix(ir, [30, 16, 9.], np.clip((d-.80)/.17, 0, 1)); ir = mix(ir, [12, 7, 5.], np.clip((.44-d)/.07, 0, 1))
    e = mix(e, ir, np.clip((1.02-d)/.05, 0, 1)); e = e*(1-.42*np.clip((432-Y)/13, 0, 1))[..., None]
    A = mix(A, e, mk)
    # pestañas: arriba una línea gruesa que termina en punta; abajo, fina
    A = mix(A, [22, 14, 12.], capa(trazo(f([(192, 424), (222, 431), (250, 417), (300, 406), (348, 414), (388, 442), (409, 466)]), lambda t: 1.2+4.6*np.sin(np.pi*min(1, t*.95+.12))**.8), .8))
    A = mix(A, [96, 58, 46.], .6*capa(trazo(f([(226, 446), (256, 468), (308, 480), (362, 476), (405, 467)]), lambda t: 1.3), .9))
    A = mix(A, [150, 98, 78.], .55*capa(trazo(f([(214, 412), (250, 400), (300, 392), (350, 399), (392, 426)]), lambda t: 1.5), 1.6))  # pliegue del párpado
    qx = cx-10; A = mix(A, [255, 252, 246.], .95*np.clip((6.5-np.hypot(X-qx, Y-cy+10))/1.6, 0, 1))
# cejas un poco más oscuras
L = A@np.array([.3, .59, .11], np.float32); g = np.clip((165-L)/35, 0, 1)*((Y > 312) & (Y < 384) & (np.abs(X-AX) > 55) & (np.abs(X-AX) < 330)); g = gaussian_filter(g.astype(np.float32), 1.2*S); A = A*(1-.35*g)[..., None]
# boca: labios parejos y dientes blancos, sonriendo como en la hoja
sup = [(352, 722), (400, 716), (450, 708), (486, 705), (511, 712), (536, 705), (572, 708), (622, 716), (670, 722)]
din = [(372, 727), (420, 737), (511, 745), (602, 737), (650, 727)]; dab = [(650, 727), (610, 762), (560, 782), (511, 788), (462, 782), (412, 762), (372, 727)]
inf = [(664, 727), (625, 775), (570, 812), (511, 823), (452, 812), (397, 775), (358, 727)]
P = lambda *q: [(x*S, y*S) for s in q for x, y in spline(s, 120)]
bor = capa(lambda d: d.polygon(P([(330, 716), (420, 698), (511, 694), (602, 698), (692, 716)], [(692, 716), (640, 790), (511, 840), (382, 790), (330, 716)]), fill=255), 6)
pi = np.median(A[int(850*S):int(868*S), int(460*S):int(560*S)].reshape(-1, 3), 0); A = mix(A, pi, bor)
A = mix(A, [200, 124, 112.], capa(lambda d: d.polygon(P(sup, din[::-1]), fill=255), 1.8))
lab = np.ones_like(A)*np.array([211, 137, 124.]); lab = mix(lab, [228, 158, 142.], .7*np.exp(-((X-511)/55)**2-((Y-801)/8)**2))
A = mix(A, lab, capa(lambda d: d.polygon(P(dab, inf[::-1]), fill=255), 1.8))
dm = capa(lambda d: d.polygon(P(din, dab), fill=255), .8); A = mix(A, [92, 40, 38.], dm)
te = np.ones_like(A)*np.array([244, 238, 231.]); te = te*(1-.30*np.clip(np.abs(X-511)/128, 0, 1)**2.4)[..., None]
for x0 in (0, 27, 51, 73, 92): te = te*(1-.10*np.exp(-((np.abs(X-511)-x0)/1.5)**2))[..., None]
A = mix(A, te, capa(lambda d: d.polygon(P([(382, 731), (420, 740), (511, 748), (602, 740), (640, 731)], [(640, 731), (600, 758), (555, 775), (511, 780), (467, 775), (422, 758), (382, 731)]), fill=255), 1.0))
A = mix(A, [138, 70, 62.], .75*capa(trazo(din, lambda t: 1.4), .7))
for s in (-1, 1): A = mix(A, [160, 96, 82.], .7*capa(trazo([(511+s*158, 722), (511+s*172, 716), (511+s*178, 706)], lambda t: 2.4-1.2*t), 1.6))
face = Image.fromarray(np.clip(A, 0, 255).astype('uint8')).resize((1024, 1024), Image.LANCZOS)
# esquina libre: plata para los aretes
pl = np.zeros((130, 130, 3), np.float32); v = np.linspace(0, 1, 130)[:, None, None]; pl[:] = np.array([250, 250, 252])*(1-v)+np.array([150, 153, 162])*v; face.paste(Image.fromarray(pl.astype('uint8')), (0, 0)); face.save('cara.png')

# ---------- cuello ----------
c1 = lee(1, 5); n0 = np.array(Image.open('mask1.pgm'))
sup = [(180, 150), (188, 250), (215, 395), (276, 512), (358, 599), (440, 655), (512, 671), (594, 655), (676, 604), (758, 502), (805, 379), (826, 230), (828, 120)]
inf = [(172, 160), (176, 260), (190, 410), (212, 512), (261, 635), (338, 737), (430, 819), (512, 852), (594, 829), (666, 778), (737, 676), (783, 594), (822, 471), (838, 338), (836, 150)]
sup, inf = ([(x, y*.932+70) for x, y in s] for s in (sup, inf))
q = Image.new('L', (1024, 1024), 0); dq = ImageDraw.Draw(q)
for s in (sup, inf): dq.line([tuple(p) for p in spline(s, 300)], fill=255, width=74, joint='curve')
piel = ~(np.asarray(q) > 0) & (n0 > 0) & (c1[..., 0].astype(int)-c1[..., 1] < 75) & (c1.sum(-1) > 420)
b = inpaint(c1, piel).astype(np.float32); b = np.stack([gaussian_filter(b[..., k], 9) for k in range(3)], -1); w = gaussian_filter((~piel).astype(np.float32), 4)[..., None]
roja = gaussian_filter(((c1[..., 0].astype(int)-c1[..., 1] > 90)).astype(np.float32), 1)[..., None]
c = c1*(1-w)+b*w; c = c*(1-roja)+c1*roja; K = 3; n = Image.fromarray(np.clip(c, 0, 255).astype('uint8')).resize((1024*K, 1024*K), Image.LANCZOS)
sh = Image.new('L', n.size, 0); ds = ImageDraw.Draw(sh); top = Image.new('RGBA', n.size, (0, 0, 0, 0)); dt = ImageDraw.Draw(top)
for s, num, r in ((sup, 100, 19), (inf, 124, 21)):
    for i, (x, y) in enumerate(spline(s, num)):  # eslabones: alterna uno ancho y uno angosto
        x *= K; y *= K; k = r*(1 if i % 2 else .74)
        ds.ellipse([x-k-4, y-k+8, x+k+6, y+k+16], fill=175); dt.ellipse([x-k, y-k, x+k, y+k], fill=(140, 142, 150, 255)); dt.ellipse([x-k+4, y-k+3, x+k-4, y+k-6], fill=(236, 238, 243, 255)); h = k*.42; dt.ellipse([x-h-k*.2, y-h-k*.3, x+h-k*.2, y+h-k*.3], fill=(255, 255, 255, 255))
sk = Image.fromarray((np.asarray(n)*np.array([.60, .48, .43])).astype('uint8')); n = Image.composite(sk, n, sh.filter(ImageFilter.GaussianBlur(7))); n.paste(top, (0, 0), top)
n = n.resize((1024, 1024), Image.LANCZOS); n.save('cuello.png'); v = Image.new('RGB', (2048, 1024)); v.paste(face, (0, 0)); v.paste(n, (1024, 0)); v.save('cartas.png')

# ---------- textura de Tripo ----------
T = np.asarray(Image.open('img0.jpeg').convert('RGB')).astype(np.float32); O = np.asarray(Image.open('img1.jpeg').convert('RGB').resize((2048, 2048))).astype(np.float32)
R, G, Bz = T[..., 0], T[..., 1], T[..., 2]
ves = np.clip((R/(G+1)-2.2)/1.2, 0, 1)*np.clip((R-60)/30, 0, 1)
# promedio y detalle solo con lo que es tela (así las costuras de la textura no dejan rayas negras)
mt = (ves > .75).astype(np.float32); nm = np.maximum(gaussian_filter(mt, 7), 1e-3); b3 = np.stack([gaussian_filter(T[..., k]*mt, 7) for k in range(3)], -1)/nm[..., None]
det = np.clip((T-b3).mean(-1), -7, 40)*mt; rojo = b3*np.array([1.06, 1.25, .92])+det[..., None]*np.array([2.4, 2.0, 1.8])
# lentejuelas: puntitos en filas alternadas, cada uno con su tono; unos pocos devuelven la luz, más donde Tripo ya puso brillo
yy, xx = np.mgrid[0:2048, 0:2048].astype(np.float32); PA = 6.6; fi = np.floor(yy/(PA*.86)); co = np.floor(xx/PA+(fi % 2)*.5); rg = np.random.default_rng(7); H1 = rg.random((400, 400)); H2 = rg.random((400, 400))
fi = fi.astype(int); co = co.astype(int); dc = np.hypot(xx-(co+.5-(fi % 2)*.5)*PA, yy-(fi+.5)*PA*.86)
bri = np.clip(gaussian_filter(np.clip(det, 0, 20), 14)*.55+gaussian_filter(rg.standard_normal((2048, 2048)).astype(np.float32), 26)*9, 0, 1)
punto = np.clip((3.1-dc)/.9, 0, 1); tono = .84+.30*H1[fi, co]; rojo = rojo*(1-punto*.0+(tono-1)*punto-.13*(1-punto))[..., None]
vivo = punto*(H2[fi, co] < .025+.17*bri)*(.45+.55*H1[co % 400, fi]); rojo = mix(rojo, [255, 176, 168.], .85*vivo); T = mix(T, np.clip(rojo, 8, 255), ves)
# las sandalias: por los triángulos del pie y porque son más grises que la piel
b_ = open('original.glb', 'rb').read(); nj = struct.unpack('<I', b_[12:16])[0]; j = json.loads(b_[20:20+nj]); D = b_[28+nj:]
def acc(i):
    a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]; t = {5126: 'f4', 5125: 'u4'}[a['componentType']]; c = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]; return np.frombuffer(D, t, a['count']*c, bv.get('byteOffset', 0)+a.get('byteOffset', 0)).reshape(-1, c)
pr = j['meshes'][0]['primitives'][0]; Pp = acc(pr['attributes']['POSITION']); UV = acc(pr['attributes']['TEXCOORD_0']); I = acc(pr['indices']).reshape(-1, 3)
pie = Image.new('L', (2048, 2048), 0); dp = ImageDraw.Draw(pie)
for t in I[Pp[I][:, :, 1].max(1) < -.375]: dp.polygon([tuple(p) for p in UV[t]*2048], fill=255, outline=255)
sat = (T[..., 0]-T[..., 2])/(T[..., 0]+1); m = (np.asarray(pie) > 0)*np.clip((.285-sat)/.06, 0, 1)*np.clip((T.sum(-1)-250)/90, 0, 1); m = gaussian_filter(m.astype(np.float32), 1)
lum = T.mean(-1); med = np.median(lum[m > .8]); T = mix(T, np.clip(np.array([184, 154, 128.])*((lum/med)**1.35)[..., None], 0, 255), m); print('sandalias', int((m > .5).sum()), 'px')
Image.fromarray(np.clip(T, 0, 255).astype('uint8')).save('tripo.png'); Image.open('tripo.png').save('col2.ppm')
