// Nuevo Samborondón, al este de Ciudad Celeste (arte original, formas simplificadas, letreros con el nombre y sin
// logotipos): la casa club de La Costa Samborondón con su piscina (el muro y las portadas de la urbanización los dibuja
// src/mocoli.js); el Guayaquil Country Club de Samborondón con el campo de golf, los lagos, los greens con su bandera,
// la casa club de techos inclinados, el salón, las piscinas, las canchas, los pabellones, el picadero, el corral, el
// muelle sobre el Babahoyo, la portada de la entrada y el parqueadero; y Santiago del Nuevo Samborondón con el bulevar
// de palmeras, el Hospital Santiago, la torre de consultorios unida por un puente sobre la calle, la torre de oficinas,
// la plaza redonda del sur con su pileta y el monumento del Hombre Renacido (de bronce verde, cabeza abajo) en el redondel del bulevar. Los parqueaderos
// llevan carros que se pueden tomar y manejar. Los datos vienen de pipeline/nuevosamb.mjs (data/places.json →
// nuevosamb). Como en north.js, cada lugar se arma al acercarse y se libera al alejarse; los edificios y el pedestal
// del monumento son sólidos desde el inicio.
import * as THREE from 'three';
import { Builder, PRIM, M, addPrism, addFlatPolygon, cyl } from './geom.js';
import { heightAt } from './terrain.js';
import { Aurora } from './aurora.js';
import { Arrozal } from './arrozal.js';
import { CC, CC_EDIFICIOS, ccSitios, ccGolf, ccClub } from './countryclub.js';
import { rng, cen, pointIn, obx, frame, line, palm, tree, bench, lamp, parkedCar, flag, twoSided } from './oeste.js';

const A = Aurora.prototype;
const TAU = Math.PI * 2;
const CARS = ['#f2f2ee', '#1f2a36', '#9aa3ab', '#7a1f24', '#2b4c7e', '#d9d6cf', '#3d4a3f', '#c9b28a'];
// el bronce con la pátina verde del Hombre Renacido
const VERDE = '#6b8a80', VERDE2 = '#56736a', VERDE3 = '#83a096';
const AP = ' (La forma del edificio es aproximada.)';
const _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _d = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

export class NuevoSamb {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world, S = (north.places && north.places.nuevosamb) || {};
    this.S = S; this.w = w;
    if (!S.club && !S.santiago && !S.lacosta) return;
    // los arrozales y espejos de agua del terreno sin urbanizar, de La Gloria y Guachapelí al Babahoyo (arrozal.js)
    this.arrozal = new Arrozal(w, S, (north.places && north.places.sambonorte && north.places.sambonorte.lugares) || {}, S.club ? CC.zona : []);
    const info = (key, name, desc, x, z, r, extra = {}) => lm.info.push({ key, name, desc, r, x, z, ...extra });
    // ?en= suma 25 m en x y z; se resta para caer justo en el punto. Con look se llega parado en el punto y mirando
    // hacia el lugar (el carro queda en la calle más cercana, main.js). Una clave que ya existe no se cambia
    const pos = (keys, p, look) => {
      if (!p || !p.every(Number.isFinite)) return;
      for (const k of keys) {
        if (lm.pos[k]) continue;
        lm.pos[k] = [p[0] - 25, p[1] - 25];
        w.exclusions.push({ x: p[0], z: p[1], r: 4.5 });
        if (look && look.every(Number.isFinite)) (lm.exact = lm.exact || {})[k] = { x: p[0], z: p[1], face: { x: look[0], z: look[1] } };
      }
    };
    for (const [x, z] of S.hide || []) w.exclusions.push({ x, z, r: 3 });
    const sp = S.spots || {};

    // ---------- La Costa Samborondón: la casa club ----------
    const LC = S.lacosta;
    if (LC && LC.club) {
      const [cx, cz] = cen(LC.club.p);
      this.solidOnce('lc-club', LC.club.p);
      north.site('ns-lacosta', cx, cz, 60, () => this.laCosta(LC));
      info('ns-lacosta', 'Casa club de La Costa Samborondón', 'La casa club de la urbanización La Costa, en el km 9 de la vía a Samborondón junto al Colegio Alemán Humboldt: el salón, el gimnasio y la piscina, y las canchas de tenis y de pádel de la urbanización. La urbanización tiene garita las 24 horas.' + AP + ' El lugar dentro de la urbanización también es aproximado.', cx, cz, 70, { short: 'Casa club La Costa' });
      pos(['casaclublacosta', 'clublacosta'], sp.casaclublacosta, [cx, cz]);
      if (LC.c) info('ns-lacostaurb', 'La Costa Samborondón', 'La urbanización cerrada de cinco etapas al este de Ciudad Celeste, en el km 9 de la vía a Samborondón, junto al Colegio Alemán Humboldt: casas de dos pisos, la casa club con la piscina y las canchas, y la garita en la entrada. (El muro sigue el contorno de OpenStreetMap; las casas son aproximadas.)', LC.c[0], LC.c[1], 260, { short: 'La Costa' });
      pos(['entradalacosta', 'garitalacosta'], sp.lacostaentrada);
    }

    // ---------- el Guayaquil Country Club de Samborondón ----------
    const G = S.club;
    if (G && G.p) {
      // el club calcado de la imagen satelital (countryclub.js): el campo, los lagos, la casa club y las canchas
      for (const k of CC_EDIFICIOS) if (CC.club[k]) this.solidOnce('cc-' + k, CC.club[k]);
      const Z = ccSitios(), GZ = Z.golf, CZ = Z.club;
      north.site('ns-golf', GZ.cx, GZ.cz, GZ.r + 20, () => ccGolf(this));
      let br = CZ.r + 30;
      if (G.muelle) br = Math.max(br, Math.hypot(G.muelle[2] - CZ.cx, G.muelle[3] - CZ.cz) + 20);
      north.site('ns-ccclub', CZ.cx, CZ.cz, br, () => ccClub(this, G.muelle));
      if (G.portada) {
        const P = G.portada, tx = -P.oz, tz = P.ox;
        for (const s of [-1, 1]) this.post(P.x + tx * s * (P.w / 2 + 1), P.z + tz * s * (P.w / 2 + 1), 1.4);
        north.site('ns-ccportada', P.x, P.z, 40, () => this.portada(P));
      }
      const [cx, cz] = Z.casa;
      info('ns-countryclub', 'Guayaquil Country Club (Samborondón)', 'La nueva sede del Guayaquil Country Club en Nuevo Samborondón, junto al río Babahoyo: la casa club de pabellones bajos con paredes de vidrio, techos planos oscuros en voladizo y zócalo de piedra; las piscinas, las canchas de tenis de arcilla y de cemento, las de pádel, la cancha de fútbol, el parqueadero y el muelle sobre el río; al sur de la vía, el salón, el coliseo, los galpones con paneles solares y el picadero de los caballos. (Los lagos, las canchas y los edificios están calcados de la imagen satelital; los detalles son una recreación.)', cx, cz, 160, { short: 'Country Club', big: true });
      info('ns-golf', 'Campo de golf del Country Club', 'El campo de golf de 18 hoyos del Guayaquil Country Club de Samborondón, entre lagos artificiales con islas, trampas de arena y palmeras, a orillas del Babahoyo. (Los lagos y las trampas están calcados de la imagen satelital; los greens, las salidas y los fairways son aproximados.)', GZ.cx, GZ.cz, GZ.r * 0.6, { short: 'Campo de golf' });
      const ccKeys = ['countryclubsamborondon', 'guayaquilcountryclubsamborondon', 'countryclubnuevosamborondon', 'gccsamborondon', 'golfsamborondon', 'clubdegolfsamborondon'];
      // se llega por el parqueadero, frente a la casa club
      { const c = CC.club.casa; let x0 = Infinity; for (let i = 0; i < c.length; i += 2) x0 = Math.min(x0, c[i]); pos(ccKeys, [x0 - 20, cz], [cx, cz]); }
      if (G.portada) pos(['portadacountry', 'portadacountryclub', 'entradacountryclub'], sp.portadacountry, [G.portada.x, G.portada.z]);
    }

    // ---------- Santiago del Nuevo Samborondón ----------
    const T = S.santiago;
    if (T) {
      for (const k of ['hospital', 'consultorios', 'oficinas']) if (T[k]) this.solidOnce('st-' + k, T[k].p);
      const ps = [T.hospital, T.consultorios, T.oficinas].filter(Boolean).map((B) => cen(B.p));
      let sx = 0, sz = 0; for (const [x, z] of ps) { sx += x / ps.length; sz += z / ps.length; }
      let sr = 60; for (const B of [T.hospital, T.consultorios, T.oficinas].filter(Boolean)) for (let i = 0; i < B.p.length; i += 2) sr = Math.max(sr, Math.hypot(B.p[i] - sx, B.p[i + 1] - sz) + 10);
      if (ps.length) north.site('ns-santiago', sx, sz, sr, () => this.santiago(T));
      if (T.bulevar && T.bulevar.length >= 4) {
        const B = T.bulevar; let mx = 0, mz = 0, n = B.length / 2;
        for (let i = 0; i < B.length; i += 2) { mx += B[i] / n; mz += B[i + 1] / n; }
        let r = 30; for (let i = 0; i < B.length; i += 2) r = Math.max(r, Math.hypot(B[i] - mx, B[i + 1] - mz) + 10);
        north.site('ns-bulevar', mx, mz, r, () => this.bulevar(T));
      }
      if (T.redondel) north.site('ns-redondel', T.redondel.x, T.redondel.z, T.redondel.r + 10, () => this.plaza(T.redondel));
      if (T.renacido) {
        const R = T.renacido;
        this.post(R.x, R.z, 2.6);
        north.site('ns-renacido', R.x, R.z, R.r + 10, () => this.renacido(R));
        info('ns-renacido', 'Monumento del Hombre Renacido', 'La escultura monumental de Santiago del Nuevo Samborondón, inaugurada el 26 de diciembre de 2024: un hombre desnudo de bronce con pátina verde, de unos 8 m, cabeza abajo sobre una plaza redonda, con los brazos doblados hacia las caderas y las piernas rectas hacia el cielo. Un camino de ladrillo llega hasta él por el césped. (El tamaño y el lugar exacto en el redondel son aproximados.)', R.x, R.z, 45, { short: 'Hombre Renacido' });
        pos(['hombrerenacido', 'monumentohombrerenacido', 'renacido', 'elhombrerenacido'], sp.hombrerenacido, [R.x, R.z]);
      }
      if (T.hospital) {
        const [hx, hz] = cen(T.hospital.p);
        info('ns-hospital', 'Hospital Santiago', 'El hospital de Santiago del Nuevo Samborondón, con Baptist Health: 17.000 m², 60 camas y 5 quirófanos en la primera etapa, la emergencia y la torre de consultorios de 212 oficinas unida por un puente sobre la calle. Junto a ellos, la torre de oficinas de 11 pisos. La apertura está prevista para enero de 2027; en la foto aérea más reciente todavía se ve en construcción, así que aquí está como quedará. (Los edificios, el puente y el lugar exacto son aproximados.)', hx, hz, 140, { short: 'Hospital Santiago', big: true });
        pos(['hospitalsantiago', 'hospitalsantiagosamborondon', 'santiagodelnuevosamborondon', 'santiagonuevosamborondon', 'nuevosamborondon'], sp.hospitalsantiago, [hx, hz]);
        info('ns-santiago', 'Santiago del Nuevo Samborondón', 'El proyecto de 150 hectáreas frente al río Babahoyo, en Nuevo Samborondón: el bulevar con palmeras, el hospital y las torres de consultorios y de oficinas, la plaza redonda, el malecón de 1,2 km y la Isla Herminia enfrente. (Las calles son las de OpenStreetMap; los edificios son aproximados.)', sx, sz, 420, { short: 'Santiago' });
      }
    }
    if (S.herminia) pos(['islaherminia', 'herminia'], S.herminia);

    // ---------- los parqueaderos: carros de verdad en los puestos ----------
    for (const Pk of S.parking || []) {
      let x = 0, z = 0;
      for (const p of Pk.s) { x += p[0] / Pk.s.length; z += p[1] / Pk.s.length; }
      let r = 20; for (const p of Pk.s) r = Math.max(r, Math.hypot(p[0] - x, p[1] - z) + 10);
      north.site('ns-pk-' + Pk.id, x, z, r + 60, () => this.parking(Pk));
    }
  }

  post(x, z, d) { this.w.exclusions.push({ x, z, r: d + 6 }); return A.post.call(this, x, z, d); }
  solidOnce(key, ring) {
    this._solid = this._solid || new Set();
    if (this._solid.has(key) || !ring || ring.length < 6) return;
    this._solid.add(key);
    this.north.solid(this.h.ccw(ring));
  }
  mesh(b) { return this.north.mesh(b); }
  pack(g, b, gl) { return A.pack.call(this, g, b, gl); }
  low(p) { let y = Infinity; for (let i = 0; i < p.length; i += 2) y = Math.min(y, heightAt(p[i], p[i + 1])); return Number.isFinite(y) ? y : 0; }
  // un trozo alargado (elipsoide) de un punto a otro: para la escultura
  limb(b, a, c, r, col) {
    _d.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    const L = _d.length() || 0.01;
    _q.setFromUnitVectors(UP, _d.normalize());
    _m.compose(_p.set((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2), _q, _s.set(r * 2, L + r * 1.1, r * 2));
    b.addGeometry(PRIM.sphere, _m, col);
  }
  // una pared de vidrio delante de un lado (u0..u1) a la altura y..y+H
  glass(f, b, u, v, y, l, H) { f.box(b, u, v, y + 0.3, l, H - 0.6, 0.12, '#7ea6bf'); }

  // ---------- La Costa: la casa club de dos pisos, la terraza, la piscina y las palmeras ----------
  laCosta(LC) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), low = this.north.lowSpec;
    const C = LC.club, f = frame(C.p, C.f), y = this.low(C.p), H = 8, v = f.D / 2;
    addPrism(b, this.h.ccw(C.p), y - 0.3, y + H, '#f3efe7', '#c9c2b6', { windows: false });
    this.glass(f, b, 0, v + 0.06, y, f.L - 3, 3.6);
    this.glass(f, b, 0, v + 0.06, y + 4.1, f.L - 3, 3.4);
    // el alero de madera, la franja oscura del techo y el nombre
    f.box(b, 0, v + 2.4, y + 3.6, f.L + 1, 0.3, 4.8, '#8a6a4a');
    for (const k of [-0.42, -0.14, 0.14, 0.42]) f.box(b, k * f.L, v + 4.4, y, 0.32, 3.6, 0.32, '#f3efe7');
    f.box(b, 0, v + 2.4, y + 0.02, f.L, 0.12, 4.6, '#d6cbb5');
    f.box(b, 0, 0, y + H, f.L + 0.8, 0.6, f.D + 0.8, '#3a4f5f');
    g.add(this.h.put(this.h.sign('CASA CLUB', Math.min(f.L * 0.5, 9), 1.0, { bg: '#3a4f5f', fg: '#ffffff', sub: 'LA COSTA' }), ...this.at(f, 0, v + 0.3, y + H - 1.6), f.nx, f.nz));
    // la piscina con su borde, las tumbonas y las sombrillas
    if (LC.pool) {
      const pf = frame(LC.pool), py = heightAt(pf.cx, pf.cz);
      addFlatPolygon(b, this.h.ccw(pf.rect(-pf.L / 2 - 2.5, pf.L / 2 + 2.5, -pf.D / 2 - 2.5, pf.D / 2 + 2.5)), py + 0.04, '#e9e2d3');
      addFlatPolygon(b, this.h.ccw(LC.pool), py + 0.1, '#4fb3d9');
      const n = low ? 4 : 8;
      for (let k = 0; k < n; k++) {
        const u = -pf.L / 2 + ((k + 0.5) * pf.L) / n, s = k % 2 ? 1 : -1;
        const [x, z] = pf.F(u, s * (pf.D / 2 + 1.4));
        obx(b, x, py + 0.12, z, 0.7, 0.3, 1.8, pf.a + Math.PI / 2, '#f6f6f2');
        if (k % 3 === 0) { b.addGeometry(PRIM.cyl6, M(x, py + 1.3, z, 0.08, 2.4, 0.08), '#dcdcdc'); cyl(b, x, py + 2.3, z, 1.5, 0.45, '#2f7f86', 8, 0.1); }
      }
    }
    for (const s of [-1, 1]) { const [x, z] = f.F(s * (f.L / 2 + 2.5), v + 3); palm(b, x, heightAt(x, z), z, 0.85); }
    const [lx, lz] = f.F(0, v + 4.4);
    gl.addGeometry(PRIM.sphere, M(lx, y + 3.4, lz, 0.4, 0.4, 0.4), '#fff1c8');
    return this.pack(g, b, gl);
  }

  // ---------- el campo de golf: el césped, los lagos, los greens con su bandera, las trampas y los árboles ----------
  golf(G) {
    const g = new THREE.Group(), b = new Builder(), r = rng(7177), low = this.north.lowSpec;
    addFlatPolygon(b, this.h.ccw(G.p), 0.05, '#6aa84a', heightAt);
    for (const L of G.lagos || []) {
      let y = Infinity; for (let i = 0; i < L.length; i += 2) y = Math.min(y, heightAt(L[i], L[i + 1]));
      addFlatPolygon(b, this.h.ccw(L), y + 0.12, '#3f86a8');
      // el borde de la orilla, un poco más oscuro
      for (let i = 0, j = L.length - 2; i < L.length; j = i, i += 2) {
        const x1 = L[j], z1 = L[j + 1], x2 = L[i], z2 = L[i + 1], l = Math.hypot(x2 - x1, z2 - z1);
        if (l > 0.5) obx(b, (x1 + x2) / 2, y + 0.06, (z1 + z2) / 2, l + 0.6, 0.1, 1.6, Math.atan2(z2 - z1, x2 - x1), '#5a8f3e');
      }
    }
    const inLago = (x, z, m = 0) => (G.lagos || []).some((L) => pointIn(x, z, L) || (m && pointIn(x + m, z, L)) || (m && pointIn(x - m, z, L)) || (m && pointIn(x, z + m, L)) || (m && pointIn(x, z - m, L)));
    (G.greens || []).forEach(([x, z], k) => {
      const y = heightAt(x, z), rr = 9 + r() * 3;
      cyl(b, x, y, z, rr + 2.5, 0.1, '#5f9e44', 16);
      cyl(b, x, y, z, rr, 0.14, '#8ccf62', 16);
      const a = r() * TAU, fx = x + Math.cos(a) * rr * 0.4, fz = z + Math.sin(a) * rr * 0.4;
      b.addGeometry(PRIM.cyl6, M(fx, y + 1.4, fz, 0.06, 2.8, 0.06), '#f4f4f0');
      obx(b, fx + 0.45, y + 2.4, fz, 0.9, 0.55, 0.04, 0, k % 2 ? '#d0342c' : '#f0b429');
      g.add(this.h.put(this.h.sign(String(k + 1), 0.7, 0.5, { bg: '#ffffff', fg: '#1d3b2a' }), fx, y + 1.2, fz + 0.1, 0, 1));
      for (let t = 0; t < (k % 3 ? 1 : 2); t++) {
        const q = a + Math.PI * (0.6 + t * 0.8), d = rr + 6;
        const bx = x + Math.cos(q) * d, bz = z + Math.sin(q) * d;
        if (!pointIn(bx, bz, G.p) || inLago(bx, bz, 4)) continue;
        b.addGeometry(PRIM.sphere, M(bx, heightAt(bx, bz) - 0.05, bz, 7, 0.3, 4.5, q), '#e8d9a8');
      }
      // el tee del hoyo siguiente
      const nx = G.greens[(k + 1) % G.greens.length];
      const dx = nx[0] - x, dz = nx[1] - z, L = Math.hypot(dx, dz) || 1;
      const tx = x + (dx / L) * (rr + 14), tz = z + (dz / L) * (rr + 14);
      if (pointIn(tx, tz, G.p) && !inLago(tx, tz, 3)) {
        const ty = heightAt(tx, tz), aa = Math.atan2(dz, dx);
        obx(b, tx, ty, tz, 6, 0.12, 4, aa, '#7cc05a');
        for (const s of [-1, 1]) b.addGeometry(PRIM.sphere, M(tx - (dz / L) * s * 1.4, ty + 0.18, tz + (dx / L) * s * 1.4, 0.3, 0.3, 0.3), '#f4f4f0');
      }
    });
    // árboles y palmeras en el rough, lejos de los greens, los lagos y los edificios
    const near = [G.casa, G.salon, G.tenis, G.cemento, ...(G.piscinas || []), ...(G.pabellones || []).map((P) => P.p)].filter(Boolean).map((p) => cen(p));
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < G.p.length; i += 2) { x0 = Math.min(x0, G.p[i]); x1 = Math.max(x1, G.p[i]); z0 = Math.min(z0, G.p[i + 1]); z1 = Math.max(z1, G.p[i + 1]); }
    const nt = low ? 70 : 200;
    for (let k = 0, tries = 0; k < nt && tries < nt * 10; tries++) {
      const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0);
      if (!pointIn(x, z, G.p) || inLago(x, z, 6)) continue;
      if ((G.greens || []).some(([gx, gz]) => Math.hypot(gx - x, gz - z) < 32)) continue;
      if (near.some(([nx, nz]) => Math.hypot(nx - x, nz - z) < 70)) continue;
      const y = heightAt(x, z);
      if (r() < 0.5) palm(b, x, y, z, 0.8 + r() * 0.35); else tree(b, x, y, z, 0.8 + r() * 0.6, r() < 0.5 ? '#3f7a34' : '#4f8a3f');
      k++;
    }
    return this.pack(g, b, null);
  }

  // ---------- los edificios del club ----------
  ccClub(G) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), r = rng(4242), low = this.north.lowSpec;
    // la casa club: paredes de vidrio y techos inclinados que se montan uno sobre otro, en abanico
    if (G.casa) {
      const f = frame(G.casa), y = this.low(G.casa), H = 6.5;
      addPrism(b, this.h.ccw(G.casa), y - 0.3, y + H, '#e9e4da', '#cfc8bb', { windows: false });
      for (const s of [-1, 1]) this.glass(f, b, 0, s * (f.D / 2 + 0.06), y, f.L - 4, H);
      const nr = 4;
      for (let k = 0; k < nr; k++) {
        const u = -f.L / 2 + ((k + 0.5) * f.L) / nr, l = f.L / nr + 6, tilt = (k % 2 ? 1 : -1) * 0.13;
        const [x, z] = f.F(u, (k % 2 ? 1 : -1) * 2);
        b.addGeometry(PRIM.box, M(x, y + H + 1.6 + k * 0.5, z, l, 0.45, f.D + 8, -f.a, tilt), k % 2 ? '#d8d2c6' : '#bfb7a8');
        // las columnas delgadas bajo el alero
        for (const s of [-1, 1]) { const [cx, cz] = f.F(u, s * (f.D / 2 + 3)); b.addGeometry(PRIM.cyl6, M(cx, y + (H + 1.6) / 2, cz, 0.22, H + 1.6, 0.22), '#efefea'); }
      }
      const [sx, sz] = f.F(0, f.D / 2 + 4.3);
      g.add(this.h.put(this.h.sign('GUAYAQUIL COUNTRY CLUB', Math.min(f.L * 0.5, 16), 1.3, { bg: '#1f4a30', fg: '#ffffff' }), sx, y + 3.4, sz, f.nx, f.nz));
      for (let k = 0; k < (low ? 3 : 7); k++) { const [lx, lz] = f.F(-f.L / 2 + (k + 0.5) * f.L / (low ? 3 : 7), f.D / 2 + 5); gl.addGeometry(PRIM.sphere, M(lx, y + H + 0.6, lz, 0.35, 0.35, 0.35), '#fff1c8'); }
      // los carritos de golf junto a la casa club
      for (let k = 0; k < (low ? 3 : 6); k++) {
        const [x, z] = f.F(-f.L / 2 - 6, -f.D / 2 + 3 + k * 2.4), yy = heightAt(x, z);
        obx(b, x, yy + 0.25, z, 2.2, 0.7, 1.2, f.a, '#f4f4f0');
        obx(b, x, yy + 1.6, z, 2.3, 0.08, 1.3, f.a, '#1f4a30');
      }
    }
    // el salón: blanco, de un piso alto
    if (G.salon) {
      const f = frame(G.salon), y = this.low(G.salon);
      addPrism(b, this.h.ccw(G.salon), y - 0.3, y + 7, '#f7f6f2', '#d9d6cf', { windows: false });
      for (const s of [-1, 1]) this.glass(f, b, 0, s * (f.D / 2 + 0.06), y, f.L * 0.7, 4.2);
      f.box(b, 0, 0, y + 7, f.L + 1, 0.5, f.D + 1, '#e2ded5');
    }
    // las piscinas con su deck y tumbonas
    for (const P of G.piscinas || []) {
      const f = frame(P), y = heightAt(f.cx, f.cz);
      addFlatPolygon(b, this.h.ccw(f.rect(-f.L / 2 - 3, f.L / 2 + 3, -f.D / 2 - 3, f.D / 2 + 3)), y + 0.04, '#e9e2d3');
      addFlatPolygon(b, this.h.ccw(P), y + 0.1, '#4fb3d9');
      const n = Math.max(2, Math.min(low ? 4 : 10, Math.round(f.L / 3)));
      for (let k = 0; k < n; k++) {
        const u = -f.L / 2 + ((k + 0.5) * f.L) / n, [x, z] = f.F(u, f.D / 2 + 1.6);
        obx(b, x, y + 0.12, z, 0.7, 0.3, 1.8, f.a + Math.PI / 2, '#f6f6f2');
        if (k % 3 === 0) { b.addGeometry(PRIM.cyl6, M(x, y + 1.3, z, 0.08, 2.4, 0.08), '#dcdcdc'); cyl(b, x, y + 2.3, z, 1.5, 0.45, '#1f4a30', 8, 0.1); }
      }
    }
    // las canchas: de arcilla y de cemento, con sus líneas y redes
    const courts = (p, col, lineCol) => {
      const f = frame(p), y = heightAt(f.cx, f.cz);
      addFlatPolygon(b, this.h.ccw(p), y + 0.06, col);
      // canchas de 18 x 36 m a lo largo
      const long = f.L >= f.D, Ls = long ? f.L : f.D, Ds = long ? f.D : f.L;
      const nA = Math.max(1, Math.floor(Ls / 20)), nB = Math.max(1, Math.floor(Ds / 38));
      for (let i = 0; i < nA; i++) for (let j = 0; j < nB; j++) {
        const cu = -Ls / 2 + (i + 0.5) * (Ls / nA), cv = -Ds / 2 + (j + 0.5) * (Ds / nB);
        const U = (a, c) => (long ? [a, c] : [c, a]);
        const w = 5.5, h = 11.9;
        for (const [a0, c0, a1, c1] of [[-w, -h, w, -h], [-w, h, w, h], [-w, -h, -w, h], [w, -h, w, h], [-w, 0, w, 0], [0, -6.4, 0, 6.4], [-w, -6.4, w, -6.4], [-w, 6.4, w, 6.4]]) {
          const [u0, v0] = U(cu + a0, cv + c0), [u1, v1] = U(cu + a1, cv + c1);
          line(f, b, u0, v0, u1, v1, y + 0.1, lineCol, 0.1);
        }
        const [nu0, nv0] = U(cu - w - 0.6, cv), [nu1, nv1] = U(cu + w + 0.6, cv);
        const [nx0, nz0] = f.F(nu0, nv0), [nx1, nz1] = f.F(nu1, nv1);
        obx(b, (nx0 + nx1) / 2, y + 0.1, (nz0 + nz1) / 2, Math.hypot(nx1 - nx0, nz1 - nz0), 0.95, 0.05, Math.atan2(nz1 - nz0, nx1 - nx0), '#2a2a2a');
      }
      // la malla alrededor
      for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
        const x1 = p[j], z1 = p[j + 1], x2 = p[i], z2 = p[i + 1], l = Math.hypot(x2 - x1, z2 - z1);
        if (l > 1) obx(b, (x1 + x2) / 2, y, (z1 + z2) / 2, l, 3.2, 0.06, Math.atan2(z2 - z1, x2 - x1), '#3d5a45');
      }
    };
    if (G.tenis) courts(G.tenis, '#c8693a', '#f4efe6');
    if (G.cemento) courts(G.cemento, '#3f6f8f', '#f4f4f0');
    // los pabellones: cuerpos bajos con su techo inclinado
    (G.pabellones || []).forEach((P, i) => {
      const f = frame(P.p), y = this.low(P.p), H = P.h || 8;
      addPrism(b, this.h.ccw(P.p), y - 0.3, y + H, P.c || '#d9d6cf', '#b8b2a6', { windows: false });
      for (const s of [-1, 1]) this.glass(f, b, 0, s * (f.D / 2 + 0.06), y, f.L * 0.8, Math.min(H, 4.5));
      b.addGeometry(PRIM.box, M(f.cx, y + H + 1.2, f.cz, f.L + 4, 0.4, f.D + 4, -f.a, (i % 2 ? 1 : -1) * 0.09), P.r || (i % 2 ? '#d8d2c6' : '#c4bcae'));
    });
    // el picadero de arena con su cerca de madera
    if (G.arena) {
      const [x, z, rx, rz] = G.arena, y = heightAt(x, z);
      b.addGeometry(PRIM.cyl16, M(x, y + 0.06, z, rx * 2, 0.12, rz * 2), '#d9c49a');
      const n = low ? 20 : 36;
      for (let k = 0; k < n; k++) {
        const t0 = (k / n) * TAU, t1 = ((k + 1) / n) * TAU;
        const ax = x + Math.cos(t0) * rx, az = z + Math.sin(t0) * rz, bx = x + Math.cos(t1) * rx, bz = z + Math.sin(t1) * rz;
        b.addGeometry(PRIM.box, M(ax, y + 0.65, az, 0.16, 1.3, 0.16), '#f2efe8');
        obx(b, (ax + bx) / 2, y + 1.15, (az + bz) / 2, Math.hypot(bx - ax, bz - az), 0.12, 0.08, Math.atan2(bz - az, bx - ax), '#f2efe8');
        obx(b, (ax + bx) / 2, y + 0.6, (az + bz) / 2, Math.hypot(bx - ax, bz - az), 0.12, 0.08, Math.atan2(bz - az, bx - ax), '#f2efe8');
      }
      // los obstáculos de salto
      for (let k = 0; k < 3; k++) {
        const u = (k - 1) * rx * 0.5, ox = x + u, oz = z + (k % 2 ? 1 : -1) * rz * 0.25;
        for (const s of [-1, 1]) b.addGeometry(PRIM.box, M(ox, y + 0.7, oz + s * 1.6, 0.15, 1.4, 0.15), '#f2efe8');
        obx(b, ox, y + 0.9, oz, 0.12, 0.12, 3.2, Math.PI / 2, k % 2 ? '#d0342c' : '#2b4c7e');
      }
    }
    // el corral redondo con dos caballos
    if (G.corral) {
      const [x, z, rr] = G.corral, y = heightAt(x, z), n = 20;
      cyl(b, x, y, z, rr, 0.1, '#c9b48a', 16);
      for (let k = 0; k < n; k++) {
        const t0 = (k / n) * TAU, t1 = ((k + 1) / n) * TAU;
        const ax = x + Math.cos(t0) * rr, az = z + Math.sin(t0) * rr, bx = x + Math.cos(t1) * rr, bz = z + Math.sin(t1) * rr;
        b.addGeometry(PRIM.box, M(ax, y + 0.65, az, 0.16, 1.3, 0.16), '#8a6a4a');
        obx(b, (ax + bx) / 2, y + 1.1, (az + bz) / 2, Math.hypot(bx - ax, bz - az), 0.1, 0.08, Math.atan2(bz - az, bx - ax), '#8a6a4a');
      }
      for (const [du, dv, a, col] of [[-2, 1, 0.4, '#5a3b24'], [2, -1.5, 2.2, '#e8e2d6']]) this.horse(b, x + du, y, z + dv, a, col);
    }
    // el muelle sobre el río, con su baranda y una lancha
    if (G.muelle) {
      const [x1, z1, x2, z2] = G.muelle, L = Math.hypot(x2 - x1, z2 - z1) || 1, ox = (x2 - x1) / L, oz = (z2 - z1) / L, tx = -oz, tz = ox, a = Math.atan2(oz, ox);
      const y0 = Math.max(0.6, heightAt(x1, z1) + 0.2);
      obx(b, (x1 + x2) / 2, y0, (z1 + z2) / 2, L, 0.25, 3.2, a, '#8c6a4a');
      for (let s = 0; s <= L; s += 5) for (const e of [-1.5, 1.5]) b.addGeometry(PRIM.cyl6, M(x1 + ox * s + tx * e, y0 - 1, z1 + oz * s + tz * e, 0.3, 2.4, 0.3), '#5c4a36');
      for (const e of [-1.55, 1.55]) obx(b, (x1 + x2) / 2 + tx * e, y0 + 0.9, (z1 + z2) / 2 + tz * e, L, 0.08, 0.08, a, '#5c4a36');
      const bx = x2 - ox * 6 + tx * 4.2, bz = z2 - oz * 6 + tz * 4.2;
      obx(b, bx, -0.1, bz, 8.5, 0.9, 2.2, a, '#f2f2ee');
      obx(b, bx, 0.75, bz, 8.6, 0.12, 2.3, a, '#1f4a30');
      obx(b, bx - ox, 0.8, bz - oz, 3.2, 1.3, 1.8, a, '#d8d4c8');
    }
    // palmeras entre los edificios
    if (G.casa) {
      const [cx, cz] = cen(G.casa);
      for (let k = 0; k < (low ? 8 : 18); k++) {
        const t = r() * TAU, d = 60 + r() * 50, x = cx + Math.cos(t) * d, z = cz + Math.sin(t) * d;
        if ([G.salon, G.tenis, G.cemento, ...(G.piscinas || []), ...(G.pabellones || []).map((P) => P.p), ...(G.lagos || [])].some((p) => p && pointIn(x, z, p))) continue;
        palm(b, x, heightAt(x, z), z, 0.85 + r() * 0.3);
      }
    }
    return this.pack(g, b, gl);
  }
  horse(b, x, y, z, a, col) {
    const ca = Math.cos(a), sa = Math.sin(a), P = (u) => [x + u * ca, z + u * sa];
    const [bx, bz] = P(0);
    obx(b, bx, y + 1.0, bz, 1.9, 0.75, 0.6, a, col);
    for (const u of [-0.75, 0.75]) for (const v of [-0.2, 0.2]) b.addGeometry(PRIM.box, M(x + u * ca - v * sa, y + 0.5, z + u * sa + v * ca, 0.14, 1.0, 0.14), col);
    const [nx, nz] = P(1.05);
    b.addGeometry(PRIM.box, M(nx, y + 1.55, nz, 0.75, 0.32, 0.3, -a, 0, 0.9), col);
    const [hx, hz] = P(1.35);
    obx(b, hx, y + 1.75, hz, 0.6, 0.28, 0.26, a, col);
  }

  // ---------- la portada del club: dos pilares de piedra, la viga con el nombre, la garita y las plumas ----------
  portada(P) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    const tx = -P.oz, tz = P.ox, a = Math.atan2(tz, tx), y = heightAt(P.x, P.z), hw = P.w / 2 + 1;
    for (const s of [-1, 1]) {
      const x = P.x + tx * s * hw, z = P.z + tz * s * hw;
      obx(b, x, y, z, 1.4, 5.2, 1.4, a, '#d8cfbd');
      obx(b, x, y + 5.2, z, 1.7, 0.3, 1.7, a, '#1f4a30');
    }
    obx(b, P.x, y + 4.4, P.z, P.w + 3.4, 0.8, 0.8, a, '#1f4a30');
    twoSided(g, this.h, 'GUAYAQUIL COUNTRY CLUB', Math.min(P.w + 2, 10), 0.75, { bg: '#1f4a30', fg: '#ffffff' }, P.x, y + 4.8, P.z, P.ox, P.oz, 0.45);
    // la isla del medio con la garita y las plumas de entrada y salida
    obx(b, P.x - P.ox * 6, y, P.z - P.oz * 6, 1.6, 0.2, 7, a, '#cfc8b8');
    const gx = P.x - P.ox * 6, gz = P.z - P.oz * 6;
    obx(b, gx, y + 0.2, gz, 1.4, 2.5, 2.2, a, '#f2efe8');
    obx(b, gx, y + 2.7, gz, 1.9, 0.25, 2.7, a, '#1f4a30');
    for (const s of [-1, 1]) {
      const bx = gx + tx * s * 0.8 + P.ox * s * 1.5, bz = gz + tz * s * 0.8 + P.oz * s * 1.5;
      b.addGeometry(PRIM.box, M(bx, y + 0.55, bz, 0.3, 1.1, 0.3), '#e9e6dc');
      const ex = bx + tx * s * (P.w / 4), ez = bz + tz * s * (P.w / 4);
      obx(b, (bx + ex) / 2, y + 1.0, (bz + ez) / 2, P.w / 2, 0.1, 0.1, a, s > 0 ? '#d0342c' : '#f4f4f0');
    }
    for (const s of [-1, 1]) { const x = P.x + tx * s * (hw + 3), z = P.z + tz * s * (hw + 3); palm(b, x, heightAt(x, z), z, 0.9); }
    gl.addGeometry(PRIM.sphere, M(gx, y + 3.1, gz, 0.3, 0.3, 0.3), '#fff1c8');
    return this.pack(g, b, gl);
  }

  // ---------- Santiago: el hospital, la torre de consultorios, el puente y la torre de oficinas ----------
  santiago(T) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), low = this.north.lowSpec;
    const tower = (B, floors, wall, band, label, sub) => {
      const f = frame(B.p, B.f), y = this.low(B.p), H = floors * 3.9;
      addPrism(b, this.h.ccw(B.p), y - 0.3, y + H, wall, '#9aa0a4');
      // la cornisa de color alrededor de la azotea (solo el borde)
      f.box(b, 0, f.D / 2, y + H, f.L + 0.6, 1.2, 0.8, band);
      f.box(b, 0, -f.D / 2, y + H, f.L + 0.6, 1.2, 0.8, band);
      for (const s of [-1, 1]) f.box(b, s * f.L / 2, 0, y + H, 0.8, 1.2, f.D + 0.6, band);
      // el cuarto de máquinas en la azotea
      f.box(b, f.L * 0.2, 0, y + H + 1.2, f.L * 0.3, 2.6, f.D * 0.35, '#c9cdd0');
      if (label) g.add(this.h.put(this.h.sign(label, Math.min(f.L * 0.6, 22), 2.0, { bg: band, fg: '#ffffff', sub }), ...this.at(f, 0, f.D / 2 + 0.35, y + H - 2.4), f.nx, f.nz));
      return { f, y, H };
    };
    if (T.hospital) {
      const { f, y } = tower(T.hospital, 5, '#eef1f2', '#1d6f8f', 'HOSPITAL SANTIAGO', '');
      // la marquesina de la entrada principal y la de emergencia
      f.box(b, 0, f.D / 2 + 4, y + 3.6, 16, 0.4, 8, '#e3e6e8');
      for (const s of [-1, 1]) f.box(b, s * 7, f.D / 2 + 7.5, y, 0.4, 3.6, 0.4, '#c9cdd0');
      const eu = f.L / 2 - 10;
      f.box(b, eu, f.D / 2 + 5, y + 3.8, 12, 0.4, 10, '#e3e6e8');
      for (const s of [-1, 1]) f.box(b, eu + s * 5.5, f.D / 2 + 9.5, y, 0.4, 3.8, 0.4, '#c9cdd0');
      g.add(this.h.put(this.h.sign('EMERGENCIA', 7, 1.1, { bg: '#c8202a', fg: '#ffffff' }), ...this.at(f, eu, f.D / 2 + 10.3, y + 4.8), f.nx, f.nz));
      const [ax, az] = f.F(eu + 2, f.D / 2 + 6.5);
      this.ambulance(b, gl, ax, heightAt(ax, az), az, f.a);
      // la cruz verde en la azotea, que se ve de lejos
      const [cx, cz] = f.F(-f.L * 0.3, 0), cy = y + 5 * 3.9 + 1.2;
      for (const [l, w] of [[6, 1.8], [1.8, 6]]) gl.addGeometry(PRIM.box, M(cx, cy + 3, cz, l, w, 0.4, -f.a), '#2fbf71');
      b.addGeometry(PRIM.box, M(cx, cy + 1, cz, 0.4, 2, 0.4), '#9aa0a4');
    }
    if (T.consultorios) tower(T.consultorios, 13, '#e6eaee', '#1d6f8f', 'TORRE DE CONSULTORIOS', 'HOSPITAL SANTIAGO');
    if (T.oficinas) tower(T.oficinas, 11, '#dfe4e8', '#3a4652', 'TORRE DE OFICINAS', 'SANTIAGO');
    // el puente cerrado sobre la calle entre el hospital y la torre de consultorios
    if (T.puente) {
      const [x1, z1, x2, z2] = T.puente, L = Math.hypot(x2 - x1, z2 - z1), a = Math.atan2(z2 - z1, x2 - x1);
      const y = Math.min(heightAt(x1, z1), heightAt(x2, z2)) + 3 * 3.9;
      obx(b, (x1 + x2) / 2, y, (z1 + z2) / 2, L, 0.6, 4.4, a, '#c9cdd0');
      obx(b, (x1 + x2) / 2, y + 0.6, (z1 + z2) / 2, L, 2.8, 4.2, a, '#7ea6bf');
      obx(b, (x1 + x2) / 2, y + 3.4, (z1 + z2) / 2, L + 0.4, 0.5, 4.8, a, '#1d6f8f');
    }
    // árboles y faroles alrededor
    for (const B of [T.hospital, T.consultorios, T.oficinas].filter(Boolean)) {
      const f = frame(B.p, B.f);
      for (let k = 0; k < (low ? 3 : 6); k++) {
        const u = -f.L / 2 + (k + 0.5) * f.L / (low ? 3 : 6), [x, z] = f.F(u, f.D / 2 + (B === T.hospital ? 15 : 5));
        if (k % 2) palm(b, x, heightAt(x, z), z, 0.9); else lamp(b, gl, x, heightAt(x, z), z, 5);
      }
    }
    return this.pack(g, b, gl);
  }
  at(f, u, v, y) { const [x, z] = f.F(u, v); return [x, y, z]; }
  ambulance(b, gl, x, y, z, a) {
    obx(b, x, y + 0.4, z, 5.6, 2.2, 2.1, a, '#f4f4f0');
    obx(b, x, y + 1.2, z, 5.65, 0.3, 2.15, a, '#c8202a');
    const ca = Math.cos(a), sa = Math.sin(a);
    for (const u of [-1.9, 1.9]) for (const v of [-1, 1]) b.addGeometry(PRIM.cyl8, M(x + u * ca - v * sa, y + 0.4, z + u * sa + v * ca, 0.4, 0.25, 0.4, 0, Math.PI / 2), '#202020');
    gl.addGeometry(PRIM.box, M(x + 1.8 * ca, y + 2.7, z + 1.8 * sa, 0.3, 0.2, 1.4, -a), '#ff3b3b');
  }

  // ---------- el bulevar: palmeras y faroles en el parterre ----------
  bulevar(T) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), B = T.bulevar, low = this.north.lowSpec;
    const R = T.renacido, D = T.redondel;
    let acc = 0, k = 0;
    for (let i = 0; i + 3 < B.length; i += 2) {
      const x1 = B[i], z1 = B[i + 1], x2 = B[i + 2], z2 = B[i + 3], L = Math.hypot(x2 - x1, z2 - z1);
      for (let s = (12 - acc % 12) % 12; s < L; s += 12) {
        const x = x1 + ((x2 - x1) * s) / L, z = z1 + ((z2 - z1) * s) / L;
        if ((R && Math.hypot(x - R.x, z - R.z) < R.r + 4) || (D && Math.hypot(x - D.x, z - D.z) < D.r + 4)) continue;
        const y = heightAt(x, z);
        if (k++ % 2 === 0 || !low) palm(b, x, y, z, 1.0);
        if (k % 3 === 0) lamp(b, gl, x + 0.01, y, z + 1.6, 6);
      }
      acc += L;
    }
    return this.pack(g, b, gl);
  }

  // ---------- la plaza redonda del sur: el césped, la pileta, las palmeras en círculo y el letrero ----------
  plaza(D) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), y = heightAt(D.x, D.z), r = Math.max(6, D.r - 4);
    cyl(b, D.x, y, D.z, r, 0.24, '#6fae4f', 16);
    cyl(b, D.x, y, D.z, 6, 0.6, '#e3dccd', 16);
    cyl(b, D.x, y + 0.45, D.z, 5.4, 0.2, '#4fb3d9', 16);
    cyl(b, D.x, y + 0.3, D.z, 0.5, 2.2, '#e3dccd', 8);
    cyl(b, D.x, y + 2.4, D.z, 1.6, 0.2, '#e3dccd', 12);
    gl.addGeometry(PRIM.cone8, M(D.x, y + 3.5, D.z, 0.5, 2, 0.5), '#cfefff');
    const n = Math.max(6, Math.min(14, Math.round(r / 1.6)));
    for (let k = 0; k < n; k++) { const t = (k / n) * TAU, x = D.x + Math.cos(t) * (r - 2.5), z = D.z + Math.sin(t) * (r - 2.5); palm(b, x, heightAt(x, z), z, 0.95); }
    twoSided(g, this.h, 'SANTIAGO', 5, 0.9, { bg: '#2a3d4f', fg: '#ffffff', sub: 'NUEVO SAMBORONDÓN' }, D.x + 7.5, y + 1.4, D.z, 1, 0, 0.1);
    obx(b, D.x + 7.5, y, D.z, 0.6, 0.95, 5.4, 0, '#2a3d4f');
    return this.pack(g, b, gl);
  }

  // ---------- el Hombre Renacido: un hombre desnudo de bronce con pátina verde, cabeza abajo sobre su plaza redonda ----------
  // Como en las fotos: la cabeza apoyada en el piso de la plaza, el torso musculoso vertical, los brazos doblados con las
  // manos en las caderas y las piernas juntas y rectas hacia el cielo, con los pies doblados arriba. Unos 8 m de alto.
  // Alrededor, el círculo de piso gris con su borde claro, el césped y el camino de ladrillo que llega hasta él.
  renacido(R) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), y = heightAt(R.x, R.z), low = this.north.lowSpec;
    const r = Math.max(7, R.r - 3.5), rp = Math.min(7, r - 2.2);
    // el frente de la escultura mira al camino, que sale hacia el punto de llegada (al este)
    const a = 0, ca = Math.cos(a), sa = Math.sin(a);
    cyl(b, R.x, y, R.z, r, 0.24, '#6fae4f', 20);
    cyl(b, R.x, y, R.z, rp + 0.45, 0.32, '#d9c9a3', 24);
    cyl(b, R.x, y, R.z, rp, 0.36, '#7f8d8a', 24);
    // el camino de ladrillo, con su borde de concreto
    const pl = r - rp + 0.3, pu = (rp + r) / 2;
    obx(b, R.x + pu * ca, y, R.z + pu * sa, pl, 0.3, 2.3, a, '#c9c2b2');
    obx(b, R.x + pu * ca, y, R.z + pu * sa, pl + 0.02, 0.33, 1.8, a, '#a8583c');
    if (!low) for (let u = rp + 0.6; u < r; u += 0.9) obx(b, R.x + u * ca, y, R.z + u * sa, 0.08, 0.34, 1.8, a + Math.PI / 2, '#8f4a32');
    const y0 = y + 0.36;
    const P = (u, h, v = 0) => [R.x + u * ca - v * sa, y0 + h, R.z + u * sa + v * ca];
    const S = (c, sx, sy, sz, col) => b.addGeometry(PRIM.sphere, M(c[0], c[1], c[2], sx, sy, sz, a), col);
    // la cabeza, apoyada en la coronilla, con la cara al frente
    S(P(0.05, 0.52), 0.9, 1.06, 0.72, VERDE);
    S(P(0.42, 0.62), 0.22, 0.28, 0.2, VERDE2);
    this.limb(b, P(0, 0.95), P(-0.04, 1.42), 0.3, VERDE2);
    // los hombros, el trapecio, el pecho y la espalda
    S(P(-0.2, 1.45), 0.8, 0.5, 1.45, VERDE2);
    for (const v of [-0.95, 0.95]) S(P(0, 1.55, v), 0.66, 0.78, 0.62, VERDE3);
    S(P(0.05, 2.15), 1.05, 1.6, 1.75, VERDE);
    for (const v of [-0.42, 0.42]) S(P(0.4, 1.85, v), 0.42, 0.78, 0.8, VERDE3);
    for (const v of [-0.55, 0.55]) S(P(-0.25, 2.35, v), 0.62, 1.4, 0.7, VERDE2);
    // el abdomen con los cuadros marcados
    S(P(0.1, 3.0), 0.85, 1.35, 1.35, VERDE);
    if (!low) for (const h of [2.65, 3.0, 3.35]) for (const v of [-0.2, 0.2]) S(P(0.48, h, v), 0.2, 0.32, 0.32, VERDE3);
    // la cadera y los glúteos
    S(P(0, 3.75), 0.95, 0.95, 1.5, VERDE2);
    for (const v of [-0.35, 0.35]) S(P(-0.32, 3.9, v), 0.6, 0.78, 0.65, VERDE);
    // las piernas juntas y rectas, y los pies doblados arriba
    for (const s of [-1, 1]) {
      const hip = P(0, 3.95, 0.38 * s), knee = P(0.06, 5.85, 0.3 * s), ankle = P(-0.04, 7.62, 0.26 * s);
      this.limb(b, hip, knee, 0.43, VERDE);
      S(P(0.2, 4.7, 0.42 * s), 0.42, 1.1, 0.42, VERDE3);
      S(P(0.28, 5.85, 0.3 * s), 0.26, 0.32, 0.28, VERDE3);
      this.limb(b, knee, ankle, 0.3, VERDE2);
      S(P(-0.17, 6.35, 0.3 * s), 0.48, 1.05, 0.44, VERDE);
      this.limb(b, ankle, P(0.72, 7.98, 0.27 * s), 0.21, VERDE3);
      S(P(-0.14, 7.8, 0.26 * s), 0.34, 0.42, 0.3, VERDE2);
    }
    // los brazos doblados hacia las caderas: el derecho abierto, con la mano al costado; el izquierdo, con la mano en el muslo
    const arms = [[1, P(0.25, 2.7, 1.5), P(0.35, 3.75, 0.86)], [-1, P(0.38, 2.5, -1.55), P(0.58, 3.6, -0.62)]];
    for (const [s, el, hand] of arms) {
      const sh = P(0, 1.5, 1.0 * s);
      this.limb(b, sh, el, 0.3, VERDE);
      S([(sh[0] + el[0]) / 2, (sh[1] + el[1]) / 2, (sh[2] + el[2]) / 2], 0.42, 0.75, 0.42, VERDE3);
      this.limb(b, el, hand, 0.24, VERDE2);
      S(hand, 0.24, 0.72, 0.52, VERDE);
    }
    // la placa en una piedra baja junto al camino
    const [px, , pz] = P(rp + 1.3, 0, 1.9);
    obx(b, px, y + 0.2, pz, 0.5, 0.55, 1.8, a, '#5d5b55');
    g.add(this.h.put(this.h.sign('HOMBRE RENACIDO', 1.6, 0.4, { bg: '#2f3b36', fg: '#e8e2cf' }), px + ca * 0.27, y + 0.48, pz + sa * 0.27, ca, sa));
    // luces al pie que alumbran la figura de noche
    if (!low) for (let k = 0; k < 4; k++) { const t = (k / 4) * TAU + 0.785, x = R.x + Math.cos(t) * 3.4, z = R.z + Math.sin(t) * 3.4; gl.addGeometry(PRIM.box, M(x, y0 + 0.08, z, 0.45, 0.16, 0.45), '#fff1c8'); }
    // unos arbustos al borde del césped
    for (let k = 0; k < 4; k++) { const t = (k / 4) * TAU + 0.785, x = R.x + Math.cos(t) * (r - 1.2), z = R.z + Math.sin(t) * (r - 1.2); b.addGeometry(PRIM.sphere, M(x, heightAt(x, z) + 0.5, z, 1.0, 0.7, 1.0), '#4f8a3f'); }
    return this.pack(g, b, gl);
  }

  // ---------- un parqueadero: carros de verdad en una parte de los puestos ----------
  parking(Pk) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), low = this.north.lowSpec;
    const r = rng([...String(Pk.id)].reduce((s, c) => s * 31 + c.charCodeAt(0), 7) >>> 0);
    if (Pk.p) {
      addFlatPolygon(b, this.h.ccw(Pk.p), 0.06, '#5d6166', heightAt);
      const f = frame(Pk.p);
      for (let k = 0; k < (low ? 2 : 4); k++) { const [x, z] = f.F(-f.L / 2 + (k + 0.5) * f.L / (low ? 2 : 4), 0); lamp(b, gl, x, heightAt(x, z), z, 7); }
    }
    const cap = low ? 18 : 40, p = Math.min(0.55, cap / Pk.s.length);
    let k = 0;
    for (const [x, z] of Pk.s) {
      if (k >= cap) break;
      if (r() > p) continue;
      parkedCar(b, x, heightAt(x, z), z, Pk.a + (r() < 0.5 ? 0 : Math.PI), CARS[Math.floor(r() * CARS.length)]);
      k++;
    }
    return this.pack(g, b, gl);
  }
}
void bench; void flag;
