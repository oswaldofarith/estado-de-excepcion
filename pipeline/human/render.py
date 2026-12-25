"""Vista previa sin navegador: rasterizador simple (z-buffer, normales suaves, luz difusa y brillo) a PNG,
para revisar proporciones y ropa antes de llevarlo al juego."""
import numpy as np
from PIL import Image

GLOSS = {0: (0.18, 24), 5: (0.35, 30), 6: (0.55, 40), 7: (0.05, 8), 8: (0.9, 60), 9: (0.7, 80)}

def vnormals(V, T):
    # vértices repetidos en la misma posición (costuras de UV, partes separadas) comparten normal
    _, g = np.unique(np.round(V, 5), axis=0, return_inverse=True); g = g.ravel()
    n = np.zeros_like(V)
    fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    for k in range(3): np.add.at(n, T[:, k], fn)
    ng = np.zeros((g.max() + 1, 3)); np.add.at(ng, g, n); n = ng[g]
    l = np.linalg.norm(n, axis=1, keepdims=True); l[l == 0] = 1
    return n / l

def render(V, T, C, path, view='front', size=(420, 760), center=None, height=None, K=None, ss=2, UV=None, tex=None):
    """V (n,3) en metros, y arriba, mirando hacia +x; T (m,3) triángulos; C (n,3) color 0..1; K tipo de tela"""
    V = np.asarray(V, float); T = np.asarray(T)
    ang = view if not isinstance(view, str) else {'front': 0, 'side': -np.pi / 2, 'back': np.pi, 'q': -np.pi / 4, 'qb': -3 * np.pi / 4}[view]
    c, s = np.cos(ang), np.sin(ang)
    rot = lambda P: np.stack([P[:, 0] * c - P[:, 2] * s, P[:, 1], P[:, 0] * s + P[:, 2] * c], 1)
    Vc = rot(V); Nc = rot(vnormals(V, T))
    W, H = size[0] * ss, size[1] * ss
    lo = V.min(0); hi = V.max(0)
    if center is None: center = (lo + hi) / 2
    if height is None: height = (hi[1] - lo[1]) * 1.05
    cc = rot(np.asarray(center, float)[None])[0]
    k = H / height
    u = W / 2 - (Vc[:, 2] - cc[2]) * k
    v = H / 2 - (Vc[:, 1] - cc[1]) * k
    d = Vc[:, 0]
    # luces respecto a la cámara (que mira hacia −x): principal arriba a la izquierda, relleno y contraluz
    Lk = np.array([0.6, 0.55, 0.45]); Lk /= np.linalg.norm(Lk)
    Lf = np.array([0.5, 0.1, -0.7]); Lf /= np.linalg.norm(Lf)
    Lb = np.array([-0.6, 0.5, 0.2]); Lb /= np.linalg.norm(Lb)
    Hk = Lk + np.array([1.0, 0, 0]); Hk /= np.linalg.norm(Hk)
    if K is None: K = np.zeros(len(V))
    gs = np.array([GLOSS.get(int(x), (0.04, 8)) for x in K])
    img = np.ones((H, W, 3)) * np.array([0.80, 0.82, 0.85]); zb = np.full((H, W), -1e9)
    for t in T:
        a, b2, e = t
        p = np.array([[u[a], v[a]], [u[b2], v[b2]], [u[e], v[e]]])
        x0, y0 = np.floor(p.min(0)).astype(int); x1, y1 = np.ceil(p.max(0)).astype(int)
        x0 = max(x0, 0); y0 = max(y0, 0); x1 = min(x1, W - 1); y1 = min(y1, H - 1)
        if x1 < x0 or y1 < y0: continue
        xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        den = (p[1, 1] - p[2, 1]) * (p[0, 0] - p[2, 0]) + (p[2, 0] - p[1, 0]) * (p[0, 1] - p[2, 1])
        if abs(den) < 1e-12: continue
        w0 = ((p[1, 1] - p[2, 1]) * (xs - p[2, 0]) + (p[2, 0] - p[1, 0]) * (ys - p[2, 1])) / den
        w1 = ((p[2, 1] - p[0, 1]) * (xs - p[2, 0]) + (p[0, 0] - p[2, 0]) * (ys - p[2, 1])) / den
        w2 = 1 - w0 - w1
        m = (w0 >= -1e-6) & (w1 >= -1e-6) & (w2 >= -1e-6)
        if not m.any(): continue
        dz = w0 * d[a] + w1 * d[b2] + w2 * d[e]
        sub = zb[y0:y1 + 1, x0:x1 + 1]
        m &= dz > sub
        if not m.any(): continue
        W3 = np.stack([w0[m], w1[m], w2[m]], 1)
        n = W3 @ Nc[[a, b2, e]]
        n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
        n[n[:, 0] < 0] *= -1  # dos caras, como en el juego
        col = W3 @ C[[a, b2, e]]
        if tex is not None:
            uv = W3 @ UV[[a, b2, e]]
            th, tw = tex.shape[:2]
            tx = np.clip((uv[:, 0] * tw).astype(int), 0, tw - 1); ty = np.clip(((1 - uv[:, 1]) * th).astype(int), 0, th - 1)
            col = col * tex[ty, tx]
        g = W3 @ gs[[a, b2, e]]
        dif = 0.30 + 0.12 * n[:, 1] + 0.75 * np.clip(n @ Lk, 0, 1) + 0.18 * np.clip(n @ Lf, 0, 1)
        rim = 0.35 * np.clip(n @ Lb, 0, 1) * (1 - n[:, 0]) ** 2
        spec = g[:, 0] * np.clip(n @ Hk, 0, 1) ** g[:, 1]
        sub[m] = dz[m]
        img[y0:y1 + 1, x0:x1 + 1][m] = col * dif[:, None] + (spec + rim)[:, None] * 0.9
    im = Image.fromarray((np.clip(img, 0, 1) ** (1 / 1.5) * 255).astype(np.uint8))
    if ss > 1: im = im.resize((size[0], size[1]), Image.LANCZOS)
    im.save(path)

def sheet(paths, out):
    ims = [Image.open(p) for p in paths]
    W = sum(i.width for i in ims); H = max(i.height for i in ims)
    s = Image.new('RGB', (W, H), (204, 209, 216)); x = 0
    for i in ims: s.paste(i, (x, 0)); x += i.width
    s.save(out)
