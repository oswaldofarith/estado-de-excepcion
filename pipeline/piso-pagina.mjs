// Lo que corre dentro de la página para medir y fotografiar a la gente contra el piso dibujado (lo usan shots-piso.mjs y shots-cinco.mjs)
export const inPage = () => {
  const g = window.__gye, look = g.look, real = look.render.bind(look), S = g.suelo, cr = g.traffic.crowd;
  window.__rapido = (on) => { look.render = on ? () => {} : real; };
  const piso = (x, z) => S.groundY(x, z, S.heightAt(x, z) - 0.12); // hasta 30 cm sobre el terreno
  window.__piso = piso;
  // cuánto se mete un punto en el piso; el costado de un zapato que roza la cara del bordillo (menos de 3 cm) no cuenta
  const sobre = (x, y, z) => { const d = y - piso(x, z); return d > -0.05 ? d : Math.max(d, Math.min(-0.05, y - Math.min(piso(x - 0.03, z), piso(x + 0.03, z), piso(x, z - 0.03), piso(x, z + 0.03)))); };
  // ---- cada punto de cada cuerpo cerca de ti contra el piso que tiene debajo
  const G = cr.body.geometry.attributes, P = G.position, B = G.aBone, W = G.aBW, BRAZO = new Set([4, 5, 6, 7]);
  const mideFigura = (h) => {
    const M = []; for (let j = 0; j < 14; j++) M.push(cr.boneMatrix(h.i, j).elements);
    let hunde = 0, brazo = 0, flota = 9;
    const en = (m, x, y, z) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), w = W.getX(i), a = en(M[B.getX(i)], x, y, z), b = en(M[B.getY(i)], x, y, z);
      const X = a[0] + (b[0] - a[0]) * w, Y = a[1] + (b[1] - a[1]) * w, Z = a[2] + (b[2] - a[2]) * w, d = sobre(X, Y, Z);
      if (BRAZO.has(w > 0.5 ? B.getY(i) : B.getX(i))) brazo = Math.max(brazo, -d); else hunde = Math.max(hunde, -d);
      flota = Math.min(flota, d);
    }
    return [hunde, brazo, Math.max(0, flota)];
  };
  const mide3d = (m) => {
    let q = m; while (q.parent && q.parent !== g.scene) q = q.parent; q.updateMatrixWorld(true); if (m.skeleton) m.skeleton.update();
    const v = m.position.clone(), n = m.geometry.attributes.position.count; let hunde = 0, flota = 9;
    for (let i = 0; i < n; i += n > 9000 ? 2 : 1) { m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); const d = sobre(v.x, v.y, v.z); hunde = Math.max(hunde, -d); flota = Math.min(flota, d); }
    return [hunde, 0, Math.max(0, flota)];
  };
  const r3 = (a) => a.map((v) => +(v * 100).toFixed(1));
  window.__mideFigura = (h) => r3(h.m3 ? mide3d(h.m3.mesh) : mideFigura(h));
  // todos los que hay cerca: la multitud y los modelos 3D
  window.__todos = (cx, cz, R = 22) => {
    const o = { n: 0, hunde: 0, flota: 0, malos: [], modelos: [] };
    for (const h of cr.owners) {
      if (!h || h.m3 || !h.lp || h.seatY != null) continue;
      const m = cr.boneMatrix(h.i, 0).elements; if (Math.hypot(m[0], m[1], m[2]) < 0.5) continue;
      if (Math.hypot(m[12] - cx, m[14] - cz) > R || Math.abs(h.lp[1] - S.heightAt(h.lp[0], h.lp[2])) > 0.3) continue;
      const q = r3(mideFigura(h)); o.n++; o.hunde = Math.max(o.hunde, q[0]); o.flota = Math.max(o.flota, q[2]);
      if (q[0] > 9 || q[2] > 14) o.malos.push([...q, h.act, h.up || 0, +h.lp[1].toFixed(2), +h.lp[0].toFixed(1), +h.lp[2].toFixed(1)].join(' '));
    }
    g.scene.traverse((m) => { if (!m.isSkinnedMesh) return; for (let q = m; q; q = q.parent) if (!q.visible) return; const e = m.matrixWorld.elements; if (Math.hypot(e[12] - cx, e[14] - cz) > R) return; let u = ''; for (let q = m; q && !u; q = q.parent) u = Object.keys(q.userData).filter((k) => q.userData[k] === true).join('/') || q.name; o.modelos.push(`${u || 'protagonista'}: ${r3(mide3d(m)).join(' ')}`); });
    return o;
  };
  // ---- la esquina entera, metro a metro: la misma persona parada en cada punto
  window.__barrido = (cx, cz, R, paso) => {
    const o = { n: 0, hunde: 0, flota: 0, malos: [] }, h = cr.owners.find((k) => k && !k.m3 && k.lp && k.seatY == null && Math.hypot(k.lp[0] - cx, k.lp[2] - cz) < 25);
    if (!h) return o;
    const lp = [...h.lp], up = h.up, act = h.act; h.up = 0; h.act = 'talk';
    for (let x = cx - R; x <= cx + R; x += paso) for (let z = cz - R; z <= cz + R; z += paso) {
      if (g.world.blocked(x, z, 0.35)) continue;
      const y = S.heightAt(x, z), hd = (o.n * 2.4) % 6.283;
      h.an = null; for (let k = 0; k < 3; k++) cr.pose(h, x, y, z, hd, 0, 0, 0, 0);
      const q = r3(mideFigura(h)); o.n++; o.hunde = Math.max(o.hunde, q[0]); o.flota = Math.max(o.flota, q[2]);
      if (q[0] > 9 || q[2] > 9) { const A = h.an || {}; o.malos.push([...q, x.toFixed(2), z.toFixed(2), hd.toFixed(1), 'py', ...[A.py, ...(A.pf || []), ...(A.pd || [])].map((v) => (v - (v > 1.01 ? y : 0)).toFixed(2)), 'modo', A.modo].join(' ')); }
    }
    h.an = null; h.up = up; h.act = act; cr.pose(h, ...lp);
    return o;
  };
  // ---- una foto mirando a (x, z) desde el rumbo a, a esa distancia y altura
  window.__foto = (x, z, a, dist, alto, mira, fov, w, h, solos = false) => {
    const cam = g.camera.clone(), R = g.renderer, c = R.domElement, y = piso(x, z);
    cam.clearViewOffset(); cam.near = 0.1; cam.aspect = c.width / c.height; cam.fov = (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * Math.max(1, w / h / cam.aspect)) * 180) / Math.PI; cam.updateProjectionMatrix();
    cam.position.set(x + Math.cos(a) * dist, y + alto, z + Math.sin(a) * dist); cam.up.set(0, 1, 0); cam.lookAt(x, y + mira, z); cam.updateMatrixWorld(true);
    const quita = solos ? g.scene.children.filter((q) => q.visible && q.isInstancedMesh && (q === cr.body || q.material === cr.accMat)) : []; quita.forEach((q) => { q.visible = false; }); // solo los modelos 3D
    if (g.traffic.p3d) g.traffic.p3d.emite(cam); // los peatones con modelo 3D se dibujan para la cámara que mira
    R.render(g.scene, cam);
    quita.forEach((q) => { q.visible = true; });
    const q = document.createElement('canvas'), H = Math.min(c.height, (c.width * h) / w), W2 = (H * w) / h; q.width = w; q.height = h;
    q.getContext('2d').drawImage(c, (c.width - W2) / 2, (c.height - H) / 2, W2, H, 0, 0, w, h);
    return q.toDataURL('image/jpeg', 0.92);
  };
  // ---- cuánto tarda posar a toda la gente, por cuadro
  window.__costo = (ms) => new Promise((res) => {
    const pose = cr.pose, flush = cr.flush; let t = 0, n = 0, q = 0, peor = 0, este = 0;
    cr.pose = function (...a) { const t0 = performance.now(); pose.apply(this, a); const d = performance.now() - t0; t += d; este += d; q++; };
    cr.flush = function (...a) { peor = Math.max(peor, este); este = 0; n++; return flush.apply(this, a); };
    setTimeout(() => { delete cr.pose; delete cr.flush; res({ cuadros: n, porCuadro: +(t / n).toFixed(3), porPersona: +((t / q) * 1000).toFixed(1), peor: +peor.toFixed(2), gente: Math.round(q / n) }); }, ms);
  });
  // ---- la pelea de «Las Cafivas» sin esperar (como en shots-amigo.mjs)
  const tap = (code) => { dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true })); dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true })); };
  const boton = (id, tipo) => { const b = document.getElementById(id); b.setPointerCapture = () => {}; const r = b.getBoundingClientRect(); b.dispatchEvent(new PointerEvent(tipo, { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 })); };
  window.__pega = () => { if (g.missions.touch()) { boton('btn-punch', 'pointerdown'); boton('btn-punch', 'pointerup'); } else tap('KeyU'); };
  window.__bronca = () => { const M = g.missions, a = M.active; M.caf.antes({ n: [1] }); a.i = 1; M.nextStep(); };
  window.__gana = (ms) => new Promise((res) => {
    const i0 = g.missions.active.i, t0 = performance.now(); let esp = 0, last = t0; const o = { ok: false, hunde: 0, flota: 0, n: 0 };
    const f = (now) => {
      const D = g.fight.duel, a = g.missions.active, dt = Math.min(0.1, (now - last) / 1000); last = now;
      if (!a || a.i !== i0 || now - t0 > ms) { o.ok = !!a && a.i > i0; res(o); return; }
      if (D) {
        g.fight.pl.hp = Math.max(g.fight.pl.hp, 5);
        if (D.p.h.m3 && ++o.n % 6 === 0) { const m = window.__mideFigura(D.p.h); o.hunde = Math.max(o.hunde, m[0]); o.flota = Math.max(o.flota, m[2]); }
        if (!D.over && (esp -= dt) <= 0) { esp = 0.34; const P = g.player.pos, q = D.p.pos, dx = q.x - P.x, dz = q.z - P.z, l = Math.hypot(dx, dz); if (l > 1.9) { P.x += (dx / l) * (l - 1.7); P.z += (dz / l) * (l - 1.7); } window.__pega(); }
      }
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  // ---- gente quieta en posturas elegidas: p.__fijo = { x, z, hd, modo }
  const upd = g.traffic.updatePed;
  g.traffic.updatePed = function (p, dt, pl) {
    const F = p.__fijo; if (!F) return upd.call(this, p, dt, pl);
    p.pos.x = F.x; p.pos.z = F.z; p.heading = F.hd; F.t = (F.t || 0) + dt;
    const camina = F.modo === 'camina', y = S.heightAt(F.x, F.z);
    if (F.modo === 'noqueado') { const fi = g.fight.fiOf(p); if (!F.va) { F.va = true; fi.lay.play('fall'); } fi.lay.update(dt); p.h.fx = fi.lay; }
    cr.pose(p.h, F.x, y, F.z, F.hd, camina ? Math.sin(F.t * 6) * 0.5 : 0, camina ? 0.03 : 0, F.modo === 'atropellado' ? 1 : 0, F.modo === 'sentado' ? 1 : 0);
  };
  // un bordillo cerca, con vereda y calle libres; siempre el mismo
  window.__bordillo = () => {
    const P = g.player.pos, por = { vereda: 0, calle: 0, libre: 0 }; let mejor = null;
    for (let r = 4; r < 70 && !mejor; r += 1) for (let k = 0; k < 72 && !mejor; k++) {
      const x = P.x + Math.cos((k * Math.PI) / 36) * r, z = P.z + Math.sin((k * Math.PI) / 36) * r;
      for (let q = 0; q < 8 && !mejor; q++) {
        const a = (q * Math.PI) / 4, ux = Math.cos(a), uz = Math.sin(a); // u: de la calle a la vereda
        const h = (s, t) => piso(x + ux * s - uz * t, z + uz * s + ux * t) - S.heightAt(x + ux * s - uz * t, z + uz * s + ux * t);
        let ok = true, c = 'vereda';
        for (let t = -4; t <= 4.5 && ok; t += 0.5) for (const s of [0.3, 0.8, 1.3]) if (!(h(s, t) > 0.15 && h(s, t) < 0.2)) { ok = false; break; }
        if (ok) { c = 'calle'; for (let t = -4; t <= 4.5 && ok; t += 0.5) for (const s of [-0.35, -1.5]) if (!(h(s, t) < 0.135)) { ok = false; break; } }
        if (ok) { c = 'libre'; for (const t of [-3.6, -2.5, -1.4, 0, 1.2, 2.6, 4.2]) if (g.world.blocked && g.world.blocked(x + ux * 0.8 - uz * t, z + uz * 0.8 + ux * t, 0.25)) ok = false; }
        if (ok) mejor = { x, z, a }; else por[c]++;
      }
    }
    window.__por = JSON.stringify([por, [P.x, P.z], piso(P.x, P.z) - S.heightAt(P.x, P.z)]);
    return mejor;
  };
  window.__reparte = (B) => {
    const ux = Math.cos(B.a), uz = Math.sin(B.a), en = (s, t) => ({ x: B.x + ux * s - uz * t, z: B.z + uz * s + ux * t });
    const L = [['parado en la vereda', 0.75, -3.6, B.a + Math.PI, 'parado'], ['parado en el bordillo', 0.02, -2.5, B.a + Math.PI / 2, 'parado'], ['caminando en la vereda', 0.9, -1.4, B.a + Math.PI / 2, 'camina'], ['noqueado en la vereda', 0.75, 0.6, B.a + Math.PI / 2, 'noqueado'], ['atropellado, atravesado en el bordillo', -0.1, 2.6, B.a, 'atropellado'], ['sentado en la vereda', 1.0, 4.2, B.a + Math.PI / 2, 'sentado']];
    const lib = g.traffic.peds.filter((p) => !p.down && p.h && p.h.i >= 0 && !p.h.m3 && !p.h.id3).slice(0, L.length) /* (los siete con modelo 3D los mide smoke-piso.mjs) */; if (lib.length < L.length) return null;
    window.__fijos = L.map(([n, s, t, hd, modo], i) => { const p = lib[i]; p.__fijo = { ...en(s, t), hd, modo }; if (p.h.look.scale < 1.3) p.h.look.scale = 1.45; p.h.act = modo === 'parado' ? 'look' : null; return [n, p]; });
    return L.length;
  };
};
