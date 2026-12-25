"""Lee la malla base de MakeHuman (hm08), sus formas (targets), el esqueleto y los pesos.

Todo esto es CC0 (makehumancommunity/makehuman, LICENSE.ASSETS.md). Si no está la carpeta, se baja el
código fuente de GitHub (solo se usan los datos de makehuman/data)."""
import os, json, tarfile, urllib.request, io
import numpy as np

SRC = 'https://codeload.github.com/makehumancommunity/makehuman/tar.gz/refs/heads/master'

def data_dir(cache):
    d = os.path.join(cache, 'makehuman-master', 'makehuman', 'data')
    if not os.path.isdir(d):
        os.makedirs(cache, exist_ok=True)
        tgz = os.path.join(cache, 'mh.tgz')
        if not os.path.exists(tgz):
            urllib.request.urlretrieve(SRC, tgz)
        with tarfile.open(tgz) as t:
            t.extractall(cache, members=[m for m in t.getmembers() if '/makehuman/data/' in m.name and
                                         any(k in m.name for k in ('3dobjs', 'rigs', 'targets', 'modifiers'))])
    return d

class Base:
    def __init__(self, D):
        self.D = D
        V, F, G, VT, FT = [], [], [], [], []
        g = None
        for l in open(os.path.join(D, '3dobjs', 'base.obj')):
            if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
            elif l.startswith('vt '): VT.append([float(x) for x in l.split()[1:3]])
            elif l.startswith('g '): g = l.split()[1]
            elif l.startswith('f '):
                p = [t.split('/') for t in l.split()[1:]]
                F.append([int(t[0]) - 1 for t in p]); FT.append([int(t[1]) - 1 if len(t) > 1 and t[1] else -1 for t in p]); G.append(g)
        self.v0 = np.array(V); self.F = F; self.G = G; self.vt = np.array(VT); self.FT = FT
        self.v = self.v0.copy()
        self._cache = {}

    def target(self, path):
        if path in self._cache: return self._cache[path]
        full = os.path.join(self.D, 'targets', path)
        idx, d = [], []
        if os.path.exists(full):
            for l in open(full):
                if not l.strip() or l[0] == '#': continue
                s = l.split(); idx.append(int(s[0])); d.append([float(s[1]), float(s[2]), float(s[3])])
        r = (np.array(idx, int), np.array(d).reshape(-1, 3))
        self._cache[path] = r
        return r

    def add(self, path, w):
        if abs(w) < 1e-6: return
        i, d = self.target(path)
        if len(i): self.v[i] += d * w

    def mag(self, path):
        """cuánto mueve un target cada vértice (sirve de máscara: cejas, labios…)"""
        m = np.zeros(len(self.v0)); i, d = self.target(path)
        if len(i): m[i] = np.linalg.norm(d, axis=1)
        return m

def tri3(x):  # [min, avg, max] para un valor 0..1, como human.py
    mx = max(0.0, x * 2 - 1); mn = max(0.0, 1 - x * 2)
    return {'min': mn, 'average': 1 - (mx + mn), 'max': mx}

def macro(b, gender=1.0, age=0.5, muscle=0.5, weight=0.5, height=0.5, proportions=0.5, race=None):
    race = race or {'african': 1 / 3, 'asian': 1 / 3, 'caucasian': 1 / 3}
    G = {'female': 1 - gender, 'male': gender}
    if age < 0.5:
        young = max(0.0, (age - 0.1875) * 3.2)
        A = {'old': 0.0, 'baby': max(0.0, 1 - age * 5.333), 'young': young, 'child': max(0.0, min(1.0, 5.333 * age) - young)}
    else:
        old = max(0.0, age * 2 - 1); A = {'baby': 0, 'child': 0, 'old': old, 'young': 1 - old}
    Mu = tri3(muscle); We = tri3(weight)
    hmx = max(0.0, height * 2 - 1); hmn = max(0.0, 1 - height * 2)
    H = {'min': hmn, 'max': hmx}
    pi = max(0.0, proportions * 2 - 1); pu = max(0.0, 1 - proportions * 2)
    P = {'ideal': pi, 'uncommon': pu}
    for g, gw in G.items():
        for a, aw in A.items():
            for r, rw in race.items():
                b.add(f'macrodetails/{r}-{g}-{a}.target', gw * aw * rw)
            for m, mw in Mu.items():
                for w, ww in We.items():
                    base = gw * aw * mw * ww
                    b.add(f'macrodetails/universal-{g}-{a}-{m}muscle-{w}weight.target', base)
                    for h, hw in H.items():
                        b.add(f'macrodetails/height/{g}-{a}-{m}muscle-{w}weight-{h}height.target', base * hw)
                    for p, pw in P.items():
                        b.add(f'macrodetails/proportions/{g}-{a}-{m}muscle-{w}weight-{p}proportions.target', base * pw)

def detail(b, name, val, sym=False):
    """'torso/torso-scale-horiz' con val>0 → -incr, val<0 → -decr. sym: aplica a l- y r-."""
    names = [name.replace('X-', 'l-'), name.replace('X-', 'r-')] if 'X-' in name else [name]
    for n in names:
        for suf_p, suf_n in (('-incr', '-decr'), ('-up', '-down'), ('-out', '-in'), ('-forward', '-backward')):
            pass
        if val > 0: b.add(n + ('' if n.endswith('.target') else '-incr.target') if '|' not in n else n.split('|')[0] + '.target', val)
        else: b.add(n + ('' if n.endswith('.target') else '-decr.target') if '|' not in n else n.split('|')[1] + '.target', -val)

def skeleton(b):
    sk = json.load(open(os.path.join(b.D, 'rigs', 'default.mhskel')))
    def jpos(name):
        vs = sk['joints'][name]
        return b.v[vs].mean(0)
    bones = {}
    for n, d in sk['bones'].items():
        bones[n] = dict(parent=d['parent'], head=jpos(d['head']), tail=jpos(d['tail']))
    W = json.load(open(os.path.join(b.D, 'rigs', 'default_weights.mhw')))['weights']
    return bones, W
