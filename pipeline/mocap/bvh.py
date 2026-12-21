# Lector de archivos BVH (capturas de movimiento) para pipeline/mocap/retarget.py.
import numpy as np, re

def rot(axis, deg):
    a = np.radians(deg); c, s = np.cos(a), np.sin(a)
    if axis == 'X': return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
    if axis == 'Y': return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])

def rotv(axis, deg):
    """vectorized: deg shape (F,) -> (F,3,3)"""
    a = np.radians(deg); c, s = np.cos(a), np.sin(a); o, z = np.ones_like(a), np.zeros_like(a)
    if axis == 'X': m = [[o, z, z], [z, c, -s], [z, s, c]]
    elif axis == 'Y': m = [[c, z, s], [z, o, z], [-s, z, c]]
    else: m = [[c, -s, z], [s, c, z], [z, z, o]]
    return np.moveaxis(np.array(m), [0, 1], [-2, -1])

class BVH:
    def __init__(self, path):
        txt = open(path).read()
        head, motion = txt.split('MOTION')
        self.names, self.parent, self.offset, self.chan = [], [], [], []
        stack = []; last = None
        toks = head.split()
        i = 0
        while i < len(toks):
            t = toks[i]
            if t in ('ROOT', 'JOINT'):
                name = toks[i + 1]; i += 2
                self.names.append(name); self.parent.append(stack[-1] if stack else -1)
                self.offset.append(None); self.chan.append([]); last = len(self.names) - 1
            elif t == 'End':
                self.names.append(self.names[stack[-1]] + '_end'); self.parent.append(stack[-1])
                self.offset.append(None); self.chan.append([]); last = len(self.names) - 1; i += 2
            elif t == '{': stack.append(last); i += 1
            elif t == '}': stack.pop(); i += 1
            elif t == 'OFFSET':
                self.offset[last] = np.array([float(x) for x in toks[i + 1:i + 4]]); i += 4
            elif t == 'CHANNELS':
                n = int(toks[i + 1]); self.chan[last] = toks[i + 2:i + 2 + n]; i += 2 + n
            else: i += 1
        lines = motion.strip().split('\n')
        self.nf = int(lines[0].split()[1]); self.dt = float(lines[1].split()[2])
        self.data = np.array([[float(x) for x in l.split()] for l in lines[2:2 + self.nf]])
        self.idx = {n: k for k, n in enumerate(self.names)}
        self.offset = np.array(self.offset)

    def fk(self, frames=None):
        """global rotation (F,J,3,3) and positions (F,J,3)"""
        D = self.data if frames is None else self.data[frames]
        F, J = len(D), len(self.names)
        R = np.zeros((F, J, 3, 3)); P = np.zeros((F, J, 3))
        col = 0
        local = []
        for j in range(J):
            L = np.tile(np.eye(3), (F, 1, 1)); t = np.zeros((F, 3))
            for c in self.chan[j]:
                if c.endswith('position'): t[:, 'XYZ'.index(c[0])] = D[:, col]
                else: L = L @ rotv(c[0], D[:, col])
                col += 1
            local.append((L, t))
        for j in range(J):
            L, t = local[j]; p = self.parent[j]
            if p < 0:
                R[:, j] = L; P[:, j] = self.offset[j] + t
            else:
                R[:, j] = R[:, p] @ L
                P[:, j] = P[:, p] + np.einsum('fij,j->fi', R[:, p], self.offset[j])
        return R, P

# ---- cuaterniones (x, y, z, w)
def mat2quat(M):
    M = np.asarray(M); sh = M.shape[:-2]; M = M.reshape(-1, 3, 3); q = np.zeros((len(M), 4))
    for k, m in enumerate(M):
        tr = m[0, 0] + m[1, 1] + m[2, 2]
        if tr > 0:
            s = np.sqrt(tr + 1) * 2; q[k] = [(m[2, 1] - m[1, 2]) / s, (m[0, 2] - m[2, 0]) / s, (m[1, 0] - m[0, 1]) / s, s / 4]
        elif m[0, 0] > m[1, 1] and m[0, 0] > m[2, 2]:
            s = np.sqrt(1 + m[0, 0] - m[1, 1] - m[2, 2]) * 2; q[k] = [s / 4, (m[0, 1] + m[1, 0]) / s, (m[0, 2] + m[2, 0]) / s, (m[2, 1] - m[1, 2]) / s]
        elif m[1, 1] > m[2, 2]:
            s = np.sqrt(1 + m[1, 1] - m[0, 0] - m[2, 2]) * 2; q[k] = [(m[0, 1] + m[1, 0]) / s, s / 4, (m[1, 2] + m[2, 1]) / s, (m[0, 2] - m[2, 0]) / s]
        else:
            s = np.sqrt(1 + m[2, 2] - m[0, 0] - m[1, 1]) * 2; q[k] = [(m[0, 2] + m[2, 0]) / s, (m[1, 2] + m[2, 1]) / s, s / 4, (m[1, 0] - m[0, 1]) / s]
    q /= np.linalg.norm(q, axis=1, keepdims=True)
    return q.reshape(*sh, 4)

def quat2mat(q):
    q = np.asarray(q); sh = q.shape[:-1]; x, y, z, w = [q[..., i] for i in range(4)]
    M = np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w),
                  2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w),
                  2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], -1)
    return M.reshape(*sh, 3, 3)

def arc(a, b):
    """rotación más corta que lleva el vector a al b"""
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); v = np.cross(a, b); c = np.dot(a, b)
    if c < -0.9999:
        ax = np.cross(a, [1, 0, 0]);
        if np.linalg.norm(ax) < 1e-3: ax = np.cross(a, [0, 1, 0])
        ax /= np.linalg.norm(ax); return 2 * np.outer(ax, ax) - np.eye(3)
    V = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + V + V @ V / (1 + c)
