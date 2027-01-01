// Estado de excepción: puestos policiales (UPC, UVC, EAS y PAI en sus lugares reales de OpenStreetMap
// o aproximados según la prensa), retenes en la calle de cada puesto, patrulleros que recorren la ciudad
// y el nivel de alerta: si te pasas un retén, chocas un patrullero o te ven atropellar a alguien,
// la policía te persigue; si te pierdes de su vista el tiempo suficiente, te dejan de buscar.
// Todo es diseño propio (garitas, patrulleros, vallas y el indicador de alerta), sin marcas reales.
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { heightAt } from './terrain.js';
import { pisoEn } from './suelo.js';
import { Vehicle, CAR_TYPES, makePerson, animatePerson, matActor } from './actors.js';
import { nearestEdge, randomEdgeAround } from './graph.js';
import { Persecucion } from './persecucion.js';
import './carmodels.js'; // registra los tipos pol_*, mil_poer y muni_dmax
import { dims } from './carbody.js';
import { embarca, visteSegura } from './seguraep.js';
import { vistePolicia } from './policia3d.js';
import { ID as MOTO, ponLuces } from './motopolicia.js';
import { zonaPeligrosa } from './zonaspeligrosas.js';
import { adminPrefs } from './adminprefs.js';
import { Soldado3D } from './militares3d.js';
import { CordonUmo } from './cordonumo.js';

const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ---------- materiales ----------
const lightOn = { r: new THREE.MeshBasicMaterial({ color: '#ff2b2b' }), b: new THREE.MeshBasicMaterial({ color: '#2b7bff' }) };
const lightOff = { r: new THREE.MeshLambertMaterial({ color: '#5a1515' }), b: new THREE.MeshLambertMaterial({ color: '#15305a' }) };
function glowTex(rgb) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, `rgba(${rgb},1)`); grd.addColorStop(0.35, `rgba(${rgb},0.45)`); grd.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const glowMats = {
  r: new THREE.MeshBasicMaterial({ map: glowTex('255,60,60'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, opacity: 0.9 }),
  b: new THREE.MeshBasicMaterial({ map: glowTex('70,140,255'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, opacity: 0.9 }),
};
const glowGeo = (() => { const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); return g; })();
const beaconMat = new THREE.MeshBasicMaterial({ color: '#3f8cff' });

// ---------- vehículos (carmodels.js): patrulleros, patrullas militares y seguridad municipal ----------
// Cada uno anda a la velocidad de su modelo real (ver SPECIAL en carmodels.js): ninguno es más rápido
// que un carro común de su clase, y tu Deepal los deja atrás en una recta.
// kind: 'pol' policía (Sportage y Cerato 2015 casi siempre, a veces Tasman o Z9), 'mil' patrulla militar
// (Great Wall Poer blanca con soldados encapuchados en el balde), 'muni' la Chevrolet LUV D-Max negra de Segura EP, la
// seguridad municipal: patrulla la ciudad y las EAS con militares en el balde (seguraep.js), y hay una estacionada en cada EAS.
// 'moto' la moto de la policía, con su agente encima (motopolicia.js): da vueltas y se suma a las persecuciones. En los
// barrios peligrosos (zonaspeligrosas.js) van dos en la misma moto (par).
const POLICE_MIX = [['pol_sportage', 4], ['pol_cerato', 4], ['pol_tasman', 1.2], ['pol_z9', 1]];
const MIX_SUM = POLICE_MIX.reduce((s, m) => s + m[1], 0);
function policeType(rnd = Math.random) {
  let r = rnd() * MIX_SUM;
  for (const [t, w] of POLICE_MIX) if ((r -= w) < 0) return t;
  return POLICE_MIX[0][0];
}
const KIND_TYPE = { mil: 'mil_poer', muni: 'muni_dmax', moto: MOTO };
const KIND_NAME = { pol: 'un patrullero', mil: 'una camioneta militar', muni: 'una camioneta de Segura EP', moto: 'una moto de la Policía' };

// la escuadra de pie en el balde, mirando hacia afuera (militares3d.js)
export function escuadra(m) {
  const d = dims(m), g = new THREE.Group(), bc = (-d.X + d.xr) / 2, y = d.bedFloor + 0.02, z = Math.max(0.35, d.tw / 2 - 0.48);
  for (const [x, s] of [[-0.45, 1], [0.4, 1], [-0.05, -1], [0.75, -1]]) g.add(new Soldado3D(bc + x, y, s * z, (s * Math.PI) / 2, { pose: 'balde' }));
  return g;
}

export class PatrolCar extends Vehicle {
  constructor(world, x, z, heading, kind = 'pol', tipo = null) { // tipo: un modelo en particular (prueba.js)
    super(world, tipo || KIND_TYPE[kind] || policeType(), x, z, heading);
    this.kind = kind;
    const body = this.mesh.userData.body, d = this.t.model && dims(this.t.model);
    if (kind === 'moto') ponLuces(this, { on: [lightOn.r, lightOn.b], off: [lightOff.r, lightOff.b], geo: glowGeo, mats: glowMats });
    else if (kind === 'mil') {
      this.squad = escuadra(this.t.model);
      body.add(this.squad);
    } else {
      // barra de luces sobre la base que trae la pintura: roja y azul (la de Segura EP pasa a las micas
      // de su modelo en cuanto baja: seguraep.js)
      const cx = (d.roofF + d.roofR) / 2, y = d.H + 0.11, half = Math.min(0.6, d.cw / 2 - 0.15);
      this.on = [lightOn.r, lightOn.b]; this.off = [lightOff.r, lightOff.b];
      this.red = new THREE.Mesh(PRIM.box, this.off[0]); this.red.position.set(cx, y, half / 2 + 0.02); this.red.scale.set(0.26, 0.11, half - 0.04);
      this.blue = new THREE.Mesh(PRIM.box, this.off[1]); this.blue.position.set(cx, y, -half / 2 - 0.02); this.blue.scale.set(0.26, 0.11, half - 0.04);
      this.glowR = new THREE.Mesh(glowGeo, glowMats.r); this.glowR.position.set(cx, y + 0.17, 1.1); this.glowR.scale.setScalar(5);
      this.glowB = new THREE.Mesh(glowGeo, glowMats.b); this.glowB.position.set(cx, y + 0.17, -1.1); this.glowB.scale.setScalar(5);
      this.glowR.visible = this.glowB.visible = false;
      body.add(this.red, this.blue, this.glowR, this.glowB);
    }
    this.driver = 'police';
    this.police = true;
    this.lights = false;
  }
  flash(t) {
    if (!this.red) return;
    if (this.kind === 'muni') visteSegura(this);
    else if (this.t === CAR_TYPES.pol_z9) vistePolicia(this);
    if (!this.lights) {
      if (this.red.material !== this.off[0] || this.blue.material !== this.off[1]) { this.red.material = this.off[0]; this.blue.material = this.off[1]; this.glowR.visible = this.glowB.visible = false; }
      return;
    }
    const ph = Math.floor(t * 6 + this.pos.x) % 2 === 0;
    this.red.material = ph ? this.on[0] : this.off[0];
    this.blue.material = ph ? this.off[1] : this.on[1];
    this.glowR.visible = ph; this.glowB.visible = !ph;
  }
}

// ---------- policías a pie: uniforme verde oliva, gorra y chaleco reflectivo ----------
let vestGeo = null;
export function makeOfficer() {
  const g = makePerson(Math.random, { shirt: '#3e5a3c', pants: '#23301f', hair: '#1b1b1b' });
  if (!vestGeo) {
    const b = new Builder();
    b.addGeometry(PRIM.box, M(0, 1.24, 0, 0.37, 0.5, 0.57), '#c7e13a');
    b.addGeometry(PRIM.box, M(0, 1.2, 0, 0.38, 0.05, 0.58), '#d8dcd8');
    b.addGeometry(PRIM.box, M(0, 1.34, 0, 0.38, 0.05, 0.58), '#d8dcd8');
    b.addGeometry(PRIM.box, M(-0.01, 1.92, 0, 0.33, 0.1, 0.31), '#2c4a2e'); // gorra
    b.addGeometry(PRIM.box, M(0.19, 1.89, 0, 0.12, 0.03, 0.26), '#1f331f'); // visera
    b.addGeometry(PRIM.cyl8, M(0.08, 0.95, 0.38, 0.06, 0.42, 0.06, 0, 0, 0.5), '#222222'); // linterna
    vestGeo = b.build();
  }
  const vest = new THREE.Mesh(vestGeo, matActor);
  g.userData.body.add(vest);
  return g;
}

// ---------- cartel con texto (canvas) ----------
function signMesh(text, sub, w, h, bg, fg = '#ffffff') {
  const H = 128, W = Math.round((H * w) / h);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.fillStyle = '#ffffff22'; g.fillRect(0, H - 14, W, 14);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  let fs = 70; g.font = `900 ${fs}px system-ui, -apple-system, Helvetica, Arial, sans-serif`;
  g.fillText(text, W / 2, H * 0.4);
  let fs2 = 30; g.font = `600 ${fs2}px system-ui, -apple-system, Helvetica, Arial, sans-serif`;
  while (g.measureText(sub).width > W * 0.94 && fs2 > 12) { fs2 -= 2; g.font = `600 ${fs2}px system-ui, -apple-system, Helvetica, Arial, sans-serif`; }
  g.fillText(sub, W / 2, H * 0.78);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t }));
  m.userData.own = 'all';
  return m;
}

const KIND = {
  upc: { t: 'UPC', sub: 'Unidad de Policía Comunitaria', band: '#1f5a3a', wall: '#f1f1ec', sign: '#1f5a3a', short: 'U' },
  uvc: { t: 'UVC', sub: 'Unidad de Vigilancia Comunitaria', band: '#1f5a3a', wall: '#ecebe4', sign: '#173f2b', short: 'V' },
  eas: { t: 'EAS', sub: 'Estación de Acción Segura', band: '#13708f', wall: '#f4f6f6', sign: '#0f5d78', short: 'E' },
  pai: { t: 'PAI', sub: 'Puesto de Auxilio Inmediato', band: '#5d6b58', wall: '#c9c6b8', sign: '#4b5546', short: 'P' },
};

// geometrías compartidas de las piezas que se pueden derribar
let coneGeo = null, vallaGeo = null;
function propGeos() {
  if (coneGeo) return;
  let b = new Builder();
  b.addGeometry(PRIM.box, M(0, 0.03, 0, 0.5, 0.06, 0.5), '#1c1c1c');
  b.addGeometry(PRIM.cone8, M(0, 0.42, 0, 0.36, 0.78, 0.36), '#ff6a13');
  b.addGeometry(PRIM.cyl8, M(0, 0.44, 0, 0.27, 0.12, 0.27), '#f4f4f4');
  coneGeo = b.build();
  b = new Builder();
  // valla: tablero con franjas rojas y blancas sobre dos patas
  for (let k = 0; k < 6; k++) b.addGeometry(PRIM.box, M(-1.25 + 0.21 + k * 0.42, 0.95, 0, 0.42, 0.32, 0.08), k % 2 ? '#f4f4f4' : '#d62828');
  for (const x of [-1.05, 1.05]) {
    b.addGeometry(PRIM.box, M(x, 0.5, 0, 0.08, 1.0, 0.08), '#9a9a9a');
    b.addGeometry(PRIM.box, M(x, 0.04, 0, 0.12, 0.08, 0.7), '#5a5a5a');
  }
  vallaGeo = b.build();
}

function disposeTree(o) {
  o.traverse((m) => {
    if (!m.userData.own) return;
    m.geometry.dispose();
    if (m.userData.own === 'all') { if (m.material.map) m.material.map.dispose(); m.material.dispose(); }
  });
}

export class Police {
  constructor(scene, world, traffic, landmarks, lowSpec) {
    this.scene = scene; this.world = world; this.traffic = traffic; this.lm = landmarks; this.lowSpec = lowSpec;
    traffic.agente = makeOfficer; // el que sale despedido de su moto (vuelo.js)
    this.posts = [];
    this.cars = []; // patrulleros con conductor de la policía
    this.level = 0;
    // si en Administración se apaga la persecución, se acaba la que haya
    adminPrefs.onChange((k, on) => { if (k === 'juego:persecucion' && !on) this.forgive(); });
    this.seen = false; this.hidden = 0; this.lastSeen = { x: 0, z: 0 };
    this.time = 0; this.t = 0; this.cool = 0;
    this.prevVehicle = null; this.aiSet = new Set();
    this.arrest = 0; this.busyMsg = 0;
    this.hud = null; this.sound = null; this.siren = null;
    this.cordon = new CordonUmo(this); // la fila de la UMO que cierra la calle desde la alerta 4 (cordonumo.js)
    this.makeDom();
  }
  // los policías a pie, por grupos: los de cada puesto y los del cordón de la UMO
  get grupos() { return this.cordon.sitio ? [...this.posts, this.cordon] : this.posts; }

  async load() {
    try {
      const r = await fetch('./data/police.json');
      if (!r.ok) return;
      const d = await r.json();
      this.posts = d.posts.map((p) => ({ ...p, obj: null, props: null, officers: null, car: null, passed: false, side: 0, warned: false, check: 0 }));
      // r.none: la calle de enfrente sin retén (la UPC de Sauces 9, donde empieza el juego)
      for (const p of this.posts) if (p.r && p.r.none) { p.street = p.r; p.r = null; }
    } catch (e) { console.warn('police.json', e); return; }
    // ?en=reten (el de la EAS de Urdesa), ?en=upc, ?en=eas, ?en=pai
    const pick = (f) => this.posts.find(f);
    const reten = pick((p) => p.k === 'eas' && /Urdesa/.test(p.n) && p.r) || pick((p) => p.r);
    const at = (p, key) => { if (p) this.lm.pos[key] = p.r ? [p.r.x - Math.cos(p.r.a) * 70 - 25, p.r.z - Math.sin(p.r.a) * 70 - 25] : [p.x - 25, p.z - 25]; };
    at(reten, 'reten');
    at(pick((p) => p.k === 'upc' && /Villamil/.test(p.n)) || pick((p) => p.k === 'upc'), 'upc');
    at(pick((p) => p.k === 'eas' && /Kennedy/.test(p.n)) || pick((p) => p.k === 'eas'), 'eas');
    at(pick((p) => p.k === 'pai'), 'pai');
  }

  setHUD(hud, sound, elevated) { this.hud = hud; this.sound = sound; this.elev = elevated; }

  // ---------- interfaz: indicador de alerta y aviso de detención ----------
  makeDom() {
    const hudEl = document.getElementById('hud');
    const a = document.createElement('div');
    a.id = 'alert';
    a.innerHTML = '<div class="al-head"><span class="al-dot"></span><span class="al-label">ALERTA</span></div><div class="al-bars">' +
      [1, 2, 3, 4, 5].map((i) => `<i style="height:${5 + i * 3}px"></i>`).join('') + '</div><div class="al-escape"><b></b></div>';
    (hudEl || document.body).appendChild(a);
    this.alertEl = a;
    this.bars = [...a.querySelectorAll('.al-bars i')];
    this.escapeBar = a.querySelector('.al-escape b');
    const bz = document.createElement('div');
    bz.id = 'busted';
    bz.innerHTML = '<div class="bz-title">DETENIDO</div><div class="bz-sub"></div>';
    (hudEl || document.body).appendChild(bz);
    this.bustedEl = bz;
    this.paintAlert();
  }
  paintAlert() {
    const a = this.alertEl;
    a.classList.toggle('on', this.level > 0);
    a.classList.toggle('seen', this.level > 0 && this.seen);
    a.classList.toggle('hidden-from', this.level > 0 && !this.seen);
    this.bars.forEach((b, i) => b.classList.toggle('lit', i < this.level));
  }
  toast(html, s = 4) { if (this.hud) this.hud.toast(html, s); }

  // ---------- delitos y nivel de alerta ----------
  // un delito cuenta solo si lo ve alguna unidad (seen = true cuando fue en el retén o contra la policía);
  // después de cada uno hay unos segundos en que otro no vuelve a subir la alerta
  crime(amount, msg, x, z, force = false) {
    if (adminPrefs.isOff('juego:persecucion')) return; // apagada en Administración: nadie te persigue
    if (this.mute) return; // un tramo de misión en que la Policía no se mete (cafivas.js)
    if (this.cool > 0) { if (this.level > 0) { this.seen = true; this.hidden = 0; this.lastSeen.x = x; this.lastSeen.z = z; } return; }
    if (!force && !this.witness(x, z, 90)) return;
    const before = this.level;
    this.level = Math.min(5, this.level + amount);
    this.seen = true; this.hidden = 0; this.lastSeen.x = x; this.lastSeen.z = z;
    this.cool = 2.5;
    if (this.level !== before) this.toast(`<b>${msg}</b>${before === 0 ? 'La policía te busca. Piérdete de su vista para que dejen de buscarte.' : 'Sube el nivel de alerta.'}`, 4);
    this.paintAlert();
  }
  // se acaba la persecución: baja la alerta y los que te seguían vuelven a su ronda
  forgive() {
    this.level = 0; this.seen = false; this.hidden = 0; this.arrest = 0;
    this.paintAlert();
  }
  witness(x, z, r) {
    for (const c of this.cars) if (c.driver === 'police' && Math.hypot(c.pos.x - x, c.pos.z - z) < r) return true;
    for (const p of this.posts) if (p.obj && Math.hypot(p.b.x - x, p.b.z - z) < r) return true;
    return false;
  }
  sightRange() { return 50 + this.level * 14; }

  // ---------- puestos y retenes (se arman al acercarse) ----------
  buildPost(p) {
    propGeos();
    const K = KIND[p.k] || KIND.upc;
    const g = new THREE.Group(), b = new Builder();
    const bx0 = p.b.x, bz0 = p.b.z, y = heightAt(bx0, bz0);
    // la garita mira hacia la calle
    const fr = p.r || p.street, fa = fr ? Math.atan2(fr.z - bz0, fr.x - bx0) : 0;
    const fx = Math.cos(fa), fz = Math.sin(fa), sx = -fz, sz = fx;
    const P = (u, v) => [bx0 + sx * u + fx * v, bz0 + sz * u + fz * v];
    const sa = Math.atan2(sz, sx);
    const box = (u, v, y0, lu, h, lv, col) => { const [x, z] = P(u, v); b.addGeometry(PRIM.box, M(x, y0 + h / 2, z, lu, h, lv, -sa), col); };
    const big = p.k === 'uvc' || p.k === 'eas';
    const Wd = big ? 4.2 : 3.0, D = big ? 3.0 : 2.4, H = 2.7;
    box(0, 0, y, Wd + 0.4, 0.15, D + 0.4, '#9d9a90'); // base
    box(0, 0, y + 0.15, Wd, 1.0, D, K.band);
    box(0, 0, y + 1.15, Wd, H - 1.15, D, K.wall);
    // ventanas en tres lados y puerta
    box(-Wd * 0.18, D / 2 + 0.01, y + 1.25, Wd * 0.5, 0.95, 0.04, '#26343f');
    box(Wd / 2 + 0.01, 0, y + 1.25, 0.04, 0.95, D * 0.6, '#26343f');
    box(-Wd / 2 - 0.01, 0, y + 1.25, 0.04, 0.95, D * 0.6, '#26343f');
    box(Wd * 0.3, D / 2 + 0.01, y + 0.15, 0.85, 2.0, 0.05, '#3b4a52');
    // techo con alero
    box(0, 0.15, y + H + 0.15, Wd + 0.9, 0.18, D + 1.1, K.band);
    box(0, 0, y + H + 0.33, Wd * 0.4, 0.5, 0.3, '#3a3a3a'); // soporte del cartel
    // sacos de arena del estado de excepción a un lado
    for (let k = 0; k < (this.lowSpec ? 4 : 7); k++) box(Wd / 2 + 0.9 + (k % 4) * 0.62, D / 2 - 0.2 + Math.floor(k / 4) * -0.5, y + Math.floor(k / 4) * 0.36, 0.58, 0.34, 0.42, k % 2 ? '#bfae86' : '#b39f74');
    const mesh = new THREE.Mesh(b.build(), matActor);
    mesh.userData.own = 'geo'; mesh.castShadow = true;
    g.add(mesh);
    // cartel en el techo y luz azul
    const name = p.n ? `${K.t} ${p.n}` : K.t;
    const sign = signMesh(name, K.sub, Math.max(2.6, Wd * 0.95), 0.85, K.sign);
    const [sx2, sz2] = P(0, 0.17);
    sign.position.set(sx2, y + H + 0.95, sz2);
    sign.rotation.y = Math.atan2(fx, fz);
    g.add(sign);
    const beacon = new THREE.Mesh(PRIM.cyl8, beaconMat);
    const [bxp, bzp] = P(-Wd / 2 + 0.3, -D / 2 + 0.3);
    beacon.position.set(bxp, y + H + 0.45, bzp); beacon.scale.set(0.28, 0.3, 0.28);
    g.add(beacon);
    p.beacon = beacon;
    this.scene.add(g);
    p.obj = g;
    p.officers = [];
    p.props = [];
    // un policía junto a la garita
    const o1 = makeOfficer();
    const [ox, oz] = P(Wd / 2 + 0.6, D / 2 + 0.9);
    this.addOfficer(p, o1, ox, oz, fa);
    if (p.r && !this.traffic.vacio && !this.traffic.sinGente) this.buildReten(p);
  }

  addOfficer(p, mesh, x, z, heading) {
    if (this.traffic.vacio || this.traffic.sinGente) return; // probando un vehículo «sin nada» o sin personas: la garita sí, el policía no
    mesh.position.set(x, heightAt(x, z), z);
    mesh.rotation.y = -heading;
    this.scene.add(mesh);
    p.officers.push({ mesh, x, z, heading, down: 0, t: Math.random() * 6 });
  }

  buildReten(p) {
    const r = p.r, ux = Math.cos(r.a), uz = Math.sin(r.a), nx = -uz, nz = ux, s = r.s || 1, w = r.w;
    const at = (u, v) => [r.x + ux * u + nx * v, r.z + uz * u + nz * v];
    const prop = (geo, u, v, heading, rad, mass) => {
      const [x, z] = at(u, v);
      const m = new THREE.Mesh(geo, matActor);
      m.castShadow = !this.lowSpec;
      const pr = { mesh: m, x, z, y: heightAt(x, z), heading, vx: 0, vz: 0, rad, mass, down: false, spin: 0 };
      m.position.set(x, pr.y, z); m.rotation.y = -heading;
      this.scene.add(m);
      p.props.push(pr);
    };
    const edge = w / 2 - 0.55;
    // vallas: una en cada carril, de lado, para que los carros pasen despacio en zigzag
    prop(vallaGeo, -7, s * edge, r.a + Math.PI / 2 + 0.25, 1.1, 3);
    prop(vallaGeo, 7, -s * edge, r.a + Math.PI / 2 - 0.25, 1.1, 3);
    // conos: en la línea del centro (en doble vía) y en abanico junto a las vallas
    const step = this.lowSpec ? 6 : 4;
    if (!r.o) for (let u = -16; u <= 16; u += step) prop(coneGeo, u, 0, 0, 0.32, 0.4);
    for (const k of [0, 1, 2]) {
      prop(coneGeo, -11 - k * 2.4, s * (edge - 0.3 - k * 0.15), 0, 0.32, 0.4);
      prop(coneGeo, 11 + k * 2.4, -s * (edge - 0.3 - k * 0.15), 0, 0.32, 0.4);
    }
    // policías en el retén, mirando a los carros que llegan
    const [ax, az] = at(-3.5, s * (edge - 1.1));
    this.addOfficer(p, makeOfficer(), ax, az, r.a + Math.PI);
    if (!r.o) { const [bx, bz] = at(3.5, -s * (edge - 1.1)); this.addOfficer(p, makeOfficer(), bx, bz, r.a); }
    // patrullero estacionado en la vereda, con las luces prendidas
    for (const u of [12, -13, 17]) {
      const [cx, cz] = at(u, s * (w / 2 + 1.1));
      if (this.world.blocked(cx, cz, 1.2)) continue;
      if (this.traffic.vehicles.some((v) => Math.hypot(v.pos.x - cx, v.pos.z - cz) < 6)) continue;
      const car = new PatrolCar(this.world, cx, cz, r.a + (u > 0 ? 0 : Math.PI));
      car.mode = 'parked'; car.lights = true; car.post = p;
      this.traffic.addVehicle(car);
      this.cars.push(car);
      p.car = car;
      break;
    }
    // en las EAS, una camioneta negra de Segura EP estacionada al otro lado
    if (p.k === 'eas') for (const u of [-18, 20, -24]) {
      const [cx, cz] = at(u, -s * (w / 2 + 1.2));
      if (this.world.blocked(cx, cz, 1.3)) continue;
      if (this.traffic.vehicles.some((v) => Math.hypot(v.pos.x - cx, v.pos.z - cz) < 7)) continue;
      const car = new PatrolCar(this.world, cx, cz, r.a + (u > 0 ? 0 : Math.PI), 'muni');
      car.mode = 'parked'; car.post = p; car.home = p.b;
      this.traffic.addVehicle(car);
      this.cars.push(car);
      p.muni = car;
      break;
    }
  }

  unbuildPost(p) {
    this.scene.remove(p.obj); disposeTree(p.obj); p.obj = null;
    for (const o of p.officers) { this.scene.remove(o.mesh); o.mesh.userData.body.geometry.dispose(); }
    for (const pr of p.props) this.scene.remove(pr.mesh);
    p.officers = null; p.props = null;
    if (p.car && p.car.driver === 'police' && p.car.mode === 'parked') this.dropCar(p.car);
    if (p.muni && p.muni.driver === 'police' && p.muni.mode === 'parked') this.dropCar(p.muni);
    p.car = null; p.muni = null; p.passed = false; p.warned = false; p.knocked = false;
  }

  // se desarma todo para que se vuelva a armar con gente o sin ella (probar un vehículo, prueba.js)
  rearma() {
    for (const p of this.posts) if (p.obj) this.unbuildPost(p);
    for (const c of [...this.cars]) if (c.driver === 'police') this.dropCar(c);
    this.t = 0;
  }

  dropCar(c) {
    const i = this.cars.indexOf(c);
    if (i >= 0) this.cars.splice(i, 1);
    if (this.traffic.vehicles.includes(c)) this.traffic.removeVehicle(c);
  }

  // ---------- patrulleros ----------
  // home: la EAS de la que no se alejan las camionetas municipales (aparecen cerca de ella)
  // par: la moto con dos policías; de ronda aparece dentro de un barrio peligroso
  spawnPatrol(px, pz, mode, kind = 'pol', home = null, par = false) {
    const cx = home ? home.x : px, cz = home ? home.z : pz;
    // la que sale a perseguirte, desde donde de verdad se llega a ti (si no hay de dónde, a la cuarta sale de cualquier calle)
    const llega = mode === 'chase' && this.caza && (this.lejos = (this.lejos || 0) + 1) % 4 !== 0;
    const e = home ? randomEdgeAround(cx, cz, 20, 130, (e) => e.drive && !e.steps && e.t !== 'service' && e.len > 14)
      : randomEdgeAround(px, pz, mode === 'chase' ? 120 : 150, mode === 'chase' ? 220 : 260, (e) => e.drive && !e.steps && e.t !== 'service' && e.len > 14 && (!par || this.enPeligro(e)) && (!llega || this.caza.cerca(e)));
    if (!e) return null;
    const t = 0.5, x = e.a.x + (e.b.x - e.a.x) * t, z = e.a.z + (e.b.z - e.a.z) * t;
    if (this.elev && this.elev.near(x, z)) return null;
    if (this.world.blocked(x, z, 1)) return null;
    if (this.traffic.vehicles.some((v) => Math.hypot(v.pos.x - x, v.pos.z - z) < 9)) return null;
    if (home && Math.hypot(x - px, z - pz) < 70) return null; // que no aparezca frente al jugador
    // hacia el jugador si persigue; si no, en cualquier sentido de la calle
    const toB = mode === 'chase' ? Math.hypot(e.b.x - px, e.b.z - pz) < Math.hypot(e.a.x - px, e.a.z - pz) : Math.random() < 0.5;
    const from = toB ? e.a : e.b, to = toB ? e.b : e.a;
    const car = new PatrolCar(this.world, x, z, Math.atan2(to.z - from.z, to.x - from.x), kind);
    car.mode = mode; car.lights = mode === 'chase'; car.home = home;
    car.par = kind === 'moto' && (par || (mode === 'chase' && this.enPeligro(e)));
    if (kind === 'muni') embarca(car); // los militares van en el balde; la estacionada en la EAS está vacía
    car.nav = { from, to, edge: e, stuck: 0, back: 0 };
    if (mode === 'chase') this.lejos = 0;
    this.traffic.addVehicle(car);
    this.cars.push(car);
    return car;
  }

  // ¿la calle queda en un barrio peligroso?
  enPeligro(e) { return (e.peligro ??= !!zonaPeligrosa(this.world.sectors, (e.a.x + e.b.x) / 2, (e.a.z + e.b.z) / 2)); }

  // elige la siguiente calle de la ronda en el cruce: casi siempre derecho (cómo te persiguen, en persecucion.js)
  nextEdge(c) {
    const n = c.nav;
    const din = Math.atan2(n.to.z - n.from.z, n.to.x - n.from.x);
    const opts = n.to.edges.filter((e) => e !== n.edge && e.drive && !e.steps && (!e.oneway || e.a === n.to));
    if (!opts.length) { // fin de la calle: vuelta en U
      const back = n.edge.a === n.to ? n.edge.b : n.edge.a;
      n.from = n.to; n.to = back; return;
    }
    let best = opts[0], bs = Infinity;
    for (const e of opts) {
      const o = e.a === n.to ? e.b : e.a;
      const d = Math.abs(angDiff(din, Math.atan2(o.z - n.to.z, o.x - n.to.x)));
      let sc = (d < 0.5 ? 0 : d < 1.9 ? 1.5 : 4) + Math.random() * 2.2 - (e.major ? 0.6 : 0) + (e.t === 'service' ? 3 : 0);
      // la municipal vuelve hacia su EAS cuando se aleja
      if (c.home) { const h = Math.hypot(o.x - c.home.x, o.z - c.home.z); if (h > 160) sc += (h - 160) * 0.08; }
      if (c.par && !this.enPeligro(e)) sc += 6; // la pareja se queda en su barrio
      if (sc < bs) { bs = sc; best = e; }
    }
    n.from = n.to; n.edge = best; n.to = best.a === n.to ? best.b : best.a;
  }

  drivePatrol(c, dt, player) {
    if (c.mode === 'chase') { this.caza ??= new Persecucion(this); this.caza.maneja(c, dt, player); return; }
    const n = c.nav, px = player.pos.x, pz = player.pos.z;
    // el nodo pudo desaparecer al descargarse su chunk: vuelve a engancharse a la calle más cercana
    if (!n.to || !n.to.edges.length) {
      const e = nearestEdge(c.pos.x, c.pos.z, 40, (e) => e.drive && !e.steps);
      if (e) {
        const fwd = Math.cos(c.heading) * (e.b.x - e.a.x) + Math.sin(c.heading) * (e.b.z - e.a.z) > 0;
        n.edge = e; n.from = fwd ? e.a : e.b; n.to = fwd ? e.b : e.a;
      }
    }
    let tx, tz;
    if (n.to && n.to.edges.length) {
      const dn = Math.hypot(n.to.x - c.pos.x, n.to.z - c.pos.z);
      const fwd = (n.to.x - c.pos.x) * Math.cos(c.heading) + (n.to.z - c.pos.z) * Math.sin(c.heading);
      if (dn < 4 || (dn < 12 && fwd < 0)) this.nextEdge(c);
      // en ronda va por su carril
      const a = Math.atan2(n.to.z - n.from.z, n.to.x - n.from.x), lane = n.edge.oneway ? 0 : Math.max(1.6, n.edge.w * 0.25);
      tx = n.to.x - Math.sin(a) * lane; tz = n.to.z + Math.cos(a) * lane;
    } else { tx = this.lastSeen.x; tz = this.lastSeen.z; }
    const want = Math.atan2(tz - c.pos.z, tx - c.pos.x);
    const diff = angDiff(c.heading, want);
    const sp = c.speed;
    let throttle, steer = clamp(diff * 2.6, -1, 1), brake = false;
    let target = n.edge && n.edge.major ? 12 : 9;
    if (Math.abs(diff) > 0.7) target = Math.min(target, 6);
    // frena detrás de otros carros
    const fx = Math.cos(c.heading), fz = Math.sin(c.heading);
    for (const o of this.traffic.vehicles) {
      if (o === c) continue;
      const ox = o.pos.x - c.pos.x, oz = o.pos.z - c.pos.z, ah = ox * fx + oz * fz;
      if (ah > 0 && ah < 12 && Math.abs(ox * -fz + oz * fx) < 2.3) target = Math.min(target, Math.max(0, ah - 6));
    }
    if (!player.vehicle) { const ox = px - c.pos.x, oz = pz - c.pos.z, ah = ox * fx + oz * fz; if (ah > 0 && ah < 10 && Math.abs(ox * -fz + oz * fx) < 2) target = 0; }
    throttle = sp < target - 0.5 ? 1 : sp > target + 2 ? -0.7 : 0.05;
    if (target === 0) { throttle = 0; brake = true; }
    // atascado contra algo: retrocede girando al revés
    if (n.back > 0) { n.back -= dt; throttle = -1; steer = -Math.sign(diff || 1); brake = false; }
    else if (target > 2 && c.absSpeed < 1) { n.stuck += dt; if (n.stuck > 1.4) { n.back = 1.2; n.stuck = 0; n.stucks = (n.stucks || 0) + 1; } }
    else { n.stuck = 0; if (c.absSpeed > 5) n.stucks = 0; }
    // si está casi de espaldas y despacio, da la vuelta en reversa
    if (Math.abs(diff) > 2.3 && sp < 4 && n.back <= 0) { throttle = -0.8; steer = -Math.sign(diff); }
    c.drive(dt, throttle, steer, brake);
  }

  // ---------- bucle ----------
  update(dt, player) {
    if (!player) return;
    this.time += dt; this.cool = Math.max(0, this.cool - dt);
    const px = player.pos.x, pz = player.pos.z, pv = player.vehicle;
    // armar y desarmar puestos (uno por vuelta, cada 0.4 s)
    this.t -= dt;
    if (this.t <= 0) {
      this.t = 0.4;
      let next = null, nd = Infinity;
      for (const p of this.posts) {
        const d = Math.hypot(p.b.x - px, p.b.z - pz);
        if (!p.obj && d < 360 && d < nd) { next = p; nd = d; }
        else if (p.obj && d > 470) this.unbuildPost(p);
      }
      if (next) this.buildPost(next);
      if (this.traffic.vacio) return;
      // patrulleros de ronda y de persecución
      const want = this.level > 0 ? Math.min(this.lowSpec ? 3 : 5, this.level) : 0;
      const chasing = this.cars.filter((c) => c.driver === 'police' && c.mode === 'chase').length;
      const anda = (kind, mode) => this.cars.filter((c) => c.driver === 'police' && c.mode === mode && c.kind === kind).length;
      const parejas = this.cars.filter((c) => c.driver === 'police' && c.par && c.mode === 'cruise').length;
      const cruising = anda('pol', 'cruise'), motos = anda('moto', 'cruise') - parejas;
      if (chasing < want) {
        // primero se suman los de ronda que están cerca (los militares, desde la alerta 2)
        const near = this.cars.find((c) => c.driver === 'police' && (c.mode === 'cruise' || c.mode === 'parked') && (c.kind !== 'mil' || this.level >= 2) && Math.hypot(c.pos.x - px, c.pos.z - pz) < (c.mode === 'parked' ? 160 : 260));
        if (near) {
          if (near.mode === 'parked') { near.nav = { from: null, to: null, edge: null, stuck: 0, back: 0 }; if (near.post) near.post.car = null; }
          near.mode = 'chase'; near.lights = true;
        } else this.spawnPatrol(px, pz, 'chase', anda('moto', 'chase') < Math.floor((want + 1) / 3) ? 'moto' : 'pol'); // más o menos una de cada tres va en moto
      }
      // de ronda: dos patrulleros y una moto; en un teléfono uno solo, que a veces es la moto
      if (this.level === 0) {
        if (this.lowSpec) { if (cruising + motos < 1) this.spawnPatrol(px, pz, 'cruise', Math.random() < 0.4 ? 'moto' : 'pol'); }
        else if (motos < 1) this.spawnPatrol(px, pz, 'cruise', 'moto');
        else if (cruising < 2) this.spawnPatrol(px, pz, 'cruise');
        // en un barrio peligroso, además, parejas en moto
        if (parejas < (this.lowSpec ? 1 : 2) && zonaPeligrosa(this.world.sectors, px, pz)) this.spawnPatrol(px, pz, 'cruise', 'moto', null, true);
      }
      const tropa = !this.traffic.sinGente; // estas llevan militares en el balde: sin personas en la calle, no salen (prueba.js)
      // patrullas militares del estado de excepción, siempre dando vueltas
      const mil = this.cars.filter((c) => c.driver === 'police' && c.kind === 'mil').length;
      if (tropa && mil < (this.lowSpec ? 1 : 2) && Math.random() < 0.3) this.spawnPatrol(px, pz, 'cruise', 'mil');
      // la de Segura EP con los militares en el balde, también siempre dando vueltas por la ciudad
      if (tropa && !this.cars.some((c) => c.driver === 'police' && c.kind === 'muni' && !c.home) && Math.random() < 0.3) this.spawnPatrol(px, pz, 'cruise', 'muni');
      // y otra de ronda cerca de cada EAS armada
      for (const p of this.posts) {
        if (!tropa || !p.obj || p.k !== 'eas' || Math.hypot(p.b.x - px, p.b.z - pz) > 320) continue;
        if (!this.cars.some((c) => c.driver === 'police' && c.kind === 'muni' && c.home === p.b && c.mode !== 'parked')) this.spawnPatrol(px, pz, 'cruise', 'muni', p.b);
      }
    }
    if (this.traffic.vacio) return;
    // cuál carro manejaba la IA hace un momento (para saber si el jugador se robó uno)
    if (pv !== this.prevVehicle) {
      if (pv && pv.police) {
        this.crime(2, 'Te llevaste ' + (KIND_NAME[pv.kind] || KIND_NAME.pol), px, pz, this.witness(px, pz, 120));
        if (pv.squad) pv.squad.visible = false; // los soldados se bajan
      }
      else if (pv && this.aiSet.has(pv)) this.crime(1, 'Robaste un carro a la vista de la policía', px, pz);
      this.prevVehicle = pv;
    }
    this.aiSet.clear();
    for (const v of this.traffic.vehicles) if (v.driver === 'ai') this.aiSet.add(v);
    // atropellos cerca de la policía
    for (const p of this.traffic.life ? this.traffic.peds.concat(this.traffic.life.park) : this.traffic.peds) {
      if (p.down > 3.3 && !p._pol) { p._pol = true; if (pv && Math.hypot(p.pos.x - px, p.pos.z - pz) < 8) this.crime(1, 'Atropellaste a un peatón frente a la policía', px, pz); }
      else if (p.down <= 0) p._pol = false;
    }
    // choques contra patrulleros
    if (pv && Math.max(pv.impact, pv.choque || 0) > 5) {
      for (const c of this.cars) if (c !== pv && Math.hypot(c.pos.x - pv.pos.x, c.pos.z - pv.pos.z) < pv.t.L / 2 + c.t.L / 2 + 0.8) { this.crime(1, 'Chocaste ' + (KIND_NAME[c.kind] || KIND_NAME.pol), px, pz, true); break; }
    }
    // patrulleros: por dónde llegan hasta ti, y cada uno al volante
    if (this.level > 0) { this.caza ??= new Persecucion(this); this.caza.update(dt, player); }
    let nearestChase = Infinity;
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i];
      if (c.driver !== 'police') { this.cars.splice(i, 1); continue; } // el jugador se lo llevó o lo dejó
      const d = Math.hypot(c.pos.x - px, c.pos.z - pz);
      if (c.mode === 'chase' && this.level === 0) { c.mode = 'cruise'; c.lights = false; }
      if (c.mode !== 'parked') {
        if (d > (c.mode === 'chase' ? 420 : 330) || ((c.nav.stucks > 4 || (this.caza && c.nav.seva > this.caza.t)) && d > 70)) { this.dropCar(c); continue; }
        if (c.home && c.mode === 'cruise' && Math.hypot(c.pos.x - c.home.x, c.pos.z - c.home.z) > 420) { this.dropCar(c); continue; }
        this.drivePatrol(c, dt, player);
        if (c.mode === 'chase') nearestChase = Math.min(nearestChase, d);
      } else if (c.absSpeed > 0.05) c.drive(dt, 0, 0, true);
      c.flash(this.time);
    }
    // retenes: conos y vallas que se derriban, policías, pasarse el retén
    for (const p of this.posts) if (p.obj) this.updatePost(p, dt, player);
    beaconMat.color.setHSL(0.6, 1, 0.45 + 0.25 * Math.max(0, Math.sin(this.time * 5)));
    this.cordon.update(dt, player);
    // ¿te ven?
    if (this.level > 0) {
      const R = this.sightRange();
      let seen = false;
      for (const c of this.cars) if (c.driver === 'police' && c.mode !== 'parked' && Math.hypot(c.pos.x - px, c.pos.z - pz) < R) { seen = true; break; }
      if (!seen) for (const p of this.posts) if (p.obj && Math.hypot(p.b.x - px, p.b.z - pz) < R * 0.6) { seen = true; break; }
      if (!seen && this.cordon.sitio && Math.hypot(this.cordon.sitio.x - px, this.cordon.sitio.z - pz) < R * 0.6) seen = true;
      // en un túnel no te ven desde arriba
      if (this.elev && this.elev.inTunnel) seen = false;
      if (seen) { this.lastSeen.x = px; this.lastSeen.z = pz; this.hidden = 0; }
      else this.hidden += dt;
      if (seen !== this.seen) { this.seen = seen; this.paintAlert(); }
      const need = 8 + this.level * 3;
      this.escapeBar.style.width = `${Math.min(100, (this.hidden / need) * 100)}%`;
      if (this.hidden > need) {
        this.level = 0; this.hidden = 0; this.seen = false;
        this.paintAlert();
        this.toast('<b>Los perdiste</b>La policía dejó de buscarte.', 4);
      }
      // detención: quieto junto a un patrullero o a un policía
      let close = false;
      for (const c of this.cars) if (c.driver === 'police' && Math.hypot(c.pos.x - px, c.pos.z - pz) < (pv ? 10 : 8) && c.absSpeed < 6) { close = true; break; }
      if (!close) for (const p of this.grupos) if (p.officers) for (const o of p.officers) if (!o.down && Math.hypot(o.x - px, o.z - pz) < (pv ? 6 : 3.5)) { close = true; break; }
      const still = pv ? pv.absSpeed < 1.2 : player.speed < (player.cojera && player.cojera.activa ? 0.7 : 1.5); // (cojeando va despacio, pero no está quieto)
      this.arrest = close && still ? this.arrest + dt : Math.max(0, this.arrest - dt * 2);
      if (this.arrest > (pv ? 2.5 : 1.5)) this.bust(player);
    } else this.arrest = 0;
    if (this.busyMsg > 0) { this.busyMsg -= dt; if (this.busyMsg <= 0) this.bustedEl.classList.remove('show'); }
    this.updateSiren(nearestChase);
  }

  updatePost(p, dt, player) {
    const pv = player.vehicle, px = player.pos.x, pz = player.pos.z;
    // derribar piezas: el carro del jugador (y los patrulleros en persecución) las empuja
    const pushers = [];
    if (pv) pushers.push(pv);
    for (const c of this.cars) if (c.mode === 'chase') pushers.push(c);
    for (const pr of p.props) {
      for (const v of pushers) {
        const fx = Math.cos(v.heading), fz = Math.sin(v.heading);
        for (const o of v.circles) {
          const cx = v.pos.x + fx * o, cz = v.pos.z + fz * o;
          const dx = pr.x - cx, dz = pr.z - cz, d = Math.hypot(dx, dz), min = v.r + pr.rad;
          if (d >= min || Math.abs((v.lift || 0)) > 1.5) continue;
          const sp = v.absSpeed;
          const nx = dx / (d || 1), nz = dz / (d || 1);
          pr.vx = v.vel.x * (1.1 / pr.mass + 0.5) + nx * (2 + sp * 0.2); pr.vz = v.vel.z * (1.1 / pr.mass + 0.5) + nz * (2 + sp * 0.2);
          pr.x = cx + nx * min; pr.z = cz + nz * min;
          if (sp > 3) { pr.down = true; pr.spin = (Math.random() - 0.5) * 8; }
          v.vel.x *= pr.mass > 1 ? 0.92 : 0.985; v.vel.z *= pr.mass > 1 ? 0.92 : 0.985;
          if (v === pv && sp > 4 && !p.knocked) { p.knocked = true; this.crime(1, 'Derribaste el retén', px, pz, true); }
        }
      }
      if (pr.vx || pr.vz) {
        pr.x += pr.vx * dt; pr.z += pr.vz * dt;
        const f = Math.exp(-dt * (pr.down ? 2.5 : 6));
        pr.vx *= f; pr.vz *= f; pr.heading += pr.spin * dt; pr.spin *= f;
        if (Math.abs(pr.vx) + Math.abs(pr.vz) < 0.05) pr.vx = pr.vz = 0;
        pr.mesh.position.set(pr.x, heightAt(pr.x, pr.z) + (pr.down ? (pr.mass > 1 ? 0.15 : 0.18) : 0), pr.z);
        pr.mesh.rotation.set(pr.down ? Math.PI / 2 : 0, -pr.heading, 0, 'YXZ');
      }
    }
    // policías: miran al jugador si está cerca; un carro rápido los tumba
    for (const o of p.officers) {
      if (o.down > 0) {
        o.down -= dt;
        if (o.down <= 0) o.mesh.userData.body.rotation.z = 0;
        o.mesh.position.y = pisoEn(o.x, o.z) + (o.down > 0 ? 0.3 : 0);
        continue;
      }
      o.t += dt;
      const dx = px - o.x, dz = pz - o.z, d = Math.hypot(dx, dz);
      if (d < 60) o.mesh.position.y = pisoEn(o.x, o.z); // sobre la vereda dibujada
      const want = d < 30 ? Math.atan2(dz, dx) : o.heading;
      o.cur = (o.cur ?? o.heading) + angDiff(o.cur ?? o.heading, want) * Math.min(1, dt * 4);
      o.mesh.rotation.y = -o.cur;
      // señala con la linterna: un vaivén
      o.mesh.userData.body.rotation.x = Math.sin(o.t * 3) * 0.08;
      if (pv && pv.absSpeed > 4 && Math.abs(pv.lift || 0) < 1.5) {
        const fx = Math.cos(pv.heading), fz = Math.sin(pv.heading), ox = o.x - pv.pos.x, oz = o.z - pv.pos.z;
        if (Math.abs(ox * fx + oz * fz) < pv.t.L / 2 + 0.4 && Math.abs(ox * -fz + oz * fx) < pv.t.W / 2 + 0.4) {
          o.down = 5;
          o.x += (pv.vel.x / pv.absSpeed) * 2.2; o.z += (pv.vel.z / pv.absSpeed) * 2.2;
          o.mesh.position.set(o.x, pisoEn(o.x, o.z) + 0.3, o.z);
          o.mesh.userData.body.rotation.z = -Math.PI / 2 + 0.1;
          this.crime(2, 'Golpeaste a un policía', px, pz, true);
        }
      }
    }
    if (!p.r || this.traffic.sinGente) return;
    // cruzar la línea del retén
    const r = p.r, ux = Math.cos(r.a), uz = Math.sin(r.a);
    // los carros de la IA pasan despacio
    for (const v of this.traffic.vehicles) {
      if (v.driver !== 'ai' || !v.ai) continue;
      const dx = v.pos.x - r.x, dz = v.pos.z - r.z;
      if (Math.abs(dx * ux + dz * uz) < 24 && Math.abs(dx * -uz + dz * ux) < r.w / 2 + 1) v.ai.speed = Math.min(v.ai.speed, 5);
    }
    const ox = px - r.x, oz = pz - r.z, u = ox * ux + oz * uz, v = ox * -uz + oz * ux;
    const onRoad = Math.abs(v) < r.w / 2 + 2.5;
    if (pv && onRoad && Math.abs(u) < 70 && !p.warned && this.level === 0) {
      p.warned = true;
      this.toast(`<b>Retén policial · ${KIND[p.k].t}${p.n ? ' ' + p.n : ''}</b>Control del estado de excepción. Pasa despacio.`, 3.5);
    }
    if (Math.abs(u) > 90) p.warned = false;
    const side = Math.sign(u) || 1;
    if (onRoad && Math.abs(u) < 25 && p.side && side !== p.side && pv) {
      if (pv.absSpeed > 11 && this.level === 0) this.crime(1, 'Te pasaste el retén', px, pz, true);
      else if (this.level > 0) { this.seen = true; this.hidden = 0; this.lastSeen.x = px; this.lastSeen.z = pz; }
    }
    p.side = Math.abs(u) < 25 && onRoad ? side : 0;
    // parar en el retén sin deber nada: revisión rápida
    if (pv && this.level === 0 && onRoad && Math.abs(u) < 9 && pv.absSpeed < 0.8) {
      p.check += dt;
      if (p.check > 2 && !p.checked) { p.checked = true; this.toast('<b>Revisión de documentos</b>Todo en orden. Siga, con cuidado.', 3.5); }
    } else if (Math.abs(u) > 40) { p.check = 0; p.checked = false; }
  }

  bust(player) {
    this.arrest = 0;
    this.level = 0; this.seen = false; this.hidden = 0;
    this.paintAlert();
    const v = player.vehicle;
    if (v) {
      // te bajan del carro
      const fx = Math.cos(v.heading), fz = Math.sin(v.heading);
      for (const s of [-1, 1, 0]) {
        const x = v.pos.x + fz * s * (v.t.W / 2 + 1.1) - (s === 0 ? fx * (v.t.L / 2 + 1) : 0);
        const z = v.pos.z - fx * s * (v.t.W / 2 + 1.1) - (s === 0 ? fz * (v.t.L / 2 + 1) : 0);
        if (!this.world.blocked(x, z)) { player.pos.x = x; player.pos.z = z; break; }
      }
      v.vel.x = v.vel.z = 0;
      v.driver = null; player.vehicle = null; player.mesh.visible = true; player.heading = v.heading;
      if (player.standUp) player.standUp();
      this.prevVehicle = null;
      player.sync();
    }
    if (player.cojera) player.cojera.cura(); // detenido a pie: cuando lo sueltan ya no cojea
    this.bustedEl.querySelector('.bz-sub').textContent = 'Te soltaron con una multa y una advertencia. El carro se queda.';
    this.bustedEl.classList.add('show');
    this.busyMsg = 3.5;
    if (this.onBust) this.onBust(); // main.js (modo de pruebas): el Deepal al lado, reparado y cargado
  }

  // sirena sintetizada (sube y baja) mientras te persiguen
  updateSiren(d) {
    const s = this.sound;
    if (!s || !s.ctx) return;
    if (!this.siren && d < 400) {
      const ctx = s.ctx, o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
      o.type = 'square'; f.type = 'lowpass'; f.frequency.value = 2200; g.gain.value = 0;
      o.connect(f).connect(g).connect(s.fx || s.master); o.start();
      this.siren = { o, g };
    }
    if (!this.siren) return;
    const now = s.ctx.currentTime;
    const vol = d < 400 ? 0.09 * Math.max(0, 1 - d / 400) : 0;
    this.siren.g.gain.setTargetAtTime(vol, now, 0.1);
    this.siren.o.frequency.setTargetAtTime(720 + 480 * (0.5 + 0.5 * Math.sin(this.time * 2.4)), now, 0.03);
  }

  // en el mapa grande (M): todos los puestos; de cerca, con su nombre
  drawCityMap(c, toScreen, s, W, H, free, take) {
    const big = s >= 0.3;
    c.save();
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const p of this.posts) {
      const [x, y] = toScreen(p.x, p.z);
      if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue;
      const K = KIND[p.k] || KIND.upc, h = big ? 6.5 : 4;
      c.fillStyle = K.sign; c.strokeStyle = '#ffffff'; c.lineWidth = 1.5;
      c.fillRect(x - h, y - h, h * 2, h * 2); c.strokeRect(x - h, y - h, h * 2, h * 2);
      if (big) { c.fillStyle = '#ffffff'; c.font = '800 9px system-ui, sans-serif'; c.fillText(K.short, x, y + 0.5); }
      if (s >= 0.6) {
        const label = `${K.t}${p.n ? ' ' + p.n : ''}`;
        c.font = '700 10.5px system-ui, sans-serif';
        const tw = c.measureText(label).width, box = [x - tw / 2 - 2, y + 8, x + tw / 2 + 2, y + 21];
        if (free(...box)) {
          take(...box);
          c.lineWidth = 3; c.strokeStyle = '#ffffffe6'; c.fillStyle = K.sign;
          c.strokeText(label, x, y + 14.5); c.fillText(label, x, y + 14.5);
        }
      }
      take(x - h, y - h, x + h, y + h);
    }
    // si te buscan, la zona donde te vieron por última vez
    if (this.level > 0) {
      const [x, y] = toScreen(this.lastSeen.x, this.lastSeen.z);
      c.strokeStyle = 'rgba(214,40,40,0.85)'; c.lineWidth = 2; c.setLineDash([6, 4]);
      c.beginPath(); c.arc(x, y, Math.max(10, this.sightRange() * s), 0, Math.PI * 2); c.stroke();
      c.setLineDash([]);
    }
    c.restore();
  }

  // en el minimapa: puestos (cuadradito con su letra), patrulleros y la zona donde te buscan
  drawMinimap(c, x, z, S, R) {
    c.font = 'bold 8px system-ui'; c.textAlign = 'center';
    for (const p of this.posts) {
      const px = (p.b.x - x) * S, pz = (p.b.z - z) * S;
      if (Math.abs(px) > R * S || Math.abs(pz) > R * S || Math.hypot(px, pz) > R * S - 6) continue;
      const K = KIND[p.k] || KIND.upc;
      c.fillStyle = K.sign; c.fillRect(px - 4.5, pz - 4.5, 9, 9);
      c.fillStyle = '#ffffff'; c.fillText(K.short, px, pz + 3);
    }
    if (this.level > 0 && !this.seen) {
      c.strokeStyle = 'rgba(214,40,40,0.8)'; c.lineWidth = 1.5; c.setLineDash([4, 3]);
      c.beginPath(); c.arc((this.lastSeen.x - x) * S, (this.lastSeen.z - z) * S, this.sightRange() * S, 0, Math.PI * 2); c.stroke();
      c.setLineDash([]);
    }
    const ph = Math.floor(this.time * 6) % 2 === 0;
    for (const v of this.cars) {
      if (v.driver !== 'police') continue;
      const px = (v.pos.x - x) * S, pz = (v.pos.z - z) * S;
      if (Math.hypot(px, pz) > R * S - 4) continue;
      c.fillStyle = v.kind === 'muni' ? (v.lights ? (ph ? '#ff2b2b' : '#2b7bff') : '#141517') : v.kind === 'mil' ? '#6b7a45' : v.lights ? (ph ? '#ff2b2b' : '#2b7bff') : '#1f5a3a';
      c.beginPath(); c.arc(px, pz, 3.6, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#ffffff'; c.lineWidth = 1; c.stroke();
    }
  }
}
