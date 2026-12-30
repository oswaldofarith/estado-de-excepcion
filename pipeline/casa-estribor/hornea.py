# Paso 3: reduce, parte en piezas (lejos, afuera, adentro, hojas, vidrio, puertas) y hornea la luz por vértice.
# Uso: python3 -I hornea.py l.pkl mapas.npz carpeta_salida pc|tel|lejos
import sys, os, pickle, json, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, fast_simplification as fs
from rayos import arma, dirs, junta, lamparas
from mapas import VERDE
ent, _, sal, ver = sys.argv[1:5]; PC, TEL, LEJ = ver == 'pc', ver == 'tel', ver == 'lejos'
t0 = time.time(); m = pickle.load(open(ent, 'rb')); P, N, U, F, M, C = m['P'], m['N'], m['U'], m['F'], m['M'], m['C']; A, B, Cm, Cg = m['A'], m['B'], m['Cm'], m['Cg']; mats = m['mats']; mn = [x['name'] for x in mats]; names = m['names']
nc = len(A); mu = np.r_[m['mueve'], np.full(nc - len(m['mueve']), -1)]; rng = np.random.default_rng(7)
mat = lambda *n: np.isin(Cm, [i for i, x in enumerate(mn) if x in n]); grupo = lambda g: np.isin(Cg, [i for i, x in enumerate(names) if x.startswith(g)])
verde = mat(*VERDE); vidrio = mat('vidrio', 'vidriohumo', 'cortina'); luz = mat('luz', 'luz2'); tam = np.linalg.norm(B - A, axis=1)
# cuántos triángulos tiene cada pieza y cuáles se quedan
ord_ = np.argsort(C, kind='stable'); lim = np.searchsorted(C[ord_], np.arange(nc + 1)); cuenta = np.diff(lim)
FRAC = {'pc': {'pa__planta': 7, 'pa__plantaC': 8, 'pb__planta': 3, 'pb__plantaO': 2, 'terreno__planta': 3, 'terreno__plantaC': 2, 'terreno__mangoH': 2.2, 'terreno__mangoN': 2, 'terreno__plata': 1.6, 'terreno__flor': 5, 'terreno__floreb': 3, 'terreno__tallo': 1.5, 'terreno__agave': 1.3},
        'tel': {'pa__planta': 26, 'pa__plantaC': 30, 'pb__planta': 9, 'pb__plantaO': 4, 'pb__plantaC': 2, 'terreno__planta': 9, 'terreno__plantaC': 6, 'terreno__plantaV': 3, 'terreno__plantaO': 2, 'terreno__mangoH': 6, 'terreno__mangoN': 6, 'terreno__mangoF': 2, 'terreno__mangoV': 2, 'terreno__plata': 4, 'terreno__flor': 14, 'terreno__floreb': 6, 'terreno__tallo': 4, 'terreno__agave': 3, 'terreno__bijao': 2},
        'lejos': {'pa__planta': 90, 'pa__plantaC': 90, 'terreno__planta': 26, 'terreno__mangoH': 9, 'terreno__plata': 10, 'terreno__agave': 8, 'terreno__bijao': 5}}[ver]
OBJ = {'pc': {'mangoH': 14, 'plata': 12, 'mangoN': 12, 'mangoF': 24, 'mangoV': 24, 'agave': 14, 'planta': 12}, 'tel': {'mangoH': 8, 'plata': 8, 'mangoN': 8, 'mangoF': 12, 'mangoV': 12, 'agave': 8, 'planta': 6, 'plantaO': 24, 'plantaV': 14, 'bijao': 12, 'plantaB': 14}, 'lejos': {'mangoH': 6, 'plata': 6, 'agave': 4, 'planta': 4, 'bijao': 6}}[ver]
queda = np.ones(nc, bool); esc = np.ones(nc)
for i, n in enumerate(names):
    c = np.where((Cg == i) & verde)[0]
    if not len(c): continue
    f = FRAC.get(n, 1 if not LEJ else 1e9)
    if PC and n in FRAC: f *= 1.9
    if f > 1:
        # las hojas más grandes tienen más chance de quedar, y las que quedan crecen para tapar lo mismo
        w = tam[c] ** 1.2; k = max(1, int(len(c) / f)) if f < 1e8 else 0; queda[c] = False
        if k: e = rng.choice(c, k, False, w / w.sum()); queda[e] = True; esc[e] = min(2.6 if PC else 3.6 if TEL else 5, f ** .5 * .9)
if TEL: queda &= verde | luz | (tam > .13) | (mu >= 0)
if LEJ: queda &= (verde | (tam > .9)) & (mu < 0) & ~mat('cortina', 'sabana', 'alfombra', 'cuadro', 'alffra', 'alfred')
if LEJ: queda &= verde | grupo('cubierta') | grupo('terreno') | (tam > 1.6)
def suaviza(p, f, ang=42):
    """normales por esquina: junta caras vecinas que forman menos de ang grados"""
    g = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]); u = g / (np.linalg.norm(g, axis=1, keepdims=True) + 1e-15); co = np.cos(np.radians(ang)); de = [[] for _ in p]
    for t, tr in enumerate(f):
        for q in tr: de[q].append(t)
    o = np.zeros((len(f), 3, 3))
    for t, tr in enumerate(f):
        for k, q in enumerate(tr):
            v = np.array(de[q]); s = v[(u[v] @ u[t]) > co]; w = g[s].sum(0); o[t, k] = w / (np.linalg.norm(w) + 1e-15)
    return o
TT, TN, TU, TM, TC = [], [], [], [], []
masa = []  # piezas sin reducir: van juntas
for c in np.where(queda & (cuenta > 0))[0]:
    n = cuenta[c]; nom = mn[Cm[c]]; ob = None
    if verde[c]: ob = OBJ.get(nom)
    elif mats[Cm[c]]['tex'] < 0 and not vidrio[c]:
        if n > 60: ob = max(20, int(n * ((.55 if n > 200 else .75) if PC else .22 if TEL else .1)))
        elif n > 24 and not PC: ob = 16
    if ob is None or ob >= n: masa.append(c); continue
    tr = ord_[lim[c]:lim[c + 1]]; ids = F[tr]; q = np.round(P[ids.ravel()], 4); p, inv = np.unique(q, axis=0, return_inverse=True); f = inv.reshape(-1, 3)
    try: p2, f2 = fs.simplify(p.astype(np.float32), f.astype(np.int32), target_count=int(ob), agg=3)
    except Exception: masa.append(c); continue
    if len(f2) < 2: masa.append(c); continue
    p2 = p2.astype(float)
    if esc[c] != 1: o = p2.mean(0); p2 = o + (p2 - o) * esc[c]
    TT.append(p2[f2]); TN.append(suaviza(p2, f2)); TU.append(np.zeros((len(f2), 3, 2))); TM.append(np.full(len(f2), Cm[c])); TC.append(np.full(len(f2), c))
s = np.isin(C, masa); t = P[F[s]]; k = esc[C[s]][:, None, None]; o = ((A + B) / 2)[C[s]][:, None]; TT.append(np.where(k != 1, o + (t - o) * k, t)); TN.append(N[F[s]]); TU.append(U[F[s]]); TM.append(M[s]); TC.append(C[s])
T, N, U, M, C = (np.concatenate(x) for x in (TT, TN, TU, TM, TC))
g = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); ar = np.linalg.norm(g, axis=1); ok = ar > 1e-7; T, N, U, M, C, g = T[ok], N[ok], U[ok], M[ok], C[ok], g[ok]
mal = (g * N.sum(1)).sum(1) < 0; print('caras al revés', mal.sum(), 'de', len(mal)); T[mal] = T[mal][:, [0, 2, 1]]; N[mal] = N[mal][:, [0, 2, 1]]; U[mal] = U[mal][:, [0, 2, 1]]
print(ver, 'triángulos', len(T), 'hojas', verde[C].sum(), 'casa', (~verde[C]).sum(), '%.0fs' % (time.time() - t0))
# las caras grandes se parten para que la luz tenga dónde cambiar
LM = {'pc': 1.15, 'tel': 2.3, 'lejos': 6.}[ver]; tes = ~verde[C] & ~vidrio[C]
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
Np = np.where(vv[:, None], [0, 1, 0], Np)
O = junta(bv, f32(Pp), f32(Np), dirs(64 if PC else 96), pasaL, Rd, Rl, 60., False); Ll = lamparas(bv, f32(Pp), f32(Np), L, K, pasaL, 6.5) + O[:, 2]
if vv.any(): Ll[vv] = Ll[vv] * .8 + lamparas(bv, f32(Pp[vv]), f32(-Np[vv]), L, K, pasaL, 6.5) * .5
S = np.clip(O[:, 0] * 1.05, 0, 1); Dd = np.clip(O[:, 1], 0, 1)
print('luz lista', '%.0fs' % (time.time() - t0), 'día', np.round(np.percentile(Dd, [5, 25, 50, 75, 95]), 2), 'lámparas', np.round(np.percentile(Ll, [5, 25, 50, 75, 95, 99]), 2))
em = np.repeat(luz[C], 3); u8 = lambda x: np.clip(np.round(x * 255), 0, 255).astype(np.uint8)
LZ = np.stack([u8(S[inv]), u8(np.sqrt(Dd[inv])), u8(np.sqrt(np.clip(Ll[inv] / 2, 0, 1))), np.where(em, 255, 0).astype(np.uint8)], 1)
# un foco pegado a la punta de un paño grande no debe alumbrar el paño entero: cada punto, hasta el doble que el medio de
# las caras que lo tocan (según su tamaño, y parejo entre ellas para que no se marquen los bordes)
af = np.repeat(np.minimum(np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1), 4) + 1e-6, 3); Lm = np.bincount(inv, af * np.minimum(np.repeat(Lc, 3), 9)) / np.bincount(inv, af)
LZ[:, 2] = np.where(em | (Lm[inv] > 8), LZ[:, 2], np.minimum(LZ[:, 2], u8(np.sqrt(np.clip((Lm[inv] * 2 + .06) / 2, 0, 1)))))
# la cubierta: los paños de tejas se tapan unos a otros por milímetros y harían manchas; de arriba, todo el techo recibe
# la misma luz y mira hacia donde mira su cara. Lo demás de allá arriba (equipos, claraboyas) toma la del medio de su cara
alt = (N.reshape(-1, 3, 3)[:, :, 1].mean(1) > .3) & (T.mean(1)[:, 1] > 5.5); tj = np.repeat(alt & grupo('cubierta')[C], 3); te = np.repeat(alt & (T.mean(1)[:, 1] > 6.4) & (Sc > .5), 3)
LZ[te, 0] = np.maximum(LZ[te, 0], u8(np.clip(np.repeat(Sc, 3)[te] * 1.05, 0, 1))); LZ[te, 1] = np.maximum(LZ[te, 1], u8(np.sqrt(np.clip(np.repeat(Dc, 3)[te], 0, 1))))
if tj.any(): LZ[tj, 0] = np.maximum(LZ[tj, 0], 240); LZ[tj, 1] = np.maximum(LZ[tj, 1], u8(np.sqrt(np.median(np.repeat(Dc, 3)[te])))); LZ[tj, 2] = 0
print('cubierta', te.sum() // 3, tj.sum() // 3, 'normales', np.round(np.percentile(N.reshape(-1, 3)[tj][:, 1], [0, 5, 50, 95]), 2) if tj.any() else '')
col = np.array([x['col'][:3] if x['tex'] < 0 else [1, 1, 1] for x in mats]); capa = np.array([x['tex'] + 1 for x in mats]); alf = np.array([x['col'][3] for x in mats])
CO = np.concatenate([u8(np.sqrt(np.clip(col[M], 0, 1))), u8(alf[M])[:, None]], 1).repeat(3, 0)
# variedad: cada hoja con su tono
h = verde[C]; ton = np.random.default_rng(3).uniform(.86, 1.12, nc)[C]; CO[np.repeat(h, 3), :3] = np.clip(CO[np.repeat(h, 3), :3] * np.repeat(ton[h], 3)[:, None], 0, 255)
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
os.makedirs(sal, exist_ok=True); fij = (mu[C] < 0) & ~ocu; vi = vidrio[C]
junto('hojas', h & fij); junto('vidrio', vi & fij)
if LEJ: junto('casa', ~h & ~vi & fij & fu_)
else:
    zo = np.where(T.mean(1)[:, 1] > 3.6, 1, 0); junto('casa', ~h & ~vi & fij & fu_); [junto('dentro%d' % k, ~h & ~vi & fij & ~fu_ & (zo == k)) for k in (0, 1)]
    for i, p in enumerate(m['piezas']):
        if p['t'] == 'giro': junto('p' + str(i), mu[C] == i)
print('listo %.0fs' % (time.time() - t0))
