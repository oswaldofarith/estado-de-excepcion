// Lugares del norte modelados a mano (arte original, formas simplificadas): Estadio Modelo,
// Coliseo Voltaire Paladines Polo, aeropuerto José Joaquín de Olmedo, Terminal Terrestre,
// Policentro, San Marino, Mall del Sol y botes en el Estero Salado.
// Cada lugar se arma solo cuando el jugador se acerca y se libera al alejarse, para cuidar
// la memoria del celular. Los contornos vienen de OpenStreetMap (data/places.json).
import * as THREE from 'three';
import { Builder, PRIM, M, box, cyl, addPrism, orientedBox } from './geom.js';
import { heightAt } from './terrain.js';
import { parkSlot } from './parked.js';
import { olmedo, terminalFrame, OFFICE, underCover } from './aeropuerto.js';
import { glowMat } from './fx.js';
import { Sauces } from './sauces.js';
import { Sauces9 } from './sauces9.js';
import { Metrovia } from './metrovia.js';
import { Kennedy } from './kennedy.js';
import { Miraflores } from './miraflores.js';
import { Circo } from './circo.js';
import { Norte4 } from './norte4.js';
import { Sur } from './sur.js';
import { Sur2 } from './sur2.js';
import { Sur3 } from './sur3.js';
import { Oeste } from './oeste.js';
import { Ceibos } from './ceibos.js';
import { Costa } from './costa.js';
import { Costa2 } from './costa2.js';
import { Celeste } from './celeste.js';
import { Samborondon } from './samborondon.js';
import { Perimetral } from './perimetral.js';
import { Trinitaria } from './trinitaria.js';
import { Samanes } from './samanes.js';
import { Hospitals } from './hospitals.js';
import { Monumentos } from './monumentos.js';
import { Penas } from './penas.js';
import { Multicomercio } from './multicomercio.js';
import { SanAgustin } from './sanagustin.js';
import { Centenario } from './centenario.js';
import { CentenarioReja } from './centenarioreja.js';
import { ParquesReja } from './parquesreja.js';
import { Seminario } from './seminario.js';
import { Aurora } from './aurora.js';
import { LaJoya } from './lajoya.js';
import { VillaClub } from './villaclub.js';
import { Carga } from './carga.js';
import { ViaDaule } from './viadaule.js';
import { Duran } from './duran.js';
import { Mocoli } from './mocoli.js';
import { Noroeste } from './noroeste.js';
import { Santay } from './santay.js';
import { SamboNorte } from './sambonorte.js';
import { Custodia } from './custodia.js';
import { Suburbio } from './suburbio.js';
import { NuevoSamb } from './nuevosamb.js';
import { DuranNorte } from './duranorte.js';
import { Recreo } from './recreo.js';
import { Malecon2000 } from './malecon2000.js';
import { delPortal } from './delportal.js';
import { losArcos } from './losarcos.js';
import { villagePlaza } from './villageplaza.js';
import { adminPrefs } from './adminprefs.js';

const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
const _cc = new Map();
const C = (h) => { let c = _cc.get(h); if (!c) _cc.set(h, (c = new THREE.Color(h))); return c; };

// ---------- ayudas de geometría ----------
function centroid(p) {
  let x = 0, z = 0; const n = p.length / 2;
  for (let i = 0; i < p.length; i += 2) { x += p[i]; z += p[i + 1]; }
  return [x / n, z / n];
}
function signedArea(p) {
  let a = 0; const n = p.length / 2;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; a += p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1]; }
  return a / 2;
}
// cuadrilátero con la cara frontal hacia "hint" (vector aproximado)
function quad(b, a, bb, c, d, col, hint) {
  const ux = bb[0] - a[0], uy = bb[1] - a[1], uz = bb[2] - a[2];
  const vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
  const flip = nx * hint[0] + ny * hint[1] + nz * hint[2] < 0;
  if (flip) { nx = -nx; ny = -ny; nz = -nz; }
  const k = C(col);
  const i0 = b.vert(a[0], a[1], a[2], nx, ny, nz, k), i1 = b.vert(bb[0], bb[1], bb[2], nx, ny, nz, k);
  const i2 = b.vert(c[0], c[1], c[2], nx, ny, nz, k), i3 = b.vert(d[0], d[1], d[2], nx, ny, nz, k);
  if (flip) b.idx.push(i0, i3, i2, i0, i2, i1); else b.idx.push(i0, i1, i2, i0, i2, i3);
}
// caja orientada: centro (x,z), base y, largo a lo largo del ángulo a
// hacia dónde queda el lado tierra de la terminal: lejos de la plataforma de los aviones más cercana
function landDir(A) {
  const [x, z] = centroid(A.terminal), ob = orientedBox(A.terminal);
  let nx = -ob.uz, nz = ob.ux, best = null;
  for (const p of A.aprons || []) { const [cx, cz] = centroid(p), d = Math.hypot(cx - x, cz - z); if (!best || d < best.d) best = { d, cx, cz }; }
  if (best && (best.cx - x) * nx + (best.cz - z) * nz > 0) { nx = -nx; nz = -nz; }
  return [nx, nz];
}
function obox(b, x, y, z, L, H, W, a, col) { b.addGeometry(PRIM.box, M(x, y + H / 2, z, L, H, W, -a), col); }
// anillo de pared vertical alrededor de un centro (elipse con ejes u,v)
function ellWall(b, f, A, B, y0, y1, colFn, N, out = 1) {
  for (let i = 0; i < N; i++) {
    const t0 = (i / N) * Math.PI * 2, t1 = ((i + 1) / N) * Math.PI * 2;
    const [x0, z0] = f(Math.cos(t0) * A, Math.sin(t0) * B), [x1, z1] = f(Math.cos(t1) * A, Math.sin(t1) * B);
    const [cx, cz] = f(0, 0);
    const mx = (x0 + x1) / 2 - cx, mz = (z0 + z1) / 2 - cz;
    quad(b, [x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0], colFn(i), [mx * out, 0, mz * out]);
  }
}
// cartel con texto dibujado en un canvas (una textura por cartel; se libera con el lugar)
function sign(text, w, h, { bg = '#1d3557', fg = '#ffffff', sub = '', sun = false } = {}) {
  const H = 128, W = Math.min(2048, Math.round((H * w) / h));
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, W, H); }
  let x0 = 0;
  if (sun) {
    // sol amarillo con rayos (logo original)
    const r = H * 0.3, cx = H * 0.5, cy = H * 0.5;
    g.fillStyle = '#ffc21a';
    for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; g.beginPath(); g.moveTo(cx + Math.cos(a - 0.12) * r * 1.15, cy + Math.sin(a - 0.12) * r * 1.15); g.lineTo(cx + Math.cos(a) * r * 1.6, cy + Math.sin(a) * r * 1.6); g.lineTo(cx + Math.cos(a + 0.12) * r * 1.15, cy + Math.sin(a + 0.12) * r * 1.15); g.fill(); }
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
    x0 = H;
  }
  g.fillStyle = fg;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  let fs = sub ? 64 : 84;
  g.font = `900 ${fs}px system-ui, -apple-system, Helvetica, Arial, sans-serif`;
  const maxW = (W - x0) * 0.92;
  while (g.measureText(text).width > maxW && fs > 18) { fs -= 4; g.font = `900 ${fs}px system-ui, -apple-system, Helvetica, Arial, sans-serif`; }
  g.fillText(text, x0 + (W - x0) / 2, sub ? H * 0.38 : H * 0.53);
  if (sub) {
    let fs2 = 34; g.font = `600 ${fs2}px system-ui, -apple-system, Helvetica, Arial, sans-serif`;
    while (g.measureText(sub).width > maxW && fs2 > 12) { fs2 -= 2; g.font = `600 ${fs2}px system-ui, -apple-system, Helvetica, Arial, sans-serif`; }
    g.fillText(sub, x0 + (W - x0) / 2, H * 0.78);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: !bg, fog: true }));
  m.userData.own = true;
  return m;
}
// coloca un cartel mirando hacia (nx, nz)
function put(o, x, y, z, nx, nz) { o.position.set(x, y, z); o.rotation.y = Math.atan2(nx, nz); return o; }
export function disposeTree(o) {
  o.traverse((m) => {
    if (m.geometry) m.geometry.dispose();
    if (m.material && m.userData.own) { if (m.material.map) m.material.map.dispose(); m.material.dispose(); }
  });
}
// anillo en sentido antihorario (como lo esperan las paredes de addPrism)
function ccw(p) {
  if (signedArea(p) >= 0) return p;
  const o = [];
  for (let i = p.length - 2; i >= 0; i -= 2) o.push(p[i], p[i + 1]);
  return o;
}
// rectángulo (x, z, L, W, ángulo) a anillo
function rectRing(fp) {
  const ux = Math.cos(fp.a), uz = Math.sin(fp.a), L = fp.L / 2, W = fp.W / 2;
  const out = [];
  for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) out.push(fp.x + su * L * ux - sv * W * uz, fp.z + su * L * uz + sv * W * ux);
  return out;
}
// los dos lados más largos de un polígono: punto medio, normal hacia afuera y largo
function longEdges(p, k = 2) {
  const n = p.length / 2, s = Math.sign(signedArea(p)) || 1, e = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, ax = p[i * 2], az = p[i * 2 + 1], bx = p[j * 2], bz = p[j * 2 + 1];
    const L = Math.hypot(bx - ax, bz - az);
    e.push({ x: (ax + bx) / 2, z: (az + bz) / 2, nx: ((bz - az) / L) * s, nz: (-(bx - ax) / L) * s, L });
  }
  return e.sort((a, b) => b.L - a.L).slice(0, k);
}

// ---------- avión de pasajeros (modelo original, sin marcas reales) ----------
const LIVERIES = [
  { body: '#f4f5f7', stripe: '#1f5fa8', tail: '#1f5fa8' },
  { body: '#f4f5f7', stripe: '#d0342c', tail: '#d0342c' },
  { body: '#eef0f2', stripe: '#13a37a', tail: '#f2b632' },
  { body: '#f6f6f2', stripe: '#6b3fa0', tail: '#6b3fa0' },
];
const MILITARY = { body: '#8f979b', stripe: '#6e777b', tail: '#5c666a' };
// dibuja un avión con la nariz hacia +x local, centrado en (x, z), rumbo a, escala s
function airliner(b, x, y, z, a, lv, s = 1) {
  const ca = Math.cos(a), sa = Math.sin(a);
  const P = (u, v) => [x + u * ca * s - v * sa * s, z + u * sa * s + v * ca * s];
  const part = (geo, u, yy, v, sx, sy, sz, ry, rx, rz, col) => { const [px, pz] = P(u, v); b.addGeometry(geo, M(px, y + yy * s, pz, sx * s, sy * s, sz * s, -a + ry, rx, rz), col); };
  const half = Math.PI / 2;
  part(PRIM.cyl12, 0, 3.3, 0, 3.9, 30, 3.9, 0, 0, half, lv.body); // fuselaje
  part(PRIM.cyl12, -0.5, 2.7, 0, 3.94, 26, 1.0, 0, 0, half, lv.stripe); // franja
  part(PRIM.sphere, 15, 3.3, 0, 7, 3.8, 3.8, 0, 0, 0, lv.body); // nariz
  part(PRIM.box, 16.3, 3.9, 0, 1.6, 0.7, 2.6, 0, 0, 0, '#26313a'); // cabina
  part(PRIM.cone8, -17.5, 3.6, 0, 3.6, 7, 3.6, 0, 0, half, lv.body); // cola
  // alas (dos cajas inclinadas hacia atrás) y motores
  for (const sd of [-1, 1]) {
    part(PRIM.box, -1.5, 2.2, sd * 8.5, 5.5, 0.45, 15, sd * 0.35, 0, 0, '#d7dade');
    part(PRIM.cyl12, 1.5, 1.4, sd * 6.2, 2.0, 4.2, 2.0, 0, 0, half, '#b9bfc5');
    part(PRIM.cyl8, 3.65, 1.4, sd * 6.2, 1.5, 0.15, 1.5, 0, 0, half, '#2a2f35');
    part(PRIM.box, -16.5, 4.2, sd * 3.6, 3.2, 0.3, 6, sd * 0.4, 0, 0, '#d7dade'); // estabilizador
    part(PRIM.box, 0, 0.7, sd * 2.6, 0.5, 1.4, 0.5, 0, 0, 0, '#3a3f44'); // tren
  }
  part(PRIM.box, -17.8, 7.6, 0, 5.2, 6.5, 0.5, 0, 0, 0.55, lv.tail); // deriva
  part(PRIM.box, 12, 0.7, 0, 0.5, 1.4, 0.5, 0, 0, 0, '#3a3f44');
  // ventanillas
  part(PRIM.box, 0.5, 3.9, 0, 22, 0.35, 3.96, 0, 0, 0, '#2b3640');
}

// bus en su andén: un bus de verdad (parked.js), que se puede tomar y manejar
function bus(b, x, z, a) { parkSlot(x, z, a, { owner: b, type: 'bus' }); }

export class North {
  constructor(landmarks, places) {
    this.lm = landmarks; this.world = landmarks.world; this.scene = landmarks.scene; this.lowSpec = landmarks.lowSpec;
    this.places = places || {};
    this.sites = [];
    this.t = 0;
    this.time = 0;
    this.near = this.lowSpec ? 430 : 600;
    const w = this.world, P = this.places;
    // los edificios de OSM con nombre se dibujan aquí (su contorno sigue siendo sólido)
    const hide = () => ({});
    w.nameHooks.push({ re: /Estadio Modelo/i, fn: hide });
    w.nameHooks.push({ re: /Coliseo Cerrado Voltaire/i, fn: hide });
    w.nameHooks.push({ re: /Aeropuerto Internacional Jos[eé] Joaqu[ií]n de Olmedo/i, fn: hide });
    w.nameHooks.push({ re: /^Policentro$/i, fn: hide });

    const info = (key, name, desc, x, z, r, extra = {}) => {
      landmarks.info.push({ key, name, desc, r, x, z, ...extra });
    };
    if (P.stadium) {
      const [x, z] = centroid(P.stadium);
      info('estadio', 'Estadio Modelo Alberto Spencer', 'El estadio de la avenida de las Américas, casa del atletismo y de los clásicos de antes.', x, z, 150, { short: 'Estadio', big: true });
      this.site('estadio', x, z, 140, () => this.stadium(P.stadium));
      landmarks.pos.estadio = this.front(P.stadium, 30);
    }
    if (P.coliseo) {
      const [x, z] = centroid(P.coliseo);
      info('coliseo', 'Coliseo Voltaire Paladines Polo', 'El coliseo cerrado junto al Estadio Modelo: básquet, conciertos y peleas de box.', x, z, 70, { short: 'Coliseo' });
      this.site('coliseo', x, z, 50, () => this.coliseo(P.coliseo));
      landmarks.pos.coliseo = this.front(P.coliseo, 20);
    }
    const A = P.airport;
    if (A && A.terminal) {
      const [x, z] = centroid(A.terminal);
      info('aeropuerto', 'Aeropuerto José Joaquín de Olmedo', 'La terminal de pasajeros. Mira despegar y aterrizar los aviones sobre la pista 03/21.', x, z, 260, { short: 'Aeropuerto', big: true });
      this.site('aeropuerto', x, z, 260, () => this.airport(A));
      landmarks.pos.aeropuerto = this.landside(A, 45);
      // la terminal y el bloque de oficinas son sólidos; ?en=aeropuertoparqueo deja en el parqueo grande
      const f = terminalFrame(A, landDir(A));
      this.solid(ccw(A.terminal));
      this.solid(ccw(f.rect(...OFFICE)));
      landmarks.pos.aeropuertoparqueo = f.F(60, 140);
      // base aérea: posiciones lejos de la terminal (al sur, junto a la Ciudadela La FAE)
      const far = A.stands.filter((s) => Math.hypot(s[0] - x, s[1] - z) > 900);
      if (far.length) {
        const [fx, fz] = [far.reduce((s, v) => s + v[0], 0) / far.length, far.reduce((s, v) => s + v[1], 0) / far.length];
        this.site('base', fx, fz, 120, () => this.airbase(far, A));
      }
    }
    for (const m of P.malls || []) {
      const key = /Policentro/i.test(m.n) ? 'policentro' : /San Marino/i.test(m.n) ? 'sanmarino' : /Mall del Sol/i.test(m.n) ? 'malldelsol' : null;
      if (!key) continue;
      const ring = m.b ? ccw(m.b) : m.fp && ccw(rectRing(m.fp));
      if (!ring) continue;
      if (!m.b) this.solid(ring);
      const [x, z] = centroid(ring);
      const meta = {
        policentro: ['Policentro', 'El centro comercial de Kennedy, frente a la avenida San Jorge.', 'Policentro'],
        sanmarino: ['Centro Comercial San Marino', 'Tiendas, patio de comidas y cines junto al Policentro.', 'San Marino'],
        malldelsol: ['Mall del Sol', 'El gran centro comercial del norte, cerca del aeropuerto.', 'Mall del Sol'],
      }[key];
      info(key, meta[0], meta[1], x, z, 110, { short: meta[2], big: key === 'malldelsol' });
      this.site(key, x, z, 120, () => this.mall(key, ring));
      landmarks.pos[key] = this.front(ring, 28);
    }
    if (P.terminalFp) {
      const ring = rectRing(P.terminalFp);
      this.solid(ring);
      const [x, z] = centroid(ring);
      info('terminal', 'Terminal Terrestre de Guayaquil', 'De aquí salen los buses a todo el país. Andenes llenos día y noche.', x, z, 120, { short: 'Terminal', big: true });
      this.site('terminal', x, z, 90, () => this.busTerminal(P.terminalFp));
      landmarks.pos.terminal = this.front(ring, 30);
    }
    // barrios del norte para ?en=
    const o = w.manifest.origin, KX = 111320 * Math.cos((o.lat * Math.PI) / 180), KZ = 110574;
    const ll = (lat, lon) => [(lon - o.lon) * KX, (o.lat - lat) * KZ];
    Object.assign(landmarks.pos, {
      urdesa: ll(-2.1675, -79.9075), kennedy: ll(-2.1655, -79.8980), atarazana: ll(-2.1745, -79.8880),
    });
    this.boats();
    // la base aérea y el estero: el punto de partida va junto a los aviones / los botes
    const base = this.sites.find((s) => s.key === 'base');
    landmarks.pos.fae = base ? [base.x - 25, base.z - 25] : ll(-2.1690, -79.8860);
    const ur = landmarks.pos.urdesa, boats = this.sites.filter((s) => s.key.startsWith('bote'));
    boats.sort((a, b) => Math.hypot(a.x - ur[0], a.z - ur[1]) - Math.hypot(b.x - ur[0], b.z - ur[1]));
    landmarks.pos.estero = boats.length ? [boats[0].x - 25, boats[0].z - 25] : ur;
    // La Garzota, Alborada, Sauces y los puentes (sauces.js)
    this.sauces = new Sauces(this, { sign, put, ccw });
    // Sauces 9 con más detalle: patios con reja, peatonales, parqueaderos, explanada, parque y antena (sauces9.js)
    this.sauces9 = new Sauces9(this, { sign, put, ccw });
    // estaciones de la Metrovía (metrovia.js)
    this.metrovia = new Metrovia(this, { sign, put, ccw });
    // Parque Samanes, su estadio, lagunas y canchas (samanes.js)
    this.samanes = new Samanes(this, { sign, put, ccw });
    // La Garzota, Las Américas, Kennedy y Urdesa (kennedy.js)
    this.kennedy = new Kennedy(this, { sign, put, ccw });
    // Albán Borja, el complejo de Fedeguayas en Miraflores, Fedenador, los colegios 28 de Mayo y Dolores Sucre y el Club Nacional (miraflores.js)
    this.miraflores = new Miraflores(this, { sign, put, ccw });
    // el circo y la feria de juegos mecánicos de la Joaquín Orrantia y la Av. de las Américas (circo.js)
    this.circo = new Circo(this, { sign, put, ccw });
    // Academia y Liceo Naval, Hugo Ortiz, gimnasios, Apanor, City Mall, La Rotonda, cementerios y La Joya (norte4.js)
    this.norte4 = new Norte4(this, { sign, put, ccw });
    // El sur: Capwell, Parque Forestal, Mall del Sur, Salesiana, Armada, Molinera, CNEL… (sur.js)
    this.sur = new Sur(this, { sign, put, ccw });
    this.sur2 = new Sur2(this, { sign, put, ccw });
    // El Guasmo Sur y el Puerto Marítimo: ANDEC, la Maternidad, el Planetario, la Base Naval Sur, el puerto… (sur3.js)
    this.sur3 = new Sur3(this, { sign, put, ccw });
    // El oeste: Monumental, Ciudad Deportiva, consulado de EE. UU., Católica, El Salitral, túneles… (oeste.js)
    this.oeste = new Oeste(this, { sign, put, ccw });
    // Los Ceibos y la ESPOL: campus Gustavo Galindo, colegios, Riocentro Ceibos, IESS, Centro de Arte, karts y moteles (ceibos.js)
    this.ceibos = new Ceibos(this, { sign, put, ccw });
    // la Vía a la Costa: Puerto Azul con el Yacht Club y sus yates, las urbanizaciones, el Panteón Metropolitano,
    // el Terminal Terrestre Costa y las antenas de Cerro Azul (costa.js)
    this.costa = new Costa(this, { sign, put, ccw });
    // la Vía a la Costa del km 10 al peaje de Chongón: urbanizaciones, Holcim, las canteras, Puerto Hondo, el peaje
    // y Chongón (costa2.js)
    this.costa2 = new Costa2(this, { sign, put, ccw });
    // Ciudad Celeste y El Batán en la vía a Samborondón: Plaza Batán, Batán Town Center, colegios, Buijo City Center,
    // el Parque Bicentenario, Plaza Celeste, La Piazza, Plaza Mía, Porto Celeste e Isla Celeste con el club de Babor (celeste.js)
    this.celeste = new Celeste(this, { sign, put, ccw });
    // los primeros kilómetros de la vía a Samborondón: Riocentro Entre Ríos, Las Terrazas, Village Plaza, La Piazza,
    // La Torre, Bocca, el Teatro Sánchez Aguilar, la Clínica Kennedy, la UEES, los colegios, Plaza Navona
    // y Plaza Lagos (samborondon.js)
    this.samborondon = new Samborondon(this, { sign, put, ccw });
    // la Perimetral norte y la vía a Daule: el Mall El Fortín, el Hospital Universitario, la Entrada de la 8 y la zona
    // industrial hasta Pascuales y el puente Vicente Rocafuerte (perimetral.js)
    this.perimetral = new Perimetral(this, { sign, put, ccw });
    // Las Malvinas, la Isla Trinitaria y la Perimetral sur: piscinas de la Coviem y los 4 Mosqueteros, Mercado
    // Huancavilca, Parque Viernes Santo, el Trinipuerto, Tres Bocas y el manglar (trinitaria.js)
    this.trinitaria = new Trinitaria(this, { sign, put, ccw });
    // hospitales: Luis Vernaza, Roberto Gilbert, Paulson, Lorenzo Ponce, Hospital Guayaquil, Teodoro Maldonado Carbo,
    // Clínica Panamericana y Clínica San Francisco, con sus ambulancias (hospitals.js, ambulance.js)
    this.hospitals = new Hospitals(this, { sign, put, ccw });
    // los animales gigantes de cerámica (Guacamayo, Mono Machín, Iguana) y la Orquídea de hierro (monumentos.js)
    this.monumentos = new Monumentos(this, { sign, put, ccw });
    // Las Peñas y Puerto Santa Ana: fortines, calle de piedra, MAAC, ESPOL, The Point, Maxximus, Yoo y The Hills (penas.js)
    this.penas = new Penas(this, { sign, put, ccw });
    // el Edificio Multicomercio en Cuenca y Eloy Alfaro, con dos torres caídas y cercado como zona de desastre (multicomercio.js)
    this.multicomercio = new Multicomercio(this, { sign, put, ccw });
    // la Iglesia y la Unidad Educativa San Agustín, en Pedro Moncayo entre Urdaneta y Padre Solano (sanagustin.js)
    this.sanagustin = new SanAgustin(this, { sign, put, ccw });
    this.centenario = new Centenario(this, { sign, put, ccw });
    // la reja del parque, como la del Malecón, con una entrada al centro de cada lado (centenarioreja.js)
    this.centenarioReja = new CentenarioReja(this);
    // la Catedral, el Parque Seminario con el monumento a Bolívar y el Unipark Hotel (seminario.js)
    this.seminario = new Seminario(this, { sign, put, ccw });
    // las rejas de los parques Seminario, La Victoria, Chile y España, con una entrada al centro de cada lado (parquesreja.js)
    this.parquesReja = new ParquesReja(this);
    // La Aurora (Daule): Villa Italia y La Rioja con todas sus etapas, sus muros, portadas y garitas (aurora.js)
    this.aurora = new Aurora(this, { sign, put, ccw });
    // La Joya y Villa del Rey con sus etapas, Bali, El Condado, Plaza Madeira, Vicrieel, el colegio Torremar, el
    // Parque de la Paz y las plazas de la Av. León Febres Cordero (lajoya.js)
    this.lajoya = new LaJoya(this, { sign, put, ccw });
    // Villa Club, Santa María de Casa Grande, Casa Laguna, Sambo City, Vistana, Bosquira, Plaza Parque, Matices y Casole,
    // sus plazas, El Dorado, Ciudad Millenium, el parque de La Aurora y el colibrí del Redondel de Natura (villaclub.js)
    this.villaclub = new VillaClub(this, { sign, put, ccw });
    // los patios de contenedores junto a la Perimetral y la 25 de Julio, y la fila de tráileres en la entrada de
    // Contecon, Fertisa, TPG y Naportec (carga.js; las rutas de los tráileres las calcula pipeline/carga.mjs)
    this.carga = new Carga(this, { sign, put, ccw });
    // la vía a Daule del km 17 a El Pantanal: la Penitenciaría del Litoral, la Regional y La Roca con el control militar
    // afuera, el Parque Empresarial California, Ciudad Santiago y el Zoológico El Pantanal (viadaule.js)
    this.viadaule = new ViaDaule(this, { sign, put, ccw });
    // la primera parte de Durán: el Monumento del Pez al pie del puente, la estación del tren y el km 0, La Ferroviaria,
    // el centro con el Municipio, los mercados y el malecón, Primavera II, Abel Gilbert, la U.E. Isla Santay y el
    // parque de la Aerovía (duran.js). Va al final para que las claves que ya existen no cambien.
    this.duran = new Duran(this, { sign, put, ccw });
    // la Isla Mocolí y las urbanizaciones de los primeros kilómetros de la vía a Samborondón: sus muros, portadas y
    // garitas, las áreas comunes con la casa club, el golf, el redondel, la feria y la subestación (mocoli.js)
    this.mocoli = new Mocoli(this, { sign, put, ccw });
    // el noroeste por la Av. Casuarina: Flor de Bastión, Socio Vivienda, Sergio Toral y Monte Sinaí, con el Hospital
    // General de Monte Sinaí, los bloques de Socio Vivienda, la UE Réplica, el TIA, el cementerio, la subestación, el
    // cuartel, la cantera y los letreros de los barrios (noroeste.js). Va al final para que las claves que ya existen no cambien.
    this.noroeste = new Noroeste(this, { sign, put, ccw });
    // la Isla Santay con sus dos puentes peatonales y el sur de Durán: la Eco Aldea, la cocodrilera, el mirador, el
    // muelle, el tramo basculante, los barrios, el Hospital Ortega Moreira, el Club Difare, la UMO de la Policía y el
    // Imperio (santay.js). Va al final para que las claves que ya existen no cambien.
    this.santay = new Santay(this, { sign, put, ccw });
    // el contingente militar del Malecón frente al edificio del Banco del Litoral: camionetas, barreras, conos y soldados
    // en el carril de la acera, que queda cerrado para el tráfico (custodia.js). Al final, para no cambiar claves.
    this.custodia = new Custodia(this, { sign, put, ccw });
    // el norte de Samborondón hasta los límites del mapa: los peajes de Samborondón y del PAN, el redondel, el Puente
    // Alterno Norte, la ECOTEC, el CC Plaza Málaga, los parqueaderos con carros y los lugares de la vía a Salitre
    // (sambonorte.js). Al final, para no cambiar claves.
    this.sambonorte = new SamboNorte(this, { sign, put, ccw });
    // el Suburbio: la plazoleta del Cristo del Consuelo, el Cisne II, la piscina de olas, el mercado y la terminal del
    // Batallón, el cementerio, el parque de Puerto Lisa, el Yeyo Úraga y La 18 (suburbio.js). Al final, para no cambiar claves.
    this.suburbio = new Suburbio(this, { sign, put, ccw });
    // Nuevo Samborondón al este de Ciudad Celeste: la casa club de La Costa, el Guayaquil Country Club con el golf, y
    // Santiago con el Hospital Santiago, las torres y el Hombre Renacido (nuevosamb.js). Al final, para no cambiar claves.
    this.nuevosamb = new NuevoSamb(this, { sign, put, ccw });
    // el norte de Durán: el Club El Pedregal con su piscina de olas, la cantera del Cerro Peñón del Río, los juegos de
    // Primavera 1 y Abel Gilbert 1 y los letreros de los barrios (duranorte.js). Al final, para no cambiar claves.
    this.duranorte = new DuranNorte(this, { sign, put, ccw });
    // El Recreo y la vía a Yaguachi hasta el Redondel La Toma (recreo.js): la cantera del Cerro Grande, los parqueaderos, el
    // mercado, Roquetas del Mar, La Vienesa y los letreros de las etapas. Al final, para no cambiar claves.
    this.recreo = new Recreo(this, { sign, put, ccw });
    // el Malecón 2000: la reja azul hacia la avenida con sus entradas, y el piso de adoquines naranja (malecon2000.js).
    // Al final, para no cambiar claves.
    this.malecon2000 = new Malecon2000(this);
    // el edificio Del Portal de La Puntilla, con el restobar y discoteca Sociedad Anónima en la azotea: luces de colores,
    // música y gente de fiesta de noche (delportal.js, discoteca.js). Al final, para no cambiar claves.
    delPortal(this, { sign, put, ccw });
    // Los Arcos Plaza y Los Arcos Plaza 2, los dos edificios de oficinas al sur del Del Portal (losarcos.js). Al final,
    // para no cambiar claves.
    losArcos(this, { sign, put, ccw });
    // el centro comercial Village Plaza, en la esquina de la Av. Samborondón y la Av. Los Arcos: las dos torres, los
    // techos de teja, la cúpula de vidrio y la antena (villageplaza.js). Al final, para no cambiar claves.
    villagePlaza(this, { sign, put, ccw });
  }

  // un lugar que se arma al acercarse
  site(key, x, z, r, make) { this.sites.push({ key, x, z, r, make, obj: null, anim: null }); }
  // sólido permanente (para edificios que no vienen de OSM)
  solid(ring) {
    const n = ring.length / 2, w = this.world;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; w.addSeg(w.waterSegs, ring[i * 2], ring[i * 2 + 1], ring[j * 2], ring[j * 2 + 1]); }
  }
  // punto de partida delante del lado más largo
  front(ring, d) { const e = longEdges(ring, 1)[0]; return [e.x + e.nx * d, e.z + e.nz * d]; }
  // lado tierra de la terminal (opuesto a la pista)
  landside(A, d) {
    const [x, z] = centroid(A.terminal), ob = orientedBox(A.terminal), [nx, nz] = landDir(A);
    return [x + nx * (ob.Wd / 2 + d), z + nz * (ob.Wd / 2 + d)];
  }

  update(dt, px, pz) {
    this.time += dt;
    if (px !== undefined) { this.px = px; this.pz = pz; }
    for (const s of this.sites) if (s.obj && s.anim) s.anim(dt, this.time);
    this.t -= dt;
    if (this.t > 0 || px === undefined) return;
    this.t = 0.4;
    // se arma uno por vuelta (para no trabar el cuadro), empezando por el más cercano
    let next = null, nd = Infinity;
    for (const s of this.sites) {
      const d = Math.hypot(s.x - px, s.z - pz) - s.r;
      // apagado en el panel de administración (admin.js): no se arma, y si estaba armado se quita
      const off = adminPrefs.isOff('site:' + s.key);
      if (!s.obj && !off && d < this.near && d < nd) { next = s; nd = d; }
      else if (s.obj && (off || d > this.near + 220)) {
        this.scene.remove(s.obj);
        disposeTree(s.obj);
        s.obj = null; s.anim = null;
      }
    }
    if (next) {
      const s = next;
      s.anim = null;
      s.obj = s.make(s);
      s.obj.traverse((m) => { if (m.isMesh) m.matrixAutoUpdate = m.userData.moves || false; m.updateMatrix(); });
      this.scene.add(s.obj);
    }
  }

  // arma de una vez los sitios cercanos a (x, z) (al trasladarse desde el mapa: así sus paredes ya existen
  // cuando se busca dónde dejar al personaje)
  prepare(x, z, R = 200) {
    for (const s of this.sites) {
      if (s.obj || Math.hypot(s.x - x, s.z - z) - s.r > R || adminPrefs.isOff('site:' + s.key)) continue;
      s.anim = null;
      s.obj = s.make(s);
      s.obj.traverse((m) => { if (m.isMesh) m.matrixAutoUpdate = m.userData.moves || false; m.updateMatrix(); });
      this.scene.add(s.obj);
    }
  }

  mesh(b, m = mat, shadow = true) {
    const o = new THREE.Mesh(b.build(), m);
    if (shadow && !this.lowSpec) { o.castShadow = true; o.receiveShadow = true; }
    return o;
  }

  // ---------- Estadio Modelo Alberto Spencer ----------
  stadium(ring) {
    const ob = orientedBox(ring), g = new THREE.Group();
    const ux = ob.ux, uz = ob.uz, cx = ob.cx, cz = ob.cz;
    const y = heightAt(cx, cz);
    const f = (u, v) => [cx + u * ux - v * uz, cz + u * uz + v * ux];
    const A = ob.L / 2, B = ob.Wd / 2, D = Math.min(34, B - 52);
    const Ai = A - D, Bi = B - D, N = 64;
    const b = new Builder(), gl = new Builder();
    const SEATS = ['#f2c230', '#2f6db5', '#2f6db5', '#c8423b', '#f2c230', '#f4f4f0', '#2f6db5', '#c8423b'];
    // graderías en tres anillos escalonados (cada sector de un color, como las sillas del Modelo)
    const tiers = [[0, 0.36, 2.5, 9], [0.4, 0.7, 10, 16.5], [0.74, 1, 17.5, 23]];
    for (let i = 0; i < N; i++) {
      const t0 = (i / N) * Math.PI * 2, t1 = ((i + 1) / N) * Math.PI * 2;
      const pt = (t, k) => { const [x, z] = f(Math.cos(t) * (Ai + (A - Ai) * k), Math.sin(t) * (Bi + (B - Bi) * k)); return [x, z]; };
      const col = SEATS[Math.floor(i / (N / 16)) % SEATS.length];
      for (const [k0, k1, h0, h1] of tiers) {
        const [ax, az] = pt(t0, k0), [bx, bz] = pt(t1, k0), [cx1, cz1] = pt(t1, k1), [dx, dz] = pt(t0, k1);
        quad(b, [ax, y + h0, az], [bx, y + h0, bz], [cx1, y + h1, cz1], [dx, y + h1, dz], col, [0, 1, 0]);
        // pasillo entre anillos y contrahuella
        const [ex, ez] = pt(t0, k1 + 0.04), [fx2, fz2] = pt(t1, k1 + 0.04);
        quad(b, [dx, y + h1, dz], [cx1, y + h1, cz1], [fx2, y + h1, fz2], [ex, y + h1, ez], '#c9c5bb', [0, 1, 0]);
        const [mx, mz] = f(0, 0);
        quad(b, [ax, y, az], [bx, y, bz], [bx, y + h0, bz], [ax, y + h0, az], '#9aa0a6', [mx - ax, 0, mz - az]);
      }
    }
    // fachada exterior con pilares
    ellWall(b, f, A, B, y, y + 24, (i) => (i % 4 === 0 ? '#c4bfb3' : '#e2ddd1'), N);
    ellWall(b, f, A + 0.01, B + 0.01, y + 21.5, y + 23, () => '#2f6db5', N);
    for (let i = 0; i < N; i += 2) {
      const t = (i / N) * Math.PI * 2, [x, z] = f(Math.cos(t) * (A + 0.6), Math.sin(t) * (B + 0.6));
      b.addGeometry(PRIM.box, M(x, y + 12, z, 1.4, 24, 1.4, -t), '#b3ad9f');
    }
    // techo de la tribuna principal (lado del eje v negativo), en voladizo
    for (let i = 0; i < N; i++) {
      const t0 = (i / N) * Math.PI * 2, t1 = ((i + 1) / N) * Math.PI * 2;
      const mid = (t0 + t1) / 2;
      if (Math.sin(mid) > -0.72) continue;
      const o0 = f(Math.cos(t0) * A, Math.sin(t0) * B), o1 = f(Math.cos(t1) * A, Math.sin(t1) * B);
      const i0 = f(Math.cos(t0) * (Ai + D * 0.35), Math.sin(t0) * (Bi + D * 0.35)), i1 = f(Math.cos(t1) * (Ai + D * 0.35), Math.sin(t1) * (Bi + D * 0.35));
      quad(b, [o0[0], y + 28, o0[1]], [o1[0], y + 28, o1[1]], [i1[0], y + 25.5, i1[1]], [i0[0], y + 25.5, i0[1]], '#eef0f2', [0, 1, 0]);
      quad(b, [o0[0], y + 27.6, o0[1]], [o1[0], y + 27.6, o1[1]], [i1[0], y + 25.1, i1[1]], [i0[0], y + 25.1, i0[1]], '#8d949a', [0, -1, 0]);
      if (i % 3 === 0) b.addGeometry(PRIM.box, M(o0[0], y + 26, o0[1], 0.8, 4, 0.8), '#8d949a');
    }
    // pista atlética, campo y arcos
    const T = 9;
    for (let i = 0; i < N; i++) {
      const t0 = (i / N) * Math.PI * 2, t1 = ((i + 1) / N) * Math.PI * 2;
      const a0 = f(Math.cos(t0) * Ai, Math.sin(t0) * Bi), a1 = f(Math.cos(t1) * Ai, Math.sin(t1) * Bi);
      const b0 = f(Math.cos(t0) * (Ai - T), Math.sin(t0) * (Bi - T)), b1 = f(Math.cos(t1) * (Ai - T), Math.sin(t1) * (Bi - T));
      const c0 = f(0, 0);
      quad(b, [a0[0], y + 0.12, a0[1]], [a1[0], y + 0.12, a1[1]], [b1[0], y + 0.12, b1[1]], [b0[0], y + 0.12, b0[1]], '#b5523b', [0, 1, 0]);
      b.idx.push(...(() => {
        const k = C('#3f8f3a');
        const p0 = b.vert(c0[0], y + 0.1, c0[1], 0, 1, 0, k), p1 = b.vert(b0[0], y + 0.1, b0[1], 0, 1, 0, k), p2 = b.vert(b1[0], y + 0.1, b1[1], 0, 1, 0, k);
        return signedArea([c0[0], c0[1], b0[0], b0[1], b1[0], b1[1]]) > 0 ? [p0, p2, p1] : [p0, p1, p2];
      })());
    }
    const PL = Math.min(105, (Ai - T) * 1.6), PW = Math.min(68, (Bi - T) * 1.45);
    const ang = Math.atan2(uz, ux);
    for (let k = 0; k < 10; k++) { const [x, z] = f(-PL / 2 + (k + 0.5) * (PL / 10), 0); obox(b, x, y + 0.13, z, PL / 10, 0.02, PW, ang, k % 2 ? '#4a9e40' : '#56ab4b'); }
    const line = (u, v, l, w2) => { const [x, z] = f(u, v); obox(b, x, y + 0.16, z, l, 0.02, w2, ang, '#f4f4f0'); };
    line(0, -PW / 2, PL, 0.3); line(0, PW / 2, PL, 0.3); line(-PL / 2, 0, 0.3, PW); line(PL / 2, 0, 0.3, PW); line(0, 0, 0.3, PW);
    for (const s of [-1, 1]) {
      line(s * (PL / 2 - 16.5), 0, 0.3, 40); line(s * (PL / 2 - 8.25), -20, 16.5, 0.3); line(s * (PL / 2 - 8.25), 20, 16.5, 0.3);
      const [gx, gz] = f(s * (PL / 2 + 1), 0);
      for (const v of [-3.66, 3.66]) { const [px, pz] = f(s * (PL / 2 + 0.2), v); b.addGeometry(PRIM.cyl6, M(px, y + 1.22, pz, 0.2, 2.44, 0.2), '#ffffff'); }
      obox(b, gx - s * 0.8 * ux, y + 2.34, gz - s * 0.8 * uz, 0.2, 0.2, 7.5, ang, '#ffffff');
    }
    for (let k = 0; k < 24; k++) { const t = (k / 24) * Math.PI * 2, [x, z] = f(Math.cos(t) * 9.15, Math.sin(t) * 9.15); obox(b, x, y + 0.16, z, 2.5, 0.02, 0.3, -t + ang + Math.PI / 2, '#f4f4f0'); }
    // torres de iluminación
    for (const t of [0.7, Math.PI - 0.7, Math.PI + 0.7, -0.7]) {
      const [x, z] = f(Math.cos(t) * (A + 6), Math.sin(t) * (B + 6));
      cyl(b, x, y, z, 0.9, 44, '#8d949a', 8, 0.5);
      const [ix, iz] = f(Math.cos(t) * (A + 4), Math.sin(t) * (B + 4));
      b.addGeometry(PRIM.box, M(x, y + 45, z, 7, 4, 1, -Math.atan2(iz - z, ix - x) + Math.PI / 2), '#596066');
      gl.addGeometry(PRIM.box, M((x + ix) / 2, y + 45, (z + iz) / 2, 6, 3, 0.6, -Math.atan2(iz - z, ix - x) + Math.PI / 2), '#fff6d8');
    }
    g.add(this.mesh(b));
    g.add(new THREE.Mesh(gl.build(), glowMat));
    // letreros sobre la fachada, en los dos lados largos
    for (const s of [-1, 1]) {
      const [x, z] = f(0, s * (B + 1.2)), n = [-uz * s, ux * s];
      g.add(put(sign('ESTADIO MODELO', 46, 6, { bg: '#1d3557', sub: 'ALBERTO SPENCER HERRERA' }), x, y + 17, z, n[0], n[1]));
    }
    return g;
  }

  // ---------- Coliseo Voltaire Paladines Polo ----------
  coliseo(ring) {
    const [cx, cz] = centroid(ring);
    let r = 0; for (let i = 0; i < ring.length; i += 2) r += Math.hypot(ring[i] - cx, ring[i + 1] - cz);
    r /= ring.length / 2;
    const y = heightAt(cx, cz), g = new THREE.Group(), b = new Builder(), gl = new Builder();
    const f = (u, v) => [cx + u, cz + v], N = 40;
    ellWall(b, f, r, r, y, y + 8.5, (i) => (i % 2 ? '#eceae4' : '#e2dfd7'), N);
    ellWall(b, f, r - 0.3, r - 0.3, y + 8.5, y + 11.5, () => '#36556b', N);
    ellWall(b, f, r, r, y + 11.5, y + 14, () => '#5aa9e6', N);
    ellWall(gl, f, r + 0.05, r + 0.05, y + 9, y + 11, () => '#ffe7b0', N);
    // costillas verticales
    for (let i = 0; i < 24; i++) { const t = (i / 24) * Math.PI * 2; b.addGeometry(PRIM.box, M(cx + Math.cos(t) * (r + 0.5), y + 7, cz + Math.sin(t) * (r + 0.5), 1.2, 14, 1, -t), '#f7f6f2'); }
    // cúpula baja
    const R = 6;
    for (let k = 0; k < R; k++) {
      const a0 = (k / R) * (Math.PI / 2), a1 = ((k + 1) / R) * (Math.PI / 2);
      const r0 = Math.cos(a0) * (r + 1), r1 = Math.cos(a1) * (r + 1), h0 = y + 14 + Math.sin(a0) * 9, h1 = y + 14 + Math.sin(a1) * 9;
      for (let i = 0; i < N; i++) {
        const t0 = (i / N) * Math.PI * 2, t1 = ((i + 1) / N) * Math.PI * 2;
        quad(b, [cx + Math.cos(t0) * r0, h0, cz + Math.sin(t0) * r0], [cx + Math.cos(t1) * r0, h0, cz + Math.sin(t1) * r0], [cx + Math.cos(t1) * r1, h1, cz + Math.sin(t1) * r1], [cx + Math.cos(t0) * r1, h1, cz + Math.sin(t0) * r1], k % 2 ? '#d9dcdf' : '#cfd3d7', [Math.cos(t0), 1.2, Math.sin(t0)]);
      }
    }
    cyl(b, cx, y + 22.5, cz, 4, 1.6, '#eef0f2', 12);
    // cuatro entradas con marquesina y letrero
    for (let k = 0; k < 4; k++) {
      const t = (k / 4) * Math.PI * 2 + Math.PI / 4, nx = Math.cos(t), nz = Math.sin(t);
      const x = cx + nx * (r + 3), z = cz + nz * (r + 3);
      b.addGeometry(PRIM.box, M(x, y + 5, z, 14, 0.5, 7, -t + Math.PI / 2), '#f4f4f0');
      for (const s of [-1, 1]) b.addGeometry(PRIM.box, M(x + nx * 2.8 - nz * s * 6, y + 2.5, z + nz * 2.8 + nx * s * 6, 0.5, 5, 0.5), '#9aa0a6');
      b.addGeometry(PRIM.box, M(cx + nx * (r + 0.1), y + 2.2, cz + nz * (r + 0.1), 0.2, 4.4, 9, -t), '#3a4650');
      if (k % 2 === 0) g.add(put(sign('COLISEO VOLTAIRE PALADINES POLO', 26, 2.6, { bg: '#ffffff', fg: '#1d3557' }), cx + nx * (r + 1.3), y + 12.6, cz + nz * (r + 1.3), nx, nz));
    }
    g.add(this.mesh(b));
    g.add(new THREE.Mesh(gl.build(), glowMat));
    return g;
  }

  // ---------- Aeropuerto José Joaquín de Olmedo ----------
  airport(A) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), planes = new Builder();
    const ring = ccw(A.terminal), ob = orientedBox(ring), [tx, tz] = centroid(ring);
    const y = heightAt(tx, tz), ang = Math.atan2(ob.uz, ob.ux);
    // lado aire (hacia la plataforma de los aviones) y lado tierra (la calle y el parqueo)
    const land = landDir(A), lx = land[0], lz = land[1], ax = -lx, az = -lz;
    const rp = A.runway && A.runway.p;
    const cl = (u, v) => [ob.cx + u * ob.ux - v * ob.uz, ob.cz + u * ob.uz + v * ob.ux];
    // la terminal, el alero, el viaducto de salidas, el jardín, las oficinas y el parqueo (aeropuerto.js)
    const fT = (this.airportF = terminalFrame(A, land));
    const cover = new Builder();
    this.airportCars = olmedo({ g, b, gl, A, f: fT, y, sign, put, ccw, cover });
    const coverMesh = this.mesh(cover);
    g.add(coverMesh);
    // el alero y el viaducto se esconden mientras el jugador pasa por debajo, para que la cámara de arriba lo vea
    const hideCover = () => { const hide = this.px !== undefined && underCover(fT, this.px, this.pz); if (coverMesh.visible === hide) coverMesh.visible = !hide; };
    this.sites.find((s) => s.key === 'aeropuerto').anim = hideCover;
    // torre de control al extremo norte de la terminal, del lado aire
    const north = ob.uz < 0 ? 1 : -1;
    const [twx0, twz0] = cl(north * (ob.L / 2 + 26), 0);
    const twx = twx0 + ax * (ob.Wd / 2 + 4), twz = twz0 + az * (ob.Wd / 2 + 4);
    cyl(b, twx, y, twz, 3.4, 38, '#e9e9e6', 12, 2.6);
    cyl(b, twx, y + 38, twz, 5.2, 1, '#cfd3d7', 12);
    cyl(b, twx, y + 39, twz, 5, 4, '#2c4e66', 12);
    cyl(gl, twx, y + 39.5, twz, 5.05, 2.4, '#bfe6ff', 12);
    cyl(b, twx, y + 43, twz, 5.6, 0.8, '#f1f2f3', 12);
    b.addGeometry(PRIM.cyl6, M(twx, y + 46, twz, 0.2, 5, 0.2), '#d33');
    this.solid([twx - 4, twz - 4, twx + 4, twz - 4, twx + 4, twz + 4, twx - 4, twz + 4]);
    // mangas (puentes de abordaje)
    for (const br of A.bridges || []) {
      for (let i = 0; i + 3 < br.length; i += 2) {
        const x0 = br[i], z0 = br[i + 1], x1 = br[i + 2], z1 = br[i + 3], L = Math.hypot(x1 - x0, z1 - z0);
        if (L < 1) continue;
        obox(b, (x0 + x1) / 2, y + 4, (z0 + z1) / 2, L, 3, 3.2, Math.atan2(z1 - z0, x1 - x0), '#d5d8db');
        b.addGeometry(PRIM.box, M(x1, y + 2, z1, 0.8, 4, 0.8), '#5d646a');
      }
    }
    // aviones estacionados: la nariz hacia la terminal
    const near = (A.stands || []).filter((s) => Math.hypot(s[0] - tx, s[1] - tz) < 900);
    near.forEach((s, i) => {
      let nx = s[0], nz = s[1], ex = s.length > 2 ? s[2] : s[0] + ax, ez = s.length > 2 ? s[3] : s[1] + az;
      if (Math.hypot(ex - tx, ez - tz) < Math.hypot(nx - tx, nz - tz)) [nx, nz, ex, ez] = [ex, ez, nx, nz];
      // (nx, nz) = punto más cercano a la terminal → la nariz
      let dx = nx - ex, dz = nz - ez; let l = Math.hypot(dx, dz);
      if (l < 2) { dx = -ax; dz = -az; l = 1; }
      dx /= l; dz /= l;
      const h = Math.atan2(dz, dx);
      airliner(planes, nx - dx * 18, heightAt(nx, nz), nz - dz * 18, h, LIVERIES[i % LIVERIES.length], i % 3 === 2 ? 0.8 : 1);
      // carrito de equipaje
      obox(b, nx - dx * 18 - dz * 8, heightAt(nx, nz), nz - dz * 18 + dx * 8, 3, 1.6, 1.8, h, '#f2c230');
    });
    g.add(this.mesh(b));
    g.add(this.mesh(planes));
    g.add(new THREE.Mesh(gl.build(), glowMat));
    // un avión que aterriza, carretea y vuelve a despegar sobre la pista
    if (rp && rp.length >= 4) {
      const pb = new Builder();
      airliner(pb, 0, 0, 0, 0, LIVERIES[0], 1);
      const pl = this.mesh(pb);
      pl.userData.moves = true;
      g.add(pl);
      const x0 = rp[0], z0 = rp[1], x1 = rp[rp.length - 2], z1 = rp[rp.length - 1];
      const L = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / L, dz = (z1 - z0) / L, hy = Math.atan2(dz, dx);
      const gy = heightAt(x0, z0) + 0.2;
      const CYCLE = 70;
      this.sites.find((s) => s.key === 'aeropuerto').anim = (dt, time) => {
        hideCover();
        const t = time % CYCLE;
        let s, alt, dir = 1, pitch = 0;
        if (t < 22) { // aproximación y aterrizaje desde el norte
          const k = t / 22; s = -1400 + k * 1700; alt = Math.max(0, 110 * (1 - k * 1.25)); pitch = alt > 0 ? -0.05 : 0;
        } else if (t < 34) { // carretea frenando
          const k = (t - 22) / 12; s = 300 + (1 - (1 - k) * (1 - k)) * 900; alt = 0;
        } else if (t < 40) { s = 1200; alt = 0; dir = -1; } // da la vuelta
        else { // despega hacia el norte
          const k = (t - 40) / 30; s = 1200 - k * k * 2600; alt = Math.max(0, (k - 0.45) * 260); dir = -1; pitch = alt > 0 ? 0.16 : 0;
        }
        pl.position.set(x0 + dx * s, gy + alt, z0 + dz * s);
        pl.rotation.set(0, -(hy + (dir < 0 ? Math.PI : 0)), 0, 'YXZ');
        pl.rotation.z = pitch;
        pl.updateMatrix();
      };
    }
    return g;
  }

  // base aérea junto a la Ciudadela La FAE: hangares y aviones grises
  airbase(stands, A) {
    const g = new THREE.Group(), b = new Builder();
    const [cx, cz] = [stands.reduce((s, v) => s + v[0], 0) / stands.length, stands.reduce((s, v) => s + v[1], 0) / stands.length];
    const keep = [];
    for (const s of stands) if (!keep.some((k) => Math.hypot(k[0] - s[0], k[1] - s[1]) < 34)) keep.push(s);
    keep.forEach((s, i) => {
      let dx = s.length > 2 ? s[2] - s[0] : 1, dz = s.length > 2 ? s[3] - s[1] : 0;
      const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      airliner(b, s[0] + dx * 12, heightAt(s[0], s[1]), s[1] + dz * 12, Math.atan2(dz, dx), MILITARY, i % 2 ? 0.6 : 0.75);
    });
    // dos hangares de techo curvo
    const apron = (A.aprons || []).map((p) => ({ p, c: centroid(p) })).sort((a, b2) => Math.hypot(a.c[0] - cx, a.c[1] - cz) - Math.hypot(b2.c[0] - cx, b2.c[1] - cz))[0];
    if (apron) {
      const ob = orientedBox(apron.p), ang = Math.atan2(ob.uz, ob.ux);
      for (const s of [-1, 1]) {
        const x = ob.cx - ob.uz * (ob.Wd / 2 + 26) + ob.ux * s * 24, z = ob.cz + ob.ux * (ob.Wd / 2 + 26) + ob.uz * s * 24;
        if (this.world.blocked(x, z, 12)) continue;
        obox(b, x, heightAt(x, z), z, 40, 8, 30, ang, '#8a9197');
        b.addGeometry(PRIM.cyl16, M(x, heightAt(x, z) + 8, z, 12, 40, 30, -ang, 0, Math.PI / 2), '#a7aeb4');
        this.solid([x - 18, z - 18, x + 18, z - 18, x + 18, z + 18, x - 18, z + 18]);
      }
    }
    g.add(this.mesh(b));
    return g;
  }

  // ---------- centros comerciales ----------
  mall(key, ring) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    const [cx, cz] = centroid(ring), y = heightAt(cx, cz), ob = orientedBox(ring), ang = Math.atan2(ob.uz, ob.ux);
    const S = {
      policentro: { h: 13, wall: '#efe6d2', band: '#b8613a', roof: '#c9c4b8', txt: 'POLICENTRO', bg: '#b8613a' },
      sanmarino: { h: 20, wall: '#e8e2d6', band: '#24476b', roof: '#bfc3c6', txt: 'SAN MARINO', bg: '#24476b', sub: 'CENTRO COMERCIAL' },
      malldelsol: { h: 15, wall: '#f4f1ea', band: '#f2a81d', roof: '#d0d3d5', txt: 'MALL DEL SOL', bg: '#ffffff', fg: '#e07b00', sun: true },
    }[key];
    addPrism(b, ring, y, y + S.h, S.wall, S.roof, { windows: false });
    addPrism(b, ring, y + S.h - 3, y + S.h - 1.6, S.band, S.roof, { windows: false });
    // vitrinas en la planta baja (brillan de noche)
    const edges = longEdges(ring, 4);
    for (const e of edges) {
      const a = Math.atan2(e.nz, e.nx) + Math.PI / 2;
      gl.addGeometry(PRIM.box, M(e.x + e.nx * 0.15, y + 2.4, e.z + e.nz * 0.15, e.L * 0.8, 3.2, 0.2, -a), '#ffe9c2');
      // marquesina de entrada
      b.addGeometry(PRIM.box, M(e.x + e.nx * 4, y + 5.2, e.z + e.nz * 4, 16, 0.5, 8, -a), '#f6f6f4');
      for (const s of [-1, 1]) b.addGeometry(PRIM.box, M(e.x + e.nx * 7.4 + e.nz * s * 7.2, y + 2.6, e.z + e.nz * 7.4 - e.nx * s * 7.2, 0.4, 5.2, 0.4), '#9aa0a6');
    }
    // techo: claraboyas y equipos de aire acondicionado
    const top = y + S.h;
    if (key === 'malldelsol') {
      for (const s of [-0.28, 0, 0.28]) {
        const x = ob.cx + ob.ux * ob.L * s, z = ob.cz + ob.uz * ob.L * s;
        cyl(b, x, top, z, s === 0 ? 15 : 9, s === 0 ? 9 : 6, '#7fb2d6', 16);
        b.addGeometry(PRIM.hemi, M(x, top + (s === 0 ? 9 : 6), z, s === 0 ? 30 : 18, 7, s === 0 ? 30 : 18), '#a9d0ea');
      }
    } else {
      obox(b, ob.cx, top, ob.cz, ob.L * 0.5, 2.2, 10, ang, '#8fb6d3');
    }
    for (let k = 0; k < 8; k++) {
      const u = (((k * 37) % 100) / 100 - 0.5) * ob.L * 0.7, v = (((k * 61) % 100) / 100 - 0.5) * ob.Wd * 0.6;
      const x = ob.cx + u * ob.ux - v * ob.uz, z = ob.cz + u * ob.uz + v * ob.ux;
      obox(b, x, top, z, 4, 1.8, 3, ang, '#b5b9bc');
    }
    g.add(this.mesh(b));
    g.add(new THREE.Mesh(gl.build(), glowMat));
    // letreros en los dos lados más largos
    for (const e of longEdges(ring, 2)) {
      const w = Math.min(36, e.L * 0.6);
      g.add(put(sign(S.txt, w, w / 6.5, { bg: S.bg, fg: S.fg || '#ffffff', sub: S.sub, sun: S.sun }), e.x + e.nx * 0.6, y + S.h - 5.5, e.z + e.nz * 0.6, e.nx, e.nz));
    }
    return g;
  }

  // ---------- Terminal Terrestre ----------
  busTerminal(fp) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    const ring = ccw(rectRing(fp)), y = heightAt(fp.x, fp.z), ux = Math.cos(fp.a), uz = Math.sin(fp.a);
    const cl = (u, v) => [fp.x + u * ux - v * uz, fp.z + u * uz + v * ux];
    addPrism(b, ring, y, y + 16, '#c7ccd1', '#b4babf', { windows: false });
    addPrism(b, ring, y + 5, y + 10, '#3b6a8f', '#b4babf', { windows: false });
    // gran techo curvo a lo largo
    b.addGeometry(PRIM.cyl16, M(fp.x, y + 16, fp.z, 14, fp.L + 10, fp.W + 6, -fp.a, 0, Math.PI / 2), '#e3e6e9');
    // franja luminosa
    for (const s of [-1, 1]) { const [x, z] = cl(0, s * (fp.W / 2 + 0.2)); gl.addGeometry(PRIM.box, M(x, y + 7.5, z, fp.L * 0.9, 1.2, 0.3, -fp.a), '#ffe9c2'); }
    // andenes con techo y buses en un lado largo
    const COLS = ['#2f8f5b', '#c8423b', '#1f5fa8', '#f2b632', '#ffffff', '#6b3fa0', '#e86a1f'];
    const v0 = fp.W / 2 + 10;
    const [rx, rz] = cl(0, v0);
    obox(b, rx, y + 5, rz, fp.L, 0.5, 16, fp.a, '#d5d8db');
    for (let k = 0; k <= 8; k++) { const [x, z] = cl(-fp.L / 2 + (k / 8) * fp.L, v0 - 7); b.addGeometry(PRIM.box, M(x, y + 2.5, z, 0.5, 5, 0.5), '#8d949a'); }
    const nb = Math.floor(fp.L / 4.4);
    for (let k = 0; k < nb; k++) {
      if (k % 3 === 2) continue;
      const [x, z] = cl(-fp.L / 2 + (k + 0.5) * (fp.L / nb), v0 + 1);
      bus(b, x, z, fp.a + Math.PI / 2, COLS[k % COLS.length], y);
    }
    g.add(this.mesh(b));
    g.add(new THREE.Mesh(gl.build(), glowMat));
    for (const s of [-1, 1]) {
      const [x, z] = cl(0, s * (fp.W / 2 + 0.6));
      g.add(put(sign('TERMINAL TERRESTRE', 40, 5, { bg: '#16324f', sub: 'GUAYAQUIL' }), x, y + 12.8, z, -uz * s, ux * s));
    }
    return g;
  }

  // ---------- botes de remo y kayaks en el Estero Salado ----------
  boats() {
    const spots = (this.places.boats || []).map(([x, z, d]) => ({ x, z, dir: d ? [0, 1] : [1, 0] }));
    spots.forEach((s, idx) => {
      this.site('bote' + idx, s.x, s.z, 0, (site) => {
        const g = new THREE.Group();
        const mk = (kayak) => {
          const b = new Builder();
          if (kayak) {
            b.addGeometry(PRIM.sphere, M(0, 0.15, 0, 4.2, 0.45, 0.75), idx % 2 ? '#f2b632' : '#d0342c');
            b.addGeometry(PRIM.box, M(0, 0.6, 0, 0.5, 0.8, 0.4), '#1d3557');
            b.addGeometry(PRIM.box, M(0, 0.75, 0, 0.12, 0.08, 2.6, 0.4), '#333333');
          } else {
            b.addGeometry(PRIM.sphere, M(0, 0.1, 0, 7.5, 0.5, 0.9), '#f4f4f0');
            for (const u of [-2.4, -0.8, 0.8, 2.4]) {
              b.addGeometry(PRIM.box, M(u, 0.55, 0, 0.45, 0.7, 0.4), '#1f5fa8');
              b.addGeometry(PRIM.box, M(u, 0.45, 0, 0.1, 0.06, 4.4, 0.2), '#7a5a3a');
            }
          }
          const m = this.mesh(b, mat, false);
          m.userData.moves = true;
          return m;
        };
        const a = mk(true), r = mk(false);
        g.add(a, r);
        const wy = 0.25;
        site.anim = (dt, time) => {
          const k = Math.sin(time * 0.12 + idx), k2 = Math.sin(time * 0.09 + idx * 2);
          a.position.set(s.x + s.dir[0] * k * 16 - s.dir[1] * 5, wy + Math.sin(time * 2 + idx) * 0.05, s.z + s.dir[1] * k * 16 + s.dir[0] * 5);
          a.rotation.y = -Math.atan2(s.dir[1], s.dir[0]) + (Math.cos(time * 0.12 + idx) < 0 ? Math.PI : 0);
          r.position.set(s.x - s.dir[0] * k2 * 18 + s.dir[1] * 5, wy, s.z - s.dir[1] * k2 * 18 - s.dir[0] * 5);
          r.rotation.y = -Math.atan2(s.dir[1], s.dir[0]) + (Math.cos(time * 0.09 + idx * 2) > 0 ? Math.PI : 0);
          a.updateMatrix(); r.updateMatrix();
        };
        return g;
      });
    });
  }
}
