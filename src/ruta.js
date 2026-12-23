// Ruta al destino por las calles: la que se dibuja en el minimapa y en el mapa grande.
// La red de toda la ciudad sale de data/rutas.json (pipeline/build-routes.mjs) y se baja la primera vez que se
// abre el mapa o se marca un destino. RouteNet busca el camino (A*); Ruta lo sigue mientras el jugador avanza:
// va borrando lo recorrido, lo calcula otra vez si te desvías o si te subes o te bajas del carro, y lo quita
// cuando ya no hay destino.
//
// En carro la ruta va por calles para carros, respeta las de una vía y prefiere las avenidas; a pie usa también
// los senderos, las peatonales y las escalinatas, en cualquier sentido.

const GRID = 150; // celdas para buscar la calle más cercana a un punto
const SPEED = [1, 0.85, 0.62, 0.3, 0.3]; // qué tanto rinde cada clase de calle en carro (1 = avenida grande)
const FOOT = [1.4, 1.1, 1, 1, 0.95]; // a pie: un poco mejor por senderos y peatonales, peor por las avenidas grandes
const far = (dx, dz) => Math.sqrt(dx * dx + dz * dz); // Math.hypot es mucho más lento
// la estimación de lo que falta se infla un poco: la búsqueda mira muchas menos calles y la ruta sale, cuando
// más, ese tanto más larga que la mejor posible
const HK = 1.4;
const BIG = 2500; // m de calles para que un grupo conectado cuente como «la ciudad» y no como un parqueo suelto

export class RouteNet {
  // lazy: la red se termina de armar por pasos con finish() (para no trabar el juego en un celular)
  constructor(d, lazy = false) {
    this.ready = false;
    this.todo = this.build(d);
    if (!lazy) { for (const _ of this.todo); } // eslint-disable-line no-unused-vars
  }

  // termina de armar la red, soltando el hilo entre paso y paso
  async finish(pause = () => new Promise((r) => setTimeout(r, 0))) {
    for (const _ of this.todo) await pause(); // eslint-disable-line no-unused-vars
    return this;
  }

  *build(d) {
    const E = d.n;
    let P = 0;
    for (const o of Object.values(d.g)) P += o.length / 2; // cota: sobra un poco, se recorta abajo
    const pts = new Int32Array(P * 2);
    const off = new Uint32Array(E + 1), flag = new Uint8Array(E), len = new Float32Array(E);
    let e = 0, q = 0;
    for (const k of Object.keys(d.g)) {
      const o = d.g[k], f = +k;
      let x0 = 0, z0 = 0;
      for (let i = 0; i < o.length;) {
        x0 += o[i]; z0 += o[i + 1];
        const n = o[i + 2]; i += 3;
        let x = x0, z = z0, L = 0;
        off[e] = q / 2; flag[e] = f;
        pts[q++] = x; pts[q++] = z;
        for (let j = 0; j < n; j++, i += 2) {
          const dx = o[i], dz = o[i + 1];
          x += dx; z += dz; L += Math.sqrt(dx * dx + dz * dz);
          pts[q++] = x; pts[q++] = z;
        }
        len[e++] = L;
      }
    }
    off[e] = q / 2;
    this.E = e; this.pts = pts.subarray(0, q); this.off = off; this.flag = flag; this.len = len;
    yield;
    // cruces: los extremos de las aristas (tabla de dispersión sobre arreglos: un Map con 78 000 claves tarda el triple)
    const HB = 1 << 18, HM = HB - 1, slot = new Int32Array(HB);
    const nx = new Int32Array(e * 2), nz = new Int32Array(e * 2);
    let nn = 0;
    const idOf = (x, z) => {
      let h = (Math.imul(x, 73856093) ^ Math.imul(z, 19349663)) & HM;
      for (;;) {
        const i = slot[h] - 1;
        if (i < 0) { slot[h] = ++nn; nx[nn - 1] = x; nz[nn - 1] = z; return nn - 1; }
        if (nx[i] === x && nz[i] === z) return i;
        h = (h + 1) & HM;
      }
    };
    const ea = this.ea = new Uint32Array(e), eb = this.eb = new Uint32Array(e);
    for (let i = 0; i < e; i++) {
      const a = off[i] * 2, b = off[i + 1] * 2 - 2;
      ea[i] = idOf(pts[a], pts[a + 1]); eb[i] = idOf(pts[b], pts[b + 1]);
    }
    const N = this.N = nn;
    this.nx = nx.subarray(0, N); this.nz = nz.subarray(0, N);
    // aristas de cada cruce
    const st = this.st = new Uint32Array(N + 1);
    for (let i = 0; i < e; i++) { st[ea[i] + 1]++; st[eb[i] + 1]++; }
    for (let i = 0; i < N; i++) st[i + 1] += st[i];
    const fill = st.slice(0, N), adj = this.adj = new Uint32Array(e * 2);
    for (let i = 0; i < e; i++) { adj[fill[ea[i]]++] = i; adj[fill[eb[i]]++] = i; }
    yield;
    // grupos conectados (sin mirar el sentido): por calles para carros y por todo
    this.compCar = this.components((i) => (flag[i] & 7) < 4);
    yield;
    this.compAll = this.components(() => true);
    yield;
    // rejilla de aristas: cada arista va en las celdas que toca su caja (dos pasadas: contar y llenar)
    let gx0 = Infinity, gx1 = -Infinity, gz0 = Infinity, gz1 = -Infinity;
    const box = new Int32Array(e * 4);
    for (let i = 0; i < e; i++) {
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let p = off[i] * 2, pe = off[i + 1] * 2; p < pe; p += 2) {
        const x = pts[p], z = pts[p + 1];
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z;
      }
      const b = i * 4;
      box[b] = Math.floor(x0 / GRID); box[b + 1] = Math.floor(x1 / GRID); box[b + 2] = Math.floor(z0 / GRID); box[b + 3] = Math.floor(z1 / GRID);
      if (box[b] < gx0) gx0 = box[b]; if (box[b + 1] > gx1) gx1 = box[b + 1]; if (box[b + 2] < gz0) gz0 = box[b + 2]; if (box[b + 3] > gz1) gz1 = box[b + 3];
    }
    if (!e) gx0 = gx1 = gz0 = gz1 = 0;
    const GW = this.gw = gx1 - gx0 + 1, GH = this.gh = gz1 - gz0 + 1;
    this.gx0 = gx0; this.gz0 = gz0;
    const cst = this.cst = new Uint32Array(GW * GH + 1);
    for (let i = 0, b = 0; i < e; i++, b += 4) for (let ci = box[b]; ci <= box[b + 1]; ci++) for (let cj = box[b + 2]; cj <= box[b + 3]; cj++) cst[(ci - gx0) * GH + (cj - gz0) + 1]++;
    for (let i = 0; i < GW * GH; i++) cst[i + 1] += cst[i];
    const cfill = cst.slice(0, GW * GH), cel = this.cel = new Uint32Array(cst[GW * GH]);
    for (let i = 0, b = 0; i < e; i++, b += 4) for (let ci = box[b]; ci <= box[b + 1]; ci++) for (let cj = box[b + 2]; cj <= box[b + 3]; cj++) cel[cfill[(ci - gx0) * GH + (cj - gz0)]++] = i;
    // memoria de la búsqueda
    this.g = new Float32Array(N); this.via = new Int32Array(N); this.seen = new Uint32Array(N); this.goal = new Float32Array(N); this.goalVia = new Int32Array(N); this.goalSeen = new Uint32Array(N); this.done = new Uint32Array(N);
    this.stamp = 0;
    this.hf = new Float64Array(1024); this.hn = new Int32Array(1024); this.hs = 0;
    this.mark = new Uint32Array(e); this.markN = 0;
    this.ready = true;
  }

  // a qué grupo conectado pertenece cada arista, y cuántos metros de calle tiene el grupo
  components(ok) {
    const { E, N, ea, eb, len } = this;
    const par = new Int32Array(N);
    for (let i = 0; i < N; i++) par[i] = i;
    const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
    for (let i = 0; i < E; i++) if (ok(i)) { const a = find(ea[i]), b = find(eb[i]); if (a !== b) par[a] = b; }
    const of = new Int32Array(E).fill(-1), size = new Float32Array(N);
    for (let i = 0; i < E; i++) if (ok(i)) { of[i] = find(ea[i]); size[of[i]] += len[i]; }
    return { of, size };
  }

  // punto más cercano de la arista e a (x, z): distancia, y metros recorridos desde el inicio de la arista
  project(e, x, z) {
    const { pts, off } = this;
    let bd = Infinity, bs = 0, bx = 0, bz = 0, s = 0;
    for (let p = off[e] * 2, pe = off[e + 1] * 2 - 2; p < pe; p += 2) {
      const ax = pts[p], az = pts[p + 1], dx = pts[p + 2] - ax, dz = pts[p + 3] - az, l2 = dx * dx + dz * dz;
      const L = Math.sqrt(l2);
      let t = l2 ? ((x - ax) * dx + (z - az) * dz) / l2 : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = ax + dx * t, qz = az + dz * t, dd = Math.sqrt((x - qx) * (x - qx) + (z - qz) * (z - qz));
      if (dd < bd) { bd = dd; bs = s + L * t; bx = qx; bz = qz; }
      s += L;
    }
    return { e, d: bd, s: bs, x: bx, z: bz };
  }

  // calles cercanas a (x, z) que cumplen ok(arista): la más cercana y las que están casi igual de cerca
  // (los dos carriles de una avenida, la calle de al lado), hasta rmax metros
  near(x, z, ok, rmax = 1200, slack = 22, max = 4) {
    const ci = Math.floor(x / GRID) - this.gx0, cj = Math.floor(z / GRID) - this.gz0;
    const id = ++this.markN, mark = this.mark, { gw, gh, cst, cel } = this;
    const found = [];
    let best = Infinity;
    for (let ring = 0; ; ring++) {
      // la celda del punto y, cada vez, el anillo de celdas que la rodea
      for (let i = ci - ring; i <= ci + ring; i++) for (let j = cj - ring; j <= cj + ring; j++) {
        if (ring && i > ci - ring && i < ci + ring && j > cj - ring && j < cj + ring) continue;
        if (i < 0 || j < 0 || i >= gw || j >= gh) continue;
        for (let q = cst[i * gh + j], qe = cst[i * gh + j + 1]; q < qe; q++) {
          const e = cel[q];
          if (mark[e] === id) continue;
          mark[e] = id;
          if (!ok(e)) continue;
          const c = this.project(e, x, z);
          if (c.d > rmax) continue;
          found.push(c);
          if (c.d < best) best = c.d;
        }
      }
      // lo que falta por mirar está a más de ring·GRID: si ya hay algo más cerca que eso (con su holgura), listo
      const reach = ring * GRID;
      if (best + slack <= reach || reach > rmax) break;
    }
    found.sort((a, b) => a.d - b.d);
    const out = [];
    for (const c of found) { if (c.d > best + slack || out.length >= max) break; out.push(c); }
    return out;
  }

  push(f, n) {
    if (this.hs === this.hf.length) {
      const hf = new Float64Array(this.hs * 2), hn = new Int32Array(this.hs * 2);
      hf.set(this.hf); hn.set(this.hn); this.hf = hf; this.hn = hn;
    }
    const hf = this.hf, hn = this.hn;
    let i = this.hs++;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (hf[p] <= f) break;
      hf[i] = hf[p]; hn[i] = hn[p]; i = p;
    }
    hf[i] = f; hn[i] = n;
  }
  pop() {
    const hf = this.hf, hn = this.hn, top = hn[0];
    const n = --this.hs;
    if (n > 0) {
      const f = hf[n], v = hn[n];
      let i = 0;
      for (;;) {
        let c = i * 2 + 1;
        if (c >= n) break;
        if (c + 1 < n && hf[c + 1] < hf[c]) c++;
        if (hf[c] >= f) break;
        hf[i] = hf[c]; hn[i] = hn[c]; i = c;
      }
      hf[i] = f; hn[i] = v;
    }
    return top;
  }

  // camino de (x0, z0) a (x1, z1). mode: 'car' (calles para carros, respeta el sentido), 'foot' (todo, cualquier
  // sentido) o 'any' (todo en carro, sin mirar el sentido: último recurso). Devuelve { pts, len, mode } o null.
  route(x0, z0, x1, z1, mode = 'car', hk0 = HK) {
    const { flag, len, ea, eb, nx, nz, g, via, seen, goal, goalVia, goalSeen, done, st, adj } = this;
    const car = mode === 'car', foot = mode === 'foot';
    const comp = car ? this.compCar : this.compAll;
    const use = car ? (e) => (flag[e] & 7) < 4 : () => true;
    const cost = foot ? (e) => len[e] * FOOT[flag[e] & 7] : (e) => len[e] / SPEED[flag[e] & 7];
    const oneway = car ? (e) => (flag[e] & 8) !== 0 : () => false;
    const hk = foot ? hk0 * 0.95 : hk0;
    // de dónde se sale: primero calles que sean parte de la ciudad (no un parqueo suelto sin salida)
    let from = this.near(x0, z0, (e) => use(e) && comp.size[comp.of[e]] >= BIG, 600);
    if (!from.length) from = this.near(x0, z0, use, 600);
    if (!from.length) return null;
    const comps = new Set(from.map((c) => comp.of[c.e]));
    // a dónde se llega: la calle más cercana al destino a la que sí se puede llegar desde aquí
    const to = this.near(x1, z1, (e) => use(e) && comps.has(comp.of[e]), 2500);
    if (!to.length) return null;
    const stamp = ++this.stamp;
    this.hs = 0;
    const PEN = 3; // cada metro fuera de la calle (del punto a su calle) cuenta por tres
    let best = Infinity, bestEnd = null; // bestEnd: { n: cruce final o -1, k: índice en «to», dir, sf: índice en «from» }
    // metas: desde qué cruces se alcanza cada punto de llegada, y cuánto falta desde ahí
    to.forEach((c, k) => {
      const w = cost(c.e) / (len[c.e] || 1), pen = c.d * PEN;
      const set = (n, v, dir) => {
        if (goalSeen[n] !== stamp || v < goal[n]) { goalSeen[n] = stamp; goal[n] = v; goalVia[n] = k * 2 + dir; }
      };
      set(ea[c.e], pen + c.s * w, 0);
      if (!oneway(c.e)) set(eb[c.e], pen + (len[c.e] - c.s) * w, 1);
    });
    // salidas
    from.forEach((c, k) => {
      const w = cost(c.e) / (len[c.e] || 1), pen = c.d * PEN;
      const set = (n, v, dir) => {
        if (seen[n] !== stamp || v < g[n]) {
          seen[n] = stamp; g[n] = v; via[n] = -1 - (k * 2 + dir);
          this.push(v + far(nx[n] - x1, nz[n] - z1) * hk, n);
        }
      };
      set(eb[c.e], pen + (len[c.e] - c.s) * w, 1);
      if (!oneway(c.e)) set(ea[c.e], pen + c.s * w, 0);
      // salida y llegada en la misma arista: se va derecho por ella
      to.forEach((t, j) => {
        if (t.e !== c.e || (oneway(c.e) && t.s < c.s)) return;
        const v = pen + t.d * PEN + Math.abs(t.s - c.s) * w;
        if (v < best) { best = v; bestEnd = { n: -1, k: j, sf: k }; }
      });
    });
    while (this.hs) {
      const f = this.hf[0], n = this.pop();
      if (f >= best) break;
      if (done[n] === stamp) continue; // cada cruce se despacha una sola vez
      done[n] = stamp;
      const gn = g[n];
      if (goalSeen[n] === stamp && gn + goal[n] < best) { best = gn + goal[n]; bestEnd = { n, k: goalVia[n] >> 1, dir: goalVia[n] & 1 }; }
      for (let i = st[n], ie = st[n + 1]; i < ie; i++) {
        const e = adj[i];
        if (!use(e)) continue;
        const fwd = ea[e] === n;
        if (!fwd && oneway(e)) continue;
        const m = fwd ? eb[e] : ea[e];
        if (m === n || done[m] === stamp) continue;
        const v = gn + cost(e);
        if (seen[m] === stamp && v >= g[m]) continue;
        seen[m] = stamp; g[m] = v; via[m] = fwd ? e * 2 : e * 2 + 1;
        this.push(v + far(nx[m] - x1, nz[m] - z1) * hk, m);
      }
    }
    if (!bestEnd) return null;
    // se arma la línea de atrás para adelante
    const out = [];
    const t = to[bestEnd.k];
    if (bestEnd.n < 0) {
      const c = from[bestEnd.sf];
      this.slice(c.e, c.s, t.s, out);
    } else {
      const chain = []; // aristas (·2 + 1 si van al revés) desde la salida hasta el cruce final
      let n = bestEnd.n, guard = 0;
      while (via[n] >= 0 && guard++ < 200000) { chain.push(via[n]); const e = via[n] >> 1; n = via[n] & 1 ? eb[e] : ea[e]; }
      const sk = -1 - via[n], c = from[sk >> 1];
      this.slice(c.e, c.s, sk & 1 ? len[c.e] : 0, out);
      for (let i = chain.length - 1; i >= 0; i--) { const e = chain[i] >> 1; chain[i] & 1 ? this.slice(e, len[e], 0, out) : this.slice(e, 0, len[e], out); }
      this.slice(t.e, bestEnd.dir ? len[t.e] : 0, t.s, out);
    }
    if (out.length < 4) out.push(t.x, t.z, t.x, t.z);
    const pts = Float32Array.from(out);
    const cum = new Float32Array(pts.length / 2);
    for (let i = 1; i < cum.length; i++) cum[i] = cum[i - 1] + Math.hypot(pts[i * 2] - pts[i * 2 - 2], pts[i * 2 + 1] - pts[i * 2 - 1]);
    return { pts, cum, len: cum[cum.length - 1], mode, endGap: t.d };
  }

  // agrega a «out» los puntos de la arista e entre los metros s0 y s1 (s1 < s0: al revés)
  slice(e, s0, s1, out) {
    const { pts, off } = this;
    const rev = s1 < s0, lo = rev ? s1 : s0, hi = rev ? s0 : s1;
    const tmp = [];
    let s = 0;
    for (let p = off[e] * 2, pe = off[e + 1] * 2 - 2; p < pe; p += 2) {
      const ax = pts[p], az = pts[p + 1], bx = pts[p + 2], bz = pts[p + 3], L = Math.hypot(bx - ax, bz - az), s2 = s + L;
      if (s2 >= lo && s <= hi && L > 0) {
        if (!tmp.length) { const t = Math.max(0, (lo - s) / L); tmp.push(ax + (bx - ax) * t, az + (bz - az) * t); }
        const t = Math.min(1, (hi - s) / L);
        tmp.push(ax + (bx - ax) * t, az + (bz - az) * t);
      }
      s = s2;
    }
    if (!tmp.length) return;
    const add = (x, z) => { const n = out.length; if (n && Math.abs(out[n - 2] - x) < 0.05 && Math.abs(out[n - 1] - z) < 0.05) return; out.push(x, z); };
    if (rev) for (let i = tmp.length - 2; i >= 0; i -= 2) add(tmp[i], tmp[i + 1]);
    else for (let i = 0; i < tmp.length; i += 2) add(tmp[i], tmp[i + 1]);
  }
}

export class Ruta {
  constructor({ getPlayer, url = './data/rutas.json', fetchJSON = null } = {}) {
    this.getPlayer = getPlayer; this.url = url; this.fetchJSON = fetchJSON;
    this.net = null; this.loading = null; this.failed = false;
    this.dest = null; this.dx = 0; this.dz = 0;
    this.r = null; // la ruta vigente: { pts, cum, len, mode }
    this.i = 0; this.s = 0; this.ax = 0; this.az = 0; // tramo, metros recorridos y punto de la ruta donde vas
    this.off = 0; this.offMin = 0; this.offT = 0; this.wait = 0; this.t = 0; this.modeT = 0;
    this.none = false; this.noneX = 0; this.noneZ = 0; // no hubo camino desde ahí
    this.calcs = 0; this.lastMs = 0; // para las pruebas
    this.onChange = null; // main.js: el mapa grande se vuelve a pintar
  }

  load() {
    if (this.net || this.loading) return this.loading;
    const get = this.fetchJSON || ((u) => fetch(u).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }));
    this.loading = get(this.url).then((d) => new RouteNet(d, true).finish()).then((net) => {
      this.net = net;
      this.loading = null;
      if (this.dest) this.calc();
    }).catch((e) => { console.error(e); this.loading = null; this.failed = true; });
    return this.loading;
  }

  // destino nuevo (o null para quitarlo): la ruta sale en seguida, también con el juego en pausa por el mapa
  setDest(d) {
    this.dest = d || null;
    this.r = null; this.none = false; this.offT = 0; this.wait = 0;
    if (!d) { this.changed(); return; }
    this.dx = d.x; this.dz = d.z;
    if (this.net) this.calc(); else { this.load(); this.changed(); }
  }

  changed() { if (this.onChange) this.onChange(); }

  calc() {
    const pl = this.getPlayer && this.getPlayer(), d = this.dest, net = this.net;
    if (!pl || !d || !net) return;
    const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
    const x = pl.pos.x, z = pl.pos.z, mode = pl.vehicle ? 'car' : 'foot';
    let r = net.route(x, z, d.x, d.z, mode);
    // en carro sin camino legal (una calle de una vía sin salida, un sitio solo para peatones): por donde se pueda
    if (!r && mode === 'car') { r = net.route(x, z, d.x, d.z, 'any'); if (r) r.mode = 'car'; }
    this.calcs++;
    this.lastMs = (typeof performance !== 'undefined' ? performance.now() : 0) - t0;
    this.r = r; this.dx = d.x; this.dz = d.z; this.mode = mode;
    this.none = !r; this.noneX = x; this.noneZ = z;
    this.i = 0; this.s = 0; this.offT = 0; this.wait = 2;
    if (r) { this.ax = r.pts[0]; this.az = r.pts[1]; this.off = this.offMin = Math.hypot(x - this.ax, z - this.az); }
    this.changed();
  }

  // metros que faltan por la ruta (más lo que haya del último punto de calle al destino); -1 si no hay ruta
  get left() {
    const r = this.r;
    return r ? Math.max(0, r.len - this.s) + r.endGap + this.off : -1;
  }

  // cada cuadro (hud.update): avanza por la ruta y decide si hay que calcularla otra vez
  update(dt, player, dest) {
    if (dest !== this.dest) { this.setDest(dest); return; }
    if (!dest) return;
    this.t -= dt; this.wait -= dt;
    if (this.t > 0) return;
    const step = 0.2 - this.t; // tiempo desde la revisión anterior
    this.t = 0.2;
    if (!this.net) return;
    const x = player.pos.x, z = player.pos.z;
    // el destino se movió (el trabajo siguiente, un blanco que se mueve)
    if (Math.hypot(dest.x - this.dx, dest.z - this.dz) > 25) { if (this.wait <= 0) this.calc(); return; }
    const mode = player.vehicle ? 'car' : 'foot';
    if (mode !== this.mode) {
      // al subir o bajar del carro cambia por dónde se puede ir (espera un momento: la animación de subir)
      this.modeT += step;
      if (this.modeT > 0.6) { this.modeT = 0; this.calc(); }
      return;
    }
    this.modeT = 0;
    const r = this.r;
    if (!r) {
      // sin camino desde donde se calculó: se prueba otra vez al moverse un trecho
      if (this.none && this.wait <= 0 && Math.hypot(x - this.noneX, z - this.noneZ) > 120) this.calc();
      return;
    }
    // punto de la ruta más cercano, buscando desde donde ibas hasta unos 300 m más adelante (y un poco atrás)
    const p = r.pts, cum = r.cum, n = cum.length;
    let i0 = this.i;
    while (i0 > 0 && cum[i0] > this.s - 40) i0--;
    let bd = Infinity, bi = this.i, bs = this.s, bx = this.ax, bz = this.az;
    for (let i = i0; i < n - 1 && cum[i] < this.s + 300; i++) {
      const ax = p[i * 2], az = p[i * 2 + 1], dx = p[i * 2 + 2] - ax, dz = p[i * 2 + 3] - az, l2 = dx * dx + dz * dz;
      let t = l2 ? ((x - ax) * dx + (z - az) * dz) / l2 : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = ax + dx * t, qz = az + dz * t, d = Math.hypot(x - qx, z - qz);
      if (d < bd - 0.01) { bd = d; bi = i; bs = cum[i] + Math.sqrt(l2) * t; bx = qx; bz = qz; }
    }
    this.i = bi; this.s = bs; this.ax = bx; this.az = bz; this.off = bd;
    if (bd < this.offMin) this.offMin = bd;
    // desviado: lejos de la ruta, y más lejos que cuando se calculó (si empezaste en medio de un parque, no cuenta)
    const lim = Math.max(mode === 'car' ? 38 : 26, this.offMin + 22);
    if (bd > lim) {
      this.offT += step;
      if (this.offT > 0.7 && this.wait <= 0) this.calc();
    } else this.offT = 0;
  }

  // dibuja lo que falta de la ruta con move(x, z) y line(x, z); si se da (cx, cz, R), solo los tramos que
  // tocan el cuadro de R metros alrededor (un tramo recto largo puede cruzarlo con las dos puntas afuera)
  trace(move, line, cx, cz, R) {
    const r = this.r;
    if (!r) return false;
    const p = r.pts, n = p.length / 2, clip = R !== undefined;
    let pen = false, px = this.ax, pz = this.az;
    for (let i = this.i + 1; i < n; i++) {
      const x = p[i * 2], z = p[i * 2 + 1];
      const show = !clip || ((px < x ? px : x) < cx + R && (px > x ? px : x) > cx - R && (pz < z ? pz : z) < cz + R && (pz > z ? pz : z) > cz - R);
      if (show) { if (!pen) { move(px, pz); pen = true; } line(x, z); } else pen = false;
      px = x; pz = z;
    }
    return true;
  }

  // último punto de la ruta (sobre la calle); de ahí al destino va una línea punteada
  get end() {
    const r = this.r;
    return r ? [r.pts[r.pts.length - 2], r.pts[r.pts.length - 1]] : null;
  }
}

// «350 m» o «2,4 km»
export function metros(m) {
  return m < 1000 ? Math.max(10, Math.round(m / 10) * 10) + ' m' : (m / 1000).toFixed(1).replace('.', ',') + ' km';
}
