"""La chaqueta bomber como superficie propia (no la piel inflada): el tronco se arma con cortes horizontales
convexos del cuerpo, cuelga recto del pecho y de la espalda, y se abre adelante con bordes rectos; las mangas
son tubos a lo largo del brazo, anchos, con pliegues en el codo y arrugas sobre el puño; ruedo, puños y cuello
de punto. Cada vértice toma los pesos de los huesos de los vértices del cuerpo más cercanos."""
import numpy as np
from scipy.spatial import cKDTree, ConvexHull
from rig import IDX

def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)

def radial(P, cen, phis):
    """radio del contorno convexo de los puntos P (x, z) visto desde cen, en cada ángulo phi (0 = +x)"""
    h = ConvexHull(P); E = P[h.vertices]; E2 = np.roll(E, -1, 0)
    u = np.stack([np.cos(phis), np.sin(phis)], 1)
    best = np.full(len(phis), np.inf)
    for a, b in zip(E, E2):
        e = b - a; w_ = a - cen
        den = u[:, 0] * (-e[1]) - u[:, 1] * (-e[0])
        ok = np.abs(den) > 1e-12; dd = np.where(ok, den, 1)
        t = (w_[0] * (-e[1]) - w_[1] * (-e[0])) / dd
        s = (u[:, 0] * w_[1] - u[:, 1] * w_[0]) / dd
        hit = ok & (t > 0) & (s >= -1e-6) & (s <= 1 + 1e-6)
        best = np.where(hit, np.minimum(best, t), best)
    return best

def grid_tris(rows, cols, closed):
    T = []
    cc = cols if closed else cols - 1
    for i in range(rows - 1):
        for j in range(cc):
            a = i * cols + j; b = i * cols + (j + 1) % cols
            T += [[a, b, b + cols], [a, b + cols, a + cols]]
    return T

def skin_from(Vq, Vb, idx, w, k=6):
    """pesos de los k vértices del cuerpo más cercanos, sumados por hueso, los 4 mayores"""
    tree = cKDTree(Vb)
    d, nn = tree.query(Vq, k)
    I = np.zeros((len(Vq), 4), int); W = np.zeros((len(Vq), 4))
    wd = 1 / (d + 0.004)
    for r in range(len(Vq)):
        acc = {}
        for c in range(k):
            for bi, bw in zip(idx[nn[r, c]], w[nn[r, c]]):
                if bw > 0: acc[bi] = acc.get(bi, 0) + bw * wd[r, c]
        top = sorted(acc.items(), key=lambda x: -x[1])[:4]
        s = sum(v for _, v in top)
        for j, (bi, bw) in enumerate(top): I[r, j] = bi; W[r, j] = bw / s
    return I, W


def make_jacket(V2, idx, w, Pk, body_mask, arm_only, WAIST, PAL, hexrgb):
    Jn = Pk[IDX['neck']]; Jc = Pk[IDX['chest']]
    ybot = WAIST - 0.058
    ytop = Jn[1] + 0.004
    NC = 44  # columnas alrededor (sin contar la abertura)
    # ---------------- tronco ----------------
    tor = body_mask & ~arm_only
    ys = np.arange(ybot, ytop + 1e-6, 0.011)
    zcap = abs(Pk[IDX['armL']][2]) + 0.03; sh_y = Pk[IDX['armL']][1]
    phis_f = np.linspace(-np.pi, np.pi, 361)[:-1]
    R = []; CEN = []
    for y in ys:
        m = (tor | (body_mask & (y > sh_y - 0.06))) & (np.abs(V2[:, 1] - y) < 0.009)
        zc = zcap + 0.06 * smoothstep(sh_y - 0.02, sh_y - 0.12, y)
        m &= np.abs(V2[:, 2]) < zc
        P = V2[m][:, [0, 2]]
        cen = np.array([(P[:, 0].min() + P[:, 0].max()) / 2, 0.0])
        R.append(radial(P, cen, phis_f)); CEN.append(cen)
    R = np.array(R); CEN = np.array(CEN)
    # suave de un corte al siguiente (sin escalones) y entre ángulos vecinos
    from scipy.ndimage import uniform_filter1d
    R = uniform_filter1d(R, 9, axis=0, mode='nearest'); R = uniform_filter1d(R, 9, axis=1, mode='wrap')
    CEN[:, 0] = uniform_filter1d(CEN[:, 0], 7, mode='nearest')
    off = 0.014 + 0.006 * smoothstep(Jc[1] + 0.05, ybot, ys)  # un poco más holgada abajo
    R = R + off[:, None]
    # puntos de cada corte en coordenadas
    X = CEN[:, :1] + R * np.cos(phis_f)[None]; Z = R * np.sin(phis_f)[None]
    # caída: adelante y atrás cuelgan rectos debajo del pecho (columna por columna)
    XD = X.copy()
    for j, ph in enumerate(phis_f):
        c = np.cos(ph)
        if abs(c) < 0.15: continue
        sg = np.sign(c); k = 0.2 if sg > 0 else 0.6
        m_ = -np.inf
        for i in range(len(ys) - 1, -1, -1):
            if ys[i] > Jc[1] + 0.12: m_ = max(m_, X[i, j] * sg); continue
            m_ = max(m_ - k * (ys[min(i + 1, len(ys) - 1)] - ys[i]), X[i, j] * sg)
            XD[i, j] = m_ * sg
    wd = smoothstep(0.15, 0.6, np.abs(np.cos(phis_f)))[None]
    X = X + (XD - X) * wd
    X = uniform_filter1d(X, 7, axis=0, mode='nearest'); X = uniform_filter1d(X, 5, axis=1, mode='wrap')
    # ruedo de punto: ajusta en los últimos 5 cm
    rib = smoothstep(ybot + 0.05, ybot + 0.01, ys)
    X = CEN[:, :1] + (X - CEN[:, :1]) * (1 - 0.035 * rib[:, None]); Z = Z * (1 - 0.035 * rib[:, None])
    # abertura: de cada corte se toman NC puntos entre los dos bordes (donde |z| = gap adelante)
    gap = 0.055 + 0.035 * smoothstep(1.35, WAIST, ys)
    VT = np.zeros((len(ys), NC, 3))
    for i in range(len(ys)):
        front = np.cos(phis_f) > 0
        # ángulo del borde: el primero (desde el frente) con |z| >= gap
        a0 = phis_f[(phis_f > 0) & (Z[i] >= gap[i])].min()
        a1 = phis_f[(phis_f < 0) & (Z[i] <= -gap[i])].max()
        ang = np.linspace(a0, a1 + 2 * np.pi, NC)
        angw = np.where(ang > np.pi, ang - 2 * np.pi, ang)
        xs = np.interp(angw, phis_f, X[i], period=2 * np.pi); zs = np.interp(angw, phis_f, Z[i], period=2 * np.pi)
        zs[0] = gap[i]; zs[-1] = -gap[i]
        VT[i, :, 0] = xs; VT[i, :, 1] = ys[i]; VT[i, :, 2] = zs
    rows = len(ys)
    Vt = VT.reshape(-1, 3); Tt = grid_tris(rows, NC, False)
    col_t = np.tile(hexrgb(PAL['jacket'][0]), (len(Vt), 1)); kind_t = np.full(len(Vt), PAL['jacket'][1], float)
    rr = np.repeat(np.arange(rows), NC); cc = np.tile(np.arange(NC), rows)
    ribm = ys[rr] < ybot + 0.05
    col_t[ribm] = hexrgb(PAL['rib'][0]); kind_t[ribm] = PAL['rib'][1]
    zipm = (cc == 0) | (cc == NC - 1)
    col_t[zipm & ~ribm] = hexrgb('#4d4945')
    # bolsillos de vivo: dos líneas oscuras a la altura de la cintura
    zz = np.abs(Vt[:, 2]) - gap[rr]
    pk = (np.abs(Vt[:, 1] - (WAIST + 0.035 + 0.9 * (zz - 0.04))) < 0.007) & (zz > 0.035) & (zz < 0.08) & (Vt[:, 0] > CEN[rr, 0])
    # canesú y costura central de la espalda, costura del hombro
    back = Vt[:, 0] < CEN[rr, 0] - 0.02
    col_t[back & (np.abs(Vt[:, 1] - (Jc[1] + 0.2)) < 0.004)] *= 0.6
    col_t[back & (np.abs(Vt[:, 2]) < 0.004) & (Vt[:, 1] < Jc[1] + 0.2) & ~ribm] *= 0.6
    col_t[pk] *= 0.55
    # ---------------- cuello alzado (punto) ----------------
    top = VT[-1]
    cen_n = np.array([Jn[0] - 0.005, 0, 0])
    q = top - cen_n; q[:, 1] = 0
    ring2 = top - q * 0.34 + np.array([0, 0.036, 0])
    ring1 = top - q * 0.2 + np.array([0, 0.02, 0])
    Vn = np.concatenate([top, ring1, ring2]); Tn = grid_tris(3, NC, False)
    # ---------------- mangas ----------------
    sleeves = []
    for s_ in 'LR':
        sh = Pk[IDX['arm' + s_]]; el = Pk[IDX['fore' + s_]]; wr = Pk[IDX['hand' + s_]]
        side = np.sign(sh[2])
        start = sh + np.array([0.0, 0.0, side * 0.012])
        cuff_end = wr - 0.055 * (wr - el) / np.linalg.norm(wr - el)
        path = []
        for t in np.linspace(0, 1, 16): path.append(start + (el - start) * t)
        for t in np.linspace(0, 1, 20)[1:]: path.append(el + (cuff_end - el) * t)
        path = np.array(path)
        armm = body_mask & arm_only & (np.sign(V2[:, 2]) == side)
        NS = 22
        rings = []
        Lu = np.linalg.norm(el - start); Lf = np.linalg.norm(cuff_end - el)
        sv = []  # distancia a lo largo de la manga
        for i, p in enumerate(path):
            tng = path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]; tng /= np.linalg.norm(tng)
            a = np.cross(tng, [1.0, 0, 0]); a /= np.linalg.norm(a); b = np.cross(tng, a)
            rel = V2[armm] - p; along = rel @ tng
            near = np.abs(along) < 0.012
            rad = rel[near] - np.outer(along[near], tng)
            rb = np.linalg.norm(rad, axis=1)
            rmax = np.percentile(rb, 85) if len(rb) > 5 else 0.045
            upper = i < 16
            f = (i / 15) if upper else ((i - 15) / 19)
            rmin = (0.053 - 0.005 * f) if upper else (0.047 - 0.005 * f)
            r = max(rmax + 0.008, rmin)
            ss = (i / 15) * Lu if upper else Lu + f * Lf
            sv.append(ss)
            th = np.linspace(0, 2 * np.pi, NS, endpoint=False)
            dirs = np.outer(np.cos(th), a) + np.outer(np.sin(th), b)
            fr = np.clip(dirs @ np.array([1.0, 0, 0]), 0, 1)
            dome = np.sqrt(np.clip(1 - (1 - ss / 0.05) ** 2, 0.06, 1)) if ss < 0.05 else 1.0
            rr_ = np.full(NS, r * dome)
            # pliegues: codo (adelante) y arrugas sobre el puño
            de = ss - Lu
            rr_ += 0.0045 * np.sin(de / 0.03 * 2 * np.pi) * smoothstep(0.11, 0.0, abs(de)) * (0.25 + 0.75 * fr)
            dc = Lu + Lf - ss
            rr_ += 0.004 * np.sin(dc / 0.024 * 2 * np.pi + th) * smoothstep(0.17, 0.11, dc) * smoothstep(0.03, 0.06, dc)
            # puño de punto: ajusta
            rr_ *= 1 - 0.16 * smoothstep(0.05, 0.015, dc)
            rings.append(p + dirs * rr_[:, None])
        rings = np.array(rings)
        Vs = rings.reshape(-1, 3); Ts = grid_tris(len(path), NS, True)
        # tapa de adentro (en el hombro, dentro del tronco)
        c0 = len(Vs); Vs = np.vstack([Vs, path[0]])
        Ts += [[c0, (j + 1) % NS, j] for j in range(NS)]
        cs = np.tile(hexrgb(PAL['jacket'][0]), (len(Vs), 1)); ks = np.full(len(Vs), PAL['jacket'][1], float)
        ssv = np.append(np.repeat(sv, NS), 0)
        cuffm = (Lu + Lf - ssv) < 0.05
        cs[cuffm] = hexrgb(PAL['rib'][0]); ks[cuffm] = PAL['rib'][1]
        chain = [IDX[k + s_] for k in ('clav', 'arm', 'fore', 'hand')]
        armw = (np.isin(idx, chain) * w).sum(1)
        cand = body_mask & (np.sign(V2[:, 2]) == side) & (armw > 0.35)
        sleeves.append((Vs, np.array(Ts), cs, ks, cand))
    # ---------------- juntar y pesos ----------------
    out = []
    Vb = V2[body_mask]; ib = idx[body_mask]; wb = w[body_mask]
    pieces = [(Vt, np.array(Tt), col_t, kind_t, body_mask),
              (Vn, np.array(Tn), np.tile(hexrgb(PAL['rib'][0]), (len(Vn), 1)), np.full(len(Vn), PAL['rib'][1], float), body_mask)] + sleeves
    for (Vp, Tp, Cp, Kp, cm) in pieces:
        I, W = skin_from(Vp, V2[cm], idx[cm], w[cm])
        out.append((Vp, Tp, Cp, Kp, I, W))
    # en el cuello, peso de cuello/pecho; en las mangas, solo huesos del brazo y del pecho
    return out, ybot
