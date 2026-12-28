// Peatones con modelo 3D propio: los siete de la calle que llegaron en diciembre de 2026 (pipeline/peatones). Salen entre la gente de
// siempre (traffic.js): la multitud (crowd.js) les calcula el paso y los gestos, peatonpose.js lo lleva a su esqueleto y aquí se dibujan.
// Pensado para que haya varios a la vez en un celular: todas las personas de un mismo modelo van en una sola llamada de dibujo, los huesos
// de todos viven en una textura (una fila por persona), de lejos se cambia a una versión de unos 1.300 triángulos (los de una persona de
// la multitud) y lo que queda detrás de la cámara no se calcula. Cada modelo se baja recién cuando va a salir por primera vez.
// La mujer y el niño de 7 años andan siempre juntos y de la mano: son un solo peatón (p.nino), nadie los puede golpear ni atropellar.
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { NB, tobillo, esqueleto, cuerpoVacio, posar, matrices, tomados } from './peatonpose.js';
import { gente, LOW } from './gente.js';
import { adminPrefs } from './adminprefs.js';
import { randomLook, kindWeights } from './crowd.js';
import { PAT } from './ropa.js';
import { heightAt } from './terrain.js';

const BASE = './personajes3d/', ANCHO = NB * 3;
// max: cuántos iguales a la vez en la ciudad [computadora, teléfono] · paso: qué tan rápido camina (m/s)
// est: brazos (cuánto los abre) y paso (cuánto de la zancada deja la ropa), para peatonpose.js
export const PEATONES3D = {
  'hincha-barcelona': { name: 'Hincha de Barcelona', sub: 'Con la amarilla. Sale donde el juego ya pone hinchas de Barcelona.', kind: 'man', max: [3, 2], paso: 1.35 },
  'hincha-emelec': { name: 'Hincha de Emelec', sub: 'Con la azul. Sale sobre todo cerca del Capwell.', kind: 'man', max: [3, 2], paso: 1.35 },
  'senora-vestido': { name: 'Señora de vestido', sub: 'Con su cartera, por toda la ciudad.', kind: 'woman', max: [3, 2], paso: 1.15, est: { brazos: 0.2, paso: 0.72 } },
  'hombre-afroecuatoriano': { name: 'Hombre afroecuatoriano', sub: 'Por toda la ciudad.', kind: 'man', max: [4, 2], paso: 1.35 },
  'hombre-mayor-guayabera': { name: 'Señor mayor de guayabera', sub: 'Por toda la ciudad, más en el centro.', kind: 'old', max: [3, 2], paso: 1.05 },
  'mujer-curvilinea': { name: 'Mujer con su hijo de la mano', sub: 'Siempre los dos juntos. Nadie los puede golpear ni atropellar.', kind: 'woman', max: [2, 1], paso: 1.1, est: { brazos: 0.16 }, par: 'nino-7-anos' },
  'nino-7-anos': { name: 'Niño de 7 años', kind: 'kid', con: 'mujer-curvilinea' },
};
export const interruptor = (id) => 'p3d:' + id;
const MUJER = 'mujer-curvilinea', NINO = 'nino-7-anos';
const SEP = 0.66; // metros entre la mujer y el niño, a tamaño real
const LEJOS_DE_SU_IGUAL = 30; // m: dos iguales no salen más cerca que esto

// ---------- los modelos ----------
const datos = new Map(); // id → 'bajando' | 'no' | { near, far, d, tex, mide }
const b64 = (s) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
export function decodePeaton(j, est) {
  const n = j.nv, D = MeshoptDecoder, u8 = (a) => new Uint8Array(a.buffer);
  const q = new Uint16Array(n * 4), nr = new Int8Array(n * 4), uv = new Uint16Array(n * 2), ji = new Uint8Array(n * 4), jw = new Uint8Array(n * 4), cerca = new Uint16Array(j.ni), lejos = new Uint16Array(j.ni2);
  D.decodeVertexBuffer(u8(q), n, 8, b64(j.pos)); D.decodeVertexBuffer(u8(nr), n, 4, b64(j.nrm)); D.decodeVertexBuffer(u8(uv), n, 4, b64(j.uv));
  D.decodeVertexBuffer(ji, n, 4, b64(j.ji)); D.decodeVertexBuffer(jw, n, 4, b64(j.jw));
  D.decodeIndexBuffer(u8(cerca), j.ni, 2, b64(j.idx)); D.decodeIndexBuffer(u8(lejos), j.ni2, 2, b64(j.idx2));
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) pos[i * 3 + a] = j.min[a] + (q[i * 4 + a] / 65535) * (j.max[a] - j.min[a]);
  const attrs = {
    position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nr, 4, true), uv: new THREE.BufferAttribute(uv, 2, true),
    aHu: new THREE.BufferAttribute(ji, 4), aPe: new THREE.BufferAttribute(jw, 4, true),
  };
  return { attrs, cerca: new THREE.BufferAttribute(cerca, 1), lejos: new THREE.BufferAttribute(lejos, 1), d: esqueleto(j, pos, ji, jw, est), mide: j.mide, alto: j.alto };
}
// lo baja la primera vez que hace falta; mientras tanto (y si falla) devuelve null
export function cargaPeaton(id) {
  const ya = datos.get(id);
  if (ya) return ya.attrs ? ya : null;
  if (typeof document === 'undefined' || !document.createElementNS) return null; // pruebas en Node
  datos.set(id, 'bajando');
  Promise.all([
    fetch(BASE + id + '.json').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }),
    new THREE.TextureLoader().loadAsync(BASE + id + '.webp'),
    MeshoptDecoder.ready,
  ]).then(([j, tex]) => {
    tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    datos.set(id, Object.assign(decodePeaton(j, PEATONES3D[id].est), { tex }));
  }).catch(() => { datos.set(id, 'no'); setTimeout(() => datos.delete(id), 20000); }); // sin señal: se intenta más tarde
  return null;
}
export const ponPeaton = (id, m) => datos.set(id, m); // para las pruebas en Node

// ---------- el sombreador: cada punto sigue a sus huesos, leídos de la fila de su persona ----------
const CABEZA = /* glsl */ `
uniform highp sampler2D pTex;
attribute vec4 aHu; attribute vec4 aPe; attribute float aFila;
vec4 pX, pY, pZ;
void pHuesos() {
  int f = int(aFila + 0.5); pX = pY = pZ = vec4(0.0);
  for (int k = 0; k < 4; k++) {
    float w = aPe[k];
    if (w < 0.002) continue;
    int c = int(aHu[k] + 0.5) * 3;
    pX += w * texelFetch(pTex, ivec2(c, f), 0); pY += w * texelFetch(pTex, ivec2(c + 1, f), 0); pZ += w * texelFetch(pTex, ivec2(c + 2, f), 0);
  }
}
`;
const MUEVE = 'vec4 p0 = vec4(position, 1.0); vec3 transformed = vec3(dot(pX, p0), dot(pY, p0), dot(pZ, p0));';
function material(map, tex) {
  const m = new THREE.MeshLambertMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.16 }); // algo de luz propia: de noche se les ve la cara
  m.onBeforeCompile = (sh) => {
    sh.uniforms.pTex = { value: tex };
    sh.vertexShader = CABEZA + sh.vertexShader
      .replace('#include <beginnormal_vertex>', 'pHuesos(); vec3 objectNormal = normalize(vec3(dot(pX.xyz, normal), dot(pY.xyz, normal), dot(pZ.xyz, normal)));')
      .replace('#include <begin_vertex>', MUEVE);
  };
  m.customProgramCacheKey = () => 'peaton3d-1'; // los siete comparten programa
  return m;
}
function materialSombra(tex) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (sh) => { sh.uniforms.pTex = { value: tex }; sh.vertexShader = CABEZA + sh.vertexShader.replace('#include <begin_vertex>', 'pHuesos(); ' + MUEVE); };
  m.customProgramCacheKey = () => 'peaton3d-sombra-1';
  return m;
}

// ---------- los que están en la calle ----------
const _f = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3();
export class Peatones3D {
  constructor(scene, { cap = 24, sombras = false, lowSpec = false } = {}) {
    this.scene = scene; this.cap = cap; this.sombras = sombras; this.low = lowSpec ? 1 : 0;
    this.cerca = lowSpec ? 11 : 17; // m (a tamaño real): hasta aquí, la versión detallada
    this.data = new Float32Array(ANCHO * cap * 4);
    this.tex = new THREE.DataTexture(this.data, ANCHO, cap, THREE.RGBAFormat, THREE.FloatType);
    this.tex.magFilter = this.tex.minFilter = THREE.NearestFilter; this.tex.needsUpdate = true;
    this.libres = Array.from({ length: cap }, (_, i) => cap - 1 - i);
    this.gente = []; // los cuerpos en la calle
    this.grupos = new Map(); // id → { mat, mallas: [cerca, lejos] }
    this.prof = sombras ? materialSombra(this.tex) : null;
    this.alCrear = null; // (material) → lo que main.js le agrega a todos (nubes, faroles)
    this.suelo = null; // (x, z, y) → altura de lo dibujado (suelo.js); null si la multitud ya se encarga
    this.t0 = 0;
  }
  grupo(id, m) {
    let g = this.grupos.get(id);
    if (g) return g;
    const mat = material(m.tex || null, this.tex);
    if (this.alCrear) this.alCrear(mat);
    g = { mat, mallas: [m.cerca, m.lejos].map((idx) => {
      const geo = new THREE.InstancedBufferGeometry();
      for (const k in m.attrs) geo.setAttribute(k, m.attrs[k]);
      geo.setIndex(idx);
      const fila = new THREE.InstancedBufferAttribute(new Float32Array(this.cap), 1); fila.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aFila', fila); geo.instanceCount = 0;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false; mesh.visible = false; mesh.castShadow = this.sombras; mesh.name = id;
      mesh.matrixAutoUpdate = false; mesh.raycast = () => {}; // la posición la traen los huesos
      if (this.prof) mesh.customDepthMaterial = this.prof;
      this.scene.add(mesh);
      return { mesh, geo, fila, n: 0 };
    }) };
    this.grupos.set(id, g);
    return g;
  }
  baja(id) { return !!cargaPeaton(id); } // ¿ya está? (si no, empieza a bajarlo)
  // le pone el cuerpo 3D a una persona de la multitud; false si todavía no se baja o ya no cabe
  viste(h, id) {
    const m = cargaPeaton(id);
    if (!m || h.m3 || !this.libres.length) return false;
    lookDe(h.look, id, m); h.id3 = id;
    const yo = this, c = { h, id, m, E: cuerpoVacio(), fila: this.libres.pop(), listo: false, nino: null, de: null, lado: 1, sube: 0 };
    this.grupo(id, m); this.gente.push(c);
    h.m3 = {
      cuerpo: c,
      posa(Q, hx, hy, hz, pelea, q0, x, y, z, s, alza = 0, gx = 0, gz = 0) {
        if (yo.suelo) { // la vereda se dibuja más arriba que el terreno: los pies van sobre lo dibujado
          const y0 = y - alza, g = yo.suelo(x, z, y0) - y0, d = g > -0.06 && g < 0.32 ? g : 0;
          c.sube += c.listo ? (d - c.sube) * 0.3 : d; y += c.sube;
        }
        posar(c.E, m.d, Q, hx, hy, hz, pelea, q0, x, y, z, s, alza, gx || 0, gz || 0); c.listo = true;
      },
      tobillo: (M, f, i, hx, hz) => tobillo(m.d, M, f, hx, hz),
      quita() {
        yo.gente.splice(yo.gente.indexOf(c), 1); yo.libres.push(c.fila);
        if (c.nino) { const n = c.nino; c.nino = null; n.de = null; n.alQuitar(); } // el niño nunca se queda solo
        if (c.de) c.de.nino = null;
      },
    };
    return true;
  }
  // una vez por cuadro, con todos ya posados: une las manos, decide quién se ve y con qué detalle, y sube sus huesos
  emite(cam = null) {
    const D = this.data, k = gente.k / LOW;
    let cx = 0, cy = 0, cz = 0, tx = 1, ty = 1;
    if (cam) {
      cam.getWorldDirection(_f); _r.set(1, 0, 0).applyQuaternion(cam.quaternion); _u.set(0, 1, 0).applyQuaternion(cam.quaternion);
      ({ x: cx, y: cy, z: cz } = cam.position); ty = Math.tan((cam.fov * Math.PI) / 360); tx = ty * cam.aspect;
    }
    for (const g of this.grupos.values()) for (const l of g.mallas) l.n = 0;
    let algo = false;
    for (const c of this.gente) {
      if (!c.listo) continue;
      const E = c.E, p = E.p; let lod = 0;
      if (cam) {
        const dx = p[0] - cx, dy = p[1] + 0.9 * k - cy, dz = p[2] - cz, hondo = dx * _f.x + dy * _f.y + dz * _f.z, R = 1.6 * k;
        // fuera del cuadro no se dibuja (con sombras, la de alguien cercano igual puede entrar)
        const ve = hondo > -R && Math.abs(dx * _r.x + dy * _r.y + dz * _r.z) < tx * hondo + R * 1.6 && Math.abs(dx * _u.x + dy * _u.y + dz * _u.z) < ty * hondo + R * 1.6;
        const dist = Math.hypot(dx, dy, dz);
        if (!ve && !(this.sombras && dist < 40 * k)) continue;
        lod = dist > this.cerca * k * (c.lod ? 0.92 : 1.05) || !ve ? 1 : 0;
      }
      c.lod = lod;
      if (c.nino && c.nino.listo) this.une(c); else if (c.de && c.de.listo) this.une(c.de);
      matrices(E, c.m.d, D, c.fila * ANCHO * 4); algo = true;
      const l = this.grupos.get(c.id).mallas[lod]; l.fila.array[l.n++] = c.fila;
    }
    for (const c of this.gente) c.unido = false;
    for (const g of this.grupos.values()) for (const l of g.mallas) { l.mesh.visible = l.n > 0; l.geo.instanceCount = l.n; if (l.n) l.fila.needsUpdate = true; }
    if (algo) this.tex.needsUpdate = true;
  }
  une(c) {
    if (c.unido) return;
    c.unido = true;
    const an = c.h.an;
    tomados(c.E, c.m.d, c.lado, c.nino.E, c.nino.m.d, -c.lado, an ? 0.05 * Math.sin(an.ph * Math.PI * 2) * (c.E.s / 1.38) : 0);
  }
  dispose() { for (const g of this.grupos.values()) { g.mat.dispose(); for (const l of g.mallas) { this.scene.remove(l.mesh); l.geo.dispose(); } } this.grupos.clear(); this.tex.dispose(); if (this.prof) this.prof.dispose(); }

  // ---------- quién sale, y dónde ----------
  hayLugar(id, x, z, peds) {
    let n = 0;
    for (const p of peds) if (p.h.id3 === id) { n++; if (Math.hypot(p.pos.x - x, p.pos.z - z) < LEJOS_DE_SU_IGUAL) return false; }
    return n < PEATONES3D[id].max[this.low];
  }
  // a un peatón recién salido, ya vestido según la zona: si uno de los modelos es como él, se lo pone (o lo deja anotado hasta que se baje)
  toca(p, peds, rnd = Math.random) {
    const id = elige(p.h.look, rnd);
    if (!id || adminPrefs.isOff(interruptor(id)) || !this.hayLugar(id, p.pos.x, p.pos.z, peds)) return;
    p.h.id3 = id; p.speed = PEATONES3D[id].paso * (0.94 + rnd() * 0.14);
    this.viste(p.h, id);
  }
  // los que esperaban su modelo se lo ponen cuando no se nota: lejos del jugador, o recién empezado el juego
  revisa(peds, px, pz, dt) {
    this.t0 += dt;
    for (const p of peds) if (p.h.id3 && !p.h.m3 && !(p.fi || p.down > 0) && (this.t0 < 8 || Math.hypot(p.pos.x - px, p.pos.z - pz) > 32)) this.viste(p.h, p.h.id3);
  }
  // la mujer con el niño de la mano: los dos asas a la vez, o nada
  pareja(crowd, x, z, sector, side, peds, rnd = Math.random) {
    if (adminPrefs.isOff(interruptor(MUJER)) || !this.hayLugar(MUJER, x, z, peds)) return null;
    const w = Object.fromEntries(kindWeights(sector));
    if (!(w.woman > 0 && w.kid > 0)) return null; // en este sector no salen mujeres o niños (panel de administración)
    return this.formaPareja(crowd, side >= 0 ? 1 : -1, rnd);
  }
  // si no anda ninguna cerca, cada tanto un peatón lejano le cede su lugar (con la calle llena casi no sale gente nueva)
  trae(T, px, pz, dt, sectorDe) {
    if ((this.faltan = (this.faltan ?? 1.5) - dt) > 0) return null;
    this.faltan = 9 + Math.random() * 9;
    if (T.peds.some((p) => p.nino)) return null;
    const lista = T.peds.map((p, i) => [p, i]).filter(([p]) => !p.dog && !p.story && !p.fi && !(p.down > 0) && !p.via && p.edge.drive && !p.edge.steps && Math.abs(p.side) > 2 && Math.hypot(p.pos.x - px, p.pos.z - pz) > 45);
    if (!lista.length) return null;
    const p = lista[Math.floor(Math.random() * lista.length)][0], s = sectorDe(p.pos.x, p.pos.z), h0 = p.h, id0 = h0.id3;
    h0.id3 = null; const par = this.pareja(T.crowd, p.pos.x, p.pos.z, s, p.side, T.peds); h0.id3 = id0;
    if (!par) return null;
    T.crowd.remove(h0);
    p.h = par.h; p.nino = par.nino; p.speed = 1.05 + Math.random() * 0.12; p.scare = 0;
    this.carril(p, true); this.ponNino(p, T.crowd, T.world);
    return p;
  }
  formaPareja(crowd, lado = 1, rnd = Math.random) {
    const a = cargaPeaton(MUJER), b = cargaPeaton(NINO);
    if (!a || !b || this.libres.length < 2 || crowd.n + 2 > crowd.cap) return null;
    const h = crowd.add(randomLook(rnd, { kind: 'woman' })), n = crowd.add(randomLook(rnd, { kind: 'kid' }));
    this.viste(h, MUJER); this.viste(n, NINO);
    const A = h.m3.cuerpo, B = n.m3.cuerpo;
    A.nino = B; B.de = A; A.lado = lado; B.alQuitar = () => crowd.remove(n);
    return { h, nino: { h: n, lado, x: 0, z: 0, f: 1 } };
  }
  // los dos ocupan más vereda: ella va más cerca del filo, y el niño por donde camina la demás gente
  carril(p, mueve) {
    if (!p.edge.drive) return;
    const antes = p.side; p.side = (antes < 0 ? -1 : 1) * (p.edge.w / 2 + 0.85);
    if (mueve) { const dx = p.to.x - p.from.x, dz = p.to.z - p.from.z, l = Math.hypot(dx, dz) || 1, d = p.side - antes; p.pos.x -= (dz / l) * d; p.pos.z += (dx / l) * d; }
  }
  // el niño, al lado de ella (T: traffic.js). Si a ese lado hay un muro o un poste, se arrima y va medio paso atrás
  ponNino(p, crowd, world) {
    const n = p.nino, k = gente.k / LOW, fx = Math.cos(p.heading), fz = Math.sin(p.heading), y = (x, z) => heightAt(x, z) + (world.pisoY ? world.pisoY(x, z) : 0);
    const en = (f) => { const s = SEP * k * f, at = SEP * k * (1 - f) * 0.9; n.x = p.pos.x - fz * n.lado * s - fx * at; n.z = p.pos.z + fx * n.lado * s - fz * at; };
    en(1);
    const cerca = 0.5 * k; // las columnas de los soportales salen medio metro de la pared
    const quiere = world.blocked && (world.blocked(n.x, n.z) || world.blocked(n.x - fz * n.lado * cerca, n.z + fx * n.lado * cerca)) ? 0.62 : 1;
    n.f += Math.max(-0.06, Math.min(0.03, quiere - n.f)); if (n.f < 1) en(n.f);
    crowd.pose(n.h, n.x, y(n.x, n.z), n.z, p.heading, p.swing, p.bob);
  }
  // ¿viene un carro hacia ellos? Devuelve hacia dónde y a qué velocidad quitarse (los dos juntos), o null. Con tiempo se apartan
  // caminando rápido; si es de repente, de un salto: el carro nunca llega a tocarlos
  esquiva(p, vehicles, world) {
    const n = p.nino, k = gente.k / LOW, cx = (p.pos.x + n.x) / 2, cz = (p.pos.z + n.z) / 2, r = Math.hypot(p.pos.x - n.x, p.pos.z - n.z) / 2 + 0.35 * k;
    let sx = 0, sz = 0, peor = 0;
    for (const v of vehicles) {
      const vs = v.absSpeed;
      if (vs < 1 || Math.abs(v.lift || 0) >= 1.5) continue;
      const ox = cx - v.pos.x, oz = cz - v.pos.z;
      if (Math.abs(ox) > 60 || Math.abs(oz) > 60) continue;
      const ux = v.vel.x / vs, uz = v.vel.z / vs, L = v.t.L / 2 + r, W = v.t.W / 2 + r + 0.45, along = ox * ux + oz * uz, lat = oz * ux - ox * uz;
      if (along < -L || along > L + vs * 1.7 + 1.5 || Math.abs(lat) > W) continue;
      let lado = lat >= 0 ? 1 : -1, falta = W - Math.abs(lat);
      const libre = (s, m) => !(world.blocked && world.blocked(cx - uz * s * m, cz + ux * s * m));
      if (!libre(lado, falta) && libre(-lado, W + Math.abs(lat))) { lado = -lado; falta = W + Math.abs(lat); }
      const vel = Math.min(14, Math.max(1.8, (falta / Math.max(0.1, (along - L) / vs)) * 1.25));
      if (vel > peor) { peor = vel; sx = -uz * lado; sz = ux * lado; }
    }
    return peor ? { x: sx, z: sz, v: peor } : null;
  }
}
// la persona de la multitud, con el tamaño y los gestos que le quedan a su modelo (sin celular, paraguas ni bolso: no los tiene)
function lookDe(L, id, m) {
  const varia = PEATONES3D[id].par || PEATONES3D[id].con ? 1 : 0.975 + L.seed * 0.05;
  Object.assign(L, { scale: (m.mide / (m.alto * LOW)) * varia, wide: 1, stoop: 0, belly: 0, acc: null, phone: false, walkText: false, holdStrap: false, pace: 1, dressed: true, idles: PEATONES3D[id].par || PEATONES3D[id].con ? ['rest'] : ['rest', 'look'] });
}
// qué modelo le va a esta persona, según cómo la vistió la zona donde salió (ropa.js)
export function elige(L, rnd = Math.random) {
  if (L.indig || L.kind === 'kid' || L.kind === 'teen') return null;
  if (L.kind === 'man') {
    if (L.pat === PAT.BARCELONA) return 'hincha-barcelona';
    if (L.pat === PAT.EMELEC) return 'hincha-emelec';
    return L.pat !== PAT.TRAJE && L.pat !== PAT.ECUADOR && L.pat !== PAT.GUAYABERA && rnd() < 0.3 ? 'hombre-afroecuatoriano' : null;
  }
  if (!L.fem) return L.pat === PAT.GUAYABERA || rnd() < 0.3 ? 'hombre-mayor-guayabera' : null;
  return L.pat !== PAT.BARCELONA && L.pat !== PAT.EMELEC && rnd() < (L.skirt ? 0.7 : 0.2) ? 'senora-vestido' : null;
}
