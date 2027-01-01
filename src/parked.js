// Carros parqueados de verdad: los de los parqueaderos de los centros comerciales, Sauces 9, los colegios, las
// urbanizaciones y las entradas de las casas. Antes eran dos cajas pegadas al decorado; ahora cada puesto con carro
// se anota aquí (parkSlot) y se dibuja con la carrocería de un modelo de verdad.
//
// Tres distancias, para que el teléfono no sufra:
// - cerca (R.real): el carro es un vehículo del tráfico (actors.js): se sube con E, se maneja, se choca y se abolla.
//   Los que están a menos de R.touch del jugador siempre lo son, para que nadie atraviese un carro de mentira;
//   más allá, solo los cap más cercanos.
// - a media distancia (R.mid): la carrocería liviana del mismo modelo y color, todas juntas (una malla por
//   combinación de modelo y color, con instancias).
// - lejos (R.far): una caja con la forma del carro, como antes, toda la ciudad en una sola malla.
// Si te llevas un carro, su puesto queda vacío hasta que te alejas bastante; entonces vuelve a llenarse.
import * as THREE from 'three';
import { heightAt } from './terrain.js';
import { groundY, pisoListo } from './suelo.js';
import { CAR_TYPES } from './actors.js';
import { parkedTypes, parkedBodyGeo } from './carmodels.js';
import { matCar } from './carpaint.js';
import { Builder, PRIM, M } from './geom.js';
import './propcars.js'; // registra los tipos de circo, chocones, motos, mixers y volquetas
import './trailer.js'; // registra los tráileres parqueados (rig_p*)
import './busurbano.js'; // registra el bus urbano y el articulado de la Metrovía
import './cnelpoer.js'; // registra la camioneta de CNEL EP
import './expreso.js'; // registra el expreso escolar

// ---------- los puestos, anotados por el decorado ----------
const CELL = 48;
const cells = new Map();
let nSlots = 0;
const cellKey = (cx, cz) => cx * 100003 + cz;
const hash = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };

// el tamaño de cada clase de puesto (medio largo, medio ancho): los carros de siempre, los patrulleros del
// cuartel, las camionetas militares de las cárceles y los camiones con cajón de los mercados y las bodegas
// (y, en los que tienen remolque o cuerpo trasero, cuánto se corre el centro hacia atrás desde el punto anotado)
const SIZE = {
  car: [2.25, 0.975], pol: [2.35, 0.98], mil_poer: [2.75, 1.0], blanca: [2.72, 1.0], cnel: [2.75, 1.0], expreso: [2.45, 0.95], camion: [4.8, 1.3], bus: [6.55, 1.3],
  // los tráileres del puerto (el punto es el cabezal; el contenedor va detrás), el articulado de la Metrovía
  rig_box: [9.12, 1.3, -5.1], rig_flat: [9.12, 1.3, -5.1], rig_van: [8.5, 1.3, -5.3], rig_box20: [4.95, 1.3, -1.75],
  metro: [7.3, 1.33, -3.11],
  // el circo, los carros chocones, las motos de los cangrejales, los mixers de Holcim y las volquetas de las canteras
  circo_semi: [6.5, 1.3], circo_casa: [4.0, 1.25], chocon: [1.15, 0.8], moto: [1.0, 0.4], mixer: [6.2, 1.25], volqueta: [3.9, 1.6],
};
// un carro parqueado en (x, z) mirando hacia a (adelante = (cos a, sin a)); show: solo se ve (vitrinas, detrás de vidrio);
// type: qué vehículo es (sin type, un carro de la calle; 'pol' un patrullero, 'mil_poer', 'camion', 'bus', 'blanca' una
// camioneta blanca de empresa, 'cnel' la de las unidades operativas de CNEL EP, 'expreso' la furgoneta amarilla de las escuelas)
export function parkSlot(x, z, a, opt = {}) {
  if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(a)) return null;
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), [hl, hw, off = 0] = SIZE[opt.type] || SIZE.car;
  const ox = Math.cos(a) * off, oz = Math.sin(a) * off, same = Math.min(2.3, hw * 2.2);
  // el mismo puesto se vuelve a anotar cuando el decorado se arma otra vez; y dos carros encimados no caben
  // (antes, las cajas podían cruzarse; dos carros de verdad encimados se empujarían al aparecer)
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const c = cells.get(cellKey(cx + i, cz + j));
    if (c) for (const s of c) if (Math.abs(s.x - x) < 2.3 && Math.abs(s.z - z) < 2.3 && Math.hypot(s.x - x, s.z - z) < Math.min(same, s.hw * 2.2)) { if (opt.owner) own(opt.owner, s); return s; }
  }
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const c = cells.get(cellKey(cx + i, cz + j));
    if (c) for (const s of c) if (Math.abs(s.x - x) < 22 && Math.abs(s.z - z) < 22 && overlap(x + ox, z + oz, a, hl, hw, s.x + s.ox, s.z + s.oz, s.a, s.hl, s.hw)) return null;
  }
  const s = { x, z, a, hl, hw, ox, oz, type: opt.type || null, h: hash(x, z), y: null, show: !!opt.show, st: 0, v: null, owned: false, live: 0 };
  const k = cellKey(cx, cz);
  let c = cells.get(k);
  if (!c) cells.set(k, (c = []));
  c.push(s);
  nSlots++;
  if (opt.owner) own(opt.owner, s);
  return s;
}
// El puesto existe mientras exista el decorado que lo anotó: el Builder (geom.js) avisa cuando arma su geometría y
// la geometría avisa cuando se libera (el lugar se desarma al alejarse). Sin decorado, no hay carro ni dibujo.
function own(b, s) {
  if (!b._park) { const antes = b._onBuild; b._park = new Set(); b._onBuild = antes ? function (g) { antes.call(this, g); onBuilt.call(this, g); } : onBuilt; }
  b._park.add(s);
  s.owned = true;
}
function onBuilt(g) {
  const set = this._park;
  for (const s of set) s.live++;
  g.addEventListener('dispose', () => { for (const s of set) s.live = Math.max(0, s.live - 1); });
}
const alive = (s) => !s.owned || s.live > 0;
// lo que antes era el carro de mentira en el decorado: ahora el tope de concreto detrás del puesto, y el puesto
// anotado con su carro de verdad. y es la base del decorado en ese punto (0 si el lugar sube su malla después).
export function parkStall(b, x, y, z, a) {
  const slot = parkSlot(x, z, a, { owner: b });
  if (!slot) return null; // ahí no cabe: se cruzaría con otro carro
  const c = Math.cos(a), s = Math.sin(a);
  b.addGeometry(PRIM.box, M(x - c * 2.55, y + 0.06, z - s * 2.55, 0.22, 0.12, 1.5, -a), '#c9c5ba');
  return slot;
}
// ¿se cruzan dos vehículos parqueados? (rectángulos de su tamaño, por ejes separadores)
function overlap(x1, z1, a1, l1, w1, x2, z2, a2, l2, w2) {
  const dx = x2 - x1, dz = z2 - z1;
  const ax = [Math.cos(a1), Math.sin(a1), -Math.sin(a1), Math.cos(a1), Math.cos(a2), Math.sin(a2), -Math.sin(a2), Math.cos(a2)];
  for (let k = 0; k < 8; k += 2) {
    const ux = ax[k], uz = ax[k + 1];
    const r1 = l1 * Math.abs(ax[0] * ux + ax[1] * uz) + w1 * Math.abs(ax[2] * ux + ax[3] * uz);
    const r2 = l2 * Math.abs(ax[4] * ux + ax[5] * uz) + w2 * Math.abs(ax[6] * ux + ax[7] * uz);
    if (Math.abs(dx * ux + dz * uz) > r1 + r2) return false;
  }
  return true;
}
// puestos dentro de r de (x, z)
function slotsNear(x, z, r, out, keepD = false) {
  out.length = 0;
  const c0 = Math.floor((x - r) / CELL), c1 = Math.floor((x + r) / CELL), d0 = Math.floor((z - r) / CELL), d1 = Math.floor((z + r) / CELL);
  for (let i = c0; i <= c1; i++) for (let j = d0; j <= d1; j++) {
    const c = cells.get(cellKey(i, j));
    if (!c) continue;
    for (const s of c) { const d = Math.hypot(s.x - x, s.z - z); if (d < r) { if (!keepD) s.d = d; out.push(s); } }
  }
  return out;
}

// los puestos anotados cerca de (x, z), para las pruebas
export const slotsAround = (x, z, r) => slotsNear(x, z, r, [], true);

const AVAIL = 0, REAL = 1, GONE = 2;
const POL = ['pol_sportage', 'pol_cerato', 'pol_tasman', 'pol_z9'];
const CAMION = [0, 1, 2, 3, 4, 5].map((i) => 'camion_p' + i); // trailer.js: el camión con cajón, cada uno con su pinta fija
const GROUPS = new Map();
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
const shadowMat = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.22, depthWrite: false });
const boxMat = new THREE.MeshLambertMaterial({ vertexColors: true });
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _c = new THREE.Color();

// una malla con instancias que crece cuando hace falta
class Pool {
  constructor(scene, geo, mat, shadow) { this.scene = scene; this.geo = geo; this.mat = mat; this.shadow = shadow; this.mesh = null; this.cap = 0; this.n = 0; }
  begin() { this.n = 0; }
  ensure(n) {
    if (n <= this.cap) return;
    const cap = Math.max(16, Math.ceil(n * 1.5));
    const old = this.mesh;
    const m = new THREE.InstancedMesh(this.geo, this.mat, cap);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false; // las instancias se mueven por toda la ciudad
    m.castShadow = this.shadow; m.receiveShadow = false;
    m.count = 0;
    m.userData.parked = true; m.userData.recibeFaros = true; // look.js
    if (old) {
      m.instanceMatrix.array.set(old.instanceMatrix.array.subarray(0, Math.min(old.instanceMatrix.array.length, m.instanceMatrix.array.length)));
      this.scene.remove(old); old.dispose();
    }
    this.mesh = m; this.cap = cap;
    this.scene.add(m);
  }
  push(mat, col) {
    this.ensure(this.n + 1);
    this.mesh.setMatrixAt(this.n, mat);
    if (col) this.mesh.setColorAt(this.n, col);
    this.n++;
  }
  end() {
    if (!this.mesh) return;
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

export class Parked {
  constructor(scene, world, traffic, { lowSpec, Vehicle }) {
    this.scene = scene; this.world = world; this.traffic = traffic; this.Vehicle = Vehicle; this.lowSpec = lowSpec;
    this.R = lowSpec
      ? { touch: 9, real: 42, cap: 8, mid: 105, midCap: 140, far: 250, rearm: 330 }
      : { touch: 10, real: 58, cap: 16, mid: 175, midCap: 420, far: 330, rearm: 420 };
    this.types = parkedTypes(lowSpec ? 10 : 18);
    this.models = new Map(); // Pool por tipo (modelo y color), armado la primera vez que se necesita
    this.t = 0;
    this.near = [];
    this.lastBuild = 0;
    // la caja de lejos: carrocería clara (se tiñe con el color de cada carro) y cabina oscura
    const b = new Builder();
    b.addGeometry(PRIM.box, M(0, 0.25 + 0.375, 0, 4.3, 0.75, 1.8), '#ffffff');
    b.addGeometry(PRIM.box, M(-0.3, 1.0 + 0.275, 0, 2.3, 0.55, 1.6), '#3a4048');
    this.boxes = new Pool(scene, b.build(), boxMat, false);
    // la de los buses: un solo cuerpo alto con su franja de ventanas (con la de carro parecían autos gigantes)
    const bb = new Builder();
    bb.addGeometry(PRIM.box, M(0, 0.12 + 0.65, 0, 4.3, 1.3, 1.8), '#ffffff');
    bb.addGeometry(PRIM.box, M(0.05, 0.92, 0, 4.02, 0.42, 1.83), '#2a333d');
    this.busBoxes = new Pool(scene, bb.build(), boxMat, false);
    const sg = new THREE.PlaneGeometry(1, 1);
    sg.rotateX(-Math.PI / 2);
    this.shadows = new Pool(scene, sg, shadowMat, false);
    this.stats = { slots: 0, real: 0, mid: 0, box: 0, spawned: 0, taken: 0 };
    this.reals = new Set(); // puestos con vehículo de verdad
    this.gone = new Set(); // puestos vacíos porque te llevaste el carro
  }
  get slotCount() { return nSlots; }

  typeOf(s) {
    const pick = (arr) => arr[Math.floor(s.h * arr.length) % arr.length];
    if (!s.type) return pick(this.types);
    if (s.type === 'pol') return pick(POL);
    if (s.type === 'camion') return pick(CAMION) in CAR_TYPES ? pick(CAMION) : 'camion';
    if (s.type === 'bus') return 'bus_urbano'; // busurbano.js
    // las demás clases: los tipos de vehículo que dicen pertenecer a ella (group), cada puesto con el suyo
    let g = GROUPS.get(s.type);
    if (!g || !g.length) GROUPS.set(s.type, (g = Object.keys(CAR_TYPES).filter((k) => CAR_TYPES[k].group === s.type)));
    return g.length ? pick(g) : s.type;
  }
  // el puesto de una clase (type empieza con pre) más cercano a (x, z), para las pruebas
  findType(pre, x, z, r) {
    let best = null, bd = Infinity;
    for (const s of slotsNear(x, z, r, [], true)) if (s.type && s.type.startsWith(pre)) { const d = Math.hypot(s.x - x, s.z - z); if (d < bd) { bd = d; best = s; } }
    return best && { x: best.x, z: best.z, a: best.a, st: best.st, live: best.live, owned: best.owned, blk: best.blk, type: this.typeOf(best) };
  }
  // sobre la calle dibujada, apenas se sabe dónde está (suelo.js); mientras tanto, el terreno
  ground(s) {
    if (s.y === null) s.y = heightAt(s.x, s.z);
    if (!s.piso && pisoListo(s.x, s.z)) { const h = s.y; s.y = Math.max(h, groundY(s.x, s.z)); s.piso = true; s.sube = s.y - h; }
    return s.y;
  }
  // ¿el puesto quedó dentro de un edificio o en el agua? (se revisa una vez, cuando ya está cargado ese pedazo)
  solid(s) {
    if (s.blk === undefined) {
      const w = this.world, C = w.C;
      const ch = w.chunks && C && w.chunks.get(`${Math.floor(s.x / C)}_${Math.floor(s.z / C)}`);
      if (!ch || !ch.solid) return false;
      s.blk = !!w.blocked(s.x, s.z, 0.3);
    }
    return s.blk;
  }

  // pasa el puesto a vehículo de verdad
  spawn(s) {
    const tr = this.traffic;
    const tp = this.typeOf(s);
    if (CAR_TYPES[tp].espera && CAR_TYPES[tp].espera()) return false; // el modelo del bus todavía se está bajando
    // no encima de otro carro (el tuyo, uno que dejaste ahí, uno del tráfico)
    if (s.d < 2.5 || this.solid(s)) return false; // el jugador está parado justo ahí, o el puesto quedó dentro de un edificio
    for (const v of tr.vehicles) if (!v.parkSlot && Math.abs(v.pos.x - s.x) < 4 && Math.abs(v.pos.z - s.z) < 4 && Math.hypot(v.pos.x - s.x, v.pos.z - s.z) < 2.6) return false;
    const v = new this.Vehicle(this.world, tp, s.x, s.z, s.a);
    v.parkSlot = s;
    tr.addVehicle(v);
    s.v = v; s.st = REAL;
    this.reals.add(s);
    this.stats.spawned++;
    return true;
  }
  // ¿sigue quieto en su puesto, sin que nadie lo toque?
  intact(s) {
    const v = s.v;
    return v && v.driver === null && !(v.damage > 0.004) && !v.fire && !v.dead &&
      Math.hypot(v.pos.x - s.x, v.pos.z - s.z) < 1.2 && Math.abs(angDiff(v.heading, s.a)) < 0.35;
  }
  release(s, gone) {
    const v = s.v;
    if (v) v.parkSlot = null;
    s.v = null; s.st = gone ? GONE : AVAIL;
    this.reals.delete(s);
    if (gone) { this.gone.add(s); this.stats.taken++; }
  }

  // para revisar desde la consola: window.__gye.parked.debug()
  debug(r = 60) {
    const near = slotsNear(this.px || 0, this.pz || 0, r, [], true).map((s) => ({ st: s.st, live: s.live, owned: s.owned, blk: s.blk, show: s.show, d: Math.round(Math.hypot(s.x - this.px, s.z - this.pz)) }));
    return { px: this.px, pz: this.pz, refreshes: this.nRefresh, reals: this.reals.size, gone: this.gone.size, near: near.slice(0, 40) };
  }
  update(dt, player) {
    if (!nSlots) return;
    const px = player.pos.x, pz = player.pos.z, R = this.R;
    // cada cuadro: los que están junto al jugador (o a su carro) son de verdad, para que se puedan chocar y tomar
    const tmp = slotsNear(px, pz, R.touch, this._touch || (this._touch = []));
    let changed = false;
    for (const s of tmp) if (s.st === AVAIL && !s.show && alive(s) && this.spawn(s)) changed = true;
    this.t -= dt;
    if (this.t > 0 && !changed) return;
    this.t = 0.3;
    this.refresh(px, pz);
  }

  refresh(px, pz) {
    const R = this.R, tr = this.traffic;
    // los de verdad y los vacíos, estén donde estén (también si llegaste de un salto, en taxi o en metro)
    this.px = px; this.pz = pz; this.nRefresh = (this.nRefresh || 0) + 1;
    for (const s of this.reals) {
      // el tráfico lo quitó por lejano (llegaste de un salto): el puesto vuelve a estar libre
      if (!tr.vehicles.includes(s.v)) { this.release(s, false); continue; }
      if (!this.intact(s)) { this.release(s, true); continue; } // te lo llevaste, lo chocaron o lo movieron
      if (Math.hypot(s.x - px, s.z - pz) > R.real + 12) { const v = s.v; this.release(s, false); tr.removeVehicle(v); }
    }
    for (const s of this.gone) if (Math.hypot(s.x - px, s.z - pz) > R.rearm) { s.st = AVAIL; this.gone.delete(s); } // lejos: vuelve a llenarse
    const all = slotsNear(px, pz, R.far + 10, this.near);
    all.sort((a, b) => a.d - b.d);
    // los de verdad: todos los muy cercanos y los cap más cercanos dentro de R.real; los demás vuelven a ser dibujo
    let want = 0;
    for (const s of all) {
      if (s.d > R.real) break;
      if (s.show) continue;
      if (s.st === REAL) want++;
      else if (s.st === AVAIL && alive(s) && (s.d < R.touch || want < R.cap) && this.spawn(s)) want++;
    }
    // devolver al dibujo los de verdad que sobran (quietos y lejos)
    let k = 0;
    for (const s of all) {
      if (s.st !== REAL) continue;
      k++;
      if (k > R.cap && s.d > R.touch + 6) {
        const v = s.v;
        this.release(s, false);
        tr.removeVehicle(v);
      }
    }
    // otros carros (el tuyo, uno robado que dejaste en el parqueo) tapan su puesto: ahí no se dibuja nada
    const blocked = this._blk || (this._blk = new Set());
    blocked.clear();
    const tmp = this._tmp || (this._tmp = []);
    for (const v of tr.vehicles) {
      if (v.parkSlot || Math.abs(v.pos.x - px) > R.far + 10 || Math.abs(v.pos.z - pz) > R.far + 10) continue;
      for (const s of slotsNear(v.pos.x, v.pos.z, 2.6, tmp, true)) blocked.add(s);
    }
    // dibujo: carrocería del modelo a media distancia, caja más lejos
    for (const p of this.models.values()) if (p) p.begin();
    this.boxes.begin(); this.busBoxes.begin(); this.shadows.begin();
    let mid = 0, built = 0;
    const st = this.stats;
    st.real = 0; st.mid = 0; st.box = 0;
    for (const s of all) {
      if (s.d > R.far) break;
      if (s.st === REAL) { st.real++; continue; }
      if (s.st === GONE || blocked.has(s) || !alive(s) || this.solid(s)) continue;
      const tp = this.typeOf(s), t = CAR_TYPES[tp];
      if (!t) continue;
      const y = this.ground(s);
      _q.setFromAxisAngle(_up, -s.a);
      let pool = null;
      if (s.d < R.mid && mid < R.midCap) {
        pool = this.models.get(tp);
        // la carrocería de cada combinación se arma la primera vez (una o dos por vuelta, para no trabar el cuadro);
        // los camiones traen su propia malla liviana (parkGeo); un tipo sin carrocería se queda en caja
        if (pool === undefined && built < 2) {
          const gm = t.parkGeo ? t.parkGeo() : t.model ? [parkedBodyGeo(tp), matCar] : null;
          const espera = !gm && (t.lejos || gm === undefined); // los buses, la de CNEL y el expreso bajan su modelo: mientras tanto, la caja
          if (!espera) {
            built++;
            pool = gm ? new Pool(this.scene, gm[0], gm[1], !this.lowSpec) : null;
            this.models.set(tp, pool);
          }
        }
      }
      // los de remolque o cuerpo trasero: la sombra y la caja cubren todo el largo (pl), corridas hacia atrás (po)
      const PL = t.pl || t.L, PO = t.po || 0, sx = s.x + Math.cos(s.a) * PO, sz = s.z + Math.sin(s.a) * PO;
      if (pool) {
        _m.compose(_p.set(s.x, y, s.z), _q, _s.set(1, 1, 1));
        pool.push(_m);
        _m.compose(_p.set(sx, y + Math.max(0.03, 0.16 - (s.sube || 0) * 1.35), sz), _q, _s.set(PL * 1.04, 1, t.W * 1.08));
        this.shadows.push(_m);
        mid++; st.mid++;
      } else {
        _m.compose(_p.set(sx, y, sz), _q, _s.set(PL / 4.3, Math.min(t.big ? 2.4 : 1.15, t.H / 1.45), t.W / 1.8));
        const bus = typeof t.lejos === 'string'; // los buses dicen ahí el color de su caja
        (bus ? this.busBoxes : this.boxes).push(_m, _c.set(bus ? t.lejos : t.paint));
        st.box++;
      }
    }
    for (const p of this.models.values()) if (p) p.end();
    this.boxes.end(); this.busBoxes.end(); this.shadows.end();
    st.slots = nSlots;
  }
}
