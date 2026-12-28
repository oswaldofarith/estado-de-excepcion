"""Junta el cuerpo vestido en una sola malla: cuerpo (con jean, botas, camisa, pelo y barba), chaqueta con
cuello, ruedo y puños de punto, cierre, correa con hebilla, cadena, reloj, pulsera y ojos.
Devuelve vértices, triángulos, color, tipo de tela y pesos (4 huesos por vértice)."""
import numpy as np
from build import build, PAL, hexrgb, smooth_field, smoothstep, normals, adjacency, tris_of
from headtex import bake, in_box, remap
WHITE_UV = np.array([0.997, 0.002])  # rincón blanco de la textura: color de vértice tal cual
from rig import IDX
from jacket import make_jacket
from garments import shirt_panel, belt_ring, jean_cuff, shirt_collar


def boundary_edges(T):
    e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]])
    k = np.sort(e, 1)
    u, inv, cnt = np.unique(k, axis=0, return_inverse=True, return_counts=True)
    return e[cnt[inv.ravel()] == 1]  # con su orientación original

def grid(nr, nc, closed=True):
    T = []
    for r in range(nr - 1):
        for c in range(nc if closed else nc - 1):
            a_, b_ = r * nc + c, r * nc + (c + 1) % nc
            T += [[a_, b_, b_ + nc], [a_, b_ + nc, a_ + nc]]
    return T

def sphere(c, r, nu=18, nv=12):
    V = []
    for i in range(nv + 1):
        th = np.pi * i / nv
        for j in range(nu):
            ph = 2 * np.pi * j / nu
            V.append(c + r * np.array([np.sin(th) * np.cos(ph), np.cos(th), np.sin(th) * np.sin(ph)]))
    return np.array(V), np.array(grid(nv + 1, nu))

def tube(P, r, k):
    """tubo de radio r a lo largo de la polilínea P, con k lados"""
    P = np.asarray(P, float); V = []
    for i in range(len(P)):
        t = P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]; t /= np.linalg.norm(t)
        a_ = np.cross(t, [0, 1, 0]) if abs(t[1]) < 0.9 else np.cross(t, [1, 0, 0]); a_ /= np.linalg.norm(a_)
        b_ = np.cross(t, a_)
        for j in range(k):
            ang = 2 * np.pi * j / k
            V.append(P[i] + r * (np.cos(ang) * a_ + np.sin(ang) * b_))
    return np.array(V), np.array(grid(len(P), k))

def shoe(Pk, s_, SOLE_Y):
    """bota de cordones, de caña normal: puntera redonda y alta, suela gruesa con taco; rígida al pie y a la punta"""
    an = Pk[IDX['foot' + s_]]; to = Pk[IDX['toe' + s_]]
    fw = to - an; fw[1] = 0; fw /= np.linalg.norm(fw)
    sd = np.cross([0.0, 1.0, 0.0], fw)  # hacia un costado
    base = np.array([an[0], SOLE_Y, an[2]]) - 0.006 * fw
    u_toe = (to - base) @ fw
    sole_t = 0.03
    # perfil a lo largo del pie: semiancho a(u) y alto h(u) sobre la suela
    # botas de trabajo robustas, como la hoja: 20 % más anchas que un pie y con la puntera alta
    BL, BW, BH = 1.0, 1.2, 1.06   # (más largas no caben paradas en un escalón de 30 cm)
    us0 = np.concatenate([np.linspace(-0.088, 0.2, 30), 0.2 + 0.024 * np.sin(np.linspace(0, 1, 7)[1:] * np.pi / 2)])
    cap = np.clip((us0 - 0.2) / 0.024, 0, 1)
    a = BW * np.interp(us0, [-0.088, -0.06, 0.04, 0.13, 0.2], [0.04, 0.046, 0.052, 0.056, 0.05]) * np.sqrt(1 - cap ** 2 * 0.96)
    h = BH * np.interp(us0, [-0.088, -0.05, 0.0, 0.06, 0.12, 0.2], [0.105, 0.115, 0.118, 0.1, 0.075, 0.07]) * np.sqrt(1 - cap ** 2 * 0.85)
    us = us0 * BL
    ns = 26; th = np.linspace(0, 2 * np.pi, ns, endpoint=False)
    cz, sy = np.cos(th), np.sin(th)
    def section(u, aa, hh, y0, bottom):
        z = aa * np.sign(cz) * np.abs(cz) ** 0.55
        yy = np.where(sy > 0, hh * np.abs(sy) ** 0.7, -bottom * np.abs(sy) ** 2)
        return base + u * fw + np.outer(z, sd) + np.outer(y0 + yy, [0, 1, 0])
    Vu = np.concatenate([section(u, aa, hh, sole_t, 0.004) for u, aa, hh in zip(us, a, h)])
    Tu = grid(len(us), ns, True)
    # tapas: talón y punta
    c0 = len(Vu); Vu = np.concatenate([Vu, [base + us[0] * fw + [0, sole_t + 0.05, 0], base + us[-1] * fw + [0, sole_t + 0.03, 0]]])
    for j in range(ns):
        Tu += [[c0, (j + 1) % ns, j], [c0 + 1, (len(us) - 1) * ns + j, (len(us) - 1) * ns + (j + 1) % ns]]
    Tu = np.array(Tu)
    uu = (Vu - base) @ fw; zz = (Vu - base) @ sd; yv = Vu[:, 1] - SOLE_Y
    Cu = np.tile(hexrgb(PAL['boots'][0]), (len(Vu), 1))
    Cu *= (0.92 + 0.1 * smoothstep(0.05, 0.2, yv))[:, None]
    seam = (np.abs(uu - 0.125 - 0.25 * np.abs(zz)) < 0.004) & (yv > sole_t + 0.01)
    Cu[seam] *= 0.6
    welt = (yv < sole_t + 0.008)
    Cu[welt] = hexrgb('#251a12')
    lace = (zz ** 2 < 0.016 ** 2) & (uu > -0.02) & (uu < 0.11) & (yv > sole_t + 0.05)
    stripe = (np.sin((uu + 0.3 * yv) / 0.009 * np.pi) > 0.2)
    Cu[lace & stripe] = hexrgb('#6b5341')
    Ku = np.full(len(Vu), PAL['boots'][1])
    # suela gruesa: contorno un poco más ancho, del suelo a la bota, con dibujo
    a2 = a + 0.006; ns2 = 26
    rings = []
    for k_, y0 in enumerate((0.0, 0.004, sole_t - 0.004, sole_t + 0.002)):
        for u, aa in zip(us, a2 if k_ < 3 else a + 0.002):
            z = aa * np.sign(cz) * np.abs(cz) ** 0.4
            pts = base + u * fw + np.outer(z, sd) + np.outer(np.full(ns2, y0), [0, 1, 0])
            rings.append(pts[sy <= 0.05] if False else pts)
    Vs = np.concatenate(rings)
    nU = len(us)
    Ts = []
    # bordes de la suela: cada anillo (por altura) recorre el contorno: lado 1 de talón a punta, lado 2 de vuelta
    order = []
    for j in range(ns2):
        order.append(j)
    # superficie lateral: para cada altura k, cerramos el contorno uniendo los puntos extremos (j con |cz| máximo)
    side_idx = [0, ns2 // 2]  # z>0 y z<0
    outline = []
    for jj in side_idx:
        outline.append([i * ns2 + jj for i in range(nU)])
    loop = outline[0] + outline[1][::-1]
    Vl = []
    for k_ in range(4):
        Vl.append(Vs[[k_ * nU * ns2 + i for i in loop]])
    Vl = np.concatenate(Vl); nl = len(loop)
    Ts = grid(4, nl, True)
    # piso y tapa de la suela (abanico desde la línea central)
    c1 = len(Vl)
    mid0 = base + np.outer(us, fw); mid1 = mid0 + [0, sole_t + 0.002, 0]
    Vl = np.concatenate([Vl, mid0, mid1])
    for i in range(nU - 1):
        for (ri, mo) in ((0, c1), (3, c1 + nU)):
            a1, a2_ = ri * nl + i, ri * nl + i + 1
            b1, b2 = ri * nl + nl - 1 - i, ri * nl + nl - 2 - i
            Ts += [[mo + i, a2_, a1], [mo + i, mo + i + 1, a2_], [mo + i, b1, b2], [mo + i, b2, mo + i + 1]]
    Ts = np.array(Ts)
    Cs = np.tile(hexrgb(PAL['sole'][0]), (len(Vl), 1))
    ul = (Vl - base) @ fw
    lug = (Vl[:, 1] - SOLE_Y < 0.006) | (np.sin(ul / 0.012 * np.pi) > 0.6) & (Vl[:, 1] - SOLE_Y < 0.016)
    Cs[lug] *= 0.65
    Ks = np.full(len(Vl), PAL['sole'][1])
    def skin(P):
        u = (P - base) @ fw
        wt = smoothstep(u_toe - 0.03, u_toe + 0.02, u)
        I = np.tile([IDX['foot' + s_], IDX['toe' + s_], 0, 0], (len(P), 1))
        W = np.stack([1 - wt, wt, 0 * wt, 0 * wt], 1)
        return I, W
    Iu, Wu = skin(Vu); Is, Ws = skin(Vl)
    return [(Vu, Tu, Cu, Ku, Iu, Wu), (Vl, Ts, Cs, Ks, Is, Ws)]

def hull_push(P, cen):
    """empuja hacia afuera, hasta el contorno convexo del corte, los puntos (x, z) que quedan adentro"""
    from scipy.spatial import ConvexHull
    if len(P) < 4: return P
    h = ConvexHull(P); E = P[h.vertices]; E2 = np.roll(E, -1, 0)
    d = P - cen; L_ = np.linalg.norm(d, axis=1) + 1e-9; u = d / L_[:, None]
    best = np.full(len(P), np.inf)
    for a, b_ in zip(E, E2):
        e = b_ - a; den = u[:, 0] * (-e[1]) - u[:, 1] * (-e[0])
        ok = np.abs(den) > 1e-9
        w_ = a - cen
        t = (w_[0] * (-e[1]) - w_[1] * (-e[0])) / np.where(ok, den, 1)
        s_ = (u[:, 0] * w_[1] - u[:, 1] * w_[0]) / np.where(ok, den, 1)
        hit = ok & (t > 0) & (s_ >= -1e-6) & (s_ <= 1 + 1e-6)
        best = np.where(hit, np.minimum(best, t), best)
    best = np.where(np.isfinite(best), best, L_)
    return cen + u * np.maximum(L_, best)[:, None]

FH_Y0, FH_Y1, FH_BACK = 1.835, 1.915, 0.024   # frente: desde dónde, hasta dónde y cuánto se echa atrás
CHEEK_Y, CHEEK_OUT = 1.742, 0.010   # mejillas: altura y cuánto salen
TEMPLE_IN, TEMPLE_PHI = 0.010, 58.0   # sien: cuánto entra y a qué ángulo de la cabeza (0 = de frente)
CHIN_FWD, CHIN_NARROW = 0.006, 0.22   # barbilla: cuánto avanza y cuánto se angosta
OVAL_Y, OVAL_FH_K, OVAL_NARROW, OVAL_JAW, OVAL_ROUND = 1.83, 0.86, 0.07, 0.05, 0.7   # cara ovalada: desde dónde se acorta la frente, cuánto, angostar sien y mandíbula, redondear las esquinas de la frente
CHIN_DOWN, CHIN_POINT = 0.014, 0.28   # barbilla: cuánto más baja la punta y cuánto se afila
HONEY = (0.40, 0.25, 0.09)   # color miel de los ojos
EDGE_FADE = 0.022              # metros: franja de la cabeza que se funde con el tono del cuello del cuerpo
KNIT_TOL = 0.006               # metros: qué tan cerca del borde de arriba de la chaqueta nace el cuello de punto
IRIS_R = 0.44                 # radio del iris, en radios del ojo
IRIS_OUT = {'l': 0.08, 'r': 0.17}   # cuánto se corre el iris hacia la oreja, en radios del ojo: los párpados de
                              # MakeHuman no son simétricos, medido en una vista de frente exacta

def shell_jacket(d, Pk, WAIST, n):
    """chaqueta como cáscara de la malla del cuerpo: tronco y mangas son una sola superficie, sin escalón en el
    hombro. Los bordes (ruedo, abertura, cuello, puños) se recortan sobre curvas limpias."""
    from build import smooth_pos
    V = d['V']; Tb = d['Tb']; is_arm = d['is_arm']; torso = d['torso']
    Jn = Pk[IDX['neck']]; Jc = Pk[IDX['chest']]
    ybot = WAIST - 0.08
    gap = lambda y: 0.055 + 0.035 * smoothstep(1.35, WAIST, y)
    neck_y = lambda P: Jn[1] + 0.012 - 0.03 * smoothstep(0.0, 0.08, P[:, 0] - Jn[0])
    def along(P, s_):
        e = Pk[IDX['fore' + s_]]; h = Pk[IDX['hand' + s_]]; dd = (h - e) / np.linalg.norm(h - e)
        return (P - h) @ dd
    aw = np.where(V[:, 2] < 0, along(V, 'L'), along(V, 'R'))
    y = V[:, 1]
    cand = (torso | is_arm | ((y > ybot - 0.05) & (y < WAIST + 0.06) & (d['w_head'] < 0.1))) & (y > ybot - 0.05)
    cand &= ~(is_arm & (aw > -0.01)) & (y < Jn[1] + 0.06)
    Tc = Tb[cand[Tb].all(1)]
    P = V.copy()
    op = (P[:, 0] > 0) & (np.abs(P[:, 2]) < gap(P[:, 1])) & (P[:, 1] < neck_y(P) + 0.03)
    outside = (y < ybot) | op | (P[:, 1] > neck_y(P)) | (is_arm & (aw > -0.055))
    keep = ~outside[Tc].all(1)
    so = outside[Tc].sum(1)
    keep &= (so <= 1) | ((so == 2) & ~op[Tc].any(1))
    Tj = Tc[keep]
    # triángulos sueltos en el borde (dos lados al aire): al llevar el borde a su curva quedaban como dientes que
    # cruzaban la abertura junto al cuello; se quitan hasta que el borde queda parejo
    for _ in range(4):
        e_ = np.sort(np.concatenate([Tj[:, [0, 1]], Tj[:, [1, 2]], Tj[:, [2, 0]]]), 1)
        _, inv_, cnt_ = np.unique(e_, axis=0, return_inverse=True, return_counts=True)
        nb_ = (cnt_[inv_.ravel()] == 1).reshape(3, -1).sum(0)
        if not (nb_ >= 2).any(): break
        Tj = Tj[nb_ < 2]
    used = np.unique(Tj)
    # todos los vértices del borde, sobre su curva (así el borde queda liso, sin dientes)
    bnd = boundary_edges(Tj); bv = np.zeros(n, bool); bv[bnd.ravel()] = True
    b_ = np.where(bv)[0]
    near_op = (P[b_, 0] > 0) & (np.abs(P[b_, 2]) < gap(P[b_, 1]) + 0.035) & (P[b_, 1] < neck_y(P[b_]) + 0.01) & ~is_arm[b_]
    lo = b_[~is_arm[b_] & (P[b_, 1] < ybot + 0.035) & ~near_op | (P[b_, 1] < ybot)]
    P[lo, 1] = ybot
    hi = b_[~is_arm[b_] & (P[b_, 1] > neck_y(P[b_]) - 0.04) & ~near_op]
    P[hi, 1] = neck_y(P[hi])
    oo = b_[near_op]
    P[oo, 2] = np.sign(P[oo, 2] + 1e-9) * gap(P[oo, 1])
    P[oo, 1] = np.clip(P[oo, 1], ybot, neck_y(P[oo]))
    for s_, sg in (('L', -1), ('R', 1)):
        c = b_[is_arm[b_] & (aw[b_] > -0.09) & (np.sign(P[b_, 2]) == sg)]
        e = Pk[IDX['fore' + s_]]; h = Pk[IDX['hand' + s_]]; dd = (h - e) / np.linalg.norm(h - e)
        P[c] -= np.outer(along(P[c], s_) + 0.055, dd)
    L = adjacency(Tj, n)
    mm = np.zeros(n); mm[used] = 1; mm[bv] = 0
    tor = ~is_arm & (P[:, 1] > WAIST + 0.03)
    Ps = smooth_pos(L, P, mm * tor, 40, 0.5)  # el tronco sin pezones ni omóplatos
    P = np.where(tor[:, None], Ps, P)
    N = normals(P, Tj)
    jo = np.zeros(n); jo[used] = np.where(is_arm[used], 0.016, 0.024)
    jo = smooth_field(L, jo, 3); jo[used] = np.maximum(jo[used], 0.012)
    VJ = P + N * jo[:, None]
    m = np.zeros(n); m[used] = 1; m[bv] = 0.0
    VJ = smooth_pos(L, VJ, m, 30, 0.5)
    # el suavizado encoge: nunca más adentro que un mínimo sobre el cuerpo (y holgada sobre el cinturón)
    need = np.where(is_arm, 0.013, np.where(P[:, 1] < WAIST + 0.03, 0.026, 0.014))
    offn = ((VJ - P) * N).sum(1)
    VJ = VJ + N * np.clip(need - offn, 0, None)[:, None]
    VJ = smooth_pos(L, VJ, m, 6, 0.5)
    VJ = drape_jacket(VJ, used, is_arm, Pk, ybot)
    # cazadora: el tronco cae recto desde el pecho (sin cintura), como una caja con el ruedo ceñido
    tv_ = used[~is_arm[used] & (VJ[used, 1] > ybot - 0.01) & (VJ[used, 1] < Jc[1] + 0.06)]
    cx = np.median(VJ[tv_, 0])
    ang = np.arctan2(VJ[tv_, 2], VJ[tv_, 0] - cx); rr = np.hypot(VJ[tv_, 2], VJ[tv_, 0] - cx)
    nb = 48; bi = ((ang + np.pi) / (2 * np.pi) * nb).astype(int) % nb
    env = np.zeros(nb); np.maximum.at(env, bi, rr)
    env = np.maximum(env, np.roll(env, 1) * 0.985); env = np.maximum(env, np.roll(env, -1) * 0.985)
    env = (np.roll(env, 1) + 2 * env + np.roll(env, -1)) / 4
    fy = smoothstep(Jc[1] + 0.06, Jc[1] - 0.02, VJ[tv_, 1])
    sid = np.abs(np.sin(ang)) ** 2 * smoothstep(Jc[1] - 0.02, ybot + 0.06, VJ[tv_, 1])
    tgt = np.maximum(rr, env[bi] * (0.97 + 0.06 * sid))
    rn = rr + (tgt - rr) * fy * 0.9
    VJ[tv_, 0] = cx + np.cos(ang) * rn; VJ[tv_, 2] = np.sin(ang) * rn
    mt = m.copy(); mt[is_arm] *= 0.3
    VJ = smooth_pos(L, VJ, mt, 12, 0.5)
    # bordes otra vez sobre sus curvas
    VJ[lo, 1] = ybot
    VJ[hi, 1] = neck_y(VJ[hi])
    VJ[oo, 2] = np.sign(VJ[oo, 2] + 1e-9) * gap(VJ[oo, 1])
    VJ = fit_hoja(VJ, used, is_arm, Pk, ybot, gap, V, d['idx'], d['w'])
    # ruedo y puños de punto, un poco ceñidos
    rib_h = used[~is_arm[used] & (VJ[used, 1] < ybot + 0.05)]
    cxz = np.array([VJ[used, 0].mean(), VJ[used, 2].mean()])
    k = 1 - 0.035 * smoothstep(ybot + 0.05, ybot, VJ[rib_h, 1])
    VJ[rib_h, 0] = cxz[0] + (VJ[rib_h, 0] - cxz[0]) * k; VJ[rib_h, 2] = cxz[1] + (VJ[rib_h, 2] - cxz[1]) * k
    awJ = np.where(VJ[:, 2] < 0, along(VJ, 'L'), along(VJ, 'R'))
    rib_c = used[is_arm[used] & (awJ[used] > -0.11)]
    for s_, sg in (('L', -1), ('R', 1)):
        c = rib_c[np.sign(VJ[rib_c, 2]) == sg]
        e = Pk[IDX['fore' + s_]]; h = Pk[IDX['hand' + s_]]; dd = (h - e) / np.linalg.norm(h - e)
        rel = VJ[c] - h; ax = np.outer(rel @ dd, dd); kk = 1 - 0.14 * smoothstep(-0.11, -0.06, awJ[c])
        VJ[c] = h + ax + (rel - ax) * kk[:, None]
    Cj = np.tile(hexrgb(PAL['jacket'][0]), (n, 1)); Kj = np.full(n, PAL['jacket'][1])
    Cj[rib_h] = hexrgb(PAL['rib'][0]); Kj[rib_h] = PAL['rib'][1]
    Cj[rib_c] = hexrgb(PAL['rib'][0]); Kj[rib_c] = PAL['rib'][1]
    # cremallera en los dos bordes de la abertura
    zp = used[(VJ[used, 0] > 0) & (np.abs(np.abs(VJ[used, 2]) - gap(VJ[used, 1])) < 0.011) & (VJ[used, 1] < neck_y(VJ[used]) - 0.005)]
    Cj[zp] = hexrgb('#4d4945'); Kj[zp] = 9
    # bolsillos de vivo, canesú y costura central de la espalda
    zz = np.abs(VJ[:, 2]) - gap(VJ[:, 1])
    pk = (np.abs(VJ[:, 1] - (WAIST + 0.035 + 0.9 * (zz - 0.04))) < 0.006) & (zz > 0.035) & (zz < 0.08) & (VJ[:, 0] > 0.0) & ~is_arm
    back = (VJ[:, 0] < Jc[0] - 0.04) & ~is_arm
    Cj[back & (np.abs(VJ[:, 1] - (Jc[1] + 0.17)) < 0.0045)] *= 0.55
    Cj[back & (np.abs(VJ[:, 2]) < 0.0045) & (VJ[:, 1] < Jc[1] + 0.17) & (VJ[:, 1] > ybot + 0.05)] *= 0.55
    Cj[pk] *= 0.5
    parts = [(VJ, Tj, Cj, Kj, d['idx'], d['w'])]
    # cuello de punto: dos anillos que suben desde el borde de arriba, un poco hacia adentro
    # (solo el borde de arriba de verdad: con margen ancho entraban tramos de la abertura junto al cuello, y el
    # cuello de punto bajaba de ellos como picos finos a los lados del cuello)
    top = bnd[(VJ[bnd[:, 0], 1] > neck_y(VJ[bnd[:, 0]]) - KNIT_TOL) & (VJ[bnd[:, 1], 1] > neck_y(VJ[bnd[:, 1]]) - KNIT_TOL)]
    # sin los tramos del borde de la abertura (de canto, salían como dientes hacia arriba)
    dy_ = np.abs(VJ[top[:, 0], 1] - VJ[top[:, 1], 1]); dh_ = np.hypot(*(VJ[top[:, 0]][:, [0, 2]] - VJ[top[:, 1]][:, [0, 2]]).T)
    top = top[dy_ < 0.8 * dh_ + 1e-4]
    tv = np.unique(top); mp = {v: i for i, v in enumerate(tv)}
    axis = np.array([Jn[0] - 0.01, 0, 0])
    q = VJ[tv] - axis; q[:, 1] = 0
    r1 = VJ[tv] - q * 0.1 + np.array([0, 0.02, 0]); r2 = VJ[tv] - q * 0.16 + np.array([0, 0.038, 0])
    Vn = np.concatenate([VJ[tv], r1, r2]); m_ = len(tv)
    Tn = []
    for a_, b_ in top:
        i, j = mp[a_], mp[b_]
        for r in range(2):
            Tn += [[i + r * m_, j + r * m_, j + (r + 1) * m_], [i + r * m_, j + (r + 1) * m_, i + (r + 1) * m_]]
    Cn = np.tile(hexrgb(PAL['rib'][0]), (len(Vn), 1)); Kn = np.full(len(Vn), PAL['rib'][1])
    In = np.tile(d['idx'][tv], (3, 1)); Wn = np.tile(d['w'][tv], (3, 1))
    parts.append((Vn, np.array(Tn), Cn, Kn, In, Wn))
    shell_jacket.used = used
    return parts, ybot

def perfil_hoja():
    import json, os
    p = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'hoja_perfil.json')
    return json.load(open(p))

def fit_hoja(VJ, used, is_arm, Pk, ybot, gap, Vb, idx, w, ANG=0.36):
    """la chaqueta con el contorno de la hoja. Se pone en la pose de la hoja (brazos abiertos), ahí cada corte
    del tronco toma el ancho (de frente) y el fondo (de lado) de la hoja, y las mangas el grosor de la hoja;
    después vuelve a la pose de armado. La hoja es una cazadora maciza: tronco recto, casi tan ancho abajo como
    en el pecho, mangas holgadas. La abertura del frente queda donde estaba."""
    pr = perfil_hoja(); st = pr['paso']
    Htop = Vb[:, 1].max(); kk = Htop / pr['altura']
    VJ = VJ.copy(); n = len(VJ)
    # pose de la hoja: cada vértice gira con el peso de su brazo alrededor del hombro
    M = np.tile(np.eye(3), (n, 1, 1)); tv = np.zeros((n, 3)); wa = {}
    for s_, sg in (('L', 1), ('R', -1)):
        S = Pk[IDX['arm' + s_]]; a = sg * ANG
        R = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
        wa[s_] = sum((idx == IDX[k + s_]) * w for k in ('arm', 'fore', 'hand', 'fing', 'fing2', 'thumb')).sum(1)
        M += wa[s_][:, None, None] * (R - np.eye(3)); tv += wa[s_][:, None] * (S - R @ S)
    PA = np.einsum('nij,nj->ni', M, VJ) + tv
    warm = wa['L'] + wa['R']
    # centro de la cadera de lado (la hoja también se centra ahí)
    hb = (np.abs(Vb[:, 1] - 0.97 * kk) < 0.01) & ~is_arm
    xc0 = (Vb[hb, 0].min() + Vb[hb, 0].max()) / 2
    def row(view, y):
        i = int(round(y / kk / st)); return pr[view][min(max(i, 0), len(pr[view]) - 1)]
    def front_torso(y):
        for a, b in row('front', y):
            if a <= 0 <= b: return np.array([a, b]) * kk
        return None
    def side_run(y):
        rs = row('side', y)
        return np.array([rs[0][0], rs[-1][1]]) * kk + xc0 if rs else None
    # ---- tronco ----
    t = used[warm[used] < 0.5]
    Jsh = Pk[IDX['armL']][1]
    ys = np.arange(ybot - 0.02, Jsh + 0.12, 0.01)
    sz = np.ones(len(ys)); ok = np.zeros(len(ys), bool); A = np.ones(len(ys)); B = np.zeros(len(ys)); hzs = np.full(len(ys), 0.2)
    for i, y0 in enumerate(ys):
        m = t[np.abs(PA[t, 1] - y0) < 0.012]
        if len(m) < 8: continue
        hz = np.abs(PA[m, 2]).max(); hzs[i] = hz; x0, x1 = PA[m, 0].min(), PA[m, 0].max()
        f = front_torso(y0); s = side_run(y0)
        if f is not None and (f[1] - f[0]) / 2 < 0.27 * kk:
            sz[i] = ((f[1] - f[0]) / 2) / hz; ok[i] = True
        if s is not None:
            a = (s[1] - s[0]) / max(x1 - x0, 1e-3); b = s[0] - a * x0
            wt = 1 - smoothstep(Jsh, Jsh + 0.1, y0)
            A[i] = 1 + (a - 1) * wt; B[i] = b * wt
    # arriba de la axila la vista de frente junta tronco y brazos: el tronco sigue tan ancho como abajo y se
    # junta con el hombro
    ok &= ys < Jsh - 0.12
    last = np.where(ok)[0].max(); tl = sz[last] * hzs[last]
    for i in range(last + 1, len(ys)):
        g_ = smoothstep(Jsh - 0.04, Jsh + 0.06, ys[i])
        sz[i] = max(1.0, tl / hzs[i]) * (1 - g_) + g_
    sm = lambda f: np.convolve(np.pad(f, 3, mode='edge'), np.ones(7) / 7, 'valid')
    sz, A, B = sm(sz), sm(A), sm(B)
    def torso_map(P):
        y = P[:, 1]; s_ = np.interp(y, ys, sz); a_ = np.interp(y, ys, A); b_ = np.interp(y, ys, B); hz = np.interp(y, ys, hzs)
        Q = P.copy(); az = np.abs(P[:, 2]); g = gap(y)
        back = az * s_
        front = g + (az - g) * (hz * s_ - g) / np.maximum(hz - g, 1e-3)
        wf = smoothstep(-0.02, 0.04, P[:, 0] - xc0) * (az >= g - 1e-4)
        Q[:, 2] = np.sign(P[:, 2]) * (back + (front - back) * wf)
        Q[:, 0] = a_ * P[:, 0] + b_
        return Q
    DA = np.zeros_like(VJ)
    DA[used] = torso_map(PA[used]) - PA[used]
    # ---- mangas: grosor de la hoja (vista de frente, perpendicular al brazo) ----
    for s_, sg in (('L', -1), ('R', 1)):
        a = used[(wa[s_][used] > 0.5)]
        Sp = PA[a]
        sh = Pk[IDX['arm' + s_]]; el = Pk[IDX['fore' + s_]]; wr = Pk[IDX['hand' + s_]]
        Rm = np.array([[1, 0, 0], [0, np.cos(-sg * ANG), -np.sin(-sg * ANG)], [0, np.sin(-sg * ANG), np.cos(-sg * ANG)]])
        elA = sh + Rm @ (el - sh); wrA = sh + Rm @ (wr - sh)
        ax = wrA - sh; Lg = np.linalg.norm(ax); ax /= Lg
        rel = Sp - sh; tt = rel @ ax; rad = rel - np.outer(tt, ax); r = np.linalg.norm(rad, axis=1) + 1e-9
        bins = np.arange(0.0, Lg + 0.02, 0.02); fac = np.ones(len(bins)); okb = np.zeros(len(bins), bool)
        for i, b0 in enumerate(bins):
            m = np.abs(tt - b0) < 0.015
            if m.sum() < 5 or b0 < 0.1 or b0 > Lg - 0.07: continue
            yb = (sh + ax * b0)[1]; rs = row('front', yb)
            if len(rs) < 3: continue
            run = np.array(rs[0] if sg < 0 else rs[-1]) * kk
            rt = (run[1] - run[0]) / 2 * np.cos(ANG)
            fac[i] = np.clip(rt / np.median(r[m]), 0.9, 1.6); okb[i] = True
        if okb.any():
            fi = np.interp(bins, bins[okb], fac[okb])
            fi = np.where(bins < bins[okb][0], 1 + (fi - 1) * smoothstep(0.0, bins[okb][0], bins), fi)
            fi = sm(fi)
            f_ = np.interp(tt, bins, fi)
            Q = sh + np.outer(tt, ax) + rad * f_[:, None]
            bl = smoothstep(0.5, 0.85, wa[s_][a])[:, None]
            DA[a] = (1 - bl) * DA[a] + bl * (Q - Sp)
    # de vuelta a la pose de armado
    D = np.linalg.solve(M[used], DA[used][:, :, None])[:, :, 0]
    VJ[used] += D
    return VJ

def drape_jacket(VJ, jv, is_arm, Pk, ybot):
    """la chaqueta con volumen propio: cuelga recta del pecho y de la espalda (sin marcar pectorales ni
    barriga), cada corte del tronco es convexo, mangas anchas con pliegues en el codo y arrugas sobre el puño"""
    VJ = VJ.copy()
    t = jv[~is_arm[jv]]
    ytop = Pk[IDX['chest']][1] + 0.17
    for it in range(2):
        # 1) cortes horizontales convexos
        for y0 in np.arange(ybot - 0.01, ytop, 0.012):
            m = t[(VJ[t, 1] >= y0) & (VJ[t, 1] < y0 + 0.012)]
            if len(m) < 6: continue
            P = VJ[m][:, [0, 2]]; cen = np.array([P[:, 0].mean(), 0.0])
            VJ[m, 0], VJ[m, 2] = hull_push(P, cen).T
        # 2) caída: adelante y atrás no se meten hacia el cuerpo debajo del pecho
        for sgn, k in ((1, 0.22), (-1, 0.3)):
            sel = t[(np.sign(VJ[t, 0] - Pk[IDX['chest']][0]) == sgn) & (VJ[t, 1] < ytop)]
            zb = np.round(VJ[sel, 2] / 0.012)
            for b_ in np.unique(zb):
                c = sel[zb == b_]; c = c[np.argsort(-VJ[c, 1])]
                m_ = -np.inf; yp = None
                for v in c:
                    x = VJ[v, 0] * sgn
                    if yp is not None: m_ -= k * (yp - VJ[v, 1])
                    m_ = max(m_, x); yp = VJ[v, 1]
                    VJ[v, 0] = m_ * sgn
    # mangas: anchas y redondas, con pliegues
    for s_ in 'LR':
        sh = Pk[IDX['arm' + s_]]; el = Pk[IDX['fore' + s_]]; wr = Pk[IDX['hand' + s_]]
        a = jv[is_arm[jv] & ((VJ[jv, 2] < 0) == (s_ == 'L'))]
        for (p0, p1, r0, r1, seg) in ((sh, el, 0.074, 0.066, 0), (el, wr, 0.064, 0.056, 1)):
            ax = p1 - p0; Lg = np.linalg.norm(ax); ax = ax / Lg
            rel = VJ[a] - p0; tt = rel @ ax
            on = (tt > -0.04) & (tt <= Lg + 0.02) if seg == 0 else (tt > 0.0)
            if seg == 0: on &= ~((tt > Lg - 0.02))
            else: on &= tt > -0.02
            v = a[on]; tt = tt[on]
            rad = VJ[v] - p0 - np.outer(tt, ax); r = np.linalg.norm(rad, axis=1) + 1e-9; dr = rad / r[:, None]
            f = np.clip(tt / Lg, 0, 1)
            rmin = r0 + (r1 - r0) * f
            # se redondea: mitad del camino hacia el promedio del corte, y nunca más angosta que rmin
            rn = np.maximum(r, rmin)
            rn = 0.55 * rn + 0.45 * np.maximum(rmin, np.median(r))
            # pliegues: en la flexura del codo (adelante) y sobre el puño (alrededor)
            front = np.clip(dr @ np.array([1.0, 0, 0]), 0, 1)
            if seg == 0:
                # hombrera: la copa del hombro más alta y redonda, para que el hombro no caiga en pendiente
                rn += 0.014 * (1 - smoothstep(0.0, 0.1, tt)) * np.clip(dr[:, 1], 0, 1)
                wz = smoothstep(Lg - 0.13, Lg - 0.02, tt)
                rn += 0.0045 * np.sin(tt / 0.028 * 2 * np.pi) * wz * (0.3 + 0.7 * front)
            else:
                wz = smoothstep(0.02, 0.10, tt) * (1 - smoothstep(Lg - 0.13, Lg - 0.08, tt))
                rn += 0.004 * np.sin(tt / 0.026 * 2 * np.pi) * wz * (0.3 + 0.7 * front)
                wc = smoothstep(Lg - 0.17, Lg - 0.11, tt) * (1 - smoothstep(Lg - 0.08, Lg - 0.06, tt))
                rn += 0.004 * np.sin(tt / 0.022 * 2 * np.pi + 1.3 * dr[:, 1]) * wc
            VJ[v] = p0 + np.outer(tt, ax) + dr * rn[:, None]
    # bomber: cuerpo más holgado a los lados y hombros más rectos (la hoja no cae en pendiente)
    ch = Pk[IDX['chest']]
    for s_ in 'LR':
        sh = Pk[IDX['arm' + s_]]
        zs = abs(sh[2])
        tz = t[np.sign(VJ[t, 2]) == np.sign(sh[2])]
        ta = jv[np.sign(VJ[jv, 2]) == np.sign(sh[2])]
        az = np.abs(VJ[tz, 2])
        # lados: de la cadera al pecho, hacia afuera hasta 1,4 cm
        side_w = smoothstep(0.55 * zs, 0.85 * zs, az) * smoothstep(ybot, ybot + 0.12, VJ[tz, 1]) * smoothstep(sh[1] + 0.02, sh[1] - 0.12, VJ[tz, 1])
        VJ[tz, 2] += np.sign(sh[2]) * 0.02 * side_w
        # hombro: entre el cuello y la articulación, la parte de arriba no baja más que 2 cm por debajo
        # de la recta que va del cuello a la punta del hombro
        aa = np.abs(VJ[ta, 2]); ya = VJ[ta, 1]
        f = np.clip((aa - 0.07) / max(zs - 0.07, 1e-3), 0, 1.3)
        line = (sh[1] + 0.14) - 0.035 * f
        lift = np.clip(line - ya, 0, 0.045) * smoothstep(0.06, 0.1, aa) * (1 - smoothstep(zs + 0.03, zs + 0.075, aa))
        VJ[ta, 1] += lift * smoothstep(sh[1] - 0.03, sh[1] + 0.03, ya)
    return VJ


def assemble(cache='/tmp/mh'):
    d = build(cache)
    V, V2, C, K, Tb, Tj, VJ = d['V'], d['V2'], d['C'].copy(), d['K'].copy(), d['Tb'], d['Tj'], d['VJ'].copy()
    idx, w, Pk, b = d['idx'], d['w'], d['Pk'], d['b']
    n = len(V); is_arm = d['is_arm']; jk = d['jk']
    L = adjacency(Tb, n)
    WAIST = Pk[IDX['hips']][1] + 0.035
    Jn = Pk[IDX['neck']]
    def along_arm(v, s_):
        e = Pk[IDX['fore' + s_]]; h = Pk[IDX['hand' + s_]]; dd = (h - e) / np.linalg.norm(h - e)
        return (v - h) @ dd
    aw = np.where(V[:, 2] < 0, along_arm(V, 'L'), along_arm(V, 'R'))
    N2 = normals(V2, Tb)
    # camisa: cae recta del pecho a la correa (no marca abdominales) y un poco suelta sobre la correa
    Jc = Pk[IDX['chest']]
    sh = np.where((K == PAL['shirt'][1]) & (V2[:, 0] > Jc[0]) & (V2[:, 1] < Jc[1] + 0.12))[0]
    zb = np.round(V2[sh, 2] / 0.01)
    for b_ in np.unique(zb):
        c = sh[zb == b_]; c = c[np.argsort(-V2[c, 1])]; m_ = -np.inf; yp = None
        for v in c:
            if yp is not None: m_ -= 0.3 * (yp - V2[v, 1])
            m_ = max(m_, V2[v, 0]); yp = V2[v, 1]; V2[v, 0] = m_
    msh = np.zeros(n); msh[sh] = 1
    for _ in range(6): V2 = V2 + (msh * 0.5)[:, None] * (L @ V2 - V2)
    N2 = normals(V2, Tb)

    # ---------- jean recto y botas más grandes ----------
    # muslo: el jean no se pega; por afuera, adelante y atrás cae recto desde la cadera
    for s_ in 'LR':
        hp = Pk[IDX['thigh' + s_]]; kn = Pk[IDX['shin' + s_]]
        ax = (kn - hp) / np.linalg.norm(kn - hp)
        side = (V[:, 2] < 0) if s_ == 'L' else (V[:, 2] >= 0)
        leg = side & ~is_arm & (V[:, 1] < WAIST - 0.02) & (V[:, 1] > kn[1] - 0.05) & (K == PAL['pants'][1])
        rel = V2 - hp; t = rel @ ax; rad = rel - np.outer(t, ax); r = np.linalg.norm(rad, axis=1) + 1e-9
        Lg = np.linalg.norm(kn - hp); u = np.clip(t / Lg, 0, 1)
        inner = np.clip((rad[:, 2] / r) * (1 if s_ == 'L' else -1), 0, 1)  # hacia la otra pierna
        rmin = 0.092 - 0.012 * u
        k_ = leg * smoothstep(0.02, 0.2, u) * (1 - inner) ** 2
        tgt = np.maximum(r, rmin)
        V2 = np.where(k_[:, None] > 0, V2 + rad / r[:, None] * ((tgt - r) * k_)[:, None], V2)
    for s_ in 'LR':
        kn = Pk[IDX['shin' + s_]]; an = Pk[IDX['foot' + s_]]
        ax = (an - kn) / np.linalg.norm(an - kn)
        side = (V[:, 2] < 0) if s_ == 'L' else (V[:, 2] >= 0)
        leg = side & ~is_arm & (V[:, 1] < kn[1] + 0.12) & (V[:, 1] > an[1] - 0.2)
        rel = V2 - kn; t = rel @ ax; rad = rel - np.outer(t, ax); r = np.linalg.norm(rad, axis=1) + 1e-9
        L_ = np.linalg.norm(an - kn)
        u = np.clip(t / L_, -0.3, 1.2)
        # radio mínimo del bote: el jean cae recto desde la rodilla hasta la bota
        rmin = 0.08 - 0.006 * np.clip(u, 0, 1)
        k_ = smoothstep(-0.35, 0.0, u) * leg
        boot = leg & (V[:, 1] < an[1] + 0.045)
        rmin = np.where(boot, 0.05, rmin)
        tgt = np.maximum(r, rmin)
        V2 = np.where(k_[:, None] > 0, V2 + rad / r[:, None] * ((tgt - r) * k_)[:, None], V2)
    # botas: el pie del cuerpo se quita y va un zapato propio (puntera redonda, talón, suela gruesa);
    # la caña es la del cuerpo (ya engrosada) y entra en el zapato
    ANK = Pk[IDX['footL']][1]
    bootm = (K == PAL['boots'][1])
    SOLE_Y = V[bootm, 1].min()
    foot_cut = bootm & (V2[:, 1] < SOLE_Y + 0.075)
    # el jean baja hasta tapar la caña de la bota
    jean_drop = bootm & (V[:, 1] > ANK + 0.045)
    C[jean_drop] = hexrgb(PAL['pants'][0]); K[jean_drop] = PAL['pants'][1]
    # costura y bastilla un poco más oscuras
    hem = bootm & (V[:, 1] > ANK + 0.04) & (V[:, 1] < ANK + 0.06)
    C[hem] *= 0.8

    # ---------- correa con hebilla ----------
    belt = ~is_arm & (V[:, 1] > WAIST - 0.045) & (V[:, 1] < WAIST + 0.004) & (K == PAL['pants'][1])
    C[belt] = hexrgb(PAL['belt'][0]); K[belt] = PAL['belt'][1]
    buckle = belt & (V[:, 0] > 0.0) & (np.abs(V[:, 2]) < 0.024) & (V[:, 1] > WAIST - 0.04) & (V[:, 1] < WAIST - 0.003)
    C[buckle] = hexrgb(PAL['buckle'][0]); K[buckle] = PAL['buckle'][1]
    

    # ---------- reloj (muñeca izquierda) y pulsera (derecha) ----------
    left = V[:, 2] < 0
    watch = is_arm & left & (aw > -0.043) & (aw < -0.016)
    brace = is_arm & ~left & (aw > -0.036) & (aw < -0.026)
    C[watch] = hexrgb(PAL['gold'][0]); K[watch] = PAL['gold'][1]
    C[brace] = hexrgb(PAL['gold'][0]); K[brace] = PAL['gold'][1]
    # esfera del reloj: arriba de la muñeca (lado del dorso de la mano)
    hand = Pk[IDX['handL']]; fore = Pk[IDX['foreL']]
    face = watch & ((V - hand) @ np.array([0.0, 0.0, -1.0]) > 0.012)
    C[face] = hexrgb('#1a1a1a')
    V2 = V2 + N2 * (watch * 0.005 + face * 0.002 + brace * 0.0035)[:, None]

    # ---------- cabeza un poco más grande (proporción de la hoja: unas 7 cabezas) ----------
    Jh = Pk[IDX['head']]
    piv = np.array([Jh[0], Jh[1] - 0.085, 0.0])
    def headxf(P, extra=None):
        wgt = smoothstep(Jh[1] - 0.11, Jh[1] - 0.06, P[:, 1]) * (np.abs(P[:, 2]) < 0.16) * (P[:, 0] > -0.16)
        if extra is not None: wgt = wgt * extra
        return P + (P - piv) * (0.1 * wgt)[:, None]
    V2 = headxf(V2, ~is_arm)
    # coronilla más baja: la frente de la hoja del rostro mide como 0,43 de cejas a mentón (estaba en 0,6)
    from proyecta import CROWN_Y, CROWN_K
    hm = (V2[:, 1] > CROWN_Y) & (np.abs(V2[:, 2]) < 0.16) & (V2[:, 0] > -0.16) & ~is_arm
    V2[hm, 1] = CROWN_Y + (V2[hm, 1] - CROWN_Y) * CROWN_K
    # orejas como en la hoja del rostro: unos 2,6 cm más atrás y un poco más grandes (el costado de la cabeza es
    # casi plano ahí, así que la piel de alrededor solo se desliza)
    EC = np.array([0.050, 1.772]); EH = np.array([0.0177, 0.0366])
    r = np.hypot((V2[:, 0] - EC[0]) / EH[0], (V2[:, 1] - EC[1]) / EH[1])
    we = (1 - smoothstep(1.1, 2.4, r)) * (np.abs(V2[:, 2]) > 0.05) * ~is_arm
    sc = np.array([1.2, 1.06])
    tgt = EC + np.array([-0.026, -0.003]) + (V2[:, :2] - EC) * sc
    V2[:, :2] += we[:, None] * (tgt - V2[:, :2])
    # la frente se inclina hacia atrás como en el perfil de la hoja: la de MakeHuman subía recta desde las cejas y
    # se adelantaba unos 2,5 cm al nacimiento del pelo (de lado se veía una frente que sobresale)
    wfh = smoothstep(FH_Y0, FH_Y1, V2[:, 1]) * smoothstep(0.03, 0.15, V2[:, 0]) * (np.abs(V2[:, 2]) < 0.16) * ~is_arm
    V2[:, 0] -= FH_BACK * wfh
    # sien redondeada (Oswaldo: la sien se veía abultada): la esquina entre la frente y el costado de la cabeza
    # entra unos milímetros hacia el centro, para que no quede un canto de la frente al pelo
    hd0 = (np.abs(V2[:, 2]) < 0.16) & ~is_arm
    bnd = hd0 & (V2[:, 1] > 1.77) & (V2[:, 1] < 1.82) & (V2[:, 0] > -0.16)
    xc_h = (V2[bnd, 0].max() + V2[bnd, 0].min()) / 2
    rx, rz = V2[:, 0] - xc_h, V2[:, 2]; rr = np.maximum(np.hypot(rx, rz), 1e-6)
    phi_h = np.degrees(np.arctan2(np.abs(rz), rx))
    wt = (np.exp(-((phi_h - TEMPLE_PHI) / 16.0) ** 2) * smoothstep(1.785, 1.83, V2[:, 1])
          * (1 - smoothstep(1.90, 1.96, V2[:, 1])) * hd0)
    V2[:, 0] -= TEMPLE_IN * wt * rx / rr; V2[:, 2] -= TEMPLE_IN * wt * rz / rr
    # mejillas más llenas (Oswaldo: la cara se veía muy delgada): el costado de la cara, entre el pómulo y la
    # mandíbula, sale unos milímetros hacia afuera y algo hacia adelante
    hd = (np.abs(V2[:, 2]) < 0.16) & ~is_arm
    az = np.abs(V2[:, 2])
    wch = (np.exp(-((V2[:, 1] - CHEEK_Y) / 0.032) ** 2) * np.exp(-((az - 0.056) / 0.027) ** 2)
           * smoothstep(0.06, 0.12, V2[:, 0]) * hd)
    V2[:, 2] += np.sign(V2[:, 2]) * CHEEK_OUT * wch
    V2[:, 0] += 0.4 * CHEEK_OUT * wch
    # barbilla más afilada y algo más adelante: el mentón avanza en el centro y se angosta hacia los lados
    wcn = (np.exp(-((V2[:, 1] - 1.672) / 0.018) ** 2) * smoothstep(0.12, 0.16, V2[:, 0]) * hd)
    V2[:, 0] += CHIN_FWD * wcn * np.exp(-(V2[:, 2] / 0.022) ** 2)
    V2[:, 2] *= 1 - CHIN_NARROW * wcn
    # cara más ovalada (Oswaldo: el rostro se veía alargado, con la frente muy amplia y la sien marcada, y pidió
    # la barbilla más larga y afilada). Esto va después de tomar la posición con que se pinta la textura, así los
    # rasgos dibujados se mueven con la malla: el nacimiento del pelo baja con la frente, la barba baja con la barbilla
    V2_paint = V2.copy()
    y0_ = V2[:, 1].copy(); x0_ = V2[:, 0].copy()
    hd1 = (np.abs(V2[:, 2]) < 0.16) & ~is_arm & (V2[:, 0] > -0.17) & (y0_ > 1.60)
    # de arriba, la frente y las sienes formaban una caja (frente plana con esquinas en la sien): cada corte de la
    # cabeza se lleva hacia una elipse con el mismo largo adelante y el mismo ancho a los lados
    bnd_ = hd1 & (y0_ > 1.77) & (y0_ < 1.82)
    xc_o = (V2[bnd_, 0].max() + V2[bnd_, 0].min()) / 2
    rx_, rz_ = V2[:, 0] - xc_o, V2[:, 2]
    r_ = np.hypot(rx_, rz_); ph_ = np.arctan2(np.abs(rz_), rx_)
    band_ = hd1 & (y0_ > 1.78) & (y0_ < 1.95) & (V2[:, 0] > -0.17)
    ys_, as_, bs_ = [], [], []
    for yb in np.arange(1.78, 1.955, 0.006):
        sl = band_ & (np.abs(y0_ - yb) < 0.006)
        fr = sl & (ph_ < 0.3); sd = sl & (np.abs(ph_ - np.pi / 2) < 0.25)
        if fr.sum() < 3 or sd.sum() < 3: continue
        ys_.append(yb); as_.append(np.percentile(rx_[fr], 90)); bs_.append(np.percentile(np.abs(rz_[sd]), 90))
    ys_ = np.array(ys_); k3 = np.ones(3) / 3
    as_ = np.convolve(np.pad(as_, 1, mode='edge'), k3, 'valid'); bs_ = np.convolve(np.pad(bs_, 1, mode='edge'), k3, 'valid')
    a_ = np.interp(y0_, ys_, as_) * band_; b_ = np.interp(y0_, ys_, bs_) * band_
    ok_ = (a_ > 0) & (b_ > 0) & (ph_ < np.pi / 2 + 0.3)
    r_ell = a_ * b_ / np.maximum(np.hypot(b_ * np.cos(ph_), a_ * np.sin(ph_)), 1e-6)
    w_o = OVAL_ROUND * smoothstep(1.785, 1.815, y0_) * (1 - smoothstep(1.90, 1.945, y0_)) * ok_
    r_new = r_ - w_o * np.clip(r_ - r_ell, 0, None)
    sc_ = r_new / np.maximum(r_, 1e-6)
    V2[:, 0] = xc_o + rx_ * sc_; V2[:, 2] = rz_ * sc_
    # frente más corta: de las cejas hacia arriba la cabeza se acorta
    up_ = np.clip(y0_ - OVAL_Y, 0, None); up_ = np.where(up_ < 0.02, up_ ** 2 / 0.04, up_ - 0.01)
    V2[:, 1] -= (1 - OVAL_FH_K) * up_ * hd1
    # y menos ancha: de la sien hacia arriba se angosta (más en la sien y la esquina de la frente)
    V2[:, 2] *= 1 - OVAL_NARROW * smoothstep(1.775, 1.855, y0_) * hd1
    # mandíbula algo más angosta hacia el mentón
    V2[:, 2] *= 1 - OVAL_JAW * smoothstep(1.75, 1.68, y0_) * smoothstep(1.625, 1.66, y0_) * smoothstep(0.0, 0.08, x0_) * hd1
    # barbilla más larga y afilada: la punta baja y se angosta
    wcl = smoothstep(1.725, 1.672, y0_) * smoothstep(1.625, 1.655, y0_) * smoothstep(0.09, 0.14, x0_) * hd1
    V2[:, 1] -= CHIN_DOWN * wcl
    V2[:, 2] *= 1 - CHIN_POINT * wcl * smoothstep(1.70, 1.655, y0_)
    V2[:, 0] += 0.3 * CHIN_DOWN * wcl * np.exp(-(V2[:, 2] / 0.025) ** 2)
    # dedos más juntos y algo doblados hacia la palma, como en la hoja (MakeHuman los trae abiertos en abanico)
    for s_, inward in (('L', 1.0), ('R', -1.0)):
        Fk = Pk[IDX['fing' + s_]]
        wf = (np.isin(idx, [IDX['fing' + s_], IDX['fing2' + s_]]) * w).sum(1)
        L = 0.09
        def curl(Q, wq):
            Q = Q.copy(); dd = np.clip(Fk[1] - Q[:, 1], 0, L); fm = (wq > 0.01) & (dd > 0)
            xc = Fk[0] + 0.006
            Q[fm, 0] = xc + (Q[fm, 0] - xc) * (1 - 0.42 * wq[fm] * dd[fm] / L)
            th = 0.5 * wq[fm]; R = L / np.maximum(th, 1e-6)
            e = (Q[fm, 2] - Fk[2]) * inward
            phi = dd[fm] / R
            d2 = (R - e) * np.sin(phi); e2 = R - (R - e) * np.cos(phi)
            Q[fm, 1] = Fk[1] - d2; Q[fm, 2] = Fk[2] + e2 * inward
            return Q
        V2 = curl(V2, wf)
        # la segunda articulación de los dedos va donde quedó después de doblarlos
        j2 = IDX['fing2' + s_]
        Pk[j2] = curl(np.asarray(Pk[j2], float)[None], np.ones(1))[0]
    # ---------- todo junto ----------
    jparts, ybot = shell_jacket(d, Pk, WAIST, n)
    ju = np.zeros(n, bool); ju[shell_jacket.used] = True; ju &= (V[:, 1] > WAIST - 0.04)
    cover = (jk | ju)[Tb].all(1)
    P = V2[Tb].mean(1)
    gapf = lambda y: 0.055 + 0.035 * smoothstep(1.35, WAIST, y)
    inb = np.zeros(n, bool); inb[np.unique(Tb)] = True
    panel, y_top = shirt_panel(V2, idx, w, inb & ~is_arm, Pk, WAIST, gapf, PAL, hexrgb)
    zr = np.clip(P[:, 2] / (gapf(P[:, 1]) + 0.015), -1, 1)
    front = (P[:, 0] > 0.0) & (np.abs(P[:, 2]) < gapf(P[:, 1]) + 0.012) & ~is_arm[Tb].any(1) & \
        ((P[:, 1] > y_top(zr) - 0.02) | (P[:, 1] < WAIST + 0.002))
    keep = (~cover | front) & ~foot_cut[Tb].all(1)
    Tbody = Tb[keep]
    # en la abertura de la camisa, arriba del panel, el cuerpo es piel (si no, asoman dientes de tela bajo la barba)
    fv = np.unique(Tb[front & keep])
    zv = np.clip(V2[fv, 2] / (gapf(V2[fv, 1]) + 0.015), -1, 1)
    sk = fv[(V2[fv, 1] > y_top(zv) - 0.03) & (K[fv] == PAL['shirt'][1])]
    C = C.copy(); K = K.copy(); C[sk] = hexrgb(PAL['skin'][0]); K[sk] = PAL['skin'][1]
    # cabeza con textura: pelo, barba y cejas con bordes limpios (UV de MakeHuman)
    b = d['b']
    TUV = tris_of([ft for ft, g in zip(b.FT, b.G) if g == 'body'])[keep]
    hm = (d['w_head'][Tbody] > 0.3).all(1) & in_box(b.vt[TUV]).all(1)
    Cs = C.copy()
    Cs[np.isin(K, [PAL['hair'][1], PAL['beard'][1]]) | (C == hexrgb(PAL['brow'][0])).all(1)] = hexrgb(PAL['skin'][0])
    tex = bake(V, Pk[IDX['head']], d['w_head'], d['lips'], Tbody[hm], np.stack([remap(b.vt[t]) for t in TUV[hm]]), PAL, Cv=Cs)
    pairs = np.stack([Tbody[hm].ravel(), TUV[hm].ravel()], 1)
    up, inv = np.unique(pairs, axis=0, return_inverse=True)
    vs, us = up[:, 0], up[:, 1]
    head_part = (V2[vs], inv.reshape(-1, 3), np.ones((len(vs), 3)), K[vs], idx[vs], w[vs], remap(b.vt[us]))
    # fuera de la textura (cuello) no queda pelo pintado por vértice: piel lisa
    nonh = np.unique(Tbody[~hm])
    hairk = (Cs[nonh] != C[nonh]).any(1)
    C = C.copy(); K = K.copy()
    C[nonh[hairk]] = Cs[nonh[hairk]]; K[nonh[hairk]] = PAL['skin'][1]
    parts = []  # (V, T, C, K, idx, w[, uv])
    parts.append((V2, Tbody[~hm], C, K, idx, w))
    parts.append(head_part)
    parts.append(panel)
    parts.append(shirt_collar(V2, idx, w, inb, d['w_neck'] + d['w_head'], Pk, PAL, hexrgb, occ=np.concatenate([jp[0] for jp in jparts])))
    parts.extend(belt_ring(V2, idx, w, inb, is_arm, WAIST, PAL, hexrgb))
    for s_ in 'LR': parts.append(jean_cuff(V2, idx, w, inb, Pk, s_, ANK + 0.045, PAL, hexrgb))
    armb = [IDX[k] for k in ('armL', 'armR', 'foreL', 'foreR', 'handL', 'handR', 'fingL', 'fingR', 'fing2L', 'fing2R', 'thumbL', 'thumbR')]
    arm_only = (np.isin(idx, armb) * w).sum(1) > 0.5
    parts.extend(jparts)
    def rigid(bone):
        return lambda m: (np.tile([IDX[bone], 0, 0, 0], (m, 1)), np.tile([1.0, 0, 0, 0], (m, 1)))
    # ojos: esferas en lugar de las de MakeHuman, con iris y pupila
    eye_parts = []; eye_cz = {}
    for s_ in 'lr':
        fv = np.unique([i for f, g in zip(b.F, b.G) if g == 'helper-%s-eye' % s_ for i in f])
        c = V[fv].mean(0); r = np.linalg.norm(V[fv] - c, axis=1).mean() * 0.98 * 1.1
        c = headxf(c[None])[0]
        Ve, Te = sphere(c, r)
        dirn = np.array([1.0, 0.0, -0.06 * np.sign(c[2])]); dirn /= np.linalg.norm(dirn)
        dd = (Ve - c) @ dirn / r
        Ce = np.tile(hexrgb(PAL['white'][0]), (len(Ve), 1))
        Ce[dd > 0.80] = hexrgb(PAL['iris'][0]); Ce[dd > 0.95] = hexrgb('#050505')
        ii, ww = rigid('head')(len(Ve))
        # el ojo toma la hoja del rostro: un cuadrito propio en un rincón libre de la textura de la cabeza
        u0 = 0.01 if s_ == 'l' else 0.13
        uve = np.stack([u0 + 0.1 * (0.5 - (Ve[:, 2] - c[2]) / (2 * r)), 0.92 + 0.07 * (0.5 + (Ve[:, 1] - c[1]) / (2 * r))], 1)
        eye_parts.append((len(parts), Ve, Te, uve)); eye_cz[s_] = c[2]
        parts.append((Ve, Te, Ce, np.full(len(Ve), PAL['white'][1]), ii, ww, uve))
    for s_ in 'LR':
        parts.extend(shoe(Pk, s_, SOLE_Y))
    # cadena de oro: del cuello hacia el esternón, sobre la camisa
    Jc = Pk[IDX['chest']]
    zs = np.linspace(-0.075, 0.075, 23)
    pts = []
    shirtv = np.where((K == PAL['shirt'][1]) & (V2[:, 0] > Jc[0]))[0]
    for z in zs:
        yy = Jn[1] - 0.035 - 0.075 * (1 - (z / 0.075) ** 2)
        dist = (V2[shirtv, 1] - yy) ** 2 + (V2[shirtv, 2] - z) ** 2
        j = shirtv[np.argsort(dist)[:3]]
        pts.append([V2[j, 0].max() + 0.006, yy, z])
    pts = np.array(pts)
    pts[:, 0] = np.convolve(np.pad(pts[:, 0], 2, mode='edge'), np.ones(5) / 5, 'valid')
    for k_, (dy, rr_) in enumerate(((0.0, 0.0035), (0.04, 0.0028))):
        q = pts.copy(); q[:, 1] -= dy * (1 - (zs / 0.075) ** 2); q[:, 0] += 0.002 * k_
        Vc, Tc = tube(q, rr_, 5)
        ii, ww = rigid('chest')(len(Vc))
        parts.append((Vc, Tc, np.tile(hexrgb(PAL['gold'][0]), (len(Vc), 1)), np.full(len(Vc), PAL['gold'][1]), ii, ww))
    # la cabeza y los ojos pintados con la hoja del rostro (encima de la textura dibujada)
    import rostro
    Vr = [V2_paint[vs]] + [e[1] for e in eye_parts]; Tr = [head_part[1]] + [e[2] for e in eye_parts]
    Ur = [head_part[6]] + [e[3] for e in eye_parts]
    offs = np.cumsum([0] + [len(x) for x in Vr]); Tr = [t + o_ for t, o_ in zip(Tr, offs)]
    # borde de la cabeza con el cuello del cuerpo: ahí la textura se funde con el tono del cuello
    from scipy.spatial import cKDTree
    bord = np.intersect1d(np.unique(Tbody[hm]), np.unique(Tbody[~hm]))
    bord = bord[V2_paint[bord, 1] < 1.72]
    ew = np.zeros(offs[-1])
    if len(bord):
        dd_, _ = cKDTree(V2_paint[bord]).query(V2_paint[vs])
        ew[:len(vs)] = 1 - smoothstep(0.002, EDGE_FADE, dd_)
    # la oreja de la malla (la misma máscara que build.py): alrededor de ella, en el pelo, se borra la oreja de la
    # hoja, que es más alta y más ancha y dejaba un arco oscuro y una franja de piel detrás de la oreja
    bb = d['b']
    ear_m = np.maximum(bb.mag('ears/r-ear-wing-incr.target'), bb.mag('ears/l-ear-wing-incr.target'))
    ear_v = ear_m / ear_m.max()
    eaw = np.zeros(offs[-1]); eaw[:len(vs)] = ear_v[vs]
    tex = rostro.pintar(np.concatenate(Vr), np.concatenate(Tr), np.concatenate(Ur), tex, edge_w=ew, ear_w=eaw)
    tex_parts = [1] + [e[0] for e in eye_parts]
    # ojos color miel (lo pidió Oswaldo; la hoja los trae oscuros y con la sombra del párpado encima): el cuadrito
    # de cada ojo se pinta como un ojo, con el iris en el centro mirando al frente: blanco, iris miel con su aro
    # más oscuro y rayitos, pupila y un brillo
    H_, W_ = tex.shape[:2]
    rng_ = np.random.default_rng(7)
    for s_ in ('l', 'r'):
        u0 = 0.01 if s_ == 'l' else 0.13
        x0, x1 = int(u0 * W_), int(np.ceil((u0 + 0.1) * W_)); y0, y1 = int(0.01 * H_), int(np.ceil(0.08 * H_))
        xs = (np.arange(x0, x1) + 0.5) / W_; vs = 1 - (np.arange(y0, y1) + 0.5) / H_
        dz = (0.5 - (xs - u0) / 0.1) * 2; dy = ((vs - 0.92) / 0.07 - 0.5) * 2   # en radios del ojo
        DZ, DY = np.meshgrid(dz, dy)
        # el párpado abre un poco más hacia afuera que el centro de la esfera: con el iris en el centro se veía
        # virolo (tirado hacia la nariz), así que el iris se corre hacia la oreja
        DZ = DZ - IRIS_OUT[s_] * np.sign(eye_cz[s_])
        rho = np.hypot(DZ, DY); ang = np.arctan2(DY, DZ)
        sclera = np.array([0.86, 0.82, 0.76]) * (0.78 + 0.22 * np.clip(1 - rho, 0, 1))[..., None]
        t = np.clip(rho / IRIS_R, 0, 1)
        streak = 1 + 0.18 * np.sin(ang * 23 + 3 * rng_.random()) * np.sin(ang * 7 + 1.0)
        honey = np.array(HONEY)
        iris = honey * (0.65 + 0.55 * np.clip((t - 0.35) / 0.5, 0, 1) * (1 - np.clip((t - 0.85) / 0.15, 0, 1)))[..., None] * streak[..., None]
        iris = iris * (1 - 0.55 * np.clip((t - 0.88) / 0.12, 0, 1))[..., None]   # aro oscuro del borde
        col_ = np.where((rho < IRIS_R)[..., None], iris, sclera)
        col_ = np.where((rho < 0.36 * IRIS_R)[..., None], np.array([0.03, 0.025, 0.02]), col_)
        hl = np.hypot(DZ - 0.12, DY - 0.14) < 0.07
        col_[hl] = 0.95
        # borde suave entre blanco e iris
        e = np.clip((rho - IRIS_R) / 0.04, 0, 1)[..., None] * (rho >= IRIS_R)[..., None]
        tex[y0:y1, x0:x1] = np.clip(col_, 0, 1)
    # unir y quitar vértices sin usar
    VV = []; TT = []; CC = []; KK = []; II = []; WW = []; o = 0
    UU = []; PP = []
    for pi_, pt in enumerate(parts):
        Vp, Tp, Cp, Kp, Ip, Wp = pt[:6]
        UVp = pt[6] if len(pt) > 6 else np.tile(WHITE_UV, (len(Vp), 1))
        used = np.unique(Tp); rm = -np.ones(len(Vp), int); rm[used] = np.arange(len(used)) + o
        VV.append(Vp[used]); TT.append(rm[Tp]); CC.append(Cp[used]); KK.append(Kp[used]); II.append(Ip[used]); WW.append(Wp[used]); UU.append(UVp[used]); PP.append(np.full(len(used), pi_))
        o += len(used)
    out = dict(V=np.concatenate(VV), T=np.concatenate(TT), C=np.concatenate(CC), K=np.concatenate(KK),
               I=np.concatenate(II), W=np.concatenate(WW), UV=np.concatenate(UU), P=np.concatenate(PP), tex=tex, d=d, tex_parts=tex_parts,
               neck_rgb=getattr(rostro.pintar, 'neck_rgb', None))
    return out
