// Ceibo Chongón: la camioneta grande de tres filas del juego. Diseño propio (marca y modelo inventados, sin logos ni
// rasgos de ningún carro real), modelado aquí con números como el Ceibo Estero (pipeline/ceibo-estero.mjs):
// carrocería por secciones, ventanas, luces, juntas y guardafangos cortados exactos, ruedas, espejos, barras,
// estribos, interior con tres filas de asientos, motor bajo el capó y baúl. Las cuatro puertas, el capó y la
// compuerta de atrás van aparte y se abren. Escribe public/carros3d/m_ceibo_chongon.json en el formato de src/car3d.js.
//
//   TOOLS=/tmp/tools/node_modules node pipeline/ceibo-chongon.mjs      (meshoptimizer no es dependencia del juego)
//   TOOLS=… OPEN=todo DOOR=1 node pipeline/ceibo-vista.mjs public/carros3d/m_ceibo_chongon.json /tmp/chongon.png
//
// Convención del juego: largo en X con la trompa hacia +X, alto en Y desde el suelo, ancho en Z; el conductor va en −Z.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Mesh, loft, region, band, cut, refine, border, hexa, box, tube, lathe, smoothNormals, encodePart, clamp, lerp, sstep, se, rInt, smin } from './ceibo-malla.mjs';

const TOOLS = process.env.TOOLS || path.resolve('node_modules');
const { MeshoptEncoder, MeshoptSimplifier } = await import(pathToFileURL(path.join(TOOLS, 'meshoptimizer/index.js')).href);
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const ID = 'm_ceibo_chongon';

// ---------- materiales: [código de papel (car3d.js), r, g, b] ----------
const MAT = {
  paint: [1, 255, 255, 255], glass: [2, 26, 37, 47], black: [2, 12, 13, 15], chrome: [3, 231, 231, 231], silver: [3, 176, 180, 185],
  dark: [4, 27, 28, 30], gap: [4, 6, 6, 7], well: [4, 11, 11, 12], inner: [4, 38, 39, 42], rail: [4, 20, 21, 23],
  tire: [5, 36, 36, 38], rim: [6, 212, 215, 219], rimdark: [6, 28, 29, 32], disc: [0, 118, 120, 124], caliper: [0, 196, 78, 30],
  plate: [7, 238, 238, 232], head: [8, 255, 251, 224], tail: [9, 163, 32, 32],
  seat: [0, 122, 104, 84], seat2: [0, 92, 78, 64], trim: [0, 58, 58, 62], carpet: [0, 44, 44, 48], screen: [2, 30, 58, 86], refl: [0, 150, 22, 18],
  engine: [0, 52, 54, 58], cover: [0, 30, 31, 34], cap: [0, 214, 170, 40], fluid: [0, 60, 110, 170],
};

// ---------- medidas ----------
const XF = 2.65, XR = -2.65;        // trompa y cola (5,30 m de largo)
const AXF = 1.7, AXR = -1.37;       // ejes (3,07 m entre ejes)
const WR = 0.405, RA = 0.485;       // radio de la rueda y del guardafango
const TRACK = 0.865, ZIN = 0.56;    // centro de la rueda en Z; hasta dónde entra el hueco de la rueda
const HW = 0.985;                   // medio ancho de los costados (con los guardafangos pasa de 1 m)
const X_HF = 2.51, X_TF = -2.58;    // dónde el capó dobla hacia la trompa y la cola hacia abajo
const YTF = 0.74, YTR = 0.66;       // altura de la punta de la trompa y de la cola (el parachoques)
const X_CW = 1.28, YB = 0.27;       // base del parabrisas; altura del piso de la carrocería
const XN0 = 1.85, XT0 = -1.95;       // desde dónde se cierran la trompa y la cola vistas desde arriba

// ---------- carrocería baja: curvas ----------
const wBase = (x) => HW * (1 - 0.01 * ((x + 0.1) / 1.8) ** 2);
const wMax = (x) => {
  if (x > XN0) return wBase(XN0) * se((x - XN0) / (XF - XN0), 4.2);
  if (x < XT0) return wBase(XT0) * se((XT0 - x) / (XT0 - XR), 5);
  return wBase(x);
};
// filo de arriba (hombro): del capó por los costados hasta la cola
const wsF = (x) => {
  const w = wMax(x), base = w - 0.045;
  if (x > 1.25) return lerp(base, 0.86 * w, sstep(1.35, 2.45, x));
  if (x < -2.0) return lerp(base, 0.9 * w, sstep(-2.0, -2.55, x));
  return base;
};
const YS_COWL = 1.26, BELT = 0.01, YS_TAIL = YS_COWL + (X_CW - X_TF) * BELT, HOOD_DROP = 0.05, YS_HF = YS_COWL - HOOD_DROP;
const HOOD_SL = HOOD_DROP * 1.5 / (X_HF - X_CW);   // pendiente del capó al llegar a la trompa
const ysF = (x) => {
  if (x >= X_HF) { const u = (x - X_HF) / (XF - X_HF); return YTF + (YS_HF - YTF) * se(u, 3.0) - HOOD_SL * (x - X_HF) * (1 - u) ** 2; }
  if (x > X_CW) { const t = (x - X_CW) / (X_HF - X_CW); return YS_COWL - HOOD_DROP * (0.5 * t + 0.5 * t * t); }
  if (x > X_TF) return YS_COWL + (X_CW - x) * BELT;
  { const u = (X_TF - x) / (X_TF - XR); return YTR + (YS_TAIL - YTR) * se(u, 3.4) + BELT * (X_TF - x) * (1 - u) ** 2; }
};
const ybF = (x) => {
  if (x > XF - 0.36) return YTF - (YTF - YB) * se((x - (XF - 0.36)) / 0.36, 3.0);
  if (x < XR + 0.4) return YTR - (YTR - (YB + 0.01)) * se((XR + 0.4 - x) / 0.4, 2.6);
  return YB + 0.01 * sstep(-1.5, -2.2, x);
};
const fmF = (x) => 0.5 - 0.1 * sstep(1.9, X_HF, x) - 0.12 * sstep(-2.0, X_TF, x);
const ymF = (x) => { const b = ybF(x); return b + (ysF(x) - b) * fmF(x); };
const tuckF = (x) => 0.035 + 0.2 * sstep(1.9, XF, x) + 0.1 * sstep(-2.0, XR, x);
const domeF = (x) => Math.max(sstep(1.85, 2.4, x), sstep(-2.05, -2.5, x));
const crownF = (x) => Math.max(0.02 * wsF(x) / 0.8, x >= X_HF ? 0 : x > X_CW ? 0.045 * Math.pow(1 - (x - X_CW) / (X_HF - X_CW), 0.8) : x > X_TF ? 0.03 : 0);
// lomo del capó: una franja ancha un poco más alta al centro, que se pierde antes de la trompa
const bulge = (x, z) => 0.02 * sstep(0.56, 0.3, Math.abs(z)) * sstep(X_HF - 0.02, X_HF - 0.4, x) * sstep(X_CW - 0.3, X_CW, x);
// ensanche de los guardafangos
const flare = (x, y) => {
  let f = 0;
  for (const xa of [AXF, AXR]) {
    const d = Math.hypot(x - xa, y - WR) - RA;
    f = Math.max(f, d <= 0 ? 1 : d < 0.15 ? (1 - d / 0.15) ** 2 : 0);
  }
  return 0.032 * f;
};
// costado: z a la altura y en la estación x
const zSide = (x, y) => {
  const w = wMax(x), ym = ymF(x), ys = ysF(x), yb = ybF(x);
  let z;
  if (y >= ym) {
    const h = clamp((y - ym) / Math.max(1e-6, ys - ym), 0, 1), lam = domeF(x);
    z = wsF(x) + (w - wsF(x)) * ((1 - lam) * (1 - Math.pow(h, 1.25)) + lam * se(h, 2.3));
  } else { const k = clamp((ym - y) / Math.max(1e-6, ym - yb - 0.05), 0, 1); z = w * (1 - tuckF(x) * Math.pow(k, 1.3)); }
  return z + flare(x, y) * (w / HW);
};
const N_FLOOR = 1, N_SILL = 2, N_LOW = 5, N_UP = 8, N_TOP = 9;
function lowSection(x) {
  const pts = [], yb = ybF(x), ym = ymF(x), ys = ysF(x), ws = wsF(x), r = Math.min(0.05, (ym - yb) * 0.5);
  const ysill = yb + r, zs = zSide(x, ysill);
  for (let i = 0; i <= N_FLOOR; i++) pts.push([Math.max(0, zs - r) * (i / N_FLOOR), yb]);
  for (let i = 1; i <= N_SILL; i++) { const a = (i / N_SILL) * Math.PI / 2; pts.push([Math.max(0, zs - r) + Math.min(r, zs) * Math.sin(a), yb + r * (1 - Math.cos(a))]); }
  for (let i = 1; i <= N_LOW; i++) { const y = lerp(ysill, ym, i / N_LOW); pts.push([zSide(x, y), y]); }
  for (let i = 1; i <= N_UP; i++) { const y = lerp(ym, ys, i / N_UP); pts.push([zSide(x, y), y]); }
  // arriba: del filo al centro, con una franja angosta para la junta del capó
  const c = crownF(x), g0 = Math.min(0.014, ws * 0.2), g1 = Math.min(0.021, ws * 0.3);
  const zt = [ws - g0, ws - g1];
  for (let i = 2; i <= N_TOP - 1; i++) zt.push((ws - g1) * (1 - (i - 1) / (N_TOP - 2)));
  zt[zt.length - 1] = 0;
  for (const z of zt) pts.push([z, ys + c * (1 - Math.pow(ws > 1e-6 ? z / ws : 0, 2.4)) + bulge(x, z)]);
  return pts;
}
const LOW_TAGS = [...Array(N_FLOOR).fill('floor'), ...Array(N_SILL).fill('sill'), ...Array(N_LOW + N_UP).fill('side'), 'top', 'hoodgap', ...Array(N_TOP - 2).fill('top')];
function lowStations() {
  const xs = [], E = 0.8;
  const NT = 16, NN = 18;
  for (let i = 0; i < NT; i++) xs.push(XR + E * (1 - Math.cos((i / NT) * Math.PI / 2)));
  const a = XR + E, b = XF - E, n = Math.round((b - a) / 0.12);
  for (let i = 0; i <= n; i++) xs.push(lerp(a, b, i / n));
  for (let i = NN - 1; i >= 0; i--) xs.push(XF - E * (1 - Math.cos((i / NN) * Math.PI / 2)));
  xs.push(X_HF, X_TF, X_CW);   // que haya estación justo en los cruces de los filos
  return [...new Set(xs.map((v) => +v.toFixed(5)))].sort((p, q) => p - q);
}

// ---------- cabina: curvas ----------
const X_BK = -2.37;                 // donde el techo dobla hacia la luneta
const TC = (x) => {
  const wsh = 1.27 + (1.3 - x) * 0.95;                                      // parabrisas
  const roof = x > 0 ? 1.892 - 0.04 * (x / 0.7) ** 2 : 1.892 - 0.03 * (-x / 2.4) ** 2;
  const back = 1.845 - (X_BK - x) * 2.5;                                    // luneta, casi parada
  return smin(smin(wsh, roof, 0.04), back, 0.035);
};
const cabCrown = (x) => 0.05 + 0.075 * sstep(0.65, 1.3, x) + 0.04 * sstep(X_BK, -2.6, x);
const TUM = 0.21, RF = 0.06;
const cabGeo = (x) => {
  const ys = ysF(x), yB = ys - 0.03, wB = wsF(x) - 0.014;
  const yre0 = TC(x) - cabCrown(x);
  const yw0 = yre0 - RF * 0.6;                       // donde termina la pared y empieza la curva del techo
  const yw = Math.max(yw0, yB + 0.01), yre = yw + RF * 0.6;
  const zw = wB - Math.max(0, yw - ys) * TUM;       // z de la pared arriba
  // adelante del parabrisas y atrás de la luneta la cabina se hunde bajo la carrocería (el centro sigue a TC)
  const sink = Math.max(0, yB + 0.01 - yw0);
  return { ys, yB: yB - sink, wB, yw0, yw: yw - sink, yre: yre - sink, zw, zt: Math.max(0.02, zw - RF), cr: cabCrown(x) };
};
const N_CS = 4, N_CF = 3, N_CT = 6;
function cabSection(x) {
  const g = cabGeo(x), pts = [];
  for (let i = 0; i <= N_CS; i++) { const y = lerp(g.yB, g.yw, i / N_CS); pts.push([g.wB - Math.max(0, y - g.ys) * TUM, y]); }
  for (let i = 1; i <= N_CF; i++) { const a = (i / N_CF) * Math.PI / 2; pts.push([g.zw - (g.zw - g.zt) * (1 - Math.cos(a)), g.yw + (g.yre - g.yw) * Math.sin(a)]); }
  for (let i = 1; i <= N_CT; i++) { const z = g.zt * (1 - i / N_CT); pts.push([z, g.yre + g.cr * (1 - Math.pow(z / g.zt, 2.2))]); }
  return pts;
}
const CAB_TAGS = [...Array(N_CS).fill('cside'), ...Array(N_CF).fill('cfil'), ...Array(N_CT).fill('ctop')];
const roofY = (x, z) => { const g = cabGeo(x); return g.yre + g.cr * (1 - Math.pow(clamp(Math.abs(z) / g.zt, 0, 1), 2.2)); };
const X_C0 = 1.45, X_C1 = -2.585;

// ---------- armar ----------
const mesh = new Mesh();
loft(mesh, lowStations(), lowSection, LOW_TAGS, { grp: 'low', m: 'paint', part: 'body' });
{
  const xs = [];
  const n = Math.round((X_C0 - X_C1) / 0.1);
  for (let i = 0; i <= n; i++) xs.push(lerp(X_C1, X_C0, i / n));
  xs.push(X_BK);
  xs.sort((p, q) => p - q);
  loft(mesh, xs, cabSection, CAB_TAGS, { grp: 'cab', m: 'paint', part: 'body' });
}
const P = mesh.P;
const setM = (list, m) => { for (const t of list) t.m = m; return list; };
const kill = (list) => { for (const t of list) t.dead = true; mesh.T = mesh.T.filter((t) => !t.dead); };
const cz = (t) => (P[t.a * 3 + 2] + P[t.b * 3 + 2] + P[t.c * 3 + 2]) / 3;
const cx = (t) => (P[t.a * 3] + P[t.b * 3] + P[t.c * 3]) / 3;
const cy = (t) => (P[t.a * 3 + 1] + P[t.b * 3 + 1] + P[t.c * 3 + 1]) / 3;
const isLow = (t) => t.grp === 'low', isCab = (t) => t.grp === 'cab';
const lowSide = (t) => t.grp === 'low' && t.tag === 'side';

// lo de la carrocería baja que queda tapado por la cabina
kill(mesh.T.filter((t) => isLow(t) && (t.tag === 'top' || t.tag === 'hoodgap') && [t.a, t.b, t.c].every((i) => {
  const x = P[i * 3], z = Math.abs(P[i * 3 + 2]);
  return x < 1.06 && x > -2.47 && z < wsF(x) - 0.05;
})));
// piso y estribo: plástico oscuro
setM(mesh.T.filter((t) => isLow(t) && (t.tag === 'floor' || t.tag === 'sill') && ((cx(t) < 1.95 && cx(t) > -2.0) || cy(t) < YB + 0.06)), 'dark');
const lowSkin = (t) => t.grp === 'low' && (t.tag === 'side' || cx(t) < X_TF || ((t.tag === 'sill' || t.tag === 'floor') && (cx(t) >= 1.95 || cx(t) <= -2.0) && t.m === 'paint'));
// junta del capó: la franja angosta junto al filo (de la base del parabrisas a la trompa) y la línea de adelante
const xHood = (z) => 2.475 - 0.2 * Math.pow(Math.abs(z) / 0.86, 2.4);
let X_HC = 2.3; for (let k = 0; k < 30; k++) X_HC = xHood(wsF(X_HC) - 0.017);       // donde la junta de la trompa llega al filo
const xCowl = (z) => X_C0 - 0.01 - 0.14 * (Math.abs(z) / 0.94) ** 2;                 // borde de atrás del capó
for (const t of mesh.T) if (t.tag === 'hoodgap') { t.m = cx(t) > 1.2 && cx(t) < X_HC ? 'gap' : 'paint'; }
setM(band(mesh, (t) => isLow(t) && t.tag === 'top' && cx(t) > 2.0, (x, y, z) => x - xHood(z), 0.0045, 0.2), 'gap');

// ----- huecos de las ruedas -----
const dAx = (x, y) => Math.min(Math.hypot(x - AXF, y - WR), Math.hypot(x - AXR, y - WR));
const fArch = (x, y, z) => Math.max(dAx(x, y) - RA, ZIN - Math.abs(z));
{
  const inside = region(mesh, isLow, fArch, 0.16);
  for (const t of inside) t.hole = true;
  const edges = border(mesh, (t) => t.hole, (t) => isLow(t) && !t.hole);
  for (const [i, j] of edges) {
    const a = mesh.p(i), b = mesh.p(j);
    if (Math.abs(a[2]) < ZIN + 0.012 && Math.abs(b[2]) < ZIN + 0.012) continue;
    if (dAx(a[0], a[1]) < RA - 0.02 && dAx(b[0], b[1]) < RA - 0.02) continue; // el corte del piso
    const s = Math.sign(a[2]), xa = Math.abs(a[0] - AXF) < 1 ? AXF : AXR;
    const a2 = mesh.v(a[0], a[1], s * ZIN), b2 = mesh.v(b[0], b[1], s * ZIN);
    const t = { a: i, b: j, c: b2 };
    const n = mesh.normal(t), m = [(a[0] + b[0]) / 2 - xa, (a[1] + b[1]) / 2 - WR];   // que mire hacia el eje
    const at = { grp: 'well', m: 'well', part: 'body' };
    if (n[0] * m[0] + n[1] * m[1] < 0) { mesh.tri(i, j, b2, at); mesh.tri(i, b2, a2, at); } else { mesh.tri(j, i, a2, at); mesh.tri(j, a2, b2, at); }
  }
  kill(inside);
  // fondo del hueco
  for (const xa of [AXF, AXR]) for (const s of [1, -1]) {
    const c = mesh.v(xa, WR + 0.1, s * ZIN), N = 20, a0 = Math.asin((YB - WR) / RA), ring = [];
    for (let k = 0; k <= N; k++) { const a = lerp(a0, Math.PI - a0, k / N); ring.push(mesh.v(xa + RA * Math.cos(a), WR + RA * Math.sin(a), s * ZIN)); }
    for (let k = 0; k < N; k++) s > 0 ? mesh.tri(c, ring[k], ring[k + 1], { grp: 'well', m: 'well', part: 'body' }) : mesh.tri(c, ring[k + 1], ring[k], { grp: 'well', m: 'well', part: 'body' });
  }
}

// ----- plástico de los guardafangos, del estribo y del parachoques de atrás -----
const yClad = (x) => 0.43 + 0.27 * sstep(-2.05, -2.5, x);
const fClad = (x, y) => Math.min(dAx(x, y) - (RA + 0.062), y - yClad(x));
setM(region(mesh, lowSkin, fClad, 0.16), 'dark');

// ----- trompa: luces altas en las esquinas, frente liso y una parrilla baja de listones parados -----
const front = (t) => t.grp === 'low' && cx(t) > 2.0 && (t.tag === 'side' || t.tag === 'sill' || t.tag === 'floor' || cx(t) > xHood(cz(t)) + 0.0045);   // la cara de la trompa: más abajo de la punta es 'floor', más arriba 'top'
const Y_HM = 1.07, Y_H = [Y_HM + 0.03, Y_HM - 0.03], H_BAR = 0.018;
const fPod = (x, y, z) => rInt(rInt(Math.abs(y - Y_HM) - 0.066, 0.47 - Math.abs(z) + 0.5 * (y - Y_HM), 0.014), 2.27 - x + 0.5 * (y - Y_HM), 0.014);
setM(region(mesh, front, fPod, 0.07), 'black');
for (const yk of Y_H) {
  const fBar = (x, y, z) => rInt(rInt(Math.abs(y - yk) - H_BAR, 0.505 - Math.abs(z) + 0.5 * (yk - Y_HM), 0.006), 2.305 - x + 0.5 * (yk - Y_HM), 0.006);
  for (const t of region(mesh, front, fBar, 0.035)) { t.m = 'head'; t.part = 'head'; }
}
// una línea negra delgada une las dos luces
setM(region(mesh, (t) => front(t) && t.m === 'paint', (x, y, z) => rInt(Math.abs(y - Y_HM) - 0.013, Math.abs(z) - 0.5, 0.004), 0.04), 'black');
// parrilla baja (los listones del color del carro van como piezas sueltas), protector plateado y neblineros
const lowEnd = (sg) => (t) => t.grp === 'low' && (t.tag === 'side' || t.tag === 'sill' || t.tag === 'floor') && sg * cx(t) > 1.95;
const G_Y0 = 0.5, G_Y1 = 0.88, gHalf = (y) => 0.52 + 0.3 * (y - G_Y0);
const fGrille = (x, y, z) => rInt(Math.abs(y - (G_Y0 + G_Y1) / 2) - (G_Y1 - G_Y0) / 2, Math.abs(z) - gHalf(y), 0.04);
setM(region(mesh, front, fGrille, 0.09), 'black');
const fSkid = (x, y, z) => rInt(rInt(y - 0.455, Math.abs(z) - (0.58 - 0.8 * (y - 0.34)), 0.012), 2.36 - x, 0.01);
setM(region(mesh, lowEnd(1), fSkid, 0.14), 'silver');
const fogZ = (y, z) => Math.abs(z) - 0.8 + 0.2 * (y - 0.62);
setM(region(mesh, front, (x, y, z) => rInt(Math.abs(y - 0.62) - 0.085, Math.abs(fogZ(y, z)) - 0.036, 0.012), 0.05), 'black');
for (const t of region(mesh, front, (x, y, z) => rInt(Math.abs(y - 0.64) - 0.04, Math.abs(fogZ(y, z)) - 0.013, 0.004), 0.035)) { t.m = 'head'; t.part = 'head'; }

// ----- cola: luces en las esquinas (fuera de la compuerta) y una franja negra que las une -----
const ZG = 0.66, Y_GB = 0.745, X_GH = -2.31;   // compuerta: medio ancho, borde de abajo y bisagra en el techo
const rear = (t) => t.grp === 'low' && cx(t) < -2.0 && (t.tag === 'side' || t.tag === 'sill' || t.tag === 'floor' || cx(t) < X_TF);
const Y_TM = 1.06, Y_T = [Y_TM + 0.033, Y_TM - 0.033], T_BAR = 0.02;
const fPodR = (x, y, z) => rInt(rInt(Math.abs(y - Y_TM) - 0.074, ZG + 0.016 - Math.abs(z), 0.012), x + 2.3 - 0.4 * (y - Y_TM), 0.012);
setM(region(mesh, rear, fPodR, 0.07), 'black');
for (const yk of Y_T) {
  const fBar = (x, y, z) => rInt(rInt(Math.abs(y - yk) - T_BAR, ZG + 0.045 - Math.abs(z), 0.006), x + 2.335 - 0.4 * (yk - Y_TM), 0.006);
  for (const t of region(mesh, rear, fBar, 0.035)) { t.m = 'tail'; t.part = 'tail'; }
}
setM(region(mesh, (t) => rear(t) && t.m === 'paint', (x, y, z) => rInt(Math.abs(y - Y_TM) - 0.05, Math.abs(z) - (ZG - 0.022), 0.012), 0.05), 'black');
setM(region(mesh, (t) => rear(t) && t.m === 'black', (x, y, z) => rInt(Math.abs(y - Y_TM) - 0.012, Math.abs(z) - (ZG - 0.06), 0.004), 0.035), 'refl');
// parachoques de atrás: protector plateado y reflectores
const fSkidR = (x, y, z) => rInt(rInt(y - 0.45, Math.abs(z) - (0.58 - 0.6 * (y - 0.32)), 0.015), x + 2.36, 0.01);
setM(region(mesh, lowEnd(-1), fSkidR, 0.14), 'silver');
setM(region(mesh, rear, (x, y, z) => rInt(Math.abs(y - 0.57) - 0.016, Math.abs(Math.abs(z) - 0.74) - 0.08, 0.004), 0.035), 'refl');

// ----- ventanas de los costados -----
const cabSide = (t) => t.grp === 'cab' && t.tag === 'cside';
const yWinTop = (x) => cabGeo(x).yw0 - 0.022;
const gTop = (x, y, off = 0) => {
  const s = (yWinTop(x + 0.01) - yWinTop(x - 0.01)) / 0.02;
  return (y - yWinTop(x) - off) / Math.hypot(1, s);
};
const yBelt = (x) => ysF(x) + 0.04;
// línea del último pilar: detrás de ella todo es negro y se junta con la luneta
const D0 = [-2.27, 1.8], D1 = [-2.4, 1.3];
const gD = (x, y, off = 0) => { const dx = D1[0] - D0[0], dy = D1[1] - D0[1], l = Math.hypot(dx, dy); return ((x - D0[0]) * dy - (y - D0[1]) * dx) / l - off; };
const X_B = -0.05, X_C = -1.13;            // entre las puertas; fin de la puerta de atrás
const X_CP = X_C - 0.07, C_HALF = 0.085;   // pilar ancho del color del carro, un poco echado hacia adelante
const cLean = (x, y) => x - 0.12 * (y - 1.25) - X_CP;
const fDLO = (x, y) => rInt(rInt(yBelt(x) - y, gTop(x, y), 0.03), gD(x, y), 0.03);
const fWin1 = (x, y) => rInt(fDLO(x, y), C_HALF - cLean(x, y), 0.03);    // ventanas de las puertas
const fWin2 = (x, y) => rInt(fDLO(x, y), cLean(x, y) + C_HALF, 0.03);    // ventana de la tercera fila
for (const f of [fWin1, fWin2]) {
  setM(region(mesh, cabSide, (x, y) => f(x, y) - 0.012, 0.2), 'gap');   // el caucho alrededor
  setM(region(mesh, cabSide, f, 0.2), 'glass');
}
setM(region(mesh, (t) => cabSide(t) && t.m === 'glass', (x) => Math.abs(x - X_B) - 0.05), 'black');
// último pilar negro (pared y curva del techo)
setM(region(mesh, (t) => isCab(t) && (t.tag === 'cside' || t.tag === 'cfil') && cx(t) < -2.1, (x, y) => Math.max(-gD(x, y) - 0.012, yBelt(x) - 0.012 - y), 0.1), 'black');

// ----- parabrisas, quemacocos y luneta -----
const cabTop = (t) => t.grp === 'cab' && t.tag === 'ctop';
const fWind = (x, y, z) => rInt(0.76 - x, Math.abs(z) - (cabGeo(x).zt - 0.012), 0.05);
setM(region(mesh, cabTop, fWind, 0.2), 'glass');
const fPano = (x, y, z) => rInt(Math.abs(x + 0.3) - 0.6, Math.abs(z) - (cabGeo(x).zt - 0.2), 0.08);
setM(region(mesh, cabTop, fPano, 0.2), 'glass');
const fBack = (x, y, z) => rInt(x - X_BK + 0.04, Math.abs(z) - (cabGeo(x).zt + 0.02), 0.04);
setM(region(mesh, cabTop, fBack, 0.2), 'glass');
// rejilla al pie del parabrisas (plástico)
const fCowl = (x, y, z) => Math.max(x - xCowl(z), 0.9 - x);
setM(region(mesh, (t) => isLow(t) && (t.tag === 'top' || t.tag === 'hoodgap'), fCowl, 0.2), 'dark');

// ----- capó (pieza aparte: se abre hacia arriba, con la bisagra junto al parabrisas) -----
for (const t of mesh.T) {
  if (!isLow(t) || t.tag !== 'top' || t.m !== 'paint') continue;
  const c = mesh.centroid(t);
  if (c[0] > xCowl(c[2]) && c[0] < xHood(c[2]) - 0.0045 && Math.abs(c[2]) < wsF(c[0]) - 0.021) { t.part = 'hood'; t.panel = 'hood'; }
}

// ----- compuerta de atrás (pieza aparte: sube con la bisagra en el techo, con su vidrio) -----
const gateSkin = (t) => (isLow(t) || isCab(t)) && cx(t) < -2.15 && t.part === 'body';
const fGate = (x, y, z) => rInt(rInt(Math.abs(z) - ZG, Y_GB - y, 0.07), x - X_GH, 0.02);
refine(mesh, gateSkin, fGate, 0.2);
cut(mesh, gateSkin, (x, y, z) => fGate(x, y, z) + 0.007);
cut(mesh, gateSkin, fGate);
for (const t of mesh.T) {
  if (!gateSkin(t)) continue;
  const f = fGate(...mesh.centroid(t));
  if (f < 0) { t.part = 'gate'; t.panel = 'gate'; if (f > -0.007) t.m = 'gap'; }
}

// ----- puertas (las cuatro, piezas aparte) -----
const sideSkin = (t) => (lowSide(t) || t.grp === 'cab' || (isLow(t) && t.tag !== 'floor' && t.tag !== 'sill')) && Math.abs(cz(t)) > 0.45 && cx(t) < 1.3 && cx(t) > -1.45 && t.part === 'body';
const X_DF = 1.1, Y_DB = 0.42;
const fDoorF = (x, y) => rInt(rInt(rInt(x - X_DF, gTop(x, y, 0.034), 0.02), X_B - x, 0.02), Y_DB - y, 0.035);
const fDoorR = (x, y) => rInt(rInt(rInt(x - X_B, gTop(x, y, 0.034), 0.02), X_C - x, 0.02), Math.max(Y_DB - y, RA + 0.09 - Math.hypot(x - AXR, y - WR)), 0.035);
const DOORS = [
  { id: 'F', f: fDoorF, parts: { 1: 'doorR', [-1]: 'doorL' }, x0: X_B, x1: X_DF },
  { id: 'R', f: fDoorR, parts: { 1: 'doorRR', [-1]: 'doorRL' }, x0: X_C, x1: X_B },
];
for (const d of DOORS) {
  refine(mesh, sideSkin, d.f, 0.2);
  cut(mesh, sideSkin, (x, y) => d.f(x, y) + 0.007);
  cut(mesh, sideSkin, d.f);
}
for (const t of mesh.T) {
  if (!sideSkin(t)) continue;
  const c = mesh.centroid(t);
  for (const d of DOORS) {
    const f = d.f(c[0], c[1]);
    if (f < 0) { const s = Math.sign(c[2]); t.part = d.parts[s]; t.door = d.id + s; if (f > -0.007) t.m = 'gap'; break; }
  }
}
// manijas al ras
const handle = (x0) => (x, y) => rInt(Math.abs(x - x0) - 0.09, Math.abs(y - (ysF(x) - 0.075)) - 0.016, 0.012);
for (const x0 of [X_B + 0.16, X_C + 0.16]) {
  const sel = (t) => lowSide(t) && Math.abs(cx(t) - x0) < 0.22;
  setM(region(mesh, sel, (x, y) => handle(x0)(x, y) - 0.005, 0.03), 'gap');
  setM(region(mesh, sel, handle(x0), 0.03), 'silver');
}
// tapa del tanque (lado del conductor, atrás)
setM(band(mesh, (t) => lowSide(t) && cz(t) < -0.5 && cx(t) < -1.9 && t.m === 'paint', (x, y) => rInt(Math.abs(x + 2.17) - 0.075, Math.abs(y - 1.0) - 0.075, 0.03), 0.0035, 0.04), 'gap');

// ---------- piezas sueltas ----------
const det = new Mesh();
const A = (m, part = 'body', extra) => ({ m, part, grp: 'det', ...extra });
// elipsoide (de esquinas más o menos cuadradas con e)
function ellipsoid(msh, c, r, attr, e = 1, nu = 12, nv = 8) {
  const sp = (v, k) => Math.sign(v) * Math.pow(Math.abs(v), k), rows = [];
  for (let j = 0; j <= nv; j++) {
    const b = -Math.PI / 2 + (j / nv) * Math.PI, row = [];
    for (let i = 0; i < nu; i++) {
      const a = (i / nu) * Math.PI * 2;
      row.push(j === 0 || j === nv ? null : msh.v(c[0] + r[0] * sp(Math.cos(b), e) * sp(Math.cos(a), e), c[1] + r[1] * sp(Math.sin(b), e), c[2] + r[2] * sp(Math.cos(b), e) * sp(Math.sin(a), e)));
    }
    if (j === 0 || j === nv) row.fill(msh.v(c[0], c[1] + (j ? r[1] : -r[1]), c[2]));
    rows.push(row);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const i2 = (i + 1) % nu;
    msh.tri(rows[j][i], rows[j + 1][i], rows[j + 1][i2], attr); msh.tri(rows[j][i], rows[j + 1][i2], rows[j][i2], attr);
  }
}
// x de la piel de la trompa (s=1) o de la cola (s=-1) a la altura y, a z del centro
function skinX(y, z, s) {
  let lo = s > 0 ? 1.9 : -2.0, hi = s > 0 ? XF : XR;
  const inside = (x) => y > ybF(x) && y < ysF(x) && zSide(x, y) > z;
  for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (inside(m)) lo = m; else hi = m; }
  return lo;
}
// listones de la parrilla: once, del color del carro, parados sobre el fondo negro
for (let k = -5; k <= 5; k++) {
  const zc = k * 0.1, hw = 0.017, y0 = G_Y0 + 0.022, y1 = G_Y1 - 0.022;
  if (Math.abs(zc) + hw > gHalf(y0) - 0.03) continue;
  hexa(det, (u, v, w) => { const y = v ? y1 : y0, z = zc + (w ? hw : -hw); return [skinX(y, Math.abs(z), 1) + (u ? 0.014 : -0.03), y, z]; }, A('paint'), 'XyYzZ');
}
// placas (planas, apoyadas en la piel; la de atrás va en la compuerta)
for (const s of [1, -1]) {
  const yc = s > 0 ? 0.67 : 0.9, hw = 0.2, hh = 0.073, part = s > 0 ? 'body' : 'gate';
  const xT = skinX(yc + hh, 0.1, s), xB = skinX(yc - hh, 0.1, s);
  const q = (dz, dy, out) => [lerp(xB, xT, (dy + hh) / (2 * hh)) + s * out, yc + dy, dz];
  const faces = s > 0 ? 'XyYzZ' : 'xyYzZ', o = (u, a, b) => ((s > 0 ? u : !u) ? a : b);
  hexa(det, (u, v, w) => q(w ? hw : -hw, v ? hh : -hh, o(u, 0.024, -0.06)), A('plate', part), faces);
  hexa(det, (u, v, w) => q(w ? hw + 0.012 : -hw - 0.012, v ? hh + 0.012 : -hh - 0.012, o(u, 0.019, -0.06)), A('dark', part), faces);
}
// espejos (van con las puertas de adelante)
for (const s of [1, -1]) {
  const part = s > 0 ? 'doorR' : 'doorL', xm = X_DF - 0.2, ym = ysF(xm) + 0.1, z0 = zSide(xm, ysF(xm) - 0.02);
  ellipsoid(det, [xm, ym, s * (z0 + 0.12)], [0.065, 0.075, 0.1], A('paint', part, { mirror: 1 }), 0.7, 12, 8);
  hexa(det, (u, v, w) => [xm - 0.035 + u * 0.08, ym - 0.1 + v * 0.05 + w * 0.035, s * (z0 - 0.06 + w * 0.12)], A('black', part));
}
// barras de techo
for (const s of [1, -1]) {
  const pth = [], zr = 0.66;
  const xs = [0.3, 0.24, -0.1, -0.5, -0.9, -1.3, -1.7, -2.04, -2.12];
  xs.forEach((x, i) => pth.push([x, roofY(x, zr) + (i === 0 || i === xs.length - 1 ? -0.004 : 0.04), s * zr]));
  tube(det, pth, [[-0.018, -0.012], [0.018, -0.012], [0.018, 0.007], [0.01, 0.015], [-0.01, 0.015], [-0.018, 0.007]], A('rail'));
}
// estribos
for (const s of [1, -1]) {
  const x0 = AXR + RA + 0.1, x1 = AXF - RA - 0.1;
  hexa(det, (u, v, w) => [u ? x1 - (w ? 0.05 : 0) : x0 + (w ? 0.05 : 0), 0.3 + v * 0.045, s * (0.86 + w * (v ? 0.165 : 0.15))], A('dark'), s > 0 ? 'xXyYZ' : 'xXyYZ');
  hexa(det, (u, v, w) => [u ? x1 - 0.1 : x0 + 0.1, 0.3455, s * (0.93 + w * 0.07)], A('silver'), 'Y');
}
// alerón sobre la luneta (va con la compuerta), con la tercera luz de freno
{
  const x0 = X_GH - 0.012, x1 = X_BK - 0.13, zw = (x) => cabGeo(x0).zt + 0.03 - (x0 - x) * 0.25, zc = (x) => Math.min(zw(x), ZG - 0.015);
  hexa(det, (u, v, w) => { const x = u ? x1 : x0; return [x, roofY(x0, 0) - (u ? 0.014 : 0) + (v ? 0.006 : u ? -0.02 : -0.05), (w ? 1 : -1) * zc(x)]; }, A('paint', 'gate'), 'XYzZ');
  hexa(det, (u, v, w) => { const x = u ? x1 : x0; return [x, roofY(x0, 0) - (u ? 0.014 : 0) + (v ? -0.02 : -0.05), (w ? 1 : -1) * zc(x)]; }, A('black', 'gate'), 'y');
  box(det, x1 - 0.004, x1 + 0.01, roofY(x0, 0) - 0.034, roofY(x0, 0) - 0.016, -0.22, 0.22, A('refl', 'gate'), 'xyYzZ');
}
// antena
hexa(det, (u, v, w) => { const x = -1.85 - u * 0.22; return [x + (v ? (u ? 0.05 : -0.13) : 0), roofY(x, 0) - 0.01 + v * 0.08, (w ? 1 : -1) * (v ? 0.006 : 0.03)]; }, A('black'));
for (const t of det.T) if (t.part === 'gate') t.panel = 'gate';
mesh.add(det);

// ---------- interior (se ve al abrir las puertas o la compuerta) ----------
// pared de adentro de la cabina: z a la altura y (5 cm adentro de la piel)
const zIn = (x, y) => Math.min(0.87, wsF(x) - 0.014 - Math.max(0, y - ysF(x)) * TUM - 0.05);
const X_I0 = -2.34, X_I1 = 1.22, Y_FLOOR = 0.4, Y_SEAT = 0.74, Y_CARGO = 0.75;
const IN = (m, sg, part = 'body') => ({ grp: 'shell', m, part, sg });
{
  // casco: piso, paredes y techo mirando hacia adentro; frente bajo el parabrisas (atrás queda abierto a la compuerta)
  const shell = new Mesh(), xs = [];
  for (let i = 0; i <= 26; i++) xs.push(lerp(X_I0, X_I1, i / 26));
  const sec = (x) => {
    const g = cabGeo(x), pts = [[0, Y_FLOOR], [0.87, Y_FLOOR]], yTop = g.yw - 0.04;
    for (let i = 1; i <= 5; i++) { const y = lerp(Y_FLOOR, yTop, i / 5); pts.push([zIn(x, y), y]); }
    const zt = zIn(x, yTop) - 0.05;
    pts.push([zt, g.yre - 0.03]);
    for (let i = 1; i <= 3; i++) { const z = zt * (1 - i / 3); pts.push([z, roofY(x, z) - 0.035]); }
    return pts;
  };
  loft(shell, xs, sec, ['ifloor', ...Array(5).fill('iwall'), ...Array(4).fill('iroof')], IN('inner', 5));
  for (const t of shell.T) { const k = t.b; t.b = t.c; t.c = k; if (t.tag === 'ifloor') t.m = 'carpet'; }
  {
    const x = X_I1, pts = sec(x), c = shell.v(x, 0.9, 0);
    for (const sg of [1, -1]) for (let i = 0; i + 1 < pts.length; i++) {
      const p = shell.v(x, pts[i][1], sg * pts[i][0]), q = shell.v(x, pts[i + 1][1], sg * pts[i + 1][0]);
      sg < 0 ? shell.tri(c, q, p, IN('inner', 6)) : shell.tri(c, p, q, IN('inner', 6));
    }
  }
  // los huecos de las puertas
  const wallSel = (t) => t.tag === 'iwall' && Math.abs(shell.centroid(t)[2]) > 0.5;
  for (const d of DOORS) { refine(shell, wallSel, d.f, 0.2, 0.008); cut(shell, wallSel, d.f); }
  shell.T = shell.T.filter((t) => { if (!wallSel(t)) return true; const c = shell.centroid(t); return DOORS.every((d) => d.f(c[0], c[1]) > 0); });
  mesh.add(shell);

  const it = new Mesh();
  const T = (m) => A(m);
  // tablero, pantalla, consola y volante
  box(it, 0.7, X_I1, 0.86, 1.17, -0.8, 0.8, T('trim'), 'xYzZ');
  hexa(it, (u, v, w) => [0.695 - u * 0.012 - v * 0.03, 1.1 + v * 0.17, (w ? 0.2 : -0.22)], T('screen'));
  box(it, -0.36, 0.7, Y_FLOOR, 0.8, -0.13, 0.13, T('trim'), 'xXYzZ');
  {
    const c = [0.58, 1.13, -0.43], pth = [];
    for (let k = 0; k <= 14; k++) { const t = (k / 14) * Math.PI * 2; pth.push([c[0] + Math.sin(t) * 0.18 * 0.35, c[1] + Math.sin(t) * 0.18 * 0.94, c[2] + Math.cos(t) * 0.18]); }
    tube(it, pth, [[-0.015, -0.015], [0.015, -0.015], [0.015, 0.015], [-0.015, 0.015]], T('trim'), false);
    box(it, 0.58, 0.71, 1.09, 1.14, -0.46, -0.4, T('trim'));
  }
  // asiento: cojín, espaldar y cabeceras; xb = dónde empieza el espaldar, zc y hw = centro y medio ancho
  const seat = (xb, zc, hw, heads, m = 'seat', y0 = Y_SEAT, len = 0.5) => {
    box(it, xb, xb + len, y0 - 0.2, y0, zc - hw, zc + hw, T(m), 'xXYzZ');
    hexa(it, (u, v, w) => [xb + u * 0.13 - v * 0.15, y0 - 0.02 + v * 0.64, zc + (w ? 1 : -1) * (hw - v * 0.03)], T(m));
    for (const zh of heads) hexa(it, (u, v, w) => [xb - 0.12 + u * 0.09 - v * 0.02, y0 + 0.64 + v * 0.17, zc + zh + (w ? 1 : -1) * 0.12], T('seat2'));
  };
  seat(-0.04, 0.45, 0.27, [0]); seat(-0.04, -0.45, 0.27, [0]);          // primera fila
  seat(-0.88, 0, 0.76, [-0.48, 0, 0.48]);                               // segunda fila: banca
  box(it, -2.2, -1.48, Y_FLOOR, 0.56, -0.54, 0.54, T('carpet'), 'XYzZ');  // tarima de la tercera fila, sobre el eje
  seat(-1.98, 0, 0.5, [-0.26, 0.26], 'seat', 0.8, 0.46);               // tercera fila
  // cajas de las ruedas de atrás y piso del baúl
  for (const s of [1, -1]) box(it, AXR - 0.53, AXR + 0.53, Y_FLOOR, 0.97, s > 0 ? 0.55 : -0.88, s > 0 ? 0.88 : -0.55, T('trim'), s > 0 ? 'xXYz' : 'xXYZ');
  box(it, -2.62, -2.08, Y_FLOOR, Y_CARGO, -0.7, 0.7, T('carpet'), 'XY');
  mesh.add(it);

  // marcos de los huecos de las puertas, cantos y forros de las puertas
  for (const d of DOORS) for (const s of [1, -1]) {
    const part = d.parts[s], id = d.id + s;
    // marco del hueco (en la carrocería, mira hacia el hueco) y canto de la puerta (mira hacia afuera de ella)
    const edges = border(mesh, (t) => t.door === id, (t) => t.door !== id && (t.grp === 'low' || t.grp === 'cab'));
    for (const [i, j] of edges) {
      const a = mesh.p(i), b = mesh.p(j);
      const za = Math.min(Math.abs(a[2]) - 0.01, zIn(a[0], a[1])), zb = Math.min(Math.abs(b[2]) - 0.01, zIn(b[0], b[1]));
      const a2 = mesh.v(a[0], a[1], s * za), b2 = mesh.v(b[0], b[1], s * zb);
      mesh.quad(i, j, b2, a2, A('inner', 'body', { sg: 7 }));
      const i3 = mesh.v(...a), j3 = mesh.v(...b), a3 = mesh.v(a[0], a[1], s * za), b3 = mesh.v(b[0], b[1], s * zb);
      mesh.quad(j3, i3, a3, b3, A('inner', part, { sg: 8 }));
    }
    // forro de la puerta: una lámina a ras de la pared de adentro, bajo las ventanas, mirando a la cabina
    const tr = new Mesh(), nx = 8, ny = 5, g = [];
    for (let i = 0; i <= nx; i++) { g.push([]); for (let k = 0; k <= ny; k++) { const x = lerp(d.x0 - 0.02, d.x1 + 0.02, i / nx), y = lerp(Y_DB - 0.02, 1.3, k / ny); g[i].push(tr.v(x, y, s * zIn(x, y))); } }
    for (let i = 0; i < nx; i++) for (let k = 0; k < ny; k++) {
      const q = [g[i][k], g[i + 1][k], g[i + 1][k + 1], g[i][k + 1]];
      s > 0 ? tr.quad(q[0], q[3], q[2], q[1], A('trim', part, { sg: 9 })) : tr.quad(q[0], q[1], q[2], q[3], A('trim', part, { sg: 9 }));
    }
    cut(tr, () => true, d.f);
    cut(tr, () => true, (x, y) => y - (ysF(x) - 0.03));
    tr.T = tr.T.filter((t) => { const c = tr.centroid(t); return d.f(c[0], c[1]) < 0 && c[1] < ysF(c[0]) - 0.03; });
    mesh.add(tr);
    // apoyabrazos
    hexa(mesh, (u, v, w) => { const x = lerp(d.x0 + 0.16, d.x1 - 0.26, u); return [x, 0.95 + v * 0.05, s * (zIn(x, 0.97) - w * 0.06)]; }, A('inner', part), 'xXyYZ');
  }

  // parante entre las dos puertas de cada lado (del color del carro; con las puertas cerradas queda tapado)
  for (const s of [1, -1]) {
    const g = cabGeo(X_B), N = 7, zo = (y) => (y < g.ys ? zSide(X_B, y) : g.wB - (y - g.ys) * TUM) - 0.014;
    for (let k = 0; k < N; k++) {
      const ya = lerp(Y_DB - 0.02, g.yw, k / N), yb = lerp(Y_DB - 0.02, g.yw, (k + 1) / N);
      hexa(mesh, (u, v, w) => { const y = v ? yb : ya, zi = zIn(X_B, y) - 0.02; return [X_B + (u ? 0.06 : -0.06), y, s > 0 ? (w ? zo(y) : zi) : (w ? -zi : -zo(y))]; }, A('paint', 'body', { sg: 14 }), s > 0 ? 'xXz' : 'xXZ');
    }
  }

  // marco del hueco de la compuerta: del borde de la piel hacia adentro, hasta el fin del casco
  {
    const edges = border(mesh, (t) => t.panel === 'gate' && t.grp !== 'det', (t) => t.panel !== 'gate' && (t.grp === 'low' || t.grp === 'cab'));
    const inPt = (a) => {
      const y = clamp(a[1], Y_CARGO, roofY(X_I0, a[2]) - 0.035);
      return [Math.min(a[0] + 0.0, X_I0), y, Math.sign(a[2]) * Math.min(Math.abs(a[2]), zIn(X_I0, y))];
    };
    for (const [i, j] of edges) {
      const a2 = mesh.v(...inPt(mesh.p(i))), b2 = mesh.v(...inPt(mesh.p(j)));
      mesh.quad(i, j, b2, a2, A('inner', 'body', { sg: 10 }));
    }
    // forro de adentro de la compuerta, bajo el vidrio
    const xi = (y) => skinX(y, 0.3, -1) + 0.05;
    hexa(mesh, (u, v, w) => { const y = lerp(Y_GB + 0.04, YS_TAIL - 0.02, v); return [xi(y) + u * 0.0, y, (w ? 1 : -1) * (ZG - 0.04)]; }, A('trim', 'gate', { sg: 11, panel: 'gate' }), 'X');
  }

  // motor: una tina oscura bajo el capó con la tapa del motor, la batería y los depósitos
  {
    const Y_BAY = 0.99;
    const edges = border(mesh, (t) => t.panel === 'hood', (t) => t.panel !== 'hood' && t.grp === 'low');
    for (const [i, j] of edges) {
      const a = mesh.p(i), b = mesh.p(j);
      const a2 = mesh.v(a[0], Y_BAY, a[2]), b2 = mesh.v(b[0], Y_BAY, b[2]);
      mesh.quad(i, j, b2, a2, A('inner', 'body', { sg: 12 }));
    }
    const bay = new Mesh(), xs = [], E = (m) => A(m, 'body', { sg: 13 });
    for (let i = 0; i <= 8; i++) xs.push(lerp(1.0, 2.5, i / 8));
    const rows = xs.map((x) => { const z = Math.min(0.9, wsF(x) - 0.03); return [bay.v(x, Y_BAY, -z), bay.v(x, Y_BAY, z)]; });
    for (let i = 0; i + 1 < rows.length; i++) bay.quad(rows[i][0], rows[i][1], rows[i + 1][1], rows[i + 1][0], E('cover'));
    // tapa del motor con una franja plateada, batería, depósitos con sus tapas y las torres de la suspensión
    hexa(bay, (u, v, w) => [u ? 2.2 - v * 0.06 : 1.52 + v * 0.06, Y_BAY + v * 0.15, (w ? 1 : -1) * (0.36 - v * 0.05)], E('engine'), 'xXYzZ');
    box(bay, 1.6, 2.1, Y_BAY + 0.15, Y_BAY + 0.158, -0.05, 0.05, E('silver'), 'xXYzZ');
    box(bay, 1.46, 1.78, Y_BAY, Y_BAY + 0.13, 0.52, 0.76, E('trim'), 'xXYzZ');
    box(bay, 1.5, 1.56, Y_BAY + 0.13, Y_BAY + 0.15, 0.56, 0.62, E('caliper'), 'xXYzZ');
    box(bay, 1.46, 1.74, Y_BAY, Y_BAY + 0.1, -0.76, -0.5, E('fluid'), 'xXYzZ');
    box(bay, 1.56, 1.64, Y_BAY + 0.1, Y_BAY + 0.125, -0.67, -0.59, E('cap'), 'xXYzZ');
    box(bay, 2.26, 2.4, Y_BAY, Y_BAY + 0.09, -0.3, 0.3, E('trim'), 'xXYzZ');
    for (const s of [1, -1]) box(bay, AXF - 0.12, AXF + 0.12, Y_BAY, Y_BAY + 0.07, s * 0.62 - 0.1, s * 0.62 + 0.1, E('trim'), 'xXYzZ');
    mesh.add(bay);
  }
}

// ---------- rueda (el eje a lo largo de Z, la cara de afuera hacia +Z) ----------
const wheel = new Mesh();
{
  const b = 0.125, R = WR, rr = 0.278, SEG = 30, W = (m) => ({ m, part: 'wheel', grp: 'wheel' });
  lathe(wheel, [[rr, -b + 0.012], [rr + 0.03, -b], [R - 0.04, -b], [R - 0.01, -b + 0.02], [R, -b + 0.05], [R, b - 0.05], [R - 0.01, b - 0.02], [R - 0.04, b], [rr + 0.03, b], [rr, b - 0.014]], SEG, W('tire'));
  // aro: pestaña, barril por dentro y fondo
  lathe(wheel, [[rr, b - 0.014], [rr - 0.014, b - 0.014], [rr - 0.026, b - 0.045]], SEG, W('rim'));
  lathe(wheel, [[rr - 0.026, b - 0.045], [rr - 0.034, b - 0.14], [0, b - 0.14]], SEG, W('rimdark'));
  // disco de freno y mordaza
  lathe(wheel, [[0.185, b - 0.126], [0.185, b - 0.108], [0, b - 0.108]], 20, W('disc'));
  hexa(wheel, (u, v, w) => { const a = 2.2 + u * 0.7, r = 0.115 + v * 0.09; return [r * Math.cos(a), r * Math.sin(a), b - 0.108 + w * 0.03]; }, W('caliper'), 'xXyYZ');
  // rayos: cinco pares de rayos paralelos, de cara clara y costados oscuros
  const NS = 5, zf = (r) => b - 0.066 + 0.038 * Math.pow(r / rr, 1.6);
  for (let k = 0; k < NS; k++) for (const off of [-0.034, 0.034]) {
    const a0 = (k / NS) * Math.PI * 2 + 0.3, hw = 0.016, r0 = 0.055, r1 = Math.sqrt((rr - 0.016) ** 2 - off * off);
    const pt = (r, h) => [r * Math.cos(a0) - (off + h) * Math.sin(a0), r * Math.sin(a0) + (off + h) * Math.cos(a0)];
    hexa(wheel, (u, v, w) => { const r = u ? r1 : r0, q = pt(r, (v ? hw : -hw) * (w ? 1 : 1.3)); return [q[0], q[1], zf(r) - (w ? 0 : 0.04)]; }, W('rimdark'), 'yY');
    hexa(wheel, (u, v, w) => { const r = u ? r1 : r0, q = pt(r, v ? hw : -hw); return [q[0], q[1], zf(r) - (w ? 0 : 0.04)]; }, W('rim'), 'Z');
  }
  // centro
  lathe(wheel, [[0.082, b - 0.108], [0.082, zf(0.06) + 0.004], [0.04, zf(0.06) + 0.012], [0, zf(0.06) + 0.012]], 18, (i) => W(i >= 2 ? 'rimdark' : 'rim'));
}

// ---------- normales y salida ----------
function pack(m, filter) {
  const N = smoothNormals(m, 38), out = {};
  m.T.forEach((t, ti) => {
    if (filter && !filter(t)) return;
    const mat = MAT[t.m];
    if (!mat) throw new Error('material sin definir: ' + t.m);
    const n = m.rawN(t);
    if (Math.hypot(n[0], n[1], n[2]) < 1e-10) return;
    (out[t.part] || (out[t.part] = [])).push({ p: [m.p(t.a), m.p(t.b), m.p(t.c)], n: N[ti], rgb: mat.slice(1), code: mat[0] });
  });
  return out;
}
// Aligera la malla: cada pieza de un mismo material se simplifica por dentro sin mover su borde (así no se abren
// rendijas con la pieza de al lado ni se tuercen las líneas de las puertas, los faros o las molduras).
function lighten(m, tol) {
  const groups = new Map();
  for (const t of m.T) { const k = [t.part, t.grp, t.m, t.sg || 0].join('|'); (groups.get(k) || groups.set(k, []).get(k)).push(t); }
  const pos = new Float32Array(m.P), T = [];
  for (const [, ts] of groups) {
    if (ts.length < 24) { T.push(...ts); continue; }
    const idx = new Uint32Array(ts.length * 3);
    ts.forEach((t, i) => { idx[i * 3] = t.a; idx[i * 3 + 1] = t.b; idx[i * 3 + 2] = t.c; });
    const [res] = MeshoptSimplifier.simplify(idx, pos, 3, 0, tol, ['LockBorder', 'ErrorAbsolute']);
    const { a: _a, b: _b, c: _c, ...attr } = ts[0];
    for (let i = 0; i < res.length; i += 3) T.push({ ...attr, a: res[i], b: res[i + 1], c: res[i + 2] });
  }
  m.T = T;
}
const LIGHT = +(process.env.LIGHT ?? 0.003);
if (LIGHT > 0) lighten(mesh, LIGHT);
const parts = pack(mesh), wparts = pack(wheel);
if (process.env.STATS) { const c = {}; for (const t of mesh.T) { const k = (t.grp || '?') + '/' + t.m; c[k] = (c[k] || 0) + 1; } console.log(Object.entries(c).sort((x, y) => y[1] - x[1]).map(([k, n]) => n + ' ' + k).join(', ')); }
const enc = {};
let tris = 0;
const PARTS = ['body', 'head', 'tail', 'doorL', 'doorR', 'doorRL', 'doorRR', 'hood', 'gate'];
for (const k of PARTS) { if (!parts[k]) throw new Error('falta la parte ' + k); enc[k] = encodePart(parts[k], MeshoptEncoder); tris += parts[k].length; }
for (const k of Object.keys(parts)) if (!PARTS.includes(k)) throw new Error('parte de más: ' + k);
enc.wheel = encodePart(wparts.wheel, MeshoptEncoder); tris += wparts.wheel.length * 4;
let zmax = 0, ymax = 0;
for (let i = 0; i < mesh.P.length; i += 3) { zmax = Math.max(zmax, Math.abs(mesh.P[i + 2])); ymax = Math.max(ymax, mesh.P[i + 1]); }
const hingeY = 0.85, r3 = (v) => +v.toFixed(3);
const hzF = r3(zSide(X_DF, hingeY)), hzR = r3(zSide(X_B, hingeY));
const xHinge = r3(X_C0 - 0.13), yHinge = r3(ysF(xHinge) + crownF(xHinge));
const out = {
  v: 1, id: ID, title: 'Ceibo Chongón (diseño propio del juego)', author: 'Estado de Excepción', license: 'propio', url: '',
  L: r3(XF - XR), W: r3(zmax * 2), H: r3(ymax),
  parts: { body: enc.body, head: enc.head, tail: enc.tail, wheel: enc.wheel, doorL: enc.doorL, doorR: enc.doorR, doorRL: enc.doorRL, doorRR: enc.doorRR, hood: enc.hood, gate: enc.gate },
  wheel: { r: WR, pos: [[AXF, WR, TRACK], [AXF, WR, -TRACK], [AXR, WR, TRACK], [AXR, WR, -TRACK]] },
  doors: [{ side: 1, hinge: [X_DF, hingeY, hzF] }, { side: -1, hinge: [X_DF, hingeY, -hzF] }],
  // las demás piezas que se abren: eje de giro ('y' = parado, 'z' = de lado a lado), ángulo abierto y hacia dónde mira la piel
  panels: [
    { id: 'rr', part: 'doorRR', hinge: [X_B, hingeY, hzR], axis: 'y', open: 1.1, out: [0, 0, 1] },
    { id: 'rl', part: 'doorRL', hinge: [X_B, hingeY, -hzR], axis: 'y', open: -1.1, out: [0, 0, -1] },
    { id: 'hood', part: 'hood', hinge: [xHinge, yHinge, 0], axis: 'z', open: 0.82, out: [0, 1, 0] },
    { id: 'gate', part: 'gate', hinge: [X_GH, r3(roofY(X_GH, 0)), 0], axis: 'z', open: -1.4, out: [-1, 0, 0] },
  ],
  tris,
};
const file = path.join(ROOT, 'public/carros3d', ID + '.json');
fs.writeFileSync(file, JSON.stringify(out));
console.log(ID, 'triángulos', tris, Object.fromEntries(Object.entries(enc).map(([k, p]) => [k, p.ni / 3])), (fs.statSync(file).size / 1024).toFixed(0) + ' KB', 'alto', out.H, 'ancho', out.W);
