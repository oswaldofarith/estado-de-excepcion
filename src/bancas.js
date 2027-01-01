// Las bancas donde se sienta la gente. Las que ya tenían los lugares armados (malecones, plazas, el Terminal…) se anotan aquí con asiento(),
// y además se ponen bancas nuevas, con respaldo, en los parques, las plazas y las calles peatonales: junto al sendero, de cara a él, o por
// dentro del borde, mirando al centro. Nunca en la calzada, ni pegadas a una puerta, una reja, un árbol o algo ya dibujado.
// Se sientan los que pasan por la vereda o pasean por el parque: caminan hasta la banca, se sientan un rato y siguen su camino.
import * as THREE from 'three';
import { Builder, PRIM } from './geom.js';
import { randomLook, stepWalk } from './crowd.js';
import { gente } from './gente.js';
import { heightAt } from './terrain.js';
import { edgesNear, distToEdge } from './graph.js';
import { pisoGente } from './suelo.js';
import { BUS_STOPS } from './stops.js';
import { vida, viva, muerta, Celdas, azar, huella } from './vida.js';

const BANCAS = new Celdas(32), LADO = 0.45; // los dos puestos, a cada lado del centro
export const bancas = () => BANCAS;
const rand = (a, b) => a + Math.random() * (b - a);
const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const dentro = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
const ALTO = 0.46; // las nuevas
const PASEO = /malec[oó]n|promenade|paseo|bulevar|boulevard|mirador|jard[ií]n/i; // senderos con nombre de paseo: también llevan bancas a la orilla

// una banca del decorado b, centrada en (x, y, z): y es su piso; a, hacia dónde va su largo (cos, sin en x, z);
// alto: el del asiento; mira: hacia dónde queda su frente, si tiene respaldo
export function asiento(b, x, y, z, a, { alto = 0.52, mira = null } = {}) {
  const v = b ? vida(b) : null;
  let ya = null;
  BANCAS.cerca(x, z, 0.4, (s) => { if (Math.hypot(s.x - x, s.z - z) < 0.3) ya = s; });
  if (ya) { ya.vida = v; return ya; }
  return BANCAS.pon({ x, y, z, a, alto, mira, vida: v, quien: [null, null], frente: undefined, nueva: false });
}

export class Bancas {
  constructor(T, { lowSpec = false } = {}) {
    this.T = T; this.low = lowSpec; this.world = T.world;
    this.cap = lowSpec ? 10 : 24; this.R = lowSpec ? 75 : 120;
    this.gente = []; // los que ya estaban sentados cuando uno llega
    this.van = new Set(); // peatones que van a sentarse, están sentados o se levantan
    this.cerca = []; this.quiere = this.faltan = 0; this.t = 0; this.reloj = 0; this.n = 0; this.llega = 6; this.ult = null;
    this.areas = new Map(); // parque, plaza o calle peatonal -> { bancas, firma, r }
    this.obra = null; this.north = null; this.patch = null; this.im = null; this.vis = lowSpec ? 48 : 110; this.maxNuevas = lowSpec ? 60 : 180;
  }

  // ---------- quién cabe dónde ----------
  // el frente de la banca: el del respaldo o, si no tiene, el lado que esté libre
  frente(b) {
    if (b.frente !== undefined) return b.frente;
    const libre = (m) => this.libre(b.x + Math.cos(m) * 0.9, b.z + Math.sin(m) * 0.9, b.x, b.z);
    if (b.mira != null) return (b.frente = libre(b.mira) ? b.mira : null);
    const m = b.a + (huella(b.x, b.z) & 1 ? Math.PI / 2 : -Math.PI / 2);
    return (b.frente = libre(m) ? m : libre(m + Math.PI) ? m + Math.PI : null);
  }
  libre(x, z, x0, z0) {
    const W = this.world;
    if (W.blocked && W.blocked(x, z, 0.3)) return false;
    if (W.walkCut && W.walkCut(x0, z0, x, z)) return false;
    for (const e of edgesNear(x, z, 12)) if (e.drive && distToEdge(e, x, z).d < e.w / 2 + 0.4) return false;
    return true;
  }
  piso(b) { return Math.max(b.y, heightAt(b.x, b.z)); }
  // el puesto k de la banca: dónde va la cadera
  puesto(b, k) {
    const m = this.frente(b), s = k ? LADO : -LADO;
    return { x: b.x + Math.cos(b.a) * s + Math.cos(m) * 0.08, z: b.z + Math.sin(b.a) * s + Math.sin(m) * 0.08, a: m };
  }
  // sentado (sit: 0 de pie … 1 sentado). La gente de la vista de arriba es más grande: su cadera va un poco más alta que la banca
  posa(h, b, x, z, a, sit, y = this.piso(b)) {
    h.seatY = sit > 0.01 ? y + Math.max(b.alto, 0.46 * 1.45 * gente.k) * sit + 0.83 * h.look.scale * gente.k * (1 - sit) : null;
    this.T.crowd.pose(h, x, y, z, a, 0, 0, 0, sit);
  }

  // ---------- los que pasan y se sientan ----------
  // ¿se sienta en una banca cercana? (traffic.js y citylife.js lo preguntan a cada uno mientras camina)
  toca(p, dt) {
    if (p.ba) return true;
    if (p.bt === undefined) p.bt = rand(1, 30);
    if ((p.bt -= dt) > 0) return false;
    p.bt = rand(2, 5);
    if (!this.cerca.length || p.dog || p.nino || p.story || p.ge || p.via || p.prisa > 0 || p.down > 0 || p.flee > 0 || p.scare > 0 || (p.fi && p.fi.st) || p.h.look.kind === 'kid' || this.van.size >= (this.low ? 8 : 18)) return false;
    let mejor = null, d0 = this.faltan > 0 ? 18 : 9; // con las bancas vacías, vienen de más lejos
    for (const b of this.cerca) {
      const d = Math.hypot(b.x - p.pos.x, b.z - p.pos.z);
      if (d > d0 || this.frente(b) == null || Math.abs(this.piso(b) - heightAt(p.pos.x, p.pos.z)) > 0.4) continue;
      const k = !b.quien[0] && !b.quien[1] ? (Math.random() < 0.5 ? 0 : 1) : !b.quien[0] ? 0 : !b.quien[1] ? 1 : -1;
      if (k >= 0) { mejor = [b, k]; d0 = d; }
    }
    if (!mejor || Math.random() < 0.35) return false;
    const [b, k] = mejor, s = this.puesto(b, k), f = 0.5 * Math.max(1, gente.k * 1.2), fx = s.x + Math.cos(s.a) * f, fz = s.z + Math.sin(s.a) * f;
    // el camino hasta el frente de la banca, sin cruzar la calle ni una pared
    let ax = p.pos.x, az = p.pos.z;
    for (let i = 1, n = Math.ceil(d0 / 1.2); i <= n; i++) {
      const x = p.pos.x + ((fx - p.pos.x) * i) / n, z = p.pos.z + ((fz - p.pos.z) * i) / n;
      if (!this.libre(x, z, ax, az)) return false;
      ax = x; az = z;
    }
    b.quien[k] = p; this.van.add(p);
    p.ba = { b, k, s, fx, fz, x0: p.pos.x, z0: p.pos.z, st: 'va', t: 0, sit: 0 };
    return true;
  }
  // un cuadro de quien va a la banca, está sentado o se va. false: ya siguió su camino
  sigue(p, dt) {
    const g = p.ba, T = this.T; if (!g) return false;
    const { b, s } = g, v = Math.min(p.speed || 1.2, 1.5); g.t += dt;
    if (muerta(b.vida)) { this.corta(p); return false; }
    if (T.hitBy(p)) { this.corta(p); T.crowd.pose(p.h, p.pos.x, heightAt(p.pos.x, p.pos.z), p.pos.z, p.heading, 0, 0, 1); return true; }
    const anda = (x, z) => {
      const dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz), m = Math.min(d, v * dt);
      if (d > 1e-3) { p.pos.x += (dx / d) * m; p.pos.z += (dz / d) * m; p.heading += angDiff(p.heading, Math.atan2(dz, dx)) * Math.min(1, dt * 7); }
      stepWalk(p, v, dt);
      T.crowd.pose(p.h, p.pos.x, heightAt(p.pos.x, p.pos.z), p.pos.z, p.heading, p.swing, p.bob);
      return d - m;
    };
    if (g.st === 'va') {
      if (g.t > 22) { this.deja(p); g.st = 'vuelve'; g.t = 0; } else if (anda(g.fx, g.fz) < 0.06) { g.st = 'sienta'; g.t = 0; p.swing = p.bob = 0; }
      return true;
    }
    if (g.st === 'sienta' || g.st === 'para') {
      const u = Math.min(1, g.t / (g.st === 'para' ? 0.7 : 1.1)), da = angDiff(p.heading, s.a);
      p.heading += da * Math.min(1, dt * 9);
      const q = g.st === 'para' ? 1 - u : Math.max(0, (u - 0.35) / 0.65), k = q * q * (3 - 2 * q);
      p.pos.x = g.fx + (s.x - g.fx) * k; p.pos.z = g.fz + (s.z - g.fz) * k;
      this.posa(p.h, b, p.pos.x, p.pos.z, p.heading, k);
      if (u >= 1) { if (g.st === 'para') { this.deja(p); g.st = 'vuelve'; } else { g.st = 'en'; g.dura = rand(20, 60); } g.t = 0; }
      return true;
    }
    if (g.st === 'en') {
      this.charla(p.h, b, g.k);
      p.heading = s.a; this.posa(p.h, b, s.x, s.z, s.a, 1);
      if (g.t > g.dura) { g.st = 'para'; g.t = 0; }
      return true;
    }
    if (g.t > 22 || anda(g.x0, g.z0) < 0.1) { this.corta(p); return false; }
    return true;
  }
  // con alguien al lado, conversa; solo, mira el celular o descansa
  charla(h, b, k) {
    const o = b.quien[1 - k], junto = !!o && (!o.ba || o.ba.st === 'en');
    h.act = junto && Math.sin(this.reloj * 0.13 + b.x) > -0.2 ? 'talk' : null;
  }
  deja(p) { const g = p.ba; if (g && g.b.quien[g.k] === p) g.b.quien[g.k] = null; p.h.act = null; p.h.seatY = null; }
  corta(p) { if (!p.ba) return; this.deja(p); p.ba = null; p.bt = rand(50, 140); this.van.delete(p); }

  // ---------- los que ya estaban sentados ----------
  sienta(b, k) {
    const h = this.T.crowd.add(randomLook(Math.random, { kind: ['man', 'woman', 'woman', 'old', 'teen', 'man'][(Math.random() * 6) | 0] }));
    if (!h) return false;
    const s = this.puesto(b, k), p = { h, b, k, s, pos: { x: s.x, z: s.z }, heading: s.a, down: 0, t: rand(30, 150), st: 'en', sit: 1 };
    b.quien[k] = p; this.gente.push(p); this.posa(h, b, s.x, s.z, s.a, 1);
    return true;
  }
  sentados(dt, px, pz) {
    const T = this.T;
    for (let i = this.gente.length - 1; i >= 0; i--) {
      const p = this.gente[i], { b, s, h } = p, d = Math.hypot(b.x - px, b.z - pz);
      const fuera = () => { if (b.quien[p.k] === p) b.quien[p.k] = null; this.gente.splice(i, 1); };
      if (h.i < 0) { fuera(); continue; }
      if (d > this.R + 25 || muerta(b.vida)) { T.crowd.remove(h); fuera(); continue; }
      if (p.down > 0) {
        p.down -= dt; h.seatY = null; h.act = null;
        T.crowd.pose(h, p.pos.x, heightAt(p.pos.x, p.pos.z), p.pos.z, p.heading, 0, 0, 1);
        if (p.down <= 0) { fuera(); if (!T.adoptPed({ h, pos: p.pos, heading: p.heading, speed: 1.3 })) T.crowd.remove(h); }
        continue;
      }
      if (T.hitBy(p)) continue;
      if (p.st === 'en') {
        if ((p.t -= dt) <= 0) { p.t = rand(40, 120); if (d < 70 && this.gente.length + this.van.size > this.quiere * 0.7 && this.seVa(p)) { p.st = 'para'; p.u = 0; } }
        this.charla(h, b, p.k);
        const cada = d < 25 || h.gk !== gente.k ? 1 : d < 55 ? 3 : 8;
        if ((this.n + i) % cada === 0) { h.gk = gente.k; this.posa(h, b, s.x, s.z, s.a, 1); }
      } else { // se levanta y se va caminando
        p.u = Math.min(1, p.u + dt / 0.8);
        const k = 1 - p.u * p.u * (3 - 2 * p.u), f = 0.5 * Math.max(1, gente.k * 1.2);
        p.pos.x = s.x + Math.cos(s.a) * f * (1 - k); p.pos.z = s.z + Math.sin(s.a) * f * (1 - k);
        this.posa(h, b, p.pos.x, p.pos.z, s.a, k);
        if (p.u >= 1) { h.seatY = null; h.act = null; fuera(); if (!this.camina(p)) T.crowd.remove(h); }
      }
    }
  }
  // ¿tiene por dónde irse? por el parque donde está, o por la vereda más cercana
  seVa(p) {
    const L = this.T.life;
    p.area = L && L.areas ? L.areas.find((a) => dentro(a.p, p.b.x, p.b.z)) || null : null;
    if (p.area) return true;
    for (const e of edgesNear(p.b.x, p.b.z, 25)) if (!e.steps && distToEdge(e, p.b.x, p.b.z).d < 25) return true;
    return false;
  }
  camina(p) {
    const T = this.T, w = { h: p.h, pos: p.pos, heading: p.heading, speed: p.h.paso3 || 1.2, bt: rand(80, 200) };
    if (p.area) { T.life.park.push({ ...w, a: p.area, mode: 'walk', target: null, idle: 0.2, sit: 0, swing: 0, bob: 0, down: 0, home: { x: p.pos.x, z: p.pos.z } }); return true; }
    if (!T.adoptPed(w)) return false;
    T.peds[T.peds.length - 1].bt = w.bt;
    return true;
  }

  // ---------- cada cuadro ----------
  update(dt, px, pz, dens = 1) {
    this.reloj += dt; this.n++; this.llega -= dt;
    if (this.ult && Math.hypot(this.ult[0] - px, this.ult[1] - pz) > 40) this.llega = 5; // recién llegó a otro barrio: se llena de una vez
    this.ult = [px, pz];
    // los que se asustan, pelean, se caen o desaparecen dejan su puesto
    for (const p of this.van) if (!p.ba) this.van.delete(p); else if (p.h.i < 0 || p.down > 0 || p.scare > 0 || (p.fi && p.fi.st)) this.corta(p);
    if ((this.t -= dt) <= 0) {
      this.t = 0.6;
      this.obras(px, pz);
      const l = [], mal = [];
      BANCAS.cerca(px, pz, this.R + 10, (b) => {
        if (muerta(b.vida)) { mal.push(b); return; }
        if (!viva(b.vida)) return;
        const d = Math.hypot(b.x - px, b.z - pz); if (d < this.R) l.push([d, b]);
      });
      for (const b of mal) BANCAS.quita(b);
      l.sort((a, b) => a[0] - b[0]);
      this.cerca = l.map((q) => q[1]);
      this.puebla(l, dens);
      this.dibuja(px, pz);
    }
    this.trabaja(px, pz);
    this.sentados(dt, px, pz);
  }
  // sin personas en la calle (traffic.js ponSinGente)
  vacia() {
    for (const p of [...this.van]) this.corta(p);
    for (const p of this.gente) { if (p.b.quien[p.k] === p) p.b.quien[p.k] = null; this.T.crowd.remove(p.h); }
    this.gente.length = 0;
  }
  puebla(l, dens) {
    const T = this.T, quiere = Math.min(Math.round(this.cap * (T.scale ?? 1)), Math.round(l.length * 2 * 0.34 * dens));
    this.quiere = quiere; this.faltan = quiere - this.gente.length - this.van.size;
    if (this.gente.length >= quiere) return;
    // aparecen sentados lejos (o de una vez, si uno recién llega)
    const cand = l.filter(([d, b]) => (this.llega > 0 || d > 45) && (!b.quien[0] || !b.quien[1]) && (this.llega > 0 || !b.visto));
    for (const [, b] of l) b.visto = true;
    for (let k = 0; k < 4 && cand.length && this.gente.length < quiere && !T.crowd.full; k++) {
      const [, b] = cand.splice(Math.floor(Math.random() * cand.length * 0.7), 1)[0];
      if (this.frente(b) == null) continue;
      const i = b.quien[0] ? 1 : b.quien[1] ? 0 : Math.random() < 0.5 ? 0 : 1;
      if (!this.sienta(b, i)) break;
      if (Math.random() < 0.45 && !b.quien[1 - i] && this.gente.length < quiere) this.sienta(b, 1 - i); // en pareja
    }
  }

  // ---------- bancas nuevas ----------
  // qué parques, plazas y calles peatonales hay cerca, y cuáles faltan (o hay que revisar porque se armó algo encima)
  obras(px, pz) {
    const W = this.world, R = 170, T = this.T;
    if (!W.chunks || !W.chunks.values) return;
    const ve = new Map();
    for (const ch of W.chunks.values()) {
      const d = ch.data;
      if (!d || !d.areas || ch.state !== 'built') continue;
      for (const a of d.areas) {
        if (!a.m || (a.k !== 'park' && a.k !== 'plaza')) continue;
        const r = a._bb || (a._bb = caja(a.p)), dx = Math.max(r.x0 - px, 0, px - r.x1), dz = Math.max(r.z0 - pz, 0, pz - r.z1);
        if (r.area > 260 && Math.hypot(dx, dz) < R) ve.set(a, r);
      }
    }
    for (const e of edgesNear(px, pz, 130)) if (((e.t === 'pedestrian' && e.w >= 5 && e.len > 16) || (!e.drive && !e.steps && e.t !== 'cycleway' && e.len > 12 && PASEO.test(e.name || ''))) && !/puente/i.test(e.name)) {
      const r = e._bb || (e._bb = caja([e.a.x - 4, e.a.z - 4, e.b.x + 4, e.b.z + 4])); if (Math.hypot((e.a.x + e.b.x) / 2 - px, (e.a.z + e.b.z) / 2 - pz) < R) ve.set(e, r);
    }
    for (const [a, o] of this.areas) if (!ve.has(a)) { const r = o.r; if (Math.hypot(Math.max(r.x0 - px, 0, px - r.x1), Math.max(r.z0 - pz, 0, pz - r.z1)) > 260 || !W.chunks.has(o.ch)) { this.quitaTodas(o); this.areas.delete(a); } }
    if (this.obra) return;
    const sitios = this.north && this.north.sites ? this.north.sites : [];
    for (const [a, r] of ve) {
      const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, m = Math.hypot(r.x1 - r.x0, r.z1 - r.z0) / 2;
      let firma = '';
      for (const s of sitios) if (s.obj && Math.hypot(s.x - cx, s.z - cz) < m + (s.r || 0) + 40) firma += s.key + ';';
      for (let i = Math.floor(r.x0 / W.C); i <= Math.floor(r.x1 / W.C); i++) for (let j = Math.floor(r.z0 / W.C); j <= Math.floor(r.z1 / W.C); j++) { const c = W.chunks.get(i + '_' + j); if (c && c.state === 'built') firma += i + '_' + j + ';'; }
      const o = this.areas.get(a);
      if (o && o.firma === firma) continue;
      const cand = this.candidatas(a, r);
      this.obra = { a, r, firma, cand, mallas: cand.length ? this.mallas(r) : [], m: 0, i: 0, vieja: o || null, ch: Math.floor(cx / W.C) + '_' + Math.floor(cz / W.C) };
      return;
    }
  }
  // dónde irían, sin mirar todavía lo que hay dibujado
  candidatas(a, r) {
    const out = [], R = azar(huella(r.x0 + r.x1, r.z0 + r.z1)), area = r.area;
    const max = a.p ? Math.min(this.low ? 8 : 14, Math.max(2, Math.round(area / 420))) : Math.max(1, Math.round(a.len / 26)), ancha = a.t === 'pedestrian' && a.w >= 5;
    const mete = (x, z, dir, mira) => {
      if (out.length >= max * 2 || out.some((o) => Math.hypot(o.x - x, o.z - z) < 9)) return;
      if (this.sirve(a, x, z, dir, mira)) out.push({ x, z, a: dir, mira, malo: false, y: heightAt(x, z), tapa: Infinity, dentro: false });
    };
    if (!a.p) { // calle peatonal: a los lados, de cara al centro
      const ux = (a.b.x - a.a.x) / a.len, uz = (a.b.z - a.a.z) / a.len;
      for (let s = Math.min(9, a.len / 2), k = R() < 0.5 ? 1 : -1; s < a.len - 5; s += 24, k = -k) { const o = (a.w / 2 + (ancha ? -0.55 : 0.85)) * k, m = out.length; mete(a.a.x + ux * s - uz * o, a.a.z + uz * s + ux * o, Math.atan2(uz, ux), Math.atan2(-ux * k, uz * k)); if (out.length === m) { const q = -o; mete(a.a.x + ux * s - uz * q, a.a.z + uz * s + ux * q, Math.atan2(uz, ux), Math.atan2(ux * k, -uz * k)); } }
    } else {
      // junto a los senderos de adentro
      for (const e of edgesNear((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2, Math.max(r.x1 - r.x0, r.z1 - r.z0) / 2 + 5)) {
        if (e.drive || e.steps || e.len < 6 || /puente/i.test(e.name)) continue;
        const ux = (e.b.x - e.a.x) / e.len, uz = (e.b.z - e.a.z) / e.len;
        for (let s = Math.min(5, e.len / 2), k = 1; s < e.len - 2; s += 13, k = -k) { const o = (e.w / 2 + 0.85) * k; mete(e.a.x + ux * s - uz * o, e.a.z + uz * s + ux * o, Math.atan2(uz, ux), Math.atan2(-ux * k, uz * k)); }
      }
      // por dentro del borde, mirando al centro
      const p = a.p, n = p.length;
      let giro = 0; for (let i = 0, j = n - 2; i < n; j = i, i += 2) giro += p[j] * p[i + 1] - p[i] * p[j + 1];
      for (let i = 0; i < n && out.length < max * 1.6; i += 2) {
        const q = (i + 2) % n, dx = p[q] - p[i], dz = p[q + 1] - p[i + 1], L = Math.hypot(dx, dz);
        if (L < 7) continue;
        const ux = dx / L, uz = dz / L, sg = giro > 0 ? 1 : -1, nx = -uz * sg, nz = ux * sg, c = Math.max(1, Math.round(L / 16));
        for (let k = 0; k < c; k++) { const s = (L * (k + 0.5)) / c; for (const o of [2.7, 4.2]) { const m = out.length; mete(p[i] + ux * s + nx * o, p[i + 1] + uz * s + nz * o, Math.atan2(uz, ux), Math.atan2(nz, nx)); if (out.length > m) break; } }
      }
    }
    out.max = max;
    return out;
  }
  sirve(a, x, z, dir, mira) {
    const W = this.world, ux = Math.cos(dir), uz = Math.sin(dir), mx = Math.cos(mira), mz = Math.sin(mira);
    if (a.p) for (const [s, o] of [[-1.3, 0], [1.3, 0], [0, 1.2], [0, -0.5]]) if (!dentro(a.p, x + ux * s + mx * o, z + uz * s + mz * o)) return false;
    if (W.isExcluded && W.isExcluded(x, z)) return false;
    // lejos de paredes, puertas y agua (en una calle peatonal, más angosta, queda al menos el paso)
    if (W.blocked) { const r = a.p ? 2.8 : 1.3; for (let k = 0; k < 8; k++) { const t = (k * Math.PI) / 4; if (W.blocked(x + Math.cos(t) * r, z + Math.sin(t) * r) || W.blocked(x + Math.cos(t) * 1, z + Math.sin(t) * 1)) return false; } }
    for (const e of edgesNear(x, z, 16)) { if (e === a) continue; const d = distToEdge(e, x, z).d; if (d < e.w / 2 + (e.drive ? 2.6 : 0.7)) return false; }
    if (W.walkCut && (W.walkCut(x - ux * 1.4, z - uz * 1.4, x + ux * 1.4, z + uz * 1.4) || W.walkCut(x - mx * 0.8, z - mz * 0.8, x + mx * 1.6, z + mz * 1.6))) return false;
    const h = heightAt(x, z);
    for (const s of [-0.9, 0.9]) if (Math.abs(heightAt(x + ux * s, z + uz * s) - h) > 0.1) return false;
    if (Math.abs(heightAt(x + mx, z + mz) - h) > 0.18) return false;
    for (const st of BUS_STOPS.values()) if (Math.hypot(st.x - x, st.z - z) < 5) return false;
    let otra = false;
    BANCAS.cerca(x, z, 11, (b) => { if (!b.nueva && !muerta(b.vida) && Math.hypot(b.x - x, b.z - z) < 11) otra = true; });
    if (otra) return false;
    for (const F of [W.forest, W.bosque]) if (F && F.chunks) for (const [i, j] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const c = F.chunks.get(Math.floor(x / W.C) + i + '_' + (Math.floor(z / W.C) + j));
      if (c && c.xz) for (let k = 0; k < c.xz.length; k += 2) { const dx = c.xz[k] - x, dz = c.xz[k + 1] - z; if (Math.abs(dx) < 1.6 && Math.abs(dz) < 1.6 && Math.hypot(dx, dz) < 1.5) return false; }
    }
    return true;
  }
  // las mallas quietas que tocan ese lugar: el decorado de los cuadros y de los lugares armados
  mallas(r) {
    const W = this.world, l = [], q = new THREE.Vector3(), sph = new THREE.Sphere();
    const ve = (o) => { if (!o.isMesh || o.isSkinnedMesh || !o.geometry || !o.geometry.attributes.position) return; const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); o.updateWorldMatrix(true, false); if (o.isInstancedMesh) { l.push(o); return; } sph.copy(g.boundingSphere).applyMatrix4(o.matrixWorld); q.set(Math.max(r.x0, Math.min(sph.center.x, r.x1)), sph.center.y, Math.max(r.z0, Math.min(sph.center.z, r.z1))); if (q.distanceTo(sph.center) < sph.radius + 2) l.push(o); };
    for (let i = Math.floor(r.x0 / W.C) - 1; i <= Math.floor(r.x1 / W.C) + 1; i++) for (let j = Math.floor(r.z0 / W.C) - 1; j <= Math.floor(r.z1 / W.C) + 1; j++) { const c = W.chunks.get(i + '_' + j); if (c && c.group) c.group.traverse(ve); }
    if (this.north && this.north.sites) for (const s of this.north.sites) if (s.obj) s.obj.traverse(ve);
    return l;
  }
  // de a poco, sin trabar el cuadro: mira si algo dibujado (una pared, un juego, una jardinera, un poste) toca el sitio de cada banca
  trabaja() {
    const O = this.obra; if (!O) return;
    let caben = this.low ? 9000 : 24000;
    const e = this._e || (this._e = new THREE.Matrix4());
    while (O.m < O.mallas.length && caben > 0) {
      const o = O.mallas[O.m], g = o.geometry, P = g.attributes.position, ix = g.index, n = ix ? ix.count : P.count, cop = o.isInstancedMesh ? o.count : 1;
      if (o.isInstancedMesh) { // cada copia, por su centro
        for (let c = 0; c < cop; c++) { o.getMatrixAt(c, e); e.premultiply(o.matrixWorld); const x = e.elements[12], z = e.elements[14]; if (x || z) for (const q of O.cand) if (!q.malo && Math.abs(q.x - x) < 1.4 && Math.abs(q.z - z) < 1.4) q.malo = true; }
        caben -= cop; O.m++; continue;
      }
      const M = o.matrixWorld.elements, V = [0, 0, 0, 0, 0, 0, 0, 0, 0];
      let i = O.i;
      for (; i < n && caben > 0; i += 3, caben--) {
        for (let k = 0; k < 3; k++) { const v = ix ? ix.getX(i + k) : i + k, x = P.getX(v), y = P.getY(v), z = P.getZ(v); V[k * 3] = M[0] * x + M[4] * y + M[8] * z + M[12]; V[k * 3 + 1] = M[1] * x + M[5] * y + M[9] * z + M[13]; V[k * 3 + 2] = M[2] * x + M[6] * y + M[10] * z + M[14]; }
        const x0 = Math.min(V[0], V[3], V[6]), x1 = Math.max(V[0], V[3], V[6]);
        if (x1 < O.r.x0 - 2 || x0 > O.r.x1 + 2) continue;
        const z0 = Math.min(V[2], V[5], V[8]), z1 = Math.max(V[2], V[5], V[8]);
        if (z1 < O.r.z0 - 2 || z0 > O.r.z1 + 2) continue;
        const y0 = Math.min(V[1], V[4], V[7]), y1 = Math.max(V[1], V[4], V[7]);
        for (const q of O.cand) {
          if (q.malo || q.x + 1.2 < x0 || q.x - 1.2 > x1 || q.z + 1.2 < z0 || q.z - 1.2 > z1) continue;
          const y = q.y;
          if (y1 < y + 0.3) continue;
          if (y0 > y + 1.9) { // lo primero que hay encima mira hacia arriba: el sitio queda dentro de algo macizo (bajo un techo, mira hacia abajo)
            const ny = (V[5] - V[2]) * (V[6] - V[0]) - (V[3] - V[0]) * (V[8] - V[2]);
            if (Math.abs(ny) > 1e-4 && y0 < q.tapa && aTriangulo(q.x, q.z, V) === 0) { q.tapa = y0; q.dentro = ny > 0; }
            continue;
          }
          if (aTriangulo(q.x, q.z, V) < 1.15) q.malo = true;
        }
      }
      if (i >= n) { O.m++; O.i = 0; } else O.i = i;
    }
    if (O.m < O.mallas.length) return;
    this.obra = null;
    for (const q of O.cand) if (q.dentro) q.malo = true;
    // al revisar un parque otra vez, las bancas que siguen valiendo no se tocan (ni a quien está sentado en ellas)
    const o = { firma: O.firma, r: O.r, ch: O.ch, bancas: [] }, antes = O.vieja ? O.vieja.bancas : [];
    for (const q of O.cand) {
      if (o.bancas.length >= O.cand.max) break;
      if (q.malo) continue;
      const i = antes.findIndex((b) => Math.hypot(b.x - q.x, b.z - q.z) < 0.4);
      if (i >= 0) { o.bancas.push(antes.splice(i, 1)[0]); continue; }
      let junto = false; BANCAS.cerca(q.x, q.z, 7, (b) => { if (!antes.includes(b) && Math.hypot(b.x - q.x, b.z - q.z) < 7) junto = true; });
      if (!junto) o.bancas.push(this.pon(q));
    }
    if (antes.length) this.quitaTodas({ bancas: antes });
    this.areas.set(O.a, o);
    this.cambio = true;
  }
  pon(q) {
    const g = pisoGente(q.x, q.z, heightAt(q.x, q.z)), b = asiento(null, q.x, g === g ? g : heightAt(q.x, q.z), q.z, q.a, { alto: ALTO, mira: q.mira });
    b.nueva = true;
    const W = this.world; // el protagonista no la atraviesa
    if (W.footSegs && W.addSeg) { const ux = Math.cos(q.a) * 0.8, uz = Math.sin(q.a) * 0.8; b.seg = [q.x - ux, q.z - uz, q.x + ux, q.z + uz]; W.addSeg(W.footSegs, ...b.seg); }
    return b;
  }
  quitaTodas(o) {
    for (const b of o.bancas) {
      for (const p of b.quien) if (p) { if (p.ba) this.corta(p); else { const i = this.gente.indexOf(p); if (i >= 0) this.gente.splice(i, 1); this.T.crowd.remove(p.h); } }
      b.quien[0] = b.quien[1] = null; BANCAS.quita(b);
      if (b.seg) for (const [k, l] of celdas(this.world.footSegs, b.seg)) { for (let i = l.length - 4; i >= 0; i -= 4) if (l[i] === b.seg[0] && l[i + 1] === b.seg[1] && l[i + 2] === b.seg[2] && l[i + 3] === b.seg[3]) l.splice(i, 4); if (!l.length) this.world.footSegs.delete(k); }
    }
    o.bancas.length = 0; this.cambio = true;
  }
  // todas las nuevas de cerca, en una sola pasada de dibujo
  dibuja(px, pz) {
    if (this.im && !this.cambio && this.pd && Math.hypot(this.pd[0] - px, this.pd[1] - pz) < 12) return;
    const l = [];
    for (const o of this.areas.values()) for (const b of o.bancas) { const d = Math.hypot(b.x - px, b.z - pz); if (d < 190) l.push([d, b]); }
    if (!this.im) {
      if (!l.length) return;
      const mat = new THREE.MeshLambertMaterial({ vertexColors: true }); if (this.patch) this.patch(mat);
      this.im = new THREE.InstancedMesh(bancaGeo(), mat, this.maxNuevas); this.im.frustumCulled = false; this.im.castShadow = !this.low; this.im.receiveShadow = !this.low; this.im.name = 'bancas';
      this.T.scene.add(this.im);
    }
    this.pd = [px, pz]; this.cambio = false;
    l.sort((a, b) => a[0] - b[0]); l.length = Math.min(l.length, this.maxNuevas);
    const M = new THREE.Matrix4();
    l.forEach(([, b], i) => { M.makeRotationY(Math.PI / 2 - b.mira).setPosition(b.x, b.y, b.z); this.im.setMatrixAt(i, M); });
    this.im.count = l.length; this.im.instanceMatrix.needsUpdate = true;
  }
  stats() { return { bancas: BANCAS.n, nuevas: [...this.areas.values()].reduce((s, o) => s + o.bancas.length, 0), sentados: this.gente.length, van: this.van.size, cerca: this.cerca.length }; }
}

function caja(p) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, s = 0;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); s += p[j] * p[i + 1] - p[i] * p[j + 1]; }
  return { x0, x1, z0, z1, area: Math.abs(s / 2) };
}
function* celdas(map, [x1, z1, x2, z2], S = 8) { // las mismas de world.addSeg
  for (let i = Math.floor((Math.min(x1, x2) - 2) / S); i <= Math.floor((Math.max(x1, x2) + 2) / S); i++) for (let j = Math.floor((Math.min(z1, z2) - 2) / S); j <= Math.floor((Math.max(z1, z2) + 2) / S); j++) { const k = i * 100003 + j, l = map.get(k); if (l) yield [k, l]; }
}
// de un punto a un triángulo visto desde arriba (V: tres vértices x, y, z)
function aTriangulo(x, z, V) {
  let mas = 0, menos = 0, d = Infinity;
  for (let k = 0; k < 3; k++) {
    const a = k * 3, b = ((k + 1) % 3) * 3, dx = V[b] - V[a], dz = V[b + 2] - V[a + 2], px = x - V[a], pz = z - V[a + 2], c = dx * pz - dz * px;
    if (c > 0) mas++; else if (c < 0) menos++;
    const L = dx * dx + dz * dz, t = L ? Math.max(0, Math.min(1, (px * dx + pz * dz) / L)) : 0;
    d = Math.min(d, Math.hypot(px - dx * t, pz - dz * t));
  }
  return mas && menos ? d : mas || menos ? 0 : d;
}
// tablones de madera sobre dos patas de hierro, con respaldo. El largo va en x y el frente mira a +z
function bancaGeo() {
  const b = new Builder(), M = (x, y, z, sx, sy, sz, rx = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)), new THREE.Vector3(sx, sy, sz));
  const W1 = '#8a5f3a', W2 = '#7b5332', H = '#2f3a36';
  for (let k = 0; k < 4; k++) b.addGeometry(PRIM.box, M(0, ALTO - 0.02, -0.17 + k * 0.125, 1.8, 0.04, 0.105), k % 2 ? W1 : W2);
  for (let k = 0; k < 3; k++) b.addGeometry(PRIM.box, M(0, ALTO + 0.14 + k * 0.13, -0.27 - k * 0.03, 1.8, 0.1, 0.035, -0.22), k % 2 ? W2 : W1);
  for (const s of [-0.72, 0.72]) {
    b.addGeometry(PRIM.box, M(s, 0.21, 0.17, 0.06, 0.42, 0.06), H); b.addGeometry(PRIM.box, M(s, 0.42, -0.02, 0.06, 0.05, 0.46), H);
    b.addGeometry(PRIM.box, M(s, 0.21, -0.22, 0.06, 0.42, 0.06), H); b.addGeometry(PRIM.box, M(s, 0.66, -0.31, 0.05, 0.5, 0.05, -0.22), H);
    b.addGeometry(PRIM.box, M(s, 0.02, -0.02, 0.09, 0.04, 0.52), H);
  }
  return b.build();
}
