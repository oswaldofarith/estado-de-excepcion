// Ciudad Celeste y El Batán, en la vía a Samborondón: contornos y puntos de OpenStreetMap para los lugares
// hechos a mano en src/celeste.js (Plaza Batán, Batán Town Center, el Colegio Menor, Buijo City Center, el
// Parque Bicentenario, Jardines de Parque Magno, Plaza Celeste, La Piazza, Plaza Mía, el Colegio Alemán
// Humboldt, Porto Celeste e Isla Celeste con Estribor y Babor). Lo llama build-chunks.mjs y devuelve places.celeste.
// Lo que OSM no tiene (todavía) se pone en el punto que dan las páginas del lugar y queda anotado en «aprox».
import { estribor as estriborPlano } from './estribor.mjs';
import { humboldt as humboldtCampus } from './humboldt.mjs';

// Las etapas de Ciudad Celeste con su muro perimetral y su portada con garita (los muros y entradas los calcula
// aurora() en build-chunks.mjs, antes del relleno de casas; las portadas se dibujan en src/celeste.js con los
// tres modelos de garita de las fotos). [clave, nombre, id del contorno en OSM, modelo de garita]
// modelo: 'madera' (Babor y Estribor: frontón de madera oscura), 'torre' (techo verde con torrecita),
// 'arcos' (La Costanera: arcos con teja). Los que no tienen foto se reparten entre torre y arcos.
export const CELESTE_ETAPAS = [
  ['laestela', 'La Estela', 47573492, 'torre'],
  ['laserena', 'La Serena', 503776197, 'arcos'],
  ['laria', 'La Ría', 1178382299, 'torre'],
  ['ladelfina', 'La Delfina', 1293742193, 'arcos'],
  ['lacoralia', 'La Coralía', 1293742195, 'torre'],
  ['estribor', 'Estribor', 1293742242, 'madera'],
  ['lamarina', 'La Marina', 1293742243, 'arcos'],
  ['lacristalina', 'La Cristalina', 1293742244, 'torre'],
  ['labrisa', 'La Brisa', 1293742245, 'arcos'],
  ['ladorada', 'La Dorada', 1293742246, 'torre'],
  ['lapeninsula', 'La Península', 1293742247, 'arcos'],
  ['laarboleda', 'La Arboleda', 1293742248, 'torre'],
  ['lacostanera', 'La Costanera', 1293742249, 'arcos'],
  ['babor', 'Babor', 1524506025, 'madera'],
  ['lariviera', 'La Riviera', 1524506026, 'torre'],
  ['magno', 'Jardines de Parque Magno', 773025353, 'torre'],
];
const closedW = (w) => w && w.nodes && w.nodes.length > 3 && w.nodes[0] === w.nodes[w.nodes.length - 1];
export function celesteRings({ ways, wayRing }) {
  const out = [];
  for (const [key, name, id, gm] of CELESTE_ETAPAS) {
    const w = ways.get(id);
    if (!closedW(w)) continue;
    out.push({ key, name, urb: 'ce', gm, id, wall: w.tags && w.tags.barrier === 'wall', ring: wayRing(w) });
  }
  return out;
}

export function celeste({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1, water }) {
  const S = { hide: [], front: {}, notes: [], aprox: [], gates: [], spots: {}, lots: {} };
  const R2 = (v) => Math.round(v * 100) / 100;
  const P = (lat, lon) => proj(lat, lon);
  const closed = (w) => w && w.nodes && w.nodes.length > 3 && w.nodes[0] === w.nodes[w.nodes.length - 1];
  const byId = (id) => { const w = ways.get(id); return w && closed(w) ? wayRing(w) : null; };
  // solo dentro de la zona (para no confundir con lugares del mismo nombre en Guayaquil)
  const [ZX0, ZZ0] = P(-2.0500, -79.8800), [ZX1, ZZ1] = P(-2.0900, -79.8250);
  const cen2 = (f) => { let x = 0, z = 0; const n = f.length / 2; for (let i = 0; i < f.length; i += 2) { x += f[i] / n; z += f[i + 1] / n; } return [x, z]; };
  const inZone = (r) => { const [x, z] = centroid(r); return x > ZX0 && x < ZX1 && z > ZZ0 && z < ZZ1; };
  const all = [...ways.values()].filter((w) => w.tags && closed(w));
  const named = (re, extra = () => true) => {
    for (const w of all) if (re.test(w.tags.name || '') && extra(w.tags)) { const r = wayRing(w); if (r && inZone(r)) return r; }
    return null;
  };

  // ---------- agua (para no poner nada sobre el río) ----------
  const rings = water.map((wa) => {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < wa.p.length; i += 2) { x0 = Math.min(x0, wa.p[i]); x1 = Math.max(x1, wa.p[i]); z0 = Math.min(z0, wa.p[i + 1]); z1 = Math.max(z1, wa.p[i + 1]); }
    return { p: wa.p, x0, z0, x1, z1 };
  });
  const wetPt = (x, z) => rings.some((w) => {
    if (x < w.x0 || x > w.x1 || z < w.z0 || z > w.z1) return false;
    let inside = false;
    const p = w.p, n = p.length / 2;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const xi = p[i * 2], zi = p[i * 2 + 1], xj = p[j * 2], zj = p[j * 2 + 1];
      if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
    }
    return inside;
  });

  // ---------- edificios de los chunks (para taparlos donde va un modelo) ----------
  const blds = [];
  for (const c of chunks.values()) for (const b of c.buildings) {
    let x = 0, z = 0; const n = b.p.length / 2;
    for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; }
    blds.push({ x: x / n, z: z / n });
  }
  const hideIn = (r) => { if (r) for (const o of blds) if (pointInRing(o.x, o.z, r)) S.hide.push([r1(o.x), r1(o.z)]); };
  const segDist = (x, z, s) => {
    const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / L2));
    return [Math.hypot(x - s.a[0] - dx * t, z - s.a[1] - dz * t), s.a[0] + dx * t, s.a[1] + dz * t];
  };
  const nearRoad = (cx, cz, re, maxD = 400, minor = true) => {
    let best = null;
    for (const s of roadSegs) {
      if (!s.drive || s.bridge) continue;
      if (re && !re.test(s.name)) continue;
      if (!minor && /^(service|residential|living_street)/.test(s.type)) continue;
      if (Math.abs(s.a[0] - cx) > maxD || Math.abs(s.a[1] - cz) > maxD) continue;
      const [d, px, pz] = segDist(cx, cz, s);
      if (!best || d < best.d) best = { d, px, pz, s };
    }
    return best;
  };
  const frontTo = (key, cx, cz, re) => {
    const best = nearRoad(cx, cz, re) || nearRoad(cx, cz, null, 400, false) || nearRoad(cx, cz);
    if (!best) return null;
    const fx = best.px - cx, fz = best.pz - cz, l = Math.hypot(fx, fz) || 1;
    S.front[key] = [R2(fx / l), R2(fz / l)];
    return best;
  };
  // rectángulo de L (a lo largo de la fachada) por D (fondo) con la fachada hacia (fx, fz)
  const rect = (cx, cz, L, D, fx, fz) => {
    const tx = -fz, tz = fx;
    return [[-L / 2, -D / 2], [L / 2, -D / 2], [L / 2, D / 2], [-L / 2, D / 2]].map(([u, v]) => [cx + tx * u + fx * v, cz + tz * u + fz * v]);
  };
  const clearOf = (r, pad = 2) => {
    const [cx, cz] = centroid(r);
    const pts = [...r, [cx, cz], ...r.map((p, i) => { const q = r[(i + 1) % r.length]; return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; })];
    if (pts.some(([x, z]) => wetPt(x, z))) return false;
    return !roadSegs.some((s) => s.drive && Math.abs(s.a[0] - cx) < 160 && Math.abs(s.a[1] - cz) < 160 && (pts.some(([x, z]) => segDist(x, z, s)[0] < s.w / 2 + pad) || pointInRing(s.a[0], s.a[1], r) || pointInRing(s.b[0], s.b[1], r)));
  };

  // el edificio dentro de un lote: el rectángulo libre más grande (sin calles ni agua) con la fachada hacia la calle
  const area = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return Math.abs(a) / 2; };
  // los edificios de OSM (los de verdad, no los de relleno)
  const osmB = all.filter((w) => w.tags.building).map((w) => wayRing(w)).filter((r) => r && r.length > 3 && inZone(r));
  // el edificio dentro de un lote: si OSM tiene la huella del edificio grande, esa; si no, el rectángulo libre más
  // grande (sin calles ni agua) con la fachada hacia la calle
  const fit = (key, lot, Lmax, Dmax, re) => {
    if (!lot) { S.notes.push('sin contorno: ' + key); return null; }
    S.lots[key] = flat(lot);
    const [cx, cz] = centroid(lot);
    const best = frontTo(key, cx, cz, re);
    const [fx, fz] = S.front[key] || [0, 1];
    hideIn(lot);
    let out = null;
    const big = osmB.filter((r) => pointInRing(...centroid(r), lot) && area(r) >= 700).sort((a, b) => area(b) - area(a))[0];
    if (big) { S.osm = S.osm || []; S.osm.push(key); out = big; }
    if (!out) {
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (const [x, z] of lot) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      const cand = [];
      for (let x = x0; x <= x1; x += 6) for (let z = z0; z <= z1; z += 6) if (pointInRing(x, z, lot)) cand.push([x, z]);
      cand.sort((p, q) => Math.hypot(p[0] - cx, p[1] - cz) - Math.hypot(q[0] - cx, q[1] - cz));
      for (let k = 1; k >= 0.4 && !out; k -= 0.06) for (const [x, z] of cand) {
        const r = rect(x, z, Lmax * k, Dmax * k, fx, fz);
        if (r.every(([a, b]) => pointInRing(a, b, lot)) && clearOf(r)) { out = r; break; }
      }
    }
    if (!out) {
      // lote chico o lleno de calles de servicio: un rectángulo modesto en el centro
      out = rect(cx, cz, Lmax * 0.4, Dmax * 0.4, fx, fz);
      S.notes.push('edificio en el centro del lote: ' + key);
    }
    S[key] = flat(out);
    hideIn(out);
    if (!best) S.notes.push('sin calle cerca: ' + key);
    return out;
  };
  // un lugar que OSM no tiene: rectángulo en el punto dado, con la fachada hacia la calle más cercana
  const approx = (key, lat, lon, L, D, re, mark = true) => {
    const [x0, z0] = P(lat, lon);
    const best = frontTo(key, x0, z0, re);
    const [fx, fz] = S.front[key] || [0, 1];
    let out = null;
    // primero en el punto; si cae sobre una calle o el agua, el sitio libre más cercano (hasta 150 m)
    const cand = [];
    for (let dx = -150; dx <= 150; dx += 10) for (let dz = -150; dz <= 150; dz += 10) if (dx * dx + dz * dz <= 150 * 150) cand.push([dx, dz]);
    cand.sort((p, q) => p[0] * p[0] + p[1] * p[1] - q[0] * q[0] - q[1] * q[1]);
    for (let k = 1; k >= 0.55 && !out; k -= 0.15) for (const [dx, dz] of cand) {
      const r = rect(x0 + dx, z0 + dz, L * k, D * k, fx, fz);
      if (clearOf(r, 3) && !blds.some((o) => Math.abs(o.x - x0 - dx) < L && Math.abs(o.z - z0 - dz) < L && pointInRing(o.x, o.z, r) && !S.hide.some(([hx, hz]) => hx === r1(o.x) && hz === r1(o.z)))) { out = r; break; }
    }
    if (!out) { S.notes.push('sin sitio libre: ' + key); return null; }
    S[key] = flat(out);
    if (mark) S.aprox.push(key);
    hideIn(out);
    if (!best) S.notes.push('sin calle cerca: ' + key);
    return out;
  };

  // ---------- portadas de las urbanizaciones (como en costa.mjs) ----------
  const gateAt = (key, name, x, z, ring) => {
    let best = null;
    for (const s of roadSegs) {
      if (!s.drive || s.bridge || /^(trunk|primary|motorway)/.test(s.type)) continue;
      if (Math.abs(s.a[0] - x) > 120 || Math.abs(s.a[1] - z) > 120) continue;
      const [d, px, pz] = segDist(x, z, s);
      if (!best || d < best.d) best = { d, px, pz, s };
    }
    if (!best || best.d > 40) { S.notes.push('sin calle en la portada: ' + key); return; }
    const s = best.s, dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], l = Math.hypot(dx, dz) || 1;
    let ox = dx / l, oz = dz / l;
    const [cx, cz] = ring ? centroid(ring) : [x, z];
    if ((best.px - cx) * ox + (best.pz - cz) * oz < 0) { ox = -ox; oz = -oz; }
    S.gates.push({ key, name, x: r1(best.px), z: r1(best.pz), ox: R2(ox), oz: R2(oz), w: r1(Math.max(7, Math.min(s.w, 14))) });
  };
  // la entrada: la calle que cruza el muro más cerca de la avenida (o de la calle que se indique)
  const gateCross = (key, name, ring, re = /Febres|Celeste|Samborond/i) => {
    if (!ring) return;
    let best = null;
    for (const s of roadSegs) {
      if (!s.drive || s.bridge || re.test(s.name)) continue;
      const ia = pointInRing(s.a[0], s.a[1], ring), ib = pointInRing(s.b[0], s.b[1], ring);
      if (ia === ib) continue;
      const [ix, iz] = ia ? s.b : s.a;
      const av = nearRoad(ix, iz, re, 500);
      const d = av ? av.d : 1e9;
      if (!best || d < best.d) best = { d, x: (s.a[0] + s.b[0]) / 2, z: (s.a[1] + s.b[1]) / 2 };
    }
    if (!best || best.d > 450) {
      // sin calle que cruce el muro (la isla sin puente en los datos): la portada va en la calle de adentro
      // que queda más cerca de la avenida
      let inner = null;
      for (const s of roadSegs) {
        if (!s.drive || !pointInRing(s.a[0], s.a[1], ring) || !pointInRing(s.b[0], s.b[1], ring)) continue;
        for (const [x, z] of [s.a, s.b]) {
          const av = nearRoad(x, z, re, 700);
          if (av && (!inner || av.d < inner.d)) inner = { d: av.d, x, z };
        }
      }
      if (!inner) { S.notes.push('sin entrada: ' + key); return; }
      S.notes.push('portada en la calle de adentro: ' + key);
      gateAt(key, name, inner.x, inner.z, ring);
      return;
    }
    gateAt(key, name, best.x, best.z, ring);
  };

  // ---------- El Batán ----------
  fit('plazabatan', byId(853026740) || named(/Plaza Bat[aá]n/i, (t) => t.landuse === 'retail'), 92, 46, /Febres/i);
  // Batán Town Center: junto a la gasolinera de Aires de Batán, al otro lado de la avenida, frente a Plaza Batán
  // (las páginas del proyecto dan el km 8,5 de la vía a Samborondón y la Av. León Febres Cordero, sin mapa)
  {
    const r = named(/Bat[aá]n Town/i);
    if (r) fit('batantown', r, 90, 50, /Febres/i);
    else approx('batantown', -2.07410, -79.87030, 84, 40, /Febres/i);
  }
  fit('colmenor', byId(853026736) || named(/Colegio Menor/i, (t) => t.amenity === 'school'), 70, 22, /Celeste|Febres/i);
  // ---------- el Primer Redondel ----------
  fit('buijo', byId(1352818111) || named(/Buijo City/i), 70, 34, /Febres/i);
  // Riocentro Plaza, que también se conoce como el Hipermarket de Ciudad Celeste, junto al redondel del Parque Bicentenario
  fit('riocentro', byId(1352811054) || named(/Riocentro Plaza|Hipermarket/i, (t) => t.landuse === 'retail' || !!t.shop), 110, 56, /Febres/i);
  put('bicentenario', byId(1524506024) || named(/Parque Bicentenario/i, (t) => t.leisure === 'park'));
  const magno = byId(773025353) || named(/Jardines de Parque Magno/i);
  if (magno) { S.lots.magno = flat(magno); } else S.notes.push('sin contorno: magno');
  fit('plazaceleste', byId(1352818104) || named(/Plaza Celeste/i, (t) => t.landuse === 'retail'), 74, 30, /Febres/i);
  // ---------- el Segundo y el Tercer Redondel ----------
  fit('piazza', byId(853026735) || named(/La Piazza.*Celeste/i, (t) => t.landuse === 'retail'), 96, 38, /Febres/i);
  // el santuario de Schoenstatt: el punto de OSM a la orilla del río (está escrito «Shoenstatt»); se entra por la calle
  // que sale de la avenida enfrente del Supermaxi de La Piazza
  {
    let sn = null;
    for (const e of nodes.values()) {
      const t = e.tags || {};
      if (t.amenity === 'place_of_worship' && /Sc?hoen?s?tat/i.test(t.name || '') && e.lat > -2.09 && e.lat < -2.05 && e.lon > -79.88 && e.lon < -79.825) { sn = e; break; }
    }
    if (!sn) S.notes.push('sin punto: santuario');
    else {
      approx('santuario', sn.lat, sn.lon, 34, 26, null, false);
      const smx = byId(1455596802) || named(/Supermaxi/i);
      const av = smx && S.santuario && nearRoad(...centroid(smx), /Febres/i, 300);
      if (av) {
        // la calle que sale de la avenida hacia el santuario (no la calle de servicio que corre junto a la avenida):
        // de las vías que tocan la avenida cerca de ese punto, la que más se aleja de ella hacia el santuario
        const [sx, sz] = cen2(S.santuario);
        const off = (x, z) => { const r = nearRoad(x, z, /Febres/i, 300); return r ? r.d : 0; };
        const ways = new Map();
        for (const q of roadSegs) {
          if (!q.drive || q.bridge || /Febres/i.test(q.name || '')) continue;
          if (Math.abs(q.a[0] - av.px) > 300 || Math.abs(q.a[1] - av.pz) > 300) continue;
          if (!ways.has(q.wid)) ways.set(q.wid, []);
          ways.get(q.wid).push(q);
        }
        let best = null;
        for (const segs of ways.values()) {
          let near = null;
          for (const q of segs) { const [d] = segDist(av.px, av.pz, q); if (!near || d < near.d) near = { d, q }; }
          if (near.d > 50) continue;
          // los puntos de la vía en orden, desde el extremo que está junto a la avenida
          const pts = [segs[0].a, ...segs.map((q) => q.b)];
          if (off(...pts[pts.length - 1]) < off(...pts[0])) pts.reverse();
          const far = pts[pts.length - 1], reach = off(...far);
          if ((far[0] - av.px) * (sx - av.px) + (far[1] - av.pz) * (sz - av.pz) <= 0) continue;
          if (reach < 40) continue;
          if (!best || reach > best.reach) best = { reach, pts, q: near.q };
        }
        if (best) {
          // unos 14 m adentro desde la avenida, y al menos 8 m pasado el cruce con las calles que corren junto a ella
          const P = best.pts;
          let i = 0, walk = 0;
          const need = Math.max(8, 14 - off(...P[0]));
          let x = P[0][0], z = P[0][1], dx = P[1][0] - P[0][0], dz = P[1][1] - P[0][1];
          for (; i < P.length - 1; i++) {
            dx = P[i + 1][0] - P[i][0]; dz = P[i + 1][1] - P[i][1];
            const L = Math.hypot(dx, dz);
            if (walk + L >= need || i === P.length - 2) { const t = Math.min(1, (need - walk) / (L || 1)); x = P[i][0] + dx * t; z = P[i][1] + dz * t; break; }
            walk += L;
          }
          const l = Math.hypot(dx, dz) || 1;
          // la portada mira hacia la avenida (ox, oz: de adentro hacia afuera)
          S.schEntrada = { x: r1(x), z: r1(z), ox: R2(-dx / l), oz: R2(-dz / l), w: r1(Math.max(7, Math.min(best.q.w || 7, 12))) };
        } else S.notes.push('sin calle de entrada: santuario');
      } else S.notes.push('sin Supermaxi: santuario');
    }
  }
  // Plaza Mía: junto al Tercer Redondel (código plus W5G5+WMH de su ficha, del lado del redondel)
  {
    const r = named(/Plaza M[ií]a/i);
    if (r) fit('plazamia', r, 50, 28, /Febres|Redondel/i);
    else approx('plazamia', -2.07222, -79.84080, 44, 24, /Febres|Redondel/i);
  }
  // Colegio Alemán Humboldt de Samborondón y Porto Celeste: frente a la entrada de Isla Celeste (OSM aún no los tiene)
  {
    const r = named(/Humboldt/i, (t) => t.amenity === 'school');
    // con el contorno de OSM va el campus completo (src/humboldt.js); sin él, el colegio genérico de siempre
    const hb = r ? humboldtCampus({ ring: r, ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, r1 }) : null;
    if (hb && hb.H) {
      S.humb = hb.H;
      S.lots.humboldt = flat(r);
      hideIn(r);
      Object.assign(S.spots, hb.H.spots);
      delete hb.H.spots;
      S.notes.push(...hb.notes);
    } else {
      if (hb) S.notes.push(...hb.notes);
      if (r) fit('humboldt', r, 110, 24);
      else approx('humboldt', -2.07397, -79.83560, 80, 40);
    }
  }
  {
    const r = named(/Porto Celeste/i);
    if (r) fit('porto', r, 70, 22);
    else approx('porto', -2.07535, -79.83700, 60, 18);
  }

  // ---------- Isla Celeste: Estribor y Babor ----------
  // la isla: el sendero del malecón que la rodea (o el contorno de la isla, si OSM lo trae con nombre)
  const isla = named(/Isla Celeste/i) || byId(1031878591);
  if (isla) S.isla = flat(isla); else S.notes.push('sin contorno: isla');
  const estribor = byId(1293742242) || named(/^Estribor$/i);
  if (estribor) { S.lots.estribor = flat(estribor); } else S.notes.push('sin contorno: estribor');
  const babor = named(/^(Urb\.? )?Babor$/i);
  if (babor) { S.lots.babor = flat(babor); }
  // el club de Babor (piscinas y canchas): en la mitad este de la isla, junto a la entrada (forma aproximada)
  {
    const r = named(/Club.*(Babor|Isla Celeste)/i);
    if (r) fit('clubbabor', r, 40, 18);
    else {
      // sin calles en los datos: la fachada mira hacia la entrada de la isla
      const [bx, bz] = P(-2.07728, -79.83814), [cx, cz] = P(-2.07880, -79.83620), l = Math.hypot(bx - cx, bz - cz);
      if (!nearRoad(cx, cz, null, 150)) S.front.clubbabor = [R2((bx - cx) / l), R2((bz - cz) / l)];
      approx('clubbabor', -2.07880, -79.83620, 36, 16);
    }
    if (!babor) S.aprox.push('babor');
  }
  if (isla) {
    // ¿la isla quedó en tierra? (si el río del Babahoyo la tapa, se avisa)
    const [ix, iz] = centroid(isla);
    if (wetPt(ix, iz)) S.notes.push('la isla cae dentro de un polígono de agua');
    // ¿hay calle que cruce el canal hasta la isla?
    const bridge = roadSegs.some((s) => s.drive && s.bridge && pointInRing(s.a[0], s.a[1], isla) !== pointInRing(s.b[0], s.b[1], isla));
    const cross = roadSegs.some((s) => s.drive && pointInRing(s.a[0], s.a[1], isla) !== pointInRing(s.b[0], s.b[1], isla));
    S.islaPuente = bridge || cross;
    if (!S.islaPuente) S.notes.push('ninguna calle cruza a la isla');
    // ?en=clubbabor, babor e islaceleste: el punto libre más cercano al club (fuera de las casas de OSM, del club y del
    // agua), porque delante de un club de forma aproximada puede haber una casa
    if (S.clubbabor) {
      const c = S.clubbabor, n = c.length / 2, club = [];
      let cx = 0, cz = 0; for (let i = 0; i < n; i++) { cx += c[i * 2] / n; cz += c[i * 2 + 1] / n; club.push([c[i * 2], c[i * 2 + 1]]); }
      const hidden = new Set(S.hide.map(([x, z]) => x + ',' + z));
      const rings = [];
      for (const ch of chunks.values()) for (const b of ch.buildings) {
        let x = 0, z = 0; const m = b.p.length / 2;
        for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; }
        if (Math.abs(x / m - cx) > 260 || Math.abs(z / m - cz) > 260 || hidden.has(r1(x / m) + ',' + r1(z / m))) continue;
        const r = []; for (let i = 0; i < b.p.length; i += 2) r.push([b.p[i], b.p[i + 1]]);
        rings.push(r);
      }
      const free = (x, z) => [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]].every(([a, b]) =>
        !pointInRing(x + a, z + b, club) && !wetPt(x + a, z + b) && !rings.some((r) => pointInRing(x + a, z + b, r)));
      const [fx, fz] = S.front.clubbabor || [0, 1];
      let best = null;
      for (let d = 20; d <= 200 && !best; d += 5) for (let k = 0; k < 24 && !best; k++) {
        // primero hacia la fachada, luego a los lados y atrás
        const a = Math.atan2(fz, fx) + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 12);
        const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
        if (free(x, z)) best = { px: x, pz: z };
      }
      if (best) for (const k of ['clubbabor', 'babor', 'islaceleste']) S.spots[k] = { x: r1(best.px), z: r1(best.pz) };
      else S.notes.push('sin punto libre junto al club de Babor');
    }
  }

  function put(key, r) {
    if (!r) { S.notes.push('sin contorno: ' + key); return null; }
    S[key] = flat(r);
    const [cx, cz] = centroid(r);
    frontTo(key, cx, cz, /Febres/i);
    hideIn(r);
    return r;
  }

  // ---------- Estribor por dentro: solares y casas, el Área Social y el parque Oasis (pipeline/estribor.mjs) ----------
  if (estribor) {
    const E = estriborPlano({ ring: estribor, babor, chunks, roadSegs, pointInRing, r1, flat, water });
    S.estribor = { lots: E.lots, social: E.social, sfront: E.sfront, pools: E.pools, oasis: E.oasis, camino: E.camino, laguna: E.laguna, kiosko: E.kiosko, m11: E.m11, parq: E.parq, parque: E.parque, casa: E.casa };
    for (const n of E.notes) S.notes.push('estribor: ' + n);
    console.log(`Estribor: ${E.lots.length} solares con casa (${E.casas} volúmenes), ${E.quitados} casas de relleno quitadas`);
    // ?en= de la piscina del Área Social y del parque: en la calle más cercana
    for (const [keys, f] of [[['areasocialestribor', 'piscinaestribor'], E.social], [['areaverdeestribor'], E.oasis], [['parqueoasis', 'oasisestribor'], E.parque.p]]) {
      const [cx, cz] = cen2(f), q = nearRoad(cx, cz, null, 200);
      if (q) for (const k of keys) S.spots[k] = { x: r1(q.px), z: r1(q.pz) };
    }
  }

  // ---------- puntos para ?en= ----------
  // cada punto cae sobre la calle de carros más cercana, para no aparecer dentro de una casa
  const spot = (k, lat, lon) => { const [x, z] = P(lat, lon); const q = nearRoad(x, z, null, 300, false) || nearRoad(x, z, null, 300);
    S.spots[k] = q ? { x: r1(q.px), z: r1(q.pz) } : { x: r1(x), z: r1(z) }; };
  spot('viasamborondon', -2.09400, -79.87420);
  spot('elbatan', -2.07440, -79.87380);
  spot('ciudadceleste', -2.07520, -79.85680);
  spot('tercerredondel', -2.07170, -79.84230);
  return S;
}
