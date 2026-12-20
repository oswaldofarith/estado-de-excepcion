// La primera parte de Durán, en arte original (formas simplificadas, letreros con el nombre, sin logotipos): el
// Monumento del Pez al pie del puente de la Unidad Nacional y los parques lineales de la bajada; la estación del tren
// con su andén, la locomotora de vapor y un coche de pasajeros, las vías del patio y el comienzo de la línea férrea
// (con el tope y el letrero del km 0); las entradas de La Ferroviaria I, II y III; el Municipio en la calle Loja, el
// Antiguo Mercado César Yánez (viejo, con sus cortinas metálicas) y el Mercado Las Manuelas (dos pisos, nuevo); el
// malecón con su baranda, faroles y el monumento a Eloy Alfaro; el letrero «Yo ♥ Durán»; Primavera II con su portada y
// su parque; Abel Gilbert; la Unidad Educativa Isla Santay y la estación de la Aerovía con el parque Malecón Dr.
// Roberto Gilbert, el vagón del ferrocarril y la salida del puente peatonal a la Isla Santay.
// Los contornos y puntos vienen de pipeline/duran.mjs (data/places.json → duran). Como en north.js, cada lugar se arma
// al acercarse y se libera al alejarse; los edificios, el pez, la locomotora y las columnas de las portadas son sólidos
// desde el inicio.
import * as THREE from 'three';
import { Builder, PRIM, M, addPrism, addFlatPolygon } from './geom.js';
import { glowMat } from './fx.js';
import { heightAt } from './terrain.js';
import { rng, cen, pointIn, obx, frame, palm, tree, bench, lamp, flag, figure } from './oeste.js';

const TAU = Math.PI * 2;
const AP = ' (Es aproximado.)';
const pairs = (f) => { const o = []; for (let i = 0; i + 1 < f.length; i += 2) o.push([f[i], f[i + 1]]); return o; };
const ringR = (f, c) => { let r = 0; for (let i = 0; i < f.length; i += 2) r = Math.max(r, Math.hypot(f[i] - c[0], f[i + 1] - c[1])); return r; };
// el anillo hacia adentro `d` metros (aproximado: cada vértice hacia el centro)
const shrink = (f, d) => { const [cx, cz] = cen(f), o = []; for (let i = 0; i < f.length; i += 2) { const dx = cx - f[i], dz = cz - f[i + 1], l = Math.hypot(dx, dz) || 1; o.push(f[i] + (dx / l) * Math.min(d, l * 0.4), f[i + 1] + (dz / l) * Math.min(d, l * 0.4)); } return o; };
const minH = (f) => { let y = Infinity; for (let i = 0; i < f.length; i += 2) y = Math.min(y, heightAt(f[i], f[i + 1])); const [cx, cz] = cen(f); return Math.min(y, heightAt(cx, cz)); };
// los lados de un contorno con su normal hacia afuera
function sides(f) {
  const out = [], n = f.length / 2, [cx, cz] = cen(f);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, x1 = f[i * 2], z1 = f[i * 2 + 1], x2 = f[j * 2], z2 = f[j * 2 + 1], L = Math.hypot(x2 - x1, z2 - z1);
    if (L < 0.5) continue;
    let nx = (z2 - z1) / L, nz = -(x2 - x1) / L;
    const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
    if (pointIn(mx + nx * 0.6, mz + nz * 0.6, f)) { nx = -nx; nz = -nz; }
    else if (!pointIn(mx - nx * 0.6, mz - nz * 0.6, f) && (cx - mx) * nx + (cz - mz) * nz > 0) { nx = -nx; nz = -nz; }
    out.push({ x1, z1, x2, z2, L, nx, nz, a: Math.atan2(z2 - z1, x2 - x1) });
  }
  return out;
}
// el lado de un contorno que más mira hacia (fx, fz)
const sideToward = (f, fx, fz) => sides(f).filter((s) => s.L > 4).sort((p, q) => (q.nx * fx + q.nz * fz) * Math.min(q.L, 40) - (p.nx * fx + p.nz * fz) * Math.min(p.L, 40))[0];

export class Duran {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world, S = (north.places && north.places.duran) || {};
    this.S = S; this.w = w;
    if (!S.spots) return;
    const low = north.lowSpec;
    const info = (key, name, desc, x, z, r, extra = {}) => lm.info.push({ key, name, desc, r, x, z, ...extra });
    // ?en= suma 25 m en x y z; se resta para caer justo en el punto
    const pos = (keys, p) => { for (const k of keys) if (p && p.every(Number.isFinite) && !lm.pos[k]) lm.pos[k] = [p[0] - 25, p[1] - 25]; };
    const sp = S.spots;
    for (const [x, z] of S.hide || []) w.exclusions.push({ x, z, r: 3 });
    const square = (x, z, d) => { const r = d / 2; north.solid(h.ccw([x - r, z - r, x + r, z - r, x + r, z + r, x - r, z + r])); w.exclusions.push({ x, z, r: d / 2 + 3 }); };
    const rect = (x, z, L, D, a) => { const c = Math.cos(a), s = Math.sin(a), o = []; for (const [u, v] of [[-L / 2, -D / 2], [L / 2, -D / 2], [L / 2, D / 2], [-L / 2, D / 2]]) o.push(x + u * c - v * s, z + u * s + v * c); return o; };
    this.rect = rect;

    // ---------- el Monumento del Pez y los parques lineales de la bajada del puente ----------
    if (S.pez) {
      const P = S.pez;
      square(P.x, P.z, 6);
      w.treeClear.push({ x: P.x, z: P.z, r: 9 });
      info('du-pez', 'Monumento del Pez', 'El pez gigante que recibe a quien baja del puente de la Unidad Nacional en Durán, saltando sobre las olas en su pedestal, en el parque lineal de la Cdla. Río Guayas. (Diseño propio: es una recreación del monumento, no una copia.)' + ' (No encontré una fuente que diga cuál es el monumento de la entrada: es el que OpenStreetMap marca al pie del puente.)', P.x, P.z, 50, { short: 'El Pez', big: true });
      pos(['monumentopez', 'pez', 'monumentodelpez', 'entradaduran'], sp.pez || [P.x + 10, P.z + 10]);
      north.site('du-pez', P.x, P.z, 10, () => this.pez(P));
    }
    pos(['bajadaduran', 'bajadapuente', 'llegadaduran'], sp.bajada);
    for (const [i, L] of (S.lineal || []).entries()) {
      const r = ringR(L.p, L.c);
      w.treeClear.push({ x: L.c[0], z: L.c[1], r: Math.min(r, 80) });
      north.site('du-lineal' + i, L.c[0], L.c[1], r, () => this.lineal(L, i));
    }
    if ((S.lineal || []).length) {
      const L = S.lineal.reduce((a, b) => (ringR(b.p, b.c) > ringR(a.p, a.c) ? b : a));
      info('du-lineal', 'Parque Lineal de la bajada del puente', 'Las franjas verdes a lo largo de la bajada del puente de la Unidad Nacional en Durán: un sendero con bancas, faroles, árboles y palmeras, junto al Monumento del Pez.', L.c[0], L.c[1], 120, { short: 'Parque Lineal' });
      pos(['parquelinealpuente', 'parquelinealduran'], sp.pez || L.c);
    }

    // ---------- las vías del tren, la estación, la locomotora y el comienzo de la línea ----------
    for (const [i, R] of (S.rails || []).entries()) {
      // en pedazos de unos 120 m, para armar sólo lo cercano (y que no se adelanten a la estación)
      const P = pairs(R.p);
      let cur = [P[0]], len = 0;
      const flush = (k) => {
        if (cur.length < 2) return;
        const pts = cur.slice(), [cx, cz] = cen(pts.flat());
        let rr = 0; for (const p of pts) rr = Math.max(rr, Math.hypot(p[0] - cx, p[1] - cz));
        north.site(`du-via${i}-${k}`, cx, cz, rr, () => this.track(pts, R.yard));
      };
      let k = 0;
      for (let j = 1; j < P.length; j++) {
        const segL = Math.hypot(P[j][0] - P[j - 1][0], P[j][1] - P[j - 1][1]);
        if (segL > 120) {
          // un tramo recto muy largo: se corta en pedazos
          const m = Math.ceil(segL / 120);
          for (let q = 1; q < m; q++) {
            const t = q / m, mid = [P[j - 1][0] + (P[j][0] - P[j - 1][0]) * t, P[j - 1][1] + (P[j][1] - P[j - 1][1]) * t];
            cur.push(mid); flush(k++); cur = [mid]; len = 0;
          }
        }
        cur.push(P[j]); len += Math.hypot(P[j][0] - P[j - 1][0], P[j][1] - P[j - 1][1]);
        if (len > 120 && j < P.length - 1) { flush(k++); cur = [P[j]]; len = 0; }
      }
      flush(k);
    }
    if (S.estacion) {
      const E = S.estacion;
      north.solid(h.ccw(rect(E.x, E.z, E.L, E.D, E.a)));
      w.treeClear.push({ x: E.x, z: E.z, r: E.L / 2 + 10 });
      info('du-estacion', 'Estación del tren de Durán', 'La estación de Durán, donde empieza la línea del ferrocarril que sube a la Sierra: el edificio de madera de dos pisos con su andén techado, la locomotora de vapor y un coche de pasajeros en la vía, y las vías del patio. (Los edificios y las vías siguen OpenStreetMap; la fachada, la locomotora y el coche son una recreación original.)', E.x, E.z, Math.max(60, E.L), { short: 'Estación del tren', big: true });
      pos(['estaciontren', 'estaciondeltren', 'tren', 'ferrocarril', 'estacionferrocarril', 'estacionduran'], sp.estacion || [E.x + E.n[0] * 20, E.z + E.n[1] * 20]);
      north.site('du-estacion', E.x, E.z, E.L / 2 + 90, () => this.estacion(E, S.loco, S.km0));
    }
    if (S.loco) {
      const L = S.loco, ux = Math.cos(L.a), uz = Math.sin(L.a);
      north.solid(h.ccw(rect(L.x - ux * 7, L.z - uz * 7, 12, 3, L.a)));
      north.solid(h.ccw(rect(L.x + ux * 7.5, L.z + uz * 7.5, 13.5, 3, L.a)));
      w.exclusions.push({ x: L.x, z: L.z, r: 15 });
    }
    if (S.km0) {
      info('du-km0', 'Comienzo de la línea férrea', 'El kilómetro cero del ferrocarril en Durán: desde aquí la vía sale hacia el este, rumbo a Yaguachi y la Sierra.', S.km0.x, S.km0.z, 40, { short: 'Km 0' });
      pos(['lineaferrea', 'km0', 'kilometrocero', 'viadeltren'], sp.estacion || [S.km0.x, S.km0.z]);
    }

    // ---------- La Ferroviaria, Primavera II y Abel Gilbert: sus portadas ----------
    const arches = [];
    const arch = (key, G, text, sub) => {
      // dos portadas casi juntas (Ferroviaria II y III entran por la misma avenida) se ven como una: queda la primera
      if (arches.some(([x, z]) => Math.hypot(x - G.x, z - G.z) < 60)) return;
      arches.push([G.x, G.z]);
      const tx = -G.oz, tz = G.ox, half = G.w / 2 + 1.4;
      for (const s of [-1, 1]) square(G.x + tx * s * half + G.ox * 1, G.z + tz * s * half + G.oz * 1, 1.2);
      north.site(key, G.x, G.z, half + 4, () => this.portada(G, text, sub));
    };
    for (const F of S.ferro || []) {
      const roman = F.n.split(' ')[1];
      info('du-' + F.k, 'Cdla. ' + F.n + ' (Durán)', `La ciudadela ${F.n}, junto a la estación del tren de Durán: casas de uno y dos pisos levantadas para las familias de los trabajadores del ferrocarril.` + (F.gate ? ` La portada con el nombre está en la entrada por ${F.gate.calle || 'la calle principal'}.` : ''), F.c[0], F.c[1], Math.min(F.r, 300), { short: F.n });
      pos(['ferroviaria' + roman.length + 'duran', 'ferroviaria' + ['', 'i', 'ii', 'iii'][roman.length], 'ferroviaria' + roman.length], sp[F.k] || F.c);
      if (F.gate) arch('du-' + F.k, F.gate, 'CDLA. ' + F.n.toUpperCase(), 'DURÁN');
    }
    if ((S.ferro || []).length) {
      const F = S.ferro[0];
      info('du-ferroviaria', 'La Ferroviaria (Durán)', 'Las ciudadelas Ferroviaria I, II y III, entre la estación del tren y el centro de Durán.', F.c[0], F.c[1], 420, { short: 'La Ferroviaria', big: true });
      pos(['ferroviariaduran', 'laferroviaria', 'ferroviarias'], sp[F.k] || F.c);
    }
    if (S.primavera) {
      const Pr = S.primavera;
      info('du-primavera', 'Cdla. Primavera II (Durán)', 'La ciudadela Primavera II, al sur de La Ferroviaria: calles de casas de uno y dos pisos, el centro de salud, sus escuelas y canchas, y su parque.', Pr.c[0], Pr.c[1], Math.min(Pr.r, 520), { short: 'Primavera II', big: true });
      pos(['primavera2', 'primaveraii', 'primavera', 'ciudadelaprimavera'], sp.primavera || Pr.c);
      if (Pr.gate) arch('du-primavera', Pr.gate, 'CDLA. PRIMAVERA II', 'DURÁN');
      if (Pr.park) {
        const K = Pr.park, r = ringR(K.p, K.c);
        w.treeClear.push({ x: K.c[0], z: K.c[1], r });
        info('du-parqueprim', 'Parque de Primavera II', 'El parque de la ciudadela Primavera II: un sendero largo con bancas y faroles entre árboles y palmeras, juegos para los niños, máquinas de ejercicio y una glorieta. (OpenStreetMap no marca un «parque lineal» en Primavera II: se armó en el parque de la ciudadela.)' + AP, K.c[0], K.c[1], r + 30, { short: 'Parque Primavera II' });
        pos(['parquelineal', 'parqueprimavera', 'parquelinealprimavera', 'parqueprimavera2'], sp.parqueprim || K.c);
        north.site('du-parqueprim', K.c[0], K.c[1], r, () => this.parque(K));
      }
    }
    if (S.abel) {
      const A = S.abel;
      info('du-abel', 'Cdla. Abel Gilbert Pontón 3 (Durán)', 'La ciudadela Abel Gilbert Pontón 3, en el sur de esta parte de Durán, entre el centro y el malecón de la Aerovía: calles de casas de uno y dos pisos.', A.c[0], A.c[1], Math.min(A.r, 450), { short: 'Abel Gilbert', big: true });
      pos(['abelgilbertduran', 'abelgilbert3', 'abelgilbertponton', 'ciudadelaabelgilbert'], sp.abel || A.c);
      if (A.gate) arch('du-abel', A.gate, 'CDLA. ABEL GILBERT PONTÓN 3', 'DURÁN');
    }

    // ---------- el centro: el Municipio, los mercados, el malecón con Eloy Alfaro y el letrero ----------
    if (S.municipio) {
      const Mu = S.municipio;
      north.solid(h.ccw(Mu.p));
      w.treeClear.push({ x: Mu.c[0], z: Mu.c[1], r: ringR(Mu.p, Mu.c) + 4 });
      info('du-municipio', 'Municipio de Durán', 'La sede del GAD Municipal de Durán, en la calle Loja entre Quito y Manabí: un edificio de tres pisos con dos alas, el pórtico de la entrada y las banderas. (El contorno es el de OpenStreetMap; la fachada es una recreación.)', Mu.c[0], Mu.c[1], 70, { short: 'Municipio', big: true });
      pos(['municipioduran', 'gadduran', 'alcaldiaduran', 'duran', 'centroduran'], sp.municipio || Mu.c);
      north.site('du-municipio', Mu.c[0], Mu.c[1], ringR(Mu.p, Mu.c) + 10, () => this.municipio(Mu));
      info('du-centro', 'Centro de Durán', 'El centro de Durán: la calle Loja con el Municipio, el Antiguo Mercado César Yánez, el Mercado Las Manuelas y el malecón junto al río, a pocas cuadras de la estación del tren.', Mu.c[0], Mu.c[1], 380, { short: 'Centro de Durán', big: true });
    }
    for (const [i, Ce] of (S.cesar || []).entries()) {
      north.solid(h.ccw(shrink(Ce.p, 0.8)));
      w.treeClear.push({ x: Ce.c[0], z: Ce.c[1], r: ringR(Ce.p, Ce.c) + 3 });
      north.site('du-cesar' + i, Ce.c[0], Ce.c[1], ringR(Ce.p, Ce.c) + 6, () => this.cesar(Ce, i));
    }
    if ((S.cesar || []).length) {
      const Ce = S.cesar[0];
      info('du-cesar', 'Antiguo Mercado César Yánez', 'El mercado viejo del centro de Durán, de dos pisos, con sus puestos detrás de cortinas metálicas, la pintura gastada y unos pocos negocios abiertos: casi todo el comercio se pasó al Mercado Las Manuelas y el Municipio busca reactivarlo. (Los contornos son los de OpenStreetMap; el edificio es una recreación.)', Ce.c[0], Ce.c[1], 70, { short: 'Mercado antiguo' });
      pos(['mercadoantiguo', 'cesaryanez', 'mercadocesaryanez', 'mercadoviejo', 'mercadoantiguoduran'], sp.cesar || Ce.c);
    }
    if (S.manuelas) {
      const Ma = S.manuelas;
      north.solid(h.ccw(shrink(Ma.p, 0.8)));
      w.treeClear.push({ x: Ma.c[0], z: Ma.c[1], r: ringR(Ma.p, Ma.c) + 3 });
      info('du-manuelas', 'Mercado Las Manuelas', 'El mercado municipal nuevo de Durán, inaugurado en 2018: dos pisos con escaleras eléctricas, patio de comidas, aire acondicionado y casi 400 puestos. Lleva el nombre de tres Manuelas de la historia del Ecuador. (El contorno es el de OpenStreetMap; el edificio es una recreación.)', Ma.c[0], Ma.c[1], 80, { short: 'Las Manuelas', big: true });
      pos(['lasmanuelas', 'manuelas', 'mercadolasmanuelas', 'mercadoduran'], sp.manuelas || Ma.c);
      north.site('du-manuelas', Ma.c[0], Ma.c[1], ringR(Ma.p, Ma.c) + 8, () => this.manuelas(Ma));
    }
    if (S.malecon) {
      const Mc = S.malecon;
      const r = Mc.p ? ringR(Mc.p, Mc.c) : 120;
      if (Mc.p) w.treeClear.push({ x: Mc.c[0], z: Mc.c[1], r: Math.min(r, 60) });
      info('du-malecon', 'Malecón de Durán', 'El malecón del centro de Durán, frente al río: el paseo con su baranda, faroles, bancas y palmeras, y el monumento a Eloy Alfaro, el presidente que terminó el ferrocarril.', Mc.c[0], Mc.c[1], r + 40, { short: 'Malecón de Durán', big: true });
      pos(['maleconduran', 'malecondeduran'], sp.malecon || Mc.c);
      if (Mc.p) north.site('du-malecon', Mc.c[0], Mc.c[1], r, () => this.malecon(Mc, S.alfaro));
    }
    if (S.alfaro) {
      square(S.alfaro.x, S.alfaro.z, 4);
      info('du-alfaro', 'Monumento a Eloy Alfaro (Durán)', 'Eloy Alfaro de pie sobre su pedestal en el malecón de Durán, mirando al río: el Viejo Luchador, que terminó el ferrocarril de Durán a Quito en 1908. (La estatua es una recreación original.)', S.alfaro.x, S.alfaro.z, 30, { short: 'Eloy Alfaro' });
      pos(['alfaroduran', 'eloyalfaroduran'], sp.malecon || [S.alfaro.x, S.alfaro.z]);
    }
    if (S.yo) {
      const Y = S.yo, a = Math.atan2(Y.face[1], Y.face[0]) + Math.PI / 2;
      north.solid(h.ccw(rect(Y.x, Y.z, 7.6, 1.2, a)));
      north.site('du-yo', Y.x, Y.z, 6, () => this.yo(Y));
    }

    // ---------- la Unidad Educativa Isla Santay ----------
    if (S.isla) {
      const I = S.isla;
      north.solid(h.ccw(rect(I.c[0], I.c[1], I.L - 1, I.D - 1, I.a)));
      info('du-isla', 'Unidad Educativa Isla Santay', 'La escuela fiscal Isla Santay, en la Cdla. 2 de Mayo de Durán: su edificio de dos pisos con aulas, el patio, el asta de la bandera y el cerramiento. (No está en OpenStreetMap: va en el lote libre más cercano a la dirección del directorio de colegios, calle Z; el sitio y la forma son aproximados.)', I.c[0], I.c[1], 50, { short: 'UE Isla Santay' });
      pos(['islasantay', 'colegioislasantay', 'unidadeducativaislasantay', 'escuelaislasantay'], sp.isla || I.c);
      north.site('du-isla', I.c[0], I.c[1], Math.hypot(I.L, I.D) / 2 + 4, () => this.isla(I));
    }

    // ---------- la Aerovía: la estación de Durán, su parque, el vagón y el puente a la Isla Santay ----------
    if (S.aeroparque) {
      const A = S.aeroparque, r = ringR(A.p, A.c);
      w.treeClear.push({ x: A.c[0], z: A.c[1], r: Math.min(r, 90) });
      info('du-aeroparque', 'Malecón Dr. Roberto Gilbert', 'El parque junto a la estación de la Aerovía en Durán, a orillas del río: el paseo con palmeras, bancas y faroles, un vagón del ferrocarril de recuerdo y, al lado, la salida del puente peatonal a la Isla Santay.', A.c[0], A.c[1], r + 30, { short: 'Parque de la Aerovía' });
      north.site('du-aeroparque', A.c[0], A.c[1], r + 20, () => this.aeroparque(A, S.aerovia, S.santay));
    }
    if (S.aerovia) {
      const E = S.aerovia;
      info('du-aerovia', 'Aerovía: estación Durán', 'La estación de Durán de la Aerovía, el teleférico que cruza el río desde el centro de Guayaquil: las cabinas llegan arriba y se baja por la escalera al parque del malecón.', E.x, E.z, 50, { short: 'Aerovía Durán', big: true });
      pos(['aeroviaduran', 'estacionaeroviaduran', 'parqueaerovia', 'malecondurangilbert'], sp.aerovia || [E.x, E.z]);
    }
    if (S.bagon) {
      const B = S.bagon, ux = Math.cos(B.a), uz = Math.sin(B.a);
      north.solid(h.ccw(rect(B.x, B.z, 11, 3.2, B.a)));
      w.exclusions.push({ x: B.x, z: B.z, r: 7 });
      info('du-vagon', 'Vagón del ferrocarril', 'Un vagón de carga del antiguo ferrocarril, de recuerdo en el parque de la Aerovía de Durán, sobre su tramo de vía.', B.x, B.z, 25, { short: 'Vagón' });
      pos(['vagon', 'vagonferrocarril', 'bagon'], sp.aerovia || [B.x + uz * 8, B.z - ux * 8]);
    }
    if (S.santay) pos(['puentesantay', 'puenteislasantay', 'santay'], S.santay);
  }

  // la cubierta de un techo plano: franjas alternas (planchas de zinc o losa) en el contorno, y tragaluces si se piden
  deck(b, p, y, cols, opts = {}) {
    const f = frame(p), step = opts.step || 2.6, cell = opts.cell || 9, R = rng(opts.seed || 5);
    for (let u = -f.L / 2 + step / 2, i = 0; u < f.L / 2; u += step, i++) {
      let col = cols[i % cols.length];
      if (opts.sky && i % opts.sky === Math.floor(opts.sky / 2)) col = opts.skyCol || '#a9c9da';
      // una plancha va solo si sus cuatro esquinas caen dentro; si no, se prueba con la mitad (hasta 1/4)
      const put = (v, len, depth) => {
        const ok = [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([a, c]) => pointIn(...f.F(u + (a * step) / 2, v + (c * len) / 2), p));
        if (ok) {
          const [x, z] = f.F(u, v);
          const c = opts.rust && R() < opts.rust ? ['#9a5b34', '#7d4a2c', '#a8754a'][Math.floor(R() * 3)] : col;
          b.addGeometry(PRIM.box, M(x, y + 0.06, z, step - 0.12, 0.12, len + 0.02, -f.a), c);
        } else if (depth < 2) { put(v - len / 4, len / 2, depth + 1); put(v + len / 4, len / 2, depth + 1); }
      };
      for (let v = -f.D / 2 + cell / 2; v < f.D / 2 + cell / 2; v += cell) put(v, cell, 0);
    }
    return f;
  }

  pack(g, b, gl) {
    if (b && b.idx.length) g.add(this.north.mesh(b));
    if (gl && gl.idx.length) g.add(new THREE.Mesh(gl.build(), glowMat));
    return g;
  }
  signAt(g, text, w, ht, opts, x, y, z, nx, nz) { g.add(this.h.put(this.h.sign(text, w, ht, opts), x, y, z, nx, nz)); }

  // ---------- el Monumento del Pez: un pez saltando sobre olas, en su pedestal (diseño propio) ----------
  pez(P) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    const y = heightAt(P.x, P.z) - 0.1, fx = P.face[0], fz = P.face[1], tx = -fz, tz = fx;
    const at = (u, v) => [P.x + fx * u + tx * v, P.z + fz * u + tz * v];
    const a = Math.atan2(fz, fx);
    // jardín redondo con borde de piedra y el pedestal escalonado
    b.addGeometry(PRIM.cyl16, M(P.x, y + 0.2, P.z, 13, 0.4, 13), '#bdb6a8');
    b.addGeometry(PRIM.cyl16, M(P.x, y + 0.42, P.z, 12, 0.06, 12), '#5e9a47');
    for (let k = 0; k < 16; k++) { const t = (k / 16) * TAU; b.addGeometry(PRIM.ico, M(P.x + Math.cos(t) * 5.2, y + 0.7, P.z + Math.sin(t) * 5.2, 0.9, 0.6, 0.9), ['#e0457b', '#f2c81e', '#ffffff', '#ff7a2f'][k % 4]); }
    b.addGeometry(PRIM.cyl12, M(P.x, y + 0.9, P.z, 6, 1, 6), '#d9d2c3');
    b.addGeometry(PRIM.cyl12, M(P.x, y + 1.9, P.z, 4.6, 1, 4.6), '#c7bfae');
    // las olas: tres crestas azules que se enroscan
    for (const [u, v, s, c] of [[-1.2, 0.6, 1.3, '#1f6fb3'], [0.6, -0.8, 1.1, '#2a86c9'], [1.4, 0.9, 0.9, '#3fa0d8']]) {
      const [x, z] = at(u, v);
      b.addGeometry(PRIM.sphere, M(x, y + 2.6 + s * 0.4, z, 2.4 * s, 1.6 * s, 1.8 * s, -a), c);
      b.addGeometry(PRIM.cone8, M(x, y + 3.6 + s * 0.6, z, 1.1 * s, 1.6 * s, 1.1 * s, -a, 0, 0.5), '#e8f4fb');
    }
    // el cuerpo del pez, arqueado al saltar: una cadena de elipsoides de la cola a la cabeza
    const body = [[-3.2, 3.6, 0.55], [-2.2, 4.6, 0.9], [-1, 5.6, 1.35], [0.4, 6.3, 1.6], [1.8, 6.4, 1.45], [3, 5.9, 1.05], [3.9, 5.1, 0.7]];
    const cols = ['#c9a227', '#d6b43c', '#c7c9cb', '#d9dbdd', '#c7c9cb', '#b8bdc2', '#aeb4ba'];
    for (let i = 0; i < body.length; i++) {
      const [u, yy, r] = body[i], [x, z] = at(u, 0);
      const nx = body[Math.min(i + 1, body.length - 1)], pv = body[Math.max(i - 1, 0)];
      const pitch = Math.atan2(nx[1] - pv[1], nx[0] - pv[0]);
      b.addGeometry(PRIM.sphere, M(x, y + yy, z, 2.2, r * 2, r * 1.5, -a, 0, pitch), cols[i]);
    }
    // el vientre claro, las aletas, la cola abierta y el ojo
    { const [x, z] = at(0.9, 0); b.addGeometry(PRIM.sphere, M(x, y + 5.5, z, 3.6, 1.2, 2.0, -a, 0, -0.05), '#eef0ea'); }
    { const [x, z] = at(0.6, 0); b.addGeometry(PRIM.cone4, M(x, y + 8, z, 0.3, 2.2, 2.4, -a, 0, -0.2), '#2c6e9e'); }
    for (const s of [-1, 1]) { const [x, z] = at(1.8, s * 1.3); b.addGeometry(PRIM.cone4, M(x, y + 5.6, z, 0.2, 1.6, 1.4, -a, s * 0.9, 0.6), '#2c6e9e'); }
    for (const s of [-1, 1]) { const [x, z] = at(-4.1, 0); b.addGeometry(PRIM.cone4, M(x, y + 3.1 + s * 0.9, z, 0.25, 2.4, 1.8, -a, 0, s * 0.8 - 0.4), '#c9a227'); }
    for (const s of [-1, 1]) {
      const [x, z] = at(3.6, s * 0.72);
      b.addGeometry(PRIM.sphere, M(x, y + 5.7, z, 0.5, 0.5, 0.25, -a), '#ffffff');
      const [x2, z2] = at(3.72, s * 0.8);
      b.addGeometry(PRIM.sphere, M(x2, y + 5.7, z2, 0.28, 0.28, 0.14, -a), '#111111');
    }
    { const [x, z] = at(4.4, 0); b.addGeometry(PRIM.sphere, M(x, y + 4.7, z, 0.9, 0.5, 0.8, -a), '#7d5a3a'); }
    // la placa y los focos
    const [px, pz] = at(2.45, 0);
    this.signAt(g, 'MONUMENTO DEL PEZ', 3.6, 0.7, { bg: '#2f3a44', fg: '#f4efe3', sub: 'DURÁN' }, px, y + 1.9, pz, fx, fz);
    for (let k = 0; k < 6; k++) { const t = (k / 6) * TAU + 0.3; gl.addGeometry(PRIM.sphere, M(P.x + Math.cos(t) * 3.4, y + 1.5, P.z + Math.sin(t) * 3.4, 0.5, 0.3, 0.5), '#fff2c8'); }
    return this.pack(g, b, gl);
  }

  // ---------- un parque lineal: sendero, bancas, faroles, árboles y palmeras ----------
  lineal(L, i) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), low = this.north.lowSpec;
    const f = frame(L.p), R = rng(91 + i * 7), P = this.S.pez;
    const y0 = (x, z) => heightAt(x, z);
    addFlatPolygon(b, L.p, 0.04, '#6fa354', y0);
    // el sendero a lo largo del eje largo (u), con su borde
    const n = Math.max(2, Math.round(f.L / 6));
    for (let k = 0; k < n; k++) {
      const u = -f.L / 2 + 3 + ((f.L - 6) * (k + 0.5)) / n, [x, z] = f.F(u, 0);
      if (!pointIn(x, z, L.p)) continue;
      obx(b, x, y0(x, z) + 0.02, z, (f.L - 6) / n + 0.05, 0.06, Math.min(2.4, f.D * 0.35), f.a, '#d8cdb4');
      if (k % 2 === 0) for (const s of [-1, 1]) {
        const v = s * Math.min(f.D * 0.32, 3.2), [qx, qz] = f.F(u, v);
        if (!pointIn(qx, qz, L.p) || (P && Math.hypot(qx - P.x, qz - P.z) < 10)) continue;
        const r = R();
        if (r < 0.35) palm(b, qx, y0(qx, qz), qz, 0.8 + R() * 0.2);
        else if (r < 0.7 || low) tree(b, qx, y0(qx, qz), qz, 0.8 + R() * 0.3, R() < 0.5 ? '#4f8a3f' : '#5d9a44');
        else bench(b, qx, y0(qx, qz), qz, f.a);
      }
      if (k % 3 === 1) { const [qx, qz] = f.F(u, Math.min(f.D * 0.22, 2)); if (pointIn(qx, qz, L.p) && !(P && Math.hypot(qx - P.x, qz - P.z) < 8)) lamp(b, gl, qx, y0(qx, qz), qz); }
    }
    return this.pack(g, b, gl);
  }

  // ---------- una vía: balasto, durmientes y los dos rieles (trocha angosta, 1,067 m) ----------
  track(pts, yard) {
    const g = new THREE.Group(), b = new Builder(), low = this.north.lowSpec;
    const step = low ? 1.6 : 0.8, G = 1.067;
    for (let i = 1; i < pts.length; i++) {
      const [x1, z1] = pts[i - 1], [x2, z2] = pts[i], L = Math.hypot(x2 - x1, z2 - z1);
      if (L < 0.2) continue;
      const a = Math.atan2(z2 - z1, x2 - x1), ux = (x2 - x1) / L, uz = (z2 - z1) / L, n = Math.max(1, Math.ceil(L / 6));
      // balasto y rieles por tramos de hasta 6 m, siguiendo el terreno
      for (let k = 0; k < n; k++) {
        const t0 = (k / n) * L, t1 = ((k + 1) / n) * L, tm = (t0 + t1) / 2;
        const ax = x1 + ux * t0, az = z1 + uz * t0, bx = x1 + ux * t1, bz = z1 + uz * t1, mx = x1 + ux * tm, mz = z1 + uz * tm;
        const ya = heightAt(ax, az), yb = heightAt(bx, bz), ym = (ya + yb) / 2, pitch = Math.atan2(yb - ya, t1 - t0);
        b.addGeometry(PRIM.box, M(mx, ym + 0.06, mz, t1 - t0 + 0.05, 0.14, 2.6, -a, 0, pitch), yard ? '#8d8576' : '#7f786b');
        for (const s of [-1, 1]) {
          const rx = mx - uz * s * (G / 2), rz = mz + ux * s * (G / 2);
          b.addGeometry(PRIM.box, M(rx, ym + 0.3, rz, t1 - t0 + 0.02, 0.14, 0.08, -a, 0, pitch), '#5d5953');
          b.addGeometry(PRIM.box, M(rx, ym + 0.38, rz, t1 - t0 + 0.02, 0.03, 0.1, -a, 0, pitch), '#a7a39c');
        }
      }
      // durmientes de madera
      for (let t = step / 2; t < L; t += step) {
        const x = x1 + ux * t, z = z1 + uz * t;
        b.addGeometry(PRIM.box, M(x, heightAt(x, z) + 0.17, z, 0.24, 0.1, 2.0, -a), '#5a4636');
      }
    }
    return this.pack(g, b, null);
  }

  // ---------- la estación: edificio de madera de dos pisos, andén techado, letrero y el tope del km 0 ----------
  estacion(E, loco, km0) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), low = this.north.lowSpec;
    const ux = Math.cos(E.a), uz = Math.sin(E.a), nx = E.n[0], nz = E.n[1];
    const F = (u, v) => [E.x + ux * u + nx * v, E.z + uz * u + nz * v];
    const fr = this.rect(E.x, E.z, E.L, E.D, E.a);
    const y = minH(fr) - 0.2, L = E.L, D = E.D;
    const box = (u, v, yy, l, h, w, col, extra = 0) => { const [x, z] = F(u, v); b.addGeometry(PRIM.box, M(x, yy + h / 2, z, l, h, w, -E.a - extra), col); };
    const WOOD = '#e9d9a6', TRIM = '#2f6b4f', ROOF = '#8a3b2a';
    // zócalo, planta baja y alta, con las esquinas y la cornisa en verde
    box(0, 0, y, L + 0.4, 0.8, D + 0.4, '#a39d92');
    box(0, 0, y + 0.8, L, 3.6, D, WOOD);
    box(0, 0, y + 4.4, L + 0.3, 0.35, D + 0.3, TRIM);
    // el piso alto sólo en el cuerpo central (como las estaciones viejas: un bloque más alto en el medio)
    const Lc = Math.min(L * 0.45, 20);
    box(0, 0, y + 4.75, Lc, 3.2, D - 0.6, WOOD);
    box(0, 0, y + 7.95, Lc + 0.3, 0.3, D - 0.3, TRIM);
    // techos a dos aguas (aleros) sobre las alas y el cuerpo central
    for (const [u0, l, yy, d] of [[0, Lc + 1.2, y + 8.25, D + 0.6], [-(L + Lc) / 4, (L - Lc) / 2 + 0.6, y + 4.75, D + 1.4], [(L + Lc) / 4, (L - Lc) / 2 + 0.6, y + 4.75, D + 1.4]]) {
      for (const s of [-1, 1]) { const [x, z] = F(u0, (s * d) / 4); b.addGeometry(PRIM.box, M(x, yy + 0.75, z, l, 0.18, d / 2 + 0.3, -E.a, s * 0.5), ROOF); }
    }
    // puertas y ventanas con marco verde en las dos fachadas
    for (const side of [-1, 1]) {
      const v = side * (D / 2 + 0.04);
      for (let u = -L / 2 + 2.2; u <= L / 2 - 2; u += 3.2) {
        const door = Math.abs(u) < 3 || (Math.round(u / 3.2) % 3 === 0);
        box(u, v, y + 1, 1.6, door ? 2.7 : 1.7, 0.08, TRIM);
        box(u, v + side * 0.03, y + (door ? 1.1 : 1.95), 1.2, door ? 2.4 : 1.3, 0.06, door ? '#5b3a24' : '#33424d');
      }
      if (Lc > 6) for (let u = -Lc / 2 + 1.8; u <= Lc / 2 - 1.5; u += 2.6) { box(u, v * 0.9 - side * 0.05 + side * 0.25, y + 5.6, 1.3, 1.6, 0.08, TRIM); box(u, v * 0.9 + side * 0.22 - side * 0.0, y + 5.75, 1.0, 1.3, 0.06, '#33424d'); }
    }
    // el andén hacia la vía, con su techo sobre columnas de hierro
    // el andén llega hasta cerca de la vía (track: del centro del edificio a la vía)
    const pw = Math.max(1.5, Math.min(6, (E.track || 12) - D / 2 - 1.5));
    box(0, D / 2 + pw / 2, y + 0.4, L + 6, 0.5, pw, '#b9b2a4');
    box(0, D / 2 + pw - 0.15, y + 0.9, L + 6, 0.04, 0.3, '#f2d22e');
    for (let u = -L / 2 - 2; u <= L / 2 + 2.1; u += 4.5) { box(u, D / 2 + pw - 1, y + 0.9, 0.22, 3.6, 0.22, '#2a3a33'); box(u, D / 2 + 0.25, y + 0.9, 0.22, 3.6, 0.22, '#2a3a33'); }
    { const [x, z] = F(0, D / 2 + pw / 2); b.addGeometry(PRIM.box, M(x, y + 4.7, z, L + 6, 0.16, pw + 1.2, -E.a, -0.08), '#6f7b74'); }
    if (!low) for (let u = -L / 2; u <= L / 2; u += 7) {
      const [x, z] = F(u, D / 2 + pw * 0.55);
      b.addGeometry(PRIM.box, M(x, y + 1.1, z, 1.6, 0.1, 0.45, -E.a), '#7a5534');
      b.addGeometry(PRIM.box, M(x, y + 0.85, z, 1.4, 0.4, 0.3, -E.a), '#3d3f40');
      const [lx, lz] = F(u + 3.5, D / 2 + pw * 0.5);
      gl.addGeometry(PRIM.sphere, M(lx, y + 4.4, lz, 0.45, 0.45, 0.45), '#fff1c8');
    }
    // el reloj y el letrero sobre el andén, y otro hacia la calle
    { const [x, z] = F(0, D / 2 + 0.06); b.addGeometry(PRIM.cyl16, M(x, y + 6.9, z, 1.3, 0.12, 1.3, -E.a, Math.PI / 2), '#f4f1e6'); b.addGeometry(PRIM.box, M(x + nx * 0.07, y + 7.1, z + nz * 0.07, 0.08, 0.5, 0.04, -E.a), '#111'); b.addGeometry(PRIM.box, M(x + nx * 0.07, y + 6.9, z + nz * 0.07, 0.4, 0.06, 0.04, -E.a + 0.6), '#111'); }
    { const [x, z] = F(0, D / 2 + 0.12); this.signAt(g, 'ESTACIÓN DURÁN', Math.min(10, Lc * 0.6), 1.1, { bg: '#2f6b4f', fg: '#f6efd8', sub: 'FERROCARRIL DEL ECUADOR' }, x, y + 3.8, z, nx, nz); }
    { const [x, z] = F(0, -D / 2 - 0.12); this.signAt(g, 'ESTACIÓN DURÁN', Math.min(10, Lc * 0.6), 1.1, { bg: '#2f6b4f', fg: '#f6efd8', sub: 'FERROCARRIL DEL ECUADOR' }, x, y + 3.8, z, -nx, -nz); }
    if (loco) this.tren(b, gl, loco);
    if (km0) {
      // el tope al final de la vía y el letrero del km 0
      const k = km0, a = Math.atan2(k.dir[1], k.dir[0]), x = k.x - k.dir[0] * 1.5, z = k.z - k.dir[1] * 1.5, yy = heightAt(x, z);
      b.addGeometry(PRIM.box, M(x, yy + 0.6, z, 0.9, 1.2, 2.2, -a), '#c8312b');
      b.addGeometry(PRIM.box, M(x + k.dir[0] * 0.55, yy + 0.95, z + k.dir[1] * 0.55, 0.3, 0.3, 1.8, -a), '#f2d22e');
      for (const s of [-0.6, 0.6]) b.addGeometry(PRIM.cyl8, M(x + k.dir[0] * 0.75 - k.dir[1] * s, yy + 0.95, z + k.dir[1] * 0.75 + k.dir[0] * s, 0.34, 0.25, 0.34, -a, 0, Math.PI / 2), '#2b2b2b');
      const px = x - k.dir[1] * 2.6, pz = z + k.dir[0] * 2.6;
      b.addGeometry(PRIM.cyl6, M(px, yy + 1.2, pz, 0.12, 2.4, 0.12), '#3a3a3a');
      this.signAt(g, 'KM 0', 1.4, 0.8, { bg: '#ffffff', fg: '#1b1b1b', sub: 'DURÁN · QUITO' }, px, yy + 2.6, pz, k.dir[0], k.dir[1]);
    }
    return this.pack(g, b, gl);
  }

  // la locomotora de vapor y un coche de pasajeros en la vía (diseño propio)
  tren(b, gl, L) {
    // L.a apunta hacia el km 0: la locomotora va del otro lado, mirando hacia afuera, y el coche junto al tope
    const a = L.a + Math.PI, ux = Math.cos(a), uz = Math.sin(a), y0 = heightAt(L.x, L.z) + 0.4;
    const at = (u, v = 0) => [L.x + ux * u - uz * v, L.z + uz * u + ux * v];
    const bx = (u, v, y, l, h, w, col) => { const [x, z] = at(u, v); b.addGeometry(PRIM.box, M(x, y + h / 2, z, l, h, w, -a), col); };
    const cyl = (u, v, y, r, l, col, axis = 'u') => { const [x, z] = at(u, v); b.addGeometry(PRIM.cyl12, axis === 'u' ? M(x, y, z, r * 2, l, r * 2, -a, 0, Math.PI / 2) : M(x, y, z, r * 2, l, r * 2, -a), col); };
    // la locomotora (centrada en u = -7): chasis, caldera, chimenea, domo, cabina y el tender
    const lu = 7, BLK = '#1d1e20', RED = '#b5262b', BR = '#c9a227';
    bx(lu, 0, y0 + 0.5, 11.6, 0.4, 2.6, BLK);
    for (const s of [-1, 1]) for (const du of [-1.5, 0.3, 2.1]) cyl(lu + du, s * 1.05, y0 + 0.75, 0.75, 0.18, RED, 'v');
    for (const s of [-1, 1]) for (const du of [-3.9, -4.9]) cyl(lu + du, s * 1.05, y0 + 0.55, 0.45, 0.16, RED, 'v');
    cyl(lu + 0.6, 0, y0 + 1.95, 0.95, 6.6, BLK);
    for (const du of [-1.4, 0.6, 2.6]) cyl(lu + du, 0, y0 + 1.95, 0.99, 0.12, BR);
    { const [x, z] = at(lu + 3.4); b.addGeometry(PRIM.cyl12, M(x, y0 + 3.3, z, 0.55, 1.4, 0.55), BLK); b.addGeometry(PRIM.cyl12, M(x, y0 + 4.1, z, 0.85, 0.4, 0.85), BLK); }
    { const [x, z] = at(lu + 0.9); b.addGeometry(PRIM.hemi, M(x, y0 + 2.8, z, 0.9, 0.9, 0.9), BR); }
    { const [x, z] = at(lu + 4); b.addGeometry(PRIM.cyl12, M(x, y0 + 1.95, z, 1.95, 0.15, 1.95, -a, 0, Math.PI / 2), '#2b2c2e'); gl.addGeometry(PRIM.sphere, M(x + ux * 0.1, y0 + 3.05, z + uz * 0.1, 0.45, 0.45, 0.2), '#fff1c8'); }
    // el limpiavías (la reja delantera) en rojo
    { const [x, z] = at(lu + 5.2); b.addGeometry(PRIM.cone4, M(x, y0 + 0.65, z, 0.9, 1, 2.4, -a, 0, -Math.PI / 2), RED); }
    bx(lu - 3.1, 0, y0 + 0.7, 2.6, 2.8, 2.8, BLK);
    bx(lu - 3.1, 0, y0 + 3.5, 3, 0.2, 3.1, RED);
    for (const s of [-1, 1]) bx(lu - 3.1, s * 1.42, y0 + 2.1, 1.2, 0.8, 0.05, '#33424d');
    bx(lu - 5.4, 0, y0 + 0.7, 2.2, 1.6, 2.6, '#2a2b2d');
    bx(lu - 5.4, 0, y0 + 2.3, 2.0, 0.4, 2.3, '#3b3226');
    // el coche de pasajeros (u = 7.5): rojo y crema, ventanas y techo curvo
    const cu = -7.5;
    bx(cu, 0, y0 + 0.5, 13, 0.4, 2.6, BLK);
    for (const s of [-1, 1]) for (const du of [-4.6, -3.6, 3.6, 4.6]) cyl(cu + du, s * 1.0, y0 + 0.45, 0.42, 0.16, '#2b2b2b', 'v');
    bx(cu, 0, y0 + 0.9, 12.6, 2.4, 2.7, '#9e2a22');
    bx(cu, 0, y0 + 1.9, 12.62, 0.8, 2.72, '#efe3c2');
    for (let k = -5; k <= 5; k++) for (const s of [-1, 1]) bx(cu + k * 1.05, s * 1.37, y0 + 1.95, 0.7, 0.62, 0.04, '#33424d');
    { const [x, z] = at(cu); b.addGeometry(PRIM.cyl12, M(x, y0 + 3.3, z, 2.9, 12.8, 1.0, -a, 0, Math.PI / 2), '#5d5e5a'); }
    for (const s of [-1, 1]) bx(cu + s * 6.7, 0, y0 + 0.9, 0.8, 0.2, 2.4, '#3b3d3f');
  }

  // ---------- la portada de una ciudadela: dos columnas, la viga y el letrero ----------
  portada(G, text, sub) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    const tx = -G.oz, tz = G.ox, half = G.w / 2 + 1.4, a = Math.atan2(tz, tx), y = heightAt(G.x, G.z) - 0.2, H = 5.6;
    for (const s of [-1, 1]) {
      const x = G.x + tx * s * half + G.ox, z = G.z + tz * s * half + G.oz;
      b.addGeometry(PRIM.box, M(x, y + H / 2, z, 1.1, H, 1.1, -a), '#e8e1d0');
      b.addGeometry(PRIM.box, M(x, y + 0.5, z, 1.4, 1, 1.4, -a), '#a39d92');
      gl.addGeometry(PRIM.sphere, M(x, y + H + 0.35, z, 0.5, 0.5, 0.5), '#fff1c8');
    }
    const x = G.x + G.ox, z = G.z + G.oz;
    b.addGeometry(PRIM.box, M(x, y + H - 0.4, z, half * 2 + 1.1, 1.5, 0.5, -a), '#2f5d7c');
    const w = Math.min(half * 2 - 0.4, Math.max(6, text.length * 0.5));
    for (const s of [1, -1]) this.signAt(g, text, w, 1.1, { bg: '#2f5d7c', fg: '#ffffff', sub }, x + G.ox * s * 0.27, y + H - 0.4, z + G.oz * s * 0.27, G.ox * s, G.oz * s);
    return this.pack(g, b, gl);
  }

  // ---------- el Municipio: tres pisos con dos alas, pórtico, banderas y letrero ----------
  municipio(Mu) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    const y = minH(Mu.p) - 0.2, H = 11.4;
    addPrism(b, this.h.ccw(Mu.p), y, y + H, '#f1ead8', '#9b968b');
    // las franjas de cada piso y la cornisa
    for (const s of sides(Mu.p)) {
      const mx = (s.x1 + s.x2) / 2, mz = (s.z1 + s.z2) / 2;
      for (const yy of [3.8, 7.6]) b.addGeometry(PRIM.box, M(mx + s.nx * 0.1, y + yy, mz + s.nz * 0.1, s.L, 0.3, 0.25, -s.a), '#2f5d7c');
      b.addGeometry(PRIM.box, M(mx + s.nx * 0.15, y + H + 0.3, mz + s.nz * 0.15, s.L + 0.4, 0.6, 0.45, -s.a), '#d8d0bd');
    }
    // la azotea: losa clara con juntas, equipos del aire acondicionado, tanques de agua y un tragaluz al medio
    {
      const f = this.deck(b, Mu.p, y + H, ['#d8d2c4', '#cdc6b6'], { step: 4, cell: 12, seed: 17 });
      const R = rng(29);
      for (let k = 0; k < 14; k++) {
        const u = (R() - 0.5) * f.L * 0.8, v = (R() - 0.5) * f.D * 0.8, [x, z] = f.F(u, v);
        if (!pointIn(x, z, shrink(Mu.p, 3))) continue;
        if (k % 5 === 0) b.addGeometry(PRIM.cyl12, M(x, y + H + 1.1, z, 2, 2, 2), '#2f5d7c');
        else b.addGeometry(PRIM.box, M(x, y + H + 0.7, z, 2.4, 1.2, 1.6, -f.a), '#e2e4e5');
      }
      const [x, z] = f.F(0, 0);
      if (pointIn(x, z, Mu.p)) b.addGeometry(PRIM.box, M(x, y + H + 0.6, z, Math.min(14, f.L * 0.3), 1, Math.min(8, f.D * 0.3), -f.a), '#8fb6cc');
    }
    // el pórtico en el lado que mira a la calle Loja: columnas, losa, escalinata y letrero
    const F = sideToward(Mu.p, Mu.f[0], Mu.f[1]);
    if (F) {
      const mx = (F.x1 + F.x2) / 2, mz = (F.z1 + F.z2) / 2, ux = Math.cos(F.a), uz = Math.sin(F.a), W = Math.min(F.L * 0.5, 16);
      const at = (u, v) => [mx + ux * u + F.nx * v, mz + uz * u + F.nz * v];
      for (let k = 0; k <= 4; k++) { const [x, z] = at(-W / 2 + (W * k) / 4, 2.4); b.addGeometry(PRIM.cyl12, M(x, y + 4, z, 0.7, 7.6, 0.7), '#f7f3ea'); }
      { const [x, z] = at(0, 1.6); b.addGeometry(PRIM.box, M(x, y + 7.9, z, W + 1.4, 0.6, 3.6, -F.a), '#e7e0cf'); }
      for (let k = 0; k < 3; k++) { const [x, z] = at(0, 3.4 + k * 0.4); b.addGeometry(PRIM.box, M(x, y + 0.15 + k * 0.2, z, W + 1, 0.3 + k * 0, 0.45, -F.a), '#cfc8b8'); }
      { const [x, z] = at(0, 0.08); b.addGeometry(PRIM.box, M(x, y + 1.6, z, 3, 2.8, 0.1, -F.a), '#3c2f25'); }
      { const [x, z] = at(0, 3.45); this.signAt(g, 'GAD MUNICIPAL DE DURÁN', Math.min(W, 12), 1.2, { bg: '#1f4f7a', fg: '#ffffff', sub: 'ALCALDÍA' }, x, y + 9.2, z, F.nx, F.nz); }
      // tres astas con la bandera del Ecuador al frente
      for (const s of [-1, 0, 1]) { const [x, z] = at(s * (W / 2 + 3), 6); flag(b, x, heightAt(x, z), z, 9, F.nx, F.nz, 'ec'); }
      for (let k = 0; k < 6; k++) { const [x, z] = at(-W / 2 + (W * k) / 5, 3.1); gl.addGeometry(PRIM.sphere, M(x, y + 7.4, z, 0.4, 0.25, 0.4), '#fff1c8'); }
    }
    return this.pack(g, b, gl);
  }

  // ---------- el Antiguo Mercado César Yánez: dos pisos, cortinas metálicas, pintura gastada ----------
  cesar(Ce, i) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), R = rng(311 + i);
    const p = shrink(Ce.p, 0.8), y = minH(p) - 0.2, H = 7.2;
    addPrism(b, this.h.ccw(p), y, y + H, '#d8cfb5', '#8f8a7e', { windows: false });
    for (const s of sides(p)) {
      if (s.L < 3) continue;
      const ux = Math.cos(s.a), uz = Math.sin(s.a), n = Math.max(1, Math.floor(s.L / 3.4));
      for (let k = 0; k < n; k++) {
        const u = (s.L * (k + 0.5)) / n, x = s.x1 + ux * u + s.nx * 0.08, z = s.z1 + uz * u + s.nz * 0.08;
        // cortinas metálicas (casi todas cerradas) abajo y ventanas con rejas arriba
        const open = R() < 0.18;
        b.addGeometry(PRIM.box, M(x, y + 1.5, z, Math.min(2.8, s.L / n - 0.4), 2.9, 0.08, -s.a), open ? '#3a2f26' : ['#8f9497', '#7d8488', '#9aa0a3', '#6f777c'][Math.floor(R() * 4)]);
        if (open) b.addGeometry(PRIM.box, M(x + s.nx * 0.6, y + 3.2, z + s.nz * 0.6, Math.min(3, s.L / n), 0.08, 1.2, -s.a, 0.2), ['#e15554', '#3bb273', '#4d9de0', '#f2c14e'][Math.floor(R() * 4)]);
        b.addGeometry(PRIM.box, M(x, y + 5.1, z, Math.min(2.2, s.L / n - 0.8), 1.3, 0.08, -s.a), '#3b4650');
        for (let r = -2; r <= 2; r++) b.addGeometry(PRIM.box, M(x + ux * r * 0.4, y + 5.1, z + uz * r * 0.4, 0.04, 1.3, 0.12, -s.a), '#55595d');
      }
      // manchas de humedad y la franja de la pintura vieja
      b.addGeometry(PRIM.box, M((s.x1 + s.x2) / 2 + s.nx * 0.05, y + 3.4, (s.z1 + s.z2) / 2 + s.nz * 0.05, s.L, 0.5, 0.06, -s.a), '#8fb0a1');
      b.addGeometry(PRIM.box, M((s.x1 + s.x2) / 2 + s.nx * 0.06, y + 0.25, (s.z1 + s.z2) / 2 + s.nz * 0.06, s.L, 0.5, 0.06, -s.a), '#9c9384');
    }
    // el techo de zinc viejo, con planchas oxidadas
    this.deck(b, p, y + H, ['#a3a7a8', '#8e9293'], { step: 2.2, cell: 7, rust: 0.22, seed: 41 + i });
    // el letrero desteñido en el lado de la calle
    if (i === 0) {
      const F = sideToward(p, Ce.f[0], Ce.f[1]);
      if (F) { const mx = (F.x1 + F.x2) / 2 + F.nx * 0.12, mz = (F.z1 + F.z2) / 2 + F.nz * 0.12; this.signAt(g, 'MERCADO MUNICIPAL CÉSAR YÁNEZ', Math.min(F.L * 0.8, 14), 1.1, { bg: '#b9b39f', fg: '#5c5a52', sub: 'DURÁN' }, mx, y + 6.4, mz, F.nx, F.nz); }
    }
    return this.pack(g, b, gl);
  }

  // ---------- el Mercado Las Manuelas: dos pisos, vidrio, techo metálico y entrada ----------
  manuelas(Ma) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    const p = shrink(Ma.p, 0.8), y = minH(p) - 0.2, H = 10;
    addPrism(b, this.h.ccw(p), y, y + H, '#f4f1ea', '#c7ccd1', { windows: false });
    for (const s of sides(p)) {
      if (s.L < 3) continue;
      const mx = (s.x1 + s.x2) / 2, mz = (s.z1 + s.z2) / 2;
      // zócalo, franja de vidrio de cada piso, aleros y la franja de color
      b.addGeometry(PRIM.box, M(mx + s.nx * 0.08, y + 0.4, mz + s.nz * 0.08, s.L, 0.8, 0.1, -s.a), '#8d8b86');
      for (const [yy, hh] of [[1.2, 2.6], [5.8, 2.6]]) b.addGeometry(PRIM.box, M(mx + s.nx * 0.08, y + yy + hh / 2, mz + s.nz * 0.08, s.L - 1.2, hh, 0.1, -s.a), '#5f8aa6');
      b.addGeometry(PRIM.box, M(mx + s.nx * 0.8, y + 4.4, mz + s.nz * 0.8, s.L, 0.25, 1.7, -s.a), '#e7e3da');
      b.addGeometry(PRIM.box, M(mx + s.nx * 0.12, y + 9.2, mz + s.nz * 0.12, s.L + 0.2, 0.9, 0.2, -s.a), '#2a8f8a');
      const ux = Math.cos(s.a), uz = Math.sin(s.a);
      for (let u = 2; u < s.L - 1; u += 4) b.addGeometry(PRIM.box, M(s.x1 + ux * u + s.nx * 0.14, y + 4.4, s.z1 + uz * u + s.nz * 0.14, 0.14, 8.6, 0.14, -s.a), '#e7e3da');
    }
    // el techo metálico de dos aguas sobre la azotea, y los equipos del aire acondicionado
    const f = this.deck(b, p, y + H, ['#c3ccd2', '#b8c2c9'], { step: 2.4, cell: 10, sky: 8, seed: 53 });
    for (const s of [-1, 1]) for (let k = -2; k <= 2; k += 2) { const [x, z] = f.F(k * f.L * 0.15, s * f.D * 0.42); b.addGeometry(PRIM.box, M(x, y + H + 0.5, z, 2, 1, 1.4, -f.a), '#d5d8da'); }
    // la entrada principal hacia la calle con el letrero
    const F = sideToward(p, Ma.f[0], Ma.f[1]);
    if (F) {
      const mx = (F.x1 + F.x2) / 2, mz = (F.z1 + F.z2) / 2;
      b.addGeometry(PRIM.box, M(mx + F.nx * 2.2, y + 5.2, mz + F.nz * 2.2, Math.min(F.L * 0.4, 12), 0.4, 4.4, -F.a), '#2a8f8a');
      for (const s of [-1, 1]) { const u = s * Math.min(F.L * 0.2, 6) * 0.9; b.addGeometry(PRIM.box, M(mx + Math.cos(F.a) * u + F.nx * 4, y + 2.6, mz + Math.sin(F.a) * u + F.nz * 4, 0.4, 5.2, 0.4, -F.a), '#e7e3da'); }
      this.signAt(g, 'MERCADO MUNICIPAL LAS MANUELAS', Math.min(F.L * 0.85, 22), 1.4, { bg: '#2a8f8a', fg: '#ffffff', sub: 'DURÁN' }, mx + F.nx * 0.25, y + 9.2, mz + F.nz * 0.25, F.nx, F.nz);
      for (let k = -2; k <= 2; k++) gl.addGeometry(PRIM.sphere, M(mx + Math.cos(F.a) * k * 2.4 + F.nx * 3.6, y + 4.9, mz + Math.sin(F.a) * k * 2.4 + F.nz * 3.6, 0.4, 0.2, 0.4), '#fff1c8');
    }
    return this.pack(g, b, gl);
  }

  // ---------- el malecón: piso, baranda del lado del río, faroles, bancas, palmeras y Eloy Alfaro ----------
  malecon(Mc, alfaro) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), low = this.north.lowSpec, w = this.w;
    const y0 = (x, z) => heightAt(x, z);
    addFlatPolygon(b, Mc.p, 0.05, '#d9cfbb', y0);
    const rv = Mc.river, R = rng(523);
    for (const s of sides(Mc.p)) {
      const ux = Math.cos(s.a), uz = Math.sin(s.a);
      // del lado del río: el lado mira al río, o afuera hay agua
      const mx = (s.x1 + s.x2) / 2, mz = (s.z1 + s.z2) / 2;
      const river = (w.inWater && (w.inWater(mx + s.nx * 6, mz + s.nz * 6) || w.inWater(mx + s.nx * 12, mz + s.nz * 12))) || s.nx * rv[0] + s.nz * rv[1] > 0.6;
      if (!river) continue;
      const n = Math.max(1, Math.round(s.L / 2.5));
      for (let k = 0; k <= n; k++) { const t = (s.L * k) / n, x = s.x1 + ux * t - s.nx * 0.3, z = s.z1 + uz * t - s.nz * 0.3; b.addGeometry(PRIM.box, M(x, y0(x, z) + 0.55, z, 0.1, 1.1, 0.1, -s.a), '#e8eef0'); }
      for (const yy of [0.5, 1.1]) b.addGeometry(PRIM.box, M(mx - s.nx * 0.3, y0(mx, mz) + yy, mz - s.nz * 0.3, s.L, 0.08, 0.08, -s.a), '#e8eef0');
      for (let t = 6; t < s.L - 2; t += 16) {
        const x = s.x1 + ux * t - s.nx * 1.6, z = s.z1 + uz * t - s.nz * 1.6;
        lamp(b, gl, x, y0(x, z), z, 5);
        const bx = s.x1 + ux * (t + 8) - s.nx * 2.2, bz = s.z1 + uz * (t + 8) - s.nz * 2.2;
        if (t + 8 < s.L - 2 && pointIn(bx, bz, Mc.p)) bench(b, bx, y0(bx, bz), bz, s.a);
        const px = s.x1 + ux * (t + 4) - s.nx * 4.5, pz = s.z1 + uz * (t + 4) - s.nz * 4.5;
        if (!low && pointIn(px, pz, Mc.p) && (!alfaro || Math.hypot(px - alfaro.x, pz - alfaro.z) > 7)) palm(b, px, y0(px, pz), pz, 0.85 + R() * 0.2);
      }
    }
    if (alfaro) this.alfaro(b, gl, g, alfaro);
    // el letrero del malecón
    const [cx, cz] = Mc.c;
    this.signAt(g, 'MALECÓN DE DURÁN', 5.2, 0.9, { bg: '#1f6fb3', fg: '#ffffff' }, cx - rv[0] * 2, y0(cx, cz) + 2.4, cz - rv[1] * 2, -rv[0], -rv[1]);
    b.addGeometry(PRIM.box, M(cx - rv[0] * 2.1, y0(cx, cz) + 1.2, cz - rv[1] * 2.1, 0.3, 2.4, 0.3), '#3a3a3a');
    return this.pack(g, b, gl);
  }

  // Eloy Alfaro de pie sobre su pedestal (diseño propio), mirando al río
  alfaro(b, gl, g, A) {
    const y = heightAt(A.x, A.z) - 0.1, a = Math.atan2(A.face[1], A.face[0]);
    b.addGeometry(PRIM.cyl12, M(A.x, y + 0.2, A.z, 7, 0.4, 7), '#c7bfae');
    b.addGeometry(PRIM.box, M(A.x, y + 0.9, A.z, 3.2, 1.0, 3.2, -a), '#d9d2c3');
    b.addGeometry(PRIM.box, M(A.x, y + 2.6, A.z, 2.2, 2.6, 2.2, -a), '#e4ddcd');
    b.addGeometry(PRIM.box, M(A.x, y + 4.0, A.z, 2.6, 0.3, 2.6, -a), '#cfc8b8');
    // la figura en bronce: levita larga, la mano en alto con el sombrero y la barba blanca
    figure(b, A.x, y + 4.15, A.z, a, 1.45, '#6b5433', '#7d6440');
    const fx = Math.cos(a), fz = Math.sin(a), tx = -fz, tz = fx;
    b.addGeometry(PRIM.box, M(A.x - fx * 0.05, y + 5.0, A.z - fz * 0.05, 0.55, 1.7, 0.95, -a), '#5e4a2d');
    b.addGeometry(PRIM.sphere, M(A.x + fx * 0.22, y + 6.55, A.z + fz * 0.22, 0.4, 0.5, 0.42), '#e8e3d6');
    b.addGeometry(PRIM.box, M(A.x + tx * 0.75, y + 7.0, A.z + tz * 0.75, 0.2, 1.1, 0.2, -a, 0, 0.3), '#6b5433');
    b.addGeometry(PRIM.cyl12, M(A.x + tx * 0.95, y + 7.65, A.z + tz * 0.95, 0.75, 0.12, 0.75), '#4a3a22');
    b.addGeometry(PRIM.cyl12, M(A.x + tx * 0.95, y + 7.85, A.z + tz * 0.95, 0.42, 0.35, 0.42), '#4a3a22');
    this.signAt(g, 'ELOY ALFARO', 1.9, 0.5, { bg: '#7a6a4a', fg: '#f3ead2', sub: '1842 · 1912' }, A.x + fx * 1.12, y + 2.8, A.z + fz * 1.12, fx, fz);
    for (let k = 0; k < 4; k++) { const t = (k / 4) * TAU + 0.4; gl.addGeometry(PRIM.sphere, M(A.x + Math.cos(t) * 2.8, y + 0.55, A.z + Math.sin(t) * 2.8, 0.4, 0.25, 0.4), '#fff2c8'); }
  }

  // ---------- el letrero «Yo ♥ Durán» ----------
  yo(Y) {
    const g = new THREE.Group(), b = new Builder();
    const y = heightAt(Y.x, Y.z) - 0.1, a = Math.atan2(Y.face[1], Y.face[0]) + Math.PI / 2;
    b.addGeometry(PRIM.box, M(Y.x, y + 0.25, Y.z, 8, 0.5, 1.6, -a), '#b7b0a2');
    const letters = [['Y', '#e63946'], ['O', '#f4a261'], ['♥', '#e5383b'], ['D', '#2a9d8f'], ['U', '#1d70b8'], ['R', '#f2c14e'], ['Á', '#8e44ad'], ['N', '#3bb273']];
    letters.forEach(([t, col], k) => {
      const u = -3.15 + k * 0.9, x = Y.x + Math.cos(a) * u, z = Y.z + Math.sin(a) * u;
      b.addGeometry(PRIM.box, M(x, y + 1.5, z, 0.8, 2, 0.6, -a), col);
      for (const s of [1, -1]) this.signAt(g, t, 0.7, 1.4, { bg: col, fg: '#ffffff' }, x + Y.face[0] * s * 0.31, y + 1.5, z + Y.face[1] * s * 0.31, Y.face[0] * s, Y.face[1] * s);
    });
    return this.pack(g, b, null);
  }

  // ---------- el parque de Primavera II: sendero largo, bancas, faroles, juegos, máquinas y una glorieta ----------
  parque(K) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), low = this.north.lowSpec;
    const f = frame(K.p), R = rng(733), y0 = (x, z) => heightAt(x, z);
    addFlatPolygon(b, K.p, 0.05, '#73a857', y0);
    const IN = (u, v, m = 1.5) => { const [x, z] = f.F(u, v); return pointIn(x, z, K.p) && [[m, 0], [-m, 0], [0, m], [0, -m]].every(([du, dv]) => pointIn(...f.F(u + du, v + dv), K.p)); };
    // el sendero largo por el medio y uno de vuelta alrededor
    const n = Math.max(2, Math.round(f.L / 5));
    for (let k = 0; k < n; k++) {
      const u = -f.L / 2 + 2 + ((f.L - 4) * (k + 0.5)) / n;
      for (const v of [0, f.D * 0.3, -f.D * 0.3]) {
        if (!IN(u, v, 1)) continue;
        const [x, z] = f.F(u, v);
        obx(b, x, y0(x, z) + 0.03, z, (f.L - 4) / n + 0.05, 0.06, v ? 1.6 : 2.6, f.a, '#d8cdb4');
      }
      if (k % 2 === 0) for (const v of [f.D * 0.15, -f.D * 0.15]) if (IN(u, v)) { const [x, z] = f.F(u, v); bench(b, x, y0(x, z), z, f.a); }
      if (k % 3 === 0 && IN(u, f.D * 0.07, 0.5)) { const [x, z] = f.F(u, f.D * 0.07); lamp(b, gl, x, y0(x, z), z); }
      for (const v of [f.D * 0.42, -f.D * 0.42]) if (IN(u, v, 1) && R() < 0.75) { const [x, z] = f.F(u, v); if (R() < 0.4) palm(b, x, y0(x, z), z, 0.8 + R() * 0.2); else tree(b, x, y0(x, z), z, 0.9 + R() * 0.3, R() < 0.5 ? '#4f8a3f' : '#5d9a44'); }
    }
    // árboles sueltos por el resto del parque, lejos de los senderos y del centro de los extremos
    {
      const n = low ? 10 : 24;
      for (let k = 0, tries = 0; k < n && tries < 300; tries++) {
        const u = (R() - 0.5) * f.L, v = (R() - 0.5) * f.D;
        if ([0, f.D * 0.3, -f.D * 0.3].some((q) => Math.abs(v - q) < 2.6) || !IN(u, v, 2.5)) continue;
        if (Math.hypot(u + f.L * 0.3, v + f.D * 0.15) < 7 || Math.hypot(u - f.L * 0.3, v) < 7) continue;
        const [x, z] = f.F(u, v); k++;
        if (R() < 0.3) palm(b, x, y0(x, z), z, 0.8 + R() * 0.2); else tree(b, x, y0(x, z), z, 0.8 + R() * 0.4, ['#4f8a3f', '#5d9a44', '#3f7a35'][Math.floor(R() * 3)]);
      }
    }
    // los juegos: columpios y tobogán en un extremo, sobre piso de caucho
    const ju = -f.L * 0.3;
    if (IN(ju, -f.D * 0.15, 4)) {
      const [x, z] = f.F(ju, -f.D * 0.15), y = y0(x, z);
      b.addGeometry(PRIM.box, M(x, y + 0.06, z, 9, 0.08, 7, -f.a), '#c9573f');
      for (const s of [-1, 1]) { const [px, pz] = f.F(ju + s * 2.5, -f.D * 0.15 - 1.5); b.addGeometry(PRIM.box, M(px, y + 1.4, pz, 0.12, 2.8, 0.12, -f.a, 0.2), '#f2c14e'); b.addGeometry(PRIM.box, M(px, y + 1.4, pz, 0.12, 2.8, 0.12, -f.a, -0.2), '#f2c14e'); }
      { const [px, pz] = f.F(ju, -f.D * 0.15 - 1.5); b.addGeometry(PRIM.box, M(px, y + 2.8, pz, 5.2, 0.12, 0.12, -f.a), '#f2c14e'); for (const s of [-1, 1]) b.addGeometry(PRIM.box, M(px + Math.cos(f.a) * s * 1.1, y + 0.6, pz + Math.sin(f.a) * s * 1.1, 0.5, 0.06, 0.25, -f.a), '#1d70b8'); }
      { const [px, pz] = f.F(ju, -f.D * 0.15 + 1.8); b.addGeometry(PRIM.box, M(px, y + 1.1, pz, 1.4, 2.2, 1.4, -f.a), '#3bb273'); const [sx, sz] = f.F(ju + 1.9, -f.D * 0.15 + 1.8); b.addGeometry(PRIM.box, M(sx, y + 1.1, sz, 3, 0.1, 0.9, -f.a, 0, -0.6), '#e63946'); }
    }
    // las máquinas de ejercicio y la glorieta en el otro extremo
    const mu = f.L * 0.3;
    if (!low && IN(mu, f.D * 0.15, 3)) for (let k = 0; k < 3; k++) {
      const [x, z] = f.F(mu - 2 + k * 2, f.D * 0.15), y = y0(x, z);
      b.addGeometry(PRIM.box, M(x, y + 0.9, z, 0.14, 1.8, 0.14, -f.a), '#1d70b8');
      b.addGeometry(PRIM.box, M(x, y + 1.6, z, 1.2, 0.1, 0.1, -f.a), '#f2c14e');
    }
    if (IN(mu, -f.D * 0.15, 3)) {
      const [x, z] = f.F(mu, -f.D * 0.15), y = y0(x, z);
      b.addGeometry(PRIM.cyl12, M(x, y + 0.15, z, 5.6, 0.3, 5.6), '#cfc8b8');
      for (let k = 0; k < 6; k++) { const t = (k / 6) * TAU; b.addGeometry(PRIM.cyl6, M(x + Math.cos(t) * 2.4, y + 1.6, z + Math.sin(t) * 2.4, 0.18, 2.9, 0.18), '#f7f3ea'); }
      b.addGeometry(PRIM.cone8, M(x, y + 3.6, z, 6.4, 1.4, 6.4), '#b5452f');
    }
    // el letrero en la entrada
    { const [x, z] = f.F(-f.L / 2 + 3, 0); const y = y0(x, z); b.addGeometry(PRIM.box, M(x, y + 0.6, z, 3.6, 1.2, 0.3, -f.a + Math.PI / 2), '#a39d92'); this.signAt(g, 'PARQUE PRIMAVERA II', 3.4, 0.7, { bg: '#2f6b4f', fg: '#ffffff' }, x - f.tx * 0.17, y + 0.75, z - f.tz * 0.17, -f.tx, -f.tz); }
    return this.pack(g, b, gl);
  }

  // ---------- la Unidad Educativa Isla Santay: dos pisos de aulas, patio, asta y cerramiento ----------
  isla(I) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    const ux = Math.cos(I.a), uz = Math.sin(I.a), fx = I.f[0], fz = I.f[1];
    const F = (u, v) => [I.c[0] + ux * u + fx * v, I.c[1] + uz * u + fz * v];
    const y = minH(this.rect(I.c[0], I.c[1], I.L, I.D, I.a)) - 0.2, L = I.L, D = I.D;
    const box = (u, v, yy, l, h, w, col) => { const [x, z] = F(u, v); b.addGeometry(PRIM.box, M(x, yy + h / 2, z, l, h, w, -I.a), col); };
    // el patio de cemento y el cerramiento de bloque con reja; la puerta al frente
    box(0, 0, y, L - 0.4, 0.12, D - 0.4, '#c2bdb2');
    for (const s of [-1, 1]) { box(0, s * (D / 2 - 0.15), y, L, 1, 0.25, '#e9e4d6'); box(s * (L / 2 - 0.15), 0, y, 0.25, 1, D, '#e9e4d6'); }
    for (let u = -L / 2 + 1; u < L / 2; u += 1.2) if (Math.abs(u) > 2.4) box(u, D / 2 - 0.15, y + 1, 0.06, 1.3, 0.06, '#2f5d7c');
    box(0, D / 2 - 0.15, y + 2.2, L, 0.08, 0.08, '#2f5d7c');
    // el bloque de aulas al fondo: dos pisos con su corredor y baranda
    const bv = -D / 2 + 4.5, BL = L - 4;
    box(0, bv, y, BL, 7, 6, '#f2efe6');
    box(0, bv + 3.4, y + 3.3, BL, 0.25, 1.6, '#d8d3c6');
    box(0, bv + 4.15, y + 3.55, BL, 0.9, 0.1, '#1d70b8');
    box(0, bv, y + 7, BL + 0.6, 0.3, 7.2, '#2f5d7c');
    for (let u = -BL / 2 + 2; u < BL / 2 - 1; u += 4) for (const yy of [1.2, 4.5]) { box(u, bv + 3.06, y + yy, 1.8, 1.3, 0.06, '#33424d'); box(u + 1.4, bv + 3.06, y + yy - 0.3, 0.9, 2.1, 0.06, '#5b3a24'); }
    for (let u = -BL / 2 + 0.3; u <= BL / 2; u += 4) box(u, bv + 4.1, y, 0.25, 7, 0.25, '#e8e1d0');
    // la cancha pintada y el asta con la bandera
    { const [x, z] = F(2, D * 0.18); b.addGeometry(PRIM.box, M(x, y + 0.14, z, 14, 0.02, 7, -I.a), '#3b8f6a'); }
    { const [x, z] = F(-L / 2 + 3, D / 2 - 2.5); flag(b, x, y, z, 8, fx, fz, 'ec'); }
    { const [x, z] = F(0, bv + 3.2); this.signAt(g, 'UNIDAD EDUCATIVA ISLA SANTAY', Math.min(BL * 0.7, 12), 0.9, { bg: '#1d70b8', fg: '#ffffff', sub: 'FISCAL · DURÁN' }, x, y + 7.6, z, fx, fz); }
    { const [x, z] = F(0, D / 2 + 0.05); this.signAt(g, 'U.E. ISLA SANTAY', 3.4, 0.6, { bg: '#ffffff', fg: '#1d70b8' }, x, y + 2.8, z, fx, fz); }
    for (const s of [-1, 1]) { const [x, z] = F(s * 2.6, D / 2); b.addGeometry(PRIM.box, M(x, y + 1.5, z, 0.5, 3, 0.5, -I.a), '#e9e4d6'); gl.addGeometry(PRIM.sphere, M(x, y + 3.2, z, 0.4, 0.4, 0.4), '#fff1c8'); }
    return this.pack(g, b, gl);
  }

  // ---------- la Aerovía: el parque Malecón Dr. Roberto Gilbert, la boletería, el vagón y el puente a Santay ----------
  aeroparque(A, st, santay) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), low = this.north.lowSpec, w = this.w, S = this.S;
    const y0 = (x, z) => heightAt(x, z), R = rng(977);
    addFlatPolygon(b, A.p, 0.05, '#d9cfbb', y0);
    const f = frame(A.p);
    // jardineras con palmeras y bancas a lo largo del parque, faroles y la baranda donde da al río
    for (let u = -f.L / 2 + 6; u < f.L / 2 - 4; u += 12) for (const s of [-1, 1]) {
      const v = s * f.D * 0.28, [x, z] = f.F(u, v);
      if (!pointIn(x, z, A.p) || (S.bagon && Math.hypot(x - S.bagon.x, z - S.bagon.z) < 8)) continue;
      b.addGeometry(PRIM.cyl12, M(x, y0(x, z) + 0.25, z, 2.4, 0.5, 2.4), '#bdb6a8');
      if (!low || s > 0) palm(b, x, y0(x, z) + 0.4, z, 0.8 + R() * 0.2);
      const [bx, bz] = f.F(u + 5, v * 0.6);
      if (pointIn(bx, bz, A.p)) bench(b, bx, y0(bx, bz), bz, f.a);
      if (s > 0) { const [lx, lz] = f.F(u + 6, 0); if (pointIn(lx, lz, A.p)) lamp(b, gl, lx, y0(lx, lz), lz, 5); }
    }
    for (const s of sides(A.p)) {
      const mx = (s.x1 + s.x2) / 2, mz = (s.z1 + s.z2) / 2;
      if (!(w.inWater && (w.inWater(mx + s.nx * 6, mz + s.nz * 6) || w.inWater(mx + s.nx * 12, mz + s.nz * 12)))) continue;
      for (const yy of [0.5, 1.1]) b.addGeometry(PRIM.box, M(mx - s.nx * 0.3, y0(mx, mz) + yy, mz - s.nz * 0.3, s.L, 0.08, 0.08, -s.a), '#e8eef0');
      const n = Math.max(1, Math.round(s.L / 2.5)), ux = Math.cos(s.a), uz = Math.sin(s.a);
      for (let k = 0; k <= n; k++) { const t = (s.L * k) / n, x = s.x1 + ux * t - s.nx * 0.3, z = s.z1 + uz * t - s.nz * 0.3; b.addGeometry(PRIM.box, M(x, y0(x, z) + 0.55, z, 0.1, 1.1, 0.1, -s.a), '#e8eef0'); }
    }
    // la boletería y la escalera bajo la estación (la estación elevada la dibuja la Aerovía)
    if (st) {
      const dx = A.c[0] - st.x, dz = A.c[1] - st.z, l = Math.hypot(dx, dz) || 1, nx = dx / l, nz = dz / l, a = Math.atan2(nz, nx);
      const hx = st.x + nx * 9, hz = st.z + nz * 9, y = y0(hx, hz) - 0.1;
      b.addGeometry(PRIM.box, M(hx, y + 1.8, hz, 6, 3.6, 9, -a), '#f0f2f3');
      b.addGeometry(PRIM.box, M(hx + nx * 3.02, y + 1.6, hz + nz * 3.02, 0.06, 2.4, 7, -a), '#5f8aa6');
      b.addGeometry(PRIM.box, M(hx, y + 3.75, hz, 6.6, 0.3, 9.6, -a), '#2c7fb8');
      this.signAt(g, 'AEROVÍA · ESTACIÓN DURÁN', 6.4, 0.8, { bg: '#2c7fb8', fg: '#ffffff' }, hx + nx * 3.4, y + 4.4, hz + nz * 3.4, nx, nz);
      // la escalera que sube a la estación
      for (let k = 0; k < 14; k++) { const x = st.x + nx * 4 - nz * 4.5 + nx * k * 0.0, z = st.z + nz * 4 + nx * 4.5; b.addGeometry(PRIM.box, M(x + nz * 0 - nz * 0 + (-nz) * 0 + nx * (k * 0.0), y + 0.4 + k * 0.75, z + 0, 1.8, 0.3, 1.6, -a), '#c7ccd1'); }
    }
    // el vagón de carga, de recuerdo, sobre su tramo de vía
    if (S.bagon) {
      const B = S.bagon, ux = Math.cos(B.a), uz = Math.sin(B.a), y = y0(B.x, B.z) - 0.05;
      b.addGeometry(PRIM.box, M(B.x, y + 0.2, B.z, 13, 0.4, 3.2, -B.a), '#9c9384');
      for (const s of [-1, 1]) b.addGeometry(PRIM.box, M(B.x - uz * s * 0.53, y + 0.47, B.z + ux * s * 0.53, 13, 0.14, 0.08, -B.a), '#5d5953');
      for (let t = -6; t <= 6; t += 0.9) b.addGeometry(PRIM.box, M(B.x + ux * t, y + 0.42, B.z + uz * t, 0.24, 0.08, 2, -B.a), '#5a4636');
      for (const s of [-1, 1]) for (const t of [-3.4, -2.4, 2.4, 3.4]) b.addGeometry(PRIM.cyl12, M(B.x + ux * t - uz * s * 0.6, y + 0.95, B.z + uz * t + ux * s * 0.6, 0.85, 0.14, 0.85, -B.a), '#2b2b2b');
      b.addGeometry(PRIM.box, M(B.x, y + 1.35, B.z, 10.6, 0.3, 2.7, -B.a), '#2b2b2b');
      b.addGeometry(PRIM.box, M(B.x, y + 2.75, B.z, 10, 2.5, 2.7, -B.a), '#8a3b2a');
      for (let t = -4.5; t <= 4.6; t += 0.75) for (const s of [-1, 1]) b.addGeometry(PRIM.box, M(B.x + ux * t - uz * s * 1.36, y + 2.75, B.z + uz * t + ux * s * 1.36, 0.06, 2.5, 0.04, -B.a), '#6f2d20');
      for (const s of [-1, 1]) b.addGeometry(PRIM.box, M(B.x - uz * s * 1.38, y + 2.6, B.z + ux * s * 1.38, 2, 1.9, 0.05, -B.a), '#5e2419');
      b.addGeometry(PRIM.cyl12, M(B.x, y + 4.0, B.z, 2.8, 10.2, 0.8, -B.a, 0, Math.PI / 2), '#4d4f52');
      this.signAt(g, 'VAGÓN DEL FERROCARRIL', 3.2, 0.55, { bg: '#2f3a44', fg: '#f4efe3', sub: 'DURÁN' }, B.x - uz * 1.45 + ux * 3, y + 3.3, B.z + ux * 1.45 + uz * 3, -uz, ux);
    }
    // la salida del puente peatonal a la Isla Santay: un arco con el letrero
    if (santay) {
      const [x, z] = santay, y = y0(x, z), dx = x - A.c[0], dz = z - A.c[1], l = Math.hypot(dx, dz) || 1, nx = dx / l, nz = dz / l, a = Math.atan2(nx, -nz);
      for (const s of [-1, 1]) b.addGeometry(PRIM.box, M(x - nz * s * 2.6, y + 2, z + nx * s * 2.6, 0.4, 4, 0.4, -a), '#7a5534');
      b.addGeometry(PRIM.box, M(x, y + 4.1, z, 5.8, 0.6, 0.5, -a), '#7a5534');
      this.signAt(g, 'PUENTE A LA ISLA SANTAY', 5, 0.6, { bg: '#2f6b4f', fg: '#ffffff' }, x - nx * 0.3, y + 4.1, z - nz * 0.3, -nx, -nz);
    }
    return this.pack(g, b, gl);
  }
}
