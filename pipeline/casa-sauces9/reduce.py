# Un reductor de mallas chico (Garland y Heckbert): junta la arista que menos cambia la forma hasta llegar a la cuenta.
import heapq
import numpy as np
hecho = {}
def reduce(p, f, meta):
    """p: puntos; f: triángulos; meta: cuántos triángulos quedan. Las piezas iguales (tejas, patas) se calculan una vez"""
    o = p.min(0); k = (np.round(p - o, 3).tobytes(), f.tobytes(), meta)
    if k not in hecho: hecho[k] = _reduce(p - o, f, meta)
    q, g = hecho[k]; return q + o, g
def _reduce(p, f, meta):
    p = [np.array(x, float) for x in p]; f = [list(t) for t in f]; de = [set() for _ in p]; Q = [np.zeros((4, 4)) for _ in p]; viva = [True] * len(f); esc = max(np.ptp(np.array(p), 0).max(), 1e-6)
    ar = {}
    for i, t in enumerate(f):
        n = np.cross(p[t[1]] - p[t[0]], p[t[2]] - p[t[0]]); a = np.linalg.norm(n)
        if a > 1e-14: n = n / a; q = np.append(n, -n @ p[t[0]]); K = np.outer(q, q) * a
        else: K = np.zeros((4, 4))
        for e in range(3): Q[t[e]] += K; de[t[e]].add(i); ar.setdefault((min(t[e], t[e - 1]), max(t[e], t[e - 1])), []).append(i)
    for (u, v), c in ar.items():  # los bordes sueltos no se comen
        if len(c) == 1:
            t = f[c[0]]; n = np.cross(p[t[1]] - p[t[0]], p[t[2]] - p[t[0]]); d = p[v] - p[u]; m = np.cross(n, d); a = np.linalg.norm(m)
            if a > 1e-14: m /= a; q = np.append(m, -m @ p[u]); K = np.outer(q, q) * (d @ d) * 10; Q[u] += K; Q[v] += K
    ver = [0] * len(p); h = []; vec = lambda u: {w for i in de[u] for w in f[i]} - {u}
    def pon(u, v):
        K = Q[u] + Q[v]; d = p[v] - p[u]; op = [p[u], p[v], (p[u] + p[v]) / 2]
        try:
            if abs(np.linalg.det(K[:3, :3])) > 1e-12 * esc ** 6 + 1e-30:
                x = np.linalg.solve(K[:3, :3], -K[:3, 3])
                if np.linalg.norm(x - op[2]) < 1.2 * np.linalg.norm(d): op.append(x)
        except np.linalg.LinAlgError: pass
        c = [float(np.append(x, 1) @ K @ np.append(x, 1)) for x in op]; i = int(np.argmin(c)); heapq.heappush(h, (c[i] + 1e-9 * esc ** 2 * float(d @ d), u, v, ver[u], ver[v], tuple(op[i])))
    for u, v in ar: pon(u, v)
    n = len(f)
    while n > meta and h:
        c, u, v, a, b, x = heapq.heappop(h)
        if ver[u] != a or ver[v] != b or ver[u] < 0 or ver[v] < 0: continue
        com = de[u] & de[v]
        if len(vec(u) & vec(v)) != len(com) or n - len(com) < 4: continue
        x = np.array(x); mal = False
        for w in (u, v):
            for i in de[w] - com:
                t = [p[q] for q in f[i]]; n0 = np.cross(t[1] - t[0], t[2] - t[0]); t[f[i].index(w)] = x; n1 = np.cross(t[1] - t[0], t[2] - t[0]); l0, l1 = np.linalg.norm(n0), np.linalg.norm(n1)
                if l0 > 1e-12 and (l1 < 1e-12 or n0 @ n1 < .3 * l0 * l1): mal = True; break
            if mal: break
        if mal: continue
        for i in com:
            viva[i] = False; n -= 1
            for w in f[i]: de[w].discard(i)
        for i in de[v]: f[i][f[i].index(v)] = u
        de[u] |= de[v]; de[v] = set(); p[u] = x; Q[u] = Q[u] + Q[v]; ver[u] += 1; ver[v] = -1
        for w in vec(u): ver[w] += 0; pon(min(u, w), max(u, w))
    F = np.array([t for i, t in enumerate(f) if viva[i]]); u, inv = np.unique(F, return_inverse=True); return np.array([p[i] for i in u]), inv.reshape(-1, 3)
