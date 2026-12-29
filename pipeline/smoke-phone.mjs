// Prueba rápida del teléfono (phone.js, app QuéFue) en Node, sin navegador:
// cada misión que se ofrece por mensaje tiene sus textos; los mensajes llegan, no leídos; responder
// «ahorita no» deja la oferta para después; responder que sí llama a missions.accept y manda la ubicación;
// el historial se arma igual desde el avance guardado.
globalThis.document = { getElementById: () => null, body: { classList: { contains: () => false } } };
globalThis.addEventListener = () => {};
const fs = await import('node:fs');
const { CHARACTERS, PLACES, MISSIONS } = await import('../src/story.js');
const { Phone, APP, APP_ICON } = await import('../src/phone.js');

const ph0 = new Phone();
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${name} ${extra}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

check('la app tiene nombre propio (no es WhatsApp)', APP === 'QuéFue' && !/whats/i.test(APP + APP_ICON));
for (const m of MISSIONS) {
  const c = m.chat;
  check(`misión ${m.id}: mensaje en el teléfono`, !!c && !!CHARACTERS[c.from] && Array.isArray(c.msgs) && c.msgs.length > 0 && c.msgs.every((t) => typeof t === 'string' && t.length > 5), c && c.from);
  if (!c || m.auto) continue;
  check(`misión ${m.id}: respuestas sí, no y después`, [c.yes, c.no, c.later, c.wait].every((t) => typeof t === 'string' && t.length > 5));
  check(`misión ${m.id}: contestan al aceptar`, Array.isArray(c.ok) && c.ok.length > 0);
  check(`misión ${m.id}: escribe quien da la misión`, PLACES[m.start] && PLACES[m.start].who === c.from, `${c.from} / ${PLACES[m.start] && PLACES[m.start].who}`);
}

for (const [id, c] of Object.entries(CHARACTERS)) if (c.foto) check(`${id}: su foto de perfil existe`, fs.existsSync(new URL(`../public/${c.foto}`, import.meta.url)), c.foto);
check('Cafiva Baby tiene su foto de perfil en el chat', ph0.avatar('baby').includes('foto-baby.webp'));

// una partida nueva: llega el mensaje de la Señora Chelita
const acc = [];
const places = Object.fromEntries(Object.keys(PLACES).map((k) => [k, { x: 0, z: 0, label: PLACES[k].label, who: PLACES[k].who }]));
const missions = { places, player: { pos: { x: 300, z: 400 } }, where: () => 'Sauces 9', accept: (m) => acc.push(m.id) };
const ph = new Phone({ missions, clock: () => '16:30' });
ph.rebuild(MISSIONS, () => false, () => false);
check('al empezar no hay chats', ph.threads.length === 0);
ph.offer(MISSIONS[0]);
await sleep(900 + 1500 * (MISSIONS[0].chat.msgs.length - 1) + 400);
const th = ph.thread('aracely', false);
check('llegan los mensajes de la Señora Chelita', th && th.msgs.length === MISSIONS[0].chat.msgs.length, th && th.msgs.length);
check('quedan sin leer', ph.unread === MISSIONS[0].chat.msgs.length, ph.unread);
check('con la hora del juego', th.msgs.every((m) => m.t === '16:30'));
ph.openChat('aracely');
check('al abrir el chat se leen', ph.unread === 0);
check('dos respuestas: sí y ahorita no', ph.replies(th).length === 2 && ph.replies(th)[0].yes && !ph.replies(th)[1].yes);
ph.answer(1);
await sleep(1900);
check('«ahorita no»: no acepta y le contestan', acc.length === 0 && th.msgs[th.msgs.length - 1].text === MISSIONS[0].chat.wait);
check('queda una respuesta para aceptar después', ph.replies(th).length === 1 && ph.replies(th)[0].text === MISSIONS[0].chat.later);
ph.answer(0);
check('al responder que sí se acepta la misión', acc[0] === 'viveres');
await sleep(1500 * 2 + 400);
check('le contestan y mandan la ubicación', th.msgs[th.msgs.length - 1].loc === 'aracely' && th.msgs.some((m) => m.text === MISSIONS[0].chat.ok[0]));
check('ya no hay nada que responder', ph.replies(th).length === 0 && !th.offer);
check('la ubicación dice el lugar y la distancia', /Víveres Chelita/.test(ph.locText('aracely').name) && /500 m/.test(ph.locText('aracely').where), JSON.stringify(ph.locText('aracely')));

// una partida avanzada: el historial se arma desde el avance, ya leído
const done = new Set(['viveres', 'motorizado', 'camioneta']);
const ph2 = new Phone({ missions, clock: () => '' });
ph2.rebuild(MISSIONS, (m) => done.has(m.id), (m) => m.id === 'denuncia');
check('historial: cuatro chats (Chelita, Kléber, Karina, Don Lalo)', ph2.threads.length === 4, ph2.threads.map((t) => t.who).join(','));
check('historial: todo leído y sin ofertas pendientes', ph2.unread === 0 && ph2.threads.every((t) => !t.offer));
check('historial: cada chat termina con la ubicación', ph2.threads.every((t) => t.msgs[t.msgs.length - 1].loc));

console.log(fails ? `\n${fails} fallas` : '\nTodo bien');
process.exit(fails ? 1 : 0);
