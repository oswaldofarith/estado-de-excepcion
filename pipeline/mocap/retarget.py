"""Pasa animaciones de captura de movimiento de la base de datos de Carnegie Mellon (CMU, mocap.cs.cmu.edu,
libre para proyectos comerciales y de investigación) al esqueleto del protagonista (src/hero.js).

Fuente: la conversión a BVH de Bruce Hahne (cgspeed), copiada en github.com/una-dinosauria/cmu-mocap.
Uso: python3 pipeline/mocap/retarget.py <carpeta con los .bvh> src/heroanim-data.js
(hace falta numpy)
(si faltan los .bvh, los baja de la copia en GitHub)

Cómo se pasa: para cada hueso se toma su giro en el mundo en cada cuadro respecto a la pose en T del
primer cuadro, se lleva a nuestro eje (el personaje mira hacia +x) y se aplica sobre la pose de reposo
del protagonista (brazos colgando; por eso a los brazos se les suma el giro que lleva "abajo" a "de
lado"). Las vueltas de caminar, trotar y correr se recortan en un ciclo completo (dos pasos) que empieza
cuando el pie izquierdo va más adelante, y se cierran sin salto repartiendo la diferencia del final.
Después se ajusta la cadera para que el pie más bajo quede a la altura que tenía en la captura (apoyado o
en el aire), y si una mano pasaría por dentro de la barriga del protagonista, se abre un poco el brazo.
"""
import sys, os, json, urllib.request
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
from bvh import BVH, mat2quat, quat2mat, arc

SRC = 'https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/master/data/0{s}/{c}.bvh'

# nuestros huesos (mismo orden que BONES en src/hero.js) y el hueso de la captura que los mueve
OURS = ['hips', 'spine', 'chest', 'head', 'armL', 'foreL', 'armR', 'foreR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR']
PARENT = [-1, 0, 1, 2, 2, 4, 2, 6, 0, 8, 9, 0, 11, 12]
MAP = {'hips': 'Hips', 'spine': 'Spine', 'chest': 'Spine1', 'head': 'Head',
       'armL': 'LeftArm', 'foreL': 'LeftForeArm', 'armR': 'RightArm', 'foreR': 'RightForeArm',
       'thighL': 'LeftUpLeg', 'shinL': 'LeftLeg', 'footL': 'LeftFoot',
       'thighR': 'RightUpLeg', 'shinR': 'RightLeg', 'footR': 'RightFoot'}
CHILD = {'armL': 'LeftForeArm', 'foreL': 'LeftHand', 'armR': 'RightForeArm', 'foreR': 'RightHand'}
OUR_HIP_Y = 0.93  # altura de la articulación de la cadera del protagonista (en el modelo)

def Ry(deg):
    a = np.radians(deg); c, s = np.cos(a), np.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
P = Ry(90)  # la captura mira hacia +z; el juego hacia +x

def load(c, folder):
    path = os.path.join(folder, c + '.bvh')
    if not os.path.exists(path):
        s = c.split('_')[0]
        urllib.request.urlretrieve(SRC.format(s=s, c=c), path)
    return BVH(path)

def retarget(b, frames, yaw=None):
    """cuaterniones locales (F, 14, 4) y desplazamiento de la cadera (F, 3) en unidades del modelo"""
    R, Pos = b.fk()
    I = b.idx
    g = min(Pos[:, I['LeftToeBase'], 1].min(), Pos[:, I['RightToeBase'], 1].min())
    upleg = (Pos[0, I['LeftUpLeg'], 1] + Pos[0, I['RightUpLeg'], 1]) / 2 - g
    scale = OUR_HIP_Y / upleg
    hip = Pos[:, I['Hips']]
    fr = np.asarray(frames)
    if yaw is None:  # hacia dónde avanza en este tramo (en nuestro eje)
        d = P @ (hip[fr[-1]] - hip[fr[0]])
        yaw = np.degrees(np.arctan2(-d[2], d[0])) if np.hypot(d[0], d[2]) > 1 else 0
    G = Ry(-yaw) @ P
    # corrección de la pose de reposo: brazos de "colgando" a "en T"
    C = {}
    for o in OURS:
        if o in CHILD:
            t = P @ (Pos[0, I[CHILD[o]]] - Pos[0, I[MAP[o]]])
            C[o] = arc(np.array([0, -1.0, 0]), t)
        else: C[o] = np.eye(3)
    W0inv = {o: R[0, I[MAP[o]]].T for o in OURS}
    F = len(fr)
    Q = np.zeros((F, 14, 4)); H = np.zeros((F, 3))
    Pi = P.T
    for k, f in enumerate(fr):
        W = {}
        for o in OURS:
            D = G @ R[f, I[MAP[o]]] @ W0inv[o] @ Pi
            W[o] = D @ C[o]
        for i, o in enumerate(OURS):
            L = W[o] if PARENT[i] < 0 else W[OURS[PARENT[i]]].T @ W[o]
            Q[k, i] = mat2quat(L)
        hp = G @ (hip[f] - np.array([0, g, 0])) * scale
        H[k] = hp
    # que los cuaterniones no cambien de signo entre cuadros
    for k in range(1, F):
        s = np.sign(np.sum(Q[k] * Q[k - 1], axis=1)); s[s == 0] = 1
        Q[k] *= s[:, None]
    return Q, H, scale, yaw

def slerp(a, b, t):
    d = np.sum(a * b, -1, keepdims=True); b = np.where(d < 0, -b, b); d = np.abs(d)
    th = np.arccos(np.clip(d, -1, 1)); s = np.sin(th)
    w1 = np.where(s > 1e-6, np.sin((1 - t) * th) / np.where(s > 1e-6, s, 1), 1 - t)
    w2 = np.where(s > 1e-6, np.sin(t * th) / np.where(s > 1e-6, s, 1), t)
    q = w1 * a + w2 * b
    return q / np.linalg.norm(q, axis=-1, keepdims=True)

def resample(Q, H, n, closed):
    """n cuadros parejos; closed: el último cuadro de entrada coincide con el primero (vuelta)"""
    F = len(Q); m = F - 1
    out_q = np.zeros((n, 14, 4)); out_h = np.zeros((n, 3))
    for k in range(n):
        x = k * m / (n if closed else n - 1); i = min(int(x), m - 1); t = x - i
        out_q[k] = slerp(Q[i], Q[i + 1], t); out_h[k] = H[i] * (1 - t) + H[i + 1] * t
    return out_q, out_h

def loop_clip(b, f0, f1, n, yaw=None):
    Q, H, scale, yaw = retarget(b, list(range(f0, f1 + 1)), yaw)
    T = (f1 - f0) * b.dt
    # cerrar la vuelta: repartir la diferencia entre el último cuadro y el primero
    F = len(Q)
    for k in range(F):
        t = k / (F - 1)
        for j in range(14):
            err = quat2mat(Q[0, j]) @ quat2mat(Q[-1, j]).T  # lo que le falta al final para ser el inicio
            q_err = mat2quat(err)
            Q[k, j] = mat2quat(quat2mat(slerp(np.array([0, 0, 0, 1.0]), q_err, t)) @ quat2mat(Q[k, j]))
    stride = H[-1, 0] - H[0, 0]  # avance en un ciclo (modelo)
    # cadera en el sitio: se quita el avance parejo y la deriva de costado
    H0, H1 = H[0].copy(), H[-1].copy()
    for k in range(F):
        t = k / (F - 1)
        H[k] -= H0 + (H1 - H0) * t
    H[:, 1] += 0  # altura relativa al inicio
    rq, rh = resample(Q, H, n, True)
    return dict(dur=T, stride=float(stride), q=rq, h=rh, f0=f0, f1=f1, yaw=yaw)

def facing(b, f):
    """hacia dónde mira el cuerpo en el cuadro f (grados, en nuestro eje)"""
    R, _ = b.fk(); I = b.idx
    d = P @ R[f, I['Hips']] @ R[0, I['Hips']].T @ np.array([0, 0, 1.0])
    return float(np.degrees(np.arctan2(-d[2], d[0])))

def segment_clip(b, lo, hi, n, yaw, anchor):
    """tramo que no se repite (saltar, sentarse, pararse); anchor: cuadro cuya cadera queda en x = z = 0"""
    Q, H, scale, yaw = retarget(b, list(range(lo, hi + 1)), yaw)
    a = H[anchor - lo].copy()
    H[:, 0] -= a[0]; H[:, 2] -= a[2]
    rq, rh = resample(Q, H, n, False)
    return dict(dur=(hi - lo) * b.dt, stride=0.0, q=rq, h=rh, f0=lo, f1=hi, yaw=yaw)

# ---- el esqueleto del protagonista, para ajustar pies y manos ----
BONES = [(0, .95, 0), (0, 1.05, 0), (0, 1.27, 0), (0, 1.6, 0), (0, 1.47, -.245), (0, 1.2, -.25), (0, 1.47, .245), (0, 1.2, .25),
         (0, .93, -.12), (0, .52, -.12), (0, .1, -.12), (0, .93, .12), (0, .52, .12), (0, .1, .12)]
OFF = [np.array(BONES[i]) - (np.array(BONES[PARENT[i]]) if PARENT[i] >= 0 else 0) for i in range(14)]
SOLE = [np.array([-0.095, -0.103, 0]), np.array([0.215, -0.103, 0])]
HAND = {5: np.array([0.01, -0.34, 0]), 7: np.array([0.01, -0.34, 0])}
REST_HIPS = np.array([0, 0.95, 0])

def fk_ours(q, h):
    """q (14, 4), h (3,) desplazamiento de la cadera → rotaciones y posiciones de cada hueso en el modelo"""
    Rw = [None] * 14; Pw = [None] * 14
    for i in range(14):
        L = quat2mat(q[i])
        if PARENT[i] < 0: Rw[i] = L; Pw[i] = REST_HIPS + h
        else:
            p = PARENT[i]; Rw[i] = Rw[p] @ L; Pw[i] = Pw[p] + Rw[p] @ OFF[i]
    return Rw, Pw

def sole_low(q, h):
    Rw, Pw = fk_ours(q, h)
    return min(float((Pw[f] + Rw[f] @ s)[1]) for f in (10, 13) for s in SOLE)

def src_contact(b, lo, hi, n, closed):
    """altura del pie más bajo en la captura (escala del modelo), remuestreada a n cuadros"""
    R, Pos = b.fk(); I = b.idx
    g = min(Pos[:, I['LeftToeBase'], 1].min(), Pos[:, I['RightToeBase'], 1].min())
    up = (Pos[0, I['LeftUpLeg'], 1] + Pos[0, I['RightUpLeg'], 1]) / 2 - g
    feet = []
    for side in ('Left', 'Right'):
        toe = Pos[:, I[side + 'ToeBase'], 1] - g
        ank = Pos[:, I[side + 'Foot'], 1] - g
        heel = ank - np.percentile(ank, 3)  # tobillo de ese pie cuando apoya
        feet.append(np.minimum(toe, heel))
    c = np.minimum(*feet).clip(0, None) * OUR_HIP_Y / up
    c = c[lo:hi + 1]
    m = len(c) - 1
    out = np.zeros(n)
    for k in range(n):
        x = k * m / (n if closed else n - 1); i = min(int(x), m - 1); t = x - i
        out[k] = c[i] * (1 - t) + c[i + 1] * t
    return out

def settle(clip, b, closed):
    """sube o baja la cadera para que el pie más bajo quede a la misma altura que en la captura
    (suavizado: las piernas del protagonista no son iguales a las de la persona capturada)"""
    n = len(clip['q'])
    c = src_contact(b, clip['f0'], clip['f1'], n, closed)
    c = np.where(c < 0.012, 0, c)  # apoyo: justo en el suelo
    low = np.array([sole_low(clip['q'][k], clip['h'][k]) for k in range(n)])
    s = c - low
    for _ in range(2):
        if closed: s = 0.25 * np.roll(s, 1) + 0.5 * s + 0.25 * np.roll(s, -1)
        else: s = np.concatenate([[s[0]], 0.25 * s[:-2] + 0.5 * s[1:-1] + 0.25 * s[2:], [s[-1]]])
    s = np.maximum(s, -low)  # ningún pie bajo el suelo
    clip['h'][:, 1] += s
    return clip

def level_head(clip, down=4.0):
    """la cabeza mira al frente (apenas hacia abajo) en promedio: en la pose en T de la captura la persona
    tiene la cabeza algo inclinada y eso, pasado tal cual, deja al protagonista mirando al cielo"""
    pitch = []
    for k in range(len(clip['q'])):
        Rw, _ = fk_ours(clip['q'][k], clip['h'][k])
        x = Rw[3][:, 0]; pitch.append(np.degrees(np.arctan2(x[1], np.hypot(x[0], x[2]))))
    a = np.radians(-np.mean(pitch) - down)
    rz = np.array([0, 0, np.sin(a / 2), np.cos(a / 2)])
    for k in range(len(clip['q'])): clip['q'][k][3] = qmul(clip['q'][k][3], rz)
    clip['head'] = float(np.mean(pitch))
    return clip

def qx(a):
    return np.array([np.sin(a / 2), 0, 0, np.cos(a / 2)])
def qmul(a, b):
    ax, ay, az, aw = a; bx, by, bz, bw = b
    return np.array([aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx,
                     aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz])

# anillos del tronco en src/hero.js (altura, radio adelante, atrás, al costado)
TORSO = [(0.9, .188, .166, .232), (0.96, .195, .16, .226), (1.03, .214, .155, .216), (1.11, .232, .15, .212),
         (1.19, .233, .15, .211), (1.27, .212, .152, .214), (1.35, .19, .157, .221), (1.42, .17, .152, .222), (1.47, .145, .135, .21)]
HAND_R = 0.035  # media mano

def inside_torso(p):
    """p en la pose de armado: ¿cae dentro del tronco (más media mano)?"""
    y = p[1]
    if y < TORSO[0][0] or y > TORSO[-1][0]: return 0.0
    i = 0
    while TORSO[i + 1][0] < y: i += 1
    a, c = TORSO[i], TORSO[i + 1]; t = (y - a[0]) / (c[0] - a[0])
    rf, rb, rz = (a[k] + (c[k] - a[k]) * t + HAND_R for k in (1, 2, 3))
    e = (p[0] / (rf if p[0] > 0 else rb)) ** 2 + (p[2] / rz) ** 2
    return max(0.0, 1 - e)

def hand_in(q, h, side):
    """cuánto se mete la mano en el tronco (0 = afuera). side: 0 izquierda, 1 derecha"""
    Rw, Pw = fk_ours(q, h)
    fi = 5 if side == 0 else 7
    p = Pw[fi] + Rw[fi] @ HAND[fi]
    v = 0.0
    for bi in (1, 2):  # barriga (columna) y pecho: se compara en la pose de armado de cada uno
        r = Rw[bi].T @ (p - Pw[bi]) + np.array(BONES[bi])
        v = max(v, inside_torso(r))
    return v

def clear_belly(clip):
    """abre los brazos lo justo para que las manos pasen por fuera de la barriga (el protagonista es
    más grueso que la persona capturada)"""
    n = len(clip['q'])
    for side, ai, sg in ((0, 4, 1), (1, 6, -1)):
        need = np.zeros(n)
        for k in range(n):
            a = 0.0
            while a < 0.6 and hand_in(_with(clip, k, ai, sg * a), clip['h'][k], side) > 0: a += 0.02
            need[k] = a
        # suave en el tiempo: el máximo de los vecinos, luego un promedio
        w = 3
        m = np.array([need[[(k + d) % n for d in range(-w, w + 1)]].max() for k in range(n)])
        sm = np.array([m[[(k + d) % n for d in range(-w, w + 1)]].mean() for k in range(n)])
        sm = np.maximum(sm, need)
        for k in range(n):
            clip['q'][k][ai] = qmul(qx(sg * sm[k]), clip['q'][k][ai])
        clip.setdefault('abd', []).append(float(sm.max()))
    return clip

def _with(clip, k, ai, a):
    q = clip['q'][k].copy(); q[ai] = qmul(qx(a), q[ai]); return q

def pack(c):
    q = np.round(c['q'] * 1000).astype(int)  # x, y, z, w de cada hueso
    h = np.round(c['h'] * 1000).astype(int)
    return {'dur': round(c['dur'], 4), 'stride': round(c['stride'], 4), 'n': len(q),
            'q': q.reshape(-1).tolist(), 'h': h.reshape(-1).tolist()}

CLIPS = [
    # nombre, captura, cuadros, muestras, vuelta
    ('walk', '08_02', (140, 264), 32, True),   # caminar
    ('jog', '35_17', (28, 117), 24, True),     # trotar
    ('run', '16_55', (104, 175), 22, True),     # correr
    ('idle', '40_11', (240, 660), 56, True),   # parado esperando el bus
    ('jump', '16_01', (70, 235), 36, False),   # salto en el sitio
    ('sit', '13_01', (390, 590), 28, False),   # sentarse (para entrar al carro)
    ('stand', '13_01', (860, 990), 22, False), # pararse (al bajar del carro)
]

if __name__ == '__main__':
    folder, out = sys.argv[1], sys.argv[2]
    clips = {}
    for name, src, (a, z), n, closed in CLIPS:
        b = load(src, folder)
        if closed:
            yaw = facing(b, (a + z) // 2) if name == 'idle' else None
            c = loop_clip(b, a, z, n, yaw)
        else:
            c = segment_clip(b, a, z, n, facing(b, a if name != 'stand' else z), a if name != 'stand' else z)
            if name == 'jump': c['h'][:, 0] = 0; c['h'][:, 2] = 0
        c = settle(c, b, closed)
        c = clear_belly(c)
        c = level_head(c, 12.0 if name == 'sit' else 4.0)
        clips[name] = c
        print(name, src, a, z, 'dur', round(c['dur'], 3), 'stride', round(c['stride'], 3), 'speed', round(c['stride'] / c['dur'], 2),
              'yaw', round(c['yaw'], 1), 'abd', [round(x, 2) for x in c['abd']], 'head', round(c['head'], 1), 'hipY', round(c['h'][:, 1].min(), 3), round(c['h'][:, 1].max(), 3))
    data = {k: pack(c) for k, c in clips.items()}
    with open(out, 'w') as f:
        f.write('// Generado por pipeline/mocap/retarget.py a partir de capturas de movimiento de la base de datos de\n'
                '// Carnegie Mellon (mocap.cs.cmu.edu; creada con fondos de la NSF, EIA-0196217). No editar a mano.\n'
                '// Cada animación: dur (s), stride (avance del modelo en una vuelta), n cuadros; q = x, y, z, w × 1000 de\n'
                '// los 14 huesos por cuadro; h = desplazamiento de la cadera × 1000 por cuadro.\n')
        f.write('export const HERO_ANIMS = ' + json.dumps(data, separators=(',', ':')) + ';\n')
