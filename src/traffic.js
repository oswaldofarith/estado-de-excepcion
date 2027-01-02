// Tráfico ambiental, peatones e iguanas. Los peatones se dibujan con la multitud de instancias
// (crowd.js); los buses de la Metrovía y la gente de andenes y parques vienen de citylife.js.
import { Bancas } from './bancas.js';
import { GenteFija } from './gentefija.js';
import * as THREE from 'three';
import { PosesCalle } from './poses-calle.js';
import { Vehicle, CAR_TYPES, randomCarType, matActor } from './actors.js';
import { graph, randomEdgeAround, edgesNear } from './graph.js';
import { heightAt } from './terrain.js';
import { groundY, pisoGente, pisoListo, tickSueloGente } from './suelo.js';
import { Builder, PRIM, M } from './geom.js';
import { Crowd, randomLook, stepWalk, kindWeights } from './crowd.js';
import { adminPrefs } from './adminprefs.js';
import { sectorOf } from './sectores.js';
import { vestir } from './ropa.js';
import { CityLife } from './citylife.js';
import { Perros, nuevoPerro } from './perros.js';
import { enUrbAurora } from './cerradas.js';
import { metroCircles } from './metrobus.js';
import { updateBuses, hayBus } from './busurbano.js';
import { updateMototaxis, calleDeMototaxi, cupoMototaxis } from './mototaxi.js';
import { updateAbiertos } from './abierto.js';
import { updateGusanitos, ID as GUSANITO } from './gusanito.js';
import { elQueSuena } from './gusanitosonido.js';
import { traseros, alcance } from './remolques.js';
import { updateMotosPolicia } from './motopolicia.js';
import { ID as MOTO_CIVIL, updateMotosCiviles } from './motocivil.js';
import { updateRecolectores } from './recolector.js';
import { updateCnel, ID as CNEL } from './cnelpoer.js';
import { calleDeExpreso, ID as EXPRESO } from './expreso.js';
import { trailerShare, trailerPlan, trailerNext } from './traileres.js';
import { cargoShare, cargoPlan, cargoNext, cargoHold } from './carga.js';
import { garbageTarget } from './garbage.js';
import { randomModelType, releaseCarMesh, updateCarLods } from './carmodels.js';
import { animDoors } from './car3d.js';
import { Peatones3D } from './peatones3d.js';
import { taxista, cualquiera } from './personaje.js';
import { Esquiva, largoAtras, otroPiso, caja, cajasDe, tocan } from './esquiva.js';
import { pesoDe, golpea } from './masas.js';
import { cuadro as vuelos, sinChoque, vuelaPeaton } from './vuelo.js';
import { esquina, mira, porSuCarril, seEsperan, cabe, atravesado, cede, pegado, costado } from './bocacalle.js';

const NO_WALK = new Set(['motorway', 'service', 'runway', 'taxiway', 'motorway_link']);
// ¿un peatón puede ir por esta calle? No por las de NO_WALK, ni por una vereda que atraviesa una reja
// (world.walkCut: la del Malecón 2000 y la del Parque Centenario, reja.js); se calcula una vez por calle
// ¿la vereda de esta calle pasa por debajo de una rampa donde la losa va muy baja para una persona? (elevated.js; se
// mira una vez por calle: los pasos elevados no cambian)
function bajoRampa(world, e) {
  if (e.rampa !== undefined) return e.rampa;
  const el = world.elev;
  if (!el) return false;
  const dx = e.b.x - e.a.x, dz = e.b.z - e.a.z, l = Math.hypot(dx, dz) || 1, n = Math.max(1, Math.ceil(l / 5)), o = e.drive ? e.w / 2 + 1.5 : 0;
  let r = false;
  for (let i = 0; i <= n && !r; i++) for (const s of o ? [-o, 0, o] : [0]) {
    const h = el.losa(e.a.x + dx * i / n - (dz / l) * s, e.a.z + dz * i / n + (dx / l) * s);
    if (h !== null && h > 0.35 && h < 2.4) { r = true; break; }
  }
  return (e.rampa = r);
}
function walkable(world, e) {
  if (NO_WALK.has(e.t) || bajoRampa(world, e)) return false;
  if (e.drive || !world.walkCut) return true;
  if (e.cut === undefined) e.cut = !!world.walkCut(e.a.x, e.a.z, e.b.x, e.b.z);
  return !e.cut;
}
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };

const enAnden = (v) => !!(v.dock && v.dock.st === 'dwell');

export class Traffic {
  constructor(scene, world, opts) {
    this.scene = scene;
    this.world = world;
    this.maxCars = opts.cars;
    this.maxPeds = opts.peds;
    this.daynight = opts.daynight || null;
    this.vehicles = []; // todos los vehículos (IA, estacionados, el del jugador)
    this.peds = [];
    this.iguanas = [];
    this.timer = 0;
    this.started = false;
    // calidad: si el teléfono no aguanta 30 cuadros por segundo, baja la cantidad de gente y carros
    this.scale = 1;
    this.dtAvg = 1 / 60;
    this.scaleTimer = 0;
    // y la gente de andenes y paradas, la de relleno (gentefija.js), los comensales (cangrejales.js) y los de las bancas (bancas.js)
    const cap = opts.peds + (opts.park ?? 20) + 60 + (opts.lowSpec ? 90 : 230);
    this.crowd = new Crowd(scene, cap, !opts.lowSpec);
    // la ropa de cada persona depende del sector donde aparece (ropa.js)
    this.crowd.where = (x, z) => (world.sectors ? world.sectors.at(x, z) : null);
    this.crowd.piso = pisoGente; this.crowd.terreno = heightAt; // de pie o tendidos, sobre la vereda y la calle dibujadas (suelo.js)
    // los peatones con modelo 3D propio, entre la gente de siempre (peatones3d.js)
    this.p3d = new Peatones3D(scene, { cap: opts.lowSpec ? 26 : 56, sombras: !opts.lowSpec, lowSpec: opts.lowSpec });
    if (!this.crowd.piso) this.p3d.suelo = groundY;
    this.multitudes = [this.crowd]; // a quiénes les toca un cuerpo 3D; main.js agrega a los vendedores (barrio.js)
    this.camara = null; // la pone main.js: lo que queda fuera de la vista no se dibuja
    if (opts.daynight) { const hr = opts.daynight.hour; this.crowd.day = hr > 7 && hr < 17.5; }
    this.busCerca = opts.lowSpec ? 32 : 50; // hasta aquí el bus urbano se ve con todo su detalle (busurbano.js), y el recolector (recolector.js)
    this.busMax = opts.lowSpec ? 3 : 8; // y cuántos buses enteros a la vez (en los terminales hay muchos juntos)
    hayBus('calle'); // se va bajando desde el comienzo: es el bus de todas las avenidas
    this.motoCerca = opts.lowSpec ? 2 : 4; // cuántas mototaxis a la vez con todo su detalle; las demás, con la malla liviana
    this.maxCargo = opts.lowSpec ? 6 : 12; // tráileres y camiones a la vez, como mucho (carga.js)
    this.life = new CityLife(this, opts);
    this.bancas = new Bancas(this, opts); // las bancas y quien se sienta en ellas
    this.fija = new GenteFija(this, opts); // los que esperan, hacen fila o pasean en los lugares armados
    // los perros que sacan a pasear en las urbanizaciones de La Aurora
    this.perros = new Perros(scene, opts.lowSpec ? 8 : 14, !opts.lowSpec);
    this._hand = [0, 0, 0];
    this.esquiva = new Esquiva(this); // rodear lo que está parado en el carril (esquiva.js)
    this.poses = new PosesCalle(this); // cuándo saluda, para un taxi, se amarra los zapatos… (poses-calle.js)
  }

  // gente según la hora: de madrugada casi nadie, de noche menos, de día la ciudad llena
  density() {
    const h = this.daynight ? this.daynight.hour : 12;
    const ped = h < 5 ? 0.25 : h < 6.5 ? 0.25 + (h - 5) * 0.45 : h < 19 ? 1 : h < 22 ? 0.75 : 0.45;
    const car = h < 5 ? 0.4 : h < 6 ? 0.6 : h < 9 ? 1 : h < 17 ? 0.85 : h < 20 ? 1 : 0.65;
    return { ped, car };
  }

  addVehicle(v) { this.vehicles.push(v); this.scene.add(v.mesh); return v; }
  removeVehicle(v) {
    if (this.onRemove) this.onRemove(v); // p. ej. damage.js libera la geometría abollada
    this.scene.remove(v.mesh);
    const i = this.vehicles.indexOf(v);
    if (i >= 0) this.vehicles.splice(i, 1);
    releaseCarMesh(v);
  }

  // el carro de la IA más cercano que se oye: para el sonido de los que pasan
  nearestAudible(x, z) {
    let best = null, bd = 45;
    for (const v of this.vehicles) {
      if (v.driver !== 'ai' && !v.police) continue;
      const d = Math.hypot(v.pos.x - x, v.pos.z - z);
      if (d < bd) { bd = d; best = v; }
    }
    return best ? { d: bd, sp: best.absSpeed, x: best.pos.x, z: best.pos.z, snd: best.t.snd || null, big: !!best.metro || !!best.t.trailer || !!best.t.big } : null;
  }

  // lo que hay alrededor para el sonido de la calle (ambiente.js): cuántos carros andan cerca, cuánta gente,
  // el perro más cercano, los carros trabados (trancón) y el que tienes detrás esperando a que te quites
  soundScene(player) {
    const x = player.pos.x, z = player.pos.z, pv = player.vehicle;
    let cars = 0, jam = 0, honk = null, hd = 60;
    for (const v of this.vehicles) {
      if (v.driver !== 'ai') continue;
      const d = Math.hypot(v.pos.x - x, v.pos.z - z);
      if (d > 150) continue;
      cars++;
      const ai = v.ai;
      if (!ai || !(ai.stuck > 1.5) || v.police) continue;
      if (d < 90) jam++;
      if (d < hd && ai.blk && (ai.blk === player || (pv && ai.blk === pv))) { hd = d; honk = { d, x: v.pos.x, z: v.pos.z, big: !!v.metro || !!v.t.trailer || !!v.t.big }; }
    }
    let peds = 0, dog = null, dd = 45;
    for (const p of this.peds) {
      if (p.down) continue;
      const d = Math.hypot(p.pos.x - x, p.pos.z - z);
      if (d < 32) peds += d < 14 ? 1.5 : 1;
      if (p.dog && d < dd) { dd = d; dog = { d, x: p.pos.x, z: p.pos.z }; }
    }
    return { cars, jam, honk, peds, dog, gusanito: elQueSuena(this.vehicles, x, z, pv) };
  }

  spawnCar(px, pz) {
    // en sus sectores, primero las mototaxis que falten para el cupo (mototaxi.js)
    if (this.faltanMototaxis(px, pz) && this.spawnMototaxi(px, pz)) return;
    // de tarde y de noche, rara vez, un gusanito paseando por esos mismos barrios (gusanito.js): uno solo a la vez
    const hr = this.daynight ? this.daynight.hour : 18;
    if ((hr > 15 || hr < 1) && Math.random() < 0.025 && this.spawnGusanito(px, pz)) return;
    // más carros en las avenidas que en las calles de barrio
    let e = null, total = 0;
    for (const c of edgesNear(px, pz, 230)) {
      if (!c.drive || c.t === 'service' || c.steps || c.len < 8) continue;
      const d = Math.hypot((c.a.x + c.b.x) / 2 - px, (c.a.z + c.b.z) / 2 - pz);
      if (d < 80 || d > 230) continue;
      const w = c.major ? 3 : 1;
      total += w;
      if (Math.random() * total < w) e = c;
    }
    if (!e) return;
    const forward = e.oneway || Math.random() < 0.5;
    let from = forward ? e.a : e.b, to = forward ? e.b : e.a;
    // los modelos que más circulan en Guayaquil; en las avenidas, de vez en cuando el bus urbano
    // los tráileres solo aparecen en las vías por donde pueden pasar (traileres.js); los camiones con cajón van
    // por sus rutas, de La Aurora y la vía a Daule a los puertos y de vuelta (carga.js)
    let type = null, plan = null;
    const st = trailerShare(e), sc = graph.cargo ? cargoShare(e) : 0, r = Math.random();
    if (r < st + sc && this.vehicles.filter((o) => o.cargo).length < this.maxCargo) {
      plan = r < st ? trailerPlan(e) : cargoPlan(e);
      if (plan) { from = plan.from; to = plan.to; type = plan.type; }
    }
    // cerca de una escuela, de vez en cuando un expreso escolar por las calles de alrededor (expreso.js)
    if (!plan && Math.random() < 0.1) {
      const q = calleDeExpreso(this.vehicles, px, pz, this.busCerca < 40 ? 1 : 2);
      if (q) { this.nace(EXPRESO, q.e, q.from, q.to); return; }
    }
    if (!type && e.major && Math.random() < 0.12 && hayBus('calle')) type = 'bus_urbano';
    // una de cada diez es una moto (motocivil.js), hasta motoCerca a la vez
    if (!type && Math.random() < 0.1 && this.vehicles.filter((o) => o.type === MOTO_CIVIL && o.driver === 'ai').length < this.motoCerca) type = MOTO_CIVIL;
    if (!type) type = randomModelType(e.major ? 0.24 : 0.32, Math.random, (e.a.x + e.b.x) / 2, (e.a.z + e.b.z) / 2);
    // los camiones con modelo propio (Ford F-600, chiva, Chevrolet Kodiak e Hino Dutro) no nacen en callejones
    if (!plan && CAR_TYPES[type].model && CAR_TYPES[type].cargo && !e.major && (e.w < 6 || /service|living_street/.test(e.t))) type = randomModelType(1);
    // en las calles de barrio pasa de vez en cuando el recolector de basura (dos a la vez como mucho)
    if (!plan && !e.major && e.t !== 'service' && Math.random() < 0.05 && this.vehicles.filter((o) => o.t.garbage).length < 2) type = 'basura';
    // rara vez, en cualquier calle, una camioneta de CNEL EP camino a un trabajo (cnelpoer.js): una sola a la vez
    if (!plan && type !== 'basura' && Math.random() < 0.025 && !this.vehicles.some((o) => o.type === CNEL && !o.parkSlot)) type = CNEL;
    this.nace(type, e, from, to, plan);
  }

  // un vehículo nuevo de la IA en esa calle; null si ahí no cabe
  nace(type, e, from, to, plan = null) {
    const dx = to.x - from.x, dz = to.z - from.z, l = Math.hypot(dx, dz) || 1;
    const lane = e.oneway ? 0 : Math.max(1.6, e.w * 0.25);
    const t = 0.3 + Math.random() * 0.4;
    const x = from.x + dx * t - (dz / l) * lane, z = from.z + dz * t + (dx / l) * lane;
    // ni en un puente o túnel a medio camino (aparecería a la altura equivocada)
    if (this.world.elev && this.world.elev.near(x, z)) return null;
    // no aparecer encima de otro carro
    for (const v of this.vehicles) if (Math.hypot(v.pos.x - x, v.pos.z - z) < 9) return null;
    const v = new Vehicle(this.world, type, x, z, Math.atan2(dz, dx));
    v.driver = 'ai';
    v.ai = { from, to, edge: e, lane, speed: 6, stuck: 0 };
    if (plan) v.cargo = { g: plan.g, via: plan.type !== 'camion' }; // via: tráiler, solo por sus vías
    this.pickNext(v);
    return this.addVehicle(v);
  }

  // cuántas mototaxis faltan alrededor del jugador: una parte de los carros que hay a esa hora, y menos donde solo
  // unas pocas calles son de sus sectores (en el borde, o desde una avenida)
  faltanMototaxis(px, pz) {
    let metros = 0;
    for (const e of edgesNear(px, pz, 230)) if (e.drive && this.popular(e) && Math.hypot((e.a.x + e.b.x) / 2 - px, (e.a.z + e.b.z) / 2 - pz) < 230) metros += e.len;
    if (!metros) return 0;
    let hay = 0;
    for (const v of this.vehicles) if ((v.driver === 'ai' || v.vuelo) && v.t.group === 'mototaxi') hay++;
    return Math.max(0, cupoMototaxis(this.maxCars * this.density().car * this.scale, metros) - hay);
  }

  // una mototaxi nueva en una calle de su sector, fuera de la vista y casi siempre viniendo hacia el jugador; si ya tiene
  // dos al lado, casi siempre para otra parte: que no se le junten donde se quede parado
  spawnMototaxi(px, pz) {
    const e = randomEdgeAround(px, pz, 80, 180, (e) => e.drive && !e.steps && this.popular(e) && this.conSalida(e));
    if (!e) return null;
    const viene = Math.hypot(e.b.x - px, e.b.z - pz) < Math.hypot(e.a.x - px, e.a.z - pz);
    let junto = 0;
    for (const v of this.vehicles) if (v.t.group === 'mototaxi' && v.driver === 'ai' && Math.hypot(v.pos.x - px, v.pos.z - pz) < 70) junto++;
    const forward = e.oneway || (Math.random() < (junto < 2 ? 0.8 : 0.2) ? viene : !viene);
    return this.nace('mototaxi', e, forward ? e.a : e.b, forward ? e.b : e.a);
  }

  // el gusanito necesita lugar para sus vagones: una calle larga de dos vías, y él por el medio de ella hacia adelante
  spawnGusanito(px, pz) {
    if (this.vehicles.some((v) => v.t.group === GUSANITO && !v.own && v.driver !== 'player')) return null;
    const e = randomEdgeAround(px, pz, 90, 200, (e) => e.drive && !e.steps && !e.oneway && e.len > 45 && (e.w || 0) >= 6 && this.popular(e) && this.conSalida(e));
    if (!e) return null;
    const mx = (e.a.x + e.b.x) / 2, mz = (e.a.z + e.b.z) / 2;
    for (const v of this.vehicles) if (Math.hypot(v.pos.x - mx, v.pos.z - mz) < 26) return null;
    const viene = Math.hypot(e.b.x - px, e.b.z - pz) < Math.hypot(e.a.x - px, e.a.z - pz);
    return this.nace(GUSANITO, e, viene ? e.a : e.b, viene ? e.b : e.a);
  }

  // les hace sitio: si el tráfico está completo y faltan, se va el carro más lejano que ya no se ve; y la mototaxi que
  // quedó muy atrás deja su puesto para una más cerca
  sitioMototaxis(px, pz, lleno) {
    const faltan = this.faltanMototaxis(px, pz);
    if (faltan && !lleno) return;
    let far = null, fd = faltan ? 170 : 200;
    for (const v of this.vehicles) {
      if (v.driver !== 'ai' || v.metro || v.keep || v.cargo || v.route || v.pilot || (v.t.group === 'mototaxi') === !!faltan) continue;
      const d = Math.hypot(v.pos.x - px, v.pos.z - pz);
      if (d > fd) { fd = d; far = v; }
    }
    if (far) this.removeVehicle(far);
  }

  // ¿una calle de los sectores por donde andan mototaxis? (se averigua una vez por calle)
  popular(e) {
    if (e.moto === undefined) {
      if (!this.world.sectors) return false;
      e.moto = calleDeMototaxi(e, this.world.sectors);
    }
    return e.moto;
  }

  // ¿puede seguir la mototaxi por esta calle sin acabar fuera de su sector? Una de una sola vía tiene que llevar a otra suya
  conSalida(e, n = 9) {
    return this.popular(e) && (!e.oneway || n === 0 || e.b.edges.some((f) => f !== e && f.drive && !f.steps && (!f.oneway || f.a === e.b) && this.conSalida(f, n - 1)));
  }

  // ¿las dos calles pasan por ese nudo a la misma altura?
  aNivel(e, f, n) {
    const el = this.world.elev;
    return !el || !el.empalman || !el.near(n.x, n.z) || el.empalman(e, f, n);
  }

  // una calle de una sola vía que acaba al pie de una rampa a la que no se puede subir
  cortada(e, desde, n = 3) {
    if (!e.oneway || n === 0) return false;
    const fin = e.a === desde ? e.b : e.a;
    const sigue = fin.edges.filter((f) => f !== e && f.drive && !f.steps && (!f.oneway || f.a === fin));
    return sigue.length > 0 && !sigue.some((f) => this.aNivel(e, f, fin) && !this.cortada(f, fin, n - 1));
  }

  pickNext(v) {
    const ai = v.ai;
    const din = Math.atan2(ai.to.z - ai.from.z, ai.to.x - ai.from.x);
    let opts = ai.to.edges.filter((e) => e !== ai.edge && e.drive && !e.steps && (!e.oneway || e.a === ai.to));
    // de una rampa no se baja a la calle que pasa por debajo, ni desde abajo se sube a media rampa
    if (opts.length > 1 || !ai.edge.oneway) {
      const bien = opts.filter((e) => this.aNivel(ai.edge, e, ai.to) && !this.cortada(e, ai.to));
      if (bien.length || !ai.edge.oneway) opts = bien;
    }
    // la mototaxi no sale de su sector ni se mete a las avenidas: donde se acaban sus calles, da la vuelta. El gusanito, igual
    if (v.t.group === 'mototaxi' || v.t.group === GUSANITO) {
      const suyas = opts.filter((e) => this.popular(e)), libres = suyas.filter((e) => this.conSalida(e));
      if (libres.length || !ai.edge.oneway) opts = libres;
      else if (suyas.length) opts = suyas;
    }
    // el tráiler sigue por sus vías y nunca sortea calle (traileres.js); el camión con cajón, su ruta (carga.js)
    const via = v.cargo && v.cargo.via;
    let next = via ? trailerNext(v, ai) : v.cargo ? cargoNext(v, ai) || null : null;
    // el que va rodeando algo ya decidió por dónde sigue (esquiva.js)
    const ya = !v.cargo && ai.cola && ai.cola.shift();
    if (ya && opts.includes(ya)) next = ya;
    if (next || via) { /* ya eligió */ } else if (opts.length) {
      // prefiere seguir derecho
      let total = 0;
      const w = opts.map((e) => {
        const other = e.a === ai.to ? e.b : e.a;
        const d = Math.abs(angDiff(din, Math.atan2(other.z - ai.to.z, other.x - ai.to.x)));
        let wt = (d < 0.5 ? 4 : d < 1.9 ? 1.2 : 0.1) * (e.major ? 1.5 : 1) * (e.t === 'service' ? 0.2 : 1);
        // los tráileres y camiones grandes no se meten a las calles de barrio
        if (v.t.cargo && /residential|living_street|service|unclassified/.test(e.t)) wt *= 0.05;
        // los buses de la Metrovía siguen derecho por las avenidas troncales, hacia la próxima estación
        if (v.metro) wt *= (d < 0.5 ? 3 : 0.4) * (e.major ? 2 : 0.15) * this.life.edgeWeight(ai.to, Math.atan2(other.z - ai.to.z, other.x - ai.to.x));
        // la camioneta que escapa (missions.js) prefiere las calles que la alejan de quien la sigue
        if (v.flee) wt *= Math.hypot(other.x - v.flee.x, other.z - v.flee.z) > Math.hypot(ai.to.x - v.flee.x, ai.to.z - v.flee.z) ? 3 : 0.35;
        total += wt;
        return wt;
      });
      let r = Math.random() * total;
      for (let i = 0; i < opts.length; i++) { r -= w[i]; if (r <= 0) { next = opts[i]; break; } }
      next = next || opts[0];
    } else if (!ai.edge.oneway) next = ai.edge; // vuelta en U al final de la calle
    ai.next = next;
    const nTo = next ? (next.a === ai.to ? next.b : next.a) : null;
    // punto de paso desplazado hacia el carril derecho
    const r1x = -Math.sin(din), r1z = Math.cos(din);
    let rx = r1x, rz = r1z, turn = 0;
    if (nTo && nTo !== ai.from) {
      const dout = Math.atan2(nTo.z - ai.to.z, nTo.x - ai.to.x);
      turn = Math.abs(angDiff(din, dout));
      rx += -Math.sin(dout); rz += Math.cos(dout);
      const l = Math.hypot(rx, rz);
      if (l > 0.2) { rx /= l; rz /= l; } else { rx = r1x; rz = r1z; }
    }
    const lane = ai.lane;
    ai.wp = { x: ai.to.x + rx * lane, z: ai.to.z + rz * lane };
    ai.turn = turn;
    // en una bocacalle, la esquina es donde se cruzan los dos carriles, y gira a tiempo para quedar en el suyo (bocacalle.js)
    ai.corta = -1;
    const q = turn && porSuCarril(v) ? esquina(ai, next) : null;
    if (q) { ai.wp = { x: q.x, z: q.z }; ai.corta = q.corta; }
  }

  advance(v) {
    const ai = v.ai;
    if (!ai.next && v.cargo && v.cargo.via) this.pickNext(v); // la calle que sigue pudo cargarse recién
    if (!ai.next) return false;
    const nTo = ai.next.a === ai.to ? ai.next.b : ai.next.a;
    ai.from = ai.to; ai.to = nTo; ai.edge = ai.next;
    ai.lane = ai.edge.oneway ? 0 : Math.max(1.6, ai.edge.w * 0.25);
    this.pickNext(v);
    return true;
  }

  updateAI(v, dt, player) {
    const ai = v.ai;
    // el tráiler que llegó al final del mapa no desaparece a la vista: se queda parado ahí hasta que lo dejas atrás
    if (v.parked) {
      if (!player || Math.hypot(v.pos.x - player.pos.x, v.pos.z - player.pos.z) > 160) return false;
      return this.moveAI(v, dt, player, v.pos.x + Math.cos(v.heading) * 5, v.pos.z + Math.sin(v.heading) * 5, 0);
    }
    if (ai.esq && this.esquiva.sigue(v, dt, player)) return true;
    let dx = ai.wp.x - v.pos.x, dz = ai.wp.z - v.pos.z;
    let dist = Math.hypot(dx, dz);
    // pasó el cruce: también cuenta si va corrido a un lado (el bus que entra a la estación)
    const ex = ai.to.x - ai.from.x, ez = ai.to.z - ai.from.z, el = Math.hypot(ex, ez) || 1;
    const past = ((v.pos.x - ai.to.x) * ex + (v.pos.z - ai.to.z) * ez) / el;
    if (dist < 2.6 || (dist < 8 && (dx * Math.cos(v.heading) + dz * Math.sin(v.heading)) < 0) || (past > (ai.corta ?? -1) && dist < 22)) {
      if (!this.advance(v)) {
        if (!v.t.cargo || !player || Math.hypot(v.pos.x - player.pos.x, v.pos.z - player.pos.z) > 160) return false;
        v.parked = true;
        return this.moveAI(v, dt, player, v.pos.x + Math.cos(v.heading) * 5, v.pos.z + Math.sin(v.heading) * 5, 0);
      }
      dx = ai.wp.x - v.pos.x; dz = ai.wp.z - v.pos.z; dist = Math.hypot(dx, dz);
    }
    let target = v.metro ? (ai.edge.major ? 11 : 7) : ai.edge.major ? 12.5 : ai.edge.t === 'service' ? 5 : 9.5;
    if (v.t.group === 'mototaxi') target = Math.min(target, 7.5);
    if (v.t.group === GUSANITO) target = Math.min(target, dist < 16 && ai.turn > 0.6 ? 3.6 : 6.5); // de paseo
    if (v.rush) target *= v.rush; // apurado: la camioneta que escapa (missions.js)
    if (dist < 16 && ai.turn > 0.6) target = Math.min(target, (v.metro ? 3.5 : 5) + (dist / 16) * 4);
    // el recolector va despacio y se para a recoger
    if (v.t.garbage) target = garbageTarget(v, dt, dist, target);
    // el tráiler que llegó al puerto o al patio espera un rato (carga o descarga) antes de volver
    if (v.cargo && cargoHold(v, ai, dist, dt)) target = 0;
    // el bus de la Metrovía se arrima al andén y se detiene
    let { x: tx, z: tz } = porSuCarril(v) ? mira(v, ai) : ai.wp;
    if (v.metro) {
      const o = this.life.steer(v, dt);
      if (o) { tx = o.x; tz = o.z; target = Math.min(target, o.v); }
    }
    return this.moveAI(v, dt, player, tx, tz, target);
  }

  // frena si hay algo delante y avanza hacia (tx, tz) a la velocidad deseada
  moveAI(v, dt, player, tx, tz, target) {
    const ai = v.ai;
    const fx = Math.cos(v.heading), fz = Math.sin(v.heading);
    const reach = v.t.L * 0.5 + 16;
    const suCarril = porSuCarril(v);
    ai.blk = null;
    // los carriles cerrados (world.closures: el puesto militar del Malecón, custodia.js): se corre al carril libre
    const cl = this.world.closures;
    const near = cl && cl.length ? cl.filter((c) => Math.hypot(v.pos.x - (c.ax + c.bx) / 2, v.pos.z - (c.az + c.bz) / 2) < c.half + 45) : null;
    if (near && near.length) { const o = closureSteer(v, near, tx, tz, ai.speed); if (o) { tx = o.x; tz = o.z; } }
    const esq = this.esquiva && this.esquiva.puede(v) ? this.esquiva : null;
    const check = (x, z, rad, half = 2.1, what) => {
      const ox = x - v.pos.x, oz = z - v.pos.z;
      const ahead = ox * fx + oz * fz;
      if (ahead <= 0 || ahead > reach) return;
      const side = Math.abs(ox * -fz + oz * fx);
      if (side < rad) {
        // detrás de algo parado de verdad deja más espacio, para poder salir; y a quien viene rodeando, para que regrese
        const gap = !esq ? 1.4 : esq.parado(what) ? esq.hueco(v) : what && what.ai && what.ai.esq && Math.cos(what.heading) * fx + Math.sin(what.heading) * fz < -0.3 ? 7 : 1.4;
        const t = Math.max(0, (ahead - v.t.L * 0.5 - half - gap) * 1.1);
        if (t < target) { target = t; ai.blk = what; } // qué lo hace frenar (para depurar)
      }
    };
    for (const o of this.vehicles) {
      if (o === v || otroPiso(v, o)) continue;
      // un carro y el bus se esperan el uno al otro (el bus sale del andén cruzando su carril): pasa el bus
      // (y si lleva rato trabado, avanza despacio igual: los carros le abren paso)
      if (v.metro && !o.metro && (ai.stuck > 6 || (ai.stuck > 4 && o.ai && o.ai.stuck > 2))) continue;
      check(o.pos.x, o.pos.z, suCarril ? costado(v, o) : 2.3, o.t.L / 2, o);
      for (const r of traseros(o)) check(r.x, r.z, 2.4, largoAtras(o.t), o); // cuerpo trasero del bus articulado y del tráiler, y los vagones del gusanito
      if (suCarril) atravesado(v, o, check); // el costado de un bus o un camión que le cruza por delante
    }
    if (!v.metro && !v.pilot) {
      if ((ai.pegT = (ai.pegT || 0) - dt) <= 0) { ai.pegT = 0.1; ai.pega = pegado(v, this.vehicles, otroPiso); } // (diez veces por segundo basta)
      if (ai.pega) { target = 0; ai.blk = ai.pega; }
    }
    if (suCarril) { const c = cede(v, this.vehicles, dt); if (c && c.d * 1.1 < target) { target = c.d * 1.1; ai.blk = c.o; } }
    const level = Math.abs(v.lift || 0) < 1.5; // en el puente o en el túnel no hay peatones
    if (level && player && !player.vehicle) check(player.pos.x, player.pos.z, 2.2, 2.1, player);
    if (level) for (const p of this.peds) if (!p.down) { check(p.pos.x, p.pos.z, 1.6, 2.1, p); if (p.nino) check(p.nino.x, p.nino.z, 1.6, 2.1, p); }
    // y si la barrera igual le queda delante, frena antes de llegar
    if (near && near.length) for (const c of near) {
      const n = Math.max(1, Math.ceil(c.half));
      for (let k = 0; k <= n; k++) check(c.ax + ((c.bx - c.ax) * k) / n, c.az + ((c.bz - c.az) * k) / n, c.r + v.t.W / 2, 0.3, 'cierre');
    }
    if (esq) {
      const c = esq.curva(v), t = c ? Math.max(0, (c.d - Math.hypot(v.pos.x - c.x, v.pos.z - c.z) - c.g) * 1.1) : target;
      if (t < target) { target = t; ai.blk = c.o; }
    }
    if (esq && ai.blk && esq.busca(v, player)) return esq.sigue(v, dt, player) || true;
    // dos que se esperan el uno al otro: pasa despacio el que de verdad cabe, y el otro lo espera (bocacalle.js)
    if (ai.atras > 0 || ai.cede > 0) return this.retrocede(v, dt, player);
    if (ai.blk && ai.blk.ai && (ai.stuck > 1 || ai.paso > 0) && suCarril) target = Math.max(target, this.desata(v, dt, player));
    ai.speed += Math.max(-14 * dt, Math.min((v.metro ? 2.5 : v.rush ? 10 : v.t.ev ? 9 : 6) * dt, target - ai.speed));
    if (ai.speed < 0) ai.speed = 0;
    // dirección hacia el punto de paso
    const want = Math.atan2(tz - v.pos.z, tx - v.pos.x);
    const maxTurn = Math.max(1.2, ai.speed / 3.5) * dt;
    v.heading += Math.max(-maxTurn, Math.min(maxTurn, angDiff(v.heading, want)));
    const nfx = Math.cos(v.heading), nfz = Math.sin(v.heading);
    v.vel.x = nfx * ai.speed; v.vel.z = nfz * ai.speed;
    v.pos.x += v.vel.x * dt; v.pos.z += v.vel.z * dt;
    v.steerVis = angDiff(v.heading, want) * 0.8;
    // detenido sin querer (el bus parado en el andén no cuenta)
    ai.stuck = ai.speed < 0.3 && !(v.dock && v.dock.st === 'dwell') && !(ai.pick > 0) && !(v.cargo && v.cargo.dwell > 0) && !v.parked ? ai.stuck + dt : 0;
    v.sync();
    return true;
  }

  // las cajas de lo que tiene cerca: carros, gente y el jugador a pie
  alrededor(v, player, menos = null) {
    const cerca = [];
    for (const o of this.vehicles) if (o !== v && !(menos && menos.includes(o)) && Math.hypot(o.pos.x - v.pos.x, o.pos.z - v.pos.z) < 30 && !otroPiso(v, o)) cajasDe(o, 0, cerca);
    if (Math.abs(v.lift || 0) < 1.5) {
      for (const p of this.peds) if (Math.hypot(p.pos.x - v.pos.x, p.pos.z - v.pos.z) < 15) { cerca.push(caja(p.pos.x, p.pos.z, 0, 0.7, 0.7)); if (p.nino) cerca.push(caja(p.nino.x, p.nino.z, 0, 0.7, 0.7)); }
      if (player && !player.vehicle) cerca.push(caja(player.pos.x, player.pos.z, 0, 0.9, 0.9));
    }
    return cerca;
  }
  libreAtras(v, d, cerca) {
    const c = Math.cos(v.heading), s = Math.sin(v.heading), m = v.t.L / 2 + d / 2 + 0.3, q = caja(v.pos.x - c * m, v.pos.z - s * m, v.heading, d / 2 + 0.2, v.t.W / 2 + 0.15);
    if (cerca.some((b) => tocan(q, b))) return false;
    for (const k of [-1, 1]) for (let l = v.t.L / 2; l <= v.t.L / 2 + d + 0.5; l += 1) if (this.world.blocked(v.pos.x - c * l - s * k * v.t.W / 2, v.pos.z - s * l + c * k * v.t.W / 2, 0)) return false;
    return true;
  }
  // retrocede despacio esos metros y espera un momento a que pase el otro
  retrocede(v, dt, player) {
    const ai = v.ai, c = Math.cos(v.heading), s = Math.sin(v.heading);
    if (ai.atras > 0 && !this.libreAtras(v, Math.min(1, ai.atras), this.alrededor(v, player))) ai.atras = 0;
    ai.speed = 0;
    const u = ai.atras > 0 ? 1.6 : 0;
    if (u) ai.atras -= u * dt; else ai.cede -= dt;
    v.vel.x = -c * u; v.vel.z = -s * u;
    v.pos.x += v.vel.x * dt; v.pos.z += v.vel.z * dt;
    v.steerVis = 0; ai.stuck = 0;
    v.sync();
    return true;
  }

  // a qué velocidad puede salir el que quedó trabado con otro que también lo espera (0: que siga esperando)
  desata(v, dt, player) {
    const ai = v.ai;
    let ronda = null;
    if (ai.paso > 0) ai.paso -= dt;
    else {
      if ((ai.pasoT = (ai.pasoT || 0) - dt) > 0) return 0;
      ai.pasoT = 0.3;
      if (ai.blk.ai.paso > 0 || ai.blk.ai.atras > 0 || ai.blk.ai.cede > 0 || !(ronda = seEsperan(v))) return 0;
      ai.roza = null;
    }
    const cerca = this.alrededor(v, player, ai.roza);
    if (cabe(v, cerca, ai.paso > 0 ? 1.5 : 7)) { if (!(ai.paso > 0)) ai.paso = 5; return ai.roza ? 1.4 : 2.2; }
    ai.paso = 0;
    if (!ronda) return 0;
    // no cabe ninguno de los dos: el que tiene sitio atrás retrocede un poco y deja pasar al otro
    if (ai.stuck > 2.5) { ai.atras = [5, 3, 1.5].find((d) => this.libreAtras(v, d, cerca)) || 0; ai.cede = ai.atras ? 2.5 : 0; }
    // y si tampoco hay sitio atrás, se abre paso muy despacio el que apenas roza al otro (solo a él: nunca a la gente); el
    // que lo tiene de frente no lo empuja, salvo que ya no quede otra salida
    if (!ai.atras && ai.stuck > 5 && (ai.stuck > 16 || cabe(v, cerca, 5, -0.4)) && cabe(v, this.alrededor(v, player, ronda), 3)) { ai.roza = ronda; ai.paso = 4; return 1.4; }
    return 0;
  }

  spawnPed(px, pz) {
    const e = randomEdgeAround(px, pz, 30, 150, (e) => walkable(this.world, e));
    if (!e) return;
    const t = 0.2 + Math.random() * 0.6;
    const forward = Math.random() < 0.5;
    const from = forward ? e.a : e.b, to = forward ? e.b : e.a;
    const side = e.drive ? (Math.random() < 0.5 ? -1 : 1) * (e.w / 2 + 1.5) : (Math.random() - 0.5) * Math.min(2, e.w * 0.5);
    const dx = to.x - from.x, dz = to.z - from.z, l = Math.hypot(dx, dz) || 1;
    const x = from.x + dx * t - (dz / l) * side, z = from.z + dz * t + (dx / l) * side;
    if (this.world.blocked(x, z)) return;
    // ni en la vereda de un paso elevado (quedaría en el suelo, debajo)
    if (e.drive && this.world.elev && this.world.elev.near(x, z)) return;
    // en las urbanizaciones de La Aurora la gente sale a pasear al perro (por la vereda, sin apuro)
    const urb = enUrbAurora(x, z), dog = urb && Math.random() < 0.55;
    // panel de administración: si en este sector ningún tipo de persona sale, aquí no camina nadie
    const sector = sectorOf(x, z);
    if (!(kindWeights(sector).reduce((a, k) => a + k[1], 0) > 0)) return;
    // de vez en cuando, la mujer con su hijo de la mano (siempre los dos)
    const par = !dog && e.drive && !e.steps && Math.random() < 0.05 ? this.p3d.pareja(this.crowd, x, z, sector, side, this.peds) : null;
    const h = par ? par.h : this.crowd.add(randomLook(Math.random, dog ? { kid: false, sector } : { sector }));
    if (!h) return;
    const p = { from, to, edge: e, side, speed: Math.max(1.0, (1.1 + Math.random() * 0.6) * h.look.pace), h, pos: { x, z }, heading: Math.atan2(dz, dx), down: 0, flee: 0, swing: 0, bob: 0 };
    if (dog && h.look.kind !== 'kid') { p.dog = nuevoPerro(); h.leash = true; p.speed = 0.95 + Math.random() * 0.3; }
    else if (par) { p.nino = par.nino; p.speed = 1.05 + Math.random() * 0.12; this.p3d.carril(p, true); this.p3d.ponNino(p, this.crowd, this.world); }
    else { this.crowd.dress(h, x, z); this.p3d.toca(p, this.peds); }
    this.peds.push(p);
  }

  // un peatón ya dibujado (bajó de la Metrovía, salió de un carro) sigue por la vereda más cercana
  adoptPed(w) {
    // (no una vereda del otro lado de una reja: iría derecho a ella, atravesándola)
    const cut = this.world.walkCut, x = w.pos.x, z = w.pos.z;
    const e = randomEdgeAround(x, z, 0, 30, (e) => walkable(this.world, e) && !e.steps && !(cut && (cut(x, z, e.a.x, e.a.z) || cut(x, z, e.b.x, e.b.z))));
    if (!e) return false;
    const side = e.drive ? (e.w / 2 + 1.5) * (Math.random() < 0.5 ? -1 : 1) : 0;
    const fwd = Math.random() < 0.5;
    this.peds.push({ from: fwd ? e.a : e.b, to: fwd ? e.b : e.a, edge: e, side, speed: w.speed || 1.4, h: w.h, pos: { x: w.pos.x, z: w.pos.z }, heading: w.heading || 0, down: 0, flee: 0, swing: 0, bob: 0 });
    return true;
  }

  // ¿lo atropelló un carro? se cae y se levanta a los pocos segundos
  hitBy(p) {
    if (p.nino || (p.h && p.h.look.kind === 'kid')) return false; // a los niños, no: se apartan (p3d.esquiva)
    for (const v of this.vehicles) {
      const vs = v.absSpeed;
      if (vs <= 4 || Math.abs(v.lift || 0) >= 1.5) continue;
      const ox = p.pos.x - v.pos.x, oz = p.pos.z - v.pos.z;
      if (Math.abs(ox) > 12 || Math.abs(oz) > 12) continue;
      const fx = Math.cos(v.heading), fz = Math.sin(v.heading);
      const along = ox * fx + oz * fz, side = Math.abs(ox * -fz + oz * fx);
      if (Math.abs(along) < v.t.L / 2 + 0.4 && side < v.t.W / 2 + 0.4) {
        p.down = 3.5;
        p.heading = Math.atan2(v.vel.z, v.vel.x);
        p.pos.x += (v.vel.x / vs) * 2.5; p.pos.z += (v.vel.z / vs) * 2.5;
        v.vel.x *= 0.85; v.vel.z *= 0.85;
        return true;
      }
    }
    return false;
  }

  updatePed(p, dt, player) {
    const y = () => heightAt(p.pos.x, p.pos.z) + (this.world.pisoY ? this.world.pisoY(p.pos.x, p.pos.z) : 0);
    if (p.down > 0) {
      p.down -= dt; this.poses.corta(p);
      if (p.lanza) vuelaPeaton(this, p, dt); // iba en una moto y salió despedido
      this.crowd.pose(p.h, p.pos.x, y(), p.pos.z, p.heading, 0, 0, 1);
      return;
    }
    // pelea (fight.js): recibiendo un golpe, en el piso, levantándose o devolviéndolos, lo mueve y lo posa ella
    if (p.fi && this.fight && this.fight.ped(p, dt)) { this.poses.corta(p); return; }
    const dx = p.to.x - p.from.x, dz = p.to.z - p.from.z, l = Math.hypot(dx, dz) || 1;
    // (p.via: primero va a la esquina misma, cuando ir derecho a su lado de la vereda atravesaría una reja)
    const tx = p.via ? p.from.x : p.to.x - (dz / l) * p.side, tz = p.via ? p.from.z : p.to.z + (dx / l) * p.side;
    let mx = tx - p.pos.x, mz = tz - p.pos.z;
    const d = p.ge ? 9 : Math.hypot(mx, mz);
    if (d < 1 && p.via) p.via = false;
    else if (d < 1) {
      const opts = p.to.edges.filter((e) => e !== p.edge && walkable(this.world, e));
      const e = opts.length ? opts[Math.floor(Math.random() * opts.length)] : p.edge;
      const nTo = e.a === p.to ? e.b : e.a;
      p.from = p.to; p.to = nTo; p.edge = e;
      if (!e.drive) p.side = (Math.random() - 0.5) * Math.min(2, e.w * 0.5);
      else if (Math.abs(p.side) < 2) p.side = (Math.random() < 0.5 ? -1 : 1) * (e.w / 2 + 1.5);
      if (p.nino) this.p3d.carril(p);
      // de la vereda de una calle a la entrada de un parque con reja (o al revés): el camino derecho cortaría la reja
      if (this.world.walkCut) {
        const ex = nTo.x - p.from.x, ez = nTo.z - p.from.z, el = Math.hypot(ex, ez) || 1;
        p.via = !!this.world.walkCut(p.pos.x, p.pos.z, nTo.x - (ez / el) * p.side, nTo.z + (ex / el) * p.side);
      }
      this.crowd.pose(p.h, p.pos.x, y(), p.pos.z, p.heading, p.swing, p.bob);
      if (p.nino) this.p3d.ponNino(p, this.crowd, this.world);
      return;
    }
    if (p.ba && !(p.scare > 0) && this.bancas.sigue(p, dt)) return; // va a una banca, está sentado o se levanta (bancas.js)
    let speed = p.speed;
    // en la calzada apuran el paso (aunque sean mayores o vayan con el celular)
    if (p.edge.drive && Math.abs(((p.pos.x - p.from.x) * dz - (p.pos.z - p.from.z) * dx) / l) < p.edge.w / 2 + 0.3) speed = Math.max(speed, 1.6);
    // asustado por una pelea: se va rápido por su vereda (fight.js ya lo puso de espaldas al jugador)
    if (p.scare > 0) { p.scare -= dt; speed = Math.max(speed, 4.4); if (p.ge && !p.ge.susto) this.poses.corta(p); }
    else if (p.prisa > 0) speed = Math.max(speed, 3.9); // va tarde
    const huia = p.flee > 0;
    // se apartan de carros rápidos
    p.flee = Math.max(0, p.flee - dt);
    for (const v of this.vehicles) {
      const ox = p.pos.x - v.pos.x, oz = p.pos.z - v.pos.z;
      if (Math.abs(ox) > 12 || Math.abs(oz) > 12) continue;
      const od = Math.hypot(ox, oz);
      const vs = v.absSpeed;
      if (od < 12 && vs > 6 && !(p.ge && !this.poses.leViene(p, v))) {
        const app = (v.vel.x * ox + v.vel.z * oz) / (od * vs || 1);
        if (app > 0.6) { mx = ox / od + (-v.vel.z / vs) * 0.6; mz = oz / od + (v.vel.x / vs) * 0.6; speed = 4.5; p.flee = 0.6; }
      }
    }
    // a la mujer con el niño no los toca ningún carro, ni a los niños que andan solos: se quitan a tiempo
    const quite = p.nino || p.h.look.kind === 'kid' ? this.p3d.esquiva(p, this.vehicles, this.world) : null;
    if (quite) { mx = quite.x; mz = quite.z; speed = quite.v; p.flee = 0.6; }
    if (p.flee > 0) { if (p.ge) this.poses.corta(p); } else if (huia && Math.random() < 0.3) p.susto = true; // se le acaba de cruzar un carro
    if (!p.nino && this.hitBy(p)) { this.crowd.pose(p.h, p.pos.x, y(), p.pos.z, p.heading, 0, 0, 1); return; }
    if (!(p.flee > 0) && !(p.scare > 0) && !p.ba && this.bancas && this.bancas.toca(p, dt)) return;
    if (!(p.flee > 0) && (p.scare > 0 ? this.poses.aterra(p, dt) : this.poses.pasea(p, dt))) {
      this.crowd.pose(p.h, p.pos.x, y(), p.pos.z, p.heading, p.swing, p.bob);
      if (p.nino) this.p3d.ponNino(p, this.crowd, this.world);
      return;
    }
    const ml = Math.hypot(mx, mz) || 1;
    const want = Math.atan2(mz, mx);
    const giro = angDiff(p.heading, want) * Math.min(1, dt * 8), tope = p.nino ? (speed > 3 ? 6 : 2.8) * dt : 9; // de la mano no se voltea de golpe
    p.heading += giro > tope ? tope : giro < -tope ? -tope : giro;
    p.pos.x += (mx / ml) * speed * dt; p.pos.z += (mz / ml) * speed * dt;
    stepWalk(p, speed, dt);
    this.crowd.pose(p.h, p.pos.x, y(), p.pos.z, p.heading, p.swing, p.bob);
    if (p.nino) this.p3d.ponNino(p, this.crowd, this.world);
  }

  // el conductor que se baja cuando el jugador toma su carro
  spawnDriverOut(x, z, v = null) { // el de un taxi, de guayabera; en los demás, cualquier otra persona (personaje.js)
    const h = v && v.t.taxi ? taxista(this, x, z) : cualquiera(this, x, z, { guayabera: false });
    if (!h) return;
    if (!this.adoptPed({ h, pos: { x, z }, speed: h.paso3 || 1.6 })) this.crowd.remove(h);
  }

  // iguanas del Parque Seminario
  spawnIguanas(cx, cz, n = 14) {
    const geo = makeIguanaGeo();
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = 4 + Math.random() * 26;
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      const mesh = new THREE.Mesh(geo, matActor);
      mesh.scale.setScalar(0.9 + Math.random() * 0.6);
      const ig = { mesh, pos: { x, z }, home: { x: cx, z: cz }, heading: Math.random() * 6, speed: 0, timer: Math.random() * 4 };
      mesh.position.set(x, 0.05, z);
      this.scene.add(mesh);
      this.iguanas.push(ig);
    }
  }
  updateIguanas(dt, player) {
    for (const ig of this.iguanas) {
      const ox = ig.pos.x - player.pos.x, oz = ig.pos.z - player.pos.z;
      const od = Math.hypot(ox, oz);
      ig.timer -= dt;
      if (od < 5) { ig.heading = Math.atan2(oz, ox); ig.speed = 3.5; ig.timer = 1; }
      else if (ig.timer <= 0) {
        ig.timer = 2 + Math.random() * 5;
        ig.speed = Math.random() < 0.5 ? 0 : 0.5 + Math.random();
        ig.heading += (Math.random() - 0.5) * 2.5;
        const hx = ig.home.x - ig.pos.x, hz = ig.home.z - ig.pos.z;
        if (Math.hypot(hx, hz) > 28) ig.heading = Math.atan2(hz, hx);
      }
      if (ig.speed > 0) {
        const nx = ig.pos.x + Math.cos(ig.heading) * ig.speed * dt, nz = ig.pos.z + Math.sin(ig.heading) * ig.speed * dt;
        // no salen del parque por la verja (parquesreja.js), solo por sus puertas
        if (!this.world.blocked(nx, nz) && !(this.world.walkCut && this.world.walkCut(ig.pos.x, ig.pos.z, nx, nz))) { ig.pos.x = nx; ig.pos.z = nz; } else ig.heading += 2;
        if (od >= 5) ig.speed = Math.max(0, ig.speed - dt * 0.3);
      }
      ig.mesh.position.set(ig.pos.x, 0.05, ig.pos.z);
      ig.mesh.rotation.y = -ig.heading;
    }
  }

  // cuánto detalle lleva cada vehículo según lo cerca que esté
  detalles(px, pz) {
    updateCarLods(this.vehicles, px, pz);
    updateBuses(this.vehicles, px, pz, this.busCerca, this.busMax);
    updateMototaxis(this.vehicles, px, pz, this.busCerca * 0.8, this.p3d.alCrear, this.motoCerca);
    updateMotosPolicia(this.vehicles, px, pz, this.busCerca * 0.8, this.p3d.alCrear, this.motoCerca);
    updateMotosCiviles(this.vehicles, px, pz, this.busCerca * 0.8, this.p3d.alCrear, this.motoCerca);
    updateAbiertos(this.vehicles, px, pz, this.p3d.alCrear);
    updateGusanitos(this.vehicles, px, pz, this.busCerca, this.p3d.alCrear, this.busCerca < 40);
    updateRecolectores(this.vehicles, px, pz, this.busCerca);
    updateCnel(this.vehicles, px, pz, this.busCerca * 0.7, this.busCerca < 40 ? 3 : 5);
  }

  // probar un vehículo «sin nada» (prueba.js): no hay carros de la calle ni gente, solo el que se está probando
  updateVacio(dt, player) {
    const px = player.pos.x, pz = player.pos.z;
    this.lastPlayer = this.crowd.ojo = player.pos;
    this.lastPlayerObj = player;
    tickSueloGente(px, pz);
    this.timer -= dt;
    if (this.timer <= 0) { this.timer = 0.35; this.detalles(px, pz); }
    for (const v of this.vehicles) {
      if (v.driver === null && !v.vuelo && v.absSpeed > 0.05) v.drive(dt, 0, 0, true);
      if (v.doorSwing && v.mesh) animDoors(v, v.mesh.userData.body);
    }
    this.resolveCarCollisions();
    vuelos(this, dt, player); // motos que salen volando o quedan aplastadas
  }
  // saca de la calle todo lo que no sea el vehículo de la prueba; al volver con gente, la ciudad se llena de una vez
  ponVacio(on, deja) {
    this.vacio = on;
    const ver = (m) => { if (m) m.visible = !on; };
    for (const m of this.crowd.list) ver(m);
    for (const m of this.perros.list) ver(m);
    for (const g of this.p3d.grupos.values()) for (const m of g.mallas) ver(m.mesh);
    if (on) {
      if (this.crowd.manos) this.crowd.manos.mesh.visible = false;
      for (const v of [...this.vehicles]) if (v !== deja) this.removeVehicle(v);
      for (const p of this.peds) this.crowd.remove(p.h);
      this.peds.length = 0;
    } else this.started = false;
    this.timer = 0;
  }
  // probar un vehículo con el tráfico de siempre pero sin personas en la calle (prueba.js): nadie nuevo cabe en la
  // multitud (crowd.add devuelve null) y los que había se van
  ponSinGente(on) {
    if (on === !!this.sinGente) return;
    const C = this.crowd, L = this.life;
    this.sinGente = on;
    this.cupo ??= C.cap;
    C.cap = on ? 0 : this.cupo;
    this.timer = 0;
    if (!on) { this.started = false; return; }
    const fuera = (l) => { for (const p of l) C.remove(p.h); l.length = 0; };
    if (this.bancas) this.bancas.vacia();
    if (this.fija) this.fija.vacia();
    fuera(this.peds); fuera(L.walkers); fuera(L.park);
    for (const s of L.stations) { fuera(s.waiting); s.active = false; }
    for (const s of L.stopsOn) fuera(s.people);
    L.filled.clear(); // al volver la gente, los parques se pueblan otra vez
  }

  update(dt, player) {
    if (this.vacio) return this.updateVacio(dt, player);
    const px = player.pos.x, pz = player.pos.z;
    this.lastPlayer = this.crowd.ojo = player.pos;
    this.lastPlayerObj = player;
    this.esquiva.cuadro(dt, player);
    tickSueloGente(px, pz);
    this.adapt(dt);
    const dens = this.density();
    const maxCars = Math.round(this.maxCars * dens.car * this.scale);
    // cuánta gente camina en el sector donde estás (panel de administración: ×1 es lo normal, 0 nadie)
    const maxPeds = this.sinGente ? 0 : Math.round(this.maxPeds * dens.ped * this.scale * adminPrefs.freq('ped:*', sectorOf(px, pz)));
    // al empezar, la ciudad ya está andando: se llenan las calles de una vez
    if (!this.started) {
      this.started = true;
      for (let k = 0; k < 40; k++) {
        if (this.vehicles.filter((v) => v.driver === 'ai' && !v.metro).length < maxCars) this.spawnCar(px, pz);
        if (this.peds.length < maxPeds) this.spawnPed(px, pz);
      }
      // los buses que según su horario ya van cerca (y los demás, como de costumbre)
      for (let k = 0; k < 6; k++) this.life.spawnAny(px, pz, k === 0);
    }
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = 0.35;
      this.detalles(px, pz);
      this.p3d.revisa(this.peds, px, pz, 0.35);
      this.p3d.trae(this, px, pz, 0.35, sectorOf);
      this.p3d.reparte(this.multitudes, px, pz, this.camara);
      const ai = this.vehicles.filter((v) => v.driver === 'ai' && !v.metro).length;
      if (ai < maxCars) this.spawnCar(px, pz);
      this.sitioMototaxis(px, pz, ai >= maxCars);
      if (this.peds.length < maxPeds) { this.spawnPed(px, pz); this.spawnPed(px, pz); }
      // de noche (o si el teléfono va lento) sobran: se va el más lejano, fuera de la vista
      if (this.peds.length > maxPeds + 1) {
        let far = -1, fd = 75;
        for (let i = 0; i < this.peds.length; i++) { const d = Math.hypot(this.peds[i].pos.x - px, this.peds[i].pos.z - pz); if (d > fd) { fd = d; far = i; } }
        if (far >= 0) { this.crowd.remove(this.peds[far].h); this.peds.splice(far, 1); }
      }
      if (ai > maxCars + 1) {
        let far = null, fd = 130;
        for (const v of this.vehicles) if (v.driver === 'ai' && !v.metro && !v.keep) { const d = Math.hypot(v.pos.x - px, v.pos.z - pz); if (d > fd) { fd = d; far = v; } }
        if (far) this.removeVehicle(far);
      }
    }
    for (let i = this.vehicles.length - 1; i >= 0; i--) {
      const v = this.vehicles[i];
      const d = Math.hypot(v.pos.x - px, v.pos.z - pz);
      // un carro de la IA que quedó destrozado se detiene y su conductor se baja
      if (v.driver === 'ai' && v.dead && !v.metro && !v.route) {
        v.driver = null; v.ai = null;
        const fx = Math.cos(v.heading), fz = Math.sin(v.heading);
        this.spawnDriverOut(v.pos.x + fz * (v.t.W / 2 + 1.2), v.pos.z - fx * (v.t.W / 2 + 1.2), v);
      }
      if (v.driver === 'ai') {
        const alive = v.pilot ? v.pilot(v, dt, player, this) // los buses de los andenes del Terminal Terrestre (terminalbuses.js)
          : v.route ? this.life.driveRoute(v, dt, player) : this.updateAI(v, dt, player);
        // los carros de una misión (v.keep) no desaparecen por estar lejos o trabados; los tráileres trabados (en la
        // fila del puerto o detrás de uno parado al final del mapa) solo cuando ya no se ven
        if (!alive || (!v.keep && (d > (v.metro ? 380 : 300) || (v.ai.stuck > (v.metro ? 25 : 8) && d > (v.t.cargo ? 160 : 60))))) this.removeVehicle(v);
      } else if (v.driver === 'police') {
        if (this.esquiva) this.esquiva.patrulla(v, dt, player); // la patrulla de ronda también rodea lo que está parado
      } else if (v.driver === null) {
        if (d > 380 && !v.own) this.removeVehicle(v); // el carro propio se queda donde lo dejaste
        else if (v.vuelo) { /* tumbada: la mueve vuelo.js */ } else if (v.absSpeed > 0.05) v.drive(dt, 0, 0, true);
        else if (v.apoyo && !v.apoyo.en && !v.el && pisoListo(v.pos.x, v.pos.z)) v.sync(); // ya se sabe qué calle hay debajo: se apoya en ella
      }
      // las puertas que se abren al subir o bajar, también en un carro quieto (que no pasa por sync)
      if (v.doorSwing && v.mesh) animDoors(v, v.mesh.userData.body);
    }
    this.resolveCarCollisions();
    vuelos(this, dt, player); // motos que salen volando o quedan aplastadas
    if (this.fight) this.fight.beginPeds();
    this.poses.cuadro(dt, player);
    for (let i = this.peds.length - 1; i >= 0; i--) {
      const p = this.peds[i];
      if (Math.hypot(p.pos.x - px, p.pos.z - pz) > 190) {
        this.crowd.remove(p.h); this.peds.splice(i, 1); continue;
      }
      this.updatePed(p, dt, player);
    }
    // los perros, detrás de cada dueño que ya se posó (la correa sale de su mano)
    this.perros.begin();
    for (const p of this.peds) if (p.dog) {
      if (p.down > 0 || (p.fi && p.fi.st && p.fi.st !== 'stand')) { p.h.leash = false; continue; }
      p.h.leash = true;
      this.perros.put(p.dog, p.pos.x, p.pos.z, p.heading, this.crowd.handR(p.h, this._hand), Math.abs(p.swing) > 0.01, dt);
    }
    this.perros.end();
    this.life.update(dt, player, dens.ped, this.scale);
    if (this.daynight) { const hr = this.daynight.hour; this.crowd.day = hr > 7 && hr < 17.5; }
    if (this.fija) this.fija.update(dt, px, pz);
    if (this.bancas) this.bancas.update(dt, px, pz, dens.ped);
    this.p3d.emite(this.camara);
    this.crowd.flush(dt); // después: las gorras y carteras de quienes tienen cuerpo 3D salen de los huesos que acaba de armar emite
    this.updateIguanas(dt, player);
  }

  // si el promedio baja de ~30 cuadros por segundo, menos actores; si sobra, vuelven de a poco
  adapt(dt) {
    this.dtAvg += (dt - this.dtAvg) * 0.05;
    if ((this.scaleTimer -= dt) > 0) return;
    this.scaleTimer = 3;
    if (this.dtAvg > 1 / 30 && this.scale > 0.5) this.scale = Math.max(0.5, this.scale - 0.1);
    else if (this.dtAvg < 1 / 50 && this.scale < 1) this.scale = Math.min(1, this.scale + 0.1);
  }

  // doce personas distintas quietas en fila, cada una con un gesto (para revisarlas de cerca desde
  // la consola o en las capturas: __gye.traffic.showPeople(x, z, y)); devuelve sus asas
  showPeople(x, z, y = 0) {
    const kinds = ['man', 'woman', 'teen', 'old', 'kid', 'woman', 'man', 'old', 'teen', 'woman', 'man', 'kid'];
    const acts = ['phone', 'call', 'talk', 'watch', 'rest', 'look', 'talk', 'rest', 'phone', 'umbrella', 'look', 'rest'];
    const out = [];
    kinds.forEach((kind, k) => {
      const look = randomLook(Math.random, { kind });
      if (acts[k] === 'umbrella') look.acc = 'umbrella';
      const h = this.crowd.add(look);
      if (!h) return;
      if (acts[k] !== 'umbrella') h.act = acts[k];
      this.crowd.paint(h.i, look);
      const px = x + (k % 6) * 1.2 - 3, pz = z + Math.floor(k / 6) * 2;
      this.crowd.pose(h, px, y, pz, Math.PI / 2 + (k % 2 ? 0.4 : -0.4));
      out.push(h);
    });
    this.crowd.flush(0);
    return out;
  }

  // muestrario de ropa (para las capturas: __gye.traffic.showOutfits(x, z, y)): dos filas de ocho personas
  // vestidas como en cada zona; devuelve sus asas
  showOutfits(x, z, y = 0) {
    const want = [
      ['woman', { mkt: 1 }, (L) => L.indig && L.hat], ['man', { mkt: 1 }, (L) => L.indig && L.hairStyle === 'braid'],
      ['old', { mkt: 1 }, (L) => L.indig && L.fem], ['kid', { mkt: 1 }, (L) => L.indig], ['woman', { mkt: 1 }, (L) => L.indig && !L.hat],
      ['man', { cap: 1 }, (L) => L.pat === 1 && L.hat === 'cap'], ['woman', { cap: 1 }, (L) => L.pat === 1], ['man', {}, (L) => L.pat === 2],
      ['teen', {}, (L) => L.pat === 3 && !L.fem], ['man', { centro: true }, (L) => L.pat === 5], ['man', { centro: true }, (L) => L.pat === 4],
      ['woman', { gym: 1 }, (L) => L.pat === 6], ['man', { gym: 1 }, (L) => L.hem > 0.5 && L.hem < 0.7], ['man', { barrio: true }, (L) => L.hem > 0.5 && L.hat === 'cap'],
      ['woman', {}, (L) => L.glasses && !L.skirt], ['old', { centro: true }, (L) => !L.fem && L.pat === 4 && L.hat === 'straw'],
    ];
    const out = [];
    want.forEach(([kind, ctx, ok], k) => {
      let look = null;
      for (let t = 0; t < 400; t++) {
        look = randomLook(Math.random, { kind });
        vestir(look, Math.random, { ...ctx, day: true });
        if (ok(look)) break;
      }
      look.dressed = true;
      if (look.acc === 'umbrella') look.acc = null;
      const h = this.crowd.add(look);
      if (!h) return;
      h.act = k % 3 === 0 ? 'rest' : k % 3 === 1 ? 'look' : 'talk';
      this.crowd.paint(h.i, look);
      this.crowd.pose(h, x + (k % 8) * 1.35 - 4.7, y, z + Math.floor(k / 8) * 2.4, Math.PI / 2 + (k % 2 ? 0.25 : -0.25));
      out.push(h);
    });
    this.crowd.flush(0);
    return out;
  }

  // estado para depurar desde la consola (window.__gye.traffic.stats())
  stats() {
    return {
      cars: this.vehicles.filter((v) => v.driver === 'ai' && !v.metro).length,
      peds: this.peds.length, crowd: this.crowd.n, peatones3d: this.p3d.gente.length, scale: this.scale, ...this.life.stats(),
    };
  }

  resolveCarCollisions() {
    const vs = this.vehicles;
    // puntos de choque de cada vehículo en el mundo (el bus articulado incluye su cuerpo trasero)
    for (const v of vs) {
      const c = v._cp || (v._cp = []);
      if (v.fis) { c.length = 0; continue; } // el que maneja el jugador: sus choques los resuelve Rapier (manejo.js)
      if (v.metro || String(v.type).startsWith('metro') || v.t.art) metroCircles(v, c);
      else {
        const fx = Math.cos(v.heading), fz = Math.sin(v.heading);
        c.length = 0;
        for (const o of v.circles) c.push(v.pos.x + fx * o, v.pos.z + fz * o);
      }
    }
    for (let i = 0; i < vs.length; i++) for (let j = i + 1; j < vs.length; j++) {
      const a = vs[i], b = vs[j];
      const dd = Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z);
      if (dd > a.t.L / 2 + b.t.L / 2 + 1 + Math.max(alcance(a, 14), alcance(b, 14)) || Math.abs(a.y - b.y) > 2 || ((a.vuelo || b.vuelo) && sinChoque(a, b))) continue;
      const ca = a._cp, cb = b._cp;
      let touched = false;
      for (let ia = 0; ia < ca.length; ia += 2) for (let ib = 0; ib < cb.length; ib += 2) {
        let nx = ca[ia] - cb[ib], nz = ca[ia + 1] - cb[ib + 1];
        const d = Math.hypot(nx, nz), min = a.r + b.r;
        if (d >= min || d < 1e-4) continue;
        nx /= d; nz /= d;
        const pen = min - d;
        // (al bus parado en el andén no lo corre un carro que lo roza: quedaría metido en la estación)
        const ma = enAnden(a) ? 1e9 : pesoDe(a), mb = enAnden(b) ? 1e9 : pesoDe(b);
        const wa = mb / (ma + mb), wb = ma / (ma + mb);
        a.pos.x += nx * pen * wa; a.pos.z += nz * pen * wa;
        b.pos.x -= nx * pen * wb; b.pos.z -= nz * pen * wb;
        touched = true;
        const rv = (a.vel.x - b.vel.x) * nx + (a.vel.z - b.vel.z) * nz;
        if (rv < 0) {
          const imp = -rv * 1.2;
          a.vel.x += nx * imp * wa; a.vel.z += nz * imp * wa;
          b.vel.x -= nx * imp * wb; b.vel.z -= nz * imp * wb;
          // golpe con su punto de contacto y hacia dónde entra en cada uno (para las abolladuras)
          const cx = ca[ia] - nx * a.r, cz = ca[ia + 1] - nz * a.r;
          golpea(a, b, imp, cx, cz, nx, nz, mb); golpea(b, a, imp, cx, cz, -nx, -nz, ma);
          // (el bus que lleva rato trabado contra un carro sigue empujando despacio; y al que va adelante no lo frena el que ya se detuvo a su costado)
          if (a.ai && !(a.metro && a.ai.stuck > 6) && !(b.ai && b.ai.pega === a)) a.ai.speed *= 1 - 0.6 * Math.min(1, 2 * wa); // (al pesado casi no lo frena)
          if (b.ai && !(b.metro && b.ai.stuck > 6) && !(a.ai && a.ai.pega === b)) b.ai.speed *= 1 - 0.6 * Math.min(1, 2 * wb);
          // un carro de la IA golpeado fuerte se queda detenido un rato
          if (imp > 6) { if (a.ai) a.ai.stuck = 0; if (b.ai) b.ai.stuck = 0; }
        }
      }
      if (touched) { a.sync(); b.sync(); }
    }
  }
}


function makeIguanaGeo() {
  const b = new Builder();
  const g = '#5f7d3a', d = '#4a6230', y = '#a8a24a';
  b.addGeometry(PRIM.box, M(0, 0.14, 0, 0.55, 0.18, 0.2), g);
  b.addGeometry(PRIM.box, M(0.36, 0.17, 0, 0.2, 0.13, 0.13), g);
  b.addGeometry(PRIM.box, M(0.08, 0.26, 0, 0.5, 0.05, 0.03), y); // cresta
  b.addGeometry(PRIM.box, M(-0.55, 0.1, 0, 0.6, 0.07, 0.07), d, 0); // cola
  b.addGeometry(PRIM.box, M(-0.95, 0.07, 0.03, 0.3, 0.05, 0.05), d, 0.2);
  for (const sx of [0.18, -0.15]) for (const sz of [-1, 1]) b.addGeometry(PRIM.box, M(sx, 0.06, sz * 0.15, 0.06, 0.12, 0.14, 0, sz * 0.5), d);
  return b.build();
}

// carril cerrado (cápsula de a a b con radio r): si el punto que el carro mira adelante cae encima, lo corre hacia el
// lado libre (el del punto de paso) para que pase rozando el cierre por el carril de al lado
export function closureSteer(v, list, tx, tz, speed) {
  const fx = Math.cos(v.heading), fz = Math.sin(v.heading), look = Math.min(26, 10 + speed * 1.4);
  const lx = v.pos.x + fx * look, lz = v.pos.z + fz * look;
  for (const c of list) {
    const ex = c.bx - c.ax, ez = c.bz - c.az, l2 = ex * ex + ez * ez || 1;
    const t = Math.max(0, Math.min(1, ((lx - c.ax) * ex + (lz - c.az) * ez) / l2));
    const px = c.ax + ex * t, pz = c.az + ez * t;
    if ((px - v.pos.x) * fx + (pz - v.pos.z) * fz < -c.r) continue; // ya lo pasó
    const clear = c.r + v.t.W / 2 + 0.7;
    let ox = lx - px, oz = lz - pz, d = Math.hypot(ox, oz);
    if (d >= clear) continue;
    if (d < 0.05) {
      const sgn = (tx - px) * -ez + (tz - pz) * ex >= 0 ? 1 : -1;
      ox = -ez * sgn; oz = ex * sgn; d = Math.hypot(ox, oz) || 1;
    }
    return { x: px + (ox / d) * clear, z: pz + (oz / d) * clear };
  }
  return null;
}
