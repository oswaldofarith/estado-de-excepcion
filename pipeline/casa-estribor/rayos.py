# Un trazador de rayos chico (BVH + numba) para hornear la luz y medir qué se ve desde dónde.
import numpy as np, numba as nb

@nb.njit(cache=True)
def _arma(A, B, C, idx, HOJA=4):
    n = len(idx); M = 2 * n + 4
    lo = np.zeros((M, 3), np.float32); hi = np.zeros((M, 3), np.float32); iz = np.full(M, -1, np.int32); de = np.full(M, -1, np.int32); a = np.zeros(M, np.int32); b = np.zeros(M, np.int32)
    pila = [(0, 0, n)]; k = 1
    while pila:
        nd, s, e = pila.pop()
        for q in range(3):
            lo[nd, q] = 1e9; hi[nd, q] = -1e9
        cl = np.full(3, 1e9); ch = np.full(3, -1e9)
        for i in range(s, e):
            t = idx[i]
            for q in range(3):
                lo[nd, q] = min(lo[nd, q], A[t, q]); hi[nd, q] = max(hi[nd, q], B[t, q])
                cl[q] = min(cl[q], C[t, q]); ch[q] = max(ch[q], C[t, q])
        a[nd] = s; b[nd] = e
        if e - s <= HOJA: continue
        ax = 0
        for q in range(1, 3):
            if ch[q] - cl[q] > ch[ax] - cl[ax]: ax = q
        if ch[ax] - cl[ax] < 1e-7: continue
        mid = (cl[ax] + ch[ax]) / 2; i = s; j = e - 1
        while i <= j:
            if C[idx[i], ax] < mid: i += 1
            else:
                idx[i], idx[j] = idx[j], idx[i]; j -= 1
        if i == s or i == e: i = (s + e) // 2
        iz[nd] = k; de[nd] = k + 1; pila.append((k, s, i)); pila.append((k + 1, i, e)); k += 2
    return lo[:k].copy(), hi[:k].copy(), iz[:k].copy(), de[:k].copy(), a[:k].copy(), b[:k].copy()

def arma(T):
    """T: (n,3,3) triángulos"""
    T = np.asarray(T, np.float32); idx = np.arange(len(T)).astype(np.int32)
    n = _arma(T.min(1), T.max(1), T.mean(1), idx)
    return n + (idx, T[:, 0].copy(), (T[:, 1] - T[:, 0]).copy(), (T[:, 2] - T[:, 0]).copy())

@nb.njit(fastmath=True, inline='never')
def tira(bv, ox, oy, oz, dx, dy, dz, tmax, tn, alguno):
    """primer choque: (t, triángulo) o (tmax, -1). tn[tri]=1 deja pasar (vidrio)"""
    lo, hi, iz, de, a, b, idx, V, E1, E2 = bv
    ix = 1 / (dx if abs(dx) > 1e-9 else 1e-9); iy = 1 / (dy if abs(dy) > 1e-9 else 1e-9); jz = 1 / (dz if abs(dz) > 1e-9 else 1e-9)
    st = np.empty(64, np.int32); sp = 1; st[0] = 0; best = tmax; bt = -1
    while sp:
        sp -= 1; n = st[sp]
        t1 = (lo[n, 0] - ox) * ix; t2 = (hi[n, 0] - ox) * ix; t3 = (lo[n, 1] - oy) * iy; t4 = (hi[n, 1] - oy) * iy; t5 = (lo[n, 2] - oz) * jz; t6 = (hi[n, 2] - oz) * jz
        tn0 = max(min(t1, t2), min(t3, t4), min(t5, t6)); tx = min(max(t1, t2), max(t3, t4), max(t5, t6))
        if tx < max(tn0, 0.0) or tn0 > best: continue
        if iz[n] >= 0:
            st[sp] = iz[n]; st[sp + 1] = de[n]; sp += 2; continue
        for i in range(a[n], b[n]):
            t = idx[i]
            if tn[t]: continue
            e1x, e1y, e1z = E1[t]; e2x, e2y, e2z = E2[t]
            px = dy * e2z - dz * e2y; py = dz * e2x - dx * e2z; pz = dx * e2y - dy * e2x
            det = e1x * px + e1y * py + e1z * pz
            if abs(det) < 1e-12: continue
            f = 1 / det; sx = ox - V[t, 0]; sy = oy - V[t, 1]; sz = oz - V[t, 2]
            u = f * (sx * px + sy * py + sz * pz)
            if u < 0 or u > 1: continue
            qx = sy * e1z - sz * e1y; qy = sz * e1x - sx * e1z; qz = sx * e1y - sy * e1x
            v = f * (dx * qx + dy * qy + dz * qz)
            if v < 0 or u + v > 1: continue
            d = f * (e2x * qx + e2y * qy + e2z * qz)
            if d > 1e-4 and d < best:
                best = d; bt = t
                if alguno: return best, bt
    return best, bt

@nb.njit(cache=True)
def dirs(n):
    """n direcciones en la media esfera +z con reparto coseno (Hammersley)"""
    D = np.zeros((n, 3), np.float32)
    for i in range(n):
        u = (i + .5) / n; k = i; f = .5; v = 0.
        while k: v += f * (k & 1); k >>= 1; f *= .5
        r = np.sqrt(u); D[i] = (r * np.cos(6.283185 * v), r * np.sin(6.283185 * v), np.sqrt(max(0, 1 - u)))
    return D

@nb.njit(parallel=True, fastmath=True)
def junta(bv, P, N, D, tn, Rd, Rl, tmax, giro):
    """por punto: cielo visto directo, luz de día total, luz de lámparas que rebota, distancia media libre.
    Rd, Rl: lo que devuelve cada triángulo (radiosidad de día y de noche)"""
    n = len(P); O = np.zeros((n, 4), np.float32)
    for i in nb.prange(n):
        nx, ny, nz = N[i]
        if abs(ny) < .9: tx, ty, tz = nz, 0., -nx
        else: tx, ty, tz = 0., -nz, ny
        l = np.sqrt(tx * tx + ty * ty + tz * tz) + 1e-9; tx /= l; ty /= l; tz /= l
        bx = ny * tz - nz * ty; by = nz * tx - nx * tz; bz = nx * ty - ny * tx
        g = ((i * 2654435761) & 1023) / 1024 * 6.283185 if giro else 0.; cg = np.cos(g); sg = np.sin(g)
        s = 0.; d = 0.; la = 0.; m = 0.
        ox = P[i, 0] + nx * .004; oy = P[i, 1] + ny * .004; oz = P[i, 2] + nz * .004
        for q in range(len(D)):
            a = D[q, 0] * cg - D[q, 1] * sg; b = D[q, 0] * sg + D[q, 1] * cg; c = D[q, 2]
            dx = tx * a + bx * b + nx * c; dy = ty * a + by * b + ny * c; dz = tz * a + bz * b + nz * c
            t, h = tira(bv, ox, oy, oz, dx, dy, dz, tmax, tn, False)
            m += t
            if h < 0:
                if dy > 0: s += 1.; d += 1.
                else: d += .3
            else: d += Rd[h]; la += Rl[h]
        k = 1 / len(D); O[i] = (s * k, d * k, la * k, m * k)
    return O

@nb.njit(parallel=True, fastmath=True)
def lamparas(bv, P, N, L, K, tn, rmax):
    """luz directa de las lámparas. L: posición; K: (fuerza, haz hacia abajo 0..1)"""
    n = len(P); O = np.zeros(n, np.float32)
    for i in nb.prange(n):
        s = 0.; ox = P[i, 0] + N[i, 0] * .01; oy = P[i, 1] + N[i, 1] * .01; oz = P[i, 2] + N[i, 2] * .01
        for j in range(len(L)):
            dx = L[j, 0] - ox; dy = L[j, 1] - oy; dz = L[j, 2] - oz; d2 = dx * dx + dy * dy + dz * dz
            if d2 > rmax * rmax: continue
            d = np.sqrt(d2) + 1e-6; dx /= d; dy /= d; dz /= d
            c = dx * N[i, 0] + dy * N[i, 1] + dz * N[i, 2]
            if c <= 0: continue
            h = 1. if K[j, 1] <= 0 else (1 - K[j, 1]) + K[j, 1] * max(0., dy) ** 1.5 * 1.8
            w = K[j, 0] * c * h / (d2 + .12) * (1 - d2 / (rmax * rmax))
            if w < .002: continue
            t, q = tira(bv, ox, oy, oz, dx, dy, dz, max(.01, d - .16), tn, True)
            if q < 0: s += w
        O[i] = s
    return O
