// Ambulancias de los hospitales y clínicas: furgonetas blancas con franjas naranja y roja, barra de luces
// y sirena. Cada hospital registra sus puestos con ambSpot() (en la entrada de emergencia) y las
// ambulancias aparecen estacionadas allí cuando te acercas. Se manejan como cualquier carro (E, F o Enter
// para subir) y con L (o el botón Sirena) prenden la sirena y las luces; los carros de adelante te abren paso.
// El modelo es de diseño propio: no usa logotipos, escudos ni la cruz roja.
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { Vehicle, CAR_TYPES, matActor } from './actors.js';
import { headMat, tailMat, beamMat } from './fx.js';
import { edgesNear, distToEdge } from './graph.js';

// ---------- puestos de ambulancias (los registran hospitals.js, kennedy.js, sur.js, ceibos.js…) ----------
// x, z: centro del carro; h: rumbo (adelante = (cos h, sin h)); name: el hospital, para el aviso al subir
export const AMB_SPOTS = [];
export function ambSpot(x, z, h, name = '') {
  if (!isFinite(x) || !isFinite(z) || !isFinite(h)) return;
  if (AMB_SPOTS.some((s) => Math.hypot(s.x - x, s.z - z) < 6)) return;
  AMB_SPOTS.push({ x, z, h, name, van: null });
}

// ---------- materiales de las luces ----------
const lightOn = { r: new THREE.MeshBasicMaterial({ color: '#ff2a2a' }), b: new THREE.MeshBasicMaterial({ color: '#3b7bff' }), w: new THREE.MeshBasicMaterial({ color: '#ffffff' }) };
const lightOff = { r: new THREE.MeshLambertMaterial({ color: '#5c1616' }), b: new THREE.MeshLambertMaterial({ color: '#1a2c55' }), w: new THREE.MeshLambertMaterial({ color: '#8d8d8d' }) };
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
    glowMats = { r: mk('255,50,40'), b: mk('70,120,255') };
  }
  return glowMats;
}
const glowGeo = (() => { const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); return g; })();
const shadowMat = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.24, depthWrite: false });

// letrero AMBULANCIA a los lados (canvas compartido por todas)
let wordMat = null, wordMatR = null;
function wordMats() {
  if (!wordMat) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 96;
    const g = c.getContext('2d');
    g.clearRect(0, 0, 512, 96);
    g.fillStyle = '#c8161d'; g.font = '900 72px system-ui, -apple-system, Helvetica, Arial, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('AMBULANCIA', 256, 52);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    wordMat = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false });
    // al revés, para leerse en el espejo del carro de adelante (en el capó)
    const c2 = document.createElement('canvas'); c2.width = 512; c2.height = 96;
    const g2 = c2.getContext('2d'); g2.translate(512, 0); g2.scale(-1, 1); g2.drawImage(c, 0, 0);
    const t2 = new THREE.CanvasTexture(c2); t2.colorSpace = THREE.SRGBColorSpace;
    wordMatR = new THREE.MeshBasicMaterial({ map: t2, transparent: true, depthWrite: false });
  }
  return [wordMat, wordMatR];
}

// ---------- la furgoneta (modelo propio: cabina adelante, caja alta atrás) ----------
const AL = 5.7, AW = 2.1;
let vanGeo = null, vanLights = null, vanShadow = null, vanBeam = null, wordGeo = null;
function buildVan() {
  const b = new Builder();
  const white = '#f4f5f2', orange = '#ef7d1a', red = '#c8161d', glass = '#1f2c38', black = '#161616', grey = '#9aa0a5', blue = '#2f5fb4';
  const L = AL, W = AW, fx = L / 2; // adelante = +x
  // chasis y defensas
  b.addGeometry(PRIM.box, M(0, 0.55, 0, L - 0.3, 0.3, W - 0.2), black);
  b.addGeometry(PRIM.box, M(fx - 0.02, 0.6, 0, 0.18, 0.36, W + 0.02), '#d9dde0');
  b.addGeometry(PRIM.box, M(-fx + 0.05, 0.6, 0, 0.16, 0.32, W + 0.02), '#3a3a3a');
  // capó y cabina
  b.addGeometry(PRIM.box, M(fx - 0.55, 1.05, 0, 1.0, 0.75, W), white);
  b.addGeometry(PRIM.box, M(fx - 1.45, 1.55, 0, 1.0, 1.75, W), white);
  b.addGeometry(PRIM.box, M(fx - 1.02, 1.95, 0, 0.12, 0.8, W - 0.18, 0, 0, -0.45), glass); // parabrisas inclinado
  // caja de atención atrás, más alta
  const bx0 = -fx + 0.1, bx1 = fx - 1.95, bc = (bx0 + bx1) / 2, bl = bx1 - bx0;
  b.addGeometry(PRIM.box, M(bc, 1.6, 0, bl, 2.2, W + 0.04), white);
  b.addGeometry(PRIM.box, M(bc, 2.73, 0, bl + 0.05, 0.08, W + 0.06), '#d9dcd8'); // techo
  for (const s of [-1, 1]) {
    b.addGeometry(PRIM.box, M(fx - 1.45, 1.95, s * (W / 2 + 0.005), 0.75, 0.55, 0.02), glass); // ventana de la cabina
    b.addGeometry(PRIM.box, M(fx - 1.9, 1.5, s * (W / 2 + 0.008), 0.03, 1.3, 0.02), '#c9ccc9'); // puerta
    // franjas: naranja ancha y roja angosta a todo lo largo
    b.addGeometry(PRIM.box, M(0.1, 1.08, s * (W / 2 + 0.03), L - 0.4, 0.26, 0.02), orange);
    b.addGeometry(PRIM.box, M(0.1, 0.9, s * (W / 2 + 0.03), L - 0.4, 0.1, 0.02), red);
    b.addGeometry(PRIM.box, M(bc, 2.5, s * (W / 2 + 0.035), bl - 0.2, 0.12, 0.02), orange);
    // estrella azul de seis brazos (atención prehospitalaria)
    for (const r of [0, Math.PI / 3, -Math.PI / 3]) b.addGeometry(PRIM.box, M(bc - 0.2, 2.05, s * (W / 2 + 0.04), 0.14, 0.62, 0.02, 0, r), blue);
    b.addGeometry(PRIM.box, M(fx - 0.25, 1.75, s * (W / 2 + 0.16), 0.08, 0.28, 0.12), black); // espejos
  }
  // puertas traseras con ventanitas y franjas
  b.addGeometry(PRIM.box, M(-fx + 0.08, 1.95, -0.45, 0.03, 0.45, 0.6), glass);
  b.addGeometry(PRIM.box, M(-fx + 0.08, 1.95, 0.45, 0.03, 0.45, 0.6), glass);
  b.addGeometry(PRIM.box, M(-fx + 0.08, 1.6, 0, 0.03, 2.1, 0.04), '#c9ccc9');
  const sw = (W - 0.2) / 6;
  for (let k = 0; k < 6; k++) b.addGeometry(PRIM.box, M(-fx + 0.07, 0.95, -W / 2 + 0.1 + (k + 0.5) * sw, 0.03, 0.22, sw - 0.03), k % 2 ? red : orange);
  b.addGeometry(PRIM.box, M(fx + 0.0, 1.0, 0, 0.04, 0.3, 1.0), '#2a2a2a'); // rejilla
  // estrella en el techo, para verla desde arriba
  for (const r of [0, Math.PI / 3, -Math.PI / 3]) b.addGeometry(PRIM.box, M(bc, 2.78, 0, 1.3, 0.02, 0.28, r), blue);
  // ruedas
  for (const x of [fx - 0.95, -fx + 1.05]) for (const s of [-1, 1]) {
    b.addGeometry(PRIM.cyl12, M(x, 0.4, s * (W / 2 - 0.15), 0.8, 0.28, 0.8, 0, Math.PI / 2), '#171717');
    b.addGeometry(PRIM.cyl8, M(x, 0.4, s * (W / 2 - 0.0), 0.4, 0.02, 0.4, 0, Math.PI / 2), grey);
  }
  return b.build();
}
function beamGeo(L) {
  const x0 = L / 2 + 0.2, x1 = x0 + 22, hw = 6.5, y = 0.22;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([x0, y, -hw, x0, y, hw, x1, y, hw, x1, y, -hw], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.computeVertexNormals();
  return g;
}
function makeVanMesh() {
  if (!vanGeo) {
    vanGeo = buildVan();
    const fb = new Builder(), tb = new Builder();
    for (const s of [-1, 1]) {
      fb.addGeometry(PRIM.box, M(AL / 2 + 0.04, 1.12, s * (AW / 2 - 0.3), 0.05, 0.2, 0.38), '#ffffff');
      tb.addGeometry(PRIM.box, M(-AL / 2 + 0.03, 1.35, s * (AW / 2 - 0.12), 0.05, 0.5, 0.16), '#ffffff');
    }
    vanLights = { f: fb.build(), b: tb.build() };
    vanShadow = new THREE.PlaneGeometry(AL * 1.04, AW * 1.12);
    vanBeam = beamGeo(AL);
    wordGeo = new THREE.PlaneGeometry(2.4, 0.45);
  }
  const g = new THREE.Group();
  const body = new THREE.Mesh(vanGeo, matActor);
  body.castShadow = true;
  g.add(body);
  const sh = new THREE.Mesh(vanShadow, shadowMat);
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.16;
  g.add(sh);
  body.add(new THREE.Mesh(vanLights.f, headMat), new THREE.Mesh(vanLights.b, tailMat));
  // AMBULANCIA a los dos lados y al revés en el capó
  const [wm, wr] = wordMats();
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(wordGeo, wm);
    m.position.set(-0.75, 1.6, s * (AW / 2 + 0.05)); m.rotation.y = s > 0 ? 0 : Math.PI;
    body.add(m);
  }
  const hood = new THREE.Mesh(wordGeo, wr);
  hood.scale.set(0.62, 0.7, 1); hood.position.set(AL / 2 - 0.55, 1.44, 0); hood.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
  body.add(hood);
  const beam = new THREE.Mesh(vanBeam, beamMat);
  beam.visible = false; beam.renderOrder = 2;
  body.add(beam);
  g.userData.body = body; g.userData.beam = beam;
  return g;
}
CAR_TYPES.ambulancia = {
  L: AL, W: AW, H: 2.85, max: 37, acc: 10, grip: 8.5, turn: 1.9, mass: 1.9,
  circles: [-1.7, 0, 1.7], snd: { p: 0.85, rough: 0.35 }, make: makeVanMesh,
};

class Ambulance extends Vehicle {
  constructor(world, x, z, heading) {
    super(world, 'ambulancia', x, z, heading);
    const body = this.mesh.userData.body, G = glow();
    // barra de luces sobre la cabina (rojo, blanco, azul) y balizas en las esquinas de la caja
    this.lamps = [];
    const lamp = (x, y, z, k, sx = 0.3, sy = 0.14, sz = 0.42) => {
      const m = new THREE.Mesh(PRIM.box, lightOff[k]); m.position.set(x, y, z); m.scale.set(sx, sy, sz);
      body.add(m); this.lamps.push({ m, k });
    };
    const bx = AL / 2 - 1.55;
    lamp(bx, 2.52, 0.62, 'r'); lamp(bx, 2.52, -0.62, 'b'); lamp(bx, 2.52, 0, 'w', 0.3, 0.14, 0.3);
    lamp(-AL / 2 + 0.25, 2.62, AW / 2 - 0.15, 'r', 0.2, 0.2, 0.2); lamp(-AL / 2 + 0.25, 2.62, -AW / 2 + 0.15, 'b', 0.2, 0.2, 0.2);
    lamp(AL / 2 - 1.98, 2.62, AW / 2 - 0.15, 'r', 0.2, 0.2, 0.2); lamp(AL / 2 - 1.98, 2.62, -AW / 2 + 0.15, 'b', 0.2, 0.2, 0.2);
    const base = new THREE.Mesh(PRIM.box, new THREE.MeshLambertMaterial({ color: '#1e1e1e' }));
    base.position.set(bx, 2.43, 0); base.scale.set(0.38, 0.06, 1.7);
    body.add(base);
    this.glowA = new THREE.Mesh(glowGeo, G.r); this.glowA.position.set(bx, 2.75, 1.2); this.glowA.scale.setScalar(7.5);
    this.glowB = new THREE.Mesh(glowGeo, G.b); this.glowB.position.set(bx, 2.75, -1.2); this.glowB.scale.setScalar(7.5);
    this.glowA.visible = this.glowB.visible = false;
    body.add(this.glowA, this.glowB);
    this.driver = 'amb'; // estacionada: el tráfico no la mueve ni la quita
    this.amb = true;
    this.lights = false;
    this.siren = false;
    this.seed = Math.random() * 4;
  }
  flash(t) {
    if (!this.lights) {
      if (this.lampsOn) { for (const l of this.lamps) l.m.material = lightOff[l.k]; this.glowA.visible = this.glowB.visible = false; this.lampsOn = false; }
      return;
    }
    this.lampsOn = true;
    // rojo y azul alternados, con destellos dobles rápidos; el blanco parpadea al medio
    const ph = (t * 8 + this.seed) % 2, a = ph < 0.35 || (ph >= 0.5 && ph < 0.85), bb = (ph >= 1 && ph < 1.35) || (ph >= 1.5 && ph < 1.85);
    const w = Math.floor(t * 13) % 4 === 0;
    for (const l of this.lamps) l.m.material = (l.k === 'r' ? a : l.k === 'b' ? bb : w) ? lightOn[l.k] : lightOff[l.k];
    this.glowA.visible = a; this.glowB.visible = bb;
  }
}

export class Ambulances {
  constructor(scene, world, traffic, landmarks) {
    this.scene = scene; this.world = world; this.traffic = traffic; this.lm = landmarks;
    this.vans = [];
    this.spots = AMB_SPOTS; // para las pruebas
    this.t = 0; this.time = 0;
    this.hud = null; this.sound = null; this.sirenNode = null;
    this.prevVehicle = null; this.player = null;
    this.makeButton();
    addEventListener('keydown', (e) => {
      if (e.code !== 'KeyL' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      this.toggleSiren();
    });
    // ?en=ambulancia: junto a la del Luis Vernaza (o la primera que haya)
    const first = AMB_SPOTS.find((s) => /Vernaza/.test(s.name)) || AMB_SPOTS[0];
    if (first && landmarks && !landmarks.pos.ambulancia) {
      const fx = Math.cos(first.h), fz = Math.sin(first.h);
      landmarks.pos.ambulancia = [first.x + fz * 3.6, first.z - fx * 3.6];
    }
  }

  setHUD(hud, sound) { this.hud = hud; this.sound = sound; }

  makeButton() {
    const touch = document.getElementById('touch');
    if (!touch) return;
    const b = document.createElement('button');
    b.id = 'btn-amb'; b.className = 'tbtn small hidden'; b.textContent = 'Sirena';
    b.style.right = 'calc(30px + env(safe-area-inset-right))';
    b.style.bottom = 'calc(280px + env(safe-area-inset-bottom))';
    b.style.background = '#c2570fcc';
    b.addEventListener('touchstart', (e) => { e.preventDefault(); this.toggleSiren(); }, { passive: false });
    b.addEventListener('click', () => this.toggleSiren());
    touch.appendChild(b);
    this.btn = b;
  }

  toggleSiren() {
    const v = this.player && this.player.vehicle;
    if (!v || !v.amb) return;
    v.siren = !v.siren; v.lights = v.siren;
    if (this.btn) this.btn.classList.toggle('on', v.siren);
    if (this.hud) this.hud.flash(v.siren ? 'Sirena y luces prendidas' : 'Sirena apagada');
  }

  // el puesto se acomoda una vez, cuando ya están cargadas las calles: fuera de los edificios y, si se puede,
  // fuera de la calzada (se corre hasta 3 m de lado). Si no cabe en ninguna parte, ese puesto no se usa.
  fit(s) {
    if (s.fit) return s.ok;
    const W = this.world, fx = Math.cos(s.h), fz = Math.sin(s.h), px = -fz, pz = fx;
    const edges = edgesNear(s.x, s.z, 50);
    s.tries = (s.tries || 0) + 1;
    if (!edges.length && s.tries < 3) return false; // todavía no llegan las calles de ese pedazo
    const gap = (x, z) => { let g = Infinity; for (const e of edges) g = Math.min(g, distToEdge(e, x, z).d - (e.w || 6) / 2); return g; };
    let best = null;
    for (const [o, q] of [[0, 0], [1.2, 0], [-1.2, 0], [2.4, 0], [-2.4, 0], [3.4, 0], [-3.4, 0], [0, 3], [0, -3], [4.6, 0], [-4.6, 0], [2.4, 3], [-2.4, 3], [2.4, -3], [-2.4, -3], [6, 0], [-6, 0]]) {
      const x = s.x + px * o + fx * q, z = s.z + pz * o + fz * q;
      let free = true, g = Infinity;
      for (const a of [-2.7, 0, 2.7]) for (const b of [-0.9, 0.9]) {
        const qx = x + fx * a + px * b, qz = z + fz * a + pz * b;
        if (W.blocked && W.blocked(qx, qz)) free = false;
        g = Math.min(g, gap(qx, qz));
      }
      if (!free) continue;
      const score = (g >= 0.2 ? 0 : 10 - Math.max(-10, g)) + Math.hypot(o, q) * 0.5;
      if (!best || score < best.score) best = { score, x, z };
    }
    s.fit = true; s.ok = !!best;
    if (best) { s.x = best.x; s.z = best.z; }
    return s.ok;
  }

  park(s) {
    const prev = s.van;
    if (prev && this.traffic.vehicles.includes(prev) && prev.driver === 'amb') return false;
    if (!this.fit(s)) return false;
    if (this.traffic.vehicles.some((v) => Math.hypot(v.pos.x - s.x, v.pos.z - s.z) < 4.5)) { s.wait = this.time + 3; return false; }
    const v = new Ambulance(this.world, s.x, s.z, s.h);
    v.spot = s;
    this.traffic.addVehicle(v);
    this.vans.push(v);
    s.van = v;
    return true;
  }
  drop(s) {
    const v = s.van;
    s.van = null;
    if (!v || v.driver !== 'amb') return; // la que te llevaste sigue siendo tuya
    const i = this.vans.indexOf(v);
    if (i >= 0) this.vans.splice(i, 1);
    if (this.traffic.vehicles.includes(v)) this.traffic.removeVehicle(v);
  }

  update(dt, player) {
    if (!player) return;
    this.player = player;
    this.time += dt;
    const px = player.pos.x, pz = player.pos.z, pv = player.vehicle;
    // los puestos se revisan con el reloj de verdad: en un teléfono lento el juego avanza a pasos cortos
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
    this.t -= dt;
    if (this.t <= 0 || now - (this.lastCheck || 0) > 0.3) {
      this.t = 0.3; this.lastCheck = now;
      // aparecen al acercarte (una por vuelta) y se van al alejarte, si nadie las movió. Un puesto que no
      // cabe o que está ocupado por otro carro no frena a los demás: se prueba el siguiente más cercano.
      const want = [];
      for (const s of AMB_SPOTS) {
        const d = Math.hypot(s.x - px, s.z - pz);
        const here = s.van && this.traffic.vehicles.includes(s.van) && s.van.driver === 'amb';
        if (!here && d < 260 && !(s.fit && !s.ok) && !((s.wait || 0) > this.time)) want.push([d, s]);
        else if (s.van && d > 380) this.drop(s);
      }
      want.sort((a, b) => a[0] - b[0]);
      this.dbg = { want: want.length, ticks: ((this.dbg && this.dbg.ticks) || 0) + 1 };
      for (let i = 0; i < Math.min(3, want.length); i++) if (this.park(want[i][1])) break;
    }
    if (pv !== this.prevVehicle) {
      const was = this.prevVehicle;
      if (was && was.amb) was.siren = false; // la sirena suena solo mientras la manejas; las luces quedan como estaban
      if (pv && pv.amb && this.hud) this.hud.toast(`<b>Ambulancia${pv.spot && pv.spot.name ? ' · ' + pv.spot.name : ''}</b>Ágil y rápida. L (o el botón Sirena) prende la sirena y las luces, y los carros te abren paso.`, 5);
      this.prevVehicle = pv;
      if (this.btn) { this.btn.classList.toggle('hidden', !(pv && pv.amb)); this.btn.classList.toggle('on', !!(pv && pv.siren)); }
    }
    for (let i = this.vans.length - 1; i >= 0; i--) {
      const v = this.vans[i];
      if (!this.traffic.vehicles.includes(v)) { this.vans.splice(i, 1); if (v.spot && v.spot.van === v) v.spot.van = null; continue; }
      if (v.driver === 'amb' && v.absSpeed > 0.05) v.drive(dt, 0, 0, true); // estacionada: si la empujan, frena
      // si la dejaste lejos de su hospital, el puesto queda libre para otra
      if (v.spot && v.spot.van === v && v.driver !== 'amb' && Math.hypot(v.pos.x - v.spot.x, v.pos.z - v.spot.z) > 30) v.spot.van = null;
      v.flash(this.time);
    }
    const siren = pv && pv.amb && pv.siren;
    if (siren) {
      const hx = Math.cos(pv.heading), hz = Math.sin(pv.heading);
      for (const v of this.traffic.vehicles) {
        if (v.driver !== 'ai' || !v.ai || v === pv) continue;
        const dx = v.pos.x - pv.pos.x, dz = v.pos.z - pv.pos.z, ah = dx * hx + dz * hz;
        if (ah > 4 && ah < 45 && Math.abs(dx * -hz + dz * hx) < 4.5) v.ai.speed = Math.min(v.ai.speed, 2.5);
      }
    }
    this.updateSiren(siren);
  }

  // sirena de ambulancia: dos tonos rápidos que se alternan (distinta a la de bomberos y a la de la policía)
  updateSiren(on) {
    const s = this.sound;
    if (!s || !s.ctx) return;
    if (!this.sirenNode && on) {
      const ctx = s.ctx, o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
      o.type = 'square'; o2.type = 'triangle'; f.type = 'lowpass'; f.frequency.value = 2400; g.gain.value = 0;
      o.connect(f); o2.connect(f); f.connect(g).connect(s.fx || s.master); o.start(); o2.start();
      this.sirenNode = { o, o2, g };
    }
    if (!this.sirenNode) return;
    const now = s.ctx.currentTime;
    this.sirenNode.g.gain.setTargetAtTime(on ? 0.05 : 0, now, 0.1);
    const hi = Math.floor(this.time * 2.6) % 2 === 0, fq = hi ? 960 : 770;
    this.sirenNode.o.frequency.setTargetAtTime(fq, now, 0.012);
    this.sirenNode.o2.frequency.setTargetAtTime(fq * 2, now, 0.012);
  }

  // ambulancias con las luces prendidas en el minimapa
  drawMinimap(c, x, z, S, R) {
    const ph = Math.floor(this.time * 6) % 2 === 0;
    for (const v of this.vans) {
      if (!v.lights || v.driver === 'player') continue;
      const px = (v.pos.x - x) * S, pz = (v.pos.z - z) * S;
      if (Math.hypot(px, pz) > R * S - 4) continue;
      c.fillStyle = ph ? '#ff7a1a' : '#ffffff';
      c.beginPath(); c.arc(px, pz, 3.4, 0, Math.PI * 2); c.fill();
    }
  }
}
