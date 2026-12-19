// Prueba rápida de las misiones con historia (corre en Node, sin navegador):
// revisa que cada misión tenga sus escenas y pasos bien armados, que cada persona que habla exista y
// tenga retrato, que los lugares de la historia caigan cerca de una vereda real (jobspots.json) y que
// los retratos SVG se armen sin valores rotos.
import fs from 'node:fs';
import { CHARACTERS, PLACES, MISSIONS } from '../src/story.js';
import { portraitSVG, portraitURL } from '../src/portraits.js';
import { POSTALES, postalFor, postalURL } from '../src/postales.js';

let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${name} ${extra}`); };

const TYPES = new Set(['car', 'goto', 'deliver', 'follow', 'chase', 'talk']);
const speakers = new Set();
const ids = new Set();
for (const m of MISSIONS) {
  check(`misión ${m.id}: id único`, !ids.has(m.id)); ids.add(m.id);
  check(`misión ${m.id}: título`, typeof m.title === 'string' && m.title.length > 3, m.title);
  check(`misión ${m.id}: escena de entrada`, Array.isArray(m.intro) && m.intro.length > 0);
  check(`misión ${m.id}: escena de salida`, Array.isArray(m.outro) && m.outro.length > 0);
  check(`misión ${m.id}: pago`, Number.isFinite(m.pay) && m.pay > 0, '$' + m.pay);
  if (!m.auto) check(`misión ${m.id}: empieza en un lugar conocido`, !!PLACES[m.start], m.start);
  for (const w of m.who || []) check(`misión ${m.id}: pasajero ${w} existe`, !!CHARACTERS[w]);
  check(`misión ${m.id}: tiene pasos`, m.steps.length > 0);
  for (const st of m.steps) {
    check(`misión ${m.id}: paso ${st.type} conocido`, TYPES.has(st.type));
    if (st.type !== 'talk') check(`misión ${m.id}: paso ${st.type} con texto`, typeof st.text === 'string' && st.text.length > 5);
    if (st.to) check(`misión ${m.id}: destino ${st.to} existe`, !!PLACES[st.to]);
    if (st.type === 'deliver') check(`misión ${m.id}: deliver con pasajeros`, (m.who || []).length > 0);
    if (st.type === 'follow') check(`misión ${m.id}: follow con near < far`, st.near < st.far && st.time > 0);
    if (st.type === 'chase') check(`misión ${m.id}: chase con números`, st.need > 0 && st.near > 0 && st.lost > st.near && st.limit > st.need);
    for (const l of st.lines || []) speakers.add(l[0]);
  }
  for (const l of [...m.intro, ...m.outro, ...(m.outroOnTime || []), ...(m.outroLate || [])]) {
    speakers.add(l[0]);
    check(`misión ${m.id}: línea con texto`, Array.isArray(l) && typeof l[1] === 'string' && l[1].length > 2, String(l[1]).slice(0, 30));
  }
}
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
