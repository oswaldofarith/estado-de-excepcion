"""Escribe src/herobody-data.js: la malla del protagonista (cuerpo vestido de assemble.py) lista para el juego.

- Los pies apoyan en y = 0 y la figura mide 1,95 (como el modelo anterior, mismo tamaño que la gente).
- Ojos (esferas cerradas) con menos triángulos; el resto queda como sale de assemble.py.
- Normales compartidas entre vértices en la misma posición (sin costuras de sombra en la cabeza).
- Datos en base64: posición y normal en Int16/Int8, color en Uint8 (ya en lineal), UV de la cabeza en Uint16
  (-1 donde no hay textura), 4 huesos por vértice con pesos en Uint8 que suman 255, tipo de tela.
- La textura de la cabeza va como JPEG en data URI.
Uso: python3 export.py [salida]   (por defecto ../../src/herobody-data.js)
"""
import sys, io, base64, json
import numpy as np
from PIL import Image
sys.path.insert(0, '.')
from assemble import assemble, boundary_edges
from render import vnormals
from rig import NAMES, PARENT, IDX

OUT = sys.argv[1] if len(sys.argv) > 1 else '../../src/herobody-data.js'
HEIGHT = 1.95


def srgb2lin(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def decimate_closed(o, red=0.7, min_tris=300):
    """partes cerradas (sin borde) y grandes, como los ojos, con menos triángulos; los atributos se copian
    del vértice original más cercano de la misma parte"""
    import fast_simplification as fs
    from scipy.spatial import cKDTree
    V, T, P = o['V'], o['T'], o['P']
    pt = P[T[:, 0]]
    keepT = np.ones(len(T), bool); newV = []; newT = []; src = []
    nV = len(V)
    for pid in np.unique(pt):
        Tp = T[pt == pid]
        if len(Tp) < min_tris or len(boundary_edges(Tp)) or pid in o.get('tex_parts', ()): continue
        used = np.unique(Tp); rm = -np.ones(nV, int); rm[used] = np.arange(len(used))
        V2, T2 = fs.simplify(V[used], rm[Tp], target_reduction=red)
        _, nn = cKDTree(V[used]).query(V2)
        keepT[pt == pid] = False
        base = nV + sum(len(x) for x in newV)
        newV.append(V2); newT.append(T2 + base); src.append(used[nn])
    if not newV: return o
    src = np.concatenate(src)
    out = dict(o)
    out['V'] = np.concatenate([V] + newV)
    out['T'] = np.concatenate([T[keepT]] + newT)
    for k in ('C', 'K', 'I', 'W', 'UV', 'P'):
        out[k] = np.concatenate([o[k], o[k][src]])
    # quitar vértices sin usar
    used = np.unique(out['T']); rm = -np.ones(len(out['V']), int); rm[used] = np.arange(len(used))
    out['T'] = rm[out['T']]
    for k in ('V', 'C', 'K', 'I', 'W', 'UV', 'P'):
        out[k] = out[k][used]
    return out


def b64(a):
    return base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()


def main():
    o = assemble('/tmp/mh')
    Pk = o['d']['Pk']
    n0 = len(o['T'])
    o = decimate_closed(o)
    # el arte de la hoja proyectado (antes de escalar: la proyección trabaja en el marco de assemble)
    from proyecta import proyectar
    pj = proyectar(o)
    # el cuello (piel fuera de la cabeza, bajo la oreja): sin el arte de la hoja del cuerpo, que le ponía la sombra
    # del cuello de frente estirada de lado y salía en parches; queda con el tono de piel liso del cuello
    head0 = np.isin(o['P'], o['tex_parts'])
    nk = (o['K'] == 0) & ~head0 & (o['V'][:, 1] > 1.60) & (o['V'][:, 0] < 0.13)
    pj['a'] = np.where(nk, 0.0, pj['a'])
    # el cuero que no toma la hoja (lo alto del cuello de la chaqueta, el canto junto a la garganta): el color del
    # cuero de la hoja, así se ve igual que el resto de la chaqueta y no negro
    jk = np.isin(o['K'], (6, 7))
    lj = (o['K'] == 6) & (pj['a'] > 0.9) & (o['V'][:, 1] > 1.40) & (o['V'][:, 1] < 1.60)
    leather = None
    if lj.sum() > 30:
        AH, AW_ = pj['atlas'].shape[:2]; uvj = pj['uv'][lj]
        smp = sum(pj['atlas'][np.clip((uvj[:, j, 1] * AH).astype(int), 0, AH - 1), np.clip((uvj[:, j, 0] * AW_).astype(int), 0, AW_ - 1)]
                  * pj['w'][lj, j:j + 1] for j in range(3))
        leather = np.median(smp, 0)
    pw = np.round(np.concatenate([pj['w'], pj['a'][:, None]], 1) * 255).astype(np.uint8)
    # en la cabeza (que no toma la hoja: su pw no se usa) pw.x dice cuánto es cuello: el juego le pone ahí la misma
    # sombra que al cuello del cuerpo (hero.js), así no quedan parches de otro tono donde la cabeza baja al cuello
    from scipy.spatial import cKDTree
    head0 = np.isin(o['P'], o['tex_parts']); Vy = o['V'][:, 1]
    bn = (o['K'] == 0) & ~head0 & (Vy > 1.50) & (Vy < 1.74) & (o['V'][:, 0] < 0.13)
    pw[head0, :3] = 0
    if bn.sum():
        dn, _ = cKDTree(o['V'][bn]).query(o['V'][head0])
        nw = np.clip(1 - (dn - 0.002) / 0.03, 0, 1) * (Vy[head0] < 1.74)
        pw[head0, 0] = np.round(nw * 255).astype(np.uint8)
    V = o['V'].copy(); T = o['T']
    bot = V[:, 1].min(); top = V[:, 1].max()
    from proyecta import warp_y
    s = HEIGHT / (float(warp_y(top)) - bot)   # la escala de antes de bajar la coronilla: el cuerpo no cambia
    V[:, 1] -= bot; V *= s
    J = np.array(Pk, float); J[:, 1] -= bot; J *= s
    N = vnormals(V, T)
    from proyecta import fit_uv, COLLAR_TOP, COLLAR_GAP
    Va = pj['Va'].copy(); Va[:, 1] -= bot; Va *= s
    pfit = fit_uv(Va, pj['uv'])
    # la cabeza con textura: UV en la textura de la cabeza; el resto -1 (sin textura)
    UV = o['UV']; head = np.isin(o['P'], o['tex_parts'])   # la cabeza y los ojos: textura de la hoja del rostro
    uvq = np.full((len(V), 2), 65535, np.uint16)
    uvq[head] = np.round(np.clip(UV[head], 0, 1) * 65534).astype(np.uint16)
    # tela: la cabeza la pinta su textura (sin el ruido de pelo y barba encima, que haría bandas en el borde)
    K = o['K'].astype(int).copy()
    K[head] = 0
    eyes = np.isin(o['P'], [p for p in np.unique(o['P']) if (o['K'][o['P'] == p] == 9).all()])
    K[eyes] = 10  # ojos: sin brillo de metal
    # pesos: 4 por vértice, en Uint8 que suman 255
    I = o['I'].astype(np.uint8); W = np.clip(o['W'], 0, None)
    W = W / np.maximum(W.sum(1, keepdims=True), 1e-9)
    Wq = np.floor(W * 255).astype(int)
    r = 255 - Wq.sum(1); Wq[np.arange(len(Wq)), np.argmax(W, 1)] += r
    # la clase de tela es "flat" en el shader (la toma un solo vértice del triángulo): donde un triángulo
    # mezcla dos clases salen dientes de sierra (ruedo, puños, pulsera, cuello). Cada triángulo toma una sola
    # clase (la más común de la malla entre las suyas) y se duplican los vértices del borde.
    Cf = o['C'].copy()
    # manos (sin proyección): el tono de piel de la hoja
    if pj['skin'] is not None:
        hand = (o['K'] == 0) & (pj['a'] < 0.5) & ~head
        Cf[hand] = pj['skin']
        # el cuello (sin proyección) con el mismo tono en que se funde la textura de la cabeza: sin franja en la unión
        if o.get('neck_rgb') is not None:
            Cf[hand & (o['V'][:, 1] > 1.5)] = o['neck_rgb']
    if leather is not None:
        lm = jk & (pj['a'] < 0.5)
        Cf[lm] = leather * np.where(o['K'][lm] == 7, 0.85, 1.0)[:, None]
        print('cuero sin hoja:', int(lm.sum()), 'vértices, color', np.round(leather, 3))
    cnt = np.bincount(K, minlength=16)
    tk = K[T]; mixed = ~((tk[:, 0] == tk[:, 1]) & (tk[:, 1] == tk[:, 2]))
    pick = np.take_along_axis(tk, np.argmax(cnt[tk], 1)[:, None], 1)[:, 0]
    dup = {}; extra = []
    T = T.copy()
    for t in np.nonzero(mixed)[0]:
        kk = pick[t]; src = T[t][K[T[t]] == kk][0]
        for c in range(3):
            v = T[t, c]
            if K[v] == kk: continue
            key = (v, kk)
            if key not in dup:
                dup[key] = len(V) + len(extra); extra.append((v, kk, src))
            T[t, c] = dup[key]
    if extra:
        ev = np.array([e[0] for e in extra]); ek = np.array([e[1] for e in extra]); es = np.array([e[2] for e in extra])
        V = np.concatenate([V, V[ev]]); N = np.concatenate([N, N[ev]]); uvq = np.concatenate([uvq, uvq[ev]])
        pw = np.concatenate([pw, pw[ev]])
        I = np.concatenate([I, I[ev]]); Wq = np.concatenate([Wq, Wq[ev]]); K = np.concatenate([K, ek])
        Cf = np.concatenate([Cf, Cf[es]])
    print('bordes de tela:', int(mixed.sum()), 'triángulos,', len(extra), 'vértices duplicados')
    C = np.round(srgb2lin(Cf) * 255).astype(np.uint8)
    # textura: JPEG a tamaño completo (1024 × 1536)
    tex = Image.fromarray((np.clip(o['tex'], 0, 1) * 255).astype(np.uint8))
    buf = io.BytesIO(); tex.save(buf, 'JPEG', quality=85, optimize=True)
    texuri = 'data:image/jpeg;base64,' + base64.b64encode(buf.getvalue()).decode()
    at = Image.fromarray((np.clip(pj['atlas'], 0, 1) * 255).astype(np.uint8))
    buf2 = io.BytesIO(); at.save(buf2, 'JPEG', quality=84, optimize=True)
    ptexuri = 'data:image/jpeg;base64,' + base64.b64encode(buf2.getvalue()).decode()
    PQ = 16000
    assert np.abs(V).max() * PQ < 32767
    bones = [[nm, int(pa), *[round(float(x), 4) for x in J[i]]] for i, (nm, pa) in enumerate(zip(NAMES, PARENT))]
    # talón y punta de la bota respecto al tobillo (para apoyar los pies)
    fz = J[IDX['footL']]
    bm = (K == 5) & (V[:, 2] < 0) & (V[:, 1] < 0.05)
    heel = [round(float(V[bm, 0].min() - fz[0]), 3), round(float(-fz[1]), 3), 0]
    toe = [round(float(V[bm, 0].max() - fz[0]) + 0.006, 3), round(float(-fz[1]), 3), 0]
    data = dict(n=int(len(V)), pq=PQ, pos=b64(np.round(V * PQ).astype(np.int16)), nrm=b64(np.round(N * 127).astype(np.int8)),
                col=b64(C), uv=b64(uvq), si=b64(I), sw=b64(Wq.astype(np.uint8)), cloth=b64(K.astype(np.uint8)),
                idx=b64(T.astype(np.uint16)), bones=bones, sole=[heel, toe], tex=texuri,
                pw=b64(pw), ptex=ptexuri, pfit=pfit, pclamp=pj['clamp'],
                pose=dict(arm=0.36, leg=0.085, collar=[round((COLLAR_TOP - bot) * s, 4), round(COLLAR_GAP * s, 4)], warp=[[round((a - bot) * s, 4), round((b_ - bot) * s, 4)] for a, b_ in pj['warp']]))
    assert len(V) < 65536
    js = ('// Malla del protagonista, generada por pipeline/human/export.py desde la base humana de MakeHuman (CC0).\n'
          '// No editar a mano: se regenera con `python3 export.py` en pipeline/human (ver su README).\n'
          'export const HERO_BODY = ' + json.dumps(data, separators=(',', ':')) + ';\n')
    open(OUT, 'w').write(js)
    print('triángulos', n0, '->', len(T), 'vértices', len(V), 'escala', round(s, 4), 'suela', heel, toe,
          'archivo', len(js) // 1024, 'KB', 'textura', len(buf.getvalue()) // 1024, 'KB', 'hoja', len(buf2.getvalue()) // 1024, 'KB', at.size)


if __name__ == '__main__':
    main()
