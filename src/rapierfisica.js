// Física del carro que maneja el jugador, con Rapier (cuerpo rígido, suspensión y agarre por rueda).
//
// Este módulo no sabe nada del dibujo ni del resto del juego: recibe el mapa por `env` y devuelve cómo quedó el
// carro. Así se puede probar en Node (pipeline/prueba-rapier.mjs). Lo usa src/manejo.js.
//
//   env.heightAt(x, z)            altura del terreno
//   env.piso(x, z, ref)           (opcional) altura de lo dibujado: acera, bordillo, parterre
//   env.muros(x, z, r, f)         llama f(ax, az, bx, bz, agua) por cada pared cerca del punto; agua: es la orilla
//   env.vias(x, z, r)             pasos a desnivel y túneles cerca: { id, tunel, hw, w, S: [{ x, y, z, tx, tz, alto, g }] }
//   env.limites                   (opcional) { minX, maxX, minZ, maxZ }: el borde del mapa
//   env.version()                 (opcional) número que cambia cuando se cargan más calles cerca
//   env.capa(carro)               'suelo' | 'paso' | 'alto' | 'tunel' | 'hondo': en qué va el carro; deja en carro.yVia la
//                                 altura de su vía, o null
//   env.enVia()                   (opcional) la id de su vía, o null si va por el suelo
//   env.capaCola(q), env.enViaCola(), env.sueloCola(x, z)   (opcional) lo mismo para lo que arrastra, que puede ir todavía en la
//                                 rampa cuando el de adelante ya salió; y a qué altura queda el piso detrás de él
//
// Ejes: x y z como en el juego, y hacia arriba; el carro mira hacia su +x y su lado derecho es +z.

import { empuje, enCuesta } from './fichas.js';
import { SUELO, MURO, PASO, TUNEL, CARRO, OTRO, COLA, PASO2, TUNEL2, ORILLA, gr, cruz, rot } from './fisicabase.js';
import { Remolque, reparte, postura } from './quintarueda.js';
export { rot };

const G = 9.81;
const FILTRO = {
  suelo: SUELO | MURO | PASO | OTRO,
  paso: SUELO | MURO | PASO | OTRO, // en la rampa, todavía bajo
  alto: SUELO | PASO | OTRO, // sobre el puente: los edificios de abajo no cuentan
  tunel: MURO | TUNEL | OTRO, // bajando a la boca: ya no manda el terreno
  hondo: TUNEL | OTRO,
};
const LADO = 160, PASO_T = 5, NT = LADO / PASO_T; // retazo de terreno alrededor del carro
const CERCA = 62, LEJOS = 85; // paredes y barandas: se ponen a esta distancia y se quitan a la otra

export const KG = 1500; // lo que pesa un carro de masa 1 en el juego

// Peso, ejes, llantas y frenos de cada vehículo, a partir de lo que ya dice su tipo (actors.js) y de su manejo de hoy
// (h = handling(t)). ruedas: dónde están dibujadas [[x, z] × 4], si se sabe (las de adelante primero, z + y z -).
// ficha: la suya (fichaDe en fichas.js), con el motor, el peso con su carga, la tracción y lo demás que se ajusta en el panel.
// Con ella no cuentan agarre, giro, volante, freno, traccion ni cg de t.man, que dicen lo mismo; el resto de t.man, sí.
//
// t.man (opcional): el manejo propio de un modelo; en carmodels.js se escribe como `man: { … }` en su fila. Lo que no se
// pone queda igual que en todos los demás.
//   multiplican lo de su clase (1 = igual):
//     agarre   cuánto agarra de lado            giro     cuánto cierra la curva (y dobla la dirección)
//     volante  qué tan rápido responde          freno    cuánto frena
//     rolido   cuánto se ladea en la curva      inercia  cuánto le cuesta empezar y dejar de girar
//     resorte, comprime, rebota, barra          suspensión: dureza, amortiguador al bajar y al subir, barra estabilizadora
//     estab    control de estabilidad (0 = sin él: se cruza y hay que contravolantear)
//   valores directos:
//     delante (1), atras (1.1)   agarre de cada eje sobre el del carro: atrás menor que adelante, se va de cola
//     traccion (0.8)             parte del empuje que llevan las de adelante, de 0 (solo atrás) a 2 (solo adelante)
//     peso (0.02)                dónde cae el peso, en metros adelante (+) o atrás (-) del medio
//     (con cg por encima de 0.8 · medio ancho de vía / agarre se vuelca doblando; pipeline/mide-manejo.mjs dice cómo queda)
//     cg                         alto del centro de masa, m        subida (0.17)  recorrido hasta el tope, m
//     r (0.36)                   radio de la llanta, m             bajo (0.28)    dónde empieza la carrocería, m
export function specDe(t, h, ruedas = null, ficha = null) {
  const m = t.mass || 1, H = t.H || 1.5, moto = t.W < 1, alto = H > 2.3, art = !!t.art, p = t.man || {}, por = (k) => p[k] ?? 1;
  let L = t.L;
  if (art && t.circles) L = Math.min(L, 2 * (Math.max(...t.circles) + t.W / 2 + 0.05)); // solo el cuerpo de adelante
  if (!ruedas && t.remolque) { const [d, a] = t.remolque.ejes, z = t.W / 2 - 0.2; ruedas = [[d, z], [d, -z], [a, z], [a, -z]]; }
  if (!ruedas) {
    const d = alto && L > 7 ? L / 2 - 1.8 : moto ? L * 0.34 : L / 2 - 0.85, a = alto && L > 7 ? -L / 2 + 2.2 : -d, z = moto ? 0.42 : t.W / 2 - 0.12;
    ruedas = [[d, z], [d, -z], [a, z], [a, -z]];
  }
  // la moto de la Policía trae las suyas dibujadas en el medio (motopolicia.js): la física las pone a los lados, como en las demás motos
  if (moto && ruedas.every((q) => Math.abs(q[1]) < 0.05)) ruedas = ruedas.map(([x], i) => [x, i & 1 ? -0.42 : 0.42]);
  const bat = ruedas[0][0] - ruedas[2][0], dz = Math.abs(ruedas[0][1] - ruedas[1][1]);
  const via = dz || Math.abs(ruedas[2][1] - ruedas[3][1]) / 2; // con una sola rueda adelante (la mototaxi), la mitad de la de atrás
  const masa = ficha ? ficha.masa : KG * m, r = p.r ?? (moto ? 0.3 : alto ? 0.42 : 0.36);
  // agarre de lado: el del manejo de hoy, un poco menos porque ahora además se inclina y reparte el peso
  // (h.lat ya trae el agarre propio del modelo: se aparta para que el tope sea el de su clase)
  const mu = ficha ? ficha.mu : Math.max(0.72, Math.min(1.6, (h.lat / por('agarre') / G) * 0.88)) * por('agarre');
  // (el que va en la moto la equilibra: por eso ahí cuenta menos el alto)
  // el peso, bajo: doblando a fondo se inclina pero no se vuelca solo
  const cg = ficha ? ficha.cg * (moto ? 0.45 : 1) : p.cg ?? Math.min(H * 0.36, (0.8 * via) / 2 / mu);
  const frena = ficha ? ficha.frena : Math.min(20, (28 * h.brakeK) / por('freno')) * por('freno'); // m/s²
  // cargado se hunde y se mece más: los resortes son los del vehículo con media carga
  const blando = ficha ? Math.pow((ficha.vacio + masa) / 2 / masa, 0.6) : 1;
  const w2 = t.W * t.W, l2 = L * L, h2 = 1.7 + (alto ? 2 : 0);
  const s = {
    L, W: t.W, H, r, ruedas, masa, cg, moto, alto, bat, via,
    ix: (masa * (w2 + h2)) / 12, iy: ((masa * (l2 + w2)) / 12) * por('inercia'), iz: (masa * (l2 + h2)) / 12,
    k: ((masa * G) / 4 / 0.0976) * por('resorte') * blando, cComp: masa * 1.69 * por('comprime'), cReb: masa * 2.51 * por('rebota'), barra: (masa * (alto ? (ficha ? 8 : 14) : 7.7) * por('barra') * blando * blando) / por('rolido'), // resorte, amortiguador y barra estabilizadora
    subida: p.subida ?? 0.17, // recorrido hacia arriba antes del tope
    mu, muF: mu * 0.78, muL: ficha ? Math.max(frena / G / 0.9, mu) : Math.max(frena, (t.acc || 10) * 1.3) / G / 0.9, // agarre de lado, patinando y a lo largo
    vuelca: via / 2 / cg, // con cuántos g de lado se levanta de un costado
    ladea: ficha && !moto ? Math.max(0, Math.min(1, (1.2 - via / 2 / cg / mu) / 0.15)) : 0, // 0: no se vuelca doblando; 1: sí
    frena, reversa: ficha ? Math.min(30, frena * 1.6) : 30, mano: ficha ? Math.min(9, frena * 0.8) : 9,
    ev: !!t.ev, ficha, tope: ficha ? Math.max(1, masa / (KG * m)) : 1,
    del: p.delante ?? 1, atr: p.atras ?? 1.1, trac: ficha ? ficha.trac : p.traccion ?? 0.8, cx: p.peso ?? 0.02, estab: por('estab'),
    bajo: p.bajo ?? (moto ? 0.3 : alto ? (L > 7 ? 0.5 : 0.36) : 0.28),
    vira: Math.min(0.85, ficha ? Math.atan(bat / Math.max(0.9, ficha.giro - 0.55)) : Math.atan(bat / (4.2 + Math.max(0, L - 4.4) * 0.35)) * por('giro')), // lo que doblan las ruedas de adelante
  };
  return t.remolque && ficha ? conRemolque(s, t, ficha) : s;
}
// El que arrastra algo (t.remolque, quintarueda.js): `masa`, el motor y los resortes siguen siendo los del conjunto; el cuerpo de
// adelante se queda con su parte del peso (`propia`) y cada eje con lo que carga (`ejes`, 1: un cuarto del conjunto por rueda)
function conRemolque(s, t, ficha) {
  const { ma, cg, ejes, rem } = reparte(t, ficha, s), k = ma / s.masa;
  // se vuelcan juntos, y el de atrás va más alto: en la curva aguantan lo que aguante él, con la ayuda del de adelante
  const vuelca = Math.min(s.vuelca, (1.05 * rem.via) / 2 / rem.cg);
  return { ...s, vuelca, propia: ma, cgPropio: cg, ejes: ejes.map((e) => (2 * e) / s.masa), rem, ix: s.ix * k, iy: s.iy * k, iz: s.iz * k };
}
// el Deepal S05 del personaje (carmodels.js y public/carros3d/m_deepal_s05.json), para las pruebas en Node
export const PROPIO = specDe({ L: 4.62, W: 1.9, H: 1.6, mass: 1.265, acc: 12, max: 42, grip: 9, ev: true }, { lat: 16.7, brakeK: 0.65 }, [[1.4276, 0.8165], [1.4276, -0.8165], [-1.4484, 0.8165], [-1.4484, -0.8165]]);

// En qué vía va el carro (elevated.js) y a qué altura queda. Pasada la punta de su vía toma la que empieza ahí mismo (la
// rampa de Loja y la de José Julián Coronel): si siguiera con la que ya terminó, quedaría debajo de la siguiente.
const pasada = (p, q) => (q.s <= 0.01 || q.s >= p.L - 0.01) && q.d * q.d - q.lat * q.lat > 0.09;
export function elegirVia(elevated, v) {
  const { x, z } = v.pos, y0 = v.y, y = elevated.surface(v);
  if (!v.el || !pasada(v.el, v.elQ)) return y;
  const g = y - v.lift;
  for (const [p, idx] of elevated.near(x, z) || []) {
    const q = p !== v.el && elevated.project(p, x, z, idx);
    if (!q || Math.abs(q.lat) > p.hw || q.s < p.sA || q.s > p.sB || pasada(p, q)) continue;
    const h = elevated.yAt(p, q.s, x, z);
    if (Math.abs(h - y0) < 0.9) { v.el = p; v.elQ = q; v.lift = h - g; return h; }
  }
  v.el = null; v.elQ = null; v.lift = 0;
  return g;
}

export class FisicaCarro {
  constructor(R, env, spec = PROPIO) {
    this.R = R; this.env = env; this.s = spec;
    const w = (this.w = new R.World({ x: 0, y: -G, z: 0 }));
    w.integrationParameters.maxCcdSubsteps = 1;
    this.sag = (spec.masa * G) / 4 / spec.k; // cuánto baja la suspensión con el peso
    const b = (this.b = w.createRigidBody(R.RigidBodyDesc.dynamic().setCanSleep(false).setCcdEnabled(true).setLinearDamping(0).setAngularDamping(0.12)));
    // carrocería, con los bordes redondeados para no engancharse en las uniones: los carros llevan una caja baja y la
    // cabina; los altos, una sola caja
    const g = gr(CARRO, FILTRO.suelo), box = (hx, y0, y1, hz, rr, x) => w.createCollider(
      R.ColliderDesc.roundCuboid(hx - rr, (y1 - y0) / 2 - rr, hz - rr, rr).setTranslation(x, (y0 + y1) / 2, 0).setDensity(0).setFriction(0.3).setRestitution(0.12).setCollisionGroups(g), b);
    const hx = spec.L / 2 - 0.05, hz = spec.W / 2 - 0.02;
    this.cols = spec.moto ? [box(hx, spec.bajo, spec.H, hz, 0.1, 0)] : spec.alto ? [box(hx, spec.bajo, spec.H, hz, 0.1, 0)]
      : [box(hx, spec.bajo, Math.min(1, spec.H - 0.3), hz, 0.1, 0), box(spec.L * 0.273, spec.H - 0.7, spec.H - 0.02, spec.W / 2 - 0.14, 0.12, -0.057 * spec.L)];
    b.setAdditionalMassProperties(spec.propia ?? spec.masa, { x: spec.cx, y: spec.cgPropio ?? spec.cg, z: 0 }, { x: spec.ix, y: spec.iy, z: spec.iz }, { x: 0, y: 0, z: 0, w: 1 }, true);
    this.ruedas = spec.ruedas.map(([x, z], i) => ({ x, z, del: i < 2, p: spec.ejes ? spec.ejes[i >> 1] : 1, comp: this.sag, toca: false, N: 0, desl: 0, giro: 0, hub: spec.r, piso: null }));
    this.fijos = w.createRigidBody(R.RigidBodyDesc.fixed());
    if (env.limites) { // el borde del mapa
      const { minX, maxX, minZ, maxZ } = env.limites, cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2, a = (maxX - minX) / 2 + 9, d = (maxZ - minZ) / 2 + 9;
      for (const [x, z, p, q] of [[minX - 4, cz, 4, d], [maxX + 4, cz, 4, d], [cx, minZ - 4, a, 4], [cx, maxZ + 4, a, 4]]) w.createCollider(R.ColliderDesc.cuboid(p, 400, q).setTranslation(x, 0, z).setFriction(0.25).setCollisionGroups(gr(MURO | PASO | TUNEL, CARRO | OTRO)), this.fijos);
    }
    this.cola = null; // el cuerpo de atrás de un articulado que no trae `remolque`
    this.muros = new Map(); this.vias = new Map(); this.otros = new Map();
    this.ray = new R.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
    this.golpes = []; // { dv, nx, nz, x, z } de este cuadro
    this.capa = 'suelo'; this.filtro = FILTRO.suelo;
    this.dir = 0; this.ms = 0; this.nCol = 0;
    this.pos = { x: 0, y: 0, z: 0 }; this.q = { x: 0, y: 0, z: 0, w: 1 };
    this.vel = { x: 0, y: 0, z: 0 }; this.heading = 0; this.yawRate = 0; this.up = 1; this.slip = 0; this.derrapa = false; this.enPiso = 4;
    this.tc = null; this.ec = null; this.cuesta = 0;
    this.rem = spec.rem ? new Remolque(this) : null; // lo que arrastra, con su propio peso
  }

  // Qué puentes y rampas cuentan. El carro va por el suyo (el que dice elevated.js). Donde dos se juntan a la misma altura,
  // el otro no cuenta mientras esté a su nivel o tan poco más arriba que un bus lo tocaría; si pasa bien por arriba o por
  // abajo, sí. Y para el que va por el suelo no cuenta ninguno, como en el manejo de hoy: hay calles que salen por
  // debajo de una rampa todavía baja (la boca del túnel del Carmen y la rampa de Loja). Las columnas son
  // solo dibujo: por donde están pasan el tráfico y la línea del GPS, y desde arriba la losa las tapa.
  cruces() {
    const env = this.env, rem = this.rem, id = env.enVia ? env.enVia() : undefined, { x, y, z } = this.pos;
    const sobra = (k, e, id, { x, y, z }) => {
      if (id === null) return !e.v.tunel;
      if (id === undefined || k === id) return false;
      for (const q of e.v.S) { const dx = q.x - x, dz = q.z - z; if (dx * dx + dz * dz < 400 && q.y - y > -2.6 && q.y - y < 5.2) return true; }
      return false;
    };
    for (const [k, e] of this.vias) {
      const off = sobra(k, e, id, this.pos), off2 = rem ? sobra(k, e, env.enViaCola ? env.enViaCola() : id, rem.pos) : off;
      if (off === e.off && off2 === e.off2) continue;
      e.off = off; e.off2 = off2;
      this.sirve(e, e.c);
      for (const l of e.b.values()) for (const c of l) this.sirve(e, c);
    }
    // recién sube a una vía que en ese punto ya va un poco más alta que él: queda encima y no debajo de la calzada
    const v = this.yVia;
    if (id !== null && id !== undefined && v !== null && v !== undefined && v - y > (id === this.idAnt ? 0.5 : 0.12) && v - y < 1.6) {
      this.b.setTranslation({ x, y: v + 0.03, z }, true);
      this.leer();
    }
    this.idAnt = id;
  }

  // si esa calzada o baranda cuenta para el vehículo y para lo que arrastra
  sirve(e, c) {
    c.setEnabled(!(e.off && e.off2));
    if (!this.rem) return;
    const t = e.v.tunel;
    c.setCollisionGroups(gr((e.off ? 0 : t ? TUNEL : PASO) | (e.off2 ? 0 : t ? TUNEL2 : PASO2), CARRO | COLA));
  }

  destruir() { this.w.free(); this.w = null; }

  // atras: hacia dónde mira lo que arrastra (si no se dice, va derecho detrás)
  poner(x, y, z, h, vx = 0, vz = 0, atras = h) {
    const b = this.b, rem = this.rem, env = this.env;
    b.setTranslation({ x, y: y + 0.03, z }, true);
    b.setRotation({ x: 0, y: Math.sin(-h / 2), z: 0, w: Math.cos(h / 2) }, true);
    // con remolque, además, apoyado según la pendiente que hay debajo: los dos tienen que quedar enganchados
    const suelo = env.sueloCola ? (a, o) => env.sueloCola(a, o) : (a, o) => env.heightAt(a, o), alza = rem ? y - suelo(x, z) : 0;
    if (rem) {
      const c = Math.cos(h), n = Math.sin(h), [[x1, z1], , [x2]] = this.s.ruedas, k = Math.abs(z1), e = (a, o) => suelo(x + c * a - n * o, z + n * a + c * o);
      b.setRotation(postura(h, Math.max(-0.5, Math.min(0.5, (e(x1, 0) - e(x2, 0)) / (x1 - x2))), Math.max(-0.6, Math.min(0.6, (e(0, k) - e(0, -k)) / 2 / k))), true);
    }
    b.setLinvel({ x: vx, y: 0, z: vz }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true);
    for (const r of this.ruedas) { r.comp = this.sag; r.piso = null; }
    this.cuesta = 0;
    this.leer();
    if (rem) rem.poner(atras, vx, vz, (a, o) => suelo(a, o) + alza);
    this.entorno(true);
  }

  // ---------- el mapa alrededor del carro ----------
  entorno(ya = false) {
    const R = this.R, w = this.w, { x, z } = this.pos;
    if (ya || !this.tc || Math.abs(x - this.tc.x) > LADO / 2 - 45 || Math.abs(z - this.tc.z) > LADO / 2 - 45) {
      const cx = Math.round(x / 10) * 10, cz = Math.round(z / 10) * 10, h = new Float32Array((NT + 1) * (NT + 1));
      for (let j = 0; j <= NT; j++) for (let i = 0; i <= NT; i++) h[i + j * (NT + 1)] = this.env.heightAt(cx - LADO / 2 + j * PASO_T, cz - LADO / 2 + i * PASO_T);
      const c = w.createCollider(R.ColliderDesc.heightfield(NT, NT, h, { x: LADO, y: 1, z: LADO }).setTranslation(cx, 0, cz).setFriction(0.5).setCollisionGroups(gr(SUELO, CARRO | COLA)), this.fijos);
      if (this.tc) w.removeCollider(this.tc.c, false);
      this.tc = { x: cx, z: cz, c };
    }
    const ver = this.env.version ? this.env.version() : 0;
    if (!ya && this.ec && ver === this.ec.ver && Math.hypot(x - this.ec.x, z - this.ec.z) < 10) return;
    this.ec = { x, z, ver };
    // paredes de edificios y orillas
    this.env.muros(x, z, CERCA, (ax, az, bx, bz, agua) => {
      const k = ax + ',' + az + ',' + bx + ',' + bz;
      if (this.muros.has(k)) return;
      const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz);
      if (l < 0.05) return;
      // solo lo que queda cerca, aunque la pared sea larga
      const mx = (ax + bx) / 2, mz = (az + bz) / 2, y0 = Math.min(this.env.heightAt(ax, az), this.env.heightAt(bx, bz)) - 1.5, y1 = Math.max(this.env.heightAt(ax, az), this.env.heightAt(bx, bz)) + 7;
      this.muros.set(k, { x: mx, z: mz, l, c: this.caja(l / 2, (y1 - y0) / 2, 0.12, mx, (y0 + y1) / 2, mz, Math.atan2(-dz, dx), 0, agua ? MURO | ORILLA : MURO) });
    });
    for (const [k, m] of this.muros) if (Math.hypot(m.x - x, m.z - z) > LEJOS + m.l / 2) { w.removeCollider(m.c, false); this.muros.delete(k); }
    // pasos a desnivel y túneles: la calzada entera, y las barandas cercanas
    const cerca = new Set();
    for (const v of this.env.vias(x, z, LEJOS)) {
      cerca.add(v.id);
      let e = this.vias.get(v.id);
      const g = v.tunel ? TUNEL : PASO;
      if (!e) {
        const n = v.S.length, p = new Float32Array(n * 6), t = new Uint32Array((n - 1) * 6);
        v.S.forEach((q, i) => p.set([q.x - q.tz * v.hw, q.y, q.z + q.tx * v.hw, q.x + q.tz * v.hw, q.y, q.z - q.tx * v.hw], i * 6));
        for (let i = 0; i < n - 1; i++) { const a = i * 2; t.set([a, a + 2, a + 1, a + 1, a + 2, a + 3], i * 6); }
        e = { c: w.createCollider(R.ColliderDesc.trimesh(p, t).setFriction(0.5).setCollisionGroups(gr(g, CARRO)), this.fijos), v, b: new Map(), off: false, off2: false };
        if (this.rem) this.sirve(e, e.c);
        this.vias.set(v.id, e);
      }
      for (let i = 0; i < v.S.length - 1; i++) {
        const A = v.S[i], B = v.S[i + 1], mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2, d = Math.hypot(mx - x, mz - z);
        const ya = e.b.get(i);
        if (d > LEJOS) { if (ya) { for (const c of ya) w.removeCollider(c, false); e.b.delete(i); } continue; }
        if (ya || d > CERCA) continue;
        const l = [];
        if (v.tunel ? A.alto < -1.2 || B.alto < -1.2 : A.alto >= 0.6 || B.alto >= 0.6) for (const sd of [-1, 1]) {
          const k = sd > 0 ? 1 : 0;
          if ((A.abre && A.abre[k]) || (B.abre && B.abre[k])) continue; // por ahí entra o sale otra vía a la misma altura
          const off = sd * (v.tunel ? v.w / 2 + 1.1 : v.w / 2 + 0.7);
          const ax = A.x - A.tz * off, az = A.z + A.tx * off, bx = B.x - B.tz * off, bz = B.z + B.tx * off, L = Math.hypot(bx - ax, bz - az);
          // la baranda baja hasta el suelo mientras la rampa es baja: por debajo no se cuela un carro
          const up = v.tunel ? 5.5 : 1.0, dn = v.tunel ? 0.5 : Math.min(A.alto, B.alto) < 2 ? Math.max(A.alto, B.alto) + 0.3 : 1.1;
          l.push(this.caja(L / 2 + 0.06, (up + dn) / 2, 0.22, (ax + bx) / 2, (A.y + B.y) / 2 + (up - dn) / 2, (az + bz) / 2, Math.atan2(-(bz - az), bx - ax), Math.atan2(B.y - A.y, L), g));
        }
        if (e.off || this.rem) for (const c of l) this.sirve(e, c);
        e.b.set(i, l);
      }
    }
    for (const [k, e] of this.vias) if (!cerca.has(k)) {
      w.removeCollider(e.c, false);
      for (const l of e.b.values()) for (const c of l) w.removeCollider(c, false);
      this.vias.delete(k);
    }
    this.nCol = w.colliders.len();
  }

  caja(hx, hy, hz, x, y, z, yaw, pitch, g) {
    const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cp = Math.cos(pitch / 2), sp = Math.sin(pitch / 2);
    return this.w.createCollider(this.R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setRotation({ x: sy * sp, y: sy * cp, z: cy * sp, w: cy * cp })
      .setFriction(0.25).setRestitution(0.1).setCollisionGroups(gr(g, CARRO | OTRO | COLA)), this.fijos);
  }

  // ---------- los demás carros ----------
  // Mientras nadie los toca siguen su propio manejo (se copia su lugar y su velocidad). Al golpearlos los mueve Rapier
  // hasta que se detienen. Van de pie siempre: no se vuelcan.
  // o: { id, x, y, z, h, vx, vz, L, W, H, kg (o masa: 1 = 1500 kg), fijo }
  ponerOtros(lista) {
    const R = this.R, vivos = new Set();
    for (const o of lista) {
      vivos.add(o.id);
      let e = this.otros.get(o.id);
      if (!e) {
        const b = this.w.createRigidBody((o.fijo ? R.RigidBodyDesc.kinematicVelocityBased() : R.RigidBodyDesc.dynamic()).setGravityScale(0).setCanSleep(false)
          .enabledTranslations(true, false, true).enabledRotations(false, true, false));
        const m = o.kg || KG * o.masa, c = this.w.createCollider(R.ColliderDesc.roundCuboid(o.L / 2 - 0.15, o.H / 2 - 0.25, o.W / 2 - 0.15, 0.1).setTranslation(0, o.H / 2 + 0.05, 0)
          .setDensity(0).setFriction(0.3).setRestitution(0.15).setCollisionGroups(gr(OTRO, CARRO | COLA | OTRO | MURO)), b);
        if (!o.fijo) b.setAdditionalMassProperties(m, { x: 0, y: 0.6, z: 0 }, { x: m, y: (m / 12) * (o.L * o.L + o.W * o.W), z: m }, { x: 0, y: 0, z: 0, w: 1 }, true);
        e = { b, c, m, suelto: false, t: 0, dv: 0 };
        this.otros.set(o.id, e);
      }
      e.o = o;
      if (!e.suelto) {
        e.b.setTranslation({ x: o.x, y: o.y, z: o.z }, true);
        e.b.setRotation({ x: 0, y: Math.sin(-o.h / 2), z: 0, w: Math.cos(o.h / 2) }, true);
        e.b.setLinvel({ x: o.vx, y: 0, z: o.vz }, true); e.b.setAngvel({ x: 0, y: 0, z: 0 }, true);
      }
      e.dv = 0; e.toque = false; e.mio = false; e.rel = 0; e.yo = 0; e.sx = 0; e.sz = 0; // yo: lo que perdió el del jugador contra este, sumando los pasos del cuadro
    }
    for (const [k, e] of this.otros) if (!vivos.has(k)) { this.w.removeRigidBody(e.b); this.otros.delete(k); }
  }

  // el cuerpo de atrás de un bus articulado o un tráiler: lo lleva el juego, y aquí empuja a los demás carros
  // q: { x, y, z, h, vx, vz, L, W, H }
  ponerCola(q) {
    if (!q) { if (this.cola) { this.w.removeRigidBody(this.cola); this.cola = null; } return; }
    const R = this.R;
    if (!this.cola) {
      this.cola = this.w.createRigidBody(R.RigidBodyDesc.kinematicVelocityBased());
      this.w.createCollider(R.ColliderDesc.roundCuboid(q.L / 2 - 0.15, q.H / 2 - 0.25, q.W / 2 - 0.15, 0.1).setTranslation(0, q.H / 2 + 0.05, 0).setFriction(0.3).setCollisionGroups(gr(COLA, OTRO)), this.cola);
    }
    this.cola.setTranslation({ x: q.x, y: q.y, z: q.z }, true);
    this.cola.setRotation({ x: 0, y: Math.sin(-q.h / 2), z: 0, w: Math.cos(q.h / 2) }, true);
    this.cola.setLinvel({ x: q.vx, y: 0, z: q.vz }, true);
  }

  // alguien le cambió la velocidad desde afuera (un cono, una misión que lo detiene)
  frenar(vx, vz) { const v = this.b.linvel(); this.b.setLinvel({ x: vx, y: v.y, z: vz }, true); if (!vx && !vz) this.b.setAngvel({ x: 0, y: 0, z: 0 }, true); this.leer(); if (this.rem) this.rem.frenar(vx, vz); }

  // ---------- un cuadro ----------
  // c: { gas -1..1, dir -1..1, freno, max, acc }
  paso(dt, c) {
    if (!(dt > 0)) return;
    const t0 = performance.now();
    this.golpes.length = 0;
    this.entorno();
    const capa = (this.capa = this.env.capa ? this.env.capa(this) : 'suelo'), f = FILTRO[capa];
    if (f !== this.filtro) { this.filtro = f; for (const q of this.cols) q.setCollisionGroups(gr(CARRO, f)); }
    if (this.rem) this.rem.cuadro(this.env);
    this.cruces();
    // la acera y lo demás que está dibujado encima del terreno (una vez por cuadro, por rueda)
    if (this.env.piso && (capa === 'suelo')) for (const r of this.ruedas) {
      const p = this.punto(r.x, 0, r.z);
      r.piso = this.env.piso(p.x, p.z, p.y);
    } else for (const r of this.ruedas) r.piso = null;
    const n = Math.max(1, Math.round(dt * 120)), h = dt / n;
    this.w.timestep = h;
    for (let i = 0; i < n; i++) this.sub(h, c);
    for (const e of this.otros.values()) if (e.suelto) {
      const v = e.b.linvel();
      e.t += dt;
      if ((Math.hypot(v.x, v.z) < 0.35 && e.t > 0.4) || (e.o.vivo && e.t > 0.9)) e.suelto = false; // el que tiene conductor vuelve a manejar
    }
    this.ms = performance.now() - t0;
  }

  punto(x, y, z) { // de coordenadas del carro a las del mundo
    const v = rot(this.q, x, y, z);
    return { x: v.x + this.pos.x, y: v.y + this.pos.y, z: v.z + this.pos.z };
  }

  sub(h, c) {
    const s = this.s, b = this.b, w = this.w, ray = this.ray;
    const F = rot(this.q, 1, 0, 0), U = rot(this.q, 0, 1, 0), D = rot(this.q, 0, 0, 1), cm = b.worldCom(), lv = this.vel3, av = this.av;
    const vf = lv.x * F.x + lv.y * F.y + lv.z * F.z, sp = Math.abs(vf);
    // volante: a más velocidad, menos giro; el justo para llegar al límite de las llantas
    // y el que se puede volcar dobla despacio sin levantarse; de unos 60 km/h en adelante, si le mandan todo el volante, se vuelca
    const muV = s.ladea ? s.mu + (Math.min(s.mu, s.vuelca * (0.55 + 0.8 * Math.max(0, Math.min(1, (sp - 13) / 5)))) - s.mu) * s.ladea : s.mu;
    const tope = Math.min(s.vira, Math.atan((s.bat * 1.05 * muV * G) / Math.max(1, sp * sp)) + 0.1 * (muV / s.mu) ** 2);
    this.dir = c.dir * tope;
    // motor (el mismo empuje y la misma máxima del manejo de hoy) y frenos, en m/s²
    let gas = 0, freno = 0;
    const fi = s.ficha;
    this.cuesta += (F.y - this.cuesta) * Math.min(1, h * 5); // la subida, sin el cabeceo del arranque
    if (c.gas > 0) {
      if (vf < -0.5) freno = s.reversa * c.gas;
      else if (fi) gas = enCuesta(fi, empuje(fi, vf, c.max, c.k ?? 1) * c.gas, this.cuesta, vf, c.gas);
      else { const fr = Math.max(0, vf) / c.max; gas = c.acc * c.gas * (s.ev ? 1 - fr * fr * fr : 1 - fr) * (vf < 4 && !s.ev ? 1.25 : 1); }
    } else if (c.gas < 0) {
      if (vf > 0.5) freno = -c.gas * s.frena;
      else if (fi) gas = -enCuesta(fi, Math.min(8, empuje(fi, 0, c.max, c.k ?? 1) * 0.6) * -c.gas * Math.max(0, 1 + vf / 9), -this.cuesta, vf, -c.gas);
      else gas = c.acc * 0.6 * c.gas * (1 + Math.min(0, vf) / 9);
    }
    // sin acelerar se frena solo, casi como hoy; el freno de mano, además de trancar atrás, frena adelante
    const suelta = c.gas ? 0 : Math.min(10, 0.6 + 0.7 * sp), adel = c.freno ? s.mano : 0;
    const quieto = c.freno && Math.hypot(lv.x, lv.y, lv.z) < 0.25;
    let toca = 0, nx = 0, ny = 0, nz = 0, desl = 0;
    // suspensión
    const alto = 0.35, largo = alto + this.sag + s.r;
    for (const r of this.ruedas) {
      const o = this.punto(r.x, s.r + alto, r.z);
      ray.origin.x = o.x; ray.origin.y = o.y; ray.origin.z = o.z; ray.dir.x = -U.x; ray.dir.y = -U.y; ray.dir.z = -U.z;
      const hit = w.castRayAndGetNormal(ray, largo + 0.3, true, undefined, gr(0xffff, this.filtro & ~(MURO | OTRO)), undefined, b);
      let d = hit ? hit.timeOfImpact : 9, N = hit ? hit.normal : null;
      if (N && N.y < 0) N = { x: -N.x, y: -N.y, z: -N.z };
      if (r.piso !== null && U.y > 0.5) {
        const dp = (o.y - r.piso) / U.y; // la acera, el bordillo
        if (dp < d && dp > 0.05 && dp > d - 0.45) { d = dp; N = N || { x: 0, y: 1, z: 0 }; }
      }
      const comp = largo - d;
      r.toca = comp > 0 && !!N && N.y > 0.35 && (N.x * U.x + N.y * U.y + N.z * U.z) > 0.3;
      r.comp = r.toca ? Math.min(comp, this.sag + s.subida + 0.12) : 0;
      r.hub = s.r - this.sag + r.comp; r.n = N; r.d = d; r.o = o;
      if (r.toca) { toca++; nx += N.x; ny += N.y; nz += N.z; }
    }
    this.enPiso = toca;
    // con ficha, la fuerza del motor se reparte entre las ruedas que empujan, según el peso que lleva cada una
    let emp = 0, jala = 0;
    if (fi && gas) for (const r of this.ruedas) if (r.toca && (r.del ? s.trac : 2 - s.trac)) emp += r.N;
    for (let i = 0; i < 4; i++) {
      const r = this.ruedas[i];
      const n0 = r.N;
      r.N = 0; r.desl = 0;
      if (!r.toca) continue;
      const par = this.ruedas[i ^ 1], N = r.n;
      const px = r.o.x - U.x * r.d, py = r.o.y - U.y * r.d, pz = r.o.z - U.z * r.d;
      const rx = px - cm.x, ry = py - cm.y, rz = pz - cm.z;
      // velocidad del punto donde apoya
      const vx = lv.x + av.y * rz - av.z * ry, vy = lv.y + av.z * rx - av.x * rz, vz = lv.z + av.x * ry - av.y * rx;
      const vn = vx * N.x + vy * N.y + vz * N.z;
      let fn = (s.k * r.comp - vn * (vn < 0 ? s.cComp : s.cReb) + s.barra * (r.comp - (par.toca ? par.comp : 0))) * r.p;
      const pas = r.comp - this.sag - s.subida;
      if (pas > 0) fn += 260000 * s.tope * r.p * pas; // tope de goma
      fn = Math.max(0, Math.min(fn, s.masa * G * 2.2));
      r.N = fn;
      // hacia dónde rueda, sobre el piso
      const st = r.del ? this.dir : 0, cs = Math.cos(st), sn = Math.sin(st);
      let ax = F.x * cs + D.x * sn, ay = F.y * cs + D.y * sn, az = F.z * cs + D.z * sn;
      const an = ax * N.x + ay * N.y + az * N.z;
      ax -= N.x * an; ay -= N.y * an; az -= N.z * an;
      const al = Math.hypot(ax, ay, az) || 1; ax /= al; ay /= al; az /= al;
      const lx = ay * N.z - az * N.y, ly = az * N.x - ax * N.z, lz = ax * N.y - ay * N.x; // derecha
      const vL = vx * ax + vy * ay + vz * az, vS = vx * lx + vy * ly + vz * lz;
      const lim = (s.masa / 4 / h) * 0.45 * r.p; // lo que alcanza para detener el punto en este paso, sin pasarse
      const tope = s.mu * fn * (r.del ? s.del : s.atr); // las de atrás agarran un poco más: antes de trompear, se abre
      const topeL = s.muL * fn; // a lo largo
      let fl = 0, fs = 0;
      if (c.freno && !r.del) {
        // freno de mano: ruedas de atrás trancadas, resbalan hacia donde vaya el carro
        const v = Math.hypot(vL, vS) || 1e-6, m = Math.min(s.muF * 0.8 * fn, v * lim);
        fl = (-vL / v) * m; fs = (-vS / v) * m;
        r.trancada = true;
      } else {
        r.trancada = false;
        const parte = fn / G; // cada rueda empuja y frena según el peso que lleva
        const fr = Math.max(freno, adel);
        if (fr || (c.freno && sp < 1)) fl = -Math.sign(vL) * Math.min(sp < 1 ? topeL : fr * parte, topeL, Math.abs(vL) * lim);
        else if (gas && fi) {
          if (emp && (r.del ? s.trac : 2 - s.trac)) { const m = s.mu * 1.65 * fn; fl = Math.max(-m, Math.min(m, (s.masa * gas * n0) / emp)); jala += fl; }
        } else if (gas) fl = Math.max(-0.95 * topeL, Math.min(0.95 * topeL, gas * parte * (r.del ? s.trac : 2 - s.trac)));
        else fl = -Math.sign(vL) * Math.min(parte * suelta, topeL, Math.abs(vL) * lim); // rodadura
        const a = Math.atan2(Math.abs(vS), Math.abs(vL) + 0.6);
        const libre = Math.sqrt(1 - Math.min(0.75, 0.7 * (fl / (topeL || 1)) ** 2)); // frenando a fondo dobla menos, pero dobla
        fs = -Math.sign(vS) * Math.min(tope * libre * cruz(a), Math.abs(vS) * lim);
        if (a > 0.2 && Math.abs(vS) > 1.5) r.desl = Math.abs(vS);
      }
      if (r.trancada) r.desl = Math.hypot(vL, vS);
      desl = Math.max(desl, r.desl);
      r.giro += r.trancada ? 0 : (vL / s.r) * h;
      const ix = (N.x * fn + ax * fl + lx * fs) * h, iy = (N.y * fn + ay * fl + ly * fs) * h, iz = (N.z * fn + az * fl + lz * fs) * h;
      b.applyImpulseAtPoint({ x: ix, y: iy, z: iz }, { x: px, y: py, z: pz }, true);
    }
    if (this.rem && jala) { // el motor del juego tira el doble que uno de verdad: que la carga no le levante las ruedas de adelante
      const t = -jala * (s.rem.masa / s.masa) * s.rem.alto * 0.8 * h;
      b.applyTorqueImpulse({ x: D.x * t, y: D.y * t, z: D.z * t }, true);
    }
    // control de estabilidad, como el de los carros de hoy: si gira más de lo que aguantan las llantas, lo calma.
    // Con el freno de mano se apaga y el carro derrapa a gusto.
    if (toca > 2 && !c.freno && sp > 4) {
      const wy = av.x * U.x + av.y * U.y + av.z * U.z, m = Math.min(2.4, (0.92 * muV * G) / sp), vD = lv.x * D.x + lv.y * D.y + lv.z * D.z;
      let t = Math.abs(wy) > m ? (Math.sign(wy) * m - wy) * 7 : 0;
      const be = Math.atan2(vD, sp); // cuánto va cruzado
      if (Math.abs(be) > 0.09) t -= (be - Math.sign(be) * 0.09) * 9;
      t *= s.iy * h * s.estab;
      b.applyTorqueImpulse({ x: U.x * t, y: U.y * t, z: U.z * t }, true);
    }
    if (s.moto) { // el que va en la moto la mantiene parada
      const lx = -U.z, lz = U.x, wr = av.x * F.x + av.y * F.y + av.z * F.z, e = lx * F.x + lz * F.z, t = (e * 90 - wr * 14) * s.ix * h;
      b.applyTorqueImpulse({ x: F.x * t, y: F.y * t, z: F.z * t }, true);
    }
    // aire, y el freno de mano sostiene el carro en la cuesta
    const v2 = Math.hypot(lv.x, lv.y, lv.z), k = -0.0011 * v2 * h * s.masa;
    b.applyImpulse({ x: lv.x * k, y: lv.y * k, z: lv.z * k }, true);
    if (quieto && toca > 2) {
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      const m = (s.propia ?? s.masa) * G * h * 0.998;
      b.applyImpulse({ x: -nx * ny * m, y: m - ny * ny * m, z: -nz * ny * m }, true);
    }
    if (this.rem) this.rem.sub(h, { freno, mano: adel, suelta, quieto });
    for (const e of this.otros.values()) {
      if (e.suelto) { // las llantas del otro lo van frenando
        const v = e.b.linvel(), l = Math.hypot(v.x, v.z), q = l > 0 ? Math.max(0, l - 11.5 * h) / l : 0;
        e.b.setLinvel({ x: v.x * q, y: 0, z: v.z * q }, true);
        const a = e.b.angvel().y; e.b.setAngvel({ x: 0, y: Math.sign(a) * Math.max(0, Math.abs(a) - 3.2 * h), z: 0 }, true);
      }
      const v = e.b.linvel(); e.vx = v.x; e.vz = v.z; e.rel = Math.max(e.rel, Math.hypot(v.x - lv.x, v.z - lv.z)); // qué tan rápido se acercan
    }
    const v0 = b.linvel();
    w.step();
    // Un golpe no puede cambiar la velocidad más de lo que permite la rapidez con que se encontraron: si dos carros
    // quedaron metidos uno en otro (o contra una pared), Rapier los separa a la fuerza y eso no es un choque.
    let rel = Math.hypot(v0.x, v0.z);
    const con = [];
    for (const e of this.otros.values()) {
      if (e.o.fijo) { if (this.tocado(e.c)) { e.mio = true; con.push(e); rel = Math.max(rel, e.rel); } continue; }
      const v = e.b.linvel(), d = Math.hypot(v.x - e.vx, v.z - e.vz), m = 1.35 * e.rel + 0.6;
      if (d <= 0.12) { if (e.m > this.s.masa && this.tocado(e.c)) { e.mio = true; con.push(e); rel = Math.max(rel, e.rel); } continue; }
      if (this.tocado(e.c)) { e.mio = true; con.push(e); rel = Math.max(rel, e.rel); }
      const k = Math.min(1, m / d), q = d * k;
      if (k < 1) e.b.setLinvel({ x: e.vx + (v.x - e.vx) * k, y: 0, z: e.vz + (v.z - e.vz) * k }, true);
      e.toque = true; if (q > 1.3 || (!e.o.vivo && q > 0.5)) { if (!e.suelto) e.t = 0; e.suelto = true; }
      if (q > e.dv) { e.dv = q; e.nx = (v.x - e.vx) / d; e.nz = (v.z - e.vz) / d; }
    }
    let v1 = b.linvel();
    const m = 1.35 * rel + 0.6, D0 = Math.hypot(v1.x - v0.x, v1.z - v0.z);
    if (D0 > m) b.setLinvel({ x: v0.x + ((v1.x - v0.x) * m) / D0, y: v1.y, z: v0.z + ((v1.z - v0.z) * m) / D0 }, true);
    this.leer(); v1 = this.vel3;
    if (this.rem) this.rem.leer();
    // lo que cambió la velocidad sin que fueran llantas ni gravedad: un golpe
    const dx = v1.x - v0.x, dz = v1.z - v0.z, dv = Math.hypot(dx, dz);
    // no vale más que la rapidez con que iba hacia la pared: el resto es rebote
    if (dv > 0.3) for (const e of con) { e.sx += dx; e.sz += dz; const q = Math.hypot(e.sx, e.sz); if (q > e.yo) { e.yo = q; e.yx = e.sx / q; e.yz = e.sz / q; } }
    if (dv > 0.6) this.golpes.push({ dv: Math.min(dv, Math.max(0, -(v0.x * dx + v0.z * dz) / dv) * 1.15 + 0.5), nx: dx / dv, nz: dz / dv });
    const vS = v1.x * -Math.sin(this.heading) + v1.z * Math.cos(this.heading);
    this.slip = Math.abs(vS); this.derrapa = desl > 2.2;
  }

  tocado(c) { let t = false; for (const q of this.cols) { this.w.contactPair(c, q, (m) => { if (m.numContacts() > 0) t = true; }); if (t) break; } return t; }

  leer() {
    const b = this.b, p = b.translation(), q = b.rotation();
    this.pos = p; this.q = q; this.vel3 = b.linvel(); this.av = b.angvel();
    this.vel = this.vel3;
    const F = rot(q, 1, 0, 0);
    if (Math.hypot(F.x, F.z) > 0.15) this.heading = Math.atan2(F.z, F.x);
    this.yawRate = -this.av.y;
    this.up = rot(q, 0, 1, 0).y;
  }

  // lo pone de pie donde está, un poco arriba
  enderezar(y) { this.poner(this.pos.x, y, this.pos.z, this.heading, 0, 0, this.rem ? this.rem.heading : this.heading); }
}
