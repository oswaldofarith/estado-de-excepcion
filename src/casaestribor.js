// La casa junto al Parque Oasis, en Estribor (-2.0802157, -79.8401091), con sus interiores: el modelo que mandó
// Oswaldo, aligerado con pipeline/casa-estribor. Se entra caminando por la puerta principal, por el garaje o por el
// jardín; las puertas se abren solas, y por la escalera de caracol se sube a los dormitorios.
//
// Hay tres versiones: la de lejos (se baja primero, y es la única que se ve desde la calle de al lado), y al acercarse
// la de computadora o la del teléfono, con las texturas y los muebles. La luz de adentro viene calculada en cada punto:
// cuánto cielo ve, cuánta luz del día le llega rebotada y cuánta de las lámparas, que de noche se encienden.
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NIGHT } from './fx.js';
import { heightAt } from './terrain.js';
import { casas, yo } from './interior.js';

// el modelo: x hacia el parque, z hacia la calle, en metros. En el marco del lote (celeste.js): u = 5,7 − x, v = −2,5 − z
export const MU = 5.7, MV = -2.5, ALZA = 0.08; // ALZA: el patio queda apenas por encima del terreno
const R = 0.22, PASO = 0.66; // radio del cuerpo adentro, y el escalón más alto que sube o baja
const CARACOL = { x: 7.17, z: -15.1, r: 1.5 }; // el eje de la escalera
const FOSO = [0.12, 3.78, -30.08, -27.47]; // la fogata hundida del patio: x0, x1, z0, z1
// por dónde no pasan los carros ni la gente (y nadie, mientras no bajen los mapas): el garaje queda abierto a la calle
export const CERCO = [[-1.2, -1], [-1.2, -32.3], [1.5, -32.3], [10.6, -28], [10.6, -2.7], [6.35, -2.7], [6.35, 0], [5.8, 0], [5.8, -3.6], [0.25, -3.6], [0.25, 0], [-0.2, 0]];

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
// uno solo para toda la casa: color por punto, textura por capas y la luz calculada; con CORTE se quita lo que está
// por encima de la altura uCorte (la vista de arriba, con el personaje adentro) y las paredes cortadas se ven macizas
const U = { uT: { value: null }, uNoche: NIGHT, uCorte: { value: 1e5 }, uLejos: { value: 0 } };
function material(op = {}) {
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
  m.customProgramCacheKey = () => 'casaestribor' + JSON.stringify(op);
  return m;
}
let mats = null;
const materiales = () => (mats ||= {
  casa: material(), corte: material({ corte: 1, side: THREE.DoubleSide }), hojas: material({ side: THREE.DoubleSide }),
  vidrio: material({ vidrio: 1, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
  lejos: material({ lejos: 1 }), lejosH: material({ lejos: 1, side: THREE.DoubleSide }), lejosV: material({ lejos: 1, vidrio: 1, transparent: true }),
  hoja: new THREE.MeshLambertMaterial({ color: '#b9c9cc', transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }),
  marco: new THREE.MeshLambertMaterial({ color: '#2a2a2c' }),
  // el tapón: no se ve, pero no deja que el terreno se pinte encima de la fogata hundida
  tapon: new THREE.MeshBasicMaterial({ colorWrite: false }),
});

// ---------- la casa ----------
export class CasaEstribor {
  constructor(north, C) {
    this.north = north; this.low = !!north.lowSpec;
    const [ox, oz] = C.o, nu = Math.hypot(...C.u), ux = C.u[0] / nu, uz = C.u[1] / nu;
    this.ux = ux; this.uz = uz;
    // esquina del modelo (0, 0) en el mundo, y sus ejes: x del modelo = −u, z del modelo = −v
    this.px = ox + ux * MU - uz * MV; this.pz = oz + uz * MU + ux * MV;
    this.y = heightAt(this.px, this.pz) + ALZA;
    this.lista = false; this.capa = 0; this.piso_ = 0; this.sentido = 0; this.M = null; this.puertas = [];
    this.g = null; this.corte = 1e5; this.pared = null;
    const w = north.world, m = CERCO.length;
    w.casaSegs ||= new Map();
    CERCO.forEach((a, i) => { const b = CERCO[(i + 1) % m]; w.addSeg(w.casaSegs, ...this.W(...a), ...this.W(...b)); });
    casas.push(this);
  }
  W(x, z) { return [this.px - this.ux * x + this.uz * z, this.pz - this.uz * x - this.ux * z]; }
  // del mundo al modelo
  X(x, z) { return -(x - this.px) * this.ux - (z - this.pz) * this.uz; }
  Z(x, z) { return (x - this.px) * this.uz - (z - this.pz) * this.ux; }
  en(x, z) { const a = this.X(x, z), b = this.Z(x, z); return a > -1.3 && a < 10.7 && b > -32.4 && b < 3.9; }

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
    return b > -4 && this.M.L[0][Math.max(0, this.celda(a, b))] ? this.y + Math.min(0.3, this.alto(a, b, 0)) : -Infinity;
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
    this.capa = gy != null && gy - this.y > 2.6 && this.libre(a, b, 1) && this.M.L[1][Math.max(0, this.celda(a, b))] ? 1 : 0;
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
      if (this.capa === 0 && this.piso_ > 2.1 && this.M.L[1][Math.max(0, this.celda(q.a, q.b))]) this.capa = 1;
      else if (this.capa === 1 && this.piso_ < 1.7 && this.M.L[0][Math.max(0, this.celda(q.a, q.b))]) this.capa = 0;
    }
    [p.x, p.z] = this.W(q.a, q.b);
    const h = this.piso_, rr = Math.hypot(q.a - CARACOL.x, q.b - CARACOL.z);
    yo.escalera = rr < CARACOL.r && h > 0.68 && h < 3.78;
    yo.adentro = q.b < -2.7 || (q.a < 6.3 && q.b < -0.3);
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
  // en el caracol, el paso va por la curva: mientras no se suelte la palanca, sigue subiendo (o bajando). Devuelve el rumbo
  enEscalera(x, z, h, pal) {
    const a = this.X(x, z) - CARACOL.x, b = this.Z(x, z) - CARACOL.z, r = Math.hypot(a, b) || 1;
    // la dirección pedida, en el modelo
    const c = Math.cos(h), s = Math.sin(h), da = -(c * this.ux + s * this.uz), db = c * this.uz - s * this.ux;
    const tg = (da * -b + db * a) / r; // > 0: gira de x hacia z
    const dif = Math.abs(Math.atan2(Math.sin(pal - this.pal), Math.cos(pal - this.pal)));
    if (!this.sentido || dif > 1.9) { if (Math.abs(tg) < 0.08) return null; this.sentido = Math.sign(tg); this.pal = pal; }
    const e = this.sentido, ra = 0.95 - r; // va por el medio de los escalones, a 95 cm del eje
    if (e < 0 && this.piso_ > 3.3) { const xa = 5.6 - a - CARACOL.x, xb = -16 - b - CARACOL.z; return Math.atan2(-this.uz * xa - this.ux * xb, -this.ux * xa + this.uz * xb); } // arriba: hacia el corredor
    const ma = (-b / r) * e + (a / r) * ra * 1.6, mb = (a / r) * e + (b / r) * ra * 1.6;
    return Math.atan2(-this.uz * ma - this.ux * mb, -this.ux * ma + this.uz * mb);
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
    modelo('casa_estribor-lejos').then((d) => {
      if (!d || this.g !== g) return;
      this.M = d.M; this.lista = true; // ya se sabe por dónde se camina: se puede entrar
      const l = this.lejos = new THREE.Group(), m = materiales();
      for (const k in d.g) l.add(this.malla(d.g[k], k === 'casa' ? m.lejos : k === 'hojas' ? m.lejosH : m.lejosV, k !== 'vidrio'));
      this.pon(l);
      if (this.cerca) { l.visible = false; this.armaPuertas(); }
    });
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
    const g = this.g, f = this.low ? 'casa_estribor-l' : 'casa_estribor';
    this.pide = true;
    modelo(f).then((r) => {
      if (this.g !== g) return;
      if (!r) { setTimeout(() => { this.pide = false; }, 5000); return; }
      const d = r.g;
      U.uT.value = r.tex;
      const c = this.cerca = new THREE.Group(), m = materiales();
      this.geos = d; this.P = {};
      for (const k in d) if (k[0] !== 'p') {
        const o = this.P[k] = this.malla(d[k], k === 'hojas' ? m.hojas : k === 'vidrio' ? m.vidrio : m.casa, k === 'casa' || k === 'hojas');
        if (k.startsWith('dentro') && !this.low) o.receiveShadow = true;
        if (k === 'vidrio') o.renderOrder = 2;
        c.add(o);
      }
      // la fogata hundida: primero la casa, encima un tapón que solo marca la profundidad, y después el terreno
      this.P.casa.renderOrder = -3;
      const [x0, x1, z0, z1] = FOSO, tp = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), m.tapon);
      tp.rotation.x = -Math.PI / 2; tp.position.set((x0 + x1) / 2, -0.035, (z0 + z1) / 2); tp.renderOrder = -2;
      c.add(tp);
      this.pon(c);
      if (this.lejos) this.lejos.visible = false;
      if (this.M) this.armaPuertas();
    });
  }
  armaPuertas() {
    if (this.puertas.length || !this.geos) return;
    const m = materiales(), g = new THREE.Group(), fijas = [];
    this.M.piezas.forEach((p, i) => {
      if (p.t === 'giro') {
        const o = new THREE.Group(), h = this.malla(this.geos['p' + i], m.casa, true);
        o.position.set(p.eje[0], 0, p.eje[1]); h.position.set(-p.eje[0], 0, -p.eje[1]);
        o.userData.moves = true;
        o.add(h); g.add(o);
        this.hojas.push(h);
        this.puertas.push({ o, a: p.a, b: p.b, x: (p.a[0] + p.b[0]) / 2, z: (p.a[2] + p.b[2]) / 2, y: p.a[1], g: (-this.M.giros[i] * p.g * Math.PI) / 180, k: 0 });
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
    const m = materiales(), o = new THREE.Group(), v = new THREE.Mesh(mergeGeometries(vid), m.hoja);
    v.renderOrder = 3; o.add(v, new THREE.Mesh(mergeGeometries(mar), m.marco));
    o.userData.y0 = y0; this.hojas.push(o);
    return o;
  }
  // cada cuadro, con la casa armada
  anima(dt) {
    const px = this.north.px, pz = this.north.pz;
    if (px === undefined) return;
    const a = this.X(px, pz), b = this.Z(px, pz), d = Math.hypot(Math.max(-1.2 - a, 0, a - 10.6), Math.max(-32.3 - b, 0, b - 0));
    const lim = this.low ? 45 : 75;
    if (!this.pide && d < lim + 25) this.armaCerca();
    const c = this.cerca;
    if (!c) return;
    c.visible = d < (c.visible ? lim + 6 : lim) || !this.lejos;
    if (this.lejos) this.lejos.visible = !c.visible;
    if (!c.visible) return;
    const aqui = yo.c === this, y = this.piso_;
    // los muebles, solo de cerca; y con el personaje abajo, los de arriba solo si está por la escalera
    const cerca = d < (this.low ? 26 : 50), esc = Math.hypot(a - CARACOL.x, b - CARACOL.z) < 4.5;
    if (this.P.dentro0) this.P.dentro0.visible = cerca;
    if (this.P.dentro1) this.P.dentro1.visible = cerca && (!aqui || !yo.adentro || y > 1.2 || esc || !yo.techo);
    // la vista de arriba con algo encima: se corta a 2,2 m del piso donde está parado
    let quiere = aqui && yo.arriba && yo.techo ? yo.piso + 2.2 : 1e5;
    const LOSA = [this.y + 3.05, this.y + 3.95]; // el corte nunca se queda a media losa: ahí se vería su relleno
    if (quiere > LOSA[0] && quiere < LOSA[1]) quiere = LOSA[y < 1.3 ? 0 : 1];
    if (quiere < 1e4) this.corte = this.corte > 1e4 ? this.y + 9 : this.corte + (quiere - this.corte) * Math.min(1, dt * 7);
    else if (this.corte < 1e4) { this.corte += dt * 24; if (this.corte > this.y + 9) this.corte = 1e5; }
    if (this.corte > LOSA[0] && this.corte < LOSA[1]) this.corte = LOSA[quiere <= LOSA[0] ? 0 : 1];
    const con = this.corte < 1e4, m = materiales();
    U.uCorte.value = this.corte;
    if (con !== this.con) {
      this.con = con;
      const mt = con ? m.corte : m.casa;
      for (const k of ['casa', 'dentro0', 'dentro1']) if (this.P[k]) this.P[k].material = mt;
      for (const h of this.hojas) if (h.isMesh) h.material = mt;
      this.P.hojas.material = con ? m.corteH || (m.corteH = material({ corte: 1, side: THREE.DoubleSide, hoja: 1 })) : m.hojas;
      this.P.vidrio.material = con ? m.corteV || (m.corteV = material({ corte: 1, vidrio: 1, transparent: true, depthWrite: false, side: THREE.DoubleSide })) : m.vidrio;
    }
    for (const h of this.hojas) if (h.isGroup) h.visible = !con || this.y + h.userData.y0 + 1 < this.corte;
    // las puertas se abren solas al acercarse, y se cierran al pasar
    for (const p of this.puertas) {
      const dp = aqui ? Math.hypot(a - p.x, b - p.z) : 99, abre = dp < (p.abierta ? 2.3 : 1.6) && Math.abs(y - p.y) < 1.3;
      p.abierta = abre;
      const k = Math.max(0, Math.min(1, p.k + (abre ? dt * 3.2 : -dt * 1.8)));
      if (k === p.k) continue;
      p.k = k;
      const e = k * k * (3 - 2 * k);
      if (p.corre) p.o.position[p.corre] = p.de + (p.a_ - p.de) * e; else p.o.rotation.y = p.g * e;
    }
  }
  suelta() { this.g = null; this.cerca = null; this.lejos = null; }
}
