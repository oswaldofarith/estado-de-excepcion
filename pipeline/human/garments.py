"""Piezas propias con bordes limpios, encima del cuerpo: el frente de la camisa dentro de la chaqueta
abierta, la correa con su hebilla y el ruedo del jean sobre la bota."""
import numpy as np
from jacket import radial, grid_tris, skin_from, smoothstep
from rig import IDX
from scipy.ndimage import uniform_filter1d, uniform_filter


def shirt_panel(V2, idx, w, body, Pk, WAIST, gapf, PAL, hexrgb):
    Jn = Pk[IDX['neck']]
    NZ, NY = 25, 30
    zmax = lambda y: gapf(y) + 0.035 - 0.02 * smoothstep(Jn[1] - 0.2, Jn[1] - 0.08, y)
    vv = np.linspace(0, 1, NY); uu = np.linspace(-1, 1, NZ)
    y_bot = WAIST - 0.004
    def y_top(u): return Jn[1] - 0.105 + 0.035 * u ** 2
    P = np.zeros((NY, NZ, 3))
    front = body & (V2[:, 0] > Pk[IDX['chest']][0] - 0.02)
    Vf = V2[front]
    for i, v in enumerate(vv):
        for j, u in enumerate(uu):
            y = y_bot + (y_top(u) - y_bot) * v
            z = u * zmax(y)
            m = (np.abs(Vf[:, 1] - y) < 0.012) & (np.abs(Vf[:, 2] - z) < 0.012)
            x = Vf[m, 0].max() if m.any() else np.nan
            P[i, j] = (x, y, z)
    # huecos: del vecino
    for j in range(NZ):
        col = P[:, j, 0]; ok = ~np.isnan(col)
        P[:, j, 0] = np.interp(np.arange(NY), np.where(ok)[0], col[ok])
    P[:, :, 0] = uniform_filter(P[:, :, 0], (5, 3), mode='nearest') + 0.006
    Vp = P.reshape(-1, 3); Tp = np.array(grid_tris(NY, NZ, False))
    Cp = np.tile(hexrgb(PAL['shirt'][0]), (len(Vp), 1)); Kp = np.full(len(Vp), PAL['shirt'][1], float)
    # botones: puntitos claros en el centro
    vy = np.repeat(vv, NZ); vu = np.tile(uu, NY)
    btn = (np.abs(vu) < 0.05) & (np.abs((vy * 6) % 1 - 0.5) < 0.12) & (vy > 0.08) & (vy < 0.92)
    Cp[btn] = hexrgb('#5a5660')
    I, W = skin_from(Vp, V2[body], idx[body], w[body])
    return (Vp, Tp, Cp, Kp, I, W), y_top


def belt_ring(V2, idx, w, body, is_arm, WAIST, PAL, hexrgb):
    rows = np.array([WAIST - 0.045, WAIST - 0.03, WAIST - 0.015, WAIST + 0.004])
    phis = np.linspace(-np.pi, np.pi, 64, endpoint=False)
    m0 = body & ~is_arm
    RR = []
    mm = m0 & (np.abs(V2[:, 1] - WAIST + 0.02) < 0.03)
    cen = np.array([(V2[mm, 0].min() + V2[mm, 0].max()) / 2, 0.0]); CC = [cen]
    for y in rows:
        m = m0 & (np.abs(V2[:, 1] - y) < 0.008)
        P = V2[m][:, [0, 2]]
        RR.append(radial(P, cen, phis))
    R = np.max(RR[1:], 0)  # la correa es recta (sin seguir la cadera)
    R = uniform_filter1d(R, 5, mode='wrap') + 0.0045
    cen = np.mean(CC, 0)
    V = []
    for y in rows:
        for ph, r in zip(phis, R):
            V.append((cen[0] + r * np.cos(ph), y, r * np.sin(ph)))
    V = np.array(V); T = np.array(grid_tris(len(rows), len(phis), True))
    Cb = np.tile(hexrgb(PAL['belt'][0]), (len(V), 1)); Kb = np.full(len(V), PAL['belt'][1], float)
    # pasadores del jean
    for a in (-0.9, -0.35, 0.35, 0.9, 2.2, -2.2, np.pi):
        k = np.argmin(np.abs(((phis - a + np.pi) % (2 * np.pi)) - np.pi))
        Cb[np.arange(len(rows)) * len(phis) + k] = hexrgb(PAL['pants'][0]) * 0.8
    out = [(V, T, Cb, Kb) + skin_from(V, V2[m0], idx[m0], w[m0])]
    # hebilla: placa con marco
    xf = cen[0] + R[np.argmin(np.abs(phis))] + 0.002
    yc = WAIST - 0.02; hy, hz, dx = 0.02, 0.026, 0.007
    Bx = np.array([[xf, yc - hy, -hz], [xf, yc - hy, hz], [xf, yc + hy, hz], [xf, yc + hy, -hz]])
    Vk = np.vstack([Bx, Bx + [dx, 0, 0]])
    Tk = np.array([[4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]])
    Ck = np.tile(hexrgb(PAL['buckle'][0]), (8, 1)); Kk = np.full(8, PAL['buckle'][1], float)
    out.append((Vk, Tk, Ck, Kk) + skin_from(Vk, V2[m0], idx[m0], w[m0]))
    return out


def jean_cuff(V2, idx, w, body, Pk, s_, hem_y, PAL, hexrgb):
    kn = Pk[IDX['shin' + s_]]; an = Pk[IDX['foot' + s_]]
    side = (V2[:, 2] < 0) if s_ == 'L' else (V2[:, 2] >= 0)
    leg = body & side & (np.abs(V2[:, 1] - hem_y - 0.03) < 0.06)
    ax = (an - kn) / np.linalg.norm(an - kn)
    ys = np.linspace(hem_y, hem_y + 0.055, 7)
    NS = 28; th = np.linspace(0, 2 * np.pi, NS, endpoint=False)
    rings = []
    for i, y in enumerate(ys):
        t = (y - kn[1]) / ax[1]; c = kn + ax * t
        m = leg & (np.abs(V2[:, 1] - y) < 0.006)
        rel = V2[m] - c; rel[:, 1] = 0
        ang = np.arctan2(rel[:, 2], rel[:, 0]); rr = np.linalg.norm(rel, axis=1)
        r = np.zeros(NS)
        for k, a in enumerate(th):
            dd = np.abs((ang - a + np.pi) % (2 * np.pi) - np.pi)
            sel = dd < 0.35
            r[k] = rr[sel].max() if sel.any() else rr.max()
        r = uniform_filter1d(r, 5, mode='wrap')
        extra = 0.0035 * (1 - i / (len(ys) - 1)) + 0.0008
        rings.append(np.stack([c[0] + (r + extra) * np.cos(th), np.full(NS, y), c[2] + (r + extra) * np.sin(th)], 1))
    V = np.concatenate(rings); T = np.array(grid_tris(len(ys), NS, True))
    Cc = np.tile(hexrgb(PAL['pants'][0]), (len(V), 1)); Kc = np.full(len(V), PAL['pants'][1], float)
    Cc[: 2 * NS] *= 0.78  # bastilla
    return (V, T, Cc, Kc) + skin_from(V, V2[leg], idx[leg], w[leg])


COLLAR_POINTS = False  # puntas de tela sobre la chaqueta: en el juego se veían como banderitas negras; la hoja ya las pinta

def shirt_collar(V2, idx, w, body, wneck, Pk, PAL, hexrgb, occ=None):
    """cuello de la camisa: una tira parada alrededor del cuello, abierta adelante, que tapa el borde
    entre la piel y la camisa (que en la malla sigue los triángulos)"""
    Jn = Pk[IDX['neck']]
    near = body & (np.abs(V2[:, 1] - Jn[1]) < 0.09) & (np.abs(V2[:, 2]) < 0.12) & (np.abs(V2[:, 0] - Jn[0]) < 0.12)
    cen = np.array([Jn[0] - 0.005, 0.0])
    phis = np.linspace(-np.pi, np.pi, 72, endpoint=False)
    P = V2[near]; ang = np.arctan2(P[:, 2], P[:, 0] - cen[0])
    bi = ((ang + np.pi) / (2 * np.pi) * len(phis)).astype(int) % len(phis)
    # altura del borde piel/camisa en cada ángulo (donde el peso del cuello cruza 0,5)
    edge = np.full(len(phis), np.nan); wn = wneck[near]
    for k in range(len(phis)):
        m = (bi == k) & (wn > 0.3) & (wn < 0.7)
        if m.sum() >= 2: edge[k] = np.median(P[m, 1])
    ok = ~np.isnan(edge)
    edge = np.interp(np.arange(len(phis)), np.where(ok)[0], edge[ok], period=len(phis))
    edge = uniform_filter1d(edge, 7, mode='wrap')
    front = np.clip(np.cos(phis), 0, 1)
    keep = np.abs(phis) > 0.85  # abierto adelante como la camisa de la hoja: la garganta queda a la vista
    rows = []
    for k, (dy, out) in enumerate(((-0.014, 0.004), (0.006, 0.006), (0.026 - 0.008 * 0, 0.009))):
        y = edge + dy - 0.006 * front * (k == 2)
        R = np.zeros(len(phis))
        for j in range(len(phis)):
            m = (bi == j) & (np.abs(P[:, 1] - y[j]) < 0.008)
            R[j] = np.hypot(P[m, 0] - cen[0], P[m, 2]).max() if m.any() else np.nan
        okr = ~np.isnan(R); R = np.interp(np.arange(len(phis)), np.where(okr)[0], R[okr], period=len(phis))
        R = uniform_filter1d(R, 5, mode='wrap') + out
        rows.append(np.stack([cen[0] + np.cos(phis) * R, y, np.sin(phis) * R], 1))
    # la tira sigue redonda hasta donde se abre
    idxs = np.where(keep)[0]
    order = np.argsort(np.where(phis[idxs] < 0, phis[idxs] + 2 * np.pi, phis[idxs]))  # de la izquierda por atrás a la derecha
    idxs = idxs[order]
    # las puntas de la tira bajan redondeadas hacia el frente (un corte recto parado se veía como un pico)
    m_ = len(idxs)
    for e in range(6):
        k = (1 - e / 6) ** 2
        for jj in (e, m_ - 1 - e):
            rows[2][idxs[jj], 1] -= 0.017 * k; rows[1][idxs[jj], 1] -= 0.007 * k
    Vc = np.concatenate([r[idxs] for r in rows])
    T = []
    for r in range(len(rows) - 1):
        for a in range(m_ - 1):
            i, j = a + r * m_, a + 1 + r * m_
            T += [[i, j, j + m_], [i, j + m_, i + m_]]
    T = np.array(T)
    # las puntas del cuello, como en la hoja: desde cada extremo de la tira bajan hacia afuera, echadas sobre la
    # chaqueta (tapan el borde de la camisa y el final de la tira, que se veían como picos)
    occ = V2[body] if occ is None else np.concatenate([V2[body], occ])
    nT = len(Vc); VL = []; TL = []
    for jend in ((0, m_ - 1) if COLLAR_POINTS else ()):
        A = rows[2][idxs[jend]]; sg = np.sign(A[2])
        O = A + np.array([0, -0.004, sg * 0.042]); Cp = A + np.array([0, -0.088, sg * 0.03])
        nS = 7; pts = []; ij = {}
        for a in range(nS + 1):
            for b in range(nS + 1 - a):
                ij[a, b] = len(pts); pts.append(A + (O - A) * a / nS + (Cp - A) * b / nS)
        pts = np.array(pts)
        # se apoya sobre lo que tenga delante (cuerpo o chaqueta)
        for i, p in enumerate(pts):
            dd = np.hypot(occ[:, 1] - p[1], occ[:, 2] - p[2]); m = dd < 0.014
            pts[i, 0] = (occ[m, 0].max() if m.any() else p[0]) + 0.008
        for _ in range(6):  # sin abolladuras
            sm = pts[:, 0].copy()
            for (a, b), i in ij.items():
                nb = [ij[q] for q in ((a + 1, b), (a - 1, b), (a, b + 1), (a, b - 1), (a + 1, b - 1), (a - 1, b + 1)) if q in ij]
                sm[i] = max(pts[i, 0], np.mean(pts[nb, 0]))
            pts[:, 0] = sm
        tl = []
        for (a, b), i in ij.items():
            if (a + 1, b) in ij and (a, b + 1) in ij: tl.append([i, ij[a + 1, b], ij[a, b + 1]])
            if (a + 1, b) in ij and (a + 1, b - 1) in ij and b > 0: tl.append([i, ij[a + 1, b - 1], ij[a + 1, b]])
        TL.append(np.array(tl) + nT + sum(len(x) for x in VL)); VL.append(pts)
    Vc = np.concatenate([Vc] + VL); T = np.concatenate([T] + TL)
    Cc = np.tile(hexrgb(PAL['shirt'][0]), (len(Vc), 1)); Kc = np.full(len(Vc), PAL['shirt'][1], float)
    I, W = skin_from(Vc, V2[body], idx[body], w[body])
    return (Vc, T, Cc, Kc, I, W)
