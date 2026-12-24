// Prueba rápida de las misiones con historia (corre en Node, sin navegador):
// revisa que cada misión tenga sus escenas y pasos bien armados, que cada persona que habla exista y
// tenga retrato, que los lugares de la historia caigan cerca de una vereda real (jobspots.json) y que
// los retratos SVG se armen sin valores rotos.
import fs from 'node:fs';
import { CHARACTERS, PLACES, MISSIONS, ENCARGOS, VINETAS } from '../src/story.js';
import { portraitSVG, portraitURL } from '../src/portraits.js';
import { POSTALES, postalFor, postalURL } from '../src/postales.js';

let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${name} ${extra}`); };

const TYPES = new Set(['car', 'goto', 'deliver', 'follow', 'chase', 'talk', 'vinetas', 'pelea', 'maneja', 'huida', 'espera']);
const SIN_TEXTO = new Set(['talk', 'vinetas', 'espera']);
const speakers = new Set();
const ids = new Set();
for (const m of [...MISSIONS, ...ENCARGOS]) {
  check(`misión ${m.id}: id único`, !ids.has(m.id)); ids.add(m.id);
  check(`misión ${m.id}: título`, typeof m.title === 'string' && m.title.length > 3, m.title);
  if (!m.ctl) { // las que llevan sus diálogos en imágenes (ctl) no tienen escenas de texto
    check(`misión ${m.id}: escena de entrada`, Array.isArray(m.intro) && m.intro.length > 0);
    check(`misión ${m.id}: escena de salida`, Array.isArray(m.outro) && m.outro.length > 0);
  }
  check(`misión ${m.id}: pago`, Number.isFinite(m.pay) && m.pay > 0, '$' + m.pay);
  if (!m.auto) check(`misión ${m.id}: empieza en un lugar conocido`, !!PLACES[m.start], m.start);
  for (const w of m.who || []) check(`misión ${m.id}: pasajero ${w} existe`, !!CHARACTERS[w]);
  check(`misión ${m.id}: tiene pasos`, m.steps.length > 0);
  for (const st of m.steps) {
    check(`misión ${m.id}: paso ${st.type} conocido`, TYPES.has(st.type));
    if (!SIN_TEXTO.has(st.type)) check(`misión ${m.id}: paso ${st.type} con texto`, typeof st.text === 'string' && st.text.length > 5);
    if (st.to) check(`misión ${m.id}: destino ${st.to} existe`, !!PLACES[st.to]);
    if (st.type === 'deliver') check(`misión ${m.id}: deliver con pasajeros`, (m.who || []).length > 0);
    if (st.type === 'follow') check(`misión ${m.id}: follow con near < far`, st.near < st.far && st.time > 0);
    if (st.type === 'chase') check(`misión ${m.id}: chase con números`, st.need > 0 && st.near > 0 && st.lost > st.near && st.limit > st.need);
    if (st.type === 'vinetas') for (const n of st.n) {
      const V = VINETAS[m.id], e = V && V[n];
      check(`misión ${m.id}: imagen ${n} con cuadros y descripción`, !!e && e.t.length > 20 && e.p.every(([a, b, c, d]) => a >= 0 && b >= 0 && c <= 1 && d <= 1 && c - a > 0.2 && d - b > 0.5));
      const f = `public/${(V ? V.dir : '').replace('./', '')}${n}.webp`;
      check(`misión ${m.id}: archivo ${f}`, fs.existsSync(f) && fs.statSync(f).size < 700e3, fs.existsSync(f) ? Math.round(fs.statSync(f).size / 1024) + ' kB' : 'no está');
    }
    for (const l of st.lines || []) speakers.add(l[0]);
  }
  for (const l of [...(m.intro || []), ...(m.outro || []), ...(m.outroOnTime || []), ...(m.outroLate || [])]) {
    speakers.add(l[0]);
    check(`misión ${m.id}: línea con texto`, Array.isArray(l) && typeof l[1] === 'string' && l[1].length > 2, String(l[1]).slice(0, 30));
  }
}
// los encargos sueltos: se aceptan por el teléfono y el paso con tiempo dice por qué falla
for (const m of ENCARGOS) {
  check(`encargo ${m.id}: suelto y no automático`, m.side === true && !m.auto);
  check(`encargo ${m.id}: chat con respuesta para aceptar`, !!(m.chat && m.chat.from && CHARACTERS[m.chat.from] && m.chat.msgs.length && m.chat.yes), m.chat && m.chat.yes);
  for (const st of m.steps) if (st.limit && !st.soft) check(`encargo ${m.id}: tiempo límite y motivo al fallar`, st.limit > 0 && typeof st.late === 'string', st.limit + ' s');
}
const jj = ENCARGOS.find((m) => m.id === 'jj');
check('JJ: acepta con «Voy» y espera en el Rectorado', jj && jj.chat.yes === 'Voy' && jj.start === 'rectorado' && PLACES.rectorado.who === 'jj');
check('JJ: espera en el paradero del Rectorado (-2.14858, -79.96443)', PLACES.rectorado.spot && Math.hypot(PLACES.rectorado.spot[0] + 9002.8, PLACES.rectorado.spot[1] + 4768.4) < 3);
check('JJ: 10 minutos para llegar al aeropuerto', jj && jj.steps[0].to === 'aeropuerto' && jj.steps[0].limit === 600);
const caf = ENCARGOS.find((m) => m.id === 'cafivas');
check('Cafivas: el mensaje y la respuesta del guion', caf && caf.chat.msgs[0] === 'Holiii, nos puedes recoger en SA que ya estamos por salir?' && caf.chat.yes === 'Voy. En 8 minutos estoy ahí.');
check('Cafivas: sale junto a Village Plaza a la 01:30', caf && caf.salto.hora === 1.5 && caf.salto.name === 'Village Plaza');
check('Cafivas: las 10 imágenes, en orden y una sola vez', caf && caf.steps.flatMap((s) => s.n || []).join() === '1,2,3,4,5,6,7,8,9,10');
check('Cafivas: dos peleas, primero Pelado', caf && caf.steps.filter((s) => s.type === 'pelea').map((s) => s.rival).join() === 'pelado,amigo');
check('la misión automática no es la primera', !MISSIONS[0].auto);
for (const s of speakers) check(`quien habla existe: ${s}`, s === 'narra' || !!CHARACTERS[s]);
// nadie del juego se llama como alguien real conocido: los nombres son simples y sin apellido
for (const [id, c] of Object.entries(CHARACTERS)) {
  check(`personaje ${id}: nombre y rol`, !!c.name && !!c.role, c.name);
  if (c.img) { check(`personaje ${id}: imagen en public/`, fs.existsSync('public/' + c.img), c.img); continue; }
  const svg = portraitSVG(id, c.look);
  check(`personaje ${id}: retrato SVG sin NaN ni undefined`, svg.startsWith('<svg') && !/NaN|undefined/.test(svg), svg.length + ' bytes');
  check(`personaje ${id}: URL de datos`, portraitURL(id, c.look).startsWith('data:image/svg+xml'));
  check(`personaje ${id}: colores del muñeco en la calle`, !!(c.npc && c.npc.shirt && c.npc.skin));
}
// los lugares fijos caen junto a una vereda real
const js = JSON.parse(fs.readFileSync('public/data/jobspots.json', 'utf8'));
const nearest = (x, z) => { let bd = Infinity; for (const s of js.spots) bd = Math.min(bd, Math.hypot(s[0] - x, s[1] - z)); return bd; };
for (const [id, p] of Object.entries(PLACES)) {
  if (!p.at) continue;
  const d = nearest(p.at[0], p.at[1]);
  check(`lugar ${id}: vereda a menos de 150 m`, d < 150, Math.round(d) + ' m');
}
// los lugares con punto exacto (spot) caen junto a una calle para carros
const DRIVE = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link', 'residential', 'unclassified', 'living_street', 'service', 'road']);
const spots = Object.entries(PLACES).filter(([, p]) => p.spot);
if (spots.length) {
  const best = Object.fromEntries(spots.map(([id]) => [id, Infinity]));
  for (const f of fs.readdirSync('public/data/regions')) {
    const reg = JSON.parse(fs.readFileSync('public/data/regions/' + f, 'utf8'));
    for (const c of Object.values(reg)) for (const r of c.roads || []) {
      if (!DRIVE.has(r.t)) continue;
      for (let i = 0; i < r.p.length - 2; i += 2) {
        const [ax, az, bx, bz] = r.p.slice(i, i + 4), dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
        for (const [id, p] of spots) {
          const [x, z] = p.spot, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
          best[id] = Math.min(best[id], Math.hypot(ax + t * dx - x, az + t * dz - z));
        }
      }
    }
  }
  for (const [id] of spots) check(`lugar ${id}: a menos de 8 m de una calle`, best[id] < 8, best[id].toFixed(1) + ' m');
}
// la UPC de Sauces 9 (el inicio) y alguna UPC lejos de la Bahía
const posts = JSON.parse(fs.readFileSync('public/data/police.json', 'utf8')).posts || [];
check('hay UPC de Sauces 9', posts.some((p) => p.k === 'upc' && p.n === 'Sauces 9'));
const far = posts.filter((p) => p.k === 'upc' && (p.r || p.street) && Math.hypot(p.x - PLACES.upc.from[0], p.z - PLACES.upc.from[1]) > PLACES.upc.min);
check('hay una UPC para la denuncia', far.length > 0, far.length + ' UPC');

// postales de fondo de las escenas
const pids = new Set();
for (const p of POSTALES) {
  check(`postal ${p.id}: id único y nombre`, !pids.has(p.id) && !!p.name, p.name); pids.add(p.id);
  for (const tel of [false, true]) {
    const f = 'public/' + postalURL(p, tel), ok = fs.existsSync(f);
    check(`postal ${p.id}: archivo ${tel ? 'celular' : 'compu'}`, ok && fs.statSync(f).size < 450 * 1024, ok ? Math.round(fs.statSync(f).size / 1024) + ' KB' : f);
  }
}
check('hay postales', POSTALES.length > 0, POSTALES.length + '');
MISSIONS.forEach((m, i) => {
  if (m.postal) check(`misión ${m.id}: postal ${m.postal} existe`, pids.has(m.postal));
  check(`misión ${m.id}: tiene postal de fondo`, !!postalFor(m, i), (postalFor(m, i) || {}).id);
});
check('el protagonista usa el retrato enmarcado', CHARACTERS.tu.framed === true && fs.existsSync('public/' + CHARACTERS.tu.img));

console.log(fails ? `\n${fails} fallas` : '\nTodo bien');
process.exit(fails ? 1 : 0);
