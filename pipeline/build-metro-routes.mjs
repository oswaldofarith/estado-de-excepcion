// Recorridos de las troncales de la Metrovía (T1, T2, T3, el Expreso y el alimentador S8 al Puerto Marítimo) desde las relaciones
// route=bus de OpenStreetMap (ODbL) que ya baja fetch-osm.mjs. Une las vías de cada relación en
// orden, las pasa a metros del juego, las simplifica y anota qué estaciones (places.json) toca.
// Uso: node pipeline/build-metro-routes.mjs  ->  public/data/metroroutes.json
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { ORIGIN } from './config.mjs';
import { buildLines } from './metro-lines.mjs';

const RAW = new URL('./raw/osm.json', import.meta.url);
const RAWGZ = new URL('./raw/osm.json.gz', import.meta.url);
const raw = JSON.parse(existsSync(RAW) ? readFileSync(RAW, 'utf8') : gunzipSync(readFileSync(RAWGZ)).toString('utf8'));
const places = JSON.parse(readFileSync(new URL('../public/data/places.json', import.meta.url), 'utf8'));
const KX = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180), KZ = 110574;
const proj = (lat, lon) => [(lon - ORIGIN.lon) * KX, (ORIGIN.lat - lat) * KZ];

const nodes = new Map(), ways = new Map(), rels = [];
for (const e of raw.elements) {
  if (e.type === 'node') nodes.set(e.id, e);
  else if (e.type === 'way') { const p = ways.get(e.id); if (!p || e.tags) ways.set(e.id, e); }
  else if (e.type === 'relation') rels.push(e);
}

// color de la franja de los buses nuevos de cada troncal (T1 amarillo según la Metrovía; los demás, el de OSM)
const COLOR = { T1: '#f2c200', T2: '#3aa655', T3: '#2f7fd1', EX: '#e0662a', S8: '#7cc242' };
const trunks = rels.filter((r) => r.tags && r.tags.route === 'bus' && /metrov/i.test(r.tags.network || '') && /^(T[1-9]|EX|S8)\b/.test((r.tags.name || '').replace(/^Bus: Express.*/, 'EX')));

// Une las vías de la relación en tramos continuos. No confía en el orden de los miembros (a veces
// vienen desordenados o faltan vías fuera de la zona descargada): pega cada vía por el extremo que
// coincide; un redondel (vía cerrada) se recorre en su sentido hasta la salida. Si no hay vía que
// siga, salta a la más cercana a menos de 45 m; si no, el tramo termina y empieza otro.
const nodeXY = (id) => { const n = nodes.get(id); return n ? proj(n.lat, n.lon) : null; };
function chain(rel) {
  const list = rel.members.filter((m) => m.type === 'way' && /^(|forward|backward)$/.test(m.role || '')).map((m) => ways.get(m.ref)).filter((w) => w && w.nodes && w.nodes.length > 1);
  const used = new Set();
  const pieces = [];
  let gaps = 0;
  const endsAt = (w, id) => w.nodes[0] === id || w.nodes[w.nodes.length - 1] === id;
  const isClosed = (w) => w.nodes[0] === w.nodes[w.nodes.length - 1];
  const extend = (seq) => {
    for (;;) {
      const tail = seq[seq.length - 1];
      let w = list.find((x) => !used.has(x) && !isClosed(x) && endsAt(x, tail));
      if (w) {
        used.add(w);
        const ns = w.nodes[0] === tail ? w.nodes : w.nodes.slice().reverse();
        for (const id of ns.slice(1)) seq.push(id);
        continue;
      }
      w = list.find((x) => !used.has(x) && isClosed(x) && x.nodes.includes(tail));
      if (w) {
        used.add(w);
        const ring = w.nodes.slice(0, -1), k = ring.indexOf(tail);
        for (let j = 1; j < ring.length; j++) {
          const id = ring[(k + j) % ring.length];
          seq.push(id);
          if (list.some((x) => !used.has(x) && !isClosed(x) && endsAt(x, id))) break;
        }
        continue;
      }
      // salto corto a la vía suelta más cercana
      const t = nodeXY(tail);
      let best = null, bd = 45;
      for (const x of list) {
        if (used.has(x) || isClosed(x)) continue;
        for (const id of [x.nodes[0], x.nodes[x.nodes.length - 1]]) {
          const q = nodeXY(id); if (!q || !t) continue;
          const d = Math.hypot(q[0] - t[0], q[1] - t[1]);
          if (d < bd) { bd = d; best = { x, id }; }
        }
      }
      if (!best) return;
      gaps++;
      used.add(best.x);
      const ns = best.x.nodes[0] === best.id ? best.x.nodes : best.x.nodes.slice().reverse();
      for (const id of ns) seq.push(id);
    }
  };
  for (const w of list) {
    if (used.has(w) || isClosed(w)) continue;
    used.add(w);
    // sentido: hacia el siguiente miembro de la lista
    const i = list.indexOf(w), nx = list[i + 1];
    let seq = w.nodes.slice();
    if (nx && (endsAt(nx, seq[0]) || (isClosed(nx) && nx.nodes.includes(seq[0])))) seq.reverse();
    extend(seq);
    // y hacia atrás desde el comienzo
    const back = [seq[0]];
    extend(back);
    if (back.length > 1) seq = back.slice(1).reverse().concat(seq);
    pieces.push(seq);
  }
  return {
    pieces: orient(pieces).map((seq) => seq.map(nodeXY).filter(Boolean)),
    gaps,
  };
}

// Sentido de circulación: las vías de un solo sentido (oneway, redondeles, autopistas) dicen por
// dónde puede ir el bus. Un tramo que quedó al revés se da vuelta, y un trecho de más de 60 m que
// todavía va en contravía (un salto a la otra calzada, un redondel recorrido al revés) se corta.
const allowed = new Set(); // "a>b": de a hacia b se puede
for (const w of ways.values()) {
  const t = w.tags || {}, hw = t.highway;
  if (!hw || !w.nodes) continue;
  let dir = 0;
  if (/^(yes|true|1)$/.test(t.oneway || '')) dir = 1;
  else if (t.oneway === '-1' || t.oneway === 'reverse') dir = -1;
  else if (t.oneway !== 'no' && (/^(roundabout|circular)$/.test(t.junction || '') || hw === 'motorway')) dir = 1;
  if (!dir) continue;
  for (let i = 1; i < w.nodes.length; i++) allowed.add(dir > 0 ? w.nodes[i - 1] + '>' + w.nodes[i] : w.nodes[i] + '>' + w.nodes[i - 1]);
}
const pairLen = (a, b) => { const p = nodeXY(a), q = nodeXY(b); return p && q ? Math.hypot(q[0] - p[0], q[1] - p[1]) : 0; };
const pairSign = (a, b) => (allowed.has(a + '>' + b) ? 1 : allowed.has(b + '>' + a) ? -1 : 0);
export let wrongCut = 0;
function orient(pieces) {
  const out = [];
  for (let seq of pieces) {
    let ok = 0, bad = 0;
    for (let i = 1; i < seq.length; i++) { const sg = pairSign(seq[i - 1], seq[i]), l = pairLen(seq[i - 1], seq[i]); if (sg > 0) ok += l; else if (sg < 0) bad += l; }
    if (bad > ok) seq = seq.slice().reverse();
    // corta los trechos en contravía (los de doble sentido en medio no cuentan como trecho bueno)
    let start = 0, runA = -1, runLen = 0;
    const flush = (a, b) => { if (b - a >= 1) out.push(seq.slice(a, b + 1)); };
    for (let i = 1; i < seq.length; i++) {
      const sg = pairSign(seq[i - 1], seq[i]);
      if (sg < 0) { if (runA < 0) { runA = i - 1; runLen = 0; } runLen += pairLen(seq[i - 1], seq[i]); }
      else if (sg > 0 && runA >= 0) {
        if (runLen > 60) { flush(start, runA); start = i - 1; wrongCut += runLen; }
        runA = -1;
      }
    }
    if (runA >= 0 && runLen > 60) { flush(start, runA); wrongCut += runLen; } else flush(start, seq.length - 1);
  }
  return out;
}

// Douglas-Peucker
function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, az] = pts[a], [bx, bz] = pts[b], dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1;
    let md = 0, mi = -1;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((pts[i][0] - ax) * dz - (pts[i][1] - az) * dx) / L; if (d > md) { md = d; mi = i; } }
    if (md > tol) { keep[mi] = 1; stack.push([a, mi], [mi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

const out = [];
for (const r of trunks) {
  const name = r.tags.name || '';
  const ref = /^Bus: Express/.test(name) ? 'EX' : name.match(/^(T\d|S8)/)[1];
  const { pieces, gaps } = chain(r);
  const plen = (pts) => { let l = 0; for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return l; };
  const cut = pieces;
  const good = cut.filter((pc) => plen(pc) > 400).map((pc) => simplify(pc, 1.2));
  if (!good.length) continue;
  for (const pts of good) {
  const len = plen(pts);
  // estaciones de la troncal: andenes a menos de 32 m del recorrido y paralelos a él
  const st = [];
  places.metro.forEach((s, i) => {
    const ux = Math.cos(s.a), uz = Math.sin(s.a);
    for (let k = 1; k < pts.length; k++) {
      const [ax, az] = pts[k - 1], [bx, bz] = pts[k], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((s.x - ax) * dx + (s.z - az) * dz) / L2));
      const d = Math.hypot(s.x - ax - dx * t, s.z - az - dz * t);
      if (d < 32 && Math.abs(ux * dx + uz * dz) / Math.sqrt(L2) > 0.8) { st.push(i); break; }
    }
  });
  const dest = name.replace(/^(T\d|S8|Bus: Express - Playita:)\s*/, '').replace(/Maritimo/g, 'Marítimo').replace('=>', '→').trim();
  out.push({ ref, name: dest, color: COLOR[ref] || '#1f7a8c', len: Math.round(len), st, p: pts.flatMap(([x, z]) => [Math.round(x * 2) / 2, Math.round(z * 2) / 2]) });
  console.log(`${ref} ${dest}: tramo de ${(len / 1000).toFixed(1)} km, ${pts.length} puntos, ${st.length} estaciones (${gaps} saltos cortos)`);
  }
}
console.log(`trechos en contravía cortados: ${Math.round(wrongCut)} m`);
// Las troncales 1 a 4 se arman parada por parada (metro-lines.mjs); de las relaciones quedan el Expreso y el S8.
const T = buildLines(places, new URL('../public/data/regions/', import.meta.url), { ways, nodes, proj }, out.filter((r) => /^(T[1-3]|EX)$/.test(r.ref)));
for (const n of T.notes) console.log('  ! ' + n);
const routes = [...T.routes, ...out.filter((r) => !/^(T[1-4]|EX)$/.test(r.ref))];
routes.sort((a, b) => a.ref.localeCompare(b.ref));
console.log(`${T.stations.length} estaciones y paradas (${T.stations.length - places.metro.length} nuevas)`);
writeFileSync(new URL('../public/data/metroroutes.json', import.meta.url), JSON.stringify({ routes, lines: T.lines, stations: T.stations }));
