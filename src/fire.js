// Estaciones de bomberos de Guayaquil en sus lugares reales de OpenStreetMap (cuarteles y compañías del
// Cuerpo de Bomberos), con un edificio de diseño propio y camiones cisterna estacionados en la entrada.
// Los camiones se manejan como cualquier carro (E, F o Enter para subir) y con L prenden la sirena y las luces.
// No usa escudos ni logotipos reales: el edificio, los letreros y el camión son de diseño propio.
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { heightAt } from './terrain.js';
import { Vehicle, CAR_TYPES, matActor } from './actors.js';
import { headMat, tailMat, beamMat } from './fx.js';

// medidas del sitio (las mismas de pipeline/build-fire.mjs)
const FW = 18, BD = 12.5, AP = 9;

// ---------- materiales de las luces ----------
const lightOn = { r: new THREE.MeshBasicMaterial({ color: '#ff2020' }), w: new THREE.MeshBasicMaterial({ color: '#ffffff' }) };
const lightOff = { r: new THREE.MeshLambertMaterial({ color: '#5a1414' }), w: new THREE.MeshLambertMaterial({ color: '#8d8d8d' }) };
function glowTex(rgb) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, `rgba(${rgb},1)`); grd.addColorStop(0.35, `rgba(${rgb},0.45)`); grd.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
let glowMats = null;
function glow() {
  if (!glowMats) {
    const mk = (rgb) => new THREE.MeshBasicMaterial({ map: glowTex(rgb), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, opacity: 0.9 });
    glowMats = { r: mk('255,50,40'), w: mk('255,240,220') };
  }
  return glowMats;
}
const glowGeo = (() => { const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); return g; })();
const baseMat = new THREE.MeshLambertMaterial({ color: '#1e1e1e' });
const shadowMat = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.24, depthWrite: false });

// ---------- camión cisterna (modelo propio: cabina roja, tanque rojo con franjas reflectivas, escalera arriba) ----------
const TL = 8.6, TW = 2.5;
let tankerGeo = null, tankerLights = null, tankerShadow = null, tankerBeam = null;
function buildTanker() {
  const b = new Builder();
  const red = '#c8161d', dark = '#8e0f14', white = '#f2f2ee', yellow = '#f3c623', glass = '#1f2c38', black = '#151515', steel = '#b8bdc2', chrome = '#d9dde0';
  const L = TL, W = TW, fx = L / 2; // adelante = +x
  // chasis y defensas
  b.addGeometry(PRIM.box, M(-0.2, 0.78, 0, L - 0.5, 0.34, W - 0.5), black);
  b.addGeometry(PRIM.box, M(fx + 0.02, 0.72, 0, 0.22, 0.42, W + 0.04), chrome); // parachoques
  b.addGeometry(PRIM.box, M(-fx + 0.12, 0.72, 0, 0.2, 0.3, W - 0.1), black);
  // cabina
  const cx = fx - 1.15;
  b.addGeometry(PRIM.box, M(cx, 1.62, 0, 2.3, 1.55, W), red);
  b.addGeometry(PRIM.box, M(cx - 0.05, 2.75, 0, 2.2, 0.72, W - 0.08), red);
  b.addGeometry(PRIM.box, M(cx - 0.05, 3.13, 0, 2.15, 0.06, W - 0.2), dark); // techo
  b.addGeometry(PRIM.box, M(fx + 0.01, 2.62, 0, 0.04, 0.78, W - 0.3), glass); // parabrisas
  for (const s of [-1, 1]) {
    b.addGeometry(PRIM.box, M(cx + 0.25, 2.62, s * (W / 2 + 0.01), 1.2, 0.62, 0.03), glass); // ventanas laterales
    b.addGeometry(PRIM.box, M(cx - 0.75, 2.62, s * (W / 2 + 0.01), 0.55, 0.62, 0.03), glass);
    b.addGeometry(PRIM.box, M(cx, 1.35, s * (W / 2 + 0.015), 2.3, 0.16, 0.03), white); // franja
    b.addGeometry(PRIM.box, M(cx, 1.18, s * (W / 2 + 0.015), 2.3, 0.1, 0.03), yellow);
    b.addGeometry(PRIM.box, M(fx - 0.15, 2.5, s * (W / 2 + 0.22), 0.1, 0.42, 0.14), black); // espejos
    b.addGeometry(PRIM.box, M(fx - 0.35, 2.5, s * (W / 2 + 0.12), 0.45, 0.05, 0.05), black);
    b.addGeometry(PRIM.box, M(cx - 0.2, 0.95, s * (W / 2 + 0.1), 0.6, 0.06, 0.25), steel); // estribo
  }
  b.addGeometry(PRIM.box, M(fx + 0.03, 1.55, 0, 0.04, 0.5, 1.2), '#2a2a2a'); // rejilla
  b.addGeometry(PRIM.box, M(fx + 0.03, 1.2, 0, 0.04, 0.12, W - 0.2), white);
  // tanque cilíndrico a lo largo, con tapas
  const t0 = -fx + 0.45, t1 = cx - 1.3, tc = (t0 + t1) / 2, tl = t1 - t0;
  b.addGeometry(PRIM.cyl12, M(tc, 2.05, 0, 2.15, tl, 2.15, 0, 0, Math.PI / 2), red);
  for (const x of [t0 + 0.06, t1 - 0.06]) b.addGeometry(PRIM.cyl12, M(x, 2.05, 0, 2.2, 0.12, 2.2, 0, 0, Math.PI / 2), dark);
  for (const s of [-1, 1]) {
    b.addGeometry(PRIM.box, M(tc, 1.82, s * 1.06, tl - 0.3, 0.16, 0.04), white); // franjas reflectivas
    b.addGeometry(PRIM.box, M(tc, 1.64, s * 1.03, tl - 0.3, 0.1, 0.04), yellow);
    // gavetas entre las ruedas
    b.addGeometry(PRIM.box, M(-0.25, 1.05, s * (W / 2 - 0.12), 1.6, 0.6, 0.24), steel);
    b.addGeometry(PRIM.box, M(-0.25, 1.05, s * (W / 2 - 0.0), 0.04, 0.5, 0.02), '#7a7f84');
  }
  // pasarela y escalera sobre el tanque
  b.addGeometry(PRIM.box, M(tc, 3.15, 0, tl - 0.4, 0.06, 0.9), steel);
  for (const s of [-1, 1]) b.addGeometry(PRIM.box, M(tc - 0.1, 3.42, s * 0.38, tl - 0.9, 0.07, 0.07), chrome);
  for (let k = 0; k < 9; k++) b.addGeometry(PRIM.box, M(t0 + 0.6 + k * ((tl - 1.3) / 8), 3.42, 0, 0.06, 0.06, 0.76), chrome);
  b.addGeometry(PRIM.box, M(tc + 0.8, 3.24, 0, 0.7, 0.14, 0.7), dark); // boca de carga
  // panel de bombas y carretel de manguera atrás
  b.addGeometry(PRIM.box, M(-fx + 0.25, 1.45, 0, 0.3, 1.05, W - 0.3), steel);
  b.addGeometry(PRIM.cyl12, M(-fx + 0.05, 1.5, 0, 0.9, 1.5, 0.9, 0, Math.PI / 2), '#d9d4c6');
  b.addGeometry(PRIM.cyl12, M(-fx + 0.05, 1.5, 0, 0.5, 1.56, 0.5, 0, Math.PI / 2), dark);
  for (const s of [-1, 1]) b.addGeometry(PRIM.cyl8, M(-fx + 0.42, 1.2, s * 0.75, 0.16, 0.25, 0.16, 0, 0, Math.PI / 2), chrome); // bocas
  const sw = (W - 0.3) / 5;
  for (let k = 0; k < 5; k++) b.addGeometry(PRIM.box, M(-fx + 0.08, 0.58, -W / 2 + 0.15 + (k + 0.5) * sw, 0.04, 0.12, sw - 0.05), k % 2 ? red : white); // franjas traseras
  // ruedas: un eje adelante y dos atrás
  for (const x of [fx - 1.35, -1.75, -3.05]) for (const s of [-1, 1]) {
    b.addGeometry(PRIM.cyl12, M(x, 0.52, s * (W / 2 - 0.2), 1.04, 0.38, 1.04, 0, Math.PI / 2), '#171717');
    b.addGeometry(PRIM.cyl8, M(x, 0.52, s * (W / 2 - 0.0), 0.5, 0.02, 0.5, 0, Math.PI / 2), '#9aa0a5');
  }
  for (const s of [-1, 1]) b.addGeometry(PRIM.box, M(-2.4, 1.0, s * (W / 2 - 0.15), 2.6, 0.08, 0.3), black); // guardafangos
  b.addGeometry(PRIM.box, M(fx - 1.35, 1.12, 0, 1.3, 0.08, W + 0.02), black);
  return b.build();
}
function beamGeo(L) {
  const x0 = L / 2 + 0.2, x1 = x0 + 24, hw = 7, y = 0.22;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([x0, y, -hw, x0, y, hw, x1, y, hw, x1, y, -hw], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.computeVertexNormals();
  return g;
}
function makeTankerMesh() {
  if (!tankerGeo) {
    tankerGeo = buildTanker();
    const fb = new Builder(), tb = new Builder();
    for (const s of [-1, 1]) {
      fb.addGeometry(PRIM.box, M(TL / 2 + 0.05, 1.05, s * (TW / 2 - 0.35), 0.06, 0.22, 0.4), '#ffffff');
      tb.addGeometry(PRIM.box, M(-TL / 2 + 0.03, 0.95, s * (TW / 2 - 0.25), 0.06, 0.22, 0.3), '#ffffff');
    }
    tankerLights = { f: fb.build(), b: tb.build() };
    tankerShadow = new THREE.PlaneGeometry(TL * 1.04, TW * 1.12);
    tankerBeam = beamGeo(TL);
  }
  const g = new THREE.Group();
  const body = new THREE.Mesh(tankerGeo, matActor);
  body.castShadow = true;
  g.add(body);
  const sh = new THREE.Mesh(tankerShadow, shadowMat);
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.16;
  g.add(sh);
  body.add(new THREE.Mesh(tankerLights.f, headMat), new THREE.Mesh(tankerLights.b, tailMat));
  const beam = new THREE.Mesh(tankerBeam, beamMat);
  beam.visible = false; beam.renderOrder = 2;
  body.add(beam);
  g.userData.body = body; g.userData.beam = beam;
  return g;
}
CAR_TYPES.cisterna = {
  L: TL, W: TW, H: 3.4, max: 27, acc: 5.5, grip: 7.5, turn: 1.35, mass: 3.4,
  circles: [-3, -1, 1, 3], snd: { p: 0.62, rough: 0.55 }, make: makeTankerMesh,
};

class FireTruck extends Vehicle {
  constructor(world, x, z, heading) {
    super(world, 'cisterna', x, z, heading);
    const body = this.mesh.userData.body, G = glow();
    // barra de luces sobre la cabina: rojo en las puntas, blanco al centro; y dos balizas atrás
    const base = new THREE.Mesh(PRIM.box, baseMat);
    base.position.set(TL / 2 - 1.2, 3.22, 0); base.scale.set(0.42, 0.1, 2.1);
    this.lamps = [];
    const lamp = (x, y, z, k) => {
      const m = new THREE.Mesh(PRIM.box, lightOff[k]); m.position.set(x, y, z); m.scale.set(0.34, 0.14, k === 'r' ? 0.62 : 0.5);
      body.add(m); this.lamps.push({ m, k });
    };
    lamp(TL / 2 - 1.2, 3.33, 0.7, 'r'); lamp(TL / 2 - 1.2, 3.33, -0.7, 'r'); lamp(TL / 2 - 1.2, 3.33, 0, 'w');
    lamp(-TL / 2 + 0.3, 3.0, 1.0, 'r'); lamp(-TL / 2 + 0.3, 3.0, -1.0, 'r');
    for (const l of this.lamps.slice(3)) l.m.scale.set(0.22, 0.22, 0.22);
    body.add(base);
    this.glowA = new THREE.Mesh(glowGeo, G.r); this.glowA.position.set(TL / 2 - 1.2, 3.5, 1.4); this.glowA.scale.setScalar(8.5);
    this.glowB = new THREE.Mesh(glowGeo, G.r); this.glowB.position.set(TL / 2 - 1.2, 3.5, -1.4); this.glowB.scale.setScalar(8.5);
    this.glowW = new THREE.Mesh(glowGeo, G.w); this.glowW.position.set(TL / 2 + 0.5, 3.5, 0); this.glowW.scale.setScalar(6);
    this.glowA.visible = this.glowB.visible = this.glowW.visible = false;
    body.add(this.glowA, this.glowB, this.glowW);
    this.driver = 'fire'; // estacionado: el tráfico no lo mueve ni lo quita
    this.fire = true;
    this.lights = false;
    this.siren = false;
  }
  flash(t) {
    if (!this.lights) {
      if (this.lampsOn) { for (const l of this.lamps) l.m.material = lightOff[l.k]; this.glowA.visible = this.glowB.visible = this.glowW.visible = false; this.lampsOn = false; }
      return;
    }
    this.lampsOn = true;
    // destellos dobles alternados: izquierda, derecha, y el blanco al medio
    const ph = (t * 7 + this.seed) % 4, a = ph < 1 || (ph >= 1.3 && ph < 1.7), bb = (ph >= 2 && ph < 3) || (ph >= 3.3 && ph < 3.7);
    const w = Math.floor(t * 11) % 3 === 0;
    const L = this.lamps;
    L[0].m.material = a ? lightOn.r : lightOff.r; L[1].m.material = bb ? lightOn.r : lightOff.r; L[2].m.material = w ? lightOn.w : lightOff.w;
    L[3].m.material = bb ? lightOn.r : lightOff.r; L[4].m.material = a ? lightOn.r : lightOff.r;
    this.glowA.visible = a; this.glowB.visible = bb; this.glowW.visible = w;
  }
  get seed() { return this._seed ?? (this._seed = Math.random() * 4); }
}

// ---------- letreros con texto (canvas) ----------
function textPlane(lines, w, h, bg, fg = '#ffffff', border = null) {
  const H = 160, W = Math.round((H * w) / h);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  if (border) { g.strokeStyle = border; g.lineWidth = 8; g.strokeRect(6, 6, W - 12, H - 12); }
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  const font = (wt, px) => `${wt} ${px}px system-ui, -apple-system, Helvetica, Arial, sans-serif`;
  lines.forEach((ln, i) => {
    let fs = ln.size; g.font = font(ln.wt || 800, fs);
    while (g.measureText(ln.t).width > W * 0.92 && fs > 10) { fs -= 2; g.font = font(ln.wt || 800, fs); }
    g.fillText(ln.t, W / 2, H * ln.y);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t }));
  m.userData.own = 'all';
  return m;
}
function disposeTree(o) {
  o.traverse((m) => {
    if (!m.userData.own) return;
    m.geometry.dispose();
    if (m.userData.own === 'all') { if (m.material.map) m.material.map.dispose(); m.material.dispose(); }
  });
}

const label = (s) => (s.k === 'cuartel' ? `Cuartel ${s.num}` : s.num ? `Compañía ${s.num}${s.pair ? ` y ${s.pair.num}` : ''}` : 'Bomberos');
const shortLabel = (s) => (s.k === 'cuartel' ? `Cuartel ${s.num}` : s.num ? `Cía. ${s.num}` : 'Bomberos');
const fullName = (s) => `${label(s)}${s.n ? ' ' + s.n : ''}${s.pair && s.pair.n ? ' · ' + s.pair.n : ''}`;

export class Fire {
  constructor(scene, world, traffic, landmarks, lowSpec) {
    this.scene = scene; this.world = world; this.traffic = traffic; this.lm = landmarks; this.lowSpec = lowSpec;
    this.stations = [];
    this.trucks = [];
    this.t = 0; this.time = 0;
    this.hud = null; this.sound = null; this.sirenNode = null;
    this.prevVehicle = null;
    this.makeButton();
    addEventListener('keydown', (e) => {
      if (e.code !== 'KeyL' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      this.toggleSiren();
    });
  }

  async load() {
    try {
      const r = await fetch('./data/fire.json');
      if (!r.ok) return;
      const d = await r.json();
      this.stations = d.stations.map((s) => ({ ...s, obj: null, slots: [] }));
    } catch (e) { console.warn('fire.json', e); return; }
    const W = this.world;
    for (const s of this.stations) {
      const f = this.frame(s);
      s.f = f;
      // los edificios genéricos que ocupaban el sitio no se dibujan, y la estación es sólida
      for (const [x, z] of s.hide || []) W.exclusions.push({ x, z, r: 3 });
      W.treeClear.push({ x: (s.c.x + s.ap.x) / 2, z: (s.c.z + s.ap.z) / 2, r: 13 });
      const C = [f.P(-FW / 2, -BD / 2), f.P(FW / 2, -BD / 2), f.P(FW / 2, BD / 2), f.P(-FW / 2, BD / 2)];
      for (let i = 0; i < 4; i++) { const a = C[i], b = C[(i + 1) % 4]; W.addSeg(W.waterSegs, a[0], a[1], b[0], b[1]); }
      // lugar en el mapa: aviso al acercarse, punto en el minimapa y en el mapa M
      const street = s.r.st ? ` en la calle ${s.r.st}` : '';
      this.lm.info.push({
        key: s.key = (s.k === 'cuartel' ? 'cuartel' : 'cia') + (s.num || ''),
        name: `Bomberos · ${fullName(s)}`,
        desc: `Estación del Cuerpo de Bomberos de Guayaquil${street}. Súbete a un camión cisterna con E y prende la sirena con L.`,
        r: 38, x: s.c.x, z: s.c.z, short: shortLabel(s), kind: 'fire',
      });
      if (s.num && !this.lm.pos[s.key]) this.lm.pos[s.key] = [s.r.x - 25, s.r.z - 25];
    }
    // ?en=bomberos: la Compañía 2 Salamandra, en el centro (o la primera de la lista)
    const main = this.stations.find((s) => s.k === 'cia' && s.num === 2) || this.stations[0];
    if (main) this.lm.pos.bomberos = [main.r.x - 25, main.r.z - 25];
    // ?en=bomberosguasmo: la estación sin número del Guasmo Sur, en la Av. 25 de Julio
    const gs = this.stations.find((s) => !s.num && s.c.z > 7000);
    if (gs) this.lm.pos.bomberosguasmo = [gs.r.x - 25, gs.r.z - 25];
  }

  // marco local de cada estación: u a lo largo de la calle, v hacia la calle desde el centro del edificio
  frame(s) {
    let fx = s.ap.x - s.c.x, fz = s.ap.z - s.c.z;
    const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l;
    const ux = -fz, uz = fx;
    return { fx, fz, ux, uz, P: (u, v) => [s.c.x + ux * u + fx * v, s.c.z + uz * u + fz * v] };
  }

  setHUD(hud, sound) { this.hud = hud; this.sound = sound; }

  makeButton() {
    const touch = document.getElementById('touch');
    if (!touch) return;
    const b = document.createElement('button');
    b.id = 'btn-siren'; b.className = 'tbtn small hidden'; b.textContent = 'Sirena';
    b.style.right = 'calc(30px + env(safe-area-inset-right))';
    b.style.bottom = 'calc(280px + env(safe-area-inset-bottom))';
    b.style.background = '#8e0f14cc';
    b.addEventListener('touchstart', (e) => { e.preventDefault(); this.toggleSiren(); }, { passive: false });
    b.addEventListener('click', () => this.toggleSiren());
    touch.appendChild(b);
    this.btn = b;
  }

  toggleSiren() {
    const v = this.player && this.player.vehicle;
    if (!v || !v.fire) return;
    v.siren = !v.siren; v.lights = v.siren;
    if (this.btn) this.btn.classList.toggle('on', v.siren);
    if (this.hud) this.hud.flash(v.siren ? 'Sirena y luces prendidas' : 'Sirena apagada');
  }

  // ---------- estación (se arma al acercarse) ----------
  buildStation(s) {
    const { fx, fz, ux, uz, P } = s.f;
    const g = new THREE.Group(), b = new Builder();
    const y = heightAt(s.c.x, s.c.z), ya = heightAt(s.ap.x, s.ap.z);
    const sa = Math.atan2(uz, ux);
    const box = (u, v, y0, lu, h, lv, col) => { const [x, z] = P(u, v); b.addGeometry(PRIM.box, M(x, y0 + h / 2, z, lu, h, lv, -sa), col); };
    const white = '#efeee7', red = '#b3201c', dark = '#7d1512', glass = '#26343f', door = '#c4c8cc', slat = '#9ea4aa', concrete = '#b7b3a8', yellow = '#e3b72f';
    const front = BD / 2;
    // azotea gris con pretil rojo alrededor
    const roof = (cu, w, top) => {
      box(cu, 0, top, w, 0.15, BD, '#a29d93');
      box(cu, front, top, w + 0.3, 0.75, 0.3, red); box(cu, -front, top, w + 0.3, 0.75, 0.3, red);
      box(cu - w / 2, 0, top, 0.3, 0.75, BD + 0.3, red); box(cu + w / 2, 0, top, 0.3, 0.75, BD + 0.3, red);
    };
    // base (cubre la pendiente) y patio de maniobras de concreto con las líneas de los dos puestos
    box(0, 0, y - 1.5, FW + 0.4, 1.7, BD + 0.4, '#9b978c');
    box(0, front + AP / 2, Math.min(y, ya) - 1.2, FW, 1.33, AP, concrete);
    const yA = Math.min(y, ya) + 0.13;
    for (const u of [-8.6, -3.5, 1.6]) box(u, front + AP / 2, yA, 0.18, 0.02, AP - 0.6, yellow);
    box(-3.5, front + AP - 0.35, yA, 10.4, 0.02, 0.22, yellow);
    // garaje de dos puertas (u de -9 a 2)
    const gu = -3.5, gw = 11, gh = 6.4;
    box(gu, 0, y + 0.2, gw, gh - 0.2, BD, white);
    box(gu, 0, y + 0.2, gw + 0.02, 0.9, BD + 0.02, red); // zócalo
    roof(gu, gw, y + gh);
    for (const du of [-6.1, -0.9]) {
      box(du, front + 0.03, y + 0.2, 4.7, 4.95, 0.12, dark); // marco
      const open = du < -3 && !this.lowSpec;
      box(du, front + 0.08, y + 0.2, 4.3, 4.6, 0.08, open ? '#1a1e22' : door);
      if (!open) for (let k = 1; k < 8; k++) box(du, front + 0.13, y + 0.2 + k * 0.58, 4.25, 0.05, 0.02, slat);
    }
    box(gu, front + 0.04, y + 5.25, gw - 0.6, 0.22, 0.1, dark);
    // oficinas de dos pisos (u de 2 a 9)
    const ou = 5.5, ow = 7, oh = 7.6;
    box(ou, 0, y + 0.2, ow, oh - 0.2, BD, white);
    box(ou, 0, y + 0.2, ow + 0.02, 0.9, BD + 0.02, red);
    roof(ou, ow, y + oh);
    box(ou, 0, y + 3.7, ow + 0.04, 0.22, BD + 0.04, red); // franja entre pisos
    for (const du of [-1.9, 1.9]) box(ou + du, front + 0.03, y + 4.6, 2.0, 1.6, 0.06, glass); // ventanas arriba
    box(ou + 1.9, front + 0.03, y + 1.4, 2.0, 1.5, 0.06, glass); // ventana abajo
    box(ou - 1.6, front + 0.03, y + 0.2, 1.5, 2.5, 0.06, '#5b3a26'); // puerta de entrada
    box(ou - 1.6, front + 0.9, y + 2.8, 2.4, 0.12, 1.8, red); // alero de la entrada
    for (const s2 of [-1, 1]) box(ou + s2 * (ow / 2 + 0.01), 0, y + 4.6, 0.06, 1.6, BD * 0.5, glass); // ventanas laterales
    // torre de secado de mangueras, atrás
    const tu = 7, tv = -front + 1.7, th = 14;
    box(tu, tv, y + 0.2, 3, th, 3, white);
    for (let k = 0; k < 3; k++) box(tu, tv, y + 3 + k * 3.6, 3.04, 0.35, 3.04, red);
    box(tu, tv, y + th + 0.2, 3.6, 0.3, 3.6, dark);
    box(tu, tv + 1.52, y + 9.5, 0.7, 1.2, 0.05, glass);
    // sirena del cuartel en la torre
    box(tu, tv, y + th + 0.5, 0.5, 0.5, 0.5, '#3a3a3a');
    // hidrante en la vereda y bolardos a los lados del patio
    box(FW / 2 - 0.6, front + AP + 0.7, ya, 0.34, 0.75, 0.34, '#d32b1e');
    box(FW / 2 - 0.6, front + AP + 0.7, ya + 0.75, 0.42, 0.1, 0.42, yellow);
    for (const u of [-FW / 2 + 0.3, FW / 2 - 0.3]) for (const v of [front + 1.5, front + 4.5, front + 7.5]) box(u, v, yA, 0.22, 0.85, 0.22, yellow);
    const mesh = new THREE.Mesh(b.build(), matActor);
    mesh.userData.own = 'geo'; mesh.castShadow = !this.lowSpec; mesh.receiveShadow = true;
    g.add(mesh);
    // letreros: BOMBEROS sobre las puertas, el nombre de la estación debajo, el número en la torre
    const face = (m, u, v, yy) => { const [x, z] = P(u, v); m.position.set(x, yy, z); m.rotation.y = Math.atan2(fx, fz); g.add(m); };
    face(textPlane([{ t: 'BOMBEROS', size: 92, y: 0.36, wt: 900 }, { t: `${label(s)}${s.n ? ' · ' + s.n : ''}`, size: 40, y: 0.78, wt: 700 }], 9.4, 1.5, red, '#ffffff'), gu, front + 0.2, y + 5.85);
    const num = s.num ? String(s.num) : 'B';
    // pintado en la azotea, para leerlo desde arriba
    // a lo largo de la fachada y derecho con el norte arriba, como lo ve la cámara
    const ua = Math.atan2(uz, ux), ry = Math.cos(ua) >= 0 ? -ua : Math.PI - ua;
    const flat = (m, u, v, yy, r) => { const [x, z] = P(u, v); m.position.set(x, yy, z); m.rotation.order = 'YXZ'; m.rotation.y = r; m.rotation.x = -Math.PI / 2; g.add(m); };
    flat(textPlane([{ t: 'BOMBEROS', size: 110, y: 0.55, wt: 900 }], 9.6, 2.6, '#a29d93', red), gu, 0.6, y + gh + 0.17, ry);
    flat(textPlane([{ t: num, size: 120, y: 0.55, wt: 900 }], 3.6, 3.6, red, '#ffffff'), ou, 1.2, y + oh + 0.17, 0);
    face(textPlane([{ t: num, size: 120, y: 0.55, wt: 900 }], 2.2, 2.2, '#ffffff', red, red), tu, tv + 1.56, y + 12.1);
    this.scene.add(g);
    s.obj = g;
    this.parkTrucks(s);
  }

  parkTrucks(s) {
    const { fx, fz, P } = s.f;
    const head = Math.atan2(fz, fx); // de trompa hacia la calle, listos para salir
    const front = BD / 2;
    for (let i = 0; i < 2; i++) {
      const prev = s.slots[i];
      if (prev && this.traffic.vehicles.includes(prev) && prev.driver === 'fire') continue;
      const [x, z] = P(i === 0 ? -0.9 : -6.1, front + TL / 2 + 0.35);
      if (this.traffic.vehicles.some((v) => Math.hypot(v.pos.x - x, v.pos.z - z) < 5)) continue;
      const t = new FireTruck(this.world, x, z, head);
      t.station = s;
      this.traffic.addVehicle(t);
      this.trucks.push(t);
      s.slots[i] = t;
    }
  }

  unbuildStation(s) {
    this.scene.remove(s.obj); disposeTree(s.obj); s.obj = null;
    for (const t of s.slots) if (t && t.driver === 'fire') this.dropTruck(t);
    s.slots = [];
  }

  dropTruck(t) {
    const i = this.trucks.indexOf(t);
    if (i >= 0) this.trucks.splice(i, 1);
    if (this.traffic.vehicles.includes(t)) this.traffic.removeVehicle(t);
  }

  // ---------- bucle ----------
  update(dt, player) {
    if (!player) return;
    this.player = player;
    this.time += dt;
    const px = player.pos.x, pz = player.pos.z, pv = player.vehicle;
    this.t -= dt;
    if (this.t <= 0) {
      this.t = 0.4;
      let next = null, nd = Infinity;
      for (const s of this.stations) {
        const d = Math.hypot(s.c.x - px, s.c.z - pz);
        if (!s.obj && d < 360 && d < nd) { next = s; nd = d; }
        else if (s.obj && d > 470) this.unbuildStation(s);
      }
      if (next) this.buildStation(next);
    }
    // al subirte a un camión
    if (pv !== this.prevVehicle) {
      const was = this.prevVehicle;
      if (was && was.fire) was.siren = false; // la sirena suena solo mientras lo manejas; las luces quedan como estaban
      if (pv && pv.fire && this.hud) this.hud.toast('<b>Camión cisterna de bomberos</b>Pesado y lento para frenar. L (o el botón Sirena) prende la sirena y las luces.', 5);
      this.prevVehicle = pv;
      if (this.btn) { this.btn.classList.toggle('hidden', !(pv && pv.fire)); this.btn.classList.toggle('on', !!(pv && pv.siren)); }
    }
    for (let i = this.trucks.length - 1; i >= 0; i--) {
      const t = this.trucks[i];
      if (!this.traffic.vehicles.includes(t)) { this.trucks.splice(i, 1); continue; } // el tráfico lo quitó (lejos y sin chofer)
      if (t.driver === 'fire' && t.absSpeed > 0.05) t.drive(dt, 0, 0, true); // estacionado: si lo empujan, frena
      t.flash(this.time);
    }
    // con la sirena, los carros de adelante frenan para dejarte pasar
    const siren = pv && pv.fire && pv.siren;
    if (siren) {
      const hx = Math.cos(pv.heading), hz = Math.sin(pv.heading);
      for (const v of this.traffic.vehicles) {
        if (v.driver !== 'ai' || !v.ai || v === pv) continue;
        const dx = v.pos.x - pv.pos.x, dz = v.pos.z - pv.pos.z, ah = dx * hx + dz * hz;
        if (ah > 4 && ah < 40 && Math.abs(dx * -hz + dz * hx) < 4.5) v.ai.speed = Math.min(v.ai.speed, 2.5);
      }
    }
    this.updateSiren(siren);
  }

  // sirena de bomberos: un lamento largo que sube y baja (distinta a la de la policía)
  updateSiren(on) {
    const s = this.sound;
    if (!s || !s.ctx) return;
    if (!this.sirenNode && on) {
      const ctx = s.ctx, o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
      o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 1900; g.gain.value = 0;
      o.connect(f); o2.connect(f); f.connect(g).connect(s.fx || s.master); o.start(); o2.start();
      this.sirenNode = { o, o2, g };
    }
    if (!this.sirenNode) return;
    const now = s.ctx.currentTime;
    this.sirenNode.g.gain.setTargetAtTime(on ? 0.07 : 0, now, 0.12);
    const fq = 560 + 620 * (0.5 - 0.5 * Math.cos(this.time * 1.25));
    this.sirenNode.o.frequency.setTargetAtTime(fq, now, 0.05);
    this.sirenNode.o2.frequency.setTargetAtTime(fq * 1.5, now, 0.05);
  }

  // camiones con la sirena prendida en el minimapa (las estaciones las dibuja el HUD como lugares)
  drawMinimap(c, x, z, S, R) {
    const ph = Math.floor(this.time * 6) % 2 === 0;
    for (const t of this.trucks) {
      if (!t.lights || t.driver === 'player') continue;
      const px = (t.pos.x - x) * S, pz = (t.pos.z - z) * S;
      if (Math.hypot(px, pz) > R * S - 4) continue;
      c.fillStyle = ph ? '#ff2b2b' : '#ffffff';
      c.beginPath(); c.arc(px, pz, 3.6, 0, Math.PI * 2); c.fill();
    }
  }
}

// icono de estación para el minimapa y el mapa M: cuadrado rojo con una B blanca
export function drawFireIcon(c, x, y, h, letter = true) {
  c.fillStyle = '#c8161d'; c.strokeStyle = '#ffffff'; c.lineWidth = 1.5;
  c.beginPath(); c.roundRect ? c.roundRect(x - h, y - h, h * 2, h * 2, 2) : c.rect(x - h, y - h, h * 2, h * 2); c.fill(); c.stroke();
  if (letter) {
    c.save(); c.fillStyle = '#ffffff'; c.font = `900 ${Math.round(h * 1.5)}px system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('B', x, y + 0.5); c.restore();
  }
}
