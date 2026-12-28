// Ceibo Estero: el SUV eléctrico del personaje. Diseño propio del juego (marca y modelo inventados, sin logos ni
// rasgos de ningún carro real), modelado aquí con números: carrocería por secciones con sus filos, ventanas, luces,
// juntas y guardafangos cortados exactos, ruedas, espejos, barras, interior sencillo y puertas de adelante aparte
// (se abren al subir y bajar). Escribe public/carros3d/m_ceibo_estero.json en el formato de src/car3d.js.
//
// Ya no sale en el juego: el carro del personaje es el Deepal S05 (pipeline/carros-tripo). Queda por si vuelve.
//
//   TOOLS=/tmp/tools/node_modules node pipeline/ceibo-estero.mjs      (meshoptimizer no es dependencia del juego)
//   TOOLS=… node pipeline/ceibo-vista.mjs public/carros3d/m_ceibo_estero.json /tmp/ceibo.png   vistas de control
//
// Convención del juego: largo en X con la trompa hacia +X, alto en Y desde el suelo, ancho en Z; el conductor va en −Z.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Mesh, loft, region, band, cut, refine, border, hexa, box, tube, lathe, quadBest, smoothNormals, encodePart, clamp, lerp, sstep, se, rInt, smin } from './ceibo-malla.mjs';

const TOOLS = process.env.TOOLS || path.resolve('node_modules');
const { MeshoptEncoder, MeshoptSimplifier } = await import(pathToFileURL(path.join(TOOLS, 'meshoptimizer/index.js')).href);
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const ID = 'm_ceibo_estero';

// ---------- materiales: [código de papel (car3d.js), r, g, b] ----------
const MAT = {
  paint: [1, 255, 255, 255], glass: [2, 26, 37, 47], black: [2, 12, 13, 15], chrome: [3, 231, 231, 231], silver: [3, 176, 180, 185],
  dark: [4, 27, 28, 30], gap: [4, 6, 6, 7], well: [4, 11, 11, 12], inner: [4, 38, 39, 42], rail: [4, 20, 21, 23],
  tire: [5, 36, 36, 38], rim: [6, 212, 215, 219], rimdark: [6, 28, 29, 32], disc: [0, 118, 120, 124], caliper: [0, 196, 78, 30],
  plate: [7, 238, 238, 232], head: [8, 255, 251, 224], tail: [9, 163, 32, 32],
  seat: [0, 104, 96, 86], trim: [0, 58, 58, 62], screen: [2, 30, 58, 86], refl: [0, 150, 22, 18],
};

// ---------- medidas ----------
const XF = 2.2, XR = -2.2;          // trompa y cola (4,40 m de largo)
const AXF = 1.37, AXR = -1.33;      // ejes (2,70 m entre ejes)
const WR = 0.36, RA = 0.432;        // radio de la rueda y del guardafango
const TRACK = 0.795, ZIN = 0.5;     // centro de la rueda en Z; hasta dónde entra el hueco de la rueda
const HW = 0.905;                   // medio ancho de los costados (con los guardafangos llega a 0,93)
const X_HF = 2.06, X_TF = -2.12;    // dónde el capó dobla hacia la trompa y la cola hacia abajo
const YTF = 0.45, YTR = 0.6;       // altura de la punta de la trompa y de la cola

// ---------- carrocería baja: curvas ----------
const wBase = (x) => HW * (1 - 0.013 * ((x + 0.1) / 1.5) ** 2);
const wMax = (x) => {
  if (x > 1.3) return wBase(1.3) * se((x - 1.3) / (XF - 1.3), 2.6);
  if (x < -1.45) return wBase(-1.45) * se((-1.45 - x) / (-1.45 - XR), 4.5);
  return wBase(x);
};
// filo de arriba (hombro): del capó por los costados hasta la cola. En la trompa y en la cola el filo se
// ablanda (ver domeF) y la franja de arriba sigue hasta la punta, para que no quede un pico en el centro.
const wsF = (x) => {
  const w = wMax(x), base = w - 0.04;
  if (x > 0.9) return lerp(base, 0.8 * w, sstep(1.0, 2.0, x));
  if (x < -1.5) return lerp(base, 0.86 * w, sstep(-1.5, -2.1, x));
  return base;
};
const YS_COWL = 1.045, YS_TAIL = YS_COWL + (0.95 - X_TF) * 0.0235, HOOD_DROP = 0.135, YS_HF = YS_COWL - HOOD_DROP;
const HOOD_SL = HOOD_DROP * 1.5 / (X_HF - 0.95);   // pendiente del capó al llegar a la trompa
const ysF = (x) => {
  if (x >= X_HF) { const u = (x - X_HF) / (XF - X_HF); return YTF + (YS_HF - YTF) * se(u, 2.7) - HOOD_SL * (x - X_HF) * (1 - u) ** 2; }
  if (x > 0.95) { const t = (x - 0.95) / (X_HF - 0.95); return YS_COWL - HOOD_DROP * (0.5 * t + 0.5 * t * t); }
  if (x > X_TF) return YS_COWL + (0.95 - x) * 0.0235;
  { const u = (X_TF - x) / (X_TF - XR); return YTR + (YS_TAIL - YTR) * se(u, 3.2) + 0.0235 * (X_TF - x) * (1 - u) ** 2; }
};
const ybF = (x) => {
  if (x > 1.88) return YTF - (YTF - 0.2) * se((x - 1.88) / (XF - 1.88), 3.0);
  if (x < -1.82) return YTR - (YTR - 0.21) * se((-1.82 - x) / (-1.82 - XR), 2.6);
  return 0.2 + 0.01 * sstep(-1.2, -1.8, x);
};
const fmF = (x) => 0.5 - 0.1 * sstep(1.5, X_HF, x) - 0.14 * sstep(-1.55, X_TF, x);
const ymF = (x) => { const b = ybF(x); return b + (ysF(x) - b) * fmF(x); };
const tuckF = (x) => 0.035 + 0.2 * sstep(1.5, XF, x) + 0.1 * sstep(-1.6, XR, x);
const domeF = (x) => Math.max(sstep(1.45, 1.95, x), sstep(-1.6, -2.02, x));
const crownF = (x) => Math.max(0.02 * wsF(x) / 0.8, x >= X_HF ? 0 : x > 0.95 ? 0.055 * Math.pow(1 - (x - 0.95) / (X_HF - 0.95), 0.8) : x > X_TF ? 0.03 : 0);
// ensanche de los guardafangos
const flare = (x, y) => {
  let f = 0;
  for (const xa of [AXF, AXR]) {
    const d = Math.hypot(x - xa, y - WR) - RA;
    f = Math.max(f, d <= 0 ? 1 : d < 0.13 ? (1 - d / 0.13) ** 2 : 0);
  }
  return 0.026 * f;
};
// costado: z a la altura y en la estación x
const zSide = (x, y) => {
  const w = wMax(x), ym = ymF(x), ys = ysF(x), yb = ybF(x);
  let z;
  if (y >= ym) {
    const h = clamp((y - ym) / Math.max(1e-6, ys - ym), 0, 1), lam = domeF(x);
    z = wsF(x) + (w - wsF(x)) * ((1 - lam) * (1 - Math.pow(h, 1.25)) + lam * se(h, 2.3));
  } else { const k = clamp((ym - y) / Math.max(1e-6, ym - yb - 0.045), 0, 1); z = w * (1 - tuckF(x) * Math.pow(k, 1.3)); }
  return z + flare(x, y) * (w / HW);
};
const N_FLOOR = 1, N_SILL = 2, N_LOW = 5, N_UP = 7, N_TOP = 7;
function lowSection(x) {
  const pts = [], yb = ybF(x), ym = ymF(x), ys = ysF(x), ws = wsF(x), r = Math.min(0.045, (ym - yb) * 0.5);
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
  for (const z of zt) pts.push([z, ys + c * (1 - Math.pow(ws > 1e-6 ? z / ws : 0, 2.4))]);
  return pts;
}
const LOW_TAGS = [...Array(N_FLOOR).fill('floor'), ...Array(N_SILL).fill('sill'), ...Array(N_LOW + N_UP).fill('side'), 'top', 'hoodgap', ...Array(N_TOP - 2).fill('top')];
function lowStations() {
  const xs = [];
  const NT = 16, NN = 18;
  for (let i = 0; i < NT; i++) xs.push(XR + 0.72 * (1 - Math.cos((i / NT) * Math.PI / 2)));
  const a = XR + 0.72, b = XF - 0.72, n = Math.round((b - a) / 0.11);
  for (let i = 0; i <= n; i++) xs.push(lerp(a, b, i / n));
  for (let i = NN - 1; i >= 0; i--) xs.push(XF - 0.72 * (1 - Math.cos((i / NN) * Math.PI / 2)));
  // que haya estación justo en los cruces de los filos
  xs.push(X_HF, X_TF);
  return [...new Set(xs.map((v) => +v.toFixed(5)))].sort((p, q) => p - q);
}

// ---------- cabina: curvas ----------
const TC = (x) => {
  const wsh = 1.585 - (x - 0.22) * 0.72;                                   // parabrisas
  const roof = x > -0.3 ? 1.63 - 0.045 * ((x + 0.3) / 0.5) ** 2 : 1.63 - 0.055 * ((-0.3 - x) / 1.42) ** 2;
  const back = 1.575 - (-1.72 - x) * 1.3;                                // luneta
  return smin(smin(wsh, roof, 0.035), back, 0.03);
};
const cabCrown = (x) => 0.045 + 0.075 * sstep(0.2, 1.0, x) + 0.05 * sstep(-1.72, -2.1, x);
const TUM = 0.3, RF = 0.055;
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
const X_C0 = 1.12, X_C1 = -2.125;

// ---------- armar ----------
const mesh = new Mesh();
loft(mesh, lowStations(), lowSection, LOW_TAGS, { grp: 'low', m: 'paint', part: 'body' });
{
  const xs = [];
  const n = Math.round((X_C0 - X_C1) / 0.1);
  for (let i = 0; i <= n; i++) xs.push(lerp(X_C1, X_C0, i / n));
  loft(mesh, xs, cabSection, CAB_TAGS, { grp: 'cab', m: 'paint', part: 'body' });
}
const P = mesh.P;
const setM = (list, m) => { for (const t of list) t.m = m; return list; };
const kill = (list) => { for (const t of list) t.dead = true; mesh.T = mesh.T.filter((t) => !t.dead); };
const cz = (t) => (P[t.a * 3 + 2] + P[t.b * 3 + 2] + P[t.c * 3 + 2]) / 3;
const cx = (t) => (P[t.a * 3] + P[t.b * 3] + P[t.c * 3]) / 3;
const isLow = (t) => t.grp === 'low', isCab = (t) => t.grp === 'cab';
const lowSide = (t) => t.grp === 'low' && t.tag === 'side';

// lo de la carrocería baja que queda tapado por la cabina
kill(mesh.T.filter((t) => isLow(t) && (t.tag === 'top' || t.tag === 'hoodgap') && [t.a, t.b, t.c].every((i) => {
  const x = P[i * 3], z = Math.abs(P[i * 3 + 2]);
  return x < 0.74 && x > -2.02 && z < wsF(x) - 0.05;
})));
// piso y estribo: plástico oscuro
setM(mesh.T.filter((t) => isLow(t) && (t.tag === 'floor' || t.tag === 'sill') && (Math.abs(cx(t)) < 1.5 || mesh.centroid(t)[1] < 0.26)), 'dark');
const lowSkin = (t) => t.grp === 'low' && (t.tag === 'side' || ((t.tag === 'sill' || t.tag === 'floor') && Math.abs(cx(t)) >= 1.5 && t.m === 'paint'));
// junta del capó (la franja angosta junto al filo, de la base del parabrisas a la trompa)
const xHood = (z) => 2.035 - 0.2 * Math.pow(Math.abs(z) / 0.78, 2.4);
let X_HC = 1.9; for (let k = 0; k < 30; k++) X_HC = xHood(wsF(X_HC) - 0.017);       // donde la junta de la trompa llega al filo
for (const t of mesh.T) if (t.tag === 'hoodgap') { t.m = cx(t) > 0.93 && cx(t) < X_HC ? 'gap' : 'paint'; }
setM(band(mesh, (t) => isLow(t) && t.tag === 'top' && cx(t) > 1.6, (x, y, z) => x - xHood(z), 0.0045, 0.2), 'gap');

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
    // que mire hacia el eje
    const t = { a: i, b: j, c: b2 };
    const n = mesh.normal(t), m = [(a[0] + b[0]) / 2 - xa, (a[1] + b[1]) / 2 - WR];
    const at = { grp: 'well', m: 'well', part: 'body' };
    if (n[0] * m[0] + n[1] * m[1] < 0) { mesh.tri(i, j, b2, at); mesh.tri(i, b2, a2, at); } else { mesh.tri(j, i, a2, at); mesh.tri(j, a2, b2, at); }
  }
  kill(inside);
  // fondo del hueco
  for (const xa of [AXF, AXR]) for (const s of [1, -1]) {
    const c = mesh.v(xa, WR + 0.1, s * ZIN), N = 20, a0 = Math.asin((0.2 - WR) / RA), ring = [];
    for (let k = 0; k <= N; k++) { const a = lerp(a0, Math.PI - a0, k / N); ring.push(mesh.v(xa + RA * Math.cos(a), WR + RA * Math.sin(a), s * ZIN)); }
    for (let k = 0; k < N; k++) s > 0 ? mesh.tri(c, ring[k], ring[k + 1], { grp: 'well', m: 'well', part: 'body' }) : mesh.tri(c, ring[k + 1], ring[k], { grp: 'well', m: 'well', part: 'body' });
  }
}

// ----- plástico de los guardafangos, del estribo y de los parachoques -----
const yClad = (x) => 0.335 + 0.175 * sstep(-1.45, -1.9, x);
const fClad = (x, y) => Math.min(dAx(x, y) - (RA + 0.058), y - yClad(x));
setM(region(mesh, lowSkin, fClad, 0.16), 'dark');

// ----- trompa -----
const front = (t) => (lowSide(t) || (t.grp === 'low' && (t.tag === 'sill' || t.tag === 'floor'))) && cx(t) > 1.55;
// vainas negras de los faros y las dos barras de luz de cada lado
const Y_HM = 0.812, Y_H = [Y_HM + 0.026, Y_HM - 0.026], H_BAR = 0.0165;
const fPod = (x, y, z) => rInt(rInt(Math.abs(y - Y_HM) - 0.058, 0.31 - Math.abs(z) + 0.55 * (y - Y_HM), 0.012), 1.69 - x + 0.5 * (y - Y_HM), 0.012);
setM(region(mesh, front, fPod, 0.07), 'black');
for (const yk of Y_H) {
  const fBar = (x, y, z) => rInt(rInt(Math.abs(y - yk) - H_BAR, 0.345 - Math.abs(z) + 0.55 * (yk - Y_HM), 0.006), 1.725 - x + 0.5 * (yk - Y_HM), 0.006);
  for (const t of region(mesh, front, fBar, 0.035)) { t.m = 'head'; t.part = 'head'; }
}
// toma de aire baja, protector plateado y ranuras de las esquinas
const lowEnd = (sg) => (t) => t.grp === 'low' && (t.tag === 'side' || t.tag === 'sill' || t.tag === 'floor') && sg * cx(t) > 1.5;
const fIntake = (x, y, z) => rInt(y - 0.43, Math.abs(z) - (0.56 - 0.9 * (y - 0.335)), 0.025);
setM(region(mesh, front, fIntake, 0.09), 'dark');
const fSkid = (x, y, z) => rInt(rInt(y - 0.3, Math.abs(z) - (0.5 - 0.8 * (y - 0.24)), 0.012), 1.9 - x, 0.01);
setM(region(mesh, lowEnd(1), fSkid, 0.14), 'silver');
const fSlot = (x, y, z) => rInt(Math.abs(y - 0.455) - 0.105, Math.abs(Math.abs(z) - 0.735 + 0.25 * (y - 0.455)) - 0.03, 0.012);
setM(region(mesh, front, fSlot, 0.05), 'black');
const fFog = (x, y, z) => rInt(Math.abs(y - 0.5) - 0.045, Math.abs(Math.abs(z) - 0.735 + 0.25 * (y - 0.455)) - 0.011, 0.004);
for (const t of region(mesh, front, fFog, 0.035)) { t.m = 'head'; t.part = 'head'; }

// ----- cola -----
const rear = (t) => (lowSide(t) || (t.grp === 'low' && (t.tag === 'sill' || t.tag === 'floor'))) && cx(t) < -1.6;
const Y_TM = 1.03, Y_T = [Y_TM + 0.026, Y_TM - 0.026], T_BAR = 0.0165;
const fPodR = (x, y, z) => rInt(rInt(Math.abs(y - Y_TM) - 0.058, 0.36 - Math.abs(z) - 0.55 * (y - Y_TM), 0.012), x + 1.72 - 0.5 * (y - Y_TM), 0.012);
setM(region(mesh, rear, fPodR, 0.07), 'black');
for (const yk of Y_T) {
  const fBar = (x, y, z) => rInt(rInt(Math.abs(y - yk) - T_BAR, 0.395 - Math.abs(z) - 0.55 * (yk - Y_TM), 0.006), x + 1.755 - 0.5 * (yk - Y_TM), 0.006);
  for (const t of region(mesh, rear, fBar, 0.035)) { t.m = 'tail'; t.part = 'tail'; }
}
// parachoques de atrás: protector plateado y reflectores
const fSkidR = (x, y, z) => rInt(rInt(y - 0.4, Math.abs(z) - (0.52 - 0.6 * (y - 0.3)), 0.015), x + 1.92, 0.01);
setM(region(mesh, lowEnd(-1), fSkidR, 0.14), 'silver');
const fRefl = (x, y, z) => rInt(Math.abs(y - 0.455) - 0.014, Math.abs(Math.abs(z) - 0.68) - 0.075, 0.004);
setM(region(mesh, rear, fRefl, 0.035), 'refl');
// junta de la tapa de atrás
const fGate = (x, y, z) => rInt(Math.abs(z) - 0.76, 0.6 - y, 0.05);
setM(band(mesh, (t) => rear(t) && cx(t) < -1.95 && t.m !== 'tail', fGate, 0.004, 0.2), 'gap');

// ----- ventanas de los costados -----
const cabSide = (t) => t.grp === 'cab' && t.tag === 'cside';
const yWinTop = (x) => cabGeo(x).yw0 - 0.022;
const gTop = (x, y, off = 0) => {
  const s = (yWinTop(x + 0.01) - yWinTop(x - 0.01)) / 0.02;
  return (y - yWinTop(x) - off) / Math.hypot(1, s);
};
// línea del pilar de atrás (más gruesa abajo)
const D0 = [-1.5, 1.5], D1 = [-1.86, 1.07];
const gD = (x, y, off = 0) => { const dx = D1[0] - D0[0], dy = D1[1] - D0[1], l = Math.hypot(dx, dy); return ((x - D0[0]) * dy - (y - D0[1]) * dx) / l - off; };
const fDLO = (x, y) => rInt(rInt(ysF(x) + 0.036 - y, gTop(x, y), 0.03), gD(x, y), 0.03);
setM(region(mesh, cabSide, (x, y) => fDLO(x, y) - 0.012, 0.2), 'gap');   // el caucho alrededor
setM(region(mesh, cabSide, fDLO, 0.2), 'glass');
const X_B = -0.09, X_C = -1.06;
setM(region(mesh, (t) => cabSide(t) && t.m === 'glass', (x) => Math.abs(x - X_B) - 0.045), 'black');
setM(region(mesh, (t) => cabSide(t) && t.m === 'glass', (x) => Math.abs(x - X_C) - 0.04), 'black');

// ----- parabrisas, techo de vidrio y luneta -----
const cabTop = (t) => t.grp === 'cab' && t.tag === 'ctop';
const fWind = (x, y, z) => rInt(0.31 - x, Math.abs(z) - (cabGeo(x).zt - 0.012), 0.05);
setM(region(mesh, cabTop, fWind, 0.2), 'glass');
const fPano = (x, y, z) => rInt(Math.abs(x + 0.6) - 0.7, Math.abs(z) - (cabGeo(x).zt - 0.13), 0.08);
setM(region(mesh, cabTop, fPano, 0.2), 'glass');
const fBack = (x, y, z) => rInt(x + 1.775, Math.abs(z) - (cabGeo(x).zt - 0.02), 0.04);
setM(region(mesh, cabTop, fBack, 0.2), 'glass');
// rejilla al pie del parabrisas (plástico)
const fCowl = (x, y, z) => { const zz = Math.abs(z) / 0.86; return Math.max(x - (1.115 - 0.3 * zz * zz), 0.6 - x); };
setM(region(mesh, (t) => isLow(t) && (t.tag === 'top' || t.tag === 'hoodgap'), fCowl, 0.2), 'dark');

// ----- puertas -----
const sideSkin = (t) => (lowSide(t) || t.grp === 'cab' || (isLow(t) && t.tag !== 'floor' && t.tag !== 'sill')) && Math.abs(cz(t)) > 0.45 && cx(t) < 1.0 && cx(t) > -1.5;
const X_DF = 0.86, Y_DB = 0.337;
const fDoorF = (x, y) => rInt(rInt(rInt(x - X_DF, gTop(x, y, 0.034), 0.02), X_B - x, 0.02), Y_DB - y, 0.035);
const fDoorR = (x, y) => rInt(rInt(rInt(x - X_B, gTop(x, y, 0.034), 0.02), X_C - x, 0.02), Math.max(Y_DB - y, RA + 0.085 - Math.hypot(x - AXR, y - WR)), 0.035);
setM(band(mesh, (t) => sideSkin(t) && cx(t) < 0, fDoorR, 0.004, 0.2), 'gap');
refine(mesh, sideSkin, fDoorF, 0.2);
cut(mesh, sideSkin, (x, y) => fDoorF(x, y) + 0.007);
cut(mesh, sideSkin, fDoorF);
for (const t of mesh.T) {
  if (!sideSkin(t)) continue;
  const c = mesh.centroid(t), f = fDoorF(c[0], c[1]);
  if (f < 0) { t.part = c[2] > 0 ? 'doorR' : 'doorL'; t.door = Math.sign(c[2]); if (f > -0.007) t.m = 'gap'; }
}
// manijas al ras
const handle = (x0) => (x, y) => rInt(Math.abs(x - x0) - 0.085, Math.abs(y - (ysF(x) - 0.062)) - 0.014, 0.012);
for (const x0 of [0.06, -0.91]) {
  const sel = (t) => lowSide(t) && Math.abs(cx(t) - x0) < 0.2;
  setM(region(mesh, sel, (x, y) => handle(x0)(x, y) - 0.005, 0.03), 'gap');
  setM(region(mesh, sel, handle(x0), 0.03), 'chrome');
}
// tapa de carga (lado del conductor, atrás)
setM(band(mesh, (t) => lowSide(t) && cz(t) < -0.5 && cx(t) < -1.5, (x, y) => rInt(Math.abs(x + 1.83) - 0.07, Math.abs(y - 0.86) - 0.07, 0.03), 0.0035, 0.04), 'gap');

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
  let lo = s > 0 ? 1.5 : -1.5, hi = s > 0 ? XF : XR;
  const inside = (x) => y > ybF(x) && y < ysF(x) && zSide(x, y) > z;
  for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (inside(m)) lo = m; else hi = m; }
  return lo;
}
// placas (planas, apoyadas en la piel)
for (const s of [1, -1]) {
  const yc = s > 0 ? 0.585 : 0.79, hw = 0.2, hh = 0.073;
  const xT = skinX(yc + hh, 0.1, s), xB = skinX(yc - hh, 0.1, s);
  const q = (dz, dy, out) => [lerp(xB, xT, (dy + hh) / (2 * hh)) + s * out, yc + dy, dz];
  const faces = s > 0 ? 'XyYzZ' : 'xyYzZ', o = (u, a, b) => ((s > 0 ? u : !u) ? a : b);
  hexa(det, (u, v, w) => q(w ? hw : -hw, v ? hh : -hh, o(u, 0.016, -0.06)), A('plate'), faces);
  hexa(det, (u, v, w) => q(w ? hw + 0.012 : -hw - 0.012, v ? hh + 0.012 : -hh - 0.012, o(u, 0.011, -0.06)), A('dark'), faces);
}
// espejos (van con la puerta)
for (const s of [1, -1]) {
  const part = s > 0 ? 'doorR' : 'doorL', xm = 0.66, ym = ysF(0.66) + 0.075, z0 = zSide(xm, ysF(xm) - 0.02);
  ellipsoid(det, [xm, ym, s * (z0 + 0.135)], [0.062, 0.058, 0.105], A('paint', part, { mirror: 1 }), 0.75, 12, 8);
  hexa(det, (u, v, w) => [xm - 0.03 + u * 0.07, ym - 0.085 + v * 0.05 + w * 0.03, s * (z0 - 0.05 + w * 0.12)], A('black', part));
}
// barras de techo
for (const s of [1, -1]) {
  const path = [], zr = 0.6;
  const xs = [0.02, -0.04, -0.3, -0.6, -0.9, -1.2, -1.42, -1.5];
  xs.forEach((x, i) => path.push([x, roofY(x, zr) + (i === 0 || i === xs.length - 1 ? -0.004 : 0.034), s * zr]));
  tube(det, path, [[-0.016, -0.012], [0.016, -0.012], [0.016, 0.006], [0.009, 0.013], [-0.009, 0.013], [-0.016, 0.006]], A('rail'));
}
// alerón sobre la luneta, con la luz de freno alta
{
  const x0 = -1.69, x1 = -1.87, zw = (x) => cabGeo(x0).zt + 0.03 - (x0 - x) * 0.25;
  hexa(det, (u, v, w) => { const x = u ? x1 : x0; return [x, roofY(x0, 0) - (u ? 0.012 : 0) + (v ? 0.004 : u ? -0.016 : -0.05), (w ? 1 : -1) * zw(x)]; }, A('paint'), 'XYzZ');
  hexa(det, (u, v, w) => { const x = u ? x1 : x0; return [x, roofY(x0, 0) - (u ? 0.012 : 0) + (v ? -0.016 : -0.05) - (u ? 0 : 0), (w ? 1 : -1) * zw(x)]; }, A('black'), 'y');
  box(det, x1 - 0.004, x1 + 0.01, roofY(x0, 0) - 0.03, roofY(x0, 0) - 0.012, -0.2, 0.2, A('tail', 'tail'), 'xyYzZ');
}
// antena
hexa(det, (u, v, w) => { const x = -1.42 - u * 0.2; return [x + (v ? (u ? 0.05 : -0.12) : 0), roofY(x, 0) - 0.01 + v * 0.075, (w ? 1 : -1) * (v ? 0.006 : 0.028)]; }, A('black'));

mesh.add(det);

// ---------- interior (se ve al abrir una puerta) ----------
// pared de adentro de la cabina: z a la altura y (5 cm adentro de la piel)
const zIn = (x, y) => Math.min(0.8, wsF(x) - 0.014 - Math.max(0, y - ysF(x)) * TUM - 0.045);
const X_I0 = -1.02, X_I1 = 0.9, Y_FLOOR = 0.3;
{
  // casco: piso, paredes y techo mirando hacia adentro; fondo atrás de los asientos y frente bajo el parabrisas
  const shell = new Mesh(), xs = [];
  for (let i = 0; i <= 14; i++) xs.push(lerp(X_I0, X_I1, i / 14));
  const sec = (x) => {
    const g = cabGeo(x), pts = [[0, Y_FLOOR], [0.8, Y_FLOOR]], yTop = g.yw - 0.04;
    for (let i = 1; i <= 5; i++) { const y = lerp(Y_FLOOR, yTop, i / 5); pts.push([zIn(x, y), y]); }
    const zt = zIn(x, yTop) - 0.05;
    pts.push([zt, g.yre - 0.03]);
    for (let i = 1; i <= 3; i++) { const z = zt * (1 - i / 3); pts.push([z, roofY(x, z) - 0.035]); }
    return pts;
  };
  loft(shell, xs, sec, [...Array(6).fill('iwall'), ...Array(4).fill('iroof')], { grp: 'shell', m: 'inner', part: 'body', sg: 5 });
  for (const t of shell.T) { const k = t.b; t.b = t.c; t.c = k; }
  for (const [x, dir] of [[X_I0, 1], [X_I1, -1]]) {
    const pts = sec(x), c = shell.v(x, 0.9, 0);
    for (const sg of [1, -1]) for (let i = 0; i + 1 < pts.length; i++) {
      const p = shell.v(x, pts[i][1], sg * pts[i][0]), q = shell.v(x, pts[i + 1][1], sg * pts[i + 1][0]);
      sg * dir < 0 ? shell.tri(c, p, q, { grp: 'shell', m: 'inner', part: 'body', sg: 6 }) : shell.tri(c, q, p, { grp: 'shell', m: 'inner', part: 'body', sg: 6 });
    }
  }
  if (process.env.STATS) { const c = {}; for (const t of shell.T) if (t.sg === 6) { const n = shell.rawN(t), x = shell.centroid(t)[0].toFixed(2), z = Math.sign(shell.centroid(t)[2]), k = x + ' z' + z + ' nx' + Math.sign(n[0]); c[k] = (c[k] || 0) + 1; } console.log('tapas', JSON.stringify(c)); }
  // el hueco de las puertas
  const wallSel = (t) => t.tag === 'iwall' && Math.abs(shell.centroid(t)[2]) > 0.5;
  refine(shell, wallSel, fDoorF, 0.2, 0.008);
  cut(shell, wallSel, fDoorF);
  shell.T = shell.T.filter((t) => { if (!wallSel(t)) return true; const c = shell.centroid(t); return fDoorF(c[0], c[1]) > 0; });
  mesh.add(shell);

  const it = new Mesh();
  // tablero, pantalla, consola, volante y asientos
  box(it, 0.46, X_I1, 0.74, 0.97, -0.68, 0.68, A('trim'), 'xYzZ');
  hexa(it, (u, v, w) => [0.455 - u * 0.012 - v * 0.03, 0.95 + v * 0.16, (w ? 1 : -1) * 0.16], A('screen'));
  box(it, -0.35, 0.46, Y_FLOOR, 0.6, -0.1, 0.1, A('trim'), 'xXYzZ');
  {
    const c = [0.36, 0.96, -0.4], path = [];
    for (let k = 0; k <= 14; k++) { const t = (k / 14) * Math.PI * 2; path.push([c[0] + Math.sin(t) * 0.17 * 0.35, c[1] + Math.sin(t) * 0.17 * 0.94, c[2] + Math.cos(t) * 0.17]); }
    tube(it, path, [[-0.014, -0.014], [0.014, -0.014], [0.014, 0.014], [-0.014, 0.014]], A('trim'), false);
    box(it, 0.36, 0.47, 0.92, 0.97, -0.43, -0.37, A('trim'));
  }
  for (const s of [1, -1]) {
    const zc = s * 0.4;
    box(it, -0.28, 0.22, 0.48, 0.6, zc - 0.24, zc + 0.24, A('seat'));
    hexa(it, (u, v, w) => [-0.28 + u * 0.12 - v * 0.14, 0.58 + v * 0.62, zc + (w ? 1 : -1) * (0.24 - v * 0.03)], A('seat'));
    hexa(it, (u, v, w) => [-0.39 + u * 0.09 - v * 0.02, 1.22 + v * 0.16, zc + (w ? 1 : -1) * 0.12], A('seat'));
  }
  box(it, X_I0, -0.66, 0.48, 0.6, -0.72, 0.72, A('seat'), 'XYzZ');
  hexa(it, (u, v, w) => [X_I0 + 0.01 + u * 0.12 - v * 0.02, 0.58 + v * 0.56, (w ? 1 : -1) * 0.7], A('seat'));
  mesh.add(it);

  for (const s of [1, -1]) {
    const part = s > 0 ? 'doorR' : 'doorL';
    // marco del hueco (en la carrocería, mira hacia el hueco) y canto de la puerta (mira hacia afuera de ella)
    const edges = border(mesh, (t) => t.door === s, (t) => !t.door && (t.grp === 'low' || t.grp === 'cab'));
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
    for (let i = 0; i <= nx; i++) { g.push([]); for (let k = 0; k <= ny; k++) { const x = lerp(X_B - 0.02, X_DF + 0.02, i / nx), y = lerp(Y_DB - 0.02, 1.0, k / ny); g[i].push(tr.v(x, y, s * zIn(x, y))); } }
    for (let i = 0; i < nx; i++) for (let k = 0; k < ny; k++) {
      const q = [g[i][k], g[i + 1][k], g[i + 1][k + 1], g[i][k + 1]];
      s > 0 ? tr.quad(q[0], q[3], q[2], q[1], A('trim', part, { sg: 9 })) : tr.quad(q[0], q[1], q[2], q[3], A('trim', part, { sg: 9 }));
    }
    cut(tr, () => true, fDoorF);
    cut(tr, () => true, (x, y) => y - (ysF(x) - 0.03));
    tr.T = tr.T.filter((t) => { const c = tr.centroid(t); return fDoorF(c[0], c[1]) < 0 && c[1] < ysF(c[0]) - 0.03; });
    mesh.add(tr);
    // apoyabrazos
    hexa(mesh, (u, v, w) => { const x = lerp(X_B + 0.14, X_DF - 0.22, u); return [x, 0.74 + v * 0.05, s * (zIn(x, 0.76) - w * 0.06)]; }, A('inner', part), 'xXyYZ');
  }
}

// ---------- rueda (el eje a lo largo de Z, la cara de afuera hacia +Z) ----------
const wheel = new Mesh();
{
  const b = 0.1175, R = WR, rr = 0.247, SEG = 30, W = (m) => ({ m, part: 'wheel', grp: 'wheel' });
  lathe(wheel, [[rr, -b + 0.012], [rr + 0.03, -b], [R - 0.04, -b], [R - 0.01, -b + 0.02], [R, -b + 0.05], [R, b - 0.05], [R - 0.01, b - 0.02], [R - 0.04, b], [rr + 0.03, b], [rr, b - 0.014]], SEG, W('tire'));
  // aro: pestaña, barril por dentro y fondo
  lathe(wheel, [[rr, b - 0.014], [rr - 0.012, b - 0.014], [rr - 0.022, b - 0.04]], SEG, W('rim'));
  lathe(wheel, [[rr - 0.022, b - 0.04], [rr - 0.03, b - 0.13], [0, b - 0.13]], SEG, W('rimdark'));
  // disco de freno y mordaza
  lathe(wheel, [[0.168, b - 0.118], [0.168, b - 0.1], [0, b - 0.1]], 20, W('disc'));
  hexa(wheel, (u, v, w) => { const a = 2.2 + u * 0.7, r = 0.105 + v * 0.085; return [r * Math.cos(a), r * Math.sin(a), b - 0.1 + w * 0.028]; }, W('caliper'), 'xXyYZ');
  // rayos: siete, angostos al medio y abiertos hacia el aro
  const NS = 7, zf = (r) => b - 0.062 + 0.036 * Math.pow(r / rr, 1.6);
  for (let k = 0; k < NS; k++) {
    const a0 = (k / NS) * Math.PI * 2 + 0.2;
    const rs = [0.05, 0.13, rr - 0.012], hw = [0.034, 0.023, 0.04];
    for (let sgm = 0; sgm < 2; sgm++) {
      hexa(wheel, (u, v, w) => {
        const r = rs[sgm + u], h = hw[sgm + u] * (v ? 1 : -1) * (w ? 1 : 1.25);
        const x = r * Math.cos(a0) - h * Math.sin(a0), y = r * Math.sin(a0) + h * Math.cos(a0);
        return [x, y, zf(r) - (w ? 0 : 0.035)];
      }, W('rimdark'), 'yY');
      hexa(wheel, (u, v, w) => {
        const r = rs[sgm + u], h = hw[sgm + u] * (v ? 1 : -1);
        return [r * Math.cos(a0) - h * Math.sin(a0), r * Math.sin(a0) + h * Math.cos(a0), zf(r) - (w ? 0 : 0.035)];
      }, W('rim'), 'Z');
    }
  }
  // centro
  lathe(wheel, [[0.066, b - 0.1], [0.066, zf(0.05) + 0.004], [0.03, zf(0.05) + 0.01], [0, zf(0.05) + 0.01]], 18, (i) => W(i >= 2 ? 'rimdark' : 'rim'));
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
for (const k of ['body', 'head', 'tail', 'doorL', 'doorR']) { if (!parts[k]) throw new Error('falta la parte ' + k); enc[k] = encodePart(parts[k], MeshoptEncoder); tris += parts[k].length; }
enc.wheel = encodePart(wparts.wheel, MeshoptEncoder); tris += wparts.wheel.length * 4;
let zmax = 0, ymax = 0;
for (let i = 0; i < mesh.P.length; i += 3) { zmax = Math.max(zmax, Math.abs(mesh.P[i + 2])); ymax = Math.max(ymax, mesh.P[i + 1]); }
const hingeY = 0.7, hingeZ = +zSide(X_DF, hingeY).toFixed(3);
const out = {
  v: 1, id: ID, title: 'Ceibo Estero (diseño propio del juego)', author: 'Estado de Excepción', license: 'propio', url: '',
  L: +(XF - XR).toFixed(3), W: +(zmax * 2).toFixed(3), H: +ymax.toFixed(3),
  parts: { body: enc.body, head: enc.head, tail: enc.tail, wheel: enc.wheel, doorL: enc.doorL, doorR: enc.doorR },
  wheel: { r: WR, pos: [[AXF, WR, TRACK], [AXF, WR, -TRACK], [AXR, WR, TRACK], [AXR, WR, -TRACK]] },
  doors: [{ side: 1, hinge: [X_DF, hingeY, hingeZ] }, { side: -1, hinge: [X_DF, hingeY, -hingeZ] }],
  tris,
};
const file = path.join(ROOT, 'public/carros3d', ID + '.json');
fs.writeFileSync(file, JSON.stringify(out));
console.log(ID, 'triángulos', tris, Object.fromEntries(Object.entries(enc).map(([k, p]) => [k, p.ni / 3])), (fs.statSync(file).size / 1024).toFixed(0) + ' KB', 'alto', out.H, 'ancho', out.W);
