"""La cabeza pintada con la hoja del rostro: cada texel de la textura de la cabeza (UV de MakeHuman) toma el color
de la vista de frente, de lado o de espalda de la hoja del rostro, según cuánto la mira de frente y si la ve sin
nada delante. La hoja del rostro dibuja la cabeza unas seis veces más grande que la hoja del cuerpo, así que la
cara sale nítida; y como toda la cabeza sale de una sola textura, no queda borde entre la piel y el pelo.

La malla y la hoja se calzan con una escala y un desplazamiento medidos sobre la malla final (ojos, nariz,
coronilla): K píxeles por metro, la altura de los ojos y el centro de cada vista.

Uso desde assemble.py: pintar(Vh, Th, UVh, tex) → la textura (H, W, 3) con la cabeza pintada; donde ninguna
vista ve el punto (bajo la mandíbula, la coronilla de arriba) queda la textura de antes.
"""
import os, sys, numpy as np
from PIL import Image
from scipy import ndimage as nd
from perfil import mascara
from render import vnormals

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.append(os.path.join(HERE, '..'))
from fuera import fuera
REF = 'human/ref/hoja-rostro.jpg'   # la hoja no va en el repositorio: ver ../fuera.py
# medido sobre la malla final (assemble) y la hoja del rostro a tamaño real (2576 de ancho)
K = 1747.0                 # píxeles de la hoja por metro
EYE_Y, EYE_V = 1.797, 652  # altura de los ojos en la malla y fila de los ojos en la hoja
VIEWS = {                  # u = U0 + su·(coordenada) ; dirección desde donde mira
    'front': dict(U0=400.0, axis=2, su=-1.0, ref=0.0, dirn=(1.0, 0, 0)),
    'side': dict(U0=1785.0, axis=0, su=1.0, ref=0.161, dirn=(0, 0, 1.0)),
    'sideL': dict(U0=1785.0, axis=0, su=1.0, ref=0.161, dirn=(0, 0, -1.0)),
    'back': dict(U0=2185.0, axis=2, su=1.0, ref=0.0, dirn=(-1.0, 0, 0)),
}


# la oreja de la malla está unos 2,6 cm más adelante y es un poco más chica que la de la hoja: en las vistas de
# lado, alrededor de la oreja se toma la oreja de la hoja (centro y tamaño, en píxeles de la hoja)
SOFT_CHEEK, SOFT_FOLD = 0.85, 0.8   # cuánto se suaviza el dibujo en mejillas y surco nasogeniano
SOFT_DBG = False
SOFT_SIDEBURN, SB_X, SB_Y, SB_DENSE = 0.75, 0.07, 1.762, 0.8   # patilla y maxilar de lado: cuánto se suaviza, dónde
EAR_DBG = False   # (depuración: pinta la zona que se borra y de dónde se copia)
EAR_ZONE = 0.013   # metros alrededor de la oreja de la malla donde se borra la oreja de la hoja
EAR_DARK = 0.035   # cuánto puede oscurecer el detalle en la oreja (sin contornos dibujados)
LOW_WSIG = 2.5   # texeles: suavizado del peso de cada vista en el tono de fondo
SOFT_BROWTAIL, BT_Z, BT_Y = 0.95, 0.063, 1.806   # punta de la ceja y sien: cuánto se suaviza, dónde
TEMPLE_SHIFT = 0.05   # metros: cuánto más adelante llega el pelo de la sien (vistas de lado)
EAR_WARP = False   # la oreja ya se movió en assemble
EAR_MESH = (1591.0, 696.0, 62.0, 128.0)
EAR_HOJA = (1545.0, 690.0, 75.0, 135.0)


def uvmap(P, vw, warp=True):
    u = vw['U0'] + vw['su'] * (P[:, vw['axis']] - vw['ref']) * K
    v = EYE_V + (EYE_Y - P[:, 1]) * K
    if warp and vw['axis'] == 0 and TEMPLE_SHIFT:
        # la entrada de pelo de la hoja cae sobre la esquina de la frente de la malla, que es más ancha: de lado
        # se toma la hoja un poco más atrás ahí, para que el pelo de la sien llegue más adelante (entrada más chica)
        t = np.clip((P[:, 1] - 1.815) / 0.03, 0, 1); t = t * t * (3 - 2 * t)
        u = u - TEMPLE_SHIFT * K * t * np.exp(-((P[:, 0] - 0.115) / 0.045) ** 2)
    if warp and EAR_WARP and vw['axis'] == 0:
        cu, cv, wu, hv = EAR_MESH; hu, hvv, hw, hh = EAR_HOJA
        r = np.hypot((u - cu) / (wu * 0.5), (v - cv) / (hv * 0.5))
        t = 1 - np.clip((r - 1.1) / 0.9, 0, 1); t = t * t * (3 - 2 * t)
        u = u + t * (hu + (u - cu) * hw / wu - u)
        v = v + t * (hvv + (v - cv) * hh / hv - v)
    return u, v


def raster(T, UVp, W, H):
    """por texel: el triángulo que lo cubre y sus coordenadas baricéntricas (-1 donde no hay)"""
    tri = np.full((H, W), -1); bc = np.zeros((H, W, 3))
    for i, t in enumerate(T):
        p = UVp[t]
        x0, y0 = np.floor(p.min(0) - 1).astype(int); x1, y1 = np.ceil(p.max(0) + 1).astype(int)
        x0 = max(x0, 0); y0 = max(y0, 0); x1 = min(x1, W - 1); y1 = min(y1, H - 1)
        if x1 < x0 or y1 < y0: continue
        xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        den = (p[1, 1] - p[2, 1]) * (p[0, 0] - p[2, 0]) + (p[2, 0] - p[1, 0]) * (p[0, 1] - p[2, 1])
        if abs(den) < 1e-12: continue
        w0 = ((p[1, 1] - p[2, 1]) * (xs - p[2, 0]) + (p[2, 0] - p[1, 0]) * (ys - p[2, 1])) / den
        w1 = ((p[2, 1] - p[0, 1]) * (xs - p[2, 0]) + (p[0, 0] - p[2, 0]) * (ys - p[2, 1])) / den
        w2 = 1 - w0 - w1
        e = -0.02
        m = (w0 >= e) & (w1 >= e) & (w2 >= e)
        sub = tri[y0:y1 + 1, x0:x1 + 1]; sb = bc[y0:y1 + 1, x0:x1 + 1]
        m &= sub < 0
        sub[m] = i; sb[m] = np.stack([w0[m], w1[m], w2[m]], 1)
    return tri, bc


def zbuf(Vv, T, vw, shape, sc=0.5):
    """profundidad más cercana a la vista, en la rejilla de la hoja a media resolución"""
    u, v = uvmap(Vv, vw, warp=False)
    d = Vv @ np.asarray(vw['dirn'])
    H, W = int(shape[0] * sc), int(shape[1] * sc)
    zb = np.full((H, W), -1e9); us, vs = u * sc, v * sc
    for t in T:
        p = np.stack([us[t], vs[t]], 1)
        x0, y0 = np.floor(p.min(0)).astype(int); x1, y1 = np.ceil(p.max(0)).astype(int)
        x0 = max(x0, 0); y0 = max(y0, 0); x1 = min(x1, W - 1); y1 = min(y1, H - 1)
        if x1 < x0 or y1 < y0: continue
        xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        den = (p[1, 1] - p[2, 1]) * (p[0, 0] - p[2, 0]) + (p[2, 0] - p[1, 0]) * (p[0, 1] - p[2, 1])
        if abs(den) < 1e-12: continue
        w0 = ((p[1, 1] - p[2, 1]) * (xs - p[2, 0]) + (p[2, 0] - p[1, 0]) * (ys - p[2, 1])) / den
        w1 = ((p[2, 1] - p[0, 1]) * (xs - p[2, 0]) + (p[0, 0] - p[2, 0]) * (ys - p[2, 1])) / den
        w2 = 1 - w0 - w1
        m = (w0 >= -0.01) & (w1 >= -0.01) & (w2 >= -0.01)
        dz = w0 * d[t[0]] + w1 * d[t[1]] + w2 * d[t[2]]
        sub = zb[y0:y1 + 1, x0:x1 + 1]; sub[m] = np.maximum(sub[m], dz[m])
    return zb


def bilinear(img, u, v):
    H, W = img.shape[:2]
    u = np.clip(u - 0.5, 0, W - 1.001); v = np.clip(v - 0.5, 0, H - 1.001)
    x0 = u.astype(int); y0 = v.astype(int); fx = (u - x0)[:, None]; fy = (v - y0)[:, None]
    return (img[y0, x0] * (1 - fx) * (1 - fy) + img[y0, x0 + 1] * fx * (1 - fy) +
            img[y0 + 1, x0] * (1 - fx) * fy + img[y0 + 1, x0 + 1] * fx * fy)


def hoja():
    ruta = fuera(REF); ref = np.asarray(Image.open(ruta).convert('RGB')).astype(float) / 255
    mask = mascara(ruta)
    dist, (iy, ix) = nd.distance_transform_edt(~nd.binary_erosion(mask, iterations=2), return_indices=True)
    img = ref[iy, ix]   # fuera de la figura, el color del borde más cercano (sin halo del fondo claro)
    # un poco menos de la luz de estudio (el juego pone la suya)
    # la luz se mide solo sobre la piel: si entran el pelo y la barba (oscuros), la piel junto a ellos se aclara
    # de más y en la frente queda una placa clara con el borde del nacimiento del pelo
    lum = img.mean(2)
    skin = mask & (lum > 0.42) & (img[:, :, 0] > img[:, :, 2] + 0.06)
    m = skin.astype(float)
    bl = nd.gaussian_filter(lum * m, 60) / np.maximum(nd.gaussian_filter(m, 60), 1e-3)
    far = nd.gaussian_filter(m, 60) < 0.05
    _, (fy, fx) = nd.distance_transform_edt(far, return_indices=True)
    bl = nd.gaussian_filter(bl[fy, fx], 20)
    g = np.nan_to_num((bl / np.median(bl[skin])) ** 0.25, nan=1.0, posinf=1.0); g = np.where(g > 0.05, g, 1.0)
    return np.clip(img / g[:, :, None], 0, 1), dist


DEBUG = False
ONLY = None   # depuración: pintar solo con estas vistas


GAIN_SIGMA = 30.0  # texeles
NECK_Y = 1.674      # desde aquí hacia abajo el cuello se funde con el tono de piel parejo
ZONE_FRONT = 62.0   # grados alrededor de la cabeza hasta donde pinta la vista de frente (después, la de lado)
ZONE_FRONT_UP = 38.0  # lo mismo arriba de las cejas
ZONE_BACK = 128.0   # desde aquí pinta la de atrás
LOW_W = 14.0       # medio ancho extra del paso para el tono de fondo
LOW_SIGMA = 10.0   # texeles: qué tan borroso es el tono de fondo
JAW_SW_Y, JAW_SW_FRONT, JAW_SW_W = 1.77, 50.0, 6.0   # barba de la mejilla: desde qué altura, hasta qué ángulo la de frente, cuánto más ancho el paso
ZONE_W = 4.0        # medio ancho del paso entre vistas, en grados

def borrar_oreja_hoja(P, col, et, Ve):
    """alrededor de la oreja de la malla (arriba y atrás), en el pelo, la hoja dibuja su propia oreja (más alta y
    ancha): un arco oscuro y una franja de piel. Ahí el color se toma del pelo de un poco más afuera. La oreja se
    mira de costado (x, y): lo de dentro de su contorno (la concha, el lóbulo) no se toca"""
    from scipy.spatial import cKDTree, Delaunay, ConvexHull
    sm = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1))
    out = col.copy()
    for sg in (1, -1):
        es = Ve[np.sign(Ve[:, 2]) == sg]
        if len(es) < 10: continue
        cxy = es[:, :2].mean(0)
        side = (np.sign(P[:, 2]) == sg) & (np.abs(P[:, 2]) > 0.045)
        inside = Delaunay(es[:, :2]).find_simplex(P[:, :2]) >= 0
        hv = es[ConvexHull(es[:, :2]).vertices, :2]
        hb = np.concatenate([hv + (np.roll(hv, -1, 0) - hv) * t for t in np.linspace(0, 1, 12, endpoint=False)])
        dh, _ = cKDTree(hb).query(P[:, :2])
        d2, _ = cKDTree(es[:, :2]).query(P[:, :2])
        # con signo: afuera del contorno positivo; adentro, cerca del borde y sin ser oreja (pelo bajo el pabellón)
        d2 = np.where(inside, -dh, d2)
        rel = P[:, :2] - cxy
        topback = np.maximum(sm((rel[:, 1] + 0.008) / 0.012), sm((-rel[:, 0] + 0.0) / 0.008))
        wz = (1 - sm((d2 - EAR_ZONE) / 0.005)) * sm((d2 + 0.004) / 0.002) * side * topback * (1 - sm((et - 0.05) / 0.1))
        don = side & ~inside & (et < 0.15) & (d2 > EAR_ZONE + 0.007) & (d2 < EAR_ZONE + 0.035)
        zi = np.nonzero(wz > 0.01)[0]
        if len(zi) == 0 or don.sum() < 50: continue
        di = np.nonzero(don)[0]
        # se copia el pelo corrido en bloque (sin estirar): hacia arriba en la parte de arriba, hacia atrás detrás
        up = sm((rel[zi, 1] + 0.008) / 0.012); bk = sm((-rel[zi, 0]) / 0.008)
        sh = EAR_ZONE + 0.009
        Q = P[zi].copy(); Q[:, 1] += sh * up * (1 - 0.5 * bk); Q[:, 0] -= sh * bk * (1 - 0.5 * up)
        dq, nn = cKDTree(P[di]).query(Q)
        # el pelo cambia de tono (más claro abajo, el degradado): el color copiado se lleva al tono del pelo que
        # rodea la zona por fuera, en el punto más cercano
        wl_ = np.array([0.3, 0.55, 0.15]); Lc = col @ wl_
        ring = np.nonzero(side & ~inside & (et < 0.15) & (d2 > EAR_ZONE + 0.004) & (d2 < EAR_ZONE + 0.011))[0]
        tr = cKDTree(P[ring]); _, kr = tr.query(P[zi], k=40); tgt = Lc[ring][kr].mean(1)
        _, kd = cKDTree(P[di]).query(P[di[nn]], k=40); srl = Lc[di][kd].mean(1)
        g = tgt / np.maximum(srl, 1e-6)
        src = col[di[nn]] * np.clip(g, 0.8, 1.3)[:, None]
        out[zi] = col[zi] * (1 - wz[zi, None]) + src * wz[zi, None]
        if EAR_DBG: out[zi] = np.stack([wz[zi], et[zi], np.zeros(len(zi))], 1); out[di] = [0, 0, 1]
    return out


def pintar(Vh, Th, UVh, tex, Vocc=None, Tocc=None, sharp=3.0, edge_w=None, ear_w=None):
    """Vh, Th, UVh: la parte de la cabeza (posición final, triángulos, UV en 0..1 de la caja de la cabeza)"""
    H, W = tex.shape[:2]
    img, dist = hoja()
    UVp = np.stack([UVh[:, 0] * W, (1 - UVh[:, 1]) * H], 1)
    tri, bc = raster(Th, UVp, W, H)
    has = tri >= 0
    ti = tri[has]; b = bc[has]
    P = np.einsum('nk,nkd->nd', b, Vh[Th[ti]])
    Nv = vnormals(Vh, Th)
    N = np.einsum('nk,nkd->nd', b, Nv[Th[ti]]); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    if Vocc is None: Vocc, Tocc = Vh, Th
    acc = np.zeros((len(P), 3)); wsum = np.zeros(len(P)); dbg = {}; S = {}
    for name, vw in VIEWS.items():
        zb = zbuf(Vocc, Tocc, vw, img.shape)
        u, v = uvmap(P, vw)
        u0, v0 = uvmap(P, vw, warp=False)   # visibilidad con la geometría tal cual (la oreja tapa lo de detrás)
        d = P @ np.asarray(vw['dirn'])
        ui = np.clip((u0 * 0.5).astype(int), 0, zb.shape[1] - 1); vi = np.clip((v0 * 0.5).astype(int), 0, zb.shape[0] - 1)
        vis = d >= zb[vi, ui] - 0.004
        ins = dist[np.clip(v.astype(int), 0, img.shape[0] - 1), np.clip(u.astype(int), 0, img.shape[1] - 1)] < 25
        f = np.clip(N @ np.asarray(vw['dirn']), 0, 1)
        w = (f + 0.02) ** sharp * vis * ins * (f > 0.05)
        S[name] = bilinear(img, u, v); dbg[name] = w
    # cada vista de la hoja tiene su propia luz (el frente más claro): las de los lados y la de atrás se llevan
    # al tono de la vecina donde las dos ven lo mismo, con un factor suave; así el paso de una a otra no
    # deja un borde (en la frente y las sienes se veía como una placa)
    def armonizar(dst, ref, wd, wr):
        m = (np.minimum(wd, wr) > 1e-3).astype(float)
        L = lambda c: c @ np.array([0.3, 0.55, 0.15])
        def tx(x):
            o = np.zeros((H, W)); o[has] = x; return o
        def blur(x): return nd.gaussian_filter(x, GAIN_SIGMA)
        num, den, cnt = blur(tx(L(ref) * m)), blur(tx(L(dst) * m)), blur(tx(m))
        g = np.where(cnt > 1e-4, num / np.maximum(den, 1e-6), 1.0)
        # lejos de lo compartido, el factor se acerca a 1
        k = np.clip(cnt / 0.05, 0, 1)
        g = 1 + (np.clip(g, 0.7, 1.4) - 1) * k
        return dst * g[has][:, None]
    for sd in ('side', 'sideL'): S[sd] = armonizar(S[sd], S['front'], dbg[sd], dbg['front'])
    wl = dbg['side'] + dbg['sideL']
    lado = (S['side'] * dbg['side'][:, None] + S['sideL'] * dbg['sideL'][:, None]) / np.maximum(wl, 1e-12)[:, None]
    S['back'] = armonizar(S['back'], lado, dbg['back'], wl)
    wsum0 = sum(dbg[name] for name in VIEWS)   # cuánto se ve el punto
    # cada zona de la cabeza la pinta una sola vista, con un paso angosto entre ellas: si dos vistas se mezclan en
    # una franja ancha, los rasgos (surcos de la boca, puntas de cejas y ojos, sien) salen dobles, porque la malla
    # no calza al milímetro con las dos a la vez. La cara entera es de la vista de frente; desde el pómulo hacia
    # atrás, de la de lado; la nuca, de la de atrás. El ángulo se mide alrededor del eje vertical de la cabeza.
    band = (P[:, 1] > 1.77) & (P[:, 1] < 1.82)
    xc = (P[band, 0].max() + P[band, 0].min()) / 2
    phi = np.degrees(np.arctan2(np.abs(P[:, 2]), P[:, 0] - xc))
    sm = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1))
    # arriba de las cejas no hay rasgos: ahí el paso es ancho, para que el borde del pelo de una vista y el de la
    # otra (que no calzan) se fundan en vez de quedar como un corte recto en la sien
    up = sm((P[:, 1] - 1.835) / 0.02)
    zw = ZONE_W + 8.0 * up
    # y en la frente la de lado manda desde más adelante: la esquina de la frente la pinta con su entrada de pelo,
    # que de otro modo quedaba como una placa clara entre el pelo de la esquina (de frente) y el de la sien
    zfa = ZONE_FRONT + (ZONE_FRONT_UP - ZONE_FRONT) * up
    # abajo, en la barba de la mejilla, la de frente llega de canto y estira el borde de la barba en rayas que terminan
    # en un corte recto: ahí la de lado manda desde más adelante, con un paso ancho (en la barba no se nota doble)
    lowf = sm((JAW_SW_Y - P[:, 1]) / 0.015) * (1 - up)
    zfa = zfa + (JAW_SW_FRONT - ZONE_FRONT) * lowf
    zw = zw + JAW_SW_W * lowf
    def zonas(zw):
        zf = sm((zfa + zw - phi) / (2 * zw))
        zb = sm((phi - ZONE_BACK + zw) / (2 * zw))
        return {'front': zf, 'back': zb, 'side': (1 - zf) * (1 - zb), 'sideL': (1 - zf) * (1 - zb)}
    # mezcla en dos bandas: el tono de fondo (borroso) pasa de una vista a otra en una franja ancha, para que no
    # quede un corte de color; el detalle (rasgos, líneas, pelo) en la franja angosta, para que no salga doble
    def tx(x):
        o = np.zeros((H, W) + x.shape[1:]); o[has] = x; return o
    def suave(x, m):
        num = nd.gaussian_filter(tx(x * m[:, None]), (LOW_SIGMA, LOW_SIGMA, 0))
        den = nd.gaussian_filter(tx(m), LOW_SIGMA)
        return (num / np.maximum(den, 1e-6)[..., None])[has]
    zn, zancha = zonas(zw), zonas(zw + LOW_W)
    lo_acc = 0; lo_w = 0
    for name in VIEWS:
        w0 = dbg[name]
        if ONLY is not None and name not in ONLY: w0 = w0 * 0   # (depuración: una sola vista)
        lo = suave(S[name], (w0 > 1e-4).astype(float))
        wn = w0 * (zn[name] + 1e-4)   # la otra vista solo entra si la dueña no ve el punto
        # el peso del tono de fondo, suavizado sobre la textura: lo que ve cada vista (visible, dentro del dibujo)
        # cambia de un texel a otro en la sien, y el tono saltaba entre piel y pelo en pedacitos
        w0s = nd.gaussian_filter(tx(w0), LOW_WSIG)[has]
        wa = w0s * (zancha[name] + 1e-4)
        acc += (S[name] - lo) * wn[:, None]; wsum += wn
        lo_acc = lo_acc + lo * wa[:, None]; lo_w = lo_w + wa
        dbg[name] = wn
    det = acc / np.maximum(wsum, 1e-12)[:, None]
    # mejillas más suaves y surco entre nariz y boca menos marcado (Oswaldo): ahí se baja el detalle dibujado (líneas,
    # sombras duras y pelos sueltos de la hoja) y queda el tono de fondo
    az_ = np.abs(P[:, 2]); g = lambda t: np.exp(-t * t)
    s_ck = g((P[:, 1] - 1.752) / 0.019) * g((az_ - 0.055) / 0.026) * np.clip((P[:, 0] - 0.03) / 0.04, 0, 1)
    # el surco: de la aleta de la nariz a la comisura
    tt = np.clip((1.758 - P[:, 1]) / 0.036, 0, 1); zl = 0.026 + 0.019 * tt
    s_nl = (g((az_ - zl) / 0.008) * g((P[:, 1] - 1.741) / 0.016) * np.clip((P[:, 0] - 0.10) / 0.02, 0, 1))
    soft = np.clip(SOFT_CHEEK * s_ck + SOFT_FOLD * s_nl, 0, 0.85)
    # la barba no: donde el tono de fondo es oscuro (barba, bigote) el dibujo queda tal cual
    lum_lo = (lo_acc / np.maximum(lo_w, 1e-12)[:, None]) @ np.array([0.3, 0.55, 0.15])
    soft = soft * np.clip((lum_lo - 0.32) / 0.18, 0, 1)
    # la punta de la ceja y la sien vistas de lado: ahí se juntan la vista de frente (que llega de canto y estira la
    # ceja en rayas) y la de perfil (con puntitos sueltos de pelo y piel): se deja solo el tono de fondo
    s_bt = g((az_ - BT_Z) / 0.014) * g((P[:, 1] - BT_Y) / 0.02) * np.clip((P[:, 0] - 0.03) / 0.03, 0, 1)
    # y más arriba, en el borde del pelo de la sien, los pedacitos de piel sueltos dentro del pelo
    s_bt = np.maximum(s_bt, g((az_ - BT_Z - 0.006) / 0.012) * g((P[:, 1] - BT_Y - 0.042) / 0.017) * np.clip((P[:, 0] - 0.03) / 0.03, 0, 1))
    soft = np.maximum(soft, SOFT_BROWTAIL * s_bt)
    # la patilla y la parte alta del maxilar vistas de lado: la hoja ahí trae la barba punteada y rayada (se veía
    # como una trama extraña): queda el tono parejo de la barba con poco detalle
    s_sb = g((P[:, 0] - SB_X) / 0.022) * g((P[:, 1] - SB_Y) / 0.034) * np.clip((az_ - 0.052) / 0.012, 0, 1)
    soft = np.maximum(soft, SOFT_SIDEBURN * s_sb)
    if SOFT_DBG: det = det * 0; lo_acc = lo_acc * 0 + np.array([1.0, 0, 0]) * soft[:, None] * lo_w[:, None]
    # la oreja: la hoja la dibuja con un contorno oscuro, y como su oreja es más alta que la de la malla, la línea
    # de arriba caía sobre el pelo, encima de la oreja. Ahí el detalle no puede oscurecer más que un poco: se van
    # las líneas de contorno y queda el relieve (la sombra de los pliegues la pone la luz)
    w_ear = g((P[:, 0] - 0.025) / 0.035) * g((P[:, 1] - 1.778) / 0.042) * np.clip((az_ - 0.065) / 0.012, 0, 1)
    Ld = det @ np.array([0.3, 0.55, 0.15])
    k_d = np.where(Ld < -EAR_DARK, -EAR_DARK / np.minimum(Ld, -1e-6), 1.0)
    det = det * (1 - w_ear[:, None]) + det * k_d[:, None] * w_ear[:, None]
    col = det * (1 - soft[:, None]) + lo_acc / np.maximum(lo_w, 1e-12)[:, None]
    # y la sombra del surco se aclara hacia el tono de la mejilla de al lado
    ref_m = (P[:, 1] > 1.755) & (P[:, 1] < 1.775) & (az_ > 0.03) & (az_ < 0.045) & (P[:, 0] > 0.1)
    if ref_m.sum() > 30 and not SOFT_DBG:
        k_nl = (0.45 * s_nl)[:, None]
        col = col * (1 - k_nl) + np.median(col[ref_m], 0)[None] * k_nl
    # abajo del todo (el cuello bajo la barba) la textura se funde con un tono de piel parejo: el cuello del cuerpo
    # es de ese tono y la hoja dibuja ahí sombra y el cuello de la chaqueta (quedaba una franja oscura con borde)
    cheek = (P[:, 1] > 1.74) & (P[:, 1] < 1.78) & (np.abs(P[:, 2]) > 0.03) & (np.abs(P[:, 2]) < 0.05) & (dbg['front'] > 0.05)
    neck_rgb = np.median(S['front'][cheek], 0) * 0.92 if cheek.sum() > 50 else col.mean(0)
    sm = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1))
    # barba también por debajo de la barbilla (ninguna vista de la hoja ve esa cara, que quedaba como piel): la cara
    # de abajo del mentón, de la punta hasta el ángulo con el cuello, toma el tono de la barba con su grano
    bm = (P[:, 1] > 1.675) & (P[:, 1] < 1.70) & (np.abs(P[:, 2]) < 0.03) & (dbg['front'] > 0.05)
    beard = np.median(S['front'][bm], 0) if bm.sum() > 30 else col.mean(0)
    # y en la patilla y la parte alta del maxilar la barba rala (rayitas sueltas sobre piel) se vuelve barba tupida
    # del mismo tono que la del mentón, como en la hoja, sin mover su borde
    wl_ = np.array([0.3, 0.55, 0.15]); Lbd = beard @ wl_
    Lc_ = col @ wl_; zsb = s_sb > 0.3
    Lsk = np.percentile(Lc_[zsb], 92) if zsb.sum() > 50 else (neck_rgb / 0.92) @ wl_   # la piel de ahí mismo
    bm_ = np.clip((Lsk - Lc_) / max(Lsk - Lbd, 1e-3), 0, 1)
    f_sb = sm((bm_ - 0.22) / 0.4) * s_sb * SB_DENSE
    col = col * (1 - f_sb[:, None]) + beard[None] * f_sb[:, None]
    under = (sm((-N[:, 1] - 0.15) / 0.35) * sm((P[:, 0] - 0.105) / 0.02) * (1 - sm((np.abs(P[:, 2]) - 0.048) / 0.014))
             * sm((P[:, 1] - 1.632) / 0.012) * (1 - sm((P[:, 1] - 1.678) / 0.01)))
    rng = np.random.default_rng(3); gn = np.zeros((H, W)); gn[has] = rng.standard_normal(has.sum())
    gn = nd.gaussian_filter(gn, (2.2, 0.6))[has]; gn = gn / (gn.std() + 1e-9)
    bcol = beard[None] * 0.72 * (1 + 0.15 * gn[:, None])
    col = col * (1 - under[:, None]) + bcol * under[:, None]
    tn = sm((NECK_Y - P[:, 1]) / 0.022) * (1 - under)
    col = col * (1 - tn[:, None]) + neck_rgb * tn[:, None]
    # junto al borde de la cabeza con el cuello del cuerpo (que es de un solo tono) la textura llega a ese mismo
    # tono: detrás y bajo la oreja el borde sube, y la hoja ahí trae sombras; quedaban parches de piel de otro
    # tono con bordes de triángulo en el cuello
    if edge_w is not None:
        bw = np.einsum('nk,nk->n', b, edge_w[Th[ti]]) * (1 - 0.6 * under)
        col = col * (1 - bw[:, None]) + neck_rgb * bw[:, None]
    if ear_w is not None and ear_w.sum() > 20:
        col = borrar_oreja_hoja(P, col, np.einsum('nk,nk->n', b, ear_w[Th[ti]]), Vh[ear_w > 0.3])
    pintar.neck_rgb = neck_rgb
    a = np.clip(wsum0 / 0.02, 0, 1)
    # lo que ninguna vista ve (detrás de la oreja, bajo la mandíbula, arriba de la coronilla) toma el color del
    # texel visto más cercano, suavizado: así no aparece la textura dibujada de antes con otro tono
    full = np.zeros((H, W, 3)); full[has] = col
    seen = np.zeros((H, W), bool); seen[has] = a > 0.5
    _, (iy, ix) = nd.distance_transform_edt(~seen, return_indices=True)
    near = full[iy, ix]
    near = np.stack([nd.gaussian_filter(near[:, :, c], 3) for c in range(3)], 2)[has]
    out = tex.copy()
    out[has] = near * (1 - a[:, None]) + col * a[:, None]
    # extender el color unos texeles fuera de cada isla (filtrado y mipmaps), como bake()
    fill = has.copy()
    for _ in range(6):
        acc2 = np.zeros_like(out); cnt = np.zeros((H, W))
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            sh = np.roll(np.roll(fill, dy, 0), dx, 1); si = np.roll(np.roll(out, dy, 0), dx, 1)
            acc2 += si * sh[..., None]; cnt += sh
        new = ~fill & (cnt > 0)
        out[new] = acc2[new] / cnt[new][:, None]; fill |= new
    out[-8:, -8:] = 1.0
    if DEBUG:
        D = np.zeros((H, W, 3)); tot = np.maximum(wsum, 1e-12)
        D[has] = np.stack([(dbg['side'] + dbg['sideL']) / tot, a, dbg['back'] / tot], 1)
        return D
    return out
