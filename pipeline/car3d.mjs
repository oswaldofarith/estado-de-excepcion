// Convierte los modelos 3D de carros (GLB con licencia libre, ver pipeline/carros3d.json) al formato liviano del
// juego: public/carros3d/<id>.json. Cada carro queda en una sola malla con colores por vértice (sin texturas, así
// los logos pintados desaparecen), la pintura marcada para cambiarla de color, las luces de adelante y de atrás
// aparte (para que brillen de noche y se rompan al chocar) y una rueda suelta con la posición de las cuatro (giran).
// Se quita el interior, los emblemas y lo que no se ve desde afuera, se adelgaza al número de triángulos que pide
// la tabla y se lleva a las medidas del juego: largo en X (la trompa hacia +X), alto en Y, ancho en Z, suelo en 0.
//
// Herramientas (no son del juego, no van en package.json): en otra carpeta
//   npm i @gltf-transform/core @gltf-transform/extensions meshoptimizer sharp
// y correr con TOOLS=<esa carpeta>/node_modules:
//   TOOLS=/tmp/tools/node_modules node pipeline/car3d.mjs [id …]        convierte (todos si no se dice cuál)
//   TOOLS=… node pipeline/car3d.mjs --list <archivo.glb>                 muestra materiales y nodos para armar la tabla
//   HL='^material \\|' TOOLS=… node pipeline/car3d.mjs --preview <archivo.glb> <salida.png>   resalta lo que casa con HL
//   DBGC=1 / DBGW=1 al convertir: colores sin papel por área / piezas candidatas a rueda
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const TOOLS = process.env.TOOLS || path.resolve('node_modules');
const imp = (p) => import(pathToFileURL(path.join(TOOLS, p)).href);
const { NodeIO } = await imp('@gltf-transform/core/dist/index.js');
const { ALL_EXTENSIONS } = await imp('@gltf-transform/extensions/dist/index.js');
const { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } = await imp('meshoptimizer/index.js');
const sharp = (await imp('sharp/dist/index.mjs')).default;
const { visibility, camera, shade } = await import('./raster.mjs');
await MeshoptSimplifier.ready; await MeshoptEncoder.ready; await MeshoptDecoder.ready;

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const TABLE = JSON.parse(fs.readFileSync(path.join(ROOT, 'pipeline/carros3d.json'), 'utf8'));
const OUT = path.join(ROOT, 'public/carros3d');

// ---------- papeles de cada pieza, por nombre de material, malla o nodo ----------
// drop: no se dibuja; paint: la pintura (cambia de color); glass; chrome; dark (plástico negro); tire; rim;
// head / tail: luces; plate: placa; other: lo demás con su color.
const RULES = [
  ['drop', /logo|badge|emblem|brand|decal|sticker|interior|seat|steer|driving_?wheel|dash|pedal|engine|motor|driver|shadow|ground|floor_plane|^plane|caliper|brake_?dis|disc|chassis_under|undercarriage|exhaust_inner|mirror_glass_in|speaker|gear|belt|airbag|carpet|headliner|door_in|cockpit|license_?text/i],
  ['tire', /tire|tyre|rubber|neum|llanta/i],
  ['rim', /rim|wheel|rueda|hub|spoke|aro|alloy|nut|bolt/i],
  ['head', /head_?l|headlamp|head_?lamp|front_?light|frontlight|front_?lamp|faro|drl|fog|turn_?signal_?f|blinker_?f/i],
  ['tail', /tail|rear_?light|rearlight|back_?light|brake_?light|stop_?light|rear_?lamp|calavera|reverse/i],
  ['glass', /glass|window|windshield|windscreen|vidrio|cristal|transparent/i],
  ['chrome', /chrome|cromo|metal_?bright|silver_?trim/i],
  ['plate', /plate|placa|license/i],
  ['paint', /paint|carpaint|car_?paint|body_?col|bodycolor|exterior|pintura|^body$|_body$|body_main/i],
  ['dark', /black|plastic|rubber_trim|trim|grille|grill|matte|dark|bumper_?low|mud/i],
];
const roleOf = (names, over) => {
  const s = names.filter(Boolean).join(' | ');
  for (const [re, role] of over) if (new RegExp(re, 'i').test(s)) return role;
  for (const [role, re] of RULES) if (re.test(s)) return role;
  return null;
};
const GLOSS = { paint: 1, glass: 1, chrome: 0.7, head: 0.5, tail: 0.5, plate: 0.2, rim: 0.55, tire: 0.03, dark: 0.15, other: 0.35 };
// el código de papel va en el cuarto byte del color de cada vértice
export const CODE = { other: 0, paint: 1, glass: 2, chrome: 3, dark: 4, tire: 5, rim: 6, plate: 7, head: 8, tail: 9 };
const GLASS_SRGB = [0x1c, 0x28, 0x33];

// ---------- lectura ----------
async function readDoc(file) {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  try {
    const draco = (await imp('draco3dgltf/draco3dgltf.js')).default;
    io.registerDependencies({ 'draco3d.decoder': await draco.createDecoderModule() });
  } catch { /* sin draco: casi ningún modelo de Sketchfab lo usa */ }
  return io.read(file);
}
const texAvg = new Map();
async function avgColor(tex) {
  if (!tex) return null;
  if (texAvg.has(tex)) return texAvg.get(tex);
  let c = null;
  try {
    const st = await sharp(Buffer.from(tex.getImage())).removeAlpha().stats();
    c = st.channels.slice(0, 3).map((ch) => ch.mean / 255);
  } catch { c = null; }
  texAvg.set(tex, c);
  return c;
}
// textura completa en RGBA, para sacar el color de cada triángulo donde el modelo pinta con texturas
const texRaw = new Map();
async function rawTex(tex) {
  if (!tex) return null;
  if (texRaw.has(tex)) return texRaw.get(tex);
  let r = null;
  try {
    const { data, info } = await sharp(Buffer.from(tex.getImage())).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    r = { data, w: info.width, h: info.height };
  } catch { r = null; }
  texRaw.set(tex, r);
  return r;
}
// color sRGB 0..1 de cada triángulo de una primitiva (textura en los vértices y el centro, por el color del
// material y el de los vértices); null si el color es parejo
async function triColors(o) {
  const mat = o.p.getMaterial();
  const tex = mat ? await rawTex(mat.getBaseColorTexture()) : null;
  const ti = mat && mat.getBaseColorTextureInfo();
  const uv = tex && o.p.getAttribute('TEXCOORD_' + (ti ? ti.getTexCoord() : 0));
  const vc = o.p.getAttribute('COLOR_0');
  if (!(tex && uv) && !vc) return null;
  const pos = o.p.getAttribute('POSITION'), idx = o.p.getIndices();
  const n = idx ? idx.getCount() : pos.getCount();
  const out = new Float32Array(n);
  const f = mat ? mat.getBaseColorFactor() : [1, 1, 1, 1];
  const a = [0, 0], c4 = [0, 0, 0, 0];
  const samp = (u, v, acc) => {
    u = u - Math.floor(u); v = v - Math.floor(v);
    const x = Math.min(tex.w - 1, Math.floor(u * tex.w)), y = Math.min(tex.h - 1, Math.floor(v * tex.h)), k = (y * tex.w + x) * 4;
    acc[0] += tex.data[k] / 255; acc[1] += tex.data[k + 1] / 255; acc[2] += tex.data[k + 2] / 255;
  };
  for (let t = 0; t < n; t += 3) {
    const acc = [0, 0, 0];
    const vi = [0, 1, 2].map((c) => (idx ? idx.getScalar(t + c) : t + c));
    if (tex && uv) {
      let su = 0, sv = 0;
      for (const i of vi) { uv.getElement(i, a); samp(a[0], a[1], acc); su += a[0]; sv += a[1]; }
      samp(su / 3, sv / 3, acc); samp(su / 3, sv / 3, acc);
      for (let k = 0; k < 3; k++) acc[k] /= 5;
    } else acc[0] = acc[1] = acc[2] = 1;
    if (vc) {
      const m = [0, 0, 0];
      for (const i of vi) { vc.getElement(i, c4); for (let k = 0; k < 3; k++) m[k] += l2s(c4[k]) / 3; }
      for (let k = 0; k < 3; k++) acc[k] *= m[k];
    }
    for (let k = 0; k < 3; k++) out[t + k] = acc[k] * l2s(f[k]);
  }
  return out;
}
const s2l = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const l2s = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);

// todas las primitivas en coordenadas del mundo
async function collect(doc) {
  const out = [];
  const scene = doc.getRoot().getDefaultScene() || doc.getRoot().listScenes()[0];
  const visit = (node, parent) => {
    const M = mul(parent, node.getMatrix());
    const mesh = node.getMesh();
    if (mesh) for (const p of mesh.listPrimitives()) out.push({ node, mesh, p, M });
    for (const c of node.listChildren()) visit(c, M);
  };
  for (const n of scene.listChildren()) visit(n, I4());
  for (const o of out) {
    const mat = o.p.getMaterial();
    o.matName = mat ? mat.getName() : '';
    const f = mat ? mat.getBaseColorFactor() : [0.8, 0.8, 0.8, 1];
    const tc = mat ? await avgColor(mat.getBaseColorTexture()) : null;
    // color en sRGB 0..1
    o.color = [0, 1, 2].map((i) => l2s(f[i]) * (tc ? tc[i] : 1));
    o.alpha = (mat && mat.getAlphaMode() === 'BLEND') || f[3] < 0.9;
    const em = mat ? mat.getEmissiveFactor() : [0, 0, 0];
    o.emissive = em[0] + em[1] + em[2] > 0.3 || !!(mat && mat.getEmissiveTexture());
    const pos = o.p.getAttribute('POSITION');
    o.tris = (o.p.getIndices() ? o.p.getIndices().getCount() : pos.getCount()) / 3;
  }
  return out;
}
function I4() { return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; }
function mul(a, b) {
  const r = new Array(16);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    let s = 0;
    for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k];
    r[i * 4 + j] = s;
  }
  return r;
}

// ---------- --list: para armar la tabla ----------
async function list(file) {
  const doc = await readDoc(file);
  const prims = await collect(doc);
  const byKey = new Map();
  for (const o of prims) {
    const k = o.matName + ' || ' + o.mesh.getName() + ' || ' + o.node.getName();
    const e = byKey.get(k) || { tris: 0, color: o.color, alpha: o.alpha, emissive: o.emissive, role: roleOf([o.matName, o.mesh.getName(), o.node.getName()], []) };
    e.tris += o.tris; byKey.set(k, e);
  }
  const rows = [...byKey.entries()].sort((a, b) => b[1].tris - a[1].tris);
  let total = 0;
  for (const [k, e] of rows) {
    total += e.tris;
    const hex = '#' + e.color.map((c) => Math.round(Math.min(1, c) * 255).toString(16).padStart(2, '0')).join('');
    console.log(String(Math.round(e.tris)).padStart(8), hex, (e.alpha ? 'A' : ' ') + (e.emissive ? 'E' : ' '), (e.role || '?').padEnd(6), k);
  }
  console.log('total triángulos', Math.round(total), 'primitivas', prims.length);
}

// ---------- conversión ----------
// lee el modelo y deja cada triángulo en el mundo con su papel (por nombres) y su color sRGB
async function load(entry) {
  const doc = await readDoc(entry.file);
  const prims = await collect(doc);
  const over = Object.entries(entry.roles || {});
  const T = [], R = [], C = [], PR = []; // posiciones, papel, color, primitiva
  for (let pi = 0; pi < prims.length; pi++) {
    const o = prims[pi];
    let role = roleOf([o.matName, o.mesh.getName(), o.node.getName()], over);
    if (!role && o.alpha) role = 'glass';
    o.role = role;
    if (role === 'drop') continue;
    // modelos pintados con textura sobre pocos triángulos: se parten en n×n para que el borde de las ventanas y
    // las luces siga a la textura (luego se vuelven a adelgazar)
    if (entry.subdiv && (await subdivided(o, entry.subdiv, role, pi, T, R, C, PR))) continue;
    const tc = await triColors(o);
    const pos = o.p.getAttribute('POSITION'), idx = o.p.getIndices();
    const n = idx ? idx.getCount() : pos.getCount();
    const v = [0, 0, 0], M = o.M;
    const get = (i) => { pos.getElement(i, v); return [M[0] * v[0] + M[4] * v[1] + M[8] * v[2] + M[12], M[1] * v[0] + M[5] * v[1] + M[9] * v[2] + M[13], M[2] * v[0] + M[6] * v[1] + M[10] * v[2] + M[14]]; };
    // una matriz con determinante negativo (espejo) invierte el orden de los vértices
    const det = M[0] * (M[5] * M[10] - M[9] * M[6]) - M[4] * (M[1] * M[10] - M[9] * M[2]) + M[8] * (M[1] * M[6] - M[5] * M[2]);
    for (let t = 0; t < n; t += 3) {
      const i0 = idx ? idx.getScalar(t) : t, i1 = idx ? idx.getScalar(t + 1) : t + 1, i2 = idx ? idx.getScalar(t + 2) : t + 2;
      const p0 = get(i0), p1 = det < 0 ? get(i2) : get(i1), p2 = det < 0 ? get(i1) : get(i2);
      T.push(...p0, ...p1, ...p2);
      R.push(role);
      C.push(tc ? [tc[t], tc[t + 1], tc[t + 2]] : o.color);
      PR.push(pi);
    }
  }
  return { T, R, C, PR, prims };
}

async function subdivided(o, n, role, pi, T, R, C, PR) {
  const mat = o.p.getMaterial();
  const tex = mat ? await rawTex(mat.getBaseColorTexture()) : null;
  const ti = mat && mat.getBaseColorTextureInfo();
  const uv = tex && o.p.getAttribute('TEXCOORD_' + (ti ? ti.getTexCoord() : 0));
  if (!uv) return false;
  const f = mat.getBaseColorFactor();
  const pos = o.p.getAttribute('POSITION'), idx = o.p.getIndices();
  const cnt = idx ? idx.getCount() : pos.getCount();
  const v = [0, 0, 0], a = [0, 0], M = o.M;
  const P = (i) => { pos.getElement(i, v); return [M[0] * v[0] + M[4] * v[1] + M[8] * v[2] + M[12], M[1] * v[0] + M[5] * v[1] + M[9] * v[2] + M[13], M[2] * v[0] + M[6] * v[1] + M[10] * v[2] + M[14]]; };
  const U = (i) => { uv.getElement(i, a); return [a[0], a[1]]; };
  const det = M[0] * (M[5] * M[10] - M[9] * M[6]) - M[4] * (M[1] * M[10] - M[9] * M[2]) + M[8] * (M[1] * M[6] - M[5] * M[2]);
  const samp = (u, w) => {
    u -= Math.floor(u); w -= Math.floor(w);
    const x = Math.min(tex.w - 1, Math.floor(u * tex.w)), y = Math.min(tex.h - 1, Math.floor(w * tex.h)), k = (y * tex.w + x) * 4;
    return [tex.data[k] / 255, tex.data[k + 1] / 255, tex.data[k + 2] / 255];
  };
  const mix = (A, B, Cc, b) => A.map((_, k) => A[k] * b[0] + B[k] * b[1] + Cc[k] * b[2]);
  for (let t = 0; t < cnt; t += 3) {
    let i0 = idx ? idx.getScalar(t) : t, i1 = idx ? idx.getScalar(t + 1) : t + 1, i2 = idx ? idx.getScalar(t + 2) : t + 2;
    if (det < 0) [i1, i2] = [i2, i1];
    const p = [P(i0), P(i1), P(i2)], q = [U(i0), U(i1), U(i2)];
    const bary = (i, j) => [1 - (i + j) / n, i / n, j / n];
    const emit = (b0, b1, b2) => {
      const ps = [b0, b1, b2].map((b) => mix(p[0], p[1], p[2], b));
      const bc = [0, 1, 2].map((k) => (b0[k] + b1[k] + b2[k]) / 3);
      const uc = mix(q[0], q[1], q[2], bc);
      const c = samp(uc[0], uc[1]);
      T.push(...ps[0], ...ps[1], ...ps[2]); R.push(role); C.push(c.map((x, k) => x * l2s(f[k]))); PR.push(pi);
    };
    for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) {
      emit(bary(i, j), bary(i + 1, j), bary(i, j + 1));
      if (i + j < n - 1) emit(bary(i + 1, j), bary(i + 1, j + 1), bary(i, j + 1));
    }
  }
  return true;
}
const hex2 = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const cdist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// pocos colores para todo el modelo (k-medias pesado por área): así cada grupo de color se adelgaza entero
function palette(C, A, k) {
  const n = C.length;
  if (!n) return [];
  // empezar con los colores más distintos entre los de más área
  const order = [...Array(n).keys()].sort((a, b) => A[b] - A[a]);
  const cent = [C[order[0]].slice()];
  while (cent.length < k) {
    let best = -1, bd = 0;
    for (let j = 0; j < Math.min(n, 4000); j++) {
      const i = order[Math.floor((j * n) / Math.min(n, 4000))];
      const d = Math.min(...cent.map((c) => cdist(c, C[i])));
      if (d > bd) { bd = d; best = i; }
    }
    if (best < 0 || bd < 0.04) break;
    cent.push(C[best].slice());
  }
  const lab = new Int32Array(n);
  for (let it = 0; it < 8; it++) {
    const acc = cent.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < n; i++) {
      let bj = 0, bd = Infinity;
      for (let j = 0; j < cent.length; j++) { const d = cdist(cent[j], C[i]); if (d < bd) { bd = d; bj = j; } }
      lab[i] = bj; const w = A[i] + 1e-9;
      for (let a = 0; a < 3; a++) acc[bj][a] += C[i][a] * w;
      acc[bj][3] += w;
    }
    for (let j = 0; j < cent.length; j++) if (acc[j][3] > 0) for (let a = 0; a < 3; a++) cent[j][a] = acc[j][a] / acc[j][3];
  }
  return { cent, lab };
}

async function convert(entry, opts = {}) {
  const L = entry.L;
  const { T, R, C, PR, prims } = await load(entry);
  let nt = T.length / 9;
  // piezas perdidas (un vértice que se fue lejos, un piso, un objeto aparte): fuera de la caja de casi todo
  {
    const lo = [], hi = [];
    for (let a = 0; a < 3; a++) {
      const v = []; for (let i = a; i < T.length; i += 3 * 7) v.push(T[i]);
      v.sort((x, y) => x - y);
      const p0 = v[Math.floor(v.length * 0.003)], p1 = v[Math.ceil(v.length * 0.997) - 1], m = (p1 - p0) * 0.25;
      lo[a] = p0 - m; hi[a] = p1 + m;
    }
    let k = 0;
    for (let t = 0; t < nt; t++) for (let i = 0; i < 9; i++) { const v = T[t * 9 + i], a = i % 3; if (v < lo[a] || v > hi[a]) { if (R[t] !== 'drop') k++; R[t] = 'drop'; break; } }
    if (k) {
      console.log('  piezas perdidas fuera:', k, 'triángulos');
      const keep = [...Array(nt).keys()].filter((t) => R[t] !== 'drop'), T2 = [];
      for (const t of keep) for (let i = 0; i < 9; i++) T2.push(T[t * 9 + i]);
      const R2 = keep.map((t) => R[t]), C2 = keep.map((t) => C[t]), P2 = keep.map((t) => PR[t]);
      const put = (a, b) => { a.length = b.length; for (let i = 0; i < b.length; i++) a[i] = b[i]; };
      put(T, T2); put(R, R2); put(C, C2); put(PR, P2); nt = keep.length;
    }
  }
  // una rueda suelta (sin poner en el carro) que se usa de modelo para las cuatro: se aparta
  let WS = null;
  if (entry.wheelSource) {
    // la llanta nombrada da la caja; todo lo que cabe en esa caja (aro, tapacubos) es parte de la rueda
    const re = new RegExp(entry.wheelSource, 'i'), keep = [], name = (o) => [o.matName, o.mesh.getName(), o.node.getName()].join(' | ');
    const pb = new Map();
    for (let t = 0; t < nt; t++) { if (!pb.has(PR[t])) pb.set(PR[t], { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }); const b = pb.get(PR[t]); for (let i = 0; i < 9; i++) { const a = i % 3, v = T[t * 9 + i]; if (v < b.min[a]) b.min[a] = v; if (v > b.max[a]) b.max[a] = v; } }
    const seed = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
    for (const [k, b] of pb) if (re.test(name(prims[k]))) for (let a = 0; a < 3; a++) { seed.min[a] = Math.min(seed.min[a], b.min[a]); seed.max[a] = Math.max(seed.max[a], b.max[a]); }
    const inWheel = new Set([...pb].filter(([, b]) => [0, 1, 2].every((a) => b.min[a] >= seed.min[a] - 0.03 && b.max[a] <= seed.max[a] + 0.03)).map(([k]) => k));
    WS = [];
    for (let t = 0; t < nt; t++) {
      if (inWheel.has(PR[t])) WS.push({ p: T.slice(t * 9, t * 9 + 9), c: C[t] });
      else keep.push(t);
    }
    const T2 = [], R2 = keep.map((t) => R[t]), C2 = keep.map((t) => C[t]), P2 = keep.map((t) => PR[t]);
    for (const t of keep) for (let k = 0; k < 9; k++) T2.push(T[t * 9 + k]);
    const put = (a, b) => { a.length = b.length; for (let i = 0; i < b.length; i++) a[i] = b[i]; };
    put(T, T2); put(R, R2); put(C, C2); put(PR, P2);
    nt = T.length / 9;
    console.log('  rueda suelta de modelo:', WS.length, 'triángulos');
  }
  // ---- orientación: giro pedido; el largo en X; la trompa (luces de adelante) hacia +X ----
  rotY(T, ((entry.yaw || 0) * Math.PI) / 180);
  let bb = bbox(T);
  if (!entry.yaw && bb.max[2] - bb.min[2] > bb.max[0] - bb.min[0]) { rotY(T, Math.PI / 2); bb = bbox(T); }
  const cx = (r) => { let s = 0, k = 0; for (let t = 0; t < nt; t++) if (R[t] === r) { s += T[t * 9] + T[t * 9 + 3] + T[t * 9 + 6]; k += 3; } return k ? s / k : null; };
  const hx = cx('head'), tx = cx('tail');
  if (entry.yaw === undefined) {
    if (hx !== null && tx !== null) { if (hx < tx) { rotY(T, Math.PI); bb = bbox(T); } }
    else {
      // sin luces con nombre: la punta con más rojo es la de atrás (las calaveras)
      const span = bb.max[0] - bb.min[0]; let rp = 0, rn = 0;
      for (let t = 0; t < nt; t++) {
        const c = C[t]; if (!(c[0] > 0.35 && c[0] > 1.8 * c[1] && c[0] > 1.8 * c[2])) continue;
        const x = (T[t * 9] + T[t * 9 + 3] + T[t * 9 + 6]) / 3, a = triArea(T.slice(t * 9, t * 9 + 3), T.slice(t * 9 + 3, t * 9 + 6), T.slice(t * 9 + 6, t * 9 + 9));
        if (x > bb.max[0] - 0.12 * span) rp += a; else if (x < bb.min[0] + 0.12 * span) rn += a;
      }
      if (rp > rn) { rotY(T, Math.PI); bb = bbox(T); }
      console.log('  trompa por el rojo de atrás:', rp > rn ? 'girado' : 'como venía', rp.toExponential(2), rn.toExponential(2));
    }
  }
  // ---- medidas: el largo del juego manda ----
  const s = L / (bb.max[0] - bb.min[0]);
  const ox = (bb.max[0] + bb.min[0]) / 2, oz = (bb.max[2] + bb.min[2]) / 2, oy = bb.min[1];
  for (let i = 0; i < T.length; i += 3) { T[i] = (T[i] - ox) * s; T[i + 1] = (T[i + 1] - oy) * s; T[i + 2] = (T[i + 2] - oz) * s; }
  // ---- ruedas por nombre o, si no, por forma (piezas redondas abajo en cada esquina) ----
  const quad = (t) => { const x = T[t * 9] + T[t * 9 + 3] + T[t * 9 + 6], z = T[t * 9 + 2] + T[t * 9 + 5] + T[t * 9 + 8]; return (x > 0 ? 0 : 2) + (z > 0 ? 0 : 1); };
  if (WS) {
    // a la medida del juego: ancho y alto de la carrocería (sin espejos ni antena), las ruedas redondas después
    if (entry.W || entry.H) {
      const g = placeWheels(T, R, C, PR, WS, L, entry, true)?.ground;
      if (g != null) {
        let top = -Infinity, hw = 0;
        for (let t = 0; t < nt; t++) for (let k = 0; k < 9; k += 3) {
          const y = T[t * 9 + k + 1], z = Math.abs(T[t * 9 + k + 2]);
          if (R[t] === 'paint' || R[t] === 'glass') top = Math.max(top, y);
          if (R[t] === 'paint' && y > g + 0.3 && y < g + 0.75) hw = Math.max(hw, z);
        }
        const ky = entry.H ? entry.H / (top - g) : 1, kz = entry.W && hw ? entry.W / 2 / hw : 1;
        for (let i = 0; i < T.length; i += 3) { T[i + 1] = g + (T[i + 1] - g) * ky; T[i + 2] *= kz; }
        console.log(`  a la medida: alto ×${ky.toFixed(3)}, ancho ×${kz.toFixed(3)}`);
      }
    }
    placeWheels(T, R, C, PR, WS, L, entry); nt = T.length / 9;
  }
  const named = [0, 0, 0, 0];
  for (let t = 0; t < nt; t++) if (R[t] === 'tire' || R[t] === 'rim') named[quad(t)]++;
  if (!named.every((c) => c > 20) && !entry.fixedWheels) autoWheels(T, R, PR, L);
  // suelo: lo más bajo de las ruedas
  let ymin = Infinity;
  for (let t = 0; t < nt; t++) if (R[t] === 'tire' || R[t] === 'rim') for (let k = 1; k < 9; k += 3) ymin = Math.min(ymin, T[t * 9 + k]);
  if (isFinite(ymin)) for (let i = 1; i < T.length; i += 3) T[i] -= ymin;
  bb = bbox(T);
  // ---- colores: los de textura se juntan en una paleta corta ----
  const A = [];
  for (let t = 0; t < nt; t++) A[t] = triArea(T.slice(t * 9, t * 9 + 3), T.slice(t * 9 + 3, t * 9 + 6), T.slice(t * 9 + 6, t * 9 + 9));
  {
    const ids = [...Array(nt).keys()].filter((t) => R[t] !== 'glass');
    const { cent, lab } = palette(ids.map((t) => C[t]), ids.map((t) => A[t]), entry.colorsK || 14);
    ids.forEach((t, i) => { C[t] = cent[lab[i]]; });
    if (opts.verbose) {
      const ar = cent.map(() => 0), sum = ids.reduce((a, t) => a + A[t], 0);
      ids.forEach((t, i) => { ar[lab[i]] += A[t]; });
      cent.map((c, j) => [c, ar[j]]).sort((a, b) => b[1] - a[1]).forEach(([c, a]) => console.log('   ', '#' + c.map((v) => Math.round(Math.min(1, v) * 255).toString(16).padStart(2, '0')).join(''), (100 * a / sum).toFixed(1) + '%'));
    }
  }
  // luces sin nombre: claras adelante, rojas atrás (en las puntas, sobre la mitad de la rueda)
  if (!entry.noAutoLights && !R.some((r) => r === 'head' || r === 'tail')) {
    let h = 0, tl = 0;
    for (let t = 0; t < nt; t++) {
      if (R[t] && R[t] !== 'other') continue;
      const c = C[t], x = (T[t * 9] + T[t * 9 + 3] + T[t * 9 + 6]) / 3, y = (T[t * 9 + 1] + T[t * 9 + 4] + T[t * 9 + 7]) / 3;
      if (y < 0.35) continue;
      if (x < bb.min[0] + 0.07 * L && c[0] > 0.3 && c[0] > 1.7 * c[1] && c[0] > 1.7 * c[2]) { R[t] = 'tail'; tl++; }
    }
    console.log('  luces por color: atrás', tl);
  }
  // ---- papeles por color y lugar (para modelos sin nombres útiles) ----
  for (const rule of entry.colorRoles || []) {
    const ref = rule.hex ? hex2(rule.hex) : null, tol = rule.tol ?? 0.12;
    const lum = (c) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2], sat = (c) => Math.max(...c) - Math.min(...c);
    let k = 0;
    for (let t = 0; t < nt; t++) {
      if (R[t] === 'drop' || (rule.from ? !rule.from.includes(R[t] || 'none') : R[t] && R[t] !== 'other' && R[t] !== 'dark' && R[t] !== 'chrome')) continue;
      if (ref ? cdist(C[t], ref) > tol : lum(C[t]) < (rule.lmin ?? 0) || lum(C[t]) > (rule.lmax ?? 1) || sat(C[t]) > (rule.sat ?? 1)) continue;
      const x = (T[t * 9] + T[t * 9 + 3] + T[t * 9 + 6]) / 3 / L, y = (T[t * 9 + 1] + T[t * 9 + 4] + T[t * 9 + 7]) / 3;
      if (rule.where === 'front' && x < (rule.x ?? 0.3)) continue;
      if (rule.where === 'rear' && x > -(rule.x ?? 0.3)) continue;
      if (rule.ymin !== undefined && y < rule.ymin) continue;
      if (rule.ymax !== undefined && y > rule.ymax) continue;
      if (rule.zmax !== undefined && Math.abs((T[t * 9 + 2] + T[t * 9 + 5] + T[t * 9 + 8]) / 3) > rule.zmax) continue;
      if (rule.xmin !== undefined && x < rule.xmin) continue;
      if (rule.xmax !== undefined && x > rule.xmax) continue;
      if (rule.nzmin !== undefined) {
        const o = t * 9, ax = T[o + 3] - T[o], ay = T[o + 4] - T[o + 1], az = T[o + 5] - T[o + 2], bx = T[o + 6] - T[o], by = T[o + 7] - T[o + 1], bz = T[o + 8] - T[o + 2];
        const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
        if (Math.abs(nz) < rule.nzmin * Math.hypot(nx, ny, nz)) continue;
      }
      if (rule.zmin !== undefined && Math.abs((T[t * 9 + 2] + T[t * 9 + 5] + T[t * 9 + 8]) / 3) < rule.zmin) continue;
      R[t] = rule.role; if (rule.set) C[t] = hex2(rule.set); k++;
    }
    console.log(`  color ${rule.hex || 'luz ' + rule.lmin + '-' + rule.lmax} → ${rule.role}: ${k} triángulos`);
  }
  // ---- logos de marca: piezas sueltas chicas y planas al centro del frente o de atrás ----
  if (!entry.keepLogos) {
    const par = new Int32Array(nt).map((_, i) => i), find = (i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
    const owner = new Map(), key = (o) => Math.round(T[o] * 2000) + ',' + Math.round(T[o + 1] * 2000) + ',' + Math.round(T[o + 2] * 2000);
    for (let t = 0; t < nt; t++) for (let c = 0; c < 3; c++) {
      const k = key(t * 9 + c * 3), o = owner.get(k);
      if (o === undefined) owner.set(k, t); else { const a = find(o), b = find(t); if (a !== b) par[a] = b; }
    }
    const box = new Map();
    for (let t = 0; t < nt; t++) {
      const r = find(t); let b = box.get(r);
      if (!b) box.set(r, (b = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity], ok: true, n: 0 }));
      b.n++;
      if (['head', 'tail', 'glass', 'tire', 'rim', 'drop'].includes(R[t])) b.ok = false;
      for (let i = 0; i < 9; i++) { const a = i % 3, v = T[t * 9 + i]; if (v < b.min[a]) b.min[a] = v; if (v > b.max[a]) b.max[a] = v; }
    }
    const gone = new Set(), gy = bbox(T).min[1];
    for (const [r, b] of box) {
      const e = [0, 1, 2].map((a) => b.max[a] - b.min[a]), c = [0, 1, 2].map((a) => (b.max[a] + b.min[a]) / 2);
      if (process.env.LOGOS && Math.abs(c[2]) < 0.15 && Math.abs(c[0]) > 0.4 * L) console.log('   pieza', b.n, e.map((v) => v.toFixed(2)).join('×'), 'y', (c[1] - bbox(T).min[1]).toFixed(2), b.ok ? '' : 'no', [...new Set(R.filter((_, t) => find(t) === r))].join('/'));
      if (!b.ok) continue;
      const big = Math.max(e[1], e[2]), y = c[1] - gy;
      if (process.env.LOGOS && Math.abs(c[2]) < 0.15 && Math.abs(c[0]) > 0.4 * L) console.log('   pieza', b.n, e.map((v) => v.toFixed(2)).join('×'), 'y', (c[1] - gy).toFixed(2), b.ok ? '' : 'no');
      if (big > (entry.logoMax ?? 0.3) || big < 0.04 || e[0] > 0.11) continue;
      if (Math.abs(c[2]) > 0.22 || Math.abs(c[0]) < 0.38 * L || y < 0.3 || y > 1.4) continue;
      if (process.env.LOGOS) console.log('   logo?', b.n, e.map((v) => v.toFixed(2)).join('×'), 'en', c.map((v) => v.toFixed(2)).join(','));
      gone.add(r);
    }
    let k = 0;
    for (let t = 0; t < nt; t++) if (gone.has(find(t))) { R[t] = 'drop'; k++; }
    if (k) console.log(`  logos fuera: ${gone.size} piezas, ${k} triángulos`);
  }
  // ---- luces: «lamp» se parte en las de adelante y las de atrás; los micas (vidrio pegado a una luz, en las puntas)
  // pasan a ser parte de la luz, si no la tapan y de noche no brilla nada ----
  {
    for (let t = 0; t < nt; t++) if (R[t] === 'lamp') R[t] = T[t * 9] + T[t * 9 + 3] + T[t * 9 + 6] > 0 ? 'head' : 'tail';
    const cell = 0.05, hk = (x, y, z) => Math.floor(x / cell) + ',' + Math.floor(y / cell) + ',' + Math.floor(z / cell);
    const lamp = new Map();
    for (let t = 0; t < nt; t++) if (R[t] === 'head' || R[t] === 'tail') for (let c = 0; c < 3; c++) lamp.set(hk(T[t * 9 + c * 3], T[t * 9 + c * 3 + 1], T[t * 9 + c * 3 + 2]), R[t]);
    const near = (x, y, z) => {
      const i = Math.floor(x / cell), j = Math.floor(y / cell), k = Math.floor(z / cell);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) { const r = lamp.get((i + a) + ',' + (j + b) + ',' + (k + c)); if (r) return r; }
      return null;
    };
    const par = new Int32Array(nt).map((_, i) => i), find = (i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
    const owner = new Map(), key = (o) => Math.round(T[o] * 2000) + ',' + Math.round(T[o + 1] * 2000) + ',' + Math.round(T[o + 2] * 2000);
    for (let t = 0; t < nt; t++) if (R[t] === 'glass') for (let c = 0; c < 3; c++) {
      const k = key(t * 9 + c * 3), o = owner.get(k);
      if (o === undefined) owner.set(k, t); else { const a = find(o), b = find(t); if (a !== b) par[a] = b; }
    }
    const comp = new Map();
    for (let t = 0; t < nt; t++) {
      if (R[t] !== 'glass') continue;
      const r = find(t); let b = comp.get(r);
      if (!b) comp.set(r, (b = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity], role: null }));
      for (let c = 0; c < 3; c++) {
        const o = t * 9 + c * 3;
        for (let a = 0; a < 3; a++) { const v = T[o + a]; if (v < b.min[a]) b.min[a] = v; if (v > b.max[a]) b.max[a] = v; }
        if (!b.role) b.role = near(T[o], T[o + 1], T[o + 2]);
      }
    }
    let k = 0;
    for (let t = 0; t < nt; t++) {
      if (R[t] !== 'glass') continue;
      const b = comp.get(find(t));
      if (!b.role || Math.max(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]) > 0.9) continue;
      if (Math.min(Math.abs(b.min[0]), Math.abs(b.max[0])) < 0.28 * L || Math.sign(b.min[0]) !== Math.sign(b.max[0])) continue;
      R[t] = b.role; k++;
    }
    if (k) console.log(`  micas de las luces: ${k} triángulos`);
  }
  // ---- lo que no se ve desde afuera se va; las caras que se ven del revés se dan vuelta ----
  const isWheel = (t) => R[t] === 'tire' || R[t] === 'rim';
  if (entry.keepHidden !== true) {
    const { seen, front, back } = visibility(T, bb, opts.visSize || 900, isWheel);
    let gone = 0, flip = 0, dbl = 0;
    const n0 = nt;
    for (let t = 0; t < n0; t++) {
      if (!seen[t]) { if (entry.keepHidden) continue; R[t] = 'drop'; gone++; continue; }
      if (isWheel(t) || !back[t]) continue;
      const o = t * 9;
      if (front[t] && back[t] >= 3) {
        // se ve de los dos lados (lámina delgada): se agrega la cara de atrás
        T.push(...T.slice(o, o + 3), ...T.slice(o + 6, o + 9), ...T.slice(o + 3, o + 6));
        R.push(R[t]); C.push(C[t]); PR.push(PR[t]); A.push(A[t]); dbl++;
      } else if (!front[t]) { for (let a = 0; a < 3; a++) { const v = T[o + 3 + a]; T[o + 3 + a] = T[o + 6 + a]; T[o + 6 + a] = v; } flip++; }
    }
    nt = T.length / 9;
    console.log(`  ocultos fuera: ${gone} de ${n0} triángulos; dados vuelta: ${flip}; de dos caras: ${dbl}`);
  }
  if (process.env.DBGC) {
    const area = new Map();
    for (let t = 0; t < nt; t++) if (!R[t] || R[t] === 'paint') { const k = (R[t] || '') + '#' + C[t].map((c) => Math.round(c * 255).toString(16).padStart(2, '0')).join(''); area.set(k, (area.get(k) || 0) + A[t]); }
    console.log('   colores:', [...area].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, a]) => k + ' ' + a.toFixed(2)).join('  '));
  }
  // el material más grande sin papel suele ser la pintura
  if (!entry.noAutoPaint && !R.some((r) => r === 'paint')) {
    const area = new Map();
    for (let t = 0; t < nt; t++) if (!R[t]) { const k = C[t].join(); area.set(k, (area.get(k) || 0) + A[t]); }
    let best = null, ba = 0;
    for (const [k, a] of area) if (a > ba) { ba = a; best = k; }
    for (let t = 0; t < nt; t++) if (!R[t] && C[t].join() === best) R[t] = 'paint';
    console.log('  pintura (por área):', best);
  }
  // las llantas siempre negras (una textura clara del costado, o la paleta, las dejaba grises)
  const TIRE = [0.1, 0.1, 0.105];
  for (let t = 0; t < nt; t++) {
    if (!R[t]) R[t] = 'other';
    if (R[t] === 'glass') C[t] = GLASS_SRGB.map((c) => c / 255);
    if (entry.tireBlack && R[t] === 'tire' && 0.3 * C[t][0] + 0.59 * C[t][1] + 0.11 * C[t][2] > 0.16) C[t] = TIRE;
  }
  // sin luces en el modelo: se ponen unas en la superficie de la trompa o de la cola (para que brillen de noche)
  for (const [role, sgn] of [['head', 1], ['tail', -1]]) {
    if (R.some((r) => r === role)) continue;
    const H = bb.max[1], y0 = (role === 'head' ? 0.55 : 0.58) * H;
    let half = 0;
    for (let t = 0; t < nt; t++) if (R[t] !== 'drop' && !isWheel(t)) for (let k = 0; k < 9; k += 3) {
      const x = T[t * 9 + k], y = T[t * 9 + k + 1], z = T[t * 9 + k + 2];
      if (sgn * x > sgn * (sgn > 0 ? bb.max[0] : bb.min[0]) - 0.4 && Math.abs(y - y0) < 0.15) half = Math.max(half, Math.abs(z));
    }
    const w = 0.3, h = role === 'head' ? 0.1 : 0.13;
    let added = 0;
    for (const side of [1, -1]) {
      const zc = side * (half - 0.08 - w / 2);
      // una malla de 5×3 puntos pegada a la superficie (sigue la curva de la trompa)
      const NZ = 5, NY = 3, G = [];
      let ok = true;
      for (let j = 0; j < NY && ok; j++) for (let i = 0; i < NZ; i++) {
        const y = y0 - h / 2 + (h * j) / (NY - 1), z = zc - w / 2 + (w * i) / (NZ - 1);
        const x = surfaceX(T, R, y, z, sgn);
        if (x === null) { ok = false; break; }
        G.push([x + sgn * 0.012, y, z]);
      }
      if (!ok) continue;
      for (let j = 0; j < NY - 1; j++) for (let i = 0; i < NZ - 1; i++) {
        const a = G[j * NZ + i], b = G[j * NZ + i + 1], c = G[(j + 1) * NZ + i + 1], d = G[(j + 1) * NZ + i];
        // dos triángulos mirando hacia afuera
        const tris = sgn > 0 ? [[a, d, c], [a, c, b]] : [[a, b, c], [a, c, d]];
        for (const tr of tris) { T.push(...tr[0], ...tr[1], ...tr[2]); R.push(role); C.push(role === 'head' ? [0.85, 0.86, 0.85] : [0.55, 0.05, 0.05]); PR.push(-1); A.push(w * h / 16); added++; }
      }
    }
    nt = T.length / 9;
    console.log(`  luces ${role} agregadas: ${added} triángulos`);
  }
  // ---- ruedas: cuatro grupos por cuadrante; la de adelante a la izquierda (+X, +Z) queda como modelo ----
  const W = { tri: [[], [], [], []], box: [0, 1, 2, 3].map(() => ({ min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] })) };
  for (let t = 0; t < nt; t++) {
    if (!isWheel(t)) continue;
    const q = quad(t);
    W.tri[q].push(t);
    for (let k = 0; k < 9; k += 3) for (let a = 0; a < 3; a++) { W.box[q].min[a] = Math.min(W.box[q].min[a], T[t * 9 + k + a]); W.box[q].max[a] = Math.max(W.box[q].max[a], T[t * 9 + k + a]); }
  }
  let wheel = null, tq = 0;
  const okW = W.tri.every((l) => l.length > 20) && !entry.fixedWheels;
  const drop = new Uint8Array(nt);
  if (okW) {
    // el centro: en X y Z el de la caja; en Y el radio (la rueda toca el suelo)
    const ctr = W.box.map((b) => b.min.map((v, a) => (v + b.max[a]) / 2));
    const rad = W.box.map((b) => (b.max[1] - b.min[1]) / 2);
    // parejas iguales de los dos lados (una rueda girada o un modelo torcido no las descuadra)
    for (const [a, b] of [[0, 1], [2, 3]]) {
      const x = (ctr[a][0] + ctr[b][0]) / 2, z = (ctr[a][2] - ctr[b][2]) / 2, r = (rad[a] + rad[b]) / 2;
      ctr[a][0] = ctr[b][0] = x; ctr[a][2] = z; ctr[b][2] = -z; rad[a] = rad[b] = r;
    }
    wheel = { r: +(rad.reduce((a, b) => a + b) / 4).toFixed(3), pos: ctr.map((c, q) => [+c[0].toFixed(3), +rad[q].toFixed(3), +c[2].toFixed(3)]) };
    // la de modelo: la de adelante a la izquierda, salvo que venga girada (más ancha que la de atrás): entonces la de atrás
    const wz = (q) => W.box[q].max[2] - W.box[q].min[2];
    tq = entry.wheelTemplate ?? (wz(0) > wz(2) * 1.25 ? 2 : 0);
    if (tq) console.log(`  rueda de modelo: la de atrás (la de adelante viene girada, ${wz(0).toFixed(2)} contra ${wz(2).toFixed(2)} m de ancho)`);
    for (let q = 0; q < 4; q++) if (q !== tq) for (const t of W.tri[q]) drop[t] = 1;
    for (const t of W.tri[tq]) drop[t] = 2;
  } else console.log('  ruedas fijas (no se encontraron las cuatro)', W.tri.map((l) => l.length), W.box.map((b) => b.min.map((v) => v.toFixed(2)) + ' / ' + b.max.map((v) => v.toFixed(2))));
  // ---- grupos por papel y color: cada uno se adelgaza aparte para no mezclar colores ----
  const groups = new Map();
  for (let t = 0; t < nt; t++) {
    if (drop[t] === 1 || R[t] === 'drop') continue;
    const part = drop[t] === 2 ? 'wheel' : R[t] === 'head' ? 'head' : R[t] === 'tail' ? 'tail' : 'body';
    const col = C[t];
    const key = part + '|' + R[t] + '|' + col.map((c) => Math.round(c * 255)).join(',');
    let g = groups.get(key);
    if (!g) groups.set(key, (g = { part, role: R[t], color: col, tris: [] }));
    g.tris.push(t);
  }
  const total = [...groups.values()].reduce((a, g) => a + g.tris.length, 0);
  const ratio = Math.min(1, (entry.tris || 12000) / total);
  const parts = { body: [], head: [], tail: [], wheel: [], doorL: [], doorR: [] };
  for (const name of Object.keys(parts)) {
    const gs = [...groups.values()].filter((g) => g.part === name);
    if (!gs.length) continue;
    // las ruedas y las luces se adelgazan menos (son chicas y se ven de cerca)
    const r = name === 'body' ? ratio : Math.min(1, ratio * (name === 'wheel' ? 1.3 : 1.6));
    for (const m of simplifyPart(T, gs, r, name === 'wheel' ? wheel.pos[tq] : null, entry.simpErr ?? 0.015, !entry.simpErr)) {
      const g = m.g;
      parts[name].push({ ...m, rgb: g.role === 'paint' ? [1, 1, 1] : g.color, code: CODE[g.role] ?? 0 });
    }
  }
  // las puertas de adelante, aparte (se abren al subir y bajar); la carrocería queda con un fondo oscuro detrás
  const doors = entry.doors === false ? null : cutDoors(parts, wheel, entry);
  const res = { v: 1, id: entry.id, title: entry.title, author: entry.author, license: entry.license, url: entry.url,
    L: +(bb.max[0] - bb.min[0]).toFixed(3), W: +(bb.max[2] - bb.min[2]).toFixed(3), H: +(bb.max[1] - bb.min[1]).toFixed(3), parts: {} };
  if (wheel) res.wheel = { r: wheel.r, pos: wheel.pos };
  if (doors) res.doors = doors;
  let tris = 0;
  for (const [name, list] of Object.entries(parts)) {
    if (!list.length) continue;
    const enc = encodePart(list);
    tris += enc.ni / 3;
    res.parts[name] = enc;
  }
  res.tris = tris;
  fs.mkdirSync(OUT, { recursive: true });
  const file = path.join(OUT, entry.id + '.json');
  fs.writeFileSync(file, JSON.stringify(res));
  console.log(`  ${entry.id}: ${Math.round(total)} → ${tris} triángulos, ${(fs.statSync(file).size / 1024).toFixed(0)} KB, ${res.L}×${res.W}×${res.H} m, ruedas ${wheel ? 'sueltas r=' + wheel.r : 'fijas'}`);
  return res;
}

// ---------- puertas ----------
// Corta de la carrocería ya adelgazada las dos puertas de adelante: lo que está en la piel del costado dentro de una caja
// (desde detrás del paso de la rueda de adelante, del largo de una puerta, del zócalo al techo). Los triángulos que
// cruzan el borde se parten en el borde, así la puerta sale recta. Detrás de cada una queda un fondo oscuro (la cabina
// se ve oscura al abrir). Devuelve las bisagras; deja las piezas en parts.doorL (−Z, la del conductor, a la izquierda)
// y parts.doorR (+Z, la del pasajero).
// Medidas a mano en la tabla con door: { xf, len, y0, y1, depth } (metros), o doors: false para no cortarlas.
function cutDoors(parts, wheel, entry) {
  if (!wheel || !parts.body.length) return null;
  const cfg = entry.door || {};
  const r = wheel.r, wf = wheel.pos[0][0], wb = wheel.pos[0][0] - wheel.pos[2][0];
  const xf = cfg.xf ?? wf - r - 0.1;
  const len = cfg.len ?? Math.min(1.12, Math.max(0.95, 0.4 * wb + 0.03));
  const xr = xf - len, y0 = cfg.y0 ?? r * 0.95, depth = cfg.depth ?? 0.16;
  // el techo sobre la puerta y la piel del costado a cada altura: puntos repartidos por área en la franja del medio
  // de la puerta (los espejos, la antena y las piezas chicas quedan fuera por los percentiles)
  const BIN = 0.025, NB = 120, zs = { 1: [], [-1]: [] }, roofs = [], side = [];
  for (let b = 0; b < NB; b++) { zs[1].push([]); zs[-1].push([]); }
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const g of parts.body) {
    const P = g.P, I = g.I;
    for (let t = 0; t < I.length; t += 3) {
      const A = I[t] * 3, B = I[t + 1] * 3, C = I[t + 2] * 3;
      const lo = Math.min(P[A], P[B], P[C]), hi = Math.max(P[A], P[B], P[C]);
      if (hi < xr || lo > xf) continue;
      const u = [P[B] - P[A], P[B + 1] - P[A + 1], P[B + 2] - P[A + 2]], v = [P[C] - P[A], P[C + 1] - P[A + 1], P[C + 2] - P[A + 2]];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], ar = Math.hypot(...n) / 2;
      if (!(ar > 0)) continue;
      const nz = n[2] / (2 * ar), ny = n[1] / (2 * ar), k = Math.min(300, Math.ceil(ar / 0.0004));
      for (let j = 0; j < k; j++) {
        let r1 = rnd(), r2 = rnd();
        if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; }
        const x = P[A] + u[0] * r1 + v[0] * r2, y = P[A + 1] + u[1] * r1 + v[1] * r2, z = P[A + 2] + u[2] * r1 + v[2] * r2;
        if (x < xr - 0.06 || x > xf + 0.06) continue;
        const sd = z >= 0 ? 1 : -1;
        if (nz * sd > 0.2) side.push(x, y, Math.abs(z), sd);
        if (x < xr + 0.1 || x > xf - 0.1) continue;
        if (Math.abs(z) < 0.3 && ny > 0.5) roofs.push(y);
        if (nz * sd > 0.35) zs[sd][Math.min(NB - 1, Math.max(0, Math.floor(y / BIN)))].push(Math.abs(z));
      }
    }
  }
  const pct = (a, q) => { if (!a.length) return 0; a.sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(a.length * q))]; };
  roofs.sort((x, y) => x - y);
  const roof = pct(roofs, 0.97);
  const zm = { 1: new Float32Array(NB), [-1]: new Float32Array(NB) };
  for (const sd of [1, -1]) for (let b = 0; b < NB; b++) zm[sd][b] = zs[sd][b].length >= 4 ? pct(zs[sd][b], 0.85) : 0;
  if (process.env.DBGD) { for (let b = 0; b < 80; b += 2) console.log((b * BIN).toFixed(2), zm[1][b].toFixed(3), zm[-1][b].toFixed(3)); console.log('techo', roof); }
  const y1 = cfg.y1 ?? roof - 0.05;
  if (!(y1 > y0 + 0.5)) { console.log('  puertas: no se pudo medir el costado'); return null; }
  const zAt = (sd, y) => {
    const b = Math.min(NB - 1, Math.max(0, Math.floor(Math.min(y1, Math.max(y0, y)) / BIN)));
    const w = [];
    for (let k = -2; k <= 2; k++) w.push(zm[sd][Math.min(NB - 1, Math.max(0, b + k))]);
    return w.sort((p, q) => p - q)[2];
  };
  // el borde de arriba sigue la línea de la ventana (baja hacia el parante del parabrisas): lo más alto de la piel del
  // costado cerca de cada punta de la puerta
  const topAt = (x0) => {
    const ys = [];
    for (let i = 0; i < side.length; i += 4) if (Math.abs(side[i] - x0) < 0.06 && side[i + 2] >= zAt(side[i + 3], side[i + 1]) - 0.12) ys.push(side[i + 1]);
    return ys.length > 10 ? pct(ys, 0.98) : y1 + 0.05;
  };
  const yR = cfg.y1 ?? Math.min(y1, topAt(xr + 0.06) - 0.04), yF = cfg.y1f ?? Math.min(yR, topAt(xf - 0.06) - 0.04);
  const sl = (yF - yR) / (xf - xr), yTop = (x) => yR + (x - xr) * sl;
  // planos [normal, valor]: queda lo que tiene normal·p >= valor
  const planes = [[[1, 0, 0], xr], [[-1, 0, 0], -xf], [[0, 1, 0], y0], [[sl, -1, 0], sl * xr - yR]];
  // parte un polígono (vértices {p, n}) por un plano: [adentro, afuera]
  const split = (poly, [nv, v]) => {
    const inn = [], out = [];
    for (let i = 0; i < poly.length; i++) {
      const A = poly[i], B = poly[(i + 1) % poly.length], da = A.p[0] * nv[0] + A.p[1] * nv[1] + A.p[2] * nv[2] - v, db = B.p[0] * nv[0] + B.p[1] * nv[1] + B.p[2] * nv[2] - v;
      (da >= 0 ? inn : out).push(A);
      if ((da >= 0) !== (db >= 0)) {
        const t = da / (da - db), lerp = (u, w) => u.map((c, j) => c + (w[j] - c) * t);
        const n = lerp(A.n, B.n), l = Math.hypot(...n) || 1, X = { p: lerp(A.p, B.p), n: n.map((c) => c / l) };
        inn.push(X); out.push(X);
      }
    }
    return [inn, out];
  };
  const door = { 1: [], [-1]: [] }, seam = { 1: [], [-1]: [] }; // seam: puntos del corte en las dos puntas (x, y, |z|)
  let cut = 0, moved = 0;
  for (const g of parts.body) {
    const P = g.P, N = g.N, keep = [], add = [];
    const V = (i) => ({ p: [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], n: [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]] });
    const mine = { 1: [], [-1]: [] };
    for (let t = 0; t < g.I.length; t += 3) {
      const tri = [V(g.I[t]), V(g.I[t + 1]), V(g.I[t + 2])];
      const c = [0, 1, 2].map((a) => (tri[0].p[a] + tri[1].p[a] + tri[2].p[a]) / 3), sd = c[2] >= 0 ? 1 : -1;
      const lo = [0, 1].map((a) => Math.min(...tri.map((v) => v.p[a]))), hi = [0, 1].map((a) => Math.max(...tri.map((v) => v.p[a])));
      const near = Math.abs(c[2]) >= zAt(sd, c[1]) - depth && hi[0] > xr && lo[0] < xf && hi[1] > y0 && lo[1] < Math.max(yR, yF);
      if (!near) { keep.push(g.I[t], g.I[t + 1], g.I[t + 2]); continue; }
      if (lo[0] >= xr && hi[0] <= xf && lo[1] >= y0 && tri.every((q) => q.p[1] <= yTop(q.p[0]))) { mine[sd].push(tri); moved++; continue; }
      let cur = tri;
      for (const pl of planes) {
        const [inn, out] = split(cur, pl);
        if (out.length >= 3) add.push(out);
        cur = inn;
        if (cur.length < 3) break;
      }
      if (cur.length >= 3) {
        mine[sd].push(cur); cut++;
        for (const q of cur) if (Math.abs(q.p[0] - xf) < 1e-4 || Math.abs(q.p[0] - xr) < 1e-4) seam[sd].push(q.p[0], q.p[1], Math.abs(q.p[2]));
      }
    }
    // lo que queda en la carrocería: los triángulos de siempre y los pedazos de afuera de los partidos
    const P2 = [...P], N2 = [...N], I2 = keep;
    for (const poly of add) {
      const base = P2.length / 3;
      for (const v of poly) { P2.push(...v.p); N2.push(...v.n); }
      for (let k = 1; k + 1 < poly.length; k++) I2.push(base, base + k, base + k + 1);
    }
    g.P = P2; g.N = N2; g.I = Uint32Array.from(I2);
    for (const sd of [1, -1]) {
      if (!mine[sd].length) continue;
      const map = new Map(), DP = [], DN = [], DI = [];
      const idx = (v) => {
        const key = v.p.map((c) => Math.round(c * 4000)).join(',') + '|' + v.n.map((c) => Math.round(c * 50)).join(',');
        let j = map.get(key);
        if (j === undefined) { j = DP.length / 3; map.set(key, j); DP.push(...v.p); DN.push(...v.n); }
        return j;
      };
      for (const poly of mine[sd]) for (let k = 1; k + 1 < poly.length; k++) DI.push(idx(poly[0]), idx(poly[k]), idx(poly[k + 1]));
      door[sd].push({ P: DP, N: DN, I: Uint32Array.from(DI), rgb: g.rgb, code: g.code, g: g.g });
    }
  }
  const out = [];
  for (const sd of [1, -1]) {
    if (!door[sd].length) return null;
    parts[sd > 0 ? 'doorR' : 'doorL'] = door[sd];
    // la cabina oscura detrás del hueco: una caja abierta hacia afuera, del borde de la piel hacia adentro
    let zin = Infinity;
    for (let y = y0; y <= y1; y += BIN) { const z = zAt(sd, y); if (z > 0) zin = Math.min(zin, z); }
    // la piel en la punta de adelante y en la de atrás puede ser más angosta que en el medio (el guardafango se cierra)
    const skin = (x0, y0) => {
      let m = 0;
      for (let i = 0; i < side.length; i += 4) if (side[i + 3] === sd && Math.abs(side[i] - x0) < 0.05 && Math.abs(side[i + 1] - y0) < 0.06) m = Math.max(m, side[i + 2]);
      return m || zAt(sd, y0) - 0.05;
    };
    // en las paredes de adelante y de atrás, hasta la piel que quedó en el corte (si no hay, la piel medida)
    const cutZ = (x0, y0) => {
      let m = 0;
      const S = seam[sd];
      for (let i = 0; i < S.length; i += 3) if (Math.abs(S[i] - x0) < 1e-3 && Math.abs(S[i + 1] - y0) < 0.05) m = Math.max(m, S[i + 2]);
      return m;
    };
    const zq = sd * Math.max(0.25, zin - 0.4);
    const zo = (y, x) => {
      if (x === undefined) return sd * (zAt(sd, y) + 0.02);
      const c = cutZ(x, y);
      return sd * (c > 0 ? c - 0.004 : Math.min(zAt(sd, y) + 0.02, skin(x, y) - 0.005));
    };
    const P = [], Nn = [], I = [];
    const quad = (q, n) => {
      const base = P.length / 3;
      for (const v of q) { P.push(...v); Nn.push(...n); }
      const u = q[1].map((c, j) => c - q[0][j]), v = q[2].map((c, j) => c - q[0][j]);
      const cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const ok = cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] >= 0;
      I.push(...(ok ? [base, base + 1, base + 2, base, base + 2, base + 3] : [base, base + 2, base + 1, base, base + 3, base + 2]));
    };
    quad([[xr, y0, zq], [xf, y0, zq], [xf, yF, zq], [xr, yR, zq]], [0, 0, sd]);
    quad([[xr, y0, zq], [xf, y0, zq], [xf, y0, zo(y0)], [xr, y0, zo(y0)]], [0, 1, 0]);
    const tn = Math.hypot(sl, 1);
    quad([[xr, yR, zq], [xf, yF, zq], [xf, yF, zo(yF)], [xr, yR, zo(yR)]], [sl / tn, -1 / tn, 0]);
    for (const [x, nx] of [[xr, 1], [xf, -1]]) for (let y = y0, top = yTop(x); y < top - 1e-6; y += 0.1) {
      const ya = y, yb = Math.min(top, y + 0.1);
      quad([[x, ya, zq], [x, yb, zq], [x, yb, zo(yb, x)], [x, ya, zo(ya, x)]], [nx, 0, 0]);
    }
    parts.body.push({ P, N: Nn, I: Uint32Array.from(I), rgb: [0.07, 0.075, 0.08], code: CODE.dark, g: { role: 'dark' } });
    const ym = (y0 + Math.max(yR, yF)) / 2;
    out.push({ side: sd, hinge: [+xf.toFixed(3), +ym.toFixed(3), +(sd * Math.min(zAt(sd, ym), skin(xf - 0.03, ym))).toFixed(3)] });
  }
  console.log(`  puertas: x ${xr.toFixed(2)}…${xf.toFixed(2)}, y ${y0.toFixed(2)}…${yR.toFixed(2)}/${yF.toFixed(2)}; ${moved} triángulos enteros y ${cut} partidos`);
  return out;
}

// los pasos de rueda en la carrocería (donde el borde de abajo, a los costados, sube) y una rueda en cada uno
function placeWheels(T, R, C, PR, WS, L, entry, dry) {
  const nt = T.length / 9, bb = bbox(T), half = Math.max(-bb.min[2], bb.max[2]);
  const step = 0.02, nb = Math.ceil((bb.max[0] - bb.min[0]) / step), low = new Float32Array(nb).fill(Infinity);
  for (let t = 0; t < nt; t++) {
    if (R[t] === 'drop' || R[t] === 'glass') continue;
    for (let k = 0; k < 9; k += 3) {
      const x = T[t * 9 + k], y = T[t * 9 + k + 1], z = T[t * 9 + k + 2];
      if (Math.abs(z) < 0.72 * half || (R[t] !== 'paint' && !entry.archAll)) continue;
      const b = Math.min(nb - 1, Math.floor((x - bb.min[0]) / step));
      if (y < low[b]) low[b] = y;
    }
  }
  // el umbral: el borde bajo de la carrocería (un cuartil de lo más bajo); arcos = tramos que suben sobre él
  const fin = [...low].filter(isFinite).sort((a, b) => a - b), sill = fin[Math.floor(fin.length * 0.25)];
  const thr = sill + (entry.archRise ?? 0.15);
  const runs = []; let cur = null, gap = 0;
  for (let b = 0; b < nb; b++) {
    const up = isFinite(low[b]) ? low[b] > thr : null; // null: no se sabe (se salta si es corto)
    if (up) { if (!cur) cur = { a: b, b }; cur.b = b; gap = 0; }
    else if (up === null && cur && ++gap <= 3) continue;
    else if (cur) { runs.push(cur); cur = null; gap = 0; }
  }
  if (cur) runs.push(cur);
  if (process.env.VERBOSE) console.log('  borde bajo:', [...low].map((v, b) => b % 5 ? '' : (isFinite(v) ? v.toFixed(2) : '-')).filter(Boolean).join(' '), 'umbral', thr.toFixed(2));
  const L0 = bb.max[0] - bb.min[0];
  const arch = (want) => {
    let best = null, bd = Infinity;
    for (const r of runs) {
      const w = (r.b - r.a + 1) * step, x = bb.min[0] + ((r.a + r.b + 1) / 2) * step;
      if (w < 0.35 * (L0 / 4.3) || w > 1.1) continue;
      const d = Math.abs(x - want);
      if (d < bd) { bd = d; best = r; }
    }
    if (!best) return null;
    const ys = []; for (let b = best.a; b <= best.b; b++) if (isFinite(low[b])) ys.push(low[b]);
    ys.sort((a, b) => a - b); const top = ys[Math.floor(ys.length * 0.8)];
    return { x: bb.min[0] + ((best.a + best.b + 1) / 2) * step, w: (best.b - best.a + 1) * step, top };
  };
  const ctrX = (bb.min[0] + bb.max[0]) / 2, f = arch(ctrX + 0.31 * L0), r = arch(ctrX - 0.31 * L0);
  if (!f || !r) { console.log('  pasos de rueda: no se hallaron'); return; }
  // el ancho de la carrocería abajo (sin espejos), para meter las ruedas bajo el guardafango
  let bodyHalf = 0;
  for (let t = 0; t < nt; t++) if (R[t] === 'paint') for (let k = 0; k < 9; k += 3) if (T[t * 9 + k + 1] < sill + 0.35) bodyHalf = Math.max(bodyHalf, Math.abs(T[t * 9 + k + 2]));
  if (!bodyHalf) bodyHalf = half;
  const rad = entry.wheelR || +(Math.min(f.w, r.w) * (entry.wheelFrac ?? 0.4)).toFixed(3);
  const cy = Math.min(f.top, r.top) - rad - (entry.wheelGap ?? 0.05);
  if (dry) return { ground: cy - rad };
  const tw = rad * 0.75; // ancho de la llanta
  const zc = bodyHalf - tw / 2 - (entry.wheelInset ?? 0.03);
  // la rueda de modelo: el eje en Z, centrada, del radio pedido
  const wb = bbox(WS.reduce((a, w) => { for (const v of w.p) a.push(v); return a; }, [])), ext = [0, 1, 2].map((a) => wb.max[a] - wb.min[a]);
  const axle = ext.indexOf(Math.min(...ext)), ctr = [0, 1, 2].map((a) => (wb.max[a] + wb.min[a]) / 2);
  const sc = rad / (Math.max(...ext) / 2);
  const scz = Math.min(sc, tw / ext[axle]);
  const local = (v) => { const d = [v[0] - ctr[0], v[1] - ctr[1], v[2] - ctr[2]]; const z = d[axle], o = [0, 1, 2].filter((a) => a !== axle); return [d[o[0]] * sc, d[o[1]] * sc, z * scz]; };
  for (const [x, side] of [[f.x, 1], [f.x, -1], [r.x, 1], [r.x, -1]]) for (const w of WS) {
    const vs = [0, 1, 2].map((k) => local(w.p.slice(k * 3, k * 3 + 3)));
    const out = vs.map((v) => [x + v[0], cy + v[1], side * (zc + v[2])]);
    if (side < 0) out.reverse();
    // la cara de afuera de la llanta hacia afuera: si la rueda de modelo mira hacia -Z se espeja
    // lo de adentro (aro y tapa) es llanta de metal; el borde, caucho
    const rr = Math.max(...vs.map((v) => Math.hypot(v[0], v[1])));
    const rim = rr < 0.72 * rad;
    T.push(...out[0], ...out[1], ...out[2]); R.push(rim ? 'rim' : 'tire'); C.push(rim ? w.c : [0.09, 0.09, 0.1]); PR.push(-1);
  }
  console.log(`  pasos de rueda en x=${f.x.toFixed(2)} y ${r.x.toFixed(2)} (ancho ${f.w.toFixed(2)}, ${r.w.toFixed(2)}), radio ${rad}, centro y=${cy.toFixed(2)}`);
}

// ruedas por forma: piezas sueltas (componentes conectados) redondas de perfil, abajo, en las cuatro esquinas;
// luego se suma lo que queda dentro de cada una (aro, tuercas, disco)
function autoWheels(T, R, PR, L) {
  const nt = T.length / 9;
  const key = (i) => Math.round(T[i] * 1000) + ',' + Math.round(T[i + 1] * 1000) + ',' + Math.round(T[i + 2] * 1000);
  // unión de triángulos que comparten un vértice, dentro de la misma primitiva
  const par = new Int32Array(nt).map((_, i) => i);
  const find = (i) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
  const at = new Map();
  for (let t = 0; t < nt; t++) {
    if (R[t] === 'drop' || R[t] === 'glass') continue;
    for (let c = 0; c < 3; c++) {
      const k = PR[t] + ':' + key(t * 9 + c * 3);
      const u = at.get(k);
      if (u === undefined) at.set(k, t); else { const a = find(t), b = find(u); if (a !== b) par[a] = b; }
    }
  }
  const comp = new Map();
  for (let t = 0; t < nt; t++) {
    if (R[t] === 'drop' || R[t] === 'glass') continue;
    const r = find(t);
    let c = comp.get(r);
    if (!c) comp.set(r, (c = { tris: [], min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] }));
    c.tris.push(t);
    for (let k = 0; k < 9; k += 3) for (let a = 0; a < 3; a++) { c.min[a] = Math.min(c.min[a], T[t * 9 + k + a]); c.max[a] = Math.max(c.max[a], T[t * 9 + k + a]); }
  }
  const cs = [...comp.values()];
  // la llanta: redonda de perfil (X≈Y), apoyada abajo, angosta en Z, del tamaño de una rueda
  const tires = [null, null, null, null];
  for (const c of cs) {
    const dx = c.max[0] - c.min[0], dy = c.max[1] - c.min[1], dz = c.max[2] - c.min[2];
    const cx = (c.max[0] + c.min[0]) / 2, cz = (c.max[2] + c.min[2]) / 2;
    if (process.env.DBGW && dy > 0.08 * L && c.min[1] < 0.1 * L) console.log('   comp', c.tris.length, c.min.map((v) => v.toFixed(2)).join(','), c.max.map((v) => v.toFixed(2)).join(','));
    if (dy < 0.1 * L || dy > 0.24 * L || Math.abs(dx - dy) > 0.15 * dy || dz > 0.7 * dy || c.min[1] > 0.05 * L) continue;
    if (Math.abs(cx) < 0.2 * L || Math.abs(cz) < 0.1 * L) continue;
    const q = (cx > 0 ? 0 : 2) + (cz > 0 ? 0 : 1);
    if (!tires[q] || dy * dx > (tires[q].max[1] - tires[q].min[1]) * (tires[q].max[0] - tires[q].min[0])) tires[q] = c;
  }
  if (!tires.every(Boolean)) { console.log('  ruedas por forma: no se hallaron las cuatro'); return; }
  let n = 0;
  for (const tire of tires) {
    const dy = tire.max[1] - tire.min[1], m = 0.04 * dy;
    const inside = (c) => c.min[0] >= tire.min[0] - m && c.max[0] <= tire.max[0] + m && c.min[1] >= tire.min[1] - m && c.max[1] <= tire.max[1] + m &&
      c.min[2] >= Math.min(tire.min[2], tire.max[2] - 0.6 * dy) - m && c.max[2] <= Math.max(tire.max[2], tire.min[2] + 0.6 * dy) + m;
    for (const c of cs) if (c === tire || inside(c)) for (const t of c.tris) { if (R[t] !== 'tire' && R[t] !== 'rim') { R[t] = c === tire ? 'tire' : 'rim'; n++; } }
  }
  console.log('  ruedas por forma:', n, 'triángulos');
}

// X de la superficie del carro en (y, z), viendo desde adelante (sgn 1) o desde atrás (-1)
function surfaceX(T, R, y, z, sgn) {
  let best = null;
  const nt = T.length / 9;
  for (let t = 0; t < nt; t++) {
    if (R[t] === 'drop' || R[t] === 'glass' || R[t] === 'tire' || R[t] === 'rim') continue;
    const o = t * 9;
    const y0 = T[o + 1], z0 = T[o + 2], y1 = T[o + 4], z1 = T[o + 5], y2 = T[o + 7], z2 = T[o + 8];
    const d = (y1 - y0) * (z2 - z0) - (y2 - y0) * (z1 - z0);
    if (Math.abs(d) < 1e-12) continue;
    const a = ((y1 - y) * (z2 - z) - (y2 - y) * (z1 - z)) / d, b = ((y2 - y) * (z0 - z) - (y0 - y) * (z2 - z)) / d, c = 1 - a - b;
    if (a < 0 || b < 0 || c < 0) continue;
    const x = a * T[o] + b * T[o + 3] + c * T[o + 6];
    if (best === null || sgn * x > sgn * best) best = x;
  }
  return best;
}
function triArea(a, b, c) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  return 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
}
function rotY(T, a) {
  if (!a) return;
  const c = Math.cos(a), s = Math.sin(a);
  for (let i = 0; i < T.length; i += 3) { const x = T[i], z = T[i + 2]; T[i] = c * x + s * z; T[i + 2] = -s * x + c * z; }
}
function bbox(T) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < T.length; i += 3) for (let a = 0; a < 3; a++) { const v = T[i + a]; if (v < min[a]) min[a] = v; if (v > max[a]) max[a] = v; }
  return { min, max };
}

// adelgaza una parte entera de una vez: cada grupo de color tiene sus propios vértices, así meshoptimizer respeta
// los bordes entre colores (no se abren rendijas) y puede mover esos bordes juntos; luego normales por grupo
function simplifyPart(T, gs, ratio, center, err = 0.015, retry = true) {
  const map = new Map(), P = [], VG = [], I = [];
  gs.forEach((g, gi) => {
    for (const t of g.tris) for (let c = 0; c < 3; c++) {
      let x = T[t * 9 + c * 3], y = T[t * 9 + c * 3 + 1], z = T[t * 9 + c * 3 + 2];
      if (center) { x -= center[0]; y -= center[1]; z -= center[2]; }
      const key = gi + ':' + Math.round(x * 2000) + ',' + Math.round(y * 2000) + ',' + Math.round(z * 2000);
      let i = map.get(key);
      if (i === undefined) { i = P.length / 3; map.set(key, i); P.push(x, y, z); VG.push(gi); }
      I.push(i);
    }
  });
  const pos = new Float32Array(P), I32 = new Uint32Array(I);
  // atributos: color y papel del grupo (solo para medir el error; los bordes los cuida la costura)
  const attr = new Float32Array(VG.length * 4);
  VG.forEach((gi, i) => { const g = gs[gi]; attr.set([g.color[0], g.color[1], g.color[2], (CODE[g.role] ?? 0) / 9], i * 4); });
  let idx = I32;
  const target = Math.max(3, Math.floor((I32.length * ratio) / 3) * 3);
  if (ratio < 0.999 && I32.length > 36) {
    idx = MeshoptSimplifier.simplifyWithAttributes(I32, pos, 3, attr, 4, [0.3, 0.3, 0.3, 1], null, target, err, [])[0];
    if (retry && idx.length > target * 1.4) idx = MeshoptSimplifier.simplifyWithAttributes(I32, pos, 3, attr, 4, [0.3, 0.3, 0.3, 1], null, target, 0.05, [])[0];
  }
  const out = [];
  const per = gs.map(() => []);
  for (let t = 0; t < idx.length; t += 3) per[VG[idx[t]]].push(idx[t], idx[t + 1], idx[t + 2]);
  per.forEach((list, gi) => { if (list.length) out.push({ ...normals(pos, list), g: gs[gi] }); });
  return out;
}

// normales por cara suavizadas dentro de 40° (más es una arista) y vértices reindexados
function normals(pos, idx) {
  // caras sin índice (cada triángulo con sus vértices) para normales por cara suavizadas dentro de 40°
  const nt = idx.length / 3, fp = new Float32Array(nt * 9), fn = new Float32Array(nt * 3);
  for (let t = 0; t < nt; t++) {
    for (let c = 0; c < 3; c++) for (let a = 0; a < 3; a++) fp[t * 9 + c * 3 + a] = pos[idx[t * 3 + c] * 3 + a];
    const ax = fp[t * 9 + 3] - fp[t * 9], ay = fp[t * 9 + 4] - fp[t * 9 + 1], az = fp[t * 9 + 5] - fp[t * 9 + 2];
    const bx = fp[t * 9 + 6] - fp[t * 9], by = fp[t * 9 + 7] - fp[t * 9 + 1], bz = fp[t * 9 + 8] - fp[t * 9 + 2];
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const l = Math.hypot(nx, ny, nz) || 1;
    fn[t * 3] = nx / l; fn[t * 3 + 1] = ny / l; fn[t * 3 + 2] = nz / l;
  }
  const around = new Map(); // vértice soldado → caras
  for (let t = 0; t < nt; t++) for (let c = 0; c < 3; c++) { const v = idx[t * 3 + c]; let l = around.get(v); if (!l) around.set(v, (l = [])); l.push(t); }
  const nrm = new Float32Array(nt * 9), COS = Math.cos((40 * Math.PI) / 180);
  for (let t = 0; t < nt; t++) for (let c = 0; c < 3; c++) {
    let sx = 0, sy = 0, sz = 0;
    for (const u of around.get(idx[t * 3 + c])) {
      const d = fn[t * 3] * fn[u * 3] + fn[t * 3 + 1] * fn[u * 3 + 1] + fn[t * 3 + 2] * fn[u * 3 + 2];
      if (d >= COS) { sx += fn[u * 3]; sy += fn[u * 3 + 1]; sz += fn[u * 3 + 2]; }
    }
    const l = Math.hypot(sx, sy, sz) || 1;
    nrm[t * 9 + c * 3] = sx / l; nrm[t * 9 + c * 3 + 1] = sy / l; nrm[t * 9 + c * 3 + 2] = sz / l;
  }
  // volver a indexar los vértices iguales (posición y normal)
  const m2 = new Map(), OP = [], ON = [], OI = new Uint32Array(nt * 3);
  for (let i = 0; i < nt * 3; i++) {
    const key = fp[i * 3] + ',' + fp[i * 3 + 1] + ',' + fp[i * 3 + 2] + ',' + Math.round(nrm[i * 3] * 100) + ',' + Math.round(nrm[i * 3 + 1] * 100) + ',' + Math.round(nrm[i * 3 + 2] * 100);
    let j = m2.get(key);
    if (j === undefined) { j = OP.length / 3; m2.set(key, j); OP.push(fp[i * 3], fp[i * 3 + 1], fp[i * 3 + 2]); ON.push(nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2]); }
    OI[i] = j;
  }
  return { P: OP, N: ON, I: OI };
}

// junta los grupos de una parte y los empaqueta: posición en 16 bits dentro de su caja, normal en 8 bits,
// color sRGB + código de papel en 4 bytes; todo comprimido con meshoptimizer y en base64
function encodePart(list) {
  let nv = 0, ni = 0;
  for (const g of list) { nv += g.P.length / 3; ni += g.I.length; }
  const P = new Float32Array(nv * 3), N = new Int8Array(nv * 4), Cc = new Uint8Array(nv * 4), I = new Uint32Array(ni);
  let ov = 0, oi = 0;
  for (const g of list) {
    const n = g.P.length / 3;
    P.set(g.P, ov * 3);
    for (let i = 0; i < n; i++) {
      for (let a = 0; a < 3; a++) N[(ov + i) * 4 + a] = Math.round(g.N[i * 3 + a] * 127);
      for (let a = 0; a < 3; a++) Cc[(ov + i) * 4 + a] = Math.round(Math.min(1, Math.max(0, g.rgb[a])) * 255);
      Cc[(ov + i) * 4 + 3] = g.code;
    }
    for (let i = 0; i < g.I.length; i++) I[oi + i] = g.I[i] + ov;
    ov += n; oi += g.I.length;
  }
  if (nv > 65535) throw new Error('demasiados vértices en una parte: ' + nv);
  const [remap, unique] = MeshoptEncoder.reorderMesh(I, true, true);
  // remap: viejo → nuevo; reordenar los atributos
  const P2 = new Float32Array(unique * 3), N2 = new Int8Array(unique * 4), C2 = new Uint8Array(unique * 4);
  for (let i = 0; i < nv; i++) {
    const j = remap[i];
    if (j === 0xffffffff) continue;
    P2.set(P.subarray(i * 3, i * 3 + 3), j * 3); N2.set(N.subarray(i * 4, i * 4 + 4), j * 4); C2.set(Cc.subarray(i * 4, i * 4 + 4), j * 4);
  }
  const bb = bbox(P2);
  const Q = new Uint16Array(unique * 4);
  for (let i = 0; i < unique; i++) for (let a = 0; a < 3; a++) {
    const span = bb.max[a] - bb.min[a] || 1;
    Q[i * 4 + a] = Math.round(((P2[i * 3 + a] - bb.min[a]) / span) * 65535);
  }
  const I16 = new Uint16Array(I);
  const b64 = (u8) => Buffer.from(u8).toString('base64');
  return {
    nv: unique, ni,
    min: bb.min.map((v) => +v.toFixed(4)), max: bb.max.map((v) => +v.toFixed(4)),
    pos: b64(MeshoptEncoder.encodeVertexBufferLevel(new Uint8Array(Q.buffer), unique, 8, 2, 0)),
    nrm: b64(MeshoptEncoder.encodeVertexBufferLevel(new Uint8Array(N2.buffer), unique, 4, 2, 0)),
    col: b64(MeshoptEncoder.encodeVertexBufferLevel(C2, unique, 4, 2, 0)),
    idx: b64(MeshoptEncoder.encodeIndexBuffer(new Uint8Array(I16.buffer), ni, 2)),
  };
}

// ---------- --preview: vistas de control en PNG ----------
const VIEW6 = [[0, 12], [90, 8], [180, 12], [40, 25], [220, 25], [90, 89]];
async function sheet(T, colors, out, size = +(process.env.SIZE || 420)) {
  const bb = bbox(T);
  // VIEWS="giro,inclinación;..." para otras vistas (de a 3 por fila)
  const views = process.env.VIEWS ? process.env.VIEWS.split(';').map((v) => v.split(',').map(Number)) : VIEW6;
  const tiles = views.map(([y, p]) => shade(T, colors, camera(y, p), size, bb));
  const W = size * 3, H = size * Math.ceil(tiles.length / 3), img = Buffer.alloc(W * H * 3).fill(236);
  tiles.forEach((tile, i) => {
    const ox = (i % 3) * size, oy = Math.floor(i / 3) * size;
    for (let y = 0; y < size; y++) tile.copy(img, ((oy + y) * W + ox) * 3, y * size * 3, (y + 1) * size * 3);
  });
  await sharp(img, { raw: { width: W, height: H, channels: 3 } }).png().toFile(out);
}
const ROLECOL = { paint: [0.75, 0.12, 0.1], glass: [0.11, 0.16, 0.2], head: [1, 0.95, 0.4], tail: [0.9, 0, 0.9], tire: [0.08, 0.08, 0.08], rim: [0.6, 0.65, 0.7] };
// desde el GLB (como viene, o con la tabla si se da el id) o desde el JSON ya convertido
async function preview(src, out, mode) {
  let T, cols;
  if (src.endsWith('.json')) {
    const d = JSON.parse(fs.readFileSync(src, 'utf8'));
    T = []; cols = [];
    for (const [name, p] of Object.entries(d.parts)) {
      const q = new Uint16Array(p.nv * 4), nr = new Int8Array(p.nv * 4), c = new Uint8Array(p.nv * 4), ix = new Uint16Array(p.ni);
      MeshoptDecoder.decodeVertexBuffer(new Uint8Array(q.buffer), p.nv, 8, Buffer.from(p.pos, 'base64'));
      MeshoptDecoder.decodeVertexBuffer(c, p.nv, 4, Buffer.from(p.col, 'base64'));
      MeshoptDecoder.decodeIndexBuffer(new Uint8Array(ix.buffer), p.ni, 2, Buffer.from(p.idx, 'base64'));
      const P = (i) => [0, 1, 2].map((a) => p.min[a] + (q[i * 4 + a] / 65535) * (p.max[a] - p.min[a]));
      const places = name === 'wheel' && d.wheel ? d.wheel.pos.map((w, k) => [w, k === 1 || k === 3]) : [[[0, 0, 0], false]];
      for (const [w, mir] of places) for (let t = 0; t < p.ni; t += 3) {
        const vs = [0, 1, 2].map((k) => P(ix[t + k]));
        if (mir) vs.reverse();
        if (name.startsWith('door') && d.doors && process.env.DOOR) {
          // DOOR=ángulo (radianes): las puertas abiertas en las vistas
          const h = d.doors.find((o) => (o.side > 0) === (name === 'doorR')), th = +process.env.DOOR * h.side, cs = Math.cos(th), sn = Math.sin(th);
          for (const v of vs) { const dx = v[0] - h.hinge[0], dz = v[2] - h.hinge[2]; v[0] = h.hinge[0] + dx * cs + dz * sn; v[2] = h.hinge[2] - dx * sn + dz * cs; }
        }
        for (const v of vs) T.push(v[0] + w[0], v[1] + w[1], (mir ? -v[2] : v[2]) + w[2]);
        const i = ix[t], code = c[i * 4 + 3];
        const role = Object.keys(CODE).find((k) => CODE[k] === code);
        cols.push(...(mode === 'roles' && ROLECOL[role] ? ROLECOL[role] : role === 'paint' ? [0.7, 0.1, 0.08] : [c[i * 4] / 255, c[i * 4 + 1] / 255, c[i * 4 + 2] / 255]));
      }
    }
  } else {
    const r = await load({ file: src });
    T = r.T; cols = [];
    if (mode === 'prims') {
      // un color por primitiva, con la lista para saber cuál es cuál
      const hue = (i) => { const h = (i * 0.61803) % 1; const f = (n) => { const k = (n + h * 6) % 6; return 0.85 - 0.7 * Math.max(0, Math.min(k, 4 - k, 1)); }; return [f(5), f(3), f(1)]; };
      for (let t = 0; t < r.PR.length; t++) cols.push(...hue(r.PR[t]));
    } else if (process.env.HL) {
      const re = new RegExp(process.env.HL, 'i');
      for (let t = 0; t < r.PR.length; t++) { const o = r.prims[r.PR[t]]; cols.push(...(o && re.test(o.matName + ' | ' + o.node.getName()) ? [1, 0, 0.8] : r.C[t].map((v) => 0.35 + 0.3 * v))); }
    } else for (const c of r.C) cols.push(...c);
  }
  await sheet(T, cols, out);
  console.log('vistas en', out, T.length / 9, 'triángulos');
}

// ---------- principal ----------
const args = process.argv.slice(2);
if (args[0] === '--list') await list(args[1]);
else if (args[0] === '--bounds') {
  // la caja de cada primitiva, para hallar piezas sueltas
  const r = await load({ file: args[1] }), by = new Map();
  for (let t = 0; t < r.PR.length; t++) { const k = r.PR[t]; if (!by.has(k)) by.set(k, []); const a = by.get(k); for (let i = 0; i < 9; i++) a.push(r.T[t * 9 + i]); }
  for (const [k, a] of by) { const b = bbox(a), o = r.prims[k]; console.log(String(a.length / 9).padStart(7), b.min.map((v) => v.toFixed(2)).join(','), '→', b.max.map((v) => v.toFixed(2)).join(','), o.matName, '|', o.node.getName()); }
}
else if (args[0] === '--preview') await preview(args[1], args[2], args[3]);
else {
  const todo = TABLE.cars.filter((e) => !args.length || args.includes(e.id));
  const index = [];
  for (const e of todo) {
    if (!fs.existsSync(e.file)) { console.log('falta el archivo de', e.id, e.file); continue; }
    console.log(e.id);
    await convert(e, { verbose: process.env.VERBOSE });
  }
  // el índice para el juego: qué modelos hay y sus créditos (también los que no se convirtieron esta vez)
  for (const e of TABLE.cars) if (fs.existsSync(path.join(OUT, e.id + '.json'))) index.push({ id: e.id, title: e.title, author: e.author, license: e.license, url: e.url });
  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index, null, 1));
  console.log('índice:', index.length, 'modelos');
}
