// Daño visible de los carros: abolladuras donde fue el golpe, pintura raspada, faros y luces de atrás
// rotos con vidrios que saltan, chispas al chocar y humo del capó cuando el carro ya está muy golpeado.
// Los golpes leves casi no dañan; un choque fuerte (de 100 km/h para arriba) deja el carro destrozado
// y sin motor. Solo un carro hecho pedazos se incendia: arde poco al principio, cada vez más fuerte,
// y a la media minuto explota, empuja lo que tiene cerca y queda la carcasa quemada.
// Pensado para el celular: la geometría de un carro solo se copia cuando se abolla (máximo unos pocos
// a la vez) y todo el humo y las chispas se dibujan con dos llamadas.
import * as THREE from 'three';
import { headMat, tailMat } from './fx.js';
import { levanta } from './vuelo.js';
import { adminPrefs } from './adminprefs.js';
import { tapaFaro } from './tapafaro.js';

const MAX_DENTED = 12; // carros abollados con geometría propia a la vez (el del jugador siempre entra)
const coverMat = new THREE.MeshLambertMaterial({ color: '#1d1f22' }); // faro roto: vidrio oscuro
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// umbrales del daño (0 sano .. 1 hecho pedazos)
export const SMOKE = 0.55, SPUTTER = 0.72, DEAD = 0.88, BURN = 0.98;
// de cada cinco carros que quedan destrozados, uno se incendia; los demás solo quedan muertos y humeando
export const FIRE_CHANCE = 0.2;
const charMat = new THREE.MeshLambertMaterial({ color: '#1c1a18' }); // carrocería quemada

// ---------- partículas: humo (mezcla normal) y chispas/vidrios (aditivas) ----------
const VERT = `
attribute float size; attribute vec4 tint;
uniform float uScale; varying vec4 vTint;
void main() {
  vTint = tint;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = size * uScale / max(1.0, -mv.z);
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = `
varying vec4 vTint; uniform float uSoft;
void main() {
  vec2 c = gl_PointCoord - 0.5; float d = length(c) * 2.0;
  float a = mix(step(d, 1.0), 1.0 - smoothstep(0.0, 1.0, d), uSoft);
  if (a <= 0.01) discard;
  gl_FragColor = vec4(vTint.rgb, vTint.a * a);
}`;
class Pool {
  constructor(scene, n, additive) {
    this.n = n; this.i = 0;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(n * 3); this.vel = new Float32Array(n * 3);
    this.size = new Float32Array(n); this.tint = new Float32Array(n * 4);
    this.life = new Float32Array(n); this.max = new Float32Array(n); this.grow = new Float32Array(n);
    this.a0 = new Float32Array(n); this.drag = new Float32Array(n); this.grav = new Float32Array(n);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('tint', new THREE.BufferAttribute(this.tint, 4).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uScale: { value: 400 }, uSoft: { value: additive ? 0.6 : 1 } },
    });
    this.pts = new THREE.Points(g, this.mat);
    this.pts.frustumCulled = false;
    this.pts.renderOrder = 3;
    this.geo = g; this.alive = 0;
    scene.add(this.pts);
  }
  emit(x, y, z, vx, vy, vz, size, grow, life, r, gc, b, a, drag = 1, grav = 0) {
    const i = this.i; this.i = (i + 1) % this.n;
    const k = i * 3, c = i * 4;
    this.pos[k] = x; this.pos[k + 1] = y; this.pos[k + 2] = z;
    this.vel[k] = vx; this.vel[k + 1] = vy; this.vel[k + 2] = vz;
    this.size[i] = size; this.grow[i] = grow; this.life[i] = life; this.max[i] = life;
    this.tint[c] = r; this.tint[c + 1] = gc; this.tint[c + 2] = b; this.tint[c + 3] = a; this.a0[i] = a;
    this.drag[i] = drag; this.grav[i] = grav;
    this.alive = this.n;
  }
  update(dt) {
    if (!this.alive) return;
    let any = 0;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) { this.tint[i * 4 + 3] = 0; continue; }
      any++;
      const k = i * 3;
      this.life[i] -= dt;
      const dr = Math.exp(-this.drag[i] * dt);
      this.vel[k] *= dr; this.vel[k + 2] *= dr; this.vel[k + 1] = this.vel[k + 1] * dr - this.grav[i] * dt;
      this.pos[k] += this.vel[k] * dt; this.pos[k + 1] += this.vel[k + 1] * dt; this.pos[k + 2] += this.vel[k + 2] * dt;
      this.size[i] += this.grow[i] * dt;
      const f = Math.max(0, this.life[i] / this.max[i]);
      this.tint[i * 4 + 3] = this.a0[i] * (f < 0.6 ? f / 0.6 : 1);
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.size.needsUpdate = true;
    this.geo.attributes.tint.needsUpdate = true;
    if (!any) this.alive = 0;
  }
}

// cono de luz de un solo faro: más angosto y corrido hacia el faro sano, sin salirse del ancho
// del carro (vale para cualquier modelo porque solo usa el ancho del tipo)
export function beamOneSide(beam, W, side) {
  beam.scale.z = 0.5; // su alto y su inclinación los lleva haz.js
  beam.position.z = side * Math.max(0, W / 2 - 0.35);
}

// Los modelos con textura (car3d.js) tienen los vértices repetidos en las costuras de la imagen: recalcular las normales
// de una deja una raya en cada costura. Donde no hay golpe vuelve la normal de siempre, y en la abolladura los vértices
// que están en el mismo punto y miraban al mismo lado comparten la suya.
function seamNormals(g, O, N0) {
  const P = g.attributes.position.array, N = g.attributes.normal.array;
  const same = new Map();
  for (let i = 0; i < P.length; i += 3) {
    if (P[i] === O[i] && P[i + 1] === O[i + 1] && P[i + 2] === O[i + 2]) { N[i] = N0[i]; N[i + 1] = N0[i + 1]; N[i + 2] = N0[i + 2]; continue; }
    const k = `${O[i].toFixed(4)},${O[i + 1].toFixed(4)},${O[i + 2].toFixed(4)}`;
    const l = same.get(k);
    if (l) l.push(i); else same.set(k, [i]);
  }
  for (const l of same.values()) {
    if (l.length < 2) continue;
    const S = l.map((a) => {
      let x = 0, y = 0, z = 0;
      for (const b of l) if (N0[a] * N0[b] + N0[a + 1] * N0[b + 1] + N0[a + 2] * N0[b + 2] > 0.75) { x += N[b]; y += N[b + 1]; z += N[b + 2]; }
      const d = Math.hypot(x, y, z) || 1;
      return [x / d, y / d, z / d];
    });
    l.forEach((a, q) => { N[a] = S[q][0]; N[a + 1] = S[q][1]; N[a + 2] = S[q][2]; });
  }
  g.attributes.normal.needsUpdate = true;
}

// hunde los puntos P alrededor de un golpe (y raspa la pintura C). O son los puntos sin golpes; h, de dónde cuelga la pieza
// (la bisagra, en las puertas).
function hundir(P, C, O, { cx, cy, cz, nx, nz, R, depth, cap, H, sev }, [hx, hy, hz] = [0, 0, 0]) {
  for (let i = 0, j = 0; i < P.length; i += 3, j++) {
    const dx = P[i] + hx - cx, dz = P[i + 2] + hz - cz;
    const d = Math.hypot(dx, dz);
    if (d >= R) continue;
    let f = 1 - d / R; f *= f;
    const fy = clamp(1.25 - Math.abs(P[i + 1] + hy - cy) / (H * 0.9), 0.25, 1);
    const k = depth * f * fy;
    let px = P[i] + nx * k, pz = P[i + 2] + nz * k, py = P[i + 1] - k * 0.22;
    // ningún punto se hunde más que el límite (para que la carrocería no se dé vuelta)
    const ex = px - O[i], ey = py - O[i + 1], ez = pz - O[i + 2], el = Math.hypot(ex, ey, ez);
    if (el > cap) { const s = cap / el; px = O[i] + ex * s; py = O[i + 1] + ey * s; pz = O[i + 2] + ez * s; }
    P[i] = px; P[i + 1] = py; P[i + 2] = pz;
    // pintura raspada y ennegrecida
    if (C) {
      const sc = 1 - 0.3 * f * (0.4 + sev);
      const c = j * 3;
      C[c] = C[c] * sc + 0.03 * f; C[c + 1] = C[c + 1] * sc + 0.03 * f; C[c + 2] = C[c + 2] * sc + 0.03 * f;
    }
  }
}

// ---------- las tapas de los faros rotos ----------
const lucesDe = (lamp) => lamp.userData.shared || lamp.geometry; // las luces sin abollar (la copia abollada se corre con la carrocería)
const QUIETO = [[0, 0, 0], [0, 0, 0]];
const sueltaTapa = (c) => { if (c.userData.propia) { c.geometry.dispose(); c.userData.propia = false; } };
// le pone a una tapa la forma que tiene ahora su faro y la corre lo mismo que a él (followDent)
function ponTapa(c, ud) {
  const u = c.userData, g = lucesDe(u.lamp), t = tapaFaro(g, u.side), [a, b] = ud.lampShift ? ud.lampShift[u.which] : QUIETO, k = t.userData.lado;
  sueltaTapa(c);
  u.de = g; u.con = ud.lampShift || null;
  if (!k || !ud.lampShift) { c.geometry = t; c.position.set(...(u.side ? b : a)); return; }
  // una luz de lado a lado se estira entre lo que se hundió cada punta: su tapa también
  c.geometry = t.clone(); u.propia = true;
  c.position.set(0, 0, 0);
  const P = c.geometry.attributes.position.array;
  for (let i = 0; i < P.length; i++) { const q = i % 3, w = k[(i - q) / 3]; P[i] += a[q] + (b[q] - a[q]) * w; }
  c.geometry.computeBoundingSphere();
}

export class Damage {
  constructor(scene, lowSpec = false) {
    this.lowSpec = lowSpec;
    this.smoke = new Pool(scene, lowSpec ? 90 : 160, false);
    this.sparks = new Pool(scene, lowSpec ? 70 : 120, true);
    this.flames = new Pool(scene, lowSpec ? 140 : 260, true);
    this.water = new Pool(scene, lowSpec ? 90 : 160, false); // chorro del camión de bomberos (jobs.js)
    this.dented = new Set();
    this.burning = new Set();
    this.nearFire = null; // el fuego más cercano al jugador, para el sonido { d, i }
    this.onGolpe = null; // (carro, m/s que perdió, si quedó sin motor): un golpe con el jugador adentro
    this.onEvent = null; // (tipo, carro, dato): 'dead' | 'fire' | 'boom'
    this.t = 0;
  }

  // la cámara cambia de ángulo: el tamaño de las partículas en pantalla también
  setCamera(camera, renderer) {
    const h = renderer.domElement.height;
    const s = h / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    this.smoke.mat.uniforms.uScale.value = s;
    this.sparks.mat.uniforms.uScale.value = s;
    this.flames.mat.uniforms.uScale.value = s;
    this.water.mat.uniforms.uScale.value = s;
  }

  update(dt, vehicles, player) {
    this.t += dt;
    const pv = player.vehicle, px = player.pos.x, pz = player.pos.z;
    const noDamage = adminPrefs.isOff('juego:dano'); // apagado en Administración: los choques no dañan
    for (const v of vehicles) {
      const hit = v.hit;
      if (hit) {
        v.hit = null;
        if (!noDamage && hit.imp > 3.5 && (v === pv || Math.hypot(v.pos.x - px, v.pos.z - pz) < 140)) this.apply(v, hit, v === pv);
      }
      const ud = v.mesh && v.mesh.userData.body && v.mesh.userData.body.userData;
      if (ud && ud.covers) for (const c of ud.covers) if (c.userData.de !== lucesDe(c.userData.lamp) || c.userData.con !== (ud.lampShift || null)) ponTapa(c, ud); // cambió de malla con la distancia
      if (v.damage > SMOKE && !(v.fire && typeof v.fire === 'object') && (v === pv || Math.hypot(v.pos.x - px, v.pos.z - pz) < 110)) this.smokeFrom(v, dt);
    }
    // los que se están quemando (aunque el tráfico ya los haya quitado, se dejan de seguir)
    this.nearFire = null;
    for (const v of this.burning) {
      if (!vehicles.includes(v)) { this.burning.delete(v); continue; }
      this.burn(v, dt, vehicles, player);
      const d = Math.hypot(v.pos.x - px, v.pos.z - pz);
      if (!v.fire.out && (!this.nearFire || d < this.nearFire.d)) this.nearFire = { d, i: v.fire.boomed ? 0.4 : v.fire.i };
    }
    this.smoke.update(dt);
    this.sparks.update(dt);
    this.flames.update(dt);
    this.water.update(dt);
  }

  // suma daño a un carro y decide si se queda sin motor o se incendia
  hurt(v, add) {
    const before = v.damage || 0;
    v.damage = Math.min(v.tope || 1, before + add); // (v.tope: hasta dónde se puede dañar un carro de una misión)
    if (!v.dead && v.damage >= DEAD) {
      v.dead = true;
      // se decide una sola vez, al destrozarse (una prueba puede fijarlo antes)
      if (v.willBurn === undefined) v.willBurn = Math.random() < FIRE_CHANCE;
      if (this.onEvent) this.onEvent('dead', v);
    }
    if (!v.fire && v.dead && v.willBurn) {
      // no prende al instante: unos segundos de humo negro y después las llamas
      v.fire = { t: -(3 + Math.random() * 4), i: 0, boomAt: 26 + Math.random() * 10, boomed: false, out: false, acc: 0, sacc: 0 };
      this.burning.add(v);
    }
  }

  // un golpe: cuánto daño suma y dónde se abolla
  apply(v, hit, isPlayer) {
    // los toques y golpes leves casi no suman; un choque a 50 km/h suma poco (hacen falta unos veinte),
    // a 80 km/h unos ocho, y uno de 110 km/h o más deja cualquier carro sin motor de una vez
    const sev = clamp((hit.imp - 4) / 18, 0, 1);
    const m = v.t.mass || 1;
    const antes = !!v.dead;
    // (y a una moto contra algo mucho más pesado la destroza: masas.js)
    this.hurt(v, (0.005 + 0.13 * Math.pow(sev, 1.8) + Math.max(0, hit.imp - 24) * 0.12 + (hit.ap || 0) * Math.max(0, hit.imp - 8) / 14) / Math.pow(m, 0.3));
    if (isPlayer && this.onGolpe) this.onGolpe(v, hit.imp, !antes && !!v.dead);
    // chispas en el punto del golpe
    const y = v.y + 0.6;
    const n = Math.round((this.lowSpec ? 5 : 9) * (0.4 + sev));
    for (let i = 0; i < n; i++) {
      const a = Math.atan2(-hit.nz, -hit.nx) + (Math.random() - 0.5) * 2.4, sp = 4 + Math.random() * 7 * (0.5 + sev);
      this.sparks.emit(hit.x, y, hit.z, Math.cos(a) * sp + v.vel.x * 0.5, 2 + Math.random() * 4, Math.sin(a) * sp + v.vel.z * 0.5,
        0.35, -0.2, 0.25 + Math.random() * 0.3, 1, 0.75 + Math.random() * 0.2, 0.35, 1, 2, 14);
    }
    if (sev > 0.15) this.puff(hit.x, v.y + 0.5, hit.z, 3 + Math.round(sev * 4), 0.55, 0.52, 0.48, 0.35);
    // abolladura en la carrocería (los carros lejanos de la IA no gastan memoria del celular)
    if (!this.dent(v, hit, sev, isPlayer)) return;
  }

  dent(v, hit, sev, force) {
    const body = v.mesh && v.mesh.userData.body;
    if (!body || !body.geometry || !body.geometry.attributes.position) return false;
    const ud = body.userData;
    if (!ud.dentGeo) {
      if (!force && this.dented.size >= MAX_DENTED) return false;
      ud.origGeo = body.geometry;
      ud.dentGeo = body.geometry.clone();
      ud.orig = Float32Array.from(ud.dentGeo.attributes.position.array);
      body.geometry = ud.dentGeo;
      this.dented.add(v);
    }
    const g = ud.dentGeo, P = g.attributes.position.array, C = g.attributes.color ? g.attributes.color.array : null, O = ud.orig;
    // punto de contacto y dirección del golpe en coordenadas del carro (x adelante, z al costado)
    const ch = Math.cos(v.heading), sh = Math.sin(v.heading);
    const ox = hit.x - v.pos.x, oz = hit.z - v.pos.z;
    const L = v.t.L / 2, W = v.t.W / 2, H = v.t.H;
    const cx = clamp(ox * ch + oz * sh, -L, L), cz = clamp(-ox * sh + oz * ch, -W, W);
    let nx = hit.nx * ch + hit.nz * sh, nz = -hit.nx * sh + hit.nz * ch;
    const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
    // el carro propio recuerda sus golpes (en coordenadas del carro) para la partida guardada (save.js)
    if (v.own) { const L2 = ud.dents || (ud.dents = []); L2.push([+cx.toFixed(3), +cz.toFixed(3), +nx.toFixed(3), +nz.toFixed(3), +sev.toFixed(3)]); if (L2.length > 24) L2.shift(); }
    const R = 0.75 + sev * 1.1, depth = 0.06 + sev * 0.34, cap = Math.min(0.55, W * 0.5);
    const cy = 0.65;
    const golpe = { cx, cy, cz, nx, nz, R, depth, cap, H, sev };
    hundir(P, C, O, golpe);
    g.attributes.position.needsUpdate = true;
    if (C) g.attributes.color.needsUpdate = true;
    g.computeVertexNormals();
    if (g.attributes.uv) { seamNormals(g, O, ud.origGeo.attributes.normal.array); this.dentDoors(body, golpe); }
    if (ud.carga) this.dentCarga(ud.carga, golpe);
    g.computeBoundingSphere();
    // los faros, las luces de atrás y sus tapas rotas se hunden junto con la carrocería
    this.followDent(v, body);
    // faros o luces de atrás rotos (por lado)
    if (sev > 0.12 || (v.damage || 0) > 0.5) {
      if (cx > L - 0.9) this.breakLights(v, body, 'f', cz, sev);
      else if (cx < -L + 0.9) this.breakLights(v, body, 'b', cz, sev);
    }
    // la rueda de ese lado queda torcida: el volante tira un poco
    if (Math.abs(cx) > L * 0.35 && sev > 0.25) v.pull = clamp((v.pull || 0) + Math.sign(cz || 1) * (cx > 0 ? 1 : -1) * -0.03 * sev, -0.08, 0.08);
    return true;
  }

  // En los modelos con textura las puertas de adelante se hunden con la carrocería: sin esto el golpe de costado dejaba
  // una franja oscura entre la puerta y el parante.
  dentDoors(body, golpe) {
    const m = body.userData.doors;
    if (!m) return;
    for (const sd of [1, -1]) {
      const d = m[sd];
      if (!d) continue;
      const h = d.position.toArray();
      if (!d.userData.sano) { d.userData.sano = d.geometry; d.geometry = d.geometry.clone(); }
      const g = d.geometry, O = d.userData.sano.attributes;
      hundir(g.attributes.position.array, g.attributes.color.array, O.position.array, golpe, h);
      g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true;
      g.computeVertexNormals();
      seamNormals(g, O.position.array, O.normal.array);
      g.computeBoundingSphere();
    }
  }

  // La carga del balde se corre con la carrocería, para que la chapa hundida no la atraviese.
  dentCarga(c, golpe) {
    if (!c.userData.sano) { c.userData.sano = c.geometry; c.geometry = c.geometry.clone(); }
    const g = c.geometry, O = c.userData.sano.attributes.position.array;
    hundir(g.attributes.position.array, null, O, golpe);
    g.attributes.position.needsUpdate = true;
    g.computeBoundingSphere();
  }

  // Lo que cuelga de la carrocería (faros, luces de atrás, tapas de vidrio roto y el cono de luz) se
  // corre lo mismo que se hundió la carrocería alrededor de cada faro, para que nada quede flotando
  // delante del carro abollado. Funciona con cualquier modelo: mide la carrocería, no la forma del modelo.
  followDent(v, body) {
    const ud = body.userData, P = ud.dentGeo && ud.dentGeo.attributes.position.array, O = ud.orig;
    if (!P) return;
    const shift = ud.lampShift || (ud.lampShift = { f: [[0, 0, 0], [0, 0, 0]], b: [[0, 0, 0], [0, 0, 0]] });
    for (const which of ['f', 'b']) {
      const lamp = body.children.find((c) => c.isMesh && c.material === (which === 'f' ? headMat : tailMat));
      if (!lamp) continue;
      if (!lamp.userData.shared) lamp.userData.shared = lamp.geometry;
      const sg = lamp.userData.shared;
      if (!sg.boundingBox) sg.computeBoundingBox();
      const bb = sg.boundingBox, ym = (bb.min.y + bb.max.y) / 2, xe = which === 'f' ? bb.max.x : bb.min.x;
      for (let s = 0; s < 2; s++) {
        const zc = s ? (Math.max(0, bb.min.z) + bb.max.z) / 2 : (bb.min.z + Math.min(0, bb.max.z)) / 2;
        // promedio de lo que se movieron los puntos de la carrocería cerca de ese faro
        let n = 0, sx = 0, sy = 0, sz = 0, best = 1e9, bi = -1;
        for (let i = 0; i < O.length; i += 3) {
          const d = Math.hypot(O[i] - xe, O[i + 2] - zc), dy = Math.abs(O[i + 1] - ym);
          if (dy < 0.6 && d < best) { best = d; bi = i; }
          if (d < 0.45 && dy < 0.6) { sx += P[i] - O[i]; sy += P[i + 1] - O[i + 1]; sz += P[i + 2] - O[i + 2]; n++; }
        }
        if (!n && bi >= 0) { sx = P[bi] - O[bi]; sy = P[bi + 1] - O[bi + 1]; sz = P[bi + 2] - O[bi + 2]; n = 1; }
        shift[which][s] = n ? [sx / n, sy / n, sz / n] : [0, 0, 0];
      }
      const [a, b] = shift[which];
      if (Math.hypot(...a) + Math.hypot(...b) < 0.005) continue;
      // copia propia de la geometría de las luces (la compartida queda intacta para los demás carros)
      if (lamp.geometry === sg) lamp.geometry = sg.clone();
      const LP = lamp.geometry.attributes.position.array, LO = sg.attributes.position.array;
      for (let i = 0; i < LP.length; i += 3) {
        const d = LO[i + 2] > 0 ? b : a;
        LP[i] = LO[i] + d[0]; LP[i + 1] = LO[i + 1] + d[1]; LP[i + 2] = LO[i + 2] + d[2];
      }
      lamp.geometry.attributes.position.needsUpdate = true;
      lamp.geometry.computeBoundingSphere();
    }
    for (const c of ud.covers || []) ponTapa(c, ud);
    // el cono de luz nace del frente que quedó
    const beam = v.mesh.userData.beam;
    if (beam) beam.position.x = Math.min(0, (shift.f[0][0] + shift.f[1][0]) / 2);
  }

  breakLights(v, body, which, cz, sev) {
    const ud = body.userData;
    ud.broken = ud.broken || { f: [false, false], b: [false, false] };
    const mat = which === 'f' ? headMat : tailMat;
    const lamp = body.children.find((c) => c.isMesh && c.material === mat);
    if (!lamp) return;
    const sides = Math.abs(cz) < 0.35 && sev > 0.45 ? [0, 1] : [cz > 0 ? 1 : 0];
    for (const s of sides) {
      if (ud.broken[which][s]) continue;
      ud.broken[which][s] = true;
      // tapa oscura encima del faro de ese lado, como vidrio roto, con su misma forma (tapafaro.js)
      const cover = new THREE.Mesh(undefined, coverMat);
      cover.userData = { which, side: s, lamp };
      ponTapa(cover, ud);
      body.add(cover);
      (ud.covers || (ud.covers = [])).push(cover);
      const bb = tapaFaro(lucesDe(lamp), s).boundingBox;
      if (bb.isEmpty()) continue; // de ese lado no tiene luces
      const d = ud.lampShift ? ud.lampShift[which][s] : [0, 0, 0]; // el centro del faro
      const out = (which === 'f' ? bb.max.x : bb.min.x) + d[0], vy = (bb.min.y + bb.max.y) / 2 + d[1], vz = (bb.min.z + bb.max.z) / 2 + d[2];
      // vidrios que saltan
      const ch = Math.cos(v.heading), sh = Math.sin(v.heading);
      const wx = v.pos.x + out * ch - vz * sh, wz = v.pos.z + out * sh + vz * ch;
      for (let i = 0; i < (this.quiet ? 0 : this.lowSpec ? 4 : 7); i++) {
        const a = Math.random() * Math.PI * 2, sp = 1.5 + Math.random() * 3;
        const glass = which === 'f' ? [0.85, 0.92, 1] : [1, 0.25, 0.2];
        this.sparks.emit(wx, v.y + vy, wz, Math.cos(a) * sp, 2 + Math.random() * 2, Math.sin(a) * sp, 0.22, 0, 0.5 + Math.random() * 0.4, glass[0], glass[1], glass[2], 0.9, 1.5, 12);
      }
    }
    if (which === 'f') {
      const both = ud.broken.f[0] && ud.broken.f[1];
      v.lightsOut = both;
      // con un solo faro, la luz sobre la calle es más angosta y corta, y nace del faro que queda: el cono
      // se corre hacia ese lado solo lo que hay del centro del carro al faro, para que siga saliendo del
      // frente del carro y no de un costado (antes se corría 2,6 m y de noche parecía alumbrar desde afuera)
      const beam = v.mesh.userData.beam;
      if (beam && !both) beamOneSide(beam, v.t.W || 1.8, ud.broken.f[0] ? 1 : -1);
    }
  }

  puff(x, y, z, n, size, r, g, b, a = 0.55) {
    for (let i = 0; i < n; i++) {
      this.smoke.emit(x + (Math.random() - 0.5) * 0.8, y, z + (Math.random() - 0.5) * 0.8,
        (Math.random() - 0.5) * 2, 1 + Math.random() * 1.5, (Math.random() - 0.5) * 2,
        size * (1 + Math.random()), 2.2, 0.9 + Math.random() * 0.6, r, g, b, a, 0.8, -0.3);
    }
  }

  // humo del capó: gris claro cuando el carro está golpeado, negro y con llamitas cuando ya no da más
  smokeFrom(v, dt) {
    const d = v.damage;
    v._smk = (v._smk || 0) + dt * (1.5 + (d - SMOKE) * 26) * (this.lowSpec ? 0.6 : 1);
    if (v._smk < 1) return;
    v._smk = 0;
    const ch = Math.cos(v.heading), sh = Math.sin(v.heading);
    const fwd = (v.t.L / 2 - Math.min(1.1, v.t.L * 0.2)) * (v.t.motorAtras ? -1 : 1); // con el motor atrás, sale por la cola
    const x = v.pos.x + ch * fwd, z = v.pos.z + sh * fwd, y = v.y + Math.min(v.t.H, 1.3);
    const dark = clamp((d - SPUTTER) / (BURN - SPUTTER), 0, 1);
    const c = 0.72 - dark * 0.6;
    // el humo se queda atrás cuando el carro avanza
    this.smoke.emit(x, y, z, -v.vel.x * 0.25 + (Math.random() - 0.5), 1.6 + Math.random(), -v.vel.z * 0.25 + (Math.random() - 0.5),
      // el negro crece menos y es casi igual de transparente que el gris: salen unas treinta bocanadas encimadas, y si no se
      // vuelven una mancha sólida de dos pisos que tapa la calle
      0.9 + d, 2.4 + d * 1.5 - dark * 1.9, 1.3 + d, c, c, c * 0.98, 0.32 + dark * 0.08, 0.9, -0.4);
    if (d > 0.93 && v.willBurn && Math.random() < 0.6) {
      this.sparks.emit(x + (Math.random() - 0.5) * 0.6, y - 0.1, z + (Math.random() - 0.5) * 0.6, -v.vel.x * 0.2, 1.5 + Math.random() * 1.5, -v.vel.z * 0.2,
        0.7, -0.6, 0.35 + Math.random() * 0.25, 1, 0.45 + Math.random() * 0.25, 0.08, 0.9, 1.5, -1);
    }
  }

  // un carro en llamas: el fuego crece con el tiempo y al final explota
  burn(v, dt, vehicles, player) {
    const f = v.fire;
    const was = f.t;
    f.t += dt;
    if (was < 0 && f.t >= 0 && this.onEvent) this.onEvent('fire', v);
    const ch = Math.cos(v.heading), sh = Math.sin(v.heading);
    const L = v.t.L, W = v.t.W, top = v.y + Math.min(v.t.H, 2.2);
    if (f.t < 0) {
      // antes de prender: humo negro espeso del capó
      this.smokeFrom(v, dt);
      return;
    }
    if (!f.boomed) {
      // de una llamita en el capó a todo el carro en llamas
      f.i = clamp(0.12 + f.t / 22, 0, 1);
      if (f.t >= f.boomAt) { this.explode(v, vehicles, player); return; }
    } else {
      // después de la explosión arde un rato más y luego solo humea
      f.after += dt;
      f.i = clamp(0.9 - f.after / 16, 0.05, 1);
      if (f.after > 40) f.out = true;
    }
    const lo = this.lowSpec ? 0.55 : 1;
    // llamas: desde la trompa y, a medida que crece, por toda la carrocería
    f.acc += dt * (f.boomed && f.after > 16 ? 0 : (8 + 46 * f.i) * lo);
    while (f.acc >= 1) {
      f.acc -= 1;
      const reach = 0.15 + 0.85 * f.i;
      const ax = ((L / 2 - 0.6) - Math.random() * (L - 1.2) * reach) * (v.t.motorAtras ? -1 : 1), az = (Math.random() - 0.5) * W * 0.8;
      const x = v.pos.x + ax * ch - az * sh, z = v.pos.z + ax * sh + az * ch;
      const hot = Math.random();
      // del centro amarillo a puntas rojizas; transparentes para que, juntas, no se vuelvan una mancha blanca
      this.flames.emit(x, top - 0.35 + Math.random() * 0.3, z, (Math.random() - 0.5) * 0.8, 1.6 + Math.random() * 1.8 * (0.5 + f.i), (Math.random() - 0.5) * 0.8,
        0.6 + f.i * 1.2 + Math.random() * 0.5, -0.55, 0.45 + Math.random() * 0.45 * (0.6 + f.i), 1, 0.22 + hot * 0.5, 0.03 + hot * 0.08, 0.42 + hot * 0.3, 1.2, -2.5);
    }
    // humo negro que sube en columna, más espeso cuanto más arde
    f.sacc += dt * (f.out ? 0.8 : 2.5 + 7 * f.i) * lo;
    while (f.sacc >= 1) {
      f.sacc -= 1;
      const ax = (Math.random() - 0.5) * L * 0.6, az = (Math.random() - 0.5) * W * 0.5;
      const c = f.out ? 0.35 : 0.08 + Math.random() * 0.06;
      this.smoke.emit(v.pos.x + ax * ch - az * sh, top + 0.4, v.pos.z + ax * sh + az * ch, (Math.random() - 0.5) * 0.8, 2.2 + f.i * 1.6 + Math.random(), (Math.random() - 0.5) * 0.8,
        1.2 + f.i * 1.4, 2.6 + f.i * 2, 2.2 + f.i * 1.5, c, c, c, f.out ? 0.25 : 0.5 + f.i * 0.25, 0.6, -0.5);
    }
    // si el jugador está adentro y el carro todavía rueda, se frena solo
    if (v.driver === null && v.absSpeed > 0.05) v.vel.x *= 0.98, v.vel.z *= 0.98;
  }

  explode(v, vehicles, player) {
    const f = v.fire;
    f.boomed = true; f.after = 0;
    const x = v.pos.x, z = v.pos.z, y = v.y + 1;
    // bola de fuego, esquirlas y una nube de humo
    for (let i = 0; i < (this.lowSpec ? 45 : 90); i++) {
      const a = Math.random() * Math.PI * 2, e = Math.random() * 1.2, sp = 4 + Math.random() * 9;
      const hot = Math.random();
      this.flames.emit(x + (Math.random() - 0.5) * 2, y + Math.random(), z + (Math.random() - 0.5) * 2,
        Math.cos(a) * Math.cos(e) * sp, Math.sin(e) * sp + 2, Math.sin(a) * Math.cos(e) * sp,
        2.2 + Math.random() * 2.4, 3.5, 0.5 + Math.random() * 0.6, 1, 0.45 + hot * 0.45, 0.1 + hot * 0.2, 1, 2.8, -1);
    }
    for (let i = 0; i < (this.lowSpec ? 18 : 34); i++) {
      const a = Math.random() * Math.PI * 2, sp = 8 + Math.random() * 14;
      this.sparks.emit(x, y + 0.5, z, Math.cos(a) * sp, 4 + Math.random() * 9, Math.sin(a) * sp, 0.45, -0.3, 0.6 + Math.random() * 0.8, 1, 0.7, 0.3, 1, 0.8, 14);
    }
    this.puff(x, y + 1, z, this.lowSpec ? 10 : 18, 2.4, 0.1, 0.09, 0.08, 0.7);
    this.char(v);
    // la onda empuja y daña lo que está cerca (otro carro puede terminar ardiendo también)
    for (const o of vehicles) {
      if (o === v) continue;
      const dx = o.pos.x - x, dz = o.pos.z - z, d = Math.hypot(dx, dz);
      if (d > 10 || d < 0.1) continue;
      const k = 1 - d / 10;
      const push = (9 * k) / Math.sqrt(o.t.mass || 1);
      o.vel.x += (dx / d) * push; o.vel.z += (dz / d) * push;
      this.hurt(o, 0.55 * k * k / Math.pow(o.t.mass || 1, 0.3));
    }
    if (this.onEvent) this.onEvent('boom', v, Math.hypot(player.pos.x - x, player.pos.z - z));
  }

  doorMat(body, mat) {
    const m = body.userData.doors;
    if (m) for (const k in m) if (m[k] && m[k].isMesh) m[k].material = mat;
    const c = body.userData.carga;
    if (c) c.material = mat === charMat ? charMat : c.userData.mat;
    const s = body.userData.sueltas; // los descapotados: el volante se quema y el vidrio se va
    if (s) { if (s.volante) s.volante.material = mat; if (s.glass) s.glass.visible = mat !== charMat; }
  }

  // la carcasa queda negra, sin luces
  char(v) {
    const body = v.mesh && v.mesh.userData.body;
    if (body && !body.userData.liveMat) {
      body.userData.liveMat = body.material;
      body.material = charMat;
      this.doorMat(body, charMat); // las puertas de los modelos detallados y la carga del balde son mallas aparte
      body.userData.hidden = body.children.filter((c) => c.isMesh && (c.material === headMat || c.material === tailMat) && c.visible);
      for (const c of body.userData.hidden) c.visible = false;
    }
    if (v.mesh && v.mesh.userData.beam) v.mesh.userData.beam.visible = false;
    v.lightsOut = true;
    v.burnt = true;
    v.vel.x = 0; v.vel.z = 0;
  }

  // ---------- partida guardada (save.js) ----------
  // lo que hay que guardar del daño de un carro (el propio)
  snapshot(v) {
    const body = v.mesh && v.mesh.userData.body;
    const burnt = !!(v.burnt || v.fire);
    return {
      damage: burnt ? 1 : Math.round((v.damage || 0) * 1000) / 1000, dead: burnt || !!v.dead, burnt,
      pull: v.pull || 0, dents: (body && body.userData.dents ? body.userData.dents.slice() : []),
      broken: body && body.userData.broken ? { f: body.userData.broken.f.slice(), b: body.userData.broken.b.slice() } : null,
    };
  }
  // al retomar la partida: las mismas abolladuras, luces rotas, volante torcido o la carcasa quemada
  restore(v, c) {
    if (!c) return;
    const ch = Math.cos(v.heading), sh = Math.sin(v.heading);
    this.quiet = true;
    v.damage = 0; // los golpes se repiten en orden; las luces rotas se ponen después, tal como estaban
    for (const [cx, cz, nx, nz, sev] of c.dents || []) {
      const hit = { x: v.pos.x + cx * ch - cz * sh, z: v.pos.z + cx * sh + cz * ch, nx: nx * ch - nz * sh, nz: nx * sh + nz * ch };
      this.dent(v, hit, sev, true);
    }
    const body = v.mesh && v.mesh.userData.body;
    if (body && c.broken) {
      for (const w of ['f', 'b']) for (const s of [0, 1]) {
        const now = body.userData.broken && body.userData.broken[w][s];
        if (c.broken[w] && c.broken[w][s] && !now) this.breakLights(v, body, w, s ? 1 : -1, 0);
      }
    }
    this.quiet = false;
    v.damage = c.damage || 0; v.dead = !!c.dead; v.pull = c.pull || 0;
    if (v.dead) v.willBurn = false; // ya pasó lo que tenía que pasar
    if (c.burnt) { v.damage = 1; v.dead = true; this.char(v); }
  }

  // el carro sale de la escena: se libera su copia abollada y se vuelve a la geometría compartida
  release(v) {
    levanta(v);
    const body = v.mesh && v.mesh.userData.body;
    if (!body) return;
    const ud = body.userData;
    if (ud.covers) { for (const c of ud.covers) { body.remove(c); sueltaTapa(c); } ud.covers = null; }
    if (ud.dentGeo) {
      body.geometry = ud.origGeo;
      ud.dentGeo.dispose();
      ud.dentGeo = null; ud.origGeo = null; ud.orig = null;
    }
    for (const sd of [1, -1]) {
      const d = ud.doors && ud.doors[sd];
      if (d && d.userData.sano) { d.geometry.dispose(); d.geometry = d.userData.sano; d.userData.sano = null; }
    }
    if (ud.carga && ud.carga.userData.sano) { ud.carga.geometry.dispose(); ud.carga.geometry = ud.carga.userData.sano; ud.carga.userData.sano = null; }
    // las luces vuelven a su geometría compartida
    for (const c of body.children) {
      const sg = c.userData && c.userData.shared;
      if (sg && c.geometry !== sg) { c.geometry.dispose(); c.geometry = sg; }
    }
    ud.lampShift = null;
    const beam = v.mesh.userData.beam;
    if (beam) beam.position.x = 0;
    ud.broken = null; ud.dents = null;
    if (ud.liveMat) { body.material = ud.liveMat; ud.liveMat = null; this.doorMat(body, body.material); }
    if (ud.hidden) { for (const c of ud.hidden) c.visible = true; ud.hidden = null; }
    this.dented.delete(v);
    this.burning.delete(v);
  }

  // en la gasolinera: el carro queda como nuevo (no si se quemó)
  repair(v) {
    if (v.burnt || v.fire) return false;
    this.release(v);
    v.damage = 0; v.dead = false; v.willBurn = undefined; v.pull = 0; v.lightsOut = false; v.mis = false; v.misT = 0;
    const beam = v.mesh && v.mesh.userData.beam;
    if (beam) { beam.scale.z = 1; beam.position.x = beam.position.z = 0; }
    if (this.onRepair) this.onRepair(v); // main.js: el color que esperaba el carro del personaje mientras estaba abollado
    return true;
  }

  stats() { return { dented: this.dented.size }; }
}
