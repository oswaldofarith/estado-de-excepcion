// Una casa hecha a partir de un modelo 3D, con sus interiores: se entra caminando, las puertas se abren solas y se sube
// por sus escaleras. Aquí está lo que tienen en común; lo propio de cada una (dónde va, por dónde se cierra, sus
// escaleras) lo ponen casaestribor.js y casasauces.js. Los modelos se aligeran con pipeline/casa-estribor y casa-sauces9.
//
// Hay tres versiones: la de lejos (se baja primero, y es la única que se ve desde la calle de al lado), y al acercarse
// la de computadora o la del teléfono, con las texturas y los muebles. La luz de adentro viene calculada en cada punto:
// cuánto cielo ve, cuánta luz del día le llega rebotada y cuánta de las lámparas, que de noche se encienden.
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NIGHT } from './fx.js';
import { casas, yo } from './interior.js';

const R = 0.22, PASO = 0.66; // radio del cuerpo adentro, y el escalón más alto que sube o baja

// ---------- lo que se baja ----------
const bajado = {};
const trae = (k, f) => (bajado[k] ||= f().catch(() => { delete bajado[k]; return null; })); // sin señal: se intenta otra vez al rato
const json = (f) => fetch(`./casas3d/${f}.json`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
const bytes = (s) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
export function decodeParte(p) {
  const n = p.nv, dec = (k, s) => { const u = new Uint8Array(n * s); MeshoptDecoder.decodeVertexBuffer(u, n, s, bytes(p[k])); return u.buffer; };
  const q = new Uint16Array(dec('p', 8)), pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) pos[i * 3 + a] = p.min[a] + (q[i * 4 + a] / 65535) * (p.max[a] - p.min[a]);
  const w = n > 65535 ? 4 : 2, ib = new Uint8Array(p.ni * w);
  MeshoptDecoder.decodeIndexBuffer(ib, p.ni, w, bytes(p.i));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(dec('n', 4)), 4, true));
  g.setAttribute('aU', new THREE.BufferAttribute(new Int16Array(dec('u', 4)), 2));
  g.setAttribute('aC', new THREE.BufferAttribute(new Uint8Array(dec('c', 4)), 4, true));
  g.setAttribute('aL', new THREE.BufferAttribute(new Uint8Array(dec('l', 4)), 4, true));
  g.setIndex(new THREE.BufferAttribute(w === 4 ? new Uint32Array(ib.buffer) : new Uint16Array(ib.buffer), 1));
  g.computeBoundingSphere();
  return g;
}
const modelo = (f) => trae(f, async () => {
  const [j] = await Promise.all([json(f), MeshoptDecoder.ready]);
  const o = {};
  for (const k in j.parts) o[k] = decodeParte(j.parts[k]);
  return { g: o, tex: j.tex && await texturas(j.tex), M: j.mapas && decodeMapas(j.mapas) };
});
// las texturas vienen una debajo de otra en una sola imagen, y se vuelven capas de una misma textura
async function texturas(b64) {
  const im = await createImageBitmap(new Blob([bytes(b64)], { type: 'image/webp' }));
  const L = im.width, n = im.height / L, c = document.createElement('canvas');
  c.width = L; c.height = im.height;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(im, 0, 0);
  const t = new THREE.DataArrayTexture(new Uint8Array(x.getImageData(0, 0, L, im.height).data.buffer), L, L, n);
  t.format = THREE.RGBAFormat; t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
// los mapas: tiras de «cuántas celdas iguales siguen»
export function decodeMapas(j) {
  const nc = j.nx * j.nz;
  const bits = (s, n) => { const b = bytes(s), o = new Uint8Array(n); let p = 0, i = 0, a = 0; while (p < b.length) { let v = 0, h = 0, c; do { c = b[p++]; v |= (c & 127) << h; h += 7; } while (c > 127); if (a) o.fill(1, i, i + v); i += v; a ^= 1; } return o; };
  const alt = (s) => { const b = bytes(s), o = new Float32Array(nc); let p = 0, i = 0, y = 0; const v = () => { let r = 0, h = 0, c; do { c = b[p++]; r |= (c & 127) << h; h += 7; } while (c > 127); return r; }; while (p < b.length) { const d = v(), n = v(); y += d & 1 ? -(d + 1) / 2 : d / 2; o.fill(y / 100, i, i + n); i += n; } return o; };
  return { ...j, L: [bits(j.lb, nc), bits(j.la, nc)], H: [alt(j.hb), alt(j.ha)], V: bits(j.v, (j.nx / 2) * (j.nz / 2) * j.ny) };
}

// ---------- el material ----------
// uno solo para toda la casa (U: las texturas y el corte, que son de cada una): color por punto, textura por capas y la luz calculada; con CORTE se quita lo que está
// por encima de la altura uCorte (la vista de arriba, con el personaje adentro) y las paredes cortadas se ven macizas
function material(U, op = {}) {
  const { corte, vidrio, lejos, hoja, ...o } = op;
  const m = new THREE.MeshLambertMaterial(o);
  m.defines = { ...(corte && { CORTE: 1 }), ...(vidrio && { VIDRIO: 1 }), ...(lejos && { LEJOS: 1 }), ...(hoja && { HOJA: 1 }) };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'attribute vec2 aU;\nattribute vec4 aC, aL;\nvarying vec2 vU;\nvarying vec4 vC, vL;\nvarying float vY;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vU = aU / 1024.0; vC = aC; vL = aL; vY = (modelMatrix * vec4(position, 1.0)).y;');
    sh.fragmentShader = `precision highp sampler2DArray;
uniform sampler2DArray uT; uniform float uNoche, uCorte;
varying vec2 vU; varying vec4 vC, vL; varying float vY;
` + sh.fragmentShader
      .replace('#include <color_fragment>', `#ifdef CORTE
  if (vY > uCorte) discard;
#endif
  float capa = floor(vL.w * 255.0 + 0.5);
  diffuseColor = vec4(vC.rgb * vC.rgb, vC.a);
#ifndef LEJOS
  vec3 dib = texture(uT, vec3(vU, max(capa - 1.0, 0.0))).rgb;
  if (capa > 0.5 && capa < 200.0) diffuseColor.rgb *= dib;
#endif`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  float cielo = vL.y * vL.y, lam = vL.z * vL.z * 2.0;
  // adentro el ojo se acostumbra: la penumbra se ve más clara de lo que mide
  reflectedLight.directDiffuse *= smoothstep(0.06, 0.4, vL.x);
  reflectedLight.indirectDiffuse *= mix(0.34 + 0.95 * sqrt(cielo), 1.0, smoothstep(0.45, 0.95, cielo));
  totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.83, 0.62) * pow(lam, 0.7) * mix(0.62, 0.95, uNoche);
  if (capa > 200.0) totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.86, 0.66) * mix(0.35, 1.5, uNoche);
#ifdef VIDRIO
  // de lejos no se dibujan los cuartos: el vidrio va casi opaco, y de noche con el resplandor de adentro
  #ifdef LEJOS
  diffuseColor.a = 0.94; totalEmissiveRadiance += vec3(1.0, 0.72, 0.42) * 0.42 * uNoche;
  #endif
#endif`)
      .replace('#include <opaque_fragment>', `#if defined(CORTE) && !defined(HOJA) && !defined(VIDRIO)
  if (!gl_FrontFacing) outgoingLight = vec3(0.05, 0.047, 0.045);
#endif
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'casamodelo' + JSON.stringify(op);
  return m;
}
const materiales = (U) => ({
  casa: material(U), corte: material(U, { corte: 1, side: THREE.DoubleSide }), hojas: material(U, { side: THREE.DoubleSide }),
  vidrio: material(U, { vidrio: 1, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
  lejos: material(U, { lejos: 1 }), lejosH: material(U, { lejos: 1, side: THREE.DoubleSide }), lejosV: material(U, { lejos: 1, vidrio: 1, transparent: true }),
  hoja: new THREE.MeshLambertMaterial({ color: '#b9c9cc', transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }),
  marco: new THREE.MeshLambertMaterial({ color: '#2a2a2c' }),
  // el tapón: no se ve, pero no deja que el terreno se pinte encima de lo hundido
  tapon: new THREE.MeshBasicMaterial({ colorWrite: false }),
});

// ---------- la casa ----------
// K, lo propio de cada una (todo en metros, en el modelo): f, el archivo; o y u, en el mundo, el origen del modelo y hacia
// dónde va su x al revés; y, la altura del cero; cerco, por dónde no pasan los carros ni la gente (y nadie, mientras no
// bajen los mapas); caja [x0, x1, z0, z1], donde manda ella; cuerpo, lo mismo para la distancia; sube y baja, las alturas a
// las que se cambia del mapa de abajo al de arriba; alta, desde dónde se entra ya en el de arriba; losa, entre pisos;
// junto, a qué distancia se ve a tamaño real (interior.js); entradas, las puertas de la calle (entradas.js)
export class CasaModelo {
  constructor(north, K) {
    this.north = north; this.low = !!north.lowSpec; this.K = K;
    this.ux = K.u[0]; this.uz = K.u[1]; this.px = K.o[0]; this.pz = K.o[1]; this.y = K.y;
    this.U = { uT: { value: null }, uNoche: NIGHT, uCorte: { value: 1e5 }, uLejos: { value: 0 } };
    this.mats = null;
    this.lista = false; this.capa = 0; this.piso_ = 0; this.sentido = 0; this.M = null; this.puertas = [];
    this.g = null; this.corte = 1e5; this.pared = null;
    const w = north.world, C = K.cerco, m = C.length;
    w.casaSegs ||= new Map();
    C.forEach((a, i) => { const b = C[(i + 1) % m]; w.addSeg(w.casaSegs, ...this.W(...a), ...this.W(...b)); });
    casas.push(this);
  }
  // lo que cambia de una casa a otra
  garaje() { return false; } // ¿hasta ahí entra un carro?
  enEscala() { return false; } // ¿está en una escalera? (a, b, altura)
  porEscala() { return false; } // ¿está cerca de la escalera, desde donde se ve el otro piso?
  adentro() { return true; } // ¿pasó el cerramiento?
  enEscalera() { return null; } // el rumbo que da la escalera, si es curva
  extras() {} // lo que se agrega al armarla de cerca
  materiales() { return (this.mats ||= materiales(this.U)); }
  W(x, z) { return [this.px - this.ux * x + this.uz * z, this.pz - this.uz * x - this.ux * z]; }
  // del mundo al modelo
  X(x, z) { return -(x - this.px) * this.ux - (z - this.pz) * this.uz; }
  Z(x, z) { return (x - this.px) * this.uz - (z - this.pz) * this.ux; }
  en(x, z) { const a = this.X(x, z), b = this.Z(x, z); const [x0, x1, z0, z1] = this.K.caja; return a > x0 && a < x1 && b > z0 && b < z1; }

  // ---------- por dónde se camina ----------
  celda(a, b) { const M = this.M, i = Math.floor((a - M.x0) * 20), j = Math.floor((b - M.z0) * 20); return i < 0 || j < 0 || i >= M.nx || j >= M.nz ? -1 : j * M.nx + i; }
  libre(a, b, k = this.capa) { const c = this.celda(a, b); return c < 0 || this.M.L[k][c] === 1; }
  alto(a, b, k = this.capa) { const c = this.celda(a, b); return c < 0 ? 0 : this.M.H[k][c]; }
  // el piso bajo el protagonista (cuerpo) o bajo uno de sus pies
  piso(x, z, ref, cuerpo) {
    const a = this.X(x, z), b = this.Z(x, z);
    if (!this.libre(a, b)) return cuerpo ? this.y + this.piso_ : NaN;
    const y = this.y + this.alto(a, b);
    if (!cuerpo && Math.abs(y - (this.y + this.piso_)) > 0.45) return this.y + this.piso_;
    return y;
  }
  pisoCarro(x, z) {
    const a = this.X(x, z), b = this.Z(x, z);
    return this.garaje(a, b) && this.M.L[0][Math.max(0, this.celda(a, b))] ? this.y + Math.min(0.3, this.alto(a, b, 0)) : -Infinity;
  }
  // saca el círculo (a, b) de lo que choca; cada vuelta, de la celda que más se mete
  choca(q, k, r = R) {
    const M = this.M, L = M.L[k];
    for (let t = 0; t < 8; t++) {
      let d2 = r * r - 1e-6, ex = 0, ez = 0, hay = false;
      const i0 = Math.max(0, Math.floor((q.a - r - M.x0) * 20)), i1 = Math.min(M.nx - 1, Math.floor((q.a + r - M.x0) * 20));
      const j0 = Math.max(0, Math.floor((q.b - r - M.z0) * 20)), j1 = Math.min(M.nz - 1, Math.floor((q.b + r - M.z0) * 20));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        if (L[j * M.nx + i]) continue;
        const x0 = M.x0 + i * 0.05, z0 = M.z0 + j * 0.05;
        const dx = q.a - Math.max(x0, Math.min(x0 + 0.05, q.a)), dz = q.b - Math.max(z0, Math.min(z0 + 0.05, q.b)), d = dx * dx + dz * dz;
        if (d < d2) { d2 = d; ex = dx; ez = dz; hay = true; }
      }
      if (!hay) return true;
      const d = Math.sqrt(d2);
      if (d < 1e-5) return false; // el centro quedó adentro
      q.a += (ex / d) * (r - d + 1e-4); q.b += (ez / d) * (r - d + 1e-4);
    }
    return false;
  }
  entra(p, gy) {
    const a = this.X(p.x, p.z), b = this.Z(p.x, p.z);
    this.capa = gy != null && gy - this.y > this.K.alta && this.libre(a, b, 1) && this.M.L[1][Math.max(0, this.celda(a, b))] ? 1 : 0;
    this.piso_ = this.alto(a, b);
  }
  sale() { this.sentido = 0; this.capa = 0; }
  // (x0, z0) → p, de a 8 cm, resbalando por las paredes y sin saltar de un piso a otro
  mueve(p, x0, z0, yo) {
    let a = this.X(x0, z0), b = this.Z(x0, z0);
    const a1 = this.X(p.x, p.z), b1 = this.Z(p.x, p.z), D = Math.hypot(a1 - a, b1 - b), q = { a, b };
    if (D > 3) { q.a = a = a1; q.b = b = b1; this.piso_ = this.alto(a, b); }
    if (!this.libre(q.a, q.b)) this.saca(q);
    a = q.a; b = q.b;
    const n = D > 3 ? 1 : Math.max(1, Math.ceil(D / 0.08)), da = D > 3 ? 0 : (a1 - this.X(x0, z0)) / n, db = D > 3 ? 0 : (b1 - this.Z(x0, z0)) / n;
    const cabe = () => this.choca(q, this.capa) && this.libre(q.a, q.b) && Math.abs(this.alto(q.a, q.b) - this.piso_) <= PASO;
    for (let i = 0; i < n; i++) {
      const pa = q.a, pb = q.b;
      q.a = pa + da; q.b = pb + db;
      if (!cabe()) { q.a = pa + da; q.b = pb; if (!cabe()) { q.a = pa; q.b = pb + db; if (!cabe()) { q.a = pa; q.b = pb; } } }
      this.piso_ = this.alto(q.a, q.b);
      // la escalera está en los dos mapas; a media altura se pasa de uno al otro
      if (this.capa === 0 && this.piso_ > this.K.sube && this.M.L[1][Math.max(0, this.celda(q.a, q.b))]) this.capa = 1;
      else if (this.capa === 1 && this.piso_ < this.K.baja && this.M.L[0][Math.max(0, this.celda(q.a, q.b))]) this.capa = 0;
    }
    [p.x, p.z] = this.W(q.a, q.b);
    const h = this.piso_;
    yo.escalera = this.enEscala(q.a, q.b, h);
    yo.adentro = this.adentro(q.a, q.b);
    yo.piso = this.y + h;
    yo.techo = yo.adentro && this.techoSobre(q.a, q.b, h + 1.9) < 5;
  }
  // quedó metido en una pared (se guardó la partida ahí, o lo dejaron ahí): al sitio libre más cercano
  saca(q) {
    for (let r = 0.05; r < 3; r += 0.05) for (let t = 0; t < 24; t++) {
      const o = { a: q.a + Math.cos(t * 0.2618) * r, b: q.b + Math.sin(t * 0.2618) * r };
      if (this.libre(o.a, o.b) && this.choca(o, this.capa) && this.libre(o.a, o.b)) { q.a = o.a; q.b = o.b; this.piso_ = this.alto(o.a, o.b); return; }
    }
  }
  // ---------- la cámara ----------
  // ¿hay pared, techo o mueble en este punto del modelo?
  voz(a, y, b) {
    const M = this.M, i = Math.floor((a - M.x0) * 10), j = Math.floor((b - M.z0) * 10), k = Math.floor((y - M.y0) * 10), nx = M.nx / 2;
    return i >= 0 && j >= 0 && k >= 0 && i < nx && j < M.nz / 2 && k < M.ny && M.V[(k * (M.nz / 2) + j) * nx + i] === 1;
  }
  tapa(x, y, z) {
    const a = this.X(x, z), b = this.Z(x, z), h = y - this.y;
    if (this.voz(a, h, b)) return true;
    for (const p of this.puertas) if (p.k < 0.5 && a > p.a[0] - 0.05 && a < p.b[0] + 0.05 && b > p.a[2] - 0.05 && b < p.b[2] + 0.05 && h > p.a[1] && h < p.b[1]) return true;
    return false;
  }
  techoSobre(a, b, h) { for (let y = h; y < 9; y += 0.1) if (this.voz(a, y, b)) return y - h; return 99; }
  // hasta dónde puede irse la cámara desde (x, y, z) en la dirección (dx, dy, dz), dejando 16 cm alrededor
  alcance(x, y, z, dx, dy, dz, max) {
    const m = 0.16, l = Math.hypot(dx, dz) || 1, sx = (-dz / l) * m, sz = (dx / l) * m;
    for (let t = 0.12; t <= max; t += 0.07) {
      const X = x + dx * t, Y = y + dy * t, Z = z + dz * t;
      if (this.tapa(X, Y, Z) || this.tapa(X + sx, Y, Z + sz) || this.tapa(X - sx, Y, Z - sz) || this.tapa(X, Y + m, Z) || this.tapa(X, Y - m, Z)) return Math.max(0.25, t - 0.14);
    }
    return max;
  }

  // ---------- lo que se dibuja ----------
  arma(site) {
    const g = new THREE.Group();
    g.position.set(this.px, this.y, this.pz);
    g.rotation.y = Math.atan2(this.uz, -this.ux);
    this.g = g; this.lejos = null; this.cerca = null; this.pide = false; this.puertas = []; this.hojas = [];
    const baja = () => modelo(this.K.f + '-lejos').then((d) => {
      if (this.g !== g) return;
      if (!d) { this.falla = true; setTimeout(baja, 5000); return; } // sin señal: otra vez, que sin esto no hay casa
      this.falla = false;
      this.M = d.M; this.lista = true; // ya se sabe por dónde se camina: se puede entrar
      const l = this.lejos = new THREE.Group(), m = this.materiales();
      for (const k in d.g) l.add(this.malla(d.g[k], k === 'casa' ? m.lejos : k === 'hojas' ? m.lejosH : m.lejosV, k !== 'vidrio'));
      this.pon(l);
      if (this.cerca) { l.visible = false; this.armaPuertas(); }
    });
    baja();
    site.anim = (dt) => this.anima(dt);
    return g;
  }
  malla(geo, mat, sombra) {
    const o = new THREE.Mesh(geo, mat);
    if (sombra && !this.low) { o.castShadow = true; o.receiveShadow = true; }
    return o;
  }
  pon(o) { o.traverse((m) => { m.matrixAutoUpdate = !!m.userData.moves; m.updateMatrix(); }); this.g.add(o); }
  armaCerca() {
    const g = this.g, f = this.K.f + (this.low ? '-l' : '');
    this.pide = true;
    modelo(f).then((r) => {
      if (this.g !== g) return;
      this.falla = !r;
      if (!r) { setTimeout(() => { this.pide = false; }, 5000); return; }
      const d = r.g;
      this.U.uT.value = r.tex;
      const c = this.cerca = new THREE.Group(), m = this.materiales();
      this.geos = d; this.P = {};
      for (const k in d) if (k[0] !== 'p') {
        const o = this.P[k] = this.malla(d[k], k === 'hojas' ? m.hojas : k === 'vidrio' ? m.vidrio : m.casa, k === 'casa' || k === 'hojas');
        if (k.startsWith('dentro') && !this.low) o.receiveShadow = true;
        if (k === 'vidrio') o.renderOrder = 2;
        c.add(o);
      }
      this.extras(c, m);
      this.pon(c);
      if (this.lejos) this.lejos.visible = false;
      if (this.M) this.armaPuertas();
    });
  }
  armaPuertas() {
    if (this.puertas.length || !this.geos) return;
    const m = this.materiales(), g = new THREE.Group(), fijas = [];
    this.M.piezas.forEach((p, i) => {
      if (p.t === 'giro') {
        const o = new THREE.Group(), h = this.malla(this.geos['p' + i], m.casa, true);
        o.position.set(p.eje[0], 0, p.eje[1]); h.position.set(-p.eje[0], 0, -p.eje[1]);
        o.userData.moves = true;
        o.add(h); g.add(o);
        this.hojas.push(h);
        this.puertas.push({ n: p.n, calle: !!(this.K.entradas || []).some((e) => e.puertas.includes(p.n)), pide: 0, o, a: p.a, b: p.b, x: (p.a[0] + p.b[0]) / 2, z: (p.a[2] + p.b[2]) / 2, y: p.a[1], g: (-this.M.giros[i] * p.g * Math.PI) / 180, k: 0 });
        return;
      }
      // los ventanales corredizos: cada hoja, un vidrio con su marco; la que se abre se desliza detrás de la de al lado.
      // Las fijas de cada piso van juntas en una sola pieza
      for (let q = 0; q < p.L.length - 1; q++) {
        const L0 = p.L[q], L1 = p.L[q + 1], an = L1 - L0, al = p.y1 - p.y0, abre = q === p.cual, c = (L0 + L1) / 2, pl = p.p + (abre ? 0.055 : 0);
        const caja = (w, h, t, u, v) => { const b = new THREE.BoxGeometry(w, h, t); b.translate(u, v, 0); return b; };
        const vid = [caja(an - 0.08, al - 0.08, 0.012, 0, 0)], mar = [];
        for (const s of [-1, 1]) mar.push(caja(0.045, al, 0.045, s * (an / 2 - 0.022), 0), caja(an, 0.045, 0.045, 0, s * (al / 2 - 0.022)));
        const sitio = [p.e === 'x' ? c : pl, (p.y0 + p.y1) / 2, p.e === 'x' ? pl : c], gira = p.e === 'z' ? Math.PI / 2 : 0;
        if (!abre) {
          const f = (fijas[p.y0 > 3 ? 1 : 0] ||= { vid: [], mar: [], y0: p.y0 });
          for (const [de, a] of [[vid, f.vid], [mar, f.mar]]) for (const b of de) { b.rotateY(gira); b.translate(...sitio); a.push(b); }
          continue;
        }
        const o = this.ventana(vid, mar, p.y0);
        o.position.set(...sitio); o.rotation.y = gira; o.userData.moves = true;
        g.add(o);
        const a = p.e === 'x' ? [L0, p.y0, p.p - 0.03] : [p.p - 0.03, p.y0, L0], b = p.e === 'x' ? [L1, p.y1, p.p + 0.03] : [p.p + 0.03, p.y1, L1];
        this.puertas.push({ o, a, b, x: (a[0] + b[0]) / 2, z: (a[2] + b[2]) / 2, y: p.y0, corre: p.e, de: c, a_: c + p.hacia * (an - 0.1), k: 0 });
      }
    });
    for (const f of fijas) if (f) g.add(this.ventana(f.vid, f.mar, f.y0));
    this.grupoP = g;
    this.pon(g); this.cerca.add(g);
  }
  ventana(vid, mar, y0) {
    const m = this.materiales(), o = new THREE.Group(), v = new THREE.Mesh(mergeGeometries(vid), m.hoja);
    v.renderOrder = 3; o.add(v, new THREE.Mesh(mergeGeometries(mar), m.marco));
    o.userData.y0 = y0; this.hojas.push(o);
    return o;
  }
  // cada cuadro, con la casa armada
  anima(dt) {
    const px = this.north.px, pz = this.north.pz;
    if (px === undefined) return;
    const a = this.X(px, pz), b = this.Z(px, pz), [bx0, bx1, bz0, bz1] = this.K.cuerpo, d = Math.hypot(Math.max(bx0 - a, 0, a - bx1), Math.max(bz0 - b, 0, b - bz1));
    const lim = this.low ? 45 : 75;
    if (this.K.junto) { const j = yo.junto === this; if (d < this.K.junto + (j ? 1.5 : 0)) yo.junto = this; else if (j) yo.junto = null; }
    if (!this.pide && d < lim + 25) this.armaCerca();
    const c = this.cerca;
    if (!c) return;
    c.visible = d < (c.visible ? lim + 6 : lim) || !this.lejos;
    if (this.lejos) this.lejos.visible = !c.visible;
    if (!c.visible) return;
    const aqui = yo.c === this, y = this.piso_;
    // los muebles, solo de cerca; y con el personaje abajo, los de arriba solo si está por la escalera
    const cerca = d < (this.low ? 26 : 50), esc = this.porEscala(a, b);
    if (this.P.dentro0) this.P.dentro0.visible = cerca;
    if (this.P.dentro1) this.P.dentro1.visible = cerca && (!aqui || !yo.adentro || y > 1.2 || esc || !yo.techo);
    // la vista de arriba con algo encima: se corta a 2,2 m del piso donde está parado
    let quiere = aqui && yo.arriba && yo.techo ? yo.piso + 2.2 : 1e5;
    const LOSA = [this.y + this.K.losa[0], this.y + this.K.losa[1]]; // el corte nunca se queda a media losa: ahí se vería su relleno
    if (quiere > LOSA[0] && quiere < LOSA[1]) quiere = LOSA[y < 1.3 ? 0 : 1];
    if (quiere < 1e4) this.corte = this.corte > 1e4 ? this.y + 9 : this.corte + (quiere - this.corte) * Math.min(1, dt * 7);
    else if (this.corte < 1e4) { this.corte += dt * 24; if (this.corte > this.y + 9) this.corte = 1e5; }
    if (this.corte > LOSA[0] && this.corte < LOSA[1]) this.corte = LOSA[quiere <= LOSA[0] ? 0 : 1];
    const con = this.corte < 1e4, m = this.materiales();
    this.U.uCorte.value = this.corte;
    if (con !== this.con) {
      this.con = con;
      const mt = con ? m.corte : m.casa;
      for (const k of ['casa', 'dentro0', 'dentro1']) if (this.P[k]) this.P[k].material = mt;
      for (const h of this.hojas) if (h.isMesh) h.material = mt;
      this.P.hojas.material = con ? m.corteH || (m.corteH = material(this.U, { corte: 1, side: THREE.DoubleSide, hoja: 1 })) : m.hojas;
      this.P.vidrio.material = con ? m.corteV || (m.corteV = material(this.U, { corte: 1, vidrio: 1, transparent: true, depthWrite: false, side: THREE.DoubleSide })) : m.vidrio;
    }
    for (const h of this.hojas) if (h.isGroup) h.visible = !con || this.y + h.userData.y0 + 1 < this.corte;
    // las puertas se abren solas al acercarse, y se cierran al pasar
    for (const p of this.puertas) {
      // (las de la calle, desde más lejos: que se vea que por ahí se entra; y con E, aunque falten unos pasos)
      const dp = aqui || p.calle ? Math.hypot(a - p.x, b - p.z) : 99, mas = p.calle ? 1 : 0;
      if (p.pide > 0) p.pide -= dt;
      const abre = (dp < (p.abierta ? 2.3 : 1.6) + mas && (!aqui || Math.abs(y - p.y) < 1.3)) || p.pide > 0;
      p.abierta = abre;
      const k = Math.max(0, Math.min(1, p.k + (abre ? dt * 3.2 : -dt * 1.8)));
      if (k === p.k) continue;
      p.k = k;
      const e = k * k * (3 - 2 * k);
      if (p.corre) p.o.position[p.corre] = p.de + (p.a_ - p.de) * e; else p.o.rotation.y = p.g * e;
    }
  }
  // las puertas de una entrada, abiertas un rato
  abre(e, t = 5) { for (const p of this.puertas) if (e.puertas.includes(p.n)) p.pide = t; }
  suelta() { this.g = null; this.cerca = null; this.lejos = null; if (yo.junto === this) yo.junto = null; }
}
