# Paso 3: reduce, parte en piezas (lejos, afuera, adentro, rejas, vidrio, puertas) y hornea la luz por vértice, con el
# mismo trazador de la casa de Estribor. Uso: python3 -I hornea.py l.pkl mapas.npz carpeta_salida pc|tel|lejos
import sys, os, pickle, json, time
sys.path[:0] = [os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'casa-estribor'), os.path.dirname(os.path.abspath(__file__))]
import numpy as np
from rayos import arma, dirs, junta, lamparas
from reduce import reduce
ent, _, sal, ver = sys.argv[1:5]; PC, TEL, LEJ = ver == 'pc', ver == 'tel', ver == 'lejos'
t0 = time.time(); m = pickle.load(open(ent, 'rb')); T, N, U, M, C = (m[k] for k in 'TNUMC'); A, B, Cm, Cg = m['A'], m['B'], m['Cm'], m['Cg']; mats = m['mats']; mn = [x['name'] for x in mats]; names = m['names']; nc = len(A); mu = m['mueve']; mu = np.r_[mu, np.full(nc - len(mu), -1)]
# la planta baja de la casa principal vino sin lámparas (arriba cada cuarto tiene la suya): se le ponen iguales, contra la losa
FOCOS = [(-1.7, -1.2), (-2.85, -2.8), (1., -.1), (.5, 1.6), (1.7, -2.1), (6.8, .95)]
f = np.array([[0, 1, 3], [0, 3, 2], [4, 6, 7], [4, 7, 5], [0, 4, 5], [0, 5, 1], [2, 3, 7], [2, 7, 6], [0, 2, 6], [0, 6, 4], [1, 5, 7], [1, 7, 3]]); v = np.array([[i >> 2 & 1, i >> 1 & 1, i & 1] for i in range(8)]) * .08 - .04
for x, z in FOCOS:
    t = (v + [x, 2.36, z])[f]; n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); n /= np.linalg.norm(n, axis=1, keepdims=True); n *= np.sign((n * (t.mean(1) - [x, 2.36, z])).sum(1))[:, None]
    T = np.concatenate([T, t]); N = np.concatenate([N, np.repeat(n[:, None], 3, 1)]); U = np.concatenate([U, np.zeros((12, 3, 2))]); M = np.r_[M, np.full(12, mn.index('luz'))]; C = np.r_[C, np.full(12, len(A))]
    A = np.concatenate([A, t.reshape(-1, 3).min(0)[None]]); B = np.concatenate([B, t.reshape(-1, 3).max(0)[None]]); Cm = np.r_[Cm, mn.index('luz')]; Cg = np.r_[Cg, names.index('PB__luz') if 'PB__luz' in names else names.index('PA__luz')]; mu = np.r_[mu, -1]; nc += 1
mat = lambda *n: np.isin(Cm, [i for i, x in enumerate(mn) if x in n]); grupo = lambda *g: np.isin(Cg, [i for i, x in enumerate(names) if x.startswith(g)])
flor = mat('rejaflor'); vidrio = mat('vidrio', 'vidrioazul'); luz = mat('luz'); brilla = mat('luz', 'rgb', 'rgb2', 'pantalla'); tam = np.linalg.norm(B - A, axis=1); mueble = grupo('MOB__', 'MOA__'); teja = mat('teja', 'teja2', 'tejavieja', 'tejavieja2')
ord_ = np.argsort(C, kind='stable'); lim = np.searchsorted(C[ord_], np.arange(nc + 1)); cuenta = np.diff(lim)
queda = np.ones(nc, bool)
if TEL: queda &= luz | (tam > .13) | (mu >= 0)
if LEJ: queda &= (tam > .7) & ~mueble & (mu < 0) & ~mat('cromo', 'sanitario', 'espejo') | teja
if LEJ: queda |= (mu >= 0) & mat('porton', 'maderaext', 'caoba') & (tam > .7)
def suaviza(p, f, ang=42):
    """normales por esquina: junta caras vecinas que forman menos de ang grados"""
    g = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]); u = g / (np.linalg.norm(g, axis=1, keepdims=True) + 1e-15); co = np.cos(np.radians(ang)); de = [[] for _ in p]
    for t, tr in enumerate(f):
        for q in tr: de[q].append(t)
    o = np.zeros((len(f), 3, 3))
    for t, tr in enumerate(f):
        for k, q in enumerate(tr): v = np.array(de[q]); s = v[(u[v] @ u[t]) > co]; w = g[s].sum(0); o[t, k] = w / (np.linalg.norm(w) + 1e-15)
    return o
TT, TN, TU, TM, TC = [], [], [], [], []; masa = []; crecen = set()
lados = lambda p, f: np.abs(np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])).sum(0) / 2  # cuánta cara mira a cada eje
def lejania(q, p, f):
    """la mayor distancia de los puntos q a la malla (p, f)"""
    a, b, c = (p[f[:, k]][None] for k in range(3)); q = q[:, None]; r = np.full((len(q), len(f)), np.inf)
    for u, v in ((a, b), (b, c), (c, a)): d = v - u; t = np.clip(((q - u) * d).sum(2) / ((d * d).sum(2) + 1e-18), 0, 1); r = np.minimum(r, np.linalg.norm(q - u - t[..., None] * d, axis=2))
    n = np.cross(b - a, c - a); n = n / (np.linalg.norm(n, axis=2, keepdims=True) + 1e-15); h = ((q - a) * n).sum(2); x = q - h[..., None] * n
    dentro = np.all([(np.cross(v - u, x - u) * n).sum(2) >= 0 for u, v in ((a, b), (b, c), (c, a))], 0); return np.where(dentro, np.minimum(r, np.abs(h)), r).min(1).max()
medios = lambda p, f: np.concatenate([p[f].mean(1)] + [(p[f[:, k]] + p[f[:, k - 1]]) / 2 for k in range(3)])
for c in np.where(queda & (cuenta > 0))[0]:
    n = cuenta[c]; ob = None
    if mats[Cm[c]]['tex'] < 0 and not vidrio[c]:
        if teja[c]: ob = 28 if PC else 12 if TEL else 6
        elif n > 100: ob = int(n * (.55 if PC else .2 if TEL else .06)) if mueble[c] else int(n * (.8 if PC else .3 if TEL else .08))
        elif n > 24 and not PC: ob = max(12, n // 3)
    if ob is None or ob >= n: masa.append(c); continue
    p, inv = np.unique(np.round(T[ord_[lim[c]:lim[c + 1]]].reshape(-1, 3), 4), axis=0, return_inverse=True); f1 = inv.reshape(-1, 3); ob = max(4, ob); a1 = lados(p, f1); alta = mueble[c] or teja[c]
    while True:  # si al reducir se perdió una cara (un techo de zinc, una hoja de puerta), se deja con más triángulos
        p2, f2 = reduce(p, f1, ob)
        if alta or np.abs(lados(p2, f2) - a1).max() < (.15 if LEJ else .04) * a1.max() and max(lejania(p, p2, f2), lejania(medios(p2, f2), p, f1)) < (.12 if LEJ else .02): break
        ob = int(ob * 1.4) + 2; crecen.add(c)
        if ob >= n: break
    if ob >= n: masa.append(c); continue
    TT.append(p2[f2]); TN.append(suaviza(p2, f2)); TU.append(np.zeros((len(f2), 3, 2))); TM.append(np.full(len(f2), Cm[c])); TC.append(np.full(len(f2), c))
s = np.isin(C, masa); TT.append(T[s]); TN.append(N[s]); TU.append(U[s]); TM.append(M[s]); TC.append(C[s])
if not LEJ:
    f = m['flores'][ver]; g = np.cross(f['T'][:, 1] - f['T'][:, 0], f['T'][:, 2] - f['T'][:, 0]); g /= np.linalg.norm(g, axis=1, keepdims=True); TT.append(f['T']); TN.append(np.repeat(g[:, None], 3, 1)); TU.append(np.zeros((len(g), 3, 2))); TM.append(np.full(len(g), mn.index('rejaflor'))); TC.append(f['C'])
T, N, U, M, C = (np.concatenate(x) for x in (TT, TN, TU, TM, TC))
g = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); ar = np.linalg.norm(g, axis=1); ok = ar > 1e-7; T, N, U, M, C, g = T[ok], N[ok], U[ok], M[ok], C[ok], g[ok]
mal = (g * N.sum(1)).sum(1) < 0; T[mal] = T[mal][:, [0, 2, 1]]; N[mal] = N[mal][:, [0, 2, 1]]; U[mal] = U[mal][:, [0, 2, 1]]
verde = flor
print(ver, 'triángulos', len(T), 'flores', flor[C].sum(), 'al revés', mal.sum(), '%.0fs' % (time.time() - t0), 'piezas que perdían caras', len(crecen))
# las caras grandes se parten para que la luz tenga dónde cambiar
LM = {'pc': 1.15, 'tel': 2.3, 'lejos': 6.}[ver]; tes = ~verde[C] & ~vidrio[C] & ~teja[C]
resto = [x[~tes] for x in (T, N, U, M, C)]; T, N, U, M, C = (x[tes] for x in (T, N, U, M, C))
for _ in range(9):
    e = np.stack([np.linalg.norm(T[:, (k + 1) % 3] - T[:, k], axis=1) for k in range(3)], 1); k = e.argmax(1); la = (e.max(1) > LM) & ((np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1) / e.max(1) > .3) | (e.max(1) > 3.2 * LM))
    if not la.any(): break
    i = np.where(la)[0]; a = k[i]; b = (a + 1) % 3; c = (a + 2) % 3; r = [x[~la] for x in (T, N, U, M, C)]
    def par(X): x = X[i]; q = np.arange(len(i)); md = (x[q, a] + x[q, b]) / 2; return np.concatenate([np.stack([x[q, a], md, x[q, c]], 1), np.stack([md, x[q, b], x[q, c]], 1)])
    T, N, U = np.concatenate([r[0], par(T)]), np.concatenate([r[1], par(N)]), np.concatenate([r[2], par(U)]); M = np.r_[r[3], M[i], M[i]]; C = np.r_[r[4], C[i], C[i]]
T, N, U, M, C = (np.concatenate([a, b]) for a, b in zip((T, N, U, M, C), resto)); N = N / (np.linalg.norm(N, axis=2, keepdims=True) + 1e-12)
if '--cuenta' in sys.argv:
    x = np.array([names[Cg[c]] for c in range(nc)])[C]; a, b = np.unique(x, return_counts=True)
    for i in np.argsort(-b)[:34]: print(a[i], b[i], end=' | ')
    print('\npartidos', len(T), 'hojas', verde[C].sum()); sys.exit()
print('partidos', len(T), '%.0fs' % (time.time() - t0))
# ---- luz ----
ocl = ~verde[C]; Tb = T[ocl]; Mb = M[ocl]; Cb = C[ocl]; bv = arma(Tb); pasa = (vidrio | luz)[Cb]; pasaL = pasa.astype(np.uint8); nada = np.zeros(len(Tb), np.uint8); nada[luz[Cb]] = 1; opaco = nada.copy()
media = np.array([np.mean((np.asarray(m['imgs'][x['tex']].resize((8, 8)), float) / 255) ** 2.2) if x['tex'] >= 0 else np.mean(x['col'][:3]) for x in mats]); alb = np.clip(media[Mb], .03, .75)
gn = np.cross(Tb[:, 1] - Tb[:, 0], Tb[:, 2] - Tb[:, 0]); gn /= np.linalg.norm(gn, axis=1, keepdims=True); cen = Tb.mean(1)
L, K = [], []
for c in np.where(luz & (cuenta > 0))[0]:
    d = B[c] - A[c]; k = int(d.argmax()); n = max(1, int(np.ceil(d[k] / .7))); fu = .34 if n == 1 else .30
    for i in range(n): p = (A[c] + B[c]) / 2; p[k] = A[c][k] + d[k] * (i + .5) / n; L.append(p); K.append((fu, .75 if d[1] < .06 and n == 1 else .0))
L = np.array(L, np.float32); K = np.array(K, np.float32); print('lámparas', len(L))
f32 = lambda x: np.asarray(x, np.float32)
D = dirs(40); z = np.zeros(len(Tb), np.float32); Ld = lamparas(bv, f32(cen), f32(gn), L, K, pasaL, 6.5); Rd, Rl = z.copy(), Ld * f32(alb)
for q in range(3):
    O = junta(bv, f32(cen), f32(gn), D, pasaL, Rd, Rl, 60., True); Rd = np.minimum(1, O[:, 1]) * f32(alb); Rl = (Ld + O[:, 2]) * f32(alb)
libre = O[:, 3]; Sc = np.zeros(len(T)); Sc[ocl] = O[:, 0]; Dc = np.zeros(len(T)); Dc[ocl] = O[:, 1]; Lc = np.full(len(T), 9.); Lc[ocl] = Ld + O[:, 2]; print('rebotes', '%.0fs' % (time.time() - t0))
# qué se ve desde afuera (sin contar lo que se ve por los vidrios) y qué no se ve nunca
O2 = junta(bv, f32(cen), f32(gn), dirs(64), opaco, z, z, 60., True); fu_ = np.zeros(len(T), bool); fu_[ocl] = (O2[:, 0] > .012) | (junta(bv, f32(cen), f32(gn), dirs(64), opaco, z, z, 60., False)[:, 1] > .015)
ocu = np.zeros(len(T), bool); ocu[ocl] = (libre < .03) & (tam[Cb] < .7)
print('nunca se ven', ocu.sum())
# puntos únicos (sitio + normal), corridos un poco hacia adentro de su cara
q = np.c_[np.round(T.reshape(-1, 3), 3), np.round(N.reshape(-1, 3), 1), np.repeat(verde[C], 3)]; _, ii, inv = np.unique(q, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); nu = len(ii)
ce = np.repeat(T.mean(1), 3, 0) - T.reshape(-1, 3); co = np.zeros((nu, 3)); np.add.at(co, inv, ce); co /= np.bincount(inv)[:, None]; l = np.linalg.norm(co, axis=1, keepdims=True); Pp = T.reshape(-1, 3)[ii] + co * np.minimum(.35, .05 / (l + 1e-9)); Np = N.reshape(-1, 3)[ii]; vv = np.repeat(verde[C], 3)[ii]
O = junta(bv, f32(Pp), f32(Np), dirs(64 if PC else 96), pasaL, Rd, Rl, 60., False); Ll = lamparas(bv, f32(Pp), f32(Np), L, K, pasaL, 6.5) + O[:, 2]
if vv.any(): Ll[vv] = Ll[vv] * .8 + lamparas(bv, f32(Pp[vv]), f32(-Np[vv]), L, K, pasaL, 6.5) * .5
S = np.clip(O[:, 0] * 1.05, 0, 1); Dd = np.clip(O[:, 1], 0, 1)
print('luz lista', '%.0fs' % (time.time() - t0), 'día', np.round(np.percentile(Dd, [5, 25, 50, 75, 95]), 2), 'lámparas', np.round(np.percentile(Ll, [5, 25, 50, 75, 95, 99]), 2))
em = np.repeat(brilla[C], 3); u8 = lambda x: np.clip(np.round(x * 255), 0, 255).astype(np.uint8)
LZ = np.stack([u8(S[inv]), u8(np.sqrt(Dd[inv])), u8(np.sqrt(np.clip(Ll[inv] / 2, 0, 1))), np.where(em, 255, 0).astype(np.uint8)], 1)
# un foco pegado a la punta de un paño grande no debe alumbrar el paño entero: cada punto, hasta el doble que el medio de
# las caras que lo tocan (según su tamaño, y parejo entre ellas para que no se marquen los bordes)
af = np.repeat(np.minimum(np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1), 4) + 1e-6, 3); Lm = np.bincount(inv, af * np.minimum(np.repeat(Lc, 3), 9)) / np.bincount(inv, af)
LZ[:, 2] = np.where(em | (Lm[inv] > 8), LZ[:, 2], np.minimum(LZ[:, 2], u8(np.sqrt(np.clip((Lm[inv] * 2 + .06) / 2, 0, 1)))))
# la cubierta: los paños de tejas se tapan unos a otros por milímetros y harían manchas; de arriba, todo el techo recibe
# la misma luz y mira hacia donde mira su cara. Lo demás de allá arriba (equipos, claraboyas) toma la del medio de su cara
alt = (N.reshape(-1, 3, 3)[:, :, 1].mean(1) > .3) & (T.mean(1)[:, 1] > 5.2); tj = np.repeat(alt & (teja | grupo('CUB__metal'))[C], 3); te = np.repeat(alt & (Sc > .5), 3)
LZ[te, 0] = np.maximum(LZ[te, 0], u8(np.clip(np.repeat(Sc, 3)[te] * 1.05, 0, 1))); LZ[te, 1] = np.maximum(LZ[te, 1], u8(np.sqrt(np.clip(np.repeat(Dc, 3)[te], 0, 1))))
if tj.any(): LZ[tj, 0] = np.maximum(LZ[tj, 0], 240); LZ[tj, 1] = np.maximum(LZ[tj, 1], u8(np.sqrt(np.median(np.repeat(Dc, 3)[te])))); LZ[tj, 2] = 0
print('cubierta', te.sum() // 3, tj.sum() // 3, 'normales', np.round(np.percentile(N.reshape(-1, 3)[tj][:, 1], [0, 5, 50, 95]), 2) if tj.any() else '')
col = np.array([x['col'][:3] if x['tex'] < 0 else [1, 1, 1] for x in mats]); capa = np.array([x['tex'] + 1 for x in mats]); alf = np.array([x['col'][3] for x in mats])
CO = np.concatenate([u8(np.sqrt(np.clip(col[M], 0, 1))), u8(alf[M])[:, None]], 1).repeat(3, 0)
# cada teja con su tono
h = verde[C]; ton = np.random.default_rng(3).uniform(.9, 1.07, nc)[C]; tz = np.repeat(teja[C], 3); CO[tz, :3] = np.clip(CO[tz, :3] * np.repeat(ton, 3)[tz, None], 0, 255)
def junto(n, sel):
    if not sel.any(): return
    t = np.repeat(sel, 3); p = T.reshape(-1, 3)[t]; nn = np.round(N.reshape(-1, 3)[t] * 127).astype(np.int8); uv = U.reshape(-1, 2)[t].copy()
    # las repeticiones de la textura no cambian nada: cada cara se corre a su sitio más cercano al cero
    b = np.floor(uv.reshape(-1, 3, 2).min(1)); uv -= np.repeat(b, 3, 0); uv = np.clip(np.round(uv * 1024), -32768, 32767).astype(np.int16); la = capa[M][sel].repeat(3)
    uv[la == 0] = 0; mi, ma = p.min(0), p.max(0); pq = np.round((p - mi) / np.maximum(ma - mi, 1e-6) * 65535).astype(np.uint16)
    V = np.zeros(len(p), dtype=[('p', '<u2', 4), ('n', 'i1', 4), ('u', '<i2', 2), ('c', 'u1', 4), ('l', 'u1', 4)]); V['p'][:, :3] = pq; V['n'][:, :3] = nn; V['n'][:, 3] = la; V['u'] = uv; V['c'] = CO[t]; V['l'] = LZ[t]
    w, ix = np.unique(V.view(np.dtype((np.void, V.dtype.itemsize))), return_inverse=True); ix = ix.ravel().astype(np.uint32)
    # orden de primera aparición (comprime mejor)
    _, pr = np.unique(ix, return_index=True); o = np.argsort(pr); r = np.empty(len(o), np.uint32); r[o] = np.arange(len(o)); ix = r[ix]; w = w[o].view(V.dtype).ravel()
    base = f'{sal}/{ver}-{n}'; open(base + '.v', 'wb').write(w.tobytes()); open(base + '.i', 'wb').write(ix.astype('<u4').tobytes()); json.dump(dict(n=len(w), ni=len(ix), min=mi.tolist(), max=ma.tolist()), open(base + '.json', 'w')); print('  %-14s %6d triángulos %6d vértices' % (n, len(ix) // 3, len(w)))
os.makedirs(sal, exist_ok=True); fij = ((mu[C] < 0) | LEJ) & ~ocu; vi = vidrio[C]
junto('hojas', h & fij); junto('vidrio', vi & fij)
if LEJ: junto('casa', ~h & ~vi & fij & fu_)
else:
    zo = np.where(T.mean(1)[:, 1] > 2.5, 1, 0); junto('casa', ~h & ~vi & fij & fu_); [junto('dentro%d' % k, ~h & ~vi & fij & ~fu_ & (zo == k)) for k in (0, 1)]
    for i, p in enumerate(m['piezas']):
        if p['t'] == 'giro': junto('p' + str(i), mu[C] == i)
print('listo %.0fs' % (time.time() - t0))
