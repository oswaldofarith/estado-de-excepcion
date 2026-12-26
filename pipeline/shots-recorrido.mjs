// Recorrido del mapa entero en busca de cosas en media calle, con el juego de verdad en un Chromium sin pantalla.
//  - MODO=choques: recorre el mapa por paradas (PARTE=i/n reparte las paradas entre varios trabajos), carga los
//    cuadros y los lugares hechos a mano de cada parada y prueba el centro y los carriles de cada calle manejable
//    contra los sólidos del juego (casas, muros, postes con choque, agua). Escribe choques-i.json y una captura
//    desde arriba de los peores sitios.
//  - MODO=vistas: capturas de la lista pipeline/recorrido-vistas.json (lo que ve el jugador y una vista desde
//    arriba), con los triángulos y las llamadas de dibujo de cada lugar, en computadora y en teléfono.
// Uso (con el juego servido en BASE): MODO=choques PARTE=0/6 node pipeline/shots-recorrido.mjs carpeta
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const MODO = process.env.MODO || 'choques';
const [PI, PN] = (process.env.PARTE || '0/1').split('/').map(Number);
const TOP = +(process.env.TOP || 10);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const waitFor = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };

async function open(ctxOpts, q) {
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('pageerror: ' + String(e).slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
  await page.goto(base + q, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 300000 });
  if (ctxOpts.hasTouch) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(3000);
  await page.evaluate(() => { const t = window.__gye.missions && window.__gye.missions.talk; if (t && t.isOpen) t.close(); });
  return { ctx, page, errs };
}

// lleva al personaje a (x, z), carga los cuadros y arma los lugares hechos a mano de alrededor
const goTo = (page, x, z, R, free = true) => page.evaluate(async ([x, z, R, free]) => {
  const g = window.__gye, w = g.world, p = g.player;
  if (p.vehicle) p.toggleCar();
  p.entering = null;
  if (R) w.radius = R;
  const load = async (x, z) => {
    const t0 = performance.now();
    w.frameBudget = 12;
    for (;;) {
      w.update(x, z);
      if (!w.pending || performance.now() - t0 > 40000) break;
      await new Promise((r) => setTimeout(r, 0));
    }
    w.frameBudget = 1;
  };
  p.pos.x = x; p.pos.z = z; if (p.sync) p.sync();
  await load(x, z);
  let err = null;
  try { g.landmarks.north.prepare(x, z, R || 300); } catch (e) { err = String(e); }
  if (free) {
    let px = x, pz = z;
    search: for (let rr = 0; rr < 120; rr += 4) for (let a = 0; a < 12; a++) {
      const xx = x + Math.cos((a / 12) * Math.PI * 2) * rr, zz = z + Math.sin((a / 12) * Math.PI * 2) * rr;
      if (!w.blocked(xx, zz, 1)) { px = xx; pz = zz; break search; }
    }
    p.pos.x = px; p.pos.z = pz; if (p.sync) p.sync();
  }
  return { pending: w.pending, err };
}, [x, z, R, free]);

// captura con una cámara propia: desde (x + dx, alto, z + dz) mirando a (x, z)
const aerial = async (page, x, z, h = 45, d = 40, ang = 0.8) => {
  const data = await page.evaluate(([x, z, h, d, ang]) => {
    const g = window.__gye, T = g.camera.constructor, cam = new T(50, innerWidth / innerHeight, 0.5, 3000);
    if (g.world.forest && g.world.forest.uni) g.world.forest.uni.uTreeP.value.set(0, 1e5, 0);
    const y = g.suelo.heightAt(x, z) || 0;
    cam.position.set(x + Math.cos(ang) * d, y + h, z + Math.sin(ang) * d);
    cam.lookAt(x, y, z);
    const r = g.renderer, fn = r.__render || r.render;
    fn.call(r, g.scene, cam);
    return r.domElement.toDataURL('image/jpeg', 0.72);
  }, [x, z, h, d, ang]);
  return Buffer.from(data.split(',')[1], 'base64');
};

// ---------- choques: calles contra sólidos ----------
async function choques() {
  const { page, errs } = await open({ viewport: { width: 960, height: 600 } }, '?hora=11&lluvia=no&en=malecon9deoctubre');
  // paradas: una cada 700 m donde el mapa tiene cuadros, en serpentina
  const stops = await page.evaluate(() => {
    const w = window.__gye.world, C = w.C, S = 700, set = new Map();
    for (const k of Object.keys(w.manifest.chunks)) {
      const [i, j] = k.split('_').map(Number);
      const a = Math.floor(((i + 0.5) * C) / S), b = Math.floor(((j + 0.5) * C) / S);
      set.set(a + '_' + b, [a, b]);
    }
    const l = [...set.values()].sort((p, q) => p[0] - q[0] || (p[0] % 2 ? q[1] - p[1] : p[1] - q[1]));
    return l.map(([a, b]) => [(a + 0.5) * S, (b + 0.5) * S]);
  });
  const n0 = Math.floor((stops.length * PI) / PN), n1 = Math.floor((stops.length * (PI + 1)) / PN);
  const mine = stops.slice(n0, n1);
  console.log(`paradas ${stops.length}, esta parte ${n0}..${n1 - 1}`);
  // sin dibujar mientras se recorre (el dibujo por software es lo más lento)
  await page.evaluate(() => { const r = window.__gye.renderer; r.__render = r.render; r.render = () => {}; });
  const hits = [];
  let chunks = 0, roadsN = 0;
  const t0 = Date.now();
  for (let s = 0; s < mine.length; s++) {
    const [x, z] = mine[s];
    const st = await goTo(page, x, z, 700, false);
    if (st.err) console.log('lugares:', st.err);
    await page.waitForTimeout(60);
    const r = await page.evaluate(([x, z]) => {
      const g = window.__gye, w = g.world, C = w.C, B = w.bounds;
      const DRIVE = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link', 'residential', 'unclassified', 'living_street', 'service', 'road']);
      const done = window.__aud || (window.__aud = new Set());
      const hits = [];
      let chunks = 0, roads = 0;
      const pos = { x: 0, z: 0 }, o = { x: 0, z: 0, hit: false };
      for (const ch of w.chunks.values()) {
        if (ch.state !== 'built' || done.has(ch.key) || !ch.data || ch.data.bare) continue;
        if (Math.hypot((ch.i + 0.5) * C - x, (ch.j + 0.5) * C - z) > 560) continue;
        let ok = true;
        for (let di = -1; di <= 1 && ok; di++) for (let dj = -1; dj <= 1; dj++) {
          const k = `${ch.i + di}_${ch.j + dj}`;
          if (k in w.manifest.chunks) { const c = w.chunks.get(k); if (!c || c.state !== 'built') { ok = false; break; } }
        }
        if (!ok) continue;
        done.add(ch.key); chunks++;
        ch.data.roads.forEach((r, ri) => {
          if (!DRIVE.has(r.t) || r.u || r.e) return;
          roads++;
          const offs = r.w >= 7 ? [0, -r.w / 4, r.w / 4] : [0];
          for (let i = 0; i + 3 < r.p.length; i += 2) {
            const ax = r.p[i], az = r.p[i + 1], dx = r.p[i + 2] - ax, dz = r.p[i + 3] - az, L = Math.hypot(dx, dz);
            if (L < 0.01) continue;
            const n = Math.max(1, Math.ceil(L / 2.5)), nx = -dz / L, nz = dx / L;
            for (let k = 0; k <= n; k++) for (const off of offs) {
              const px = ax + (dx * k) / n + nx * off, pz = az + (dz * k) / n + nz * off;
              if (px < B.minX + 3 || px > B.maxX - 3 || pz < B.minZ + 3 || pz > B.maxZ - 3) continue;
              pos.x = px; pos.z = pz;
              w.collide(pos, 0.7, o);
              const inW = w.inWater(px, pz), wet = !r.b && inW, inB = !inW && w.blocked(px, pz);
              if (!o.hit && !wet && !inB) continue;
              // b: dentro de una casa del mapa; a: en el agua; si no, un muro u otro sólido suelto
              let kind = 's';
              if (wet) kind = 'a';
              else if (inB) kind = 'b';
              else { for (let a = -1; a <= 1 && kind === 's'; a++) for (let b = -1; b <= 1; b++) { const c = w.chunks.get(`${Math.floor(px / C) + a}_${Math.floor(pz / C) + b}`); if (c && c.solid && c.solid.some((q) => px >= q.x0 - 0.7 && px <= q.x1 + 0.7 && pz >= q.z0 - 0.7 && pz <= q.z1 + 0.7)) { kind = 'b'; break; } } }
              hits.push([Math.round(px * 10) / 10, Math.round(pz * 10) / 10, kind, off ? 1 : 0, r.t, r.w, r.n || '', ch.key, r.b ? 1 : 0]);
            }
          }
        });
      }
      return { hits, chunks, roads };
    }, [x, z]);
    hits.push(...r.hits); chunks += r.chunks; roadsN += r.roads;
    if (s % 10 === 0) console.log(`parada ${s + 1}/${mine.length} (${Math.round(x)}, ${Math.round(z)}) cuadros ${chunks} calles ${roadsN} choques ${hits.length} · ${Math.round((Date.now() - t0) / 1000)} s`);
  }
  // sitios: choques agrupados en celdas de 30 m; los de casas del mapa (b) aparte de muros y sólidos sueltos (s) y agua (a)
  const cells = new Map();
  for (const h of hits) {
    const k = Math.floor(h[0] / 30) + '_' + Math.floor(h[1] / 30) + h[2];
    let c = cells.get(k);
    if (!c) cells.set(k, (c = { n: 0, c0: 0, x: 0, z: 0, kind: h[2], t: h[4], name: h[6] }));
    c.n++; c.x += h[0]; c.z += h[1]; if (!h[3]) c.c0++;
  }
  const sites = [...cells.values()].map((c) => ({ ...c, x: Math.round(c.x / c.n), z: Math.round(c.z / c.n) })).sort((a, b) => b.c0 - a.c0 || b.n - a.n);
  fs.writeFileSync(`${out}/choques-${PI}.json`, JSON.stringify({ part: [PI, PN], stops: mine.length, chunks, roads: roadsN, hits, sites, errs: [...new Set(errs)].slice(0, 40) }));
  console.log(`cuadros ${chunks}, calles ${roadsN}, choques ${hits.length}, sitios ${sites.length}`);
  // capturas desde arriba de los peores sitios que no son casas del mapa (esos salen del análisis de datos) ni agua
  await page.evaluate(() => { const r = window.__gye.renderer; r.render = r.__render; });
  const pick = [...sites.filter((s) => s.kind === 's' && s.c0 >= 2).slice(0, TOP), ...sites.filter((s) => s.kind === 'b' && s.c0 >= 3).slice(0, 4), ...sites.filter((s) => s.kind === 'a' && s.c0 >= 3).slice(0, 3)];
  for (const s of pick) {
    await goTo(page, s.x, s.z, 400, true);
    await page.waitForTimeout(1500);
    fs.writeFileSync(`${out}/sitio-${PI}-${s.kind}-${s.x}_${s.z}.jpg`, await aerial(page, s.x, s.z, 42, 34, 0.9));
  }
  await page.context().close();
}

// ---------- vistas: lo que ve el jugador y desde arriba ----------
async function vistas() {
  const list = JSON.parse(fs.readFileSync(new URL('./recorrido-vistas.json', import.meta.url)));
  const rep = [];
  for (const [size, opts] of [['pc', { viewport: { width: 1280, height: 720 } }], ['tel', { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }]]) {
    const only = process.env.TAM;
    if (only && only !== size) continue;
    const { page, errs } = await open(opts, '?hora=11&lluvia=no&en=malecon9deoctubre');
    let hora = 11;
    for (const v of list) {
      if (process.env.SOLO && !v[process.env.SOLO]) continue; // SOLO=peso o SOLO=r2: solo las vistas con esa marca
      if (size === 'tel' && !v.tel) continue;
      const e0 = errs.length;
      const pos = await page.evaluate((v) => { const g = window.__gye; if (v.k) { const p = g.landmarks.pos[v.k]; return p ? [p[0], p[1]] : null; } return [v.x, v.z]; }, v);
      if (!pos) { console.log('sin lugar', v.k); rep.push({ size, n: v.n || v.k, falta: 1 }); continue; }
      const h = v.hora ?? 11;
      if (h !== hora) { await page.evaluate((h) => { const d = window.__gye.daynight; d.hour = h; d.apply(); }, h); hora = h; }
      await goTo(page, pos[0], pos[1], 0, true);
      await page.waitForTimeout(v.espera || 3500);
      const st = await page.evaluate(() => { const g = window.__gye, p = g.player, i = g.renderer.info.render; return { x: Math.round(p.pos.x), z: Math.round(p.pos.z), tri: i.triangles, calls: i.calls, veh: g.traffic.vehicles.length, geo: g.renderer.info.memory.geometries, tex: g.renderer.info.memory.textures, blocked: g.world.blocked(p.pos.x, p.pos.z) }; });
      // ¿en qué se van los triángulos? Las mallas más pesadas de la escena en ese lugar (para la nota de rendimiento)
      if (v.peso) st.peso = await page.evaluate(() => {
        const g = window.__gye, l = [];
        let scene = g.scene; if (!scene) { scene = g.world.scene || g.player.mesh; while (scene && scene.parent) scene = scene.parent; }
        if (!scene) return null;
        scene.traverseVisible((o) => {
          if (!(o.isMesh || o.isPoints || o.isLine) || !o.geometry) return;
          const ge = o.geometry, n = (ge.index ? ge.index.count : ge.attributes.position ? ge.attributes.position.count : 0) / 3;
          const inst = o.isInstancedMesh ? o.count : ge.isInstancedBufferGeometry ? ge.instanceCount : 1;
          let nm = o.name, q = o.parent; for (let d = 0; !nm && q && d < 4; d++, q = q.parent) nm = q.name;
          const d = Math.round(Math.hypot((o.matrixWorld.elements[12] || 0) - g.player.pos.x, (o.matrixWorld.elements[14] || 0) - g.player.pos.z));
          // de qué tamaño es y de qué color: una malla de toda la ciudad se dibuja entera en cada cuadro
          if (!ge.boundingBox) ge.computeBoundingBox();
          const bb = ge.boundingBox, mt = Array.isArray(o.material) ? o.material[0] : o.material;
          const caja = bb ? [bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z, (bb.max.x + bb.min.x) / 2, (bb.max.z + bb.min.z) / 2].map(Math.round).join(',') : '';
          const col = mt && mt.color ? '#' + mt.color.getHexString() : '';
          l.push([Math.round(n * (isFinite(inst) ? inst : 1)), nm || o.type, o.material && (o.material.name || o.material.type), o.castShadow ? 's' : '', o.frustumCulled ? '' : 'sin-descarte', d, caja, col + (mt && mt.vertexColors ? ' vc' : '') + (mt && mt.map ? ' tex' : '') + (mt && mt.transparent ? ' tr' : ''), Object.keys(ge.attributes).join('+'), (() => {
            // muestras: dónde están y de qué color son algunos vértices (o instancias), para saber qué malla es
            const P = ge.attributes.position, Cc = ge.attributes.color, out = [];
            if (o.isInstancedMesh) { out.push('inst ' + o.count); const im = o.instanceMatrix.array; for (const k of [0, o.count >> 1, o.count - 1]) out.push([im[k * 16 + 12], im[k * 16 + 13], im[k * 16 + 14]].map(Math.round).join(',')); }
            if (P) for (const k of [0, P.count >> 2, P.count >> 1, (P.count * 3) >> 2, P.count - 1]) out.push([P.getX(k), P.getY(k), P.getZ(k)].map((q) => Math.round(q * 10) / 10).join(',') + (Cc ? ' #' + [Cc.getX(k), Cc.getY(k), Cc.getZ(k)].map((q) => Math.round(Math.max(0, Math.min(1, q)) * 255).toString(16).padStart(2, '0')).join('') : ''));
            out.push('hijo ' + (o.parent ? o.parent.children.indexOf(o) + '/' + o.parent.children.length + ' de ' + (o.parent.type || '') : ''), 'ro ' + o.renderOrder, o.receiveShadow ? 'recibe' : '');
            return out.join(' ; ');
          })()]);
        });
        l.sort((a, b) => b[0] - a[0]);
        return { mallas: l.length, total: l.reduce((s, x) => s + x[0], 0), top: l.slice(0, 14) };
      });
      const name = (v.n || v.k).replace(/[^a-z0-9-]/gi, '');
      try { await page.screenshot({ path: `${out}/${size}-${name}-juego.jpg`, type: 'jpeg', quality: 68, timeout: 90000 }); } catch (e) { console.log('sin captura', name); }
      if (size === 'pc' || v.telArriba) fs.writeFileSync(`${out}/${size}-${name}-arriba.jpg`, await aerial(page, pos[0], pos[1], v.h || 60, v.d || 70, v.a ?? 0.8));
      const ne = [...new Set(errs.slice(e0))].slice(0, 3);
      rep.push({ size, n: v.n || v.k, ...st, errs: ne });
      console.log(`${ne.length ? 'FALLA' : 'ok  '} [${size}] ${v.n || v.k} ${JSON.stringify(st)} ${ne[0] || ''}`);
    }
    await page.context().close();
  }
  fs.writeFileSync(`${out}/vistas.json`, JSON.stringify(rep, null, 1));
}

try { if (MODO === 'vistas') await vistas(); else await choques(); } catch (e) { console.log('ERROR', e); process.exitCode = 1; }
await browser.close();
