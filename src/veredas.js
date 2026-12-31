// Calzadas y veredas: la vereda sigue el borde de su calle y se recorta, con la medida exacta, donde empieza la
// calzada de cualquier otra calle. Así, donde se cruzan dos calles, las dos veredas se juntan y forman la esquina
// en vez de seguir de largo sobre el asfalto.
//
// Cada tramo de calle está en un solo cuadro del mapa, y las calles de un mismo cruce caen muchas veces en cuadros
// distintos. Por eso aquí también cuentan las calles de los cuadros de al lado (`vecinas`): las del mismo archivo de
// región las junta vecinasDeRegion(), y las de otro archivo vienen en el cuadro (d.rv, pipeline/veredas.mjs).
//
// Este archivo no depende de three.js para que pipeline/veredas.mjs y las pruebas de conteo usen las mismas reglas.

export const DRIVE = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link', 'residential', 'unclassified', 'living_street', 'service', 'road']);
const MARKED = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary']);
export const WALK = 1.7; // ancho de la acera a cada lado
const LIP = 0.26; // ancho del bordillo
export const Y_BASE = 0.06, Y_WALK = 0.17, Y_LIP = 0.178;
const CS = 16; // celda del índice de calzadas (m)
const TRAMO = 24; // en lo plano, tramos de vereda de este largo como mucho (suelo.js los guarda por celdas)
export const MARGEN = 2; // m de más al buscar calles vecinas

export const calzadaY = (r) => (MARKED.has(r.t) && !r.o && r.w >= 9 ? 0.12 : 0.1);
// lados con acera elevada: 1 izquierda, 2 derecha (las entradas de servicio y los puentes no llevan)
export const ladosDe = (r) => (r.t === 'service' || r.b ? 0 : r.m ? (r.m > 0 ? 2 : 1) : 3);

// ---------------- calles de los cuadros de al lado ----------------
// Tramos de la calle p (ancho w) que tocan alguna de las cajas `cajas` ([x0,z0,x1,z1]): lista de { p, ini, fin }.
// ini / fin dicen si ese extremo es de verdad la punta de la calle. Va un punto de más a cada lado, por el inglete.
export function trozosCerca(p, w, cajas) {
  const n = p.length / 2, m = w / 2 + WALK + MARGEN, use = [];
  for (let i = 0; i < n - 1; i++) {
    const x0 = Math.min(p[i * 2], p[i * 2 + 2]) - m, x1 = Math.max(p[i * 2], p[i * 2 + 2]) + m, z0 = Math.min(p[i * 2 + 1], p[i * 2 + 3]) - m, z1 = Math.max(p[i * 2 + 1], p[i * 2 + 3]) + m;
    use.push(cajas.some((c) => c[0] < x1 && c[2] > x0 && c[1] < z1 && c[3] > z0));
  }
  const out = [];
  for (let i = 0; i < n - 1; i++) {
    if (!use[i]) continue;
    let j = i;
    while (j + 1 < n - 1 && (use[j + 1] || use[j + 2])) j++;
    const a = Math.max(0, i - 1), b = Math.min(n - 1, j + 2);
    out.push({ p: p.slice(a * 2, b * 2 + 2), ini: a === 0, fin: b === n - 1 });
    i = j + 1;
  }
  return out;
}
// cajas de los tramos de calle de un cuadro, con su acera
export function cajasDe(roads) {
  const out = [];
  for (const r of roads) {
    if (!DRIVE.has(r.t) || r.u || r.e) continue;
    const m = r.w / 2 + WALK, p = r.p;
    for (let i = 0; i < p.length - 2; i += 2) out.push([Math.min(p[i], p[i + 2]) - m, Math.min(p[i + 1], p[i + 3]) - m, Math.max(p[i], p[i + 2]) + m, Math.max(p[i + 1], p[i + 3]) + m]);
  }
  return out;
}
// las del mismo archivo de región; reg = { 'i_j': cuadro }
export function vecinasDeRegion(reg, i, j) {
  const d = reg[i + '_' + j], out = [];
  if (!d || !d.roads.length) return out;
  const cajas = cajasDe(d.roads);
  if (!cajas.length) return out;
  const B = cajas.reduce((a, c) => [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[2], c[2]), Math.max(a[3], c[3])]);
  for (const k in reg) {
    if (k === i + '_' + j) continue;
    const [a, b] = k.split('_').map(Number), antes = a < i || (a === i && b < j);
    for (const r of reg[k].roads) {
      if (!DRIVE.has(r.t) || r.u || r.e) continue;
      if (!trozosCerca(r.p, r.w, [B]).length) continue;
      for (const q of trozosCerca(r.p, r.w, cajas)) out.push({ ...q, w: r.w, lados: ladosDe(r), antes });
    }
  }
  if (d.rv) for (const v of d.rv) out.push(leerVecina(v));
  return out;
}
// tramos de calle de otros cuadros que pasan por encima del suelo de este (aunque aquí no haya
// ninguna calle cerca), para hundir el suelo debajo de su calzada (hundirSuelo)
export function callesEncima(reg, i, j, C) {
  const caja = [[i * C, j * C, (i + 1) * C, (j + 1) * C]], d = reg[i + '_' + j], out = ((d && d.en) || []).map((q) => ({ p: q.slice(1), hw: q[0] / 2 })); // d.en: las de otro archivo (pipeline/veredas.mjs)
  for (const k in reg) {
    if (k === i + '_' + j) continue;
    for (const r of reg[k].roads) if (DRIVE.has(r.t) && !r.u && !r.e) for (const q of trozosCerca(r.p, r.w, caja)) out.push({ p: q.p, hw: r.w / 2 });
  }
  return out;
}
// Cuánto bajar cada punto de la malla del suelo de un cerro (n+1 por lado, cada `paso` m) que cae bajo una calzada: la
// malla y la calzada se apoyan en el relieve en puntos distintos y sin esto la tierra asomaba sobre el asfalto. Solo se
// baja lo que se dibuja; la altura por donde ruedan los carros no cambia.
export const HUNDE = 0.22;
export function hundirSuelo(listas, x0, z0, paso, n, H = null) {
  const out = new Float32Array((n + 1) * (n + 1)), R = 2.4;
  // junto a un talud la malla une el punto que cae bajo la calzada con los de afuera, y ese pliegue tapaba el borde y la
  // vereda: ahí el punto de adentro (que no se ve) baja más, según cuánto quiebra el suelo
  const quiebre = (x, z) => { const h = H(x, z) * 2; let q = 0; for (const [a, b] of [[paso, 0], [0, paso], [paso, -paso], [paso, paso]]) q = Math.max(q, Math.abs(H(x + a, z + b) + H(x - a, z - b) - h)); return q; };
  for (const calles of listas) for (const c of calles || []) {
    const p = c.p, hw = c.hw;
    for (let k = 0; k < p.length - 2; k += 2) {
      const ax = p[k], az = p[k + 1], dx = p[k + 2] - ax, dz = p[k + 3] - az, L2 = dx * dx + dz * dz || 1;
      const i0 = Math.max(0, Math.ceil((Math.min(ax, ax + dx) - hw - R - x0) / paso)), i1 = Math.min(n, Math.floor((Math.max(ax, ax + dx) + hw + R - x0) / paso));
      const j0 = Math.max(0, Math.ceil((Math.min(az, az + dz) - hw - R - z0) / paso)), j1 = Math.min(n, Math.floor((Math.max(az, az + dz) + hw + R - z0) / paso));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = x0 + i * paso, z = z0 + j * paso, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
        const d = hw - Math.hypot(x - ax - dx * t, z - az - dz * t); // metros desde el borde hacia adentro
        if (d <= (H ? -R : 0)) continue;
        const q = H ? quiebre(x, z) : 0, o = j * (n + 1) + i; // d < 0: bajo la vereda
        out[o] = Math.max(out[o], d > 0 ? Math.min(HUNDE, 0.08 + d * 0.1) + Math.min(0.9, q * 0.3) : q > 0.1 ? Math.min(0.2, 0.05 + q * 0.2) : 0);
      }
    }
  }
  return out;
}

// d.rv: [marcas, ancho, x, z, x, z…]; marcas: 1 antes, 2 ini, 4 fin, 8 acera izquierda, 16 acera derecha
export const anotarVecina = (q, w, lados, antes) => [(antes ? 1 : 0) | (q.ini ? 2 : 0) | (q.fin ? 4 : 0) | (lados << 3), w, ...q.p];
const leerVecina = (v) => ({ antes: !!(v[0] & 1), ini: !!(v[0] & 2), fin: !!(v[0] & 4), lados: v[0] >> 3, w: v[1], p: v.slice(2) });

// ---------------- polígonos convexos ----------------
// Un polígono es [x, z, x, z…] con área positiva.
function area(p) {
  let s = 0;
  const x0 = p[0], z0 = p[1];
  for (let i = 2; i < p.length - 2; i += 2) s += (p[i] - x0) * (p[i + 3] - z0) - (p[i + 2] - x0) * (p[i + 1] - z0);
  return s / 2;
}
function convexo(p) {
  const n = p.length;
  for (let i = 0; i < n; i += 2) {
    const ax = p[i], az = p[i + 1], bx = p[(i + 2) % n], bz = p[(i + 3) % n], cx = p[(i + 4) % n], cz = p[(i + 5) % n];
    if ((bx - ax) * (cz - bz) - (bz - az) * (cx - bx) < -1e-6) return false;
  }
  return true;
}
const alReves = (p) => { const o = []; for (let i = p.length - 2; i >= 0; i -= 2) o.push(p[i], p[i + 1]); return o; };
// cuadrilátero suelto → lista de convexos de área positiva (en una curva muy cerrada puede
// salir cruzado: se parte por la misma diagonal con que se dibuja la calzada)
function convexos(ax, az, bx, bz, cx, cz, dx, dz) {
  let q = [ax, az, bx, bz, cx, cz, dx, dz];
  const a = area(q);
  if (a < 0) q = alReves(q);
  if (convexo(q)) return Math.abs(a) > 1e-4 ? [q] : [];
  const out = [];
  for (let t of [[bx, bz, cx, cz, dx, dz], [bx, bz, dx, dz, ax, az]]) { const s = area(t); if (s < 0) t = alReves(t); if (Math.abs(s) > 1e-4) out.push(t); }
  return out;
}
// parte de p a la izquierda (signo 1) o a la derecha (-1) de la recta a→b
function medio(p, ax, az, bx, bz, signo) {
  const ex = bx - ax, ez = bz - az, L = Math.hypot(ex, ez) || 1, out = [], n = p.length;
  let px = p[n - 2], pz = p[n - 1], pd = (signo * (ex * (pz - az) - ez * (px - ax))) / L;
  for (let i = 0; i < n; i += 2) {
    const x = p[i], z = p[i + 1], d = (signo * (ex * (z - az) - ez * (x - ax))) / L;
    if ((pd > 1e-6 && d < -1e-6) || (pd < -1e-6 && d > 1e-6)) { const t = pd / (pd - d); out.push(px + (x - px) * t, pz + (z - pz) * t); }
    if (d >= -1e-6) out.push(x, z);
    px = x; pz = z; pd = d;
  }
  return out;
}
// p menos q: deja en `out` los pedazos (convexos) que quedan fuera de q
function restar(p, q, out) {
  let dentro = p;
  const n = q.length, k0 = out.length;
  for (let i = 0; i < n; i += 2) {
    const ax = q[i], az = q[i + 1], bx = q[(i + 2) % n], bz = q[(i + 3) % n];
    if (Math.abs(bx - ax) + Math.abs(bz - az) < 1e-4) continue; // puntos repetidos
    const fuera = medio(dentro, ax, az, bx, bz, -1);
    if (fuera.length >= 6 && area(fuera) > 1e-4) out.push(fuera);
    dentro = medio(dentro, ax, az, bx, bz, 1);
    if (dentro.length < 6 || area(dentro) < 1e-4) { out.length = k0; out.push(p); return; } // no se tocan
  }
}

// ---------------- la calle y sus bordes ----------------
// puntos de la línea con su normal izquierda (con inglete, la misma cuenta que addRibbon); paso: subdivide cada tramo
function linea(p, paso) {
  const pts = [];
  for (let i = 0; i < p.length; i += 2) {
    const x = p[i], z = p[i + 1];
    if (paso && pts.length) {
      const [ax, az] = pts[pts.length - 1], n = Math.max(1, Math.ceil(Math.hypot(x - ax, z - az) / paso));
      for (let k = 1; k < n; k++) pts.push([ax + ((x - ax) * k) / n, az + ((z - az) * k) / n]);
    }
    pts.push([x, z]);
  }
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const c = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let ax = c[0] - a[0], az = c[1] - a[1], bx = b[0] - c[0], bz = b[1] - c[1];
    const la = Math.hypot(ax, az) || 1, lb = Math.hypot(bx, bz) || 1;
    ax /= la; az /= la; bx /= lb; bz /= lb;
    if (i === 0) { ax = bx; az = bz; }
    if (i === n - 1) { bx = ax; bz = az; }
    let tx = ax + bx, tz = az + bz;
    const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    const mit = Math.min(2.2, 1 / Math.max(0.3, tz * az + tx * ax));
    c.push(-tz * mit, tx * mit);
  }
  return pts;
}

class Indice {
  constructor() { this.c = new Map(); this.n = 0; }
  add(poly, dueno, seg) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < poly.length; i += 2) { x0 = Math.min(x0, poly[i]); x1 = Math.max(x1, poly[i]); z0 = Math.min(z0, poly[i + 1]); z1 = Math.max(z1, poly[i + 1]); }
    const e = { poly, dueno, seg, x0, z0, x1, z1, s: 0 };
    for (let a = Math.floor(x0 / CS); a <= Math.floor(x1 / CS); a++) for (let b = Math.floor(z0 / CS); b <= Math.floor(z1 / CS); b++) {
      const k = a * 100003 + b, l = this.c.get(k);
      if (l) l.push(e); else this.c.set(k, [e]);
    }
  }
  // los que tocan la caja
  cerca(x0, z0, x1, z1, vale) {
    const out = [], s = ++this.n;
    for (let a = Math.floor(x0 / CS); a <= Math.floor(x1 / CS); a++) for (let b = Math.floor(z0 / CS); b <= Math.floor(z1 / CS); b++) {
      const l = this.c.get(a * 100003 + b);
      if (l) for (const e of l) if (e.s !== s) { e.s = s; if (e.x0 < x1 && e.x1 > x0 && e.z0 < z1 && e.z1 > z0 && vale(e)) out.push(e); }
    }
    return out;
  }
}

// Todo lo que hace falta para dibujar las calles de un cuadro. ground: las calles a nivel del suelo; vecinas: ver arriba.
export function planoDeCalles(ground, vecinas, hfn) {
  const calles = []; // { r?, w, hw, p, lados, ini, fin, orden, prop }
  // una calle que se devuelve sobre sí misma se parte en la vuelta: ahí no hay inglete que valga
  const mete = (c, p, ini, fin) => {
    let a = 0;
    for (let i = 2; i < p.length - 2; i += 2) {
      const ax = p[i] - p[i - 2], az = p[i + 1] - p[i - 1], bx = p[i + 2] - p[i], bz = p[i + 3] - p[i + 1];
      if (ax * bx + az * bz > -0.8 * Math.hypot(ax, az) * Math.hypot(bx, bz)) continue;
      calles.push({ ...c, p: p.slice(a, i + 2), ini: a ? true : ini, fin: true });
      a = i;
    }
    calles.push({ ...c, p: a ? p.slice(a) : p, ini: a ? true : ini, fin });
  };
  for (const v of vecinas || []) mete({ w: v.w, hw: v.w / 2, lados: v.lados, orden: v.antes ? -1 : Infinity, prop: false }, v.p, v.ini, v.fin);
  ground.forEach((r, i) => { if (DRIVE.has(r.t) && r.p.length >= 4) mete({ r, w: r.w, hw: r.w / 2, lados: ladosDe(r), orden: i, prop: true }, r.p, true, true); });

  // --- nudos: qué brazos salen de cada vértice ---
  const nudos = new Map();
  for (const c of calles) {
    const p = c.p, n = p.length / 2;
    for (let i = 0; i < n; i++) {
      const k = p[i * 2] + ',' + p[i * 2 + 1], punta = (i === 0 && c.ini) || (i === n - 1 && c.fin);
      let e = nudos.get(k);
      if (!e) nudos.set(k, (e = []));
      for (const s of [-1, 1]) {
        const j = i + s;
        if (j < 0 || j >= n) continue;
        const dx = p[j * 2] - p[i * 2], dz = p[j * 2 + 1] - p[i * 2 + 1];
        if (Math.hypot(dx, dz) < 0.01) continue;
        e.push({ c, i, s, punta, a: Math.atan2(dz, dx) });
      }
    }
  }
  // --- remates: donde una calle termina y no hay otra que tape el hueco entre las dos, el asfalto (y la vereda)
  // dan la vuelta; en una T o un cruce los brazos ya se tapan entre sí y no se dibuja nada (antes salía un disco
  // de asfalto que mordía la vereda del frente) ---
  const remates = []; // { c, x, z, giro: [[ux, uz, hw]…], lados }
  for (const [k, e] of nudos) {
    if (!e.some((b) => b.punta)) continue;
    const [x, z] = k.split(',').map(Number);
    e.sort((p, q) => p.a - q.a);
    for (let i = 0; i < e.length; i++) {
      const A = e[i], B = e[(i + 1) % e.length];
      if (!A.punta || !B.punta) continue;
      const d = e.length === 1 ? Math.PI * 2 : (B.a - A.a + Math.PI * 4) % (Math.PI * 2);
      const barre = d - Math.PI;
      if (barre < 0.004) continue;
      const n = Math.max(1, Math.ceil(barre / (Math.PI / 5))), giro = [];
      // puntos del arco: los de las puntas en el borde de cada calle, los del medio corridos para que el borde no se meta
      for (let q = 0; q <= n; q++) {
        const t = q / n, a = A.a + Math.PI / 2 + barre * t;
        giro.push([Math.cos(a), Math.sin(a), A.c.hw + (B.c.hw - A.c.hw) * t, 1]);
      }
      if (barre < Math.PI * 0.9) { // esquina de una curva: en punta, como el inglete
        giro.length = 0;
        const m = Math.max(1, Math.round(barre / 1.2)), h = barre / m / 2;
        giro.push([Math.cos(A.a + Math.PI / 2), Math.sin(A.a + Math.PI / 2), A.c.hw, 1]);
        for (let q = 0; q < m; q++) { const a = A.a + Math.PI / 2 + h * (2 * q + 1), t = (2 * q + 1) / (2 * m); giro.push([Math.cos(a), Math.sin(a), A.c.hw + (B.c.hw - A.c.hw) * t, 1 / Math.cos(h)]); }
        giro.push([Math.cos(B.a - Math.PI / 2), Math.sin(B.a - Math.PI / 2), B.c.hw, 1]);
      }
      // acera en el remate: solo si las dos calles la llevan de ese lado
      const la = A.s > 0 ? 1 : 2, lb = B.s > 0 ? 2 : 1;
      remates.push({ c: A.c, x, z, giro, acera: e.length > 1 && !!(A.c.lados & la) && !!(B.c.lados & lb) });
    }
  }

  // --- calzadas (y calzadas con su bordillo) y aceras, para recortar ---
  const paso = hfn ? 5 : 0;
  const calz = new Indice(), bord = new Indice(), acer = new Indice();
  const anillo = (c, L, o0, o1, idx, seg0 = 0) => {
    for (let i = 0; i < L.length - 1; i++) {
      const a = L[i], b = L[i + 1];
      for (const q of convexos(a[0] + a[2] * o0, a[1] + a[3] * o0, b[0] + b[2] * o0, b[1] + b[3] * o0, b[0] + b[2] * o1, b[1] + b[3] * o1, a[0] + a[2] * o1, a[1] + a[3] * o1)) idx.add(q, c, seg0 + i);
    }
  };
  for (const c of calles) {
    c.L = linea(c.p, 0);
    const lb = c.hw + (c.lados & 1 ? LIP : 0), rb = c.hw + (c.lados & 2 ? LIP : 0);
    anillo(c, c.L, -c.hw, c.hw, calz);
    anillo(c, c.L, -rb, lb, bord);
    if (c.lados & 1) anillo(c, c.L, c.hw + LIP, c.hw + WALK, acer);
    if (c.lados & 2) anillo(c, c.L, -c.hw - WALK, -c.hw - LIP, acer);
  }
  const P = (m, g, r) => [m.x + g[0] * g[3] * (g[2] + r), m.z + g[1] * g[3] * (g[2] + r)];
  for (const m of remates) for (let i = 0; i < m.giro.length - 1; i++) {
    const g = m.giro[i], h = m.giro[i + 1];
    for (const [idx, e] of [[calz, 0], [bord, m.acera ? LIP : 0]]) { const a = P(m, g, e), b = P(m, h, e); idx.add([m.x, m.z, a[0], a[1], b[0], b[1]], m, 0); }
    if (m.acera) { const a = P(m, g, LIP), b = P(m, h, LIP), d = P(m, h, WALK), f = P(m, g, WALK); for (const q of convexos(a[0], a[1], b[0], b[1], d[0], d[1], f[0], f[1])) acer.add(q, m, 0); }
  }
  return { calles, remates, nudos, calz, bord, acer, hfn, paso, P };
}

// ¿el punto cae en la calzada de alguna calle (de este cuadro o de los de al lado)? pad: metros de más alrededor
export function enCalzada(pl, x, z, pad = 0) {
  for (const c of pl.calles) {
    const p = c.p, m = c.hw + pad;
    for (let i = 0; i < p.length - 2; i += 2) {
      const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3];
      if ((ax < x - m && bx < x - m) || (ax > x + m && bx > x + m) || (az < z - m && bz < z - m) || (az > z + m && bz > z + m)) continue;
      const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      if (Math.hypot(x - ax - dx * t, z - az - dz * t) < m) return true;
    }
  }
  return false;
}

const caja = (p) => { let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); } return [x0, z0, x1, z1]; };
function recortar(q, quitar) {
  let l = [q];
  for (const e of quitar) { if (!l.length) break; const o = []; for (const p of l) restar(p, e.poly, o); l = o; }
  return l;
}
// ¿la calzada e estorba a un pedazo de la calle c, tramo seg? Todas menos su propio tramo: con los tramos pegados de la
// misma calle comparte el inglete y solo se tocan, salvo en una curva muy cerrada, que es cuando hay que recortar.
const ajena = (c, seg) => (e) => e.dueno !== c || e.seg !== seg;

function pintarPoly(b, p, y, col, hfn, uv) {
  const base = b.count, n = p.length / 2;
  for (let i = 0; i < n; i++) {
    const x = p[i * 2], z = p[i * 2 + 1];
    if (uv) { const t = (x - uv[0]) * uv[2] + (z - uv[1]) * uv[3], o = Math.abs((z - uv[1]) * uv[2] - (x - uv[0]) * uv[3]); b.vert(x, (hfn ? hfn(x, z) : 0) + y, z, 0, 1, 0, col, 8 + Math.max(0, Math.min(3, o - uv[4])), uv[5] + t); } else b.vert(x, (hfn ? hfn(x, z) : 0) + y, z, 0, 1, 0, col);
  }
  for (let i = 1; i < n - 1; i++) b.idx.push(base, base + i + 1, base + i);
}

// ---------------- dibujo: franja base y asfalto ----------------
// col: { base, major, asphalt } (THREE.Color)
export function dibujarCalzadas(pl, flat, roads, col) {
  const { hfn, paso, P } = pl;
  // sin recortar, con los vértices compartidos; en los cerros lleva también puntos a lo ancho, cada 2,5 m
  const cinta = (b, L, o0, o1, y, c) => {
    const base = b.count, n = hfn ? Math.max(1, Math.ceil((o1 - o0) / 2.5)) : 1, w = n + 1;
    for (const p of L) for (let q = 0; q <= n; q++) { const o = o1 + ((o0 - o1) * q) / n, x = p[0] + p[2] * o, z = p[1] + p[3] * o; b.vert(x, (hfn ? hfn(x, z) : 0) + y, z, 0, 1, 0, c); }
    for (let i = 0; i < L.length - 1; i++) for (let q = 0; q < n; q++) { const a = base + i * w + q; b.idx.push(a, a + w + 1, a + 1, a, a + w, a + w + 1); }
  };
  const abanico = (b, m, e, y, c) => {
    const o = b.vert(m.x, (hfn ? hfn(m.x, m.z) : 0) + y, m.z, 0, 1, 0, c);
    m.giro.forEach((g) => { const [x, z] = P(m, g, e); b.vert(x, (hfn ? hfn(x, z) : 0) + y, z, 0, 1, 0, c); });
    for (let i = 1; i < m.giro.length; i++) b.idx.push(o, o + i + 1, o + i);
  };
  for (const c of pl.calles) {
    if (!c.prop) continue;
    c.H = paso ? linea(c.p, paso) : c.L;
    // En lo plano la franja base pasa entera por debajo del asfalto. En los cerros cada superficie se apoya en el
    // relieve en puntos distintos y la base se asomaba sobre la calzada: ahí va solo a los lados y recortada.
    if (!hfn) { cinta(flat, c.L, -c.hw - WALK, c.hw + WALK, Y_BASE, col.base); continue; }
    for (const s of [1, -1]) if (!(c.lados & (s > 0 ? 1 : 2))) banda(pl, flat, c, s, 0, WALK, Y_BASE, col.base, pl.calz, null);
  }
  for (const m of pl.remates) {
    if (!m.c.prop) continue;
    if (!hfn) abanico(flat, m, WALK, Y_BASE, col.base);
    else if (!m.acera) anilloRemate(pl, flat, m, 0, WALK, Y_BASE, col.base, pl.calz, null);
  }
  // en los cerros cada calzada entra un poco en la que sigue: se apoyan en el relieve en puntos distintos y entre las dos
  // quedaba una rendija por donde se veía la tierra, como una raya clara
  const largo = (H) => { if (!hfn || H.length < 2) return H; const a = H[0], b = H[H.length - 1], e = 0.35; return [[a[0] - a[3] * e, a[1] + a[2] * e, a[2], a[3]], ...H, [b[0] + b[3] * e, b[1] - b[2] * e, b[2], b[3]]]; };
  const tono = col.tono || ((r) => (MARKED.has(r.t) ? col.major : col.asphalt)); // col.tono(r): cada calle con su edad (asfalto.js)
  // donde dos calles se enciman a la misma altura, el tono que gana es siempre el mismo: cada edad va 3 mm más abajo
  const alto = (r) => calzadaY(r) - (col.baja ? col.baja(r) * (hfn ? 0.3 : 1) : 0); // en las lomas casi nada: ahí asomaría lo de abajo
  for (const c of pl.calles) if (c.prop) cinta(roads, largo(c.H), -c.hw, c.hw, alto(c.r), tono(c.r));
  for (const m of pl.remates) if (m.c.prop) abanico(roads, m, 0, alto(m.c.r), tono(m.c.r));
}

// banda de acera del lado s entre o0 y o1 metros del borde, sin lo que caiga en `quita`
function banda(pl, b, c, s, o0, o1, y, col, quita, antes, losa) {
  const { hfn } = pl, L = c.F || (c.F = hfn ? c.H : linea(c.p, TRAMO));
  let seg = -1, dist = 0; // seg: tramo original (para no recortar contra su propia calzada)
  const p = c.p, a0 = s * (c.hw + o0), a1 = s * (c.hw + o1);
  for (let i = 0; i < L.length - 1; i++) {
    const A = L[i], B = L[i + 1];
    while (seg + 1 < p.length / 2 - 1 && A[0] === p[(seg + 1) * 2] && A[1] === p[(seg + 1) * 2 + 1]) seg++;
    const dx = B[0] - A[0], dz = B[1] - A[1], len = Math.hypot(dx, dz) || 1;
    const uv = losa ? [A[0], A[1], dx / len, dz / len, c.hw + o0, dist] : null;
    dist += len;
    for (const q of convexos(A[0] + A[2] * a0, A[1] + A[3] * a0, B[0] + B[2] * a0, B[1] + B[3] * a0, B[0] + B[2] * a1, B[1] + B[3] * a1, A[0] + A[2] * a1, A[1] + A[3] * a1)) {
      const k = caja(q), est = quita.cerca(k[0], k[1], k[2], k[3], ajena(c, seg));
      if (antes) est.push(...antes.cerca(k[0], k[1], k[2], k[3], (e) => (e.dueno.c || e.dueno) !== c && (e.dueno.c || e.dueno).orden < c.orden));
      for (const r of est.length ? recortar(q, est) : [q]) if (area(r) > 0.01) pintarPoly(b, r, y, col, hfn, uv);
    }
  }
}
function anilloRemate(pl, b, m, o0, o1, y, col, quita, antes, losa) {
  const { P, hfn } = pl;
  for (let i = 0; i < m.giro.length - 1; i++) {
    const g = m.giro[i], h = m.giro[i + 1], A = P(m, g, o0), B = P(m, h, o0), D = P(m, h, o1), F = P(m, g, o1);
    const dx = B[0] - A[0], dz = B[1] - A[1], len = Math.hypot(dx, dz) || 1, uv = losa ? [A[0], A[1], dx / len, dz / len, 0, 0] : null;
    for (const q of convexos(A[0], A[1], B[0], B[1], D[0], D[1], F[0], F[1])) {
      const k = caja(q), est = quita.cerca(k[0], k[1], k[2], k[3], (e) => e.dueno !== m);
      if (antes) est.push(...antes.cerca(k[0], k[1], k[2], k[3], (e) => e.dueno !== m && (e.dueno.c || e.dueno).orden <= m.c.orden));
      for (const r of est.length ? recortar(q, est) : [q]) if (area(r) > 0.01) pintarPoly(b, r, y, col, hfn, uv);
    }
  }
}

// ---------------- dibujo: aceras elevadas con bordillo ----------------
// colores: { losa(r), lip, face }
export function dibujarVeredas(pl, flat, colores) {
  const { hfn, P } = pl;
  // cara vertical del bordillo entre dos puntos, mirando hacia (fx, fz), sin los pedazos que caen en otra calzada
  const cara = (ax, az, bx, bz, fx, fz, est) => {
    let libres = [[0, 1]];
    for (const e of est) {
      const q = e.poly, n = q.length;
      let t0 = 0, t1 = 1;
      for (let i = 0; i < n && t0 < t1; i += 2) {
        const ex = q[(i + 2) % n] - q[i], ez = q[(i + 3) % n] - q[i + 1];
        const da = ex * (az - q[i + 1]) - ez * (ax - q[i]), db = ex * (bz - q[i + 1]) - ez * (bx - q[i]);
        if (da < 0 && db < 0) { t0 = 1; t1 = 0; } else if (da < 0) t0 = Math.max(t0, da / (da - db)); else if (db < 0) t1 = Math.min(t1, da / (da - db));
      }
      if (t1 - t0 < 1e-3) continue;
      const o = [];
      for (const [a, b] of libres) { if (t0 > a) o.push([a, Math.min(b, t0)]); if (t1 < b) o.push([Math.max(a, t1), b]); }
      libres = o.filter(([a, b]) => b - a > 1e-3);
    }
    for (const [a, b] of libres) {
      const base = flat.count, X = [ax + (bx - ax) * a, ax + (bx - ax) * b], Z = [az + (bz - az) * a, az + (bz - az) * b];
      for (let i = 0; i < 2; i++) { const g = hfn ? hfn(X[i], Z[i]) : 0; flat.vert(X[i], g + Y_BASE, Z[i], fx, 0, fz, colores.face); flat.vert(X[i], g + Y_LIP, Z[i], fx, 0, fz, colores.face); }
      if ((bx - ax) * fz - (bz - az) * fx > 0) flat.idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
      else flat.idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  };
  for (const c of pl.calles) {
    if (!c.prop || !c.lados) continue;
    if (!c.H) c.H = pl.paso ? linea(c.p, pl.paso) : c.L;
    const col = colores.losa(c.r);
    for (const s of [1, -1]) {
      if (!(c.lados & (s > 0 ? 1 : 2))) continue;
      banda(pl, flat, c, s, 0, LIP, Y_LIP, colores.lip, pl.calz, null);
      banda(pl, flat, c, s, LIP, WALK, Y_WALK, col, pl.bord, pl.acer, true);
      const L = hfn ? c.H : c.L, p = c.p, o = s * c.hw;
      let seg = -1;
      for (let i = 0; i < L.length - 1; i++) {
        const A = L[i], B = L[i + 1];
        while (seg + 1 < p.length / 2 - 1 && A[0] === p[(seg + 1) * 2] && A[1] === p[(seg + 1) * 2 + 1]) seg++;
        const ax = A[0] + A[2] * o, az = A[1] + A[3] * o, bx = B[0] + B[2] * o, bz = B[1] + B[3] * o, l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
        if ((bx - ax) * (B[0] - A[0]) + (bz - az) * (B[1] - A[1]) <= 0) continue;
        const est = pl.calz.cerca(Math.min(ax, bx) - 0.01, Math.min(az, bz) - 0.01, Math.max(ax, bx) + 0.01, Math.max(az, bz) + 0.01, ajena(c, seg));
        cara(ax, az, bx, bz, ((B[1] - A[1]) / l) * s, (-(B[0] - A[0]) / l) * s, est);
      }
    }
  }
  for (const m of pl.remates) {
    if (!m.acera || !m.c.prop) continue;
    anilloRemate(pl, flat, m, 0, LIP, Y_LIP, colores.lip, pl.calz, null);
    anilloRemate(pl, flat, m, LIP, WALK, Y_WALK, colores.losa(m.c.r), pl.bord, pl.acer, true);
    for (let i = 0; i < m.giro.length - 1; i++) {
      const A = P(m, m.giro[i], 0), B = P(m, m.giro[i + 1], 0), mx = m.x - (A[0] + B[0]) / 2, mz = m.z - (A[1] + B[1]) / 2, l = Math.hypot(mx, mz) || 1;
      cara(A[0], A[1], B[0], B[1], mx / l, mz / l, pl.calz.cerca(Math.min(A[0], B[0]) - 0.01, Math.min(A[1], B[1]) - 0.01, Math.max(A[0], B[0]) + 0.01, Math.max(A[1], B[1]) + 0.01, (e) => e.dueno !== m));
    }
  }
}

// ---------------- cruces y calzadas vecinas, para streets.js ----------------
// ancho de la calle más ancha que cruza a r en el vértice (0 si no hay cruce)
export function anchoCruce(pl, r, x, z) {
  const e = pl.nudos.get(x + ',' + z);
  if (!e || e.length < 3) return 0;
  let w = 0;
  for (const b of e) if (b.c.r !== r) w = Math.max(w, b.c.w);
  return w;
}
