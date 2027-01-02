// La moto de civil: la misma de la Policía (motopolicia.js) sin emblemas, sin franjas y sin luces de emergencia, en colores
// de la calle (pipeline/civiles). Anda en el tráfico como un carro más: la lleva alguien del barrio, de los peatones que ya
// tiene el juego, con casco. No patrulla ni persigue a nadie. El jugador se la puede llevar, y se lo ve a él (enmoto.js).
// Aquí está también lo que comparten las motos de la calle: cada modelo se arma con creaMoto y sus medidas (motoxy150.js).
// El modelo se baja solo cuando hay una cerca; mientras tanto se ve un cuerpo sencillo con la misma forma y su color.
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { CAR_TYPES } from './actors.js';
import { BASE, decode, carTex, detailedBody, detailedShared, attachWheels, detachWheels } from './car3d.js';
import { texturedCarMat } from './carpaint.js';
import { bodyMat, lamps } from './carmodels.js';
import { headMat, tailMat } from './fx.js';
import { ponHaz } from './haz.js';
import { Builder, PRIM, M } from './geom.js';
import { matrices, NB } from './peatonpose.js';
import { cargaPeaton } from './peatones3d.js';
import { SPEC, PUNO, DIR, posaPolicia, hornea, malla, lisa } from './motopolicia.js';

export const ID = 'moto_civil';
const CERCA = 0, LEJOS = 1;
const GIRA = 0.8, GIRA_IA = 0.3; // cuánto gira el manubrio: con el conductor de la calle, casi nada (sus brazos van quietos)
export const COLORES = ['#a81c22', '#1b1d20', '#1f4a9c', '#e4e5e2', '#5b6168', '#c9541a', '#1f6b45'];
// quién la lleva y el color de su casco
export const MOTORIZADOS = [['hombre-afroecuatoriano', '#c8ccd0'], ['hincha-barcelona', '#17181a'], ['mujer-curvilinea', '#7d1a1f'], ['hincha-emelec', '#e6e7e4'], ['mujer-atletica', '#8c2f63'], ['joven-terno', '#23262b']];

// ---------- lo que comparten ----------
const matSencillo = new THREE.MeshLambertMaterial({ vertexColors: true });
const sombraMat = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.22, depthWrite: false });
const quemado = new THREE.MeshLambertMaterial({ color: '#1c1a18' });
const vidrio = new THREE.MeshPhongMaterial({ color: '#cfdde2', transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide, specular: '#ffffff', shininess: 90 });
export const caja = (q, x, y, z, l, h, w, col, rz = 0) => q.addGeometry(PRIM.box, M(x, y, z, l, h, w, 0, 0, rz), col);
// quien la lleva, mientras baja el suyo
function pilotoSencillo() {
  const p = new Builder(), J = '#2b3a55', C = '#8a8272';
  for (const s of [-1, 1]) {
    caja(p, -0.06, 0.8, s * 0.19, 0.5, 0.16, 0.16, J, -0.35); caja(p, 0.02, 0.56, s * 0.24, 0.14, 0.42, 0.13, J, -0.25);
    caja(p, 0.05, 1.3, s * 0.29, 0.52, 0.11, 0.11, '#7b5242', -0.32);
  }
  caja(p, -0.24, 1.2, 0, 0.3, 0.6, 0.46, C, -0.18);
  p.addGeometry(PRIM.sphere, M(-0.13, 1.66, 0, 0.31, 0.31, 0.29), '#c8ccd0');
  return p.build();
}
// en un túnel la moto se dibuja en otra capa (elevated.js): lo que se le agrega después, en la misma
const cuelga = (body, m) => { m.layers.mask = body.layers.mask; body.add(m); return m; };
const _qd = new THREE.Quaternion(), _qr = new THREE.Quaternion(), _z = new THREE.Vector3(0, 0, 1);

// ---------- quien la lleva ----------
// Una malla quieta por pose (andando y detenido, con un pie en el piso), sentada igual que el policía de la otra moto, y su
// casco abierto, a la medida de su cabeza. Se calcula una vez por persona y vale para todas las motos de ese modelo.
const ropas = new Map(); // id → su material, el mismo en todos los modelos
let mejora = null; // lo que main.js les agrega a los materiales (nubes)
const HEAD = 3, ALTO = 1.872; // hasta dónde llega el pelo aplastado de los modelos (peatonpiezas.js)
const matCasco = new THREE.MeshPhongMaterial({ vertexColors: true, side: THREE.DoubleSide, specular: '#8a9096', shininess: 60 });
// k: la medida de la cabeza { x, y: la frente, rx, rz } (peatonpiezas.js)
export function casco(k, color) {
  const N = 28, F = 9, pos = [], col = [], idx = [], c = new THREE.Color(color), n = new THREE.Color('#141517');
  const rx = k.rx + 0.024, rz = k.rz + 0.024, cy = k.y - 0.01, arriba = ALTO + 0.022 - cy;
  const punto = (a, y) => { const t = y >= cy ? (y - cy) / arriba : (cy - y) / 0.42, r = Math.sqrt(Math.max(0, 1 - t * t)); return [k.x + Math.cos(a) * rx * r, y, Math.sin(a) * rz * r]; };
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2, f = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))), u = Math.min(1, Math.max(0, (f - 0.95) / 0.4)), abajo = k.y + 0.012 - 0.15 * u * u * (3 - 2 * u); // la cara queda libre
    for (let q = 0; q <= F + 1; q++) {
      const borde = q > F, t = Math.min(1, q / F), p = punto(a, borde ? abajo - 0.012 : cy + arriba - (cy + arriba - abajo) * (1 - Math.cos((t * Math.PI) / 2)) ** 0.9), e = q >= F ? n : c;
      pos.push(...p); col.push(e.r, e.g, e.b);
    }
  }
  const J = F + 2;
  for (let i = 0; i < N; i++) for (let q = 0; q < J - 1; q++) { const a = i * J + q, b = a + J; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  g.computeVertexNormals();
  // la costura del cierre y la punta de arriba, sin raya
  const V = g.attributes.normal;
  for (let q = 0; q < J; q++) { const a = q, b = N * J + q, m = [0, 1, 2].map((h) => V.getComponent(a, h) + V.getComponent(b, h)), l = Math.hypot(...m) || 1; for (const i of [a, b]) V.setXYZ(i, m[0] / l, m[1] / l, m[2] / l); }
  for (let i = 0; i <= N; i++) V.setXYZ(i * J, 0, 1, 0);
  return g;
}
export function horneaMotorizado(m, color, S = SPEC, puno = PUNO) {
  const k = m.casco, P = m.attrs.position, bajo = new Float32Array(P.array);
  // el pelo se aplasta debajo del casco
  if (k) for (let i = 0; i < bajo.length; i += 3) if (bajo[i + 1] > k.y - 0.13 && Math.abs(bajo[i + 2]) < 0.2) {
    const h = bajo[i + 1] > k.y ? ALTO - k.y : 0.42, x = (bajo[i] - k.x) / k.rx, y = (bajo[i + 1] - k.y) / h, z = bajo[i + 2] / k.rz, l = Math.hypot(x, y, z);
    if (l > 0.97 && (bajo[i + 1] > k.y || x < 0)) { bajo[i] = k.x + (x / l) * 0.97 * k.rx; bajo[i + 1] = k.y + (y / l) * 0.97 * h; bajo[i + 2] = (z / l) * 0.97 * k.rz; }
  }
  const attrs = { ...m.attrs, position: new THREE.BufferAttribute(bajo, 3) }, cabeza = k && casco(k, color);
  return [false, true].map((detenido) => {
    const mt = new Float64Array(NB * 12), o = HEAD * 12;
    matrices(posaPolicia(m.d, detenido, false, S, puno), m.d, mt, 0);
    const A = hornea(mt, attrs), g = cabeza && cabeza.clone();
    if (g) g.applyMatrix4(new THREE.Matrix4().set(...mt.slice(o, o + 12), 0, 0, 0, 1));
    if (g) g.computeBoundingSphere();
    return { geos: [malla(A, m.cerca), malla(A, m.lejos)], casco: g };
  });
}
const conGente = (v) => v.driver !== null && v.driver !== 'player' && !v.boarding && !v.burnt;
function acomoda(v, ud) {
  const g = ud.piloto;
  if (!g) return;
  g.visible = conGente(v);
  const pie = v.absSpeed < 0.9 ? 1 : 0, k = pie * 2 + (ud.detalle || 0);
  if (!ud.partes || !g.visible || ud.posado === k) return;
  ud.posado = k;
  const p = ud.poses[pie], [cuerpo, cas] = ud.partes;
  cuerpo.geometry = p.geos[ud.detalle]; cuerpo.castShadow = ud.detalle === 0;
  if (cas) cas.geometry = p.casco;
}


// ---------- un modelo de moto ----------
// cfg: id, L, W, H, colores, dir (el eje del manubrio y un punto suyo), spec y puno (las medidas para sentarse: enmoto.js y
// motopolicia.js; sin ellas, las de la moto de la Policía), rueda [x, y] de la de adelante, luces { f, b } y cuerpo (el
// dibujo sencillo, según el color), pilotoX/pilotoY (cuánto se corre quien la lleva mientras baja el suyo), faroGira (el faro
// va en la horquilla y no en la carrocería) y golpe [x, y] (el punto de la carrocería que el manubrio sigue si la abollan)
const MOTOS = new Map(); // id → su modelo
export function creaMoto(cfg) {
  const { id: ID, L, colores, dir: DIR, rueda: [RX, RY], golpe: [GX, GY] = [0.5, 0.95] } = cfg;
  const sencillos = new Map(), gente = new Map(); // color → su cuerpo sencillo; id → { poses: [{ geos: [cerca, lejos], casco }], mat }
  let base = null, modelo = null; // modelo: null | 'pedido' | { d, piezas, glass, colores: color → { geo: [cerca, lejos], dir } }
  function sencillo(color) {
    let g = sencillos.get(color);
    if (!g) sencillos.set(color, (g = cfg.cuerpo(color)));
    return g;
  }
  function geosBase() {
    if (base) return base;
    const luz = (x, y, z, l, h, w) => { const q = new Builder(); caja(q, x, y, z, l, h, w, '#ffffff'); return q.build(); };
    return (base = { piloto: pilotoSencillo().translate(cfg.pilotoX || 0, cfg.pilotoY || 0, 0), f: luz(...cfg.luces.f), b: luz(...cfg.luces.b), sombra: new THREE.PlaneGeometry(L * 1.02, 0.7).rotateX(-Math.PI / 2) });
  }
  function arma(type, rnd = Math.random) {
    const B = geosBase(), g = new THREE.Group(), color = colores[Math.floor(rnd() * colores.length)], body = new THREE.Mesh(sencillo(color), matSencillo);
    body.castShadow = true;
    body.userData.color = color;
    const sh = new THREE.Mesh(B.sombra, sombraMat);
    sh.position.y = 0.16; // la baja actors.js cuando ya va sobre la calle dibujada
    body.add(new THREE.Mesh(B.f, headMat), new THREE.Mesh(B.b, tailMat));
    g.add(body, sh);
    g.userData.body = body; ponHaz(g, L, { largo: 22, hw: 4 });
    const s = listo();
    if (s) viste(body, s, LEJOS);
    return g;
  }

  // arma lo que hace falta a partir del archivo del modelo (también en las pruebas de Node, sin texturas)
  function preparaModelo(j, tex, brillo) {
    const d = decode(j);
    return (modelo = { d, piezas: detailedShared({ ...d, id: ID, mat: texturedCarMat(tex, brillo) }), glass: d.parts.glass ? lisa(d.parts.glass) : null, colores: new Map() });
  }
  // las mallas de un color: la de lejos y la de cerca se arman la primera vez que sale una así
  function pintada(s, color) {
    let c = s.colores.get(color);
    if (c) return c;
    const suelta = (k) => detailedBody({ ...s.d, parts: { body: s.d.parts[k] } }, color), g = [null, null];
    let dir = null;
    c = {
      geo: (n) => (g[n] ||= suelta(n === CERCA ? 'body' : 'far')),
      get dir() { if (!dir) { dir = suelta('dir'); dir.translate(-DIR.piv[0], -DIR.piv[1], 0); } return dir; },
    };
    s.colores.set(color, c);
    return c;
  }
  function listo() {
    if (modelo) return modelo === 'pedido' ? null : modelo;
    if (typeof document === 'undefined' || !document.createElementNS) return null; // pruebas en Node
    modelo = 'pedido';
    Promise.all([fetch(`${BASE}${ID}.json`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }), carTex(ID, true), carTex(ID + '-m', false), MeshoptDecoder.ready])
      .then(([j, tex, brillo]) => preparaModelo(j, tex, brillo))
      .catch(() => { setTimeout(() => { if (modelo === 'pedido') modelo = null; }, 20000); }); // sin señal: el cuerpo sencillo, y se intenta más tarde
    return null;
  }
  function viste(body, s, nivel) {
    const ud = body.userData;
    if (ud.nivel === nivel || ud.dentGeo) return; // abollada: se queda con la malla que tenía al chocar (damage.js)
    const c = pintada(s, ud.color);
    if (ud.nivel === undefined) { bodyMat(body, s.piezas.mat); lamps(body, s.piezas.f, s.piezas.b); if (cfg.faroGira) ud.faro = body.children.find((m) => m.material === headMat); }
    if (nivel === CERCA && !ud.dir) {
      ud.dir = cuelga(body, new THREE.Mesh(c.dir, ud.negra ? quemado : s.piezas.mat)); ud.dir.position.set(...DIR.piv); ud.dir.castShadow = true;
      if (s.glass) { ud.glass = cuelga(body, new THREE.Mesh(s.glass, vidrio)); ud.glass.renderOrder = 1; }
    }
    body.geometry = c.geo(nivel);
    if (nivel === CERCA) {
      attachWheels(body, s.piezas);
      // el manejo cuenta con cuatro ruedas: aquí van dos y dos en el mismo sitio, y se ve una de cada par
      for (const [i, w] of (ud.wheels || []).entries()) { w.visible = !(i & 1); w.castShadow = true; w.layers.mask = body.layers.mask; }
    } else detachWheels(body); // de lejos van en la malla
    if (ud.dir) ud.dir.visible = nivel === CERCA;
    if (ud.faro && nivel !== CERCA) { ud.faro.quaternion.identity(); ud.faro.position.set(0, 0, 0); }
    if (ud.glass) ud.glass.visible = nivel === CERCA && !ud.negra;
    ud.nivel = nivel; ud.vuelta = 0;
  }
  function motorizado(n) {
    const [id, color] = MOTORIZADOS[n], ya = gente.get(id);
    if (ya) return ya;
    const m = cargaPeaton(id);
    if (!m) return null;
    let mat = ropas.get(id);
    if (!mat) {
      mat = new THREE.MeshLambertMaterial({ map: m.tex || null, emissive: '#ffffff', emissiveMap: m.tex || null, emissiveIntensity: 0.14 });
      if (mejora) mejora(mat);
      ropas.set(id, mat);
    }
    const c = { poses: horneaMotorizado(m, color, cfg.spec, cfg.puno), mat };
    gente.set(id, c);
    return c;
  }
  function sienta(body, detalle, trae) {
    const ud = body.userData;
    if (ud.quien === undefined) ud.quien = Math.floor(Math.random() * MOTORIZADOS.length);
    const c = trae || gente.has(MOTORIZADOS[ud.quien][0]) ? motorizado(ud.quien) : null;
    if (!ud.piloto) ud.piloto = cuelga(body, new THREE.Group());
    const g = ud.piloto;
    if (!c) { // todavía no baja: el sencillo
      if (!g.children.length) { const q = new THREE.Mesh(geosBase().piloto, matSencillo); q.layers.mask = body.layers.mask; g.add(q); }
      return;
    }
    if (!ud.partes) {
      g.clear();
      ud.partes = [[c.poses[0].geos[1], c.mat], [c.poses[0].casco, matCasco]].filter((q) => q[0]).map(([geo, mat]) => { const q = new THREE.Mesh(geo, mat); q.layers.mask = body.layers.mask; g.add(q); return q; });
      ud.poses = c.poses;
    }
    ud.detalle = detalle ? 0 : 1; ud.posado = null;
  }
  // el visor del panel (admin.js): el modelo con todo su detalle y alguien encima; false mientras se baja
  function vitrina(g) {
    const s = listo(), body = g.userData.body;
    if (s) viste(body, s, CERCA);
    sienta(body, true, true); acomoda({ driver: 'ai', absSpeed: 9 }, body.userData);
    return !!(s && body.userData.partes);
  }

  // quemada, o arreglada otra vez (damage.js cambia solo la carrocería)
  function tizna(v, ud) {
    if (!ud.dir || ud.negra === !!v.burnt) return;
    ud.negra = !!v.burnt;
    const m = ud.negra ? quemado : modelo.piezas.mat;
    ud.dir.material = m; for (const w of ud.wheels || []) w.material = m;
    if (ud.glass) ud.glass.visible = !ud.negra && ud.nivel === CERCA;
  }
  // un choque hunde la carrocería (damage.js): el manubrio y el vidrio se corren lo mismo que ella
  function siguelo(ud) {
    const g = ud.dentGeo;
    if (!g) { if (ud.corre) { ud.corre = null; if (ud.glass) ud.glass.position.set(0, 0, 0); } return; }
    const P = g.attributes.position;
    if (ud.corre && ud.visto === P.version) return;
    ud.visto = P.version;
    const m = [0, 0, 0]; let n = 0;
    for (let i = 0; i < ud.orig.length; i += 3) if (Math.hypot(ud.orig[i] - GX, ud.orig[i + 1] - GY, ud.orig[i + 2]) < 0.32) { n++; for (let k = 0; k < 3; k++) m[k] += P.array[i + k] - ud.orig[i + k]; }
    ud.corre = m.map((q) => q / (n || 1));
    if (ud.glass) ud.glass.position.set(...ud.corre);
  }
  const _eje = new THREE.Vector3(...DIR.eje);
  function alMover(v) {
    const body = v.mesh.userData.body, ud = body.userData;
    if (!v.fis) { // la que lleva Rapier ya se acuesta en manejo.js
      const sp = v.speed || 0, a = Math.abs(sp), w = v.driver === 'player' ? v.yawRate || 0 : (v.steerIn || 0) * v.t.turn * (Math.min(1, a / 4) / (1 + a / 26));
      const quiere = v.driver === null || a < 1 ? 0 : Math.max(-0.55, Math.min(0.55, Math.atan((w * sp) / 9.81) * 0.8));
      ud.acostada = (ud.acostada || 0) + (quiere - (ud.acostada || 0)) * 0.1;
      if (Math.abs(ud.acostada) > 1e-3) body.rotation.x += ud.acostada;
    }
    acomoda(v, ud);
    if (!ud.dir) return;
    siguelo(ud); tizna(v, ud);
    const ws = ud.wheels, w = ws && ws[0];
    if (ud.nivel !== CERCA || !w) return;
    if (ws[1].visible) ws[1].visible = ws[3].visible = false;
    // el manubrio, la horquilla y la rueda de adelante giran juntos sobre el eje de la dirección, y bajan juntos con el resorte
    ud.vuelta = -(v.steerVis || 0) * 0.45 * (v.driver === 'player' ? GIRA / (1 + Math.abs(v.speed || 0) / 18) : GIRA_IA);
    const c = ud.corre, dx = c ? c[0] : 0, dz = c ? c[2] : 0, baja = w.position.y - RY;
    _qd.setFromAxisAngle(_eje, ud.vuelta);
    ud.dir.quaternion.copy(_qd);
    ud.dir.position.set(DIR.piv[0] + dx, DIR.piv[1] + baja, dz);
    if (ud.faro) { ud.faro.quaternion.copy(_qd); ud.faro.position.set(...DIR.piv).negate().applyQuaternion(_qd).add(ud.dir.position); } // el encendido va con el de la horquilla
    ud.manos = [dx, baja, dz];
    const giro = w.rotation.z;
    w.quaternion.copy(_qd).multiply(_qr.setFromAxisAngle(_z, giro));
    w.position.x = RX + dx; w.position.z = dz;
  }
  const m = { id: ID, colores, preparaModelo, arma, listo, viste, sienta, tizna, vitrina, alMover };
  MOTOS.set(ID, m);
  return m;
}

// ---------- unas veces por segundo (traffic.js) ----------
// cerca = a cuántos metros se ve con todo su detalle; max = cuántas a la vez, entre todos los modelos (las más cercanas)
const fila = [];
export function updateMotosCiviles(vehicles, px, pz, cerca, alCrear, max = 3) {
  if (alCrear && !mejora) { mejora = alCrear; mejora(matCasco); }
  fila.length = 0;
  for (const v of vehicles) {
    if (!v.mesh || !MOTOS.has(v.t.group)) continue;
    const ya = v.mesh.userData.body.userData.nivel === CERCA, d = Math.hypot(v.pos.x - px, v.pos.z - pz), mia = v.driver === 'player';
    // la que ya está entera lo sigue estando un poco más allá, para que dos no se turnen
    fila.push({ v, d, cabe: mia || d < (ya ? cerca + 8 : cerca), o: mia ? -99 : ya ? d - 3 : d });
  }
  fila.sort((a, b) => a.o - b.o);
  for (let i = 0; i < fila.length; i++) {
    const { v, d, cabe } = fila[i], m = MOTOS.get(v.t.group), s = m.listo(), body = v.mesh.userData.body, c = cabe && i < max;
    if (conGente(v)) m.sienta(body, c, d < 160);
    acomoda(v, body.userData);
    if (s) { m.viste(body, s, c ? CERCA : LEJOS); m.tizna(v, body.userData); }
  }
}

// ---------- la de siempre ----------
function cuerpo(color) {
  const b = new Builder(), N = '#1b1c1f';
  for (const x of [0.77, -0.703]) b.addGeometry(PRIM.cyl12, M(x, 0.327, 0, 0.65, 0.14, 0.65, 0, Math.PI / 2), '#151515');
  caja(b, 0.02, 0.5, 0, 0.62, 0.42, 0.34, N); // el motor
  caja(b, 0.2, 0.86, 0, 0.56, 0.3, 0.36, color); // el tanque
  caja(b, 0.5, 0.86, 0, 0.36, 0.3, 0.3, color, -0.3); // la trompa
  caja(b, -0.35, 0.83, 0, 0.62, 0.1, 0.3, N); // el asiento
  caja(b, -0.8, 0.92, 0, 0.4, 0.14, 0.24, color, 0.12); // la cola
  caja(b, 0.6, 1.24, 0, 0.05, 0.42, 0.34, '#6d777e', 0.42); // el parabrisas
  caja(b, 0.29, 1.18, 0, 0.05, 0.05, 0.86, N); // el manubrio
  for (const s of [-1, 1]) caja(b, 0.6, 0.66, s * 0.1, 0.06, 0.78, 0.06, '#8a8f94', 0.42);
  return b.build();
}
const L = 2.19, W = 0.96, H = 1.5;
const propia = creaMoto({ id: ID, L, W, H, colores: COLORES, dir: DIR, rueda: [0.77, 0.322], cuerpo, luces: { f: [0.72, 0.98, 0, 0.04, 0.08, 0.26], b: [-1.03, 0.9, 0, 0.04, 0.05, 0.14] } });
export const preparaModelo = propia.preparaModelo;
// se maneja como la de la Policía, un poco más tranquila
CAR_TYPES[ID] = { ...CAR_TYPES.moto_policia, L, W, H, group: ID, max: 32, acc: 11.5, paint: COLORES[0], tag: undefined, fijo: true, make: propia.arma, onSync: propia.alMover, vitrina: propia.vitrina };
