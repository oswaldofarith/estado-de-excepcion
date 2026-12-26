// Despeja las calles: ninguna casa del mapa queda metida en la calzada de una calle manejable ni en su vereda.
// OpenStreetMap dibuja las casas de los barrios apretadas contra callejones que en el juego miden 8 m de ancho, y
// algunas vías de servicio pasan por dentro de locales y galpones. Aquí, con los cuadros ya armados:
//  - a la casa que se mete en la calzada se le recorta ese pedazo (la pared queda al borde de la calzada);
//  - la casa que queda casi toda dentro de la calle se quita;
//  - la vía de servicio que atraviesa un edificio se corta en la pared (queda como entrada de garaje), y si lo que
//    atraviesa es un pabellón de relleno de un colegio, se quita el pabellón;
//  - los árboles sueltos del mapa que caen en la calzada se quitan.
// No toca los edificios con modelo propio por nombre, los techos sueltos, los túneles ni los pasos elevados.
// Lo llama pipeline/build-chunks.mjs antes de escribir las regiones. Suelto, corrige los datos ya escritos:
//   node pipeline/despejar-calles.mjs            (public/data/regions y manifest.json)
//   node pipeline/despejar-calles.mjs --ver      (solo cuenta, no escribe)
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DRIVE = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link', 'residential', 'unclassified', 'living_street', 'service', 'road']);
// edificios que el juego arma con un modelo propio a partir de su contorno (world.nameHooks): no se recortan
const FOOT = new Set(['pedestrian', 'footway', 'path', 'track', 'corridor']);
const INTERNAS = new Set(['residential', 'unclassified', 'living_street', 'road']);
const HOOKED = /^Palacio Municipal de Guayaquil$|^Yacht Club Naval$|antigua Gobernaci[oó]n|^La Previsora$|^Edificio El Tel[eé]grafo$|Santuario.*Alborada|Catedral Cat[oó]lica Metropolitana|El Sagrario|Palacio de Cristal|^Unipark$|Estadio Modelo|Coliseo Cerrado Voltaire|Aeropuerto Internacional Jos[eé] Joaqu[ií]n de Olmedo|^Policentro$|Abel Jim[eé]nez/i;
const VEREDA_CALLE = +(process.env.VEREDA ?? 1.7); // la vereda sobresale este tanto a cada lado de la calzada (world.js: cinta de r.w + 3.4)
const MIN_PEN = 0.3; // se corrige lo que se mete más que esto
const S = 25;
const r1 = (v) => Math.round(v * 10) / 10;
const key = (i, j) => i * 100003 + j;

function area(p) { let a = 0; for (let i = 0, n = p.length / 2; i < n; i++) { const j = (i + 1) % n; a += p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1]; } return a / 2; }
function pin(x, z, p) { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; } return c; }
function segCross(ax, az, bx, bz, cx, cz, dx, dz) {
  const d1 = (bx - ax) * (cz - az) - (bz - az) * (cx - ax), d2 = (bx - ax) * (dz - az) - (bz - az) * (dx - ax);
  const d3 = (dx - cx) * (az - cz) - (dz - cz) * (ax - cx), d4 = (dx - cx) * (bz - cz) - (dz - cz) * (bx - cx);
  return d1 * d2 < -1e-9 && d3 * d4 < -1e-9;
}
function simple(p) {
  const n = p.length / 2;
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    const i2 = (i + 1) % n, j2 = (j + 1) % n;
    if (segCross(p[i * 2], p[i * 2 + 1], p[i2 * 2], p[i2 * 2 + 1], p[j * 2], p[j * 2 + 1], p[j2 * 2], p[j2 * 2 + 1])) return false;
  }
  return true;
}
// quita puntos repetidos, puntas de ancho cero y puntos en línea recta
function tidy(pts) {
  let p = pts.slice();
  for (let pass = 0; pass < 12; pass++) {
    let changed = false;
    for (let i = 0; i < p.length && p.length > 3; i++) {
      const a = p[(i + p.length - 1) % p.length], b = p[i], c = p[(i + 1) % p.length];
      const abx = b[0] - a[0], abz = b[1] - a[1], bcx = c[0] - b[0], bcz = c[1] - b[1];
      const lab = Math.hypot(abx, abz), lbc = Math.hypot(bcx, bcz);
      if (lab < 0.12 || lbc < 0.12) { p.splice(i, 1); i--; changed = true; continue; }
      const acx = c[0] - a[0], acz = c[1] - a[1], lac = Math.hypot(acx, acz);
      // distancia de b a la recta a-c (o a 'a' si a y c coinciden): punto en línea o punta que va y vuelve
      const dist = lac < 0.12 ? 0 : Math.abs(abx * acz - abz * acx) / lac;
      const back = abx * bcx + abz * bcz < 0;
      if (dist < 0.09 && (!back || dist < 0.09)) { p.splice(i, 1); i--; changed = true; }
    }
    if (!changed) break;
  }
  return p;
}

// senderos: true = la misma limpieza contra los caminos peatonales (aceras sueltas, senderos, calles peatonales): solo
// recorta el borde de la casa que pisa el camino; no quita ninguna, no parte ni corta nada y deja como están los
// pasajes que atraviesan un edificio (los corredores de un centro comercial o de una terminal)
export function despejarCalles(chunks, { write = true, log = console.log, huellas = [], senderos = false } = {}) {
  const VEREDA = senderos ? 0 : VEREDA_CALLE, MARGIN = VEREDA + 0.1, TIPOS = senderos ? FOOT : DRIVE;
  const entries = chunks instanceof Map ? [...chunks.entries()] : Object.entries(chunks);
  // --- índice de tramos de calle manejable a nivel del suelo ---
  const segs = [], grid = new Map();
  const roadsAll = [];
  // cuántas veces aparece cada vértice (una punta que solo aparece una vez es una vía sin salida)
  const grado = new Map(), vk = (x, z) => Math.round(x * 10) * 1e7 + Math.round(z * 10);
  for (const [, c] of entries) for (const r of c.roads || []) {
    if (!TIPOS.has(r.t) || r.u || r.e) continue;
    for (let i = 0; i + 1 < r.p.length; i += 2) { const k = vk(r.p[i], r.p[i + 1]); grado.set(k, (grado.get(k) || 0) + 1); }
  }
  for (const [ck, c] of entries) for (const r of c.roads || []) {
    if (!TIPOS.has(r.t) || r.u || r.e) continue;
    const ri = roadsAll.push({ r, c, ck }) - 1;
    const hw = r.w / 2;
    for (let i = 0; i + 3 < r.p.length; i += 2) {
      const ax = r.p[i], az = r.p[i + 1], bx = r.p[i + 2], bz = r.p[i + 3], L = Math.hypot(bx - ax, bz - az);
      if (L < 0.05) continue;
      // fa, fb: la punta del tramo es el final de una vía sin salida (una entrada de garaje que llega a la pared)
      const si = segs.push({ ax, az, bx, bz, L, ux: (bx - ax) / L, uz: (bz - az) / L, hw, ri, svc: r.t === 'service', br: !!r.b, fa: i === 0 && grado.get(vk(ax, az)) === 1, fb: i + 4 === r.p.length && grado.get(vk(bx, bz)) === 1 }) - 1;
      const pad = hw + MARGIN + 0.5;
      for (let a = Math.floor((Math.min(ax, bx) - pad) / S); a <= Math.floor((Math.max(ax, bx) + pad) / S); a++) for (let b = Math.floor((Math.min(az, bz) - pad) / S); b <= Math.floor((Math.max(az, bz) + pad) / S); b++) {
        const k = key(a, b); let l = grid.get(k); if (!l) grid.set(k, (l = [])); l.push(si);
      }
    }
  }
  const near = (x0, z0, x1, z1) => {
    const out = new Set();
    for (let a = Math.floor(x0 / S); a <= Math.floor(x1 / S); a++) for (let b = Math.floor(z0 / S); b <= Math.floor(z1 / S); b++) { const l = grid.get(key(a, b)); if (l) for (const si of l) out.add(si); }
    return out;
  };
  // punto más cercano del tramo: distancia, t (0..L, sin recortar) y lado
  const rel = (s, x, z) => {
    const t = (x - s.ax) * s.ux + (z - s.az) * s.uz, tc = t < 0 ? 0 : t > s.L ? s.L : t;
    const qx = s.ax + s.ux * tc, qz = s.az + s.uz * tc;
    return { d: Math.hypot(x - qx, z - qz), t, tc, qx, qz, lat: (x - s.ax) * -s.uz + (z - s.az) * s.ux };
  };
  // hasta dónde llega la calle con su vereda: en la punta de una vía sin salida, solo la calzada (la entrada de un
  // garaje llega hasta la pared; no se le hace un hueco redondo a la pared para la vereda)
  const TOPE = Math.min(MARGIN, 0.5);
  const alcance = (s, e) => s.hw + ((e.t < 0 && s.fa) || (e.t > s.L && s.fb) ? TOPE : MARGIN);

  const st = { vistos: 0, recortados: 0, quitados: 0, viasCortadas: 0, pabellones: 0, arboles: 0, raros: 0, dejados: 0, barandas: 0, partidos: 0, atravesados: 0, lista: [] };
  const cuts = new Map(); // ri -> [polígono del edificio...]
  for (const [ck, c] of entries) {
    const keep = [];
    for (const b of c.buildings || []) {
      keep.push(b);
      if (b.r || !b.p || b.p.length < 6 || (b.n && HOOKED.test(b.n))) continue;
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (let i = 0; i < b.p.length; i += 2) { x0 = Math.min(x0, b.p[i]); x1 = Math.max(x1, b.p[i]); z0 = Math.min(z0, b.p[i + 1]); z1 = Math.max(z1, b.p[i + 1]); }
      const cand = [...near(x0 - 9, z0 - 9, x1 + 9, z1 + 9)].map((si) => segs[si]);
      if (!cand.length) continue;
      // calles que pasan por dentro (el centro de la calle dentro del edificio)
      const through = new Map(), thSeg = new Map();
      for (const s of cand) {
        if (s.ax < x0 - 1 && s.bx < x0 - 1 || s.ax > x1 + 1 && s.bx > x1 + 1 || s.az < z0 - 1 && s.bz < z0 - 1 || s.az > z1 + 1 && s.bz > z1 + 1) continue;
        const m = Math.max(1, Math.ceil(s.L));
        let inside = 0;
        for (let k = 0; k <= m; k++) if (pin(s.ax + (s.ux * s.L * k) / m, s.az + (s.uz * s.L * k) / m, b.p)) inside += s.L / m;
        if (inside > 0) {
          through.set(s.ri, (through.get(s.ri) || 0) + inside);
          const t = thSeg.get(s.ri);
          if (!t || inside > t.inside) thSeg.set(s.ri, { s, inside });
        }
      }
      const A0 = Math.abs(area(b.p));
      // calle de barrio que vive y termina dentro de un recinto con nombre (un cuartel dibujado como un solo edificio):
      // es una vía interna, se trata como las de servicio (se corta en la pared) en vez de partir el edificio
      const interna = (ri, len) => {
        const r = roadsAll[ri].r;
        // solo en recintos enormes (más de 10 hectáreas, como el cuartel de la Policía Judicial): una etapa de casas dibujada como un edificio sí se parte, para
        // que sus calles sigan abiertas; y una vía con datos de carga o de puente no se corta
        if (!b.n || b.g || !INTERNAS.has(r.t) || r.f || r.b || A0 < 100000) return false;
        let L = 0;
        for (let i = 0; i + 3 < r.p.length; i += 2) L += Math.hypot(r.p[i + 2] - r.p[i], r.p[i + 3] - r.p[i + 1]);
        // y termina adentro: una calle que entra y sale sigue siendo calle (ahí se parte el edificio)
        return len >= 0.4 * L && (pin(r.p[0], r.p[1], b.p) || pin(r.p[r.p.length - 2], r.p[r.p.length - 1], b.p));
      };
      // un camino peatonal que pasa por dentro es un pasaje: el edificio se queda como está
      if (senderos && [...through.values()].some((len) => len >= 1)) { st.atravesados++; continue; }
      // una calle (no de servicio) que lo parte en dos: se queda el pedazo más grande, del lado de la calle que le toca
      let P = b.p;
      for (const [ri, len] of through) {
        if (senderos || len < 3 || roadsAll[ri].r.t === 'service' || (b.g && b.k) || interna(ri, len)) continue;
        const { s } = thSeg.get(ri), H = s.hw + MARGIN;
        let best = null;
        for (const sd of [-1, 1]) {
          // recorte por el semiplano lat*sd >= H (Sutherland-Hodgman)
          const out = [], n = P.length / 2, lat = (x, z) => ((x - s.ax) * -s.uz + (z - s.az) * s.ux) * sd - H;
          for (let i = 0; i < n; i++) {
            const j = (i + 1) % n, ax = P[i * 2], az = P[i * 2 + 1], bx = P[j * 2], bz = P[j * 2 + 1], da = lat(ax, az), db = lat(bx, bz);
            if (da >= 0) out.push(ax, az);
            if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); out.push(ax + (bx - ax) * t, az + (bz - az) * t); }
          }
          const a = out.length >= 6 ? Math.abs(area(out)) : 0;
          if (!best || a > best.a) best = { a, out };
        }
        if (best.a > 0) { P = best.out; st.partidos++; }
      }
      // contorno con puntos cada metro
      let pts = [];
      const n = P.length / 2;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, ax = P[i * 2], az = P[i * 2 + 1], bx = P[j * 2], bz = P[j * 2 + 1];
        const m = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az)));
        for (let k = 0; k < m; k++) pts.push([ax + ((bx - ax) * k) / m, az + ((bz - az) * k) / m]);
      }
      // ¿cuánto se mete en la calzada?
      let worst = -Infinity;
      for (const q of pts) for (const s of cand) { const e = rel(s, q[0], q[1]), w = alcance(s, e) - 0.1 - e.d; if (w > worst) worst = w; }
      if (worst < MIN_PEN && !through.size) continue;
      st.vistos++;
      // vía de servicio que atraviesa: se corta la vía; si es un pabellón de relleno, se quita el pabellón
      const skip = new Set();
      let drop = false;
      for (const [ri, len] of through) {
        const R = roadsAll[ri];
        if (senderos || len < 3) continue;
        if (b.g && (b.k || R.r.t !== 'service')) { drop = true; st.pabellones++; break; }
        if (R.r.t !== 'service' && !interna(ri, len)) continue;
        if (R.r.f || R.r.b) { skip.add(ri); continue; }
        if (!cuts.has(ri)) cuts.set(ri, []);
        cuts.get(ri).push(b.p);
        skip.add(ri);
      }
      if (drop) { keep.pop(); continue; }
      const use = cand.filter((s) => !skip.has(s.ri));
      const pts0 = pts.map((q) => [q[0], q[1]]);
      const fueraDe = (x, z, tol) => use.every((s) => { const e = rel(s, x, z); return e.d >= alcance(s, e) - tol; });
      const outside = pts.filter((q) => fueraDe(q[0], q[1], 0.01));
      if (outside.length === pts.length && P === b.p) continue; // solo lo tocaba la vía que se corta
      // anclas (de qué lado de la calle queda la casa): el centro de lo de adentro que queda fuera de toda calle (una
      // manzana entera con calles por los cuatro lados tiene todo el contorno pegado a una vereda) y el centro de la
      // parte del contorno que queda fuera
      const paso = Math.max(1.5, Math.max(x1 - x0, z1 - z0) / 24), dentro = [];
      for (let x = x0 + paso / 2; x < x1; x += paso) for (let z = z0 + paso / 2; z < z1; z += paso) if (pin(x, z, P) && fueraDe(x, z, 0)) dentro.push([x, z]);
      const centro = (l) => { let cx = 0, cz = 0; for (const q of l) { cx += q[0]; cz += q[1]; } return [cx / l.length, cz / l.length]; };
      const anclas = [];
      if (dentro.length >= 3) anclas.push(centro(dentro));
      if (outside.length >= 3) anclas.push(centro(outside));
      // un local con nombre que no toca la calzada (una parada en el parterre, un quiosco en la vereda) no se quita
      const enVereda = () => b.n && pts0.every((q) => use.every((s) => rel(s, q[0], q[1]).d >= s.hw + 0.3));
      const quita = (por) => { if (senderos || enVereda()) { st.dejados++; return; } keep.pop(); st.quitados++; st.lista.push([ck, b.n || '', Math.round(A0), b.p[0], b.p[1], b.h, por]); };
      if (!anclas.length) { quita('fuera'); continue; }
      // cuánto se mete un contorno en una calle con su vereda, con puntos cada metro (un lado que cruza la calle cuenta)
      const metido = (f) => {
        let w = -Infinity;
        for (let i = 0, n = f.length / 2; i < n; i++) {
          const j = (i + 1) % n, ax = f[i * 2], az = f[i * 2 + 1], bx = f[j * 2], bz = f[j * 2 + 1], m = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az)));
          for (let k = 0; k < m; k++) { const x = ax + ((bx - ax) * k) / m, z = az + ((bz - az) * k) / m; for (const s of use) { const e = rel(s, x, z), v = alcance(s, e) - e.d; if (v > w) w = v; } }
        }
        return w;
      };
      // empuja cada punto metido al borde de la vereda: del lado del ancla, o (propio) del lado en que ya está el punto
      // (una rampa que rodea al edificio: el ancla queda del otro lado de algunos tramos)
      const empuja = ([cx, cz], propio) => {
        const qs = pts0.map((q) => [q[0], q[1]]);
        for (let pass = 0; pass < 6; pass++) {
          let moved = false;
          for (const q of qs) {
            let best = null, bp = 0.01;
            for (const s of use) { const e = rel(s, q[0], q[1]); const pen = alcance(s, e) - e.d; if (pen > bp) { bp = pen; best = [s, e]; } }
            if (!best) continue;
            const [s, e] = best, H = alcance(s, e);
            if (e.t < 0 || e.t > s.L) {
              // más allá de la punta del tramo: se aleja de la punta
              const dx = q[0] - e.qx, dz = q[1] - e.qz, d = Math.hypot(dx, dz);
              if (d > 0.05) { q[0] = e.qx + (dx / d) * H; q[1] = e.qz + (dz / d) * H; moved = true; continue; }
            }
            const side = propio && Math.abs(e.lat) > 0.3 ? Math.sign(e.lat) : ((cx - s.ax) * -s.uz + (cz - s.az) * s.ux) >= 0 ? 1 : -1;
            q[0] = e.qx + -s.uz * side * H; q[1] = e.qz + s.ux * side * H;
            moved = true;
          }
          if (!moved) break;
        }
        const flat = tidy(tidy(qs).map((q) => [r1(q[0]), r1(q[1])])).flat();
        const ok = flat.length >= 6 && simple(flat);
        return { flat, ok, A: flat.length >= 6 ? Math.abs(area(flat)) : 0, pen: ok ? metido(flat) : Infinity };
      };
      // lo que se mete ahora en las calles que cuentan (sin la vía que se corta en la pared): si ya está limpio, nada que hacer
      const peor = metido(P);
      if (peor < MIN_PEN + 0.1 && P === b.p) continue;
      const cands = [];
      for (const an of anclas) for (const propio of [false, true]) cands.push(empuja(an, propio));
      // el más grande de los que quedan limpios; si ninguno queda limpio, el que más mejora
      let best = cands.filter((q) => q.ok && q.pen <= 0.35).sort((p, q) => q.A - p.A)[0];
      if (!best) best = cands.filter((q) => q.ok && q.A >= 10 && q.pen < peor - 0.4).sort((p, q) => p.pen - q.pen || q.A - p.A)[0];
      if (!best) {
        // ninguna forma sirve: si es una casita chica (o lo que queda es nada) se quita; si no, se deja como estaba
        st.raros++;
        if (cands.every((q) => q.A < 10) || (worst > 1.5 + VEREDA && !senderos && !b.n && A0 < 300)) quita('raro ' + worst.toFixed(1)); else st.dejados++;
        continue;
      }
      if (best.A < 10 || (best.A < A0 * 0.3 && best.A < 40)) { quita('chico ' + Math.round(best.A)); continue; }
      b.p = best.flat;
      st.recortados++;
    }
    if (write) c.buildings = keep;
  }
  if (senderos) {
    log(`despejar senderos: ${st.vistos} edificios pisaban un camino peatonal · ${st.recortados} recortados, ${st.dejados} dejados como estaban, ${st.atravesados} con un pasaje por dentro (sin tocar)`);
    return st;
  }
  // --- lo mismo con las huellas de los edificios hechos a mano (los pabellones del Country Club): la vía de servicio
  // del mapa que pasa por debajo se corta en la pared ---
  for (const hp of huellas) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < hp.length; i += 2) { x0 = Math.min(x0, hp[i]); x1 = Math.max(x1, hp[i]); z0 = Math.min(z0, hp[i + 1]); z1 = Math.max(z1, hp[i + 1]); }
    const th = new Map();
    for (const si of near(x0 - 1, z0 - 1, x1 + 1, z1 + 1)) {
      const s = segs[si], m = Math.max(1, Math.ceil(s.L));
      if (!s.svc) continue;
      let inside = 0;
      for (let k = 0; k <= m; k++) if (pin(s.ax + (s.ux * s.L * k) / m, s.az + (s.uz * s.L * k) / m, hp)) inside += s.L / m;
      if (inside > 0) th.set(s.ri, (th.get(s.ri) || 0) + inside);
    }
    for (const [ri, len] of th) {
      const R = roadsAll[ri];
      if (len < 3 || R.r.f || R.r.b) continue;
      if (!cuts.has(ri)) cuts.set(ri, []);
      cuts.get(ri).push(hp);
    }
  }
  // --- vías de servicio cortadas en la pared del edificio que atraviesan ---
  for (const [ri, polys] of cuts) {
    const { r, c } = roadsAll[ri];
    const pieces = [], entre = new Set(); // entre: pedazos que quedaron entre dos paredes
    let cur = [], curCut = false;
    const inside = (x, z) => polys.some((p) => pin(x, z, p));
    for (let i = 0; i + 3 < r.p.length; i += 2) {
      const ax = r.p[i], az = r.p[i + 1], bx = r.p[i + 2], bz = r.p[i + 3], L = Math.hypot(bx - ax, bz - az);
      const m = Math.max(1, Math.ceil(L / 0.5));
      let prevIn = inside(ax, az);
      if (!prevIn && !cur.length) cur.push(ax, az);
      for (let k = 1; k <= m; k++) {
        const x = ax + ((bx - ax) * k) / m, z = az + ((bz - az) * k) / m, now = inside(x, z);
        if (now && !prevIn) { // entra: la vía termina un paso antes
          const xe = ax + ((bx - ax) * (k - 1)) / m, ze = az + ((bz - az) * (k - 1)) / m;
          if (cur.length && Math.hypot(xe - cur[cur.length - 2], ze - cur[cur.length - 1]) > 0.2) cur.push(r1(xe), r1(ze));
          if (cur.length >= 4) { pieces.push(cur); if (curCut) entre.add(cur); }
          cur = [];
        } else if (!now && prevIn) { cur = [r1(x), r1(z)]; curCut = true; } // sale: empieza otro pedazo
        prevIn = now;
      }
      if (!prevIn && cur.length) { if (Math.hypot(bx - cur[cur.length - 2], bz - cur[cur.length - 1]) > 0.05) cur.push(bx, bz); }
    }
    if (cur.length >= 4) pieces.push(cur);
    const len = (p) => { let l = 0; for (let i = 0; i + 3 < p.length; i += 2) l += Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]); return l; };
    // un pedacito suelto entre dos edificios (un parche de asfalto de pocos metros) no es una vía: se va
    const good = pieces.filter((p) => len(p) >= (entre.has(p) ? 20 : 4));
    st.viasCortadas++;
    if (!write) continue;
    const at = c.roads.indexOf(r);
    c.roads.splice(at, 1, ...good.map((p) => ({ ...r, p })));
  }
  // --- árboles sueltos del mapa dentro de la calzada ---
  for (const [, c] of entries) {
    if (!c.trees || !c.trees.length) continue;
    const t = [];
    for (let i = 0; i < c.trees.length; i += 2) {
      const x = c.trees[i], z = c.trees[i + 1];
      let bad = false;
      for (const si of near(x - 1, z - 1, x + 1, z + 1)) { const s = segs[si]; if (rel(s, x, z).d < s.hw - 0.2) { bad = true; break; } }
      if (bad) st.arboles++; else t.push(x, z);
    }
    if (write) c.trees = t;
  }
  // --- puentes pegados (dos calzadas, o la calzada y su vía de servicio): la baranda del lado que da a la otra
  // calzada sobra, quedaría en medio de los carriles. r.br: 1 = sin baranda a la izquierda, 2 = a la derecha ---
  for (const { r } of roadsAll) {
    if (!r.b) continue;
    let bits = 0;
    for (const sd of [-1, 1]) {
      let tot = 0, cov = 0;
      for (let i = 0; i + 3 < r.p.length; i += 2) {
        const ax = r.p[i], az = r.p[i + 1], bx = r.p[i + 2], bz = r.p[i + 3], L = Math.hypot(bx - ax, bz - az);
        if (L < 0.5) continue;
        const ux = (bx - ax) / L, uz = (bz - az) / L, off = r.w / 2 + 1.75, m = Math.max(1, Math.round(L / 5));
        for (let k = 0; k < m; k++) {
          const t = ((k + 0.5) / m) * L, x = ax + ux * t - uz * sd * off, z = az + uz * t + ux * sd * off;
          tot++;
          for (const si of near(x - 1, z - 1, x + 1, z + 1)) {
            const s = segs[si];
            if (!s.br || roadsAll[s.ri].r === r) continue;
            if (rel(s, x, z).d < s.hw + 1.5) { cov++; break; }
          }
        }
      }
      if (tot && cov / tot > 0.5) bits |= sd < 0 ? 1 : 2;
    }
    if (bits) st.barandas++;
    if (write) { if (bits) r.br = bits; else delete r.br; }
  }
  log(`despejar calles: ${st.vistos} edificios tocaban una calzada · ${st.recortados} recortados, ${st.quitados} quitados, ${st.partidos} partidos por una calle, ${st.pabellones} pabellones de relleno quitados, ${st.viasCortadas} vías de servicio cortadas en la pared, ${st.arboles} árboles fuera de la calzada, ${st.barandas} puentes pegados sin baranda al medio (${st.raros} de forma rara, ${st.dejados} dejados como estaban)`);
  return st;
}

// Las calles y después los caminos peatonales, hasta que ya no cambia nada: al correr una pared para sacarla de una
// vereda puede quedar tocando la de la calle del costado, y eso sale en la pasada siguiente
export function despejarTodo(chunks, { write = true, log = console.log, huellas = [] } = {}) {
  const lista = [];
  for (let i = 0; i < (write ? 5 : 1); i++) {
    const a = despejarCalles(chunks, { write, log, huellas }), b = despejarCalles(chunks, { write, log, senderos: true });
    lista.push(...a.lista);
    if (!(a.recortados + a.quitados + a.viasCortadas + a.partidos + a.pabellones + b.recortados)) break;
  }
  return lista;
}

// Aguas del mapa que ya son tierra: lagunas viejas de OpenStreetMap que hoy están rellenadas y lotizadas, con la
// cuadrícula de calles encima y ninguna como puente. Se marcan con x: 1 y el juego no las dibuja ni las trata como agua
// (no se quitan de la lista para no correr los índices de shore.json).
export function secarAguas(water, chunks, { log = console.log } = {}) {
  const entries = chunks instanceof Map ? [...chunks.values()] : Object.values(chunks);
  const boxes = water.map((w) => {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < w.p.length; i += 2) { x0 = Math.min(x0, w.p[i]); x1 = Math.max(x1, w.p[i]); z0 = Math.min(z0, w.p[i + 1]); z1 = Math.max(z1, w.p[i + 1]); }
    return { w, x0, z0, x1, z1, len: 0 };
  });
  for (const c of entries) for (const r of c.roads || []) {
    if (!DRIVE.has(r.t) || r.b || r.e || r.u) continue;
    for (let i = 0; i + 3 < r.p.length; i += 2) {
      const ax = r.p[i], az = r.p[i + 1], bx = r.p[i + 2], bz = r.p[i + 3], L = Math.hypot(bx - ax, bz - az), m = Math.max(1, Math.ceil(L / 3));
      for (let k = 0; k < m; k++) {
        const x = ax + ((bx - ax) * (k + 0.5)) / m, z = az + ((bz - az) * (k + 0.5)) / m;
        for (const b of boxes) if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1 && pin(x, z, b.w.p)) b.len += L / m;
      }
    }
  }
  let n = 0;
  for (const b of boxes) {
    const ha = Math.abs(area(b.w.p)) / 1e4;
    if (b.len > 500 && b.len / ha > 50) { b.w.x = 1; n++; } else delete b.w.x;
  }
  log(`aguas que ya son tierra (calles encima): ${n}`);
  return n;
}

// huellas de edificios hechos a mano que el mapa no trae como edificio (places.json)
export function huellasDeLugares(places) {
  const out = [], club = places && places.nuevosamb && places.nuevosamb.club;
  if (club && club.pabellones) for (const pb of club.pabellones) if (pb.p && pb.p.length >= 6) out.push(pb.p);
  return out;
}

// suelto: corrige public/data/regions/*.json y las cuentas de manifest.json
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const ver = process.argv.includes('--ver');
  const dir = new URL('../public/data/', import.meta.url);
  const files = readdirSync(new URL('./regions/', dir));
  const regs = new Map(), all = {}, before = new Map();
  for (const f of files) {
    const txt = readFileSync(new URL('./regions/' + f, dir), 'utf8');
    const reg = JSON.parse(txt);
    regs.set(f, reg); before.set(f, txt);
    Object.assign(all, reg);
  }
  const huellas = huellasDeLugares(JSON.parse(readFileSync(new URL('./places.json', dir), 'utf8')));
  const lista = despejarTodo(all, { write: !ver, huellas });
  // LISTA=archivo: deja la lista de los edificios quitados (cuadro, nombre, área, un punto, alto) para revisarla
  if (process.env.LISTA) writeFileSync(process.env.LISTA, JSON.stringify(lista));
  if (!ver) {
    let changed = 0;
    for (const [f, reg] of regs) { const s = JSON.stringify(reg); if (s !== before.get(f)) { writeFileSync(new URL('./regions/' + f, dir), s); changed++; } }
    const mf = new URL('./manifest.json', dir), man = JSON.parse(readFileSync(mf, 'utf8'));
    for (const [k, c] of Object.entries(all)) if (man.chunks[k]) man.chunks[k] = [c.buildings.length, c.roads.length];
    writeFileSync(mf, JSON.stringify(man));
    console.log(`regiones cambiadas: ${changed} de ${files.length}`);
    const wf = new URL('./water.json', dir), water = JSON.parse(readFileSync(wf, 'utf8'));
    secarAguas(water, all);
    writeFileSync(wf, JSON.stringify(water));
  }
}
