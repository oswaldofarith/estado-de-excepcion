// El antes y el después de cómo se paran todos, los movimientos del protagonista y cómo corre, en un Chromium sin pantalla.
// Uso: BASE=<juego nuevo> ANTES=<juego de antes> node pipeline/shots-protagonista.mjs capturas parados <n>/<de> | movs <pc|tel> | corre <pc|tel> | solo <pc|tel>
import { chromium } from 'playwright';
import fs from 'node:fs';

const [out = 'capturas', que = 'parados', cual = '0/1'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const NUEVO = process.env.BASE || 'http://localhost:4173/', ANTES = process.env.ANTES || 'http://localhost:4174/', tel = cual === 'tel';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${name} ${extra}`); return ok; };
const guarda = (name, u) => u && fs.writeFileSync(`${out}/${name}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
const pagina = async (url) => {
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1200, height: 760 } });
  const p = await ctx.newPage(), er = []; p.setDefaultTimeout(200000);
  p.on('pageerror', (e) => er.push(String(e.stack || e).slice(0, 300)));
  p.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load/.test(m.text())) er.push(m.text().slice(0, 600)); });
  await p.goto(url, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  return { p, er, ctx };
};
const abre = async (base) => {
  const { p, er, ctx } = await pagina(base + '?admin&hora=11');
  await p.waitForFunction(() => !document.getElementById('admin').classList.contains('hidden'), null, { timeout: 10000 }).catch(() => {});
  const toca = async (s) => { await p.evaluate((q) => { const e = document.querySelector(q); if (e) e.scrollIntoView({ block: 'center', inline: 'center' }); }, s); if (tel) await p.tap(s); else await p.click(s); await p.waitForTimeout(300); };
  await toca('#admin [data-tab="ped"]');
  return { p, er, toca, ctx };
};
const fijo = (p) => p.evaluate(() => {
  const A = window.__gye.admin; cancelAnimationFrame(A.raf); // el visor queda quieto: los cuadros se dan a mano
  window.__gira = (k) => { for (let i = 0; i < k; i++) A.tick(1 / 30); };
  window.__cam = (a, W, H, el = 0, pies = false, manos = false) => { const r = A.renderer, c = A.camera, b = A.personBox, alto = b ? b.max.y : 2.7, k = alto / 2.65, R = 7.4 * k; if (r.domElement.width !== W || r.domElement.height !== H) { r.setPixelRatio(1); r.setSize(W, H, false); } c.clearViewOffset(); c.fov = 26; c.aspect = W / H; c.near = 0.1; c.far = 100; c.position.set(Math.cos(a) * R * Math.cos(el), 1.45 * k + R * Math.sin(el), Math.sin(a) * R * Math.cos(el)); c.lookAt(0, 1.32 * k * Math.cos(el), 0); if (pies) { c.fov = 9.5; c.position.y = 1.1 * k; c.lookAt(0, 0.42 * k, 0); } if (manos) { c.fov = 13; c.position.y = 1.75 * k; c.lookAt(0, 1.62 * k, 0); } c.updateProjectionMatrix(); r.render(A.scene, c); return r.domElement; };
});

if (que === 'parados') {
  const [n, de] = cual.split('/').map(Number);
  for (const [lado, base] of [['antes', ANTES], ['despues', NUEVO]]) {
    const { p, er, ctx } = await abre(base); await fijo(p);
    const ids = (await p.evaluate(() => window.__gye.admin.catalog().filter((i) => i.tab === 'ped' && !i.mil && !i.umo).map((i) => [i.id, i.name]))).filter((_, i) => i % de === n);
    for (const [id, name] of ids) {
      const listo = await p.evaluate(async (id) => {
        const A = window.__gye.admin, it = A.catalog().find((i) => i.id === id); A.view.pose = null; A.view.walk = false; A.show(it); cancelAnimationFrame(A.raf);
        for (let k = 0; k < 120; k++) { window.__gira(1); let hay = !!it.kind || !!it.hero || ((it.officer || it.hail) && k > 3); if (it.mil || it.umo) { A.scene.traverse((o) => { if (o.isMesh && o.visible && o.geometry.isInstancedBufferGeometry && o.geometry.instanceCount > 0) hay = true; }); } else if (A.p3d) hay = A.p3d.gente.length > 0; else A.holder.traverse((o) => { if (o.isSkinnedMesh) hay = true; }); if (hay && k > 2) return true; await new Promise((r) => setTimeout(r, 250)); }
        return false;
      }, id);
      if (!check(`${lado}: ${name} llega`, listo)) continue;
      guarda(`parado-${id.replace(':', '-')}-${lado}`, await p.evaluate(() => { const w = 260, h = 433, q = document.createElement('canvas'); q.width = w * 2; q.height = h; const x = q.getContext('2d'); window.__gira(45); [0.1, Math.PI / 2 + 0.1].forEach((a, i) => x.drawImage(window.__cam(a, 520, 866), i * w, 0, w, h)); return q.toDataURL('image/jpeg', 0.92); }));
    }
    check(`${lado}: sin errores`, !er.length, er.slice(0, 2).join(' | ')); await ctx.close();
  }
}
if (que === 'movs') {
  const { p, er, toca } = await abre(NUEVO), foto = (n) => p.screenshot({ path: `${out}/${cual}-${n}.png`, timeout: 90000 }).catch((e) => check('foto ' + n, false, String(e).slice(0, 200)));
  const M = [['combo', [0.35, 0.72, 1, 1.3, 1.75, 2.3]], ['patada', [0.4, 0.75, 0.86, 0.94, 1.12, 1.5]], ['reloj', [0.2, 0.4, 0.8, 1.6, 2.4, 3.2]], ['barba', [0.25, 0.5, 0.9, 1.3, 1.7, 2.3]], ['chaqueta', [0.2, 0.45, 0.9, 1.5, 2, 2.6]], ['celular', [0.2, 0.45, 0.9, 1.6, 2.4, 3.2]], ['cielo', [0.2, 0.5, 0.9, 1.6, 2.4, 3.2]], ['brazos', [0.15, 0.3, 0.45, 0.6, 0.9, 2]]];
  await toca('#admin [data-id="p3d:hincha-barcelona"] .txt'); check('otra persona no tiene los movimientos del protagonista', await p.evaluate(() => document.querySelectorAll('#admin [data-pose]').length === 14));
  await toca('#admin [data-id="hero"] .txt'); await p.waitForTimeout(1500); await foto('panel-parado');
  check('el protagonista: sus cuatro y las catorce', await p.evaluate(() => document.querySelectorAll('#admin [data-pose]').length === 18), await p.evaluate(() => [...document.querySelectorAll('#admin [data-pose]')].map((b) => b.textContent.trim()).join(', ')));
  for (const [id, T] of M) {
    await toca(`#admin [data-pose="${id}"]`);
    check(`${cual}: ${id} se escoge y se ve su botón`, await p.evaluate((k) => { const A = window.__gye.admin, b = document.querySelector(`#admin [data-pose="${k}"]`), r = b.getBoundingClientRect(); return A.view.pose === k && b.classList.contains('on') && r.left >= -1 && r.right <= innerWidth + 1; }, id));
    const en = { combo: 0.72, patada: 0.92, reloj: 1.6, barba: 1.2, chaqueta: 1.5 }[id];
    await p.evaluate(([id, en]) => { const A = window.__gye.admin; cancelAnimationFrame(A.raf); A.view.pose = null; for (let k = 0; k < 60; k++) A.tick(1 / 30); A.view.pose = id; for (let t = 0; t < en; t += 1 / 60) A.tick(1 / 60); }, [id, en]); await foto(`panel-${id}`);
  }
  await fijo(p);
  for (const [id, T] of M) {
    guarda(`${cual}-tira-${id}`, await p.evaluate(([id, T]) => {
      const A = window.__gye.admin, w = 300, h = 400, q = document.createElement('canvas'); q.width = w * T.length; q.height = h * 2; const x = q.getContext('2d'); A.view.pose = null; window.__gira(60); A.view.pose = id; let t = 0;
      T.forEach((T1, i) => { for (; t < T1; t += 1 / 60) A.tick(1 / 60); [0.45, id === 'patada' ? Math.PI / 2 : -0.5].forEach((a, f) => x.drawImage(window.__cam(a, 600, 800), i * w, f * h, w, h)); }); A.view.pose = id; return q.toDataURL('image/jpeg', 0.92);
    }, [id, T]));
  }
  check('sin errores', !er.length, er.slice(0, 2).join(' | '));
}
if (que === 'corre') {
  // en el visor del panel, con la cámara quieta: ocho momentos del paso, de frente, de lado y por detrás, y de cerca las manos (de frente y de lado) y los pies (por delante y por detrás)
  for (const [lado, base] of [['antes', ANTES], ['despues', NUEVO]]) {
    const { p, er, ctx } = await abre(base); await fijo(p);
    for (const [quien, id] of [['tuyo', 'hero'], ['hincha', 'p3d:hincha-barcelona'], ['mujer', 'p3d:mujer-curvilinea']]) for (const andar of ['corre', 'camina']) {
      const r = await p.evaluate(async ([id, andar]) => {
        const A = window.__gye.admin, it = A.catalog().find((i) => i.id === id); A.view.pose = null; A.view.walk = false; A.show(it); cancelAnimationFrame(A.raf);
        for (let k = 0; k < 120; k++) { window.__gira(1); if (it.hero ? k > 2 : A.p3d && A.p3d.gente.length) break; await new Promise((q) => setTimeout(q, 250)); }
        A.view.pose = andar === 'corre' ? 'corre' : null; A.view.walk = andar === 'camina'; window.__gira(75);
        let g = null; A.holder.traverse((o) => { if (o.userData && Number.isFinite(o.userData.phase) && !g) g = o; });
        const w = 230, h = 300, n = 8, q = document.createElement('canvas'); q.width = w * n; q.height = h * 7; const x = q.getContext('2d'), T = andar === 'corre' ? 0.72 : 1.1;
        for (let f = 0; f < n; f++) {
          if (g) for (let k = 0; k < 400; k++) { const a = g.userData.phase; A.tick(1 / 240); const b = g.userData.phase, t = f / n; if ((a <= b && a < t + 1e-6 && b >= t) || (a > b && f === 0)) break; } else for (let k = 0; k < 10; k++) A.tick(T / n / 10);
          [[0.02, 0.02], [Math.PI / 2, 0.02], [Math.PI, 0.02], [0.02, 0, false, true], [Math.PI / 2, 0, false, true], [0.02, 0.02, true], [Math.PI, 0.02, true]].forEach(([a, e, z, m], j) => x.drawImage(window.__cam(a, w * 2, h * 2, e, z, m), f * w, j * h, w, h));
        }
        return { u: q.toDataURL('image/jpeg', 0.92), fase: !!g };
      }, [id, andar]).catch((e) => ({ err: String(e).slice(0, 300) }));
      check(`${lado}: ${quien} ${andar}`, !r.err, r.err || (r.fase ? 'por su paso' : 'por tiempo')); guarda(`${cual}-${quien}-${andar}-${lado}`, r.u);
    }
    check(`${lado}: sin errores`, !er.length, er.slice(0, 2).join(' | ')); await ctx.close();
  }
}
if (que === 'corre' || que === 'solo') {
  for (const [lado, base] of que === 'solo' ? [['despues', NUEVO]] : [['antes', ANTES], ['despues', NUEVO]]) {
    const { p, er, ctx } = await pagina(`${base}?en=-300,900&hora=11&vista=baja${tel ? '' : '&calidad=alta'}`);
    if (tel) await p.tap('#play'); else await p.click('#play'); await p.waitForTimeout(6000);
    const donde = await p.evaluate(() => {
      const g = window.__gye, P = g.player, T = g.traffic;
      window.__pinta = (cam) => { const C = g.look.composer; if (!C) return g.renderer.render(g.scene, cam); const ps = C.passes.filter((q) => q.camera === g.camera); ps.forEach((q) => { q.camera = cam; }); C.render(); ps.forEach((q) => { q.camera = g.camera; }); };
      window.__foto = (a, dist, el, w, h, mira = 0.95) => {
        const K = g.gente.k / 0.64, c = g.renderer.domElement, cam = g.camera.clone(), M = P.mesh.position; cam.clearViewOffset(); cam.aspect = c.width / c.height; cam.near = 0.1; cam.far = 1500; cam.fov = (2 * Math.atan(Math.tan((34 * Math.PI) / 360) * Math.max(1, w / h / cam.aspect)) * 180) / Math.PI; cam.updateProjectionMatrix();
        const b = P.heading + a; cam.position.set(M.x + Math.cos(b) * dist * K * Math.cos(el), M.y + 0.95 * K + Math.sin(el) * dist * K, M.z + Math.sin(b) * dist * K * Math.cos(el)); cam.up.set(0, 1, 0); cam.lookAt(M.x, M.y + mira * K, M.z); cam.updateMatrixWorld(true); window.__pinta(cam);
        const l = document.createElement('canvas'), H = Math.min(c.height, (c.width * h) / w), W = (H * w) / h; l.width = w; l.height = h; l.getContext('2d').drawImage(c, (c.width - W) / 2, (c.height - H) / 2, W, H, 0, 0, w, h); return l;
      };
      // la calle más larga y despejada de las que tienen tráfico por aquí; el tráfico se queda quieto y lejos
      const E = new Set(); for (const v of T.vehicles) if (v.ai && v.ai.edge) { E.add(v.ai.edge); for (const n of [v.ai.edge.a, v.ai.edge.b]) for (const e of n.edges) if (e.drive) E.add(e); }
      let mejor = null, nota = -1; for (const e of E) { const mx = (e.a.x + e.b.x) / 2, mz = (e.a.z + e.b.z) / 2, d = Math.hypot(mx - P.pos.x, mz - P.pos.z), t = Math.min(e.len, 90) + Math.min(e.w, 14) * 3 - Math.max(0, d - 150) * 0.5; if (e.len > 35 && !/link|motorway|trunk/.test(e.t) && t > nota) { nota = t; mejor = e; } }
      if (!mejor) return null;
      const e = mejor, dx = (e.b.x - e.a.x) / e.len, dz = (e.b.z - e.a.z) / e.len; T.update = () => {};
      window.__pon = (a, lado, gira) => { P.pos.x = e.a.x + dx * e.len * a - dz * lado * e.w; P.pos.z = e.a.z + dz * e.len * a + dx * lado * e.w; P.heading = Math.atan2(dz, dx) + gira; P.speed = 0; P.gy = null; };
      for (const v of T.vehicles) { const ox = v.pos.x - e.a.x, oz = v.pos.z - e.a.z, l = ox * dx + oz * dz, s = Math.abs(-ox * dz + oz * dx); if (l > -15 && l < e.len + 15 && s < e.w) { v.pos.y = -60; v.pos.x += dz * 400; v.pos.z -= dx * 400; if (v.mesh) v.mesh.position.set(v.pos.x, -60, v.pos.z); if (v.group) v.group.position.set(v.pos.x, -60, v.pos.z); } }
      return { nombre: e.name, largo: e.len, ancho: e.w };
    });
    if (!check(`${lado}: una calle despejada`, !!donde, JSON.stringify(donde))) { await ctx.close(); continue; }
    if (que === 'corre') {
      for (const [andar, corre] of [['corre', true], ['camina', false]]) {
        await p.evaluate(() => window.__pon(0.12, 0.12, 0)); await p.waitForTimeout(3500);
        await p.keyboard.down('KeyW'); if (corre !== (await p.evaluate(() => !!window.__gye.player.running))) await p.keyboard.press('ShiftLeft');
        await p.waitForFunction((c) => !!window.__gye.player.running === c, corre, { timeout: 60000 }).catch(() => {});
        await p.waitForFunction(() => window.__gye.player.speed > 0.05, null, { timeout: 60000 }).catch(() => {});
        const v = await p.evaluate((corre) => { const P = window.__gye.player; for (let k = 0; k < 60; k++) P.update(1 / 60); return P.speed / window.__gye.gente.k; }, corre);
        check(`${lado}: ${andar} por la calle`, corre ? v > 5 : v > 0.7 && v < 5, `a ${v.toFixed(1)} m/s`);
        for (let k = 0; k < 3; k++) { await p.screenshot({ path: `${out}/${cual}-juego-${andar}-${lado}-${k}.png`, timeout: 90000 }).catch(() => {}); await p.waitForTimeout(150); }
        // y corriendo por la calle, visto de frente, de lado y por detrás, en cuatro momentos del paso
        const t = await p.evaluate(() => {
          const P = window.__gye.player, u = P.mesh.userData, w = 420, h = 560, q = document.createElement('canvas'); q.width = w * 4; q.height = h * 3; const x = q.getContext('2d');
          for (let f = 0; f < 4; f++) { for (let k = 0; k < 400; k++) { const a = u.phase; P.update(1 / 120); const b = u.phase, t = (f + 0.5) / 4; if (a <= b && a < t && b >= t) break; } [0.12, Math.PI / 2, Math.PI - 0.12].forEach((a, j) => x.drawImage(window.__foto(a, 5.2, 0.1, w, h, 0.92), f * w, j * h)); }
          return { u: q.toDataURL('image/jpeg', 0.92) };
        }).catch((e) => ({ err: String(e).slice(0, 300) }));
        check(`${lado}: ${andar} en la calle, de los tres lados`, !t.err, t.err); guarda(`${cual}-calle-${andar}-${lado}`, t.u);
        // y seguido, para el video: 40 cuadros (1.3 s) por cada lado, y como se ve al jugar
        if (corre && !tel) for (const [v, a, dist, el] of [['frente', 0.12, 5.2, 0.1], ['atras', Math.PI - 0.12, 5.2, 0.1], ['lado', Math.PI / 2, 5.2, 0.1], ['juego', Math.PI, 7.5, 0.3]]) {
          const c = await p.evaluate(([a, dist, el]) => {
            const P = window.__gye.player, w = 360, h = 480, q = document.createElement('canvas'); q.width = w * 8; q.height = h * 5; const x = q.getContext('2d'); window.__pon(0.12, 0.12, 0); for (let k = 0; k < 60; k++) P.update(1 / 60);
            for (let f = 0; f < 40; f++) { P.update(1 / 60); P.update(1 / 60); x.drawImage(window.__foto(a, dist, el, w, h, 0.92), (f % 8) * w, Math.floor(f / 8) * h); }
            return q.toDataURL('image/jpeg', 0.92);
          }, [a, dist, el]).catch((e) => (console.log('sin cinta', String(e).slice(0, 200)), null)); guarda(`cinta-${v}-${lado}`, c);
        }
        await p.keyboard.up('KeyW'); await p.waitForTimeout(400);
      }
    } else {
      // parado un rato junto a la vereda, mirando hacia la calle: qué hace por su cuenta
      await p.evaluate(() => window.__pon(0.5, 0.3, -Math.PI / 2)); await p.waitForTimeout(3500);
      const F = ['reloj', 'barba', 'chaqueta', 'celular', 'cielo', 'combo', 'patada'], vio = new Set();
      for (let v = 0; v < 40 && vio.size < F.length; v++) {
        const r = await p.evaluate(({ ya, solo }) => {
          const g = window.__gye, P = g.player, u = P.mesh.userData; if (solo) P.solo = () => true;
          for (let k = 0; k < 60 * 25; k++) { P.update(1 / 60); const id = u.gesto; if (!id || ya.includes(id)) continue; const en = id === 'combo' ? 0.75 : id === 'patada' ? 0.92 : 1.5; let t = 0; for (; t < en && u.gesto === id; t += 1 / 60) P.update(1 / 60); if (t < en) continue; return { id, u: window.__foto(id === 'patada' ? 1.1 : 0.5, 5.6, 0.16, 700, 900, 0.95).toDataURL('image/jpeg', 0.92) }; }
          return {};
        }, { ya: [...vio], solo: v > 2 }).catch((e) => ({ err: String(e).slice(0, 300) }));
        if (r.err) { check('solo', false, r.err); break; }
        if (r.id) { vio.add(r.id); guarda(`${cual}-solo-${r.id}`, r.u); await p.screenshot({ path: `${out}/${cual}-solo-${r.id}-vista.png`, timeout: 90000 }).catch(() => {}); }
      }
      check(`${cual}: parado en la calle hace los siete`, F.every((k) => vio.has(k)), [...vio].join(', '));
      await p.keyboard.down('KeyW'); await p.waitForFunction(() => window.__gye.player.speed > 0.05, null, { timeout: 60000 }).catch(() => {});
      const q = await p.evaluate(() => { const P = window.__gye.player, u = P.mesh.userData; for (let k = 0; k < 40; k++) P.update(1 / 60); return { g: u.gesto, v: P.speed }; }); check(`${cual}: al caminar deja todo`, !q.g && q.v > 0.3, JSON.stringify(q)); await p.keyboard.up('KeyW');
    }
    check(`${lado}: sin errores`, !er.length, er.slice(0, 2).join(' | ')); await ctx.close();
  }
}
await browser.close();
console.log(fails ? `\n${fails} fallas` : '\nTodo bien');
process.exit(fails ? 1 : 0);
