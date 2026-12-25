"""El esqueleto del protagonista a partir del de MakeHuman.

Los 14 huesos de siempre (los que mueven las animaciones, la pelea y la pisada) más 13 de ayuda que
el juego mueve por su cuenta: cuello, clavículas, manos, dedos (dos articulaciones), pulgares y puntas de los pies.
Cada hueso nuevo junta los pesos de varios huesos de MakeHuman (163 en total)."""
import numpy as np

# nombre, padre, de qué huesos de MakeHuman toma los pesos (prefijos; .L/.R según el lado)
OURS = [
    ('hips', -1, ['root', 'spine05', 'pelvis', 'genital']),
    ('spine', 0, ['spine04', 'spine03']),
    ('chest', 1, ['spine02', 'spine01', 'breast']),
    ('head', 2, ['neck03', 'head', 'jaw', 'eye', 'levator', 'oculi', 'orbicularis', 'oris', 'risorius', 'special',
                 'temporalis', 'tongue']),
    ('armL', 2, ['shoulder01.L', 'upperarm01.L', 'upperarm02.L']), ('foreL', 4, ['lowerarm01.L', 'lowerarm02.L']),
    ('armR', 2, ['shoulder01.R', 'upperarm01.R', 'upperarm02.R']), ('foreR', 6, ['lowerarm01.R', 'lowerarm02.R']),
    ('thighL', 0, ['upperleg01.L', 'upperleg02.L']), ('shinL', 8, ['lowerleg01.L', 'lowerleg02.L']), ('footL', 9, ['foot.L']),
    ('thighR', 0, ['upperleg01.R', 'upperleg02.R']), ('shinR', 11, ['lowerleg01.R', 'lowerleg02.R']), ('footR', 12, ['foot.R']),
    # de ayuda
    ('neck', 2, ['neck01', 'neck02']),
    ('clavL', 2, ['clavicle.L']), ('clavR', 2, ['clavicle.R']),
    ('handL', 5, ['wrist.L', 'metacarpal1.L', 'metacarpal2.L', 'metacarpal3.L', 'metacarpal4.L']),
    ('handR', 7, ['wrist.R', 'metacarpal1.R', 'metacarpal2.R', 'metacarpal3.R', 'metacarpal4.R']),
    ('fingL', 17, ['finger2-1', 'finger3-1', 'finger4-1', 'finger5-1'], '.L'),
    ('fingR', 18, ['finger2-1', 'finger3-1', 'finger4-1', 'finger5-1'], '.R'),
    ('thumbL', 17, ['finger1'], '.L'), ('thumbR', 18, ['finger1'], '.R'),
    ('toeL', 10, ['toe'], '.L'), ('toeR', 13, ['toe'], '.R'),
    # segunda falange en adelante: con dos articulaciones los dedos cierran el puño (con una sola quedaba una garra)
    ('fing2L', 19, ['finger2-', 'finger3-', 'finger4-', 'finger5-'], '.L'),
    ('fing2R', 20, ['finger2-', 'finger3-', 'finger4-', 'finger5-'], '.R'),
]
NAMES = [o[0] for o in OURS]
PARENT = [o[1] for o in OURS]
IDX = {n: i for i, n in enumerate(NAMES)}

def owner(mh_name):
    """a qué hueso nuestro van los pesos de un hueso de MakeHuman"""
    for i, o in enumerate(OURS):
        side = o[3] if len(o) > 3 else None
        for p in o[2]:
            if side:
                if mh_name.startswith(p) and mh_name.endswith(side): return i
            elif mh_name == p or (mh_name.startswith(p) and not p.endswith(('.L', '.R')) and
                                  (mh_name[len(p):] in ('', '.L', '.R') or mh_name[len(p):].lstrip('0123456789.').rstrip('LR.') == '')):
                return i
    raise KeyError(mh_name)

def to_game(p):
    """MakeHuman (mira a +z, decímetros) → juego (mira a +x, +z a su derecha, metros)"""
    p = np.asarray(p, float)
    return np.stack([p[..., 2], p[..., 1], -p[..., 0]], -1) * 0.1

def joints(bones, xf):
    """posición de cada articulación nuestra (en el juego). xf: función MakeHuman → juego (con escala)"""
    H = lambda n: xf(bones[n]['head'])
    T = lambda n: xf(bones[n]['tail'])
    J = {}
    J['thighL'] = H('upperleg01.L'); J['thighR'] = H('upperleg01.R')
    J['hips'] = (J['thighL'] + J['thighR']) / 2 + np.array([0, 0.02, 0])
    J['spine'] = H('spine04'); J['chest'] = H('spine02'); J['neck'] = H('neck01'); J['head'] = H('head')
    for s in 'LR':
        J['clav' + s] = H('clavicle.' + s)
        J['arm' + s] = H('upperarm01.' + s); J['fore' + s] = H('lowerarm01.' + s); J['hand' + s] = H('wrist.' + s)
        J['fing' + s] = (H('finger3-1.' + s) + H('finger4-1.' + s)) / 2; J['thumb' + s] = H('finger1-1.' + s)
        J['fing2' + s] = (H('finger3-2.' + s) + H('finger4-2.' + s)) / 2
        J['shin' + s] = H('lowerleg01.' + s); J['foot' + s] = H('foot.' + s); J['toe' + s] = H('toe3-1.' + s)
        J['_tip' + s] = (T('finger3-3.' + s) + T('finger4-3.' + s)) / 2  # punta de los dedos, para orientar la mano
    return J

def map_weights(W, nverts, keep=4):
    """pesos de MakeHuman → (n, 4) índices y pesos en nuestros huesos"""
    acc = np.zeros((nverts, len(OURS)))
    for name, lst in W.items():
        o = owner(name)
        for i, w in lst:
            acc[i, o] += w
    idx = np.argsort(-acc, axis=1)[:, :keep]
    w = np.take_along_axis(acc, idx, 1)
    s = w.sum(1, keepdims=True); s[s == 0] = 1
    return idx, w / s, acc

def arc(a, b):
    """giro más corto que lleva la dirección a a la b (matriz 3×3)"""
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b)
    v = np.cross(a, b); c = float(a @ b)
    if c < -0.999999:
        ax = np.cross(a, [1, 0, 0]); ax = ax if np.linalg.norm(ax) > 1e-6 else np.cross(a, [0, 0, 1])
        ax /= np.linalg.norm(ax); return 2 * np.outer(ax, ax) - np.eye(3)
    vx = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + vx + vx @ vx / (1 + c)

DOWN = np.array([0, -1.0, 0])
# hueso → articulación hacia la que apunta (para orientar los que van en cadena)
AIM = {'armL': 'foreL', 'foreL': 'handL', 'handL': 'fingL', 'fingL': '_tipL', 'armR': 'foreR', 'foreR': 'handR', 'handR': 'fingR',
       'fingR': '_tipR', 'thighL': 'shinL', 'shinL': 'footL', 'thighR': 'shinR', 'shinR': 'footR'}

def bind(J):
    """posición local (respecto al padre) y giro de armado de cada hueso.
    Los huesos en cadena (brazos, manos, piernas) apuntan 'hacia abajo' en su propio marco: así un giro
    nulo es el brazo colgando y la pierna derecha, como suponen las animaciones."""
    n = len(NAMES)
    Rw = [None] * n; off = [None] * n; loc = [None] * n
    for i, nm in enumerate(NAMES):
        p = PARENT[i]
        Rp = Rw[p] if p >= 0 else np.eye(3)
        if nm in AIM:
            d = J[AIM[nm]] - J[nm]
            Rw[i] = arc(Rp @ DOWN, d) @ Rp
        else:
            Rw[i] = Rp.copy() if nm.startswith(('thumb', 'toe')) else np.eye(3)
        off[i] = (Rp.T @ (J[nm] - (J[NAMES[p]] if p >= 0 else 0))) if p >= 0 else J[nm].copy()
        loc[i] = Rp.T @ Rw[i]
    return off, loc, Rw

def fk(off, locq):
    """locq: lista de matrices 3×3 locales → (giros y posiciones en el mundo)"""
    n = len(off); R = [None] * n; P = [None] * n
    for i in range(n):
        p = PARENT[i]
        if p < 0: R[i] = locq[i]; P[i] = off[i]
        else: R[i] = R[p] @ locq[i]; P[i] = P[p] + R[p] @ off[i]
    return R, P

def skin(V, idx, w, bindRP, poseRP):
    """deformación lineal por huesos"""
    Rb, Pb = bindRP; Rq, Pq = poseRP
    out = np.zeros_like(V)
    for k in range(idx.shape[1]):
        bi = idx[:, k]; wk = w[:, k][:, None]
        for j in np.unique(bi):
            m = bi == j
            if not m.any(): continue
            loc = (V[m] - Pb[j]) @ Rb[j]  # Rb^T (v − P)
            out[m] += wk[m] * (loc @ Rq[j].T + Pq[j])
    return out

def _m2q(R):
    t = np.trace(R)
    if t > 0:
        s = np.sqrt(t + 1) * 2; return np.array([(R[2, 1] - R[1, 2]) / s, (R[0, 2] - R[2, 0]) / s, (R[1, 0] - R[0, 1]) / s, s / 4])
    i = int(np.argmax(np.diag(R)))
    if i == 0:
        s = np.sqrt(1 + R[0, 0] - R[1, 1] - R[2, 2]) * 2; return np.array([s / 4, (R[0, 1] + R[1, 0]) / s, (R[0, 2] + R[2, 0]) / s, (R[2, 1] - R[1, 2]) / s])
    if i == 1:
        s = np.sqrt(1 + R[1, 1] - R[0, 0] - R[2, 2]) * 2; return np.array([(R[0, 1] + R[1, 0]) / s, s / 4, (R[1, 2] + R[2, 1]) / s, (R[0, 2] - R[2, 0]) / s])
    s = np.sqrt(1 + R[2, 2] - R[0, 0] - R[1, 1]) * 2; return np.array([(R[0, 2] + R[2, 0]) / s, (R[1, 2] + R[2, 1]) / s, s / 4, (R[1, 0] - R[0, 1]) / s])

def _qm(a, b):
    ax, ay, az, aw = a.T if a.ndim > 1 else a; bx, by, bz, bw = b.T if b.ndim > 1 else b
    return np.stack([aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx,
                     aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz], -1)

def skin_dq(V, idx, w, bindRP, poseRP):
    """deformación con cuaterniones duales (no adelgaza hombros ni codos al doblarse); para hornear la pose"""
    Rb, Pb = bindRP; Rq, Pq = poseRP
    nb = len(Rb); Q = np.zeros((nb, 4)); D = np.zeros((nb, 4))
    for j in range(nb):
        R = Rq[j] @ Rb[j].T; t = Pq[j] - R @ Pb[j]
        q = _m2q(R); Q[j] = q
        D[j] = 0.5 * _qm(np.array([t[0], t[1], t[2], 0.0]), q)
    q0 = Q[idx[:, 0]]
    qs = np.zeros((len(V), 4)); ds = np.zeros((len(V), 4))
    for k in range(idx.shape[1]):
        qk = Q[idx[:, k]]; dk = D[idx[:, k]]
        sg = np.sign(np.sum(qk * q0, 1)); sg[sg == 0] = 1
        qs += (w[:, k] * sg)[:, None] * qk; ds += (w[:, k] * sg)[:, None] * dk
    l = np.linalg.norm(qs, axis=1, keepdims=True); qs /= l; ds /= l
    # v' = rot(q) v + 2 (d q*)
    x, y, z, ww = qs.T
    uv = np.cross(qs[:, :3], V); uuv = np.cross(qs[:, :3], uv)
    rv = V + 2 * (ww[:, None] * uv + uuv)
    qc = qs * np.array([-1, -1, -1, 1])
    t = 2 * _qm(ds, qc)[:, :3]
    return rv + t

def rotx(a):
    c, s = np.cos(a), np.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])

def bake_pose(J, off, loc, clav_drop=0.3, clav_scale=1.0):
    """pose de armado nueva: brazos colgando, piernas derechas; la clavícula baja un poco (los hombros caen
    en vez de quedar cuadrados). Devuelve los giros y posiciones en el mundo de cada hueso y las
    articulaciones nuevas."""
    n = len(NAMES); Rb, Pb = fk(off, loc)
    R = [None] * n; P = [None] * n
    for nm in ('clavL', 'clavR'):
        i = IDX[nm]; sg = -1 if nm.endswith('L') else 1
        R[i] = rotx(sg * clav_drop); P[i] = Pb[i]
    for i, nm in enumerate(NAMES):
        if nm.startswith('clav'): continue
        p = PARENT[i]
        if nm.startswith('arm'):
            c = IDX['clav' + nm[-1]]
            P[i] = P[c] + R[c] @ ((Pb[i] - Pb[c]) * clav_scale)  # el hombro sigue a la clavícula (más corta: hombros menos anchos)
            R[i] = np.eye(3)
        elif p < 0:
            R[i] = np.eye(3); P[i] = Pb[i]
        else:
            core = nm in ('spine', 'chest', 'head', 'neck', 'foreL', 'foreR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR')
            R[i] = R[p] if core else R[p] @ loc[i]
            P[i] = P[p] + R[p] @ off[i]
    return R, P
