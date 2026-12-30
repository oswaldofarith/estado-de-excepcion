// El expreso escolar: la Kia Pregio amarilla con los letreros de su cooperativa, hecha con la lámina de Oswaldo
// (pipeline/kia-pregio). Es la misma malla de la Pregio de la calle (carmodels.js) con otro dibujo (car3d.js, VARIANTES), así que
// de cerca, de lejos, las puertas y las ruedas van por donde van los demás carros con textura. Siempre es amarilla.
// Sale solo cerca de las escuelas y los colegios del mapa: uno o dos esperan junto a la vereda, a un lado de la puerta
// (puestosDeExpreso, que llama world.js al armar cada plantel), y de vez en cuando pasa otro por las calles de alrededor
// (calleDeExpreso, traffic.js).
import { CAR_TYPES } from './actors.js';
import { loadIndex, detailFor, detailedBody, detailedShared } from './car3d.js';
import './carmodels.js'; // registra la Kia Pregio
import { edgesNear, distToEdge } from './graph.js';
import { heightAt } from './terrain.js';
import { parkSlot } from './parked.js';

export const ID = 'expreso';
const PREGIO = CAR_TYPES.m_kia_pregio, DETALLE = 'm_kia_pregio-expreso', AMARILLO = '#f7be26';

let quieto = null; // la malla liviana con su dibujo, para los parqueados a media distancia (parked.js)
CAR_TYPES[ID] = {
  ...PREGIO, model: { ...PREGIO.model, id: 'm_' + ID, detail: DETALLE, w: 0 },
  circles: [-1.5, 0, 1.5], // a lo largo, para que ni la trompa ni la cola se metan en otro carro
  paint: AMARILLO, livery: 'expreso', tag: 'expreso escolar', group: ID, fijo: true,
  // undefined mientras se baja
  parkGeo() {
    const d = !quieto && loadIndex() && detailFor(DETALLE, true);
    if (d) quieto = [detailedBody({ ...d, parts: { body: d.parts.far } }, null), detailedShared(d).mat];
    return quieto || undefined;
  },
};

// ---------- los planteles ----------
// Lugares que en el mapa están marcados como escuela y no lo son (gremios, oficinas, institutos de adultos) o no tienen nombre
const NO_ES = /arquitectos|distrital|difare|norteamericano|copei|ciudado|parque municipal|universi|tecnol[oó]gic|pedag[oó]gic|artesanal|albergue|pe?n?diente|nosw|^\s*$/i;
export const esEscuela = (a) => a.e === 'sc' && !!a.gt && !!a.n && !NO_ES.test(a.n);

const puertas = new Map(); // 'x,z' → { x, z, puestos: [[x, z, rumbo], …] | null }
const VIA = /^(motorway|trunk)/;
// una calle donde puede parar o por donde puede pasar un expreso
const sirve = (e) => e.drive && !e.steps && e.t !== 'service' && !VIA.test(e.t) && e.w >= 6;
const carril = (e) => (e.oneway ? 0 : Math.max(1.6, e.w * 0.25)); // como el del tráfico (esquiva.js)
const MEDIO = 0.95; // medio ancho

// ¿el contorno p pasa por donde quedaría la furgoneta (con un palmo de aire) o la encierra?
function pisa(p, x, z, r) {
  const c = Math.cos(r), s = Math.sin(r), hl = 2.55, hw = 1.08, n = p.length;
  let adentro = false;
  for (let i = 0; i < n; i += 2) {
    const j = (i + 2) % n;
    if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) adentro = !adentro;
    const ax = p[i] - x, az = p[i + 1] - z, bx = p[j] - x, bz = p[j + 1] - z;
    // el lado i, visto desde la furgoneta, recortado por su rectángulo
    const u0 = ax * c + az * s, v0 = az * c - ax * s, du = bx * c + bz * s - u0, dv = bz * c - bx * s - v0;
    let t0 = 0, t1 = 1;
    for (const [q, d, h] of [[u0, du, hl], [v0, dv, hw]]) {
      if (Math.abs(d) < 1e-9) { if (Math.abs(q) > h) t0 = 2; continue; }
      const a = (-h - q) / d, b = (h - q) / d;
      t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
    }
    if (t0 <= t1) return true;
  }
  return adentro;
}

// Los puestos junto a la vereda, de este lado de la calle y a unos 10 m de la puerta, sin taparla: con la trompa hacia
// donde va ese carril, lejos de las esquinas y fuera del paso de los carros (con las llantas de la derecha subidas al
// bordillo donde la calle es angosta, como se estacionan de verdad).
// muros: contornos [x, z, x, z, …] del cerco y de los edificios de alrededor, para no quedar metido en ninguno.
export function buscaPuestos(gx, gz, muros = []) {
  const cerca = [...edgesNear(gx, gz, 34)].filter((e) => e.drive && !e.steps);
  let calle = null, cd = Infinity;
  for (const e of cerca) if (sirve(e)) { const d = distToEdge(e, gx, gz).d - e.w / 2; if (d < cd) { cd = d; calle = e; } }
  if (!calle || cd > 12) return [];
  const cand = [];
  for (const e of cerca) {
    if (!sirve(e) || e.name !== calle.name || e.w !== calle.w) continue;
    const ux = (e.b.x - e.a.x) / e.len, uz = (e.b.z - e.a.z) / e.len;
    const lado = Math.sign(-(gx - e.a.x) * uz + (gz - e.a.z) * ux) || 1; // 1: la puerta queda a la derecha de a → b
    const off = Math.min(e.w / 2 + 0.3, Math.max(e.w / 2 - 1.05, carril(e) + MEDIO * 2 + 0.3 + (e.major ? 0.35 : 0)));
    const min = carril(e) + MEDIO * 2 + 0.05; // más adentro taparía el paso
    if (off < min) continue;
    const rumbo = Math.atan2(uz, ux) + (lado < 0 && !e.oneway ? Math.PI : 0);
    // de una esquina o del final, 9 m; en los quiebres de la misma calle basta con no salirse
    const libreA = e.a.edges.filter((o) => o.drive).length === 2 ? 2.4 : 9, libreB = e.b.edges.filter((o) => o.drive).length === 2 ? 2.4 : 9;
    for (let s = libreA; s <= e.len - libreB; s += 1.5) {
      const cx = e.a.x + ux * s, cz = e.a.z + uz * s;
      let x = cx - uz * lado * off, z = cz + ux * lado * off;
      const choca = (px, pz) => muros.some((p) => pisa(p, px, pz, rumbo));
      const largo = Math.abs((cx - gx) * ux + (cz - gz) * uz); // cuánto se aparta de la puerta a lo largo de la calle
      if (largo < 8.5 || Math.hypot(x - gx, z - gz) > 34) continue;
      // ni sobre otra calle ni en una entrada de carros
      if (cerca.some((o) => o !== e && !(o.name === e.name && o.w === e.w && (o.a === e.a || o.a === e.b || o.b === e.a || o.b === e.b)) && distToEdge(o, x, z).d < o.w / 2 + 2.6)) continue;
      // en una calle ancha queda entera sobre la calzada, donde no hay cerco; si la vereda es angosta, un poco más adentro
      if (off > e.w / 2 - 1 && choca(x, z)) {
        x = cx - uz * lado * min; z = cz + ux * lado * min;
        if (choca(x, z)) continue;
      }
      cand.push([x, z, rumbo, Math.abs(largo - 10)]);
    }
  }
  cand.sort((a, b) => a[3] - b[3]);
  const out = [];
  for (const c of cand) if (!out.length || Math.hypot(c[0] - out[0][0], c[1] - out[0][1]) > 6.2) { out.push(c.slice(0, 3)); if (out.length > 1) break; }
  return out;
}

// anota la puerta de un plantel y escoge sus puestos, siempre los mismos en cada escuela (world.js, antes de poner los
// postes de ese cuadro)
// en una loma, solo donde la calle es casi pareja: el dibujo de media distancia no se inclina (parked.js)
const pareja = ([x, z, r]) => { const c = Math.cos(r), s = Math.sin(r); return Math.max(Math.abs(heightAt(x + c * 2.4, z + s * 2.4) - heightAt(x - c * 2.4, z - s * 2.4)), 2 * Math.abs(heightAt(x - s, z + c) - heightAt(x + s, z - c))) < 0.25; };
export function anotaEscuela(a, muros) {
  if (!esEscuela(a)) return null;
  const [gx, gz] = a.gt, k = gx + ',' + gz;
  let p = puertas.get(k);
  if (!p) puertas.set(k, (p = { x: gx, z: gz, puestos: null }));
  if (!p.puestos || !p.puestos.length) {
    const h = Math.sin(gx * 7.13 + gz * 3.77) * 4375.85;
    p.puestos = buscaPuestos(gx, gz, muros ? muros(gx, gz) : [a.p]).filter(pareja).slice(0, h - Math.floor(h) < 0.45 ? 2 : 1);
  }
  return p;
}
// el plantel recién armado: pone los que esperan. duenio: el decorado del cuadro (parked.js)
export function puestosDeExpreso(duenio, a, muros) {
  const p = anotaEscuela(a, muros);
  let n = 0;
  if (p) for (const [x, z, r] of p.puestos) if (parkSlot(x, z, r, { owner: duenio, type: ID })) n++;
  return n;
}
// ¿ahí espera un expreso? Para no plantarle encima un poste, un basurero ni un árbol (world.js, trees.js)
export function enPuesto(x, z) {
  for (const p of puertas.values()) {
    if (Math.abs(p.x - x) > 45 || Math.abs(p.z - z) > 45 || !p.puestos) continue;
    for (const [sx, sz, r] of p.puestos) {
      const dx = x - sx, dz = z - sz, c = Math.cos(r), s = Math.sin(r);
      if (Math.abs(dx * c + dz * s) < 2.9 && Math.abs(-dx * s + dz * c) < 1.4) return true;
    }
  }
  return false;
}
// las puertas anotadas a menos de r, las más cercanas primero (las pruebas y el tráfico)
export function escuelasCerca(x, z, r) {
  const l = [];
  for (const p of puertas.values()) { const d = Math.hypot(p.x - x, p.z - z); if (d < r) l.push([d, p]); }
  return l.sort((a, b) => a[0] - b[0]).map((q) => q[1]);
}

// Una calle junto a una escuela, fuera de la vista del jugador, para que salga ahí un expreso; null si ya hay max dando
// vueltas o no hay escuelas cerca
export function calleDeExpreso(vehicles, px, pz, max) {
  let n = 0;
  for (const v of vehicles) if (v.type === ID && v.driver === 'ai') n++;
  if (n >= max) return null;
  const l = escuelasCerca(px, pz, 240);
  if (!l.length) return null;
  const g = l[Math.floor(Math.random() * l.length)], op = [];
  for (const e of edgesNear(g.x, g.z, 60)) {
    if (!sirve(e) || e.len < 8) continue;
    const mx = (e.a.x + e.b.x) / 2, mz = (e.a.z + e.b.z) / 2, d = Math.hypot(mx - px, mz - pz);
    if (Math.hypot(mx - g.x, mz - g.z) < 70 && d > 80 && d < 230) op.push(e);
  }
  if (!op.length) return null;
  const e = op[Math.floor(Math.random() * op.length)], va = e.oneway || Math.random() < 0.5;
  return { e, from: va ? e.a : e.b, to: va ? e.b : e.a };
}
