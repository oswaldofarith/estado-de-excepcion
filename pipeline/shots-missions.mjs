// Prueba de las misiones con historia en un Chromium sin pantalla (computadora y teléfono):
// cada misión llega como mensaje al teléfono del juego (app QuéFue, tecla P o 📱) y se acepta respondiendo
// en el chat (la primera vez, antes se dice «ahorita no»); empieza en Sauces 9, camina hasta Señora Chelita y abre la escena de diálogo (con capturas de los retratos),
// la pasa con Enter (o tocando), sube al Deepal y juega las cinco misiones del primer capítulo llevando el
// carro de un lugar a otro (la prueba lo traslada), con el seguimiento y la escapada de la camioneta gris.
// Al final revisa el pago, que el avance quede guardado y que siga ahí al recargar la página.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-missions.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let fails = 0;
const check = (size, name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`); };
const waitFor = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const start = async (page, tel, q) => {
  await page.goto(base + q, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(2500);
};
const talkOpen = (page) => page.evaluate(() => window.__gye.missions.talk.isOpen);
const state = (page) => page.evaluate(() => {
  const M = window.__gye.missions, a = M.active, st = a && a.m.steps[a.i];
  return { mis: a ? a.m.id : null, step: st ? st.type : null, done: [...M.done], money: window.__gye.wallet.money, talk: M.talk.isOpen };
});
// lleva al jugador (en su carro, si va en uno) cerca de un lugar de la historia: primero a 45 m, espera
// que carguen las calles, y después junto al lugar
const goNear = async (page, place, off = 3) => {
  for (const dist of [45, off]) {
    await page.evaluate(([place, dist]) => {
      const g = window.__gye, M = g.missions, p = M.places[place], P = g.player, v = P.vehicle;
      const a = p.h + Math.PI; // hacia la calle
      const x = p.x + Math.cos(a) * dist, z = p.z + Math.sin(a) * dist;
      if (v) { v.pos.x = x; v.pos.z = z; v.vel.x = v.vel.z = 0; v.heading = p.h + Math.PI / 2; v.sync(); }
      P.pos.x = x; P.pos.z = z;
    }, [place, dist]);
    if (dist > off) await waitFor(page, () => window.__gye.world.pending === 0, 60000);
    await page.waitForTimeout(600);
  }
};
// el teléfono: espera el mensaje de quien ofrece la misión, abre el teléfono y el chat y responde que sí
// (con decline, antes responde «ahorita no» y luego acepta con la respuesta de después)
const phoneOpen = (page) => page.evaluate(() => { const el = document.getElementById('phone'); return !!el && !el.classList.contains('hidden') && el.getBoundingClientRect().height > 300; });
const acceptByPhone = async (page, tel, size, who, mis, { decline = false, shots = '', only = '', pick = false } = {}) => {
  check(size, `${mis}: llega el mensaje de ${who}`, await waitFor(page, (w) => window.__gye.phone.threads.some((t) => t.who === w && t.offer), 40000, who));
  await page.waitForTimeout(400);
  if (shots) {
    // la máquina de pruebas va lenta: el aviso puede tardar en salir
    check(size, `${mis}: aviso del mensaje y punto rojo en 📱`, await waitFor(page, () => document.getElementById('btn-phone').classList.contains('new') && /QuéFue/.test(document.getElementById('toast').textContent), 5000), await page.evaluate(() => document.getElementById('btn-phone').className + ' · ' + document.getElementById('toast').textContent.slice(0, 120)));
    await page.screenshot({ path: `${out}/${shots}-a-aviso.png` });
  }
  if (tel) await page.tap('#btn-phone'); else await page.keyboard.press('KeyP');
  check(size, `${mis}: se abre el teléfono`, await waitFor(page, () => !document.getElementById('phone').classList.contains('hidden'), 3000) && (await phoneOpen(page)));
  // el teléfono se ve en la mano sobre una foto (en la vereda, o dentro del carro si vas manejando), con la app sobre la pantalla del celular
  {
    const car = await page.evaluate(() => !!window.__gye.player.vehicle);
    const where = car ? 'en el carro' : 'a pie';
    check(size, `${mis}: ${where} se ve la foto del celular en la mano`, await waitFor(page, (c) => { const i = document.querySelector('#phone.pic .ph-pic-bg'); return !!i && i.complete && i.naturalWidth > 0 && document.getElementById('phone').classList.contains('car') === c && i.src.includes(c ? 'carro-' : 'a-pie'); }, 8000, car) && (await page.evaluate(() => document.querySelector('#phone .ph-pic-bg').decode().then(() => true, () => false))));
    const r = await page.evaluate(() => { const b = document.querySelector('#phone .ph-pic-scr').getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: innerWidth, h: innerHeight }; });
    check(size, `${mis}: ${where}, la pantalla del celular entra completa`, r.l >= -2 && r.t >= -2 && r.r <= r.w + 2 && r.b <= r.h + 2 && r.r - r.l > 200, JSON.stringify(r));
  }
  if (shots) {
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/${shots}-b-chats.png` });
    check(size, 'el juego se pausa con el teléfono abierto', await page.evaluate(async () => { const v = window.__gye.daynight.hour; await new Promise((r) => setTimeout(r, 600)); return window.__gye.daynight.hour === v; }));
  }
  if (tel) await page.tap(`#phone [data-chat="${who}"]`);
  else {
    // el chat con el mensaje nuevo ya está elegido: Enter lo abre (con dos chats sin leer, se baja con ↓ hasta el que toca)
    const selIs = () => page.evaluate((w) => { const t = window.__gye.phone.threads[window.__gye.phone.sel]; return !!t && t.who === w; }, who);
    if (pick) for (let k = 0; k < 6 && !(await selIs()); k++) await page.keyboard.press('ArrowDown');
    check(size, `${mis}: el chat nuevo queda elegido`, await selIs());
    await page.keyboard.press('Enter');
  }
  check(size, `${mis}: se abre el chat`, await waitFor(page, (w) => window.__gye.phone.view === 'chat' && window.__gye.phone.chat === w && document.querySelectorAll('#phone .ph-reply').length > 0, 3000, who));
  if (only) {
    const rs = await page.evaluate(() => [...document.querySelectorAll('#phone .ph-reply')].map((b) => b.textContent.replace(/^\d/, '').trim()));
    check(size, `${mis}: la única respuesta es «${only}»`, rs.length === 1 && rs[0] === only, JSON.stringify(rs));
  }
  if (shots) await page.screenshot({ path: `${out}/${shots}-c-chat.png` });
  if (decline) {
    if (tel) await page.tap('#phone [data-reply="1"]'); else await page.keyboard.press('Digit2');
    check(size, `${mis}: «ahorita no» no acepta la misión`, await waitFor(page, (w) => { const t = window.__gye.phone.thread(w, false); return t.declined && document.querySelectorAll('#phone .ph-reply').length === 1; }, 4000, who) && !(await page.evaluate((m) => window.__gye.missions.accepted.has(m), mis)));
    await page.waitForTimeout(2000);
  }
  if (tel) await page.tap('#phone [data-reply="0"]'); else await page.keyboard.press(decline ? 'Digit1' : 'Enter');
  check(size, `${mis}: responder acepta la misión`, await waitFor(page, (m) => window.__gye.missions.accepted.has(m), 3000, mis));
  check(size, `${mis}: mandan la ubicación`, await waitFor(page, () => !!document.querySelector('#phone .ph-loc'), 8000));
  if (shots) { await page.waitForTimeout(300); await page.screenshot({ path: `${out}/${shots}-d-ubicacion.png` }); }
  if (tel) await page.tap('#phone .ph-x'); else await page.keyboard.press('KeyP');
  check(size, `${mis}: se cierra el teléfono`, await waitFor(page, () => document.getElementById('phone').classList.contains('hidden') && !window.__gye.phone.isOpen, 3000));
  await page.waitForTimeout(300);
};

// avanza una línea (si la escena sigue abierta)
const adv = async (page, tel) => {
  if (!(await talkOpen(page))) return;
  // en el teléfono se toca el cuadro; si el toque no llega a tiempo (la máquina de pruebas va lenta) se avanza igual
  if (tel) await page.tap('#talk .tk-box', { timeout: 4000 }).catch(() => page.evaluate(() => window.__gye.missions.talk.advance()));
  else await page.keyboard.press('Enter');
};
// pasa la escena: unas líneas con Enter (o tocando) y el resto con «Saltar»
const skip = async (page, tel, lines = 0) => {
  for (let i = 0; i < lines * 2; i++) {
    if (!(await talkOpen(page))) return;
    await adv(page, tel);
    await page.waitForTimeout(150);
  }
  if (!(await talkOpen(page))) return;
  if (tel) await page.tap('#talk .tk-skip'); else await page.keyboard.press('Escape');
  await waitFor(page, () => !window.__gye.missions.talk.isOpen, 4000);
  await page.waitForTimeout(300);
};
// deja la línea actual escrita completa y saca una captura
const shotLine = async (page, tel, file) => {
  // completa la línea; si ya se escribió sola (la máquina de pruebas va lenta), otro toque pasaría a la siguiente
  if (await page.evaluate(() => { const t = window.__gye.missions.talk; return !!t.lines && t.shown < t.full.length; })) await adv(page, tel);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/${file}` });
};

for (const size of ['pc', 'tel']) {
  if (process.argv[3] && process.argv[3] !== size) continue;
  const tel = size === 'tel';
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  await start(page, tel, '?hora=16');
  // los encargos sueltos (JJ, al final; Las Cafivas, en shots-cafivas.mjs) aquí no se ofrecen, para no cruzarse con el capítulo
  await page.evaluate(() => { const s = window.__gye.missions.sideOffered; s.add('jj'); s.add('cafivas'); });
  const pl = await page.evaluate(() => { const M = window.__gye.missions; return Object.fromEntries(Object.entries(M.places).map(([k, p]) => [k, { x: Math.round(p.x), z: Math.round(p.z), label: p.label, where: M.where(p) }])); });
  check(size, 'los diez lugares de la historia', Object.keys(pl).length === 10, JSON.stringify(pl));
  check(size, 'nadie espera en la vereda antes del mensaje', await page.evaluate(() => !window.__gye.missions.people.has('aracely') && !window.__gye.missions.markPoint()));
  await acceptByPhone(page, tel, size, 'aracely', 'viveres', { decline: true, shots: `${size}-0` });
  check(size, 'Señora Chelita espera cerca del inicio', await waitFor(page, () => window.__gye.missions.people.has('aracely'), 8000));
  check(size, 'el 💬 de la misión en el mapa', await page.evaluate(() => !!window.__gye.missions.markPoint()));
  await page.waitForTimeout(5500);
  await page.screenshot({ path: `${out}/${size}-0-inicio.png` });

  // ---------- 1: Víveres ----------
  await page.evaluate(() => { const g = window.__gye, p = g.missions.places.aracely, P = g.player; P.pos.x = p.x + Math.cos(p.h + Math.PI) * 7; P.pos.z = p.z + Math.sin(p.h + Math.PI) * 7; P.heading = p.h; });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/${size}-1-chelita.png` });
  await page.evaluate(() => { const g = window.__gye, p = g.missions.places.aracely, P = g.player; P.pos.x = p.x + Math.cos(p.h + Math.PI) * 2.5; P.pos.z = p.z + Math.sin(p.h + Math.PI) * 2.5; });
  check(size, 'al llegar a Señora Chelita se abre la escena', await waitFor(page, () => window.__gye.missions.talk.isOpen, 6000));
  check(size, 'la escena se ve', await page.evaluate(() => { const t = document.getElementById('talk'); return !!t && !t.classList.contains('hidden') && t.getBoundingClientRect().height > 300; }));
  await page.waitForTimeout(1200);
  const imgs = await page.evaluate(() => [...document.querySelectorAll('#talk .tk-fig:not(.hidden) img')].map((i) => ({ id: i.dataset.id, ok: i.complete && i.naturalWidth > 0 })));
  check(size, 'los dos retratos cargan', imgs.length === 2 && imgs.every((i) => i.ok), JSON.stringify(imgs));
  check(size, 'la postal de fondo carga', await waitFor(page, () => { const i = document.querySelector('#talk .tk-bg img'); return document.querySelector('#talk .tk-bg.on') && i.naturalWidth > 0; }, 15000), await page.evaluate(() => { const i = document.querySelector('#talk .tk-bg img'); return i.currentSrc + ' ' + i.naturalWidth + 'x' + i.naturalHeight; }));
  check(size, 'el protagonista va con su retrato enmarcado', await page.evaluate(() => document.querySelector('#talk .tk-left').classList.contains('framed')));
  await shotLine(page, tel, `${size}-2-dialogo-chelita.png`);
  check(size, 'el juego se pausa con la escena abierta', await page.evaluate(async () => { const v = window.__gye.daynight.hour; await new Promise((r) => setTimeout(r, 600)); return window.__gye.daynight.hour === v; }));
  // siguiente línea: habla el protagonista
  await adv(page, tel);
  await page.waitForTimeout(200);
  await shotLine(page, tel, `${size}-3-dialogo-tu.png`);
  check(size, 'habla el protagonista a la izquierda', await waitFor(page, () => document.querySelector('#talk .tk-left').classList.contains('on') && document.querySelector('#talk .tk-box').dataset.side === 'left', 3000));
  // pasa todas las líneas una por una
  for (let i = 0; i < 20 && (await talkOpen(page)); i++) {
    await adv(page, tel);
    await page.waitForTimeout(120);
    await adv(page, tel);
    await page.waitForTimeout(120);
  }
  let s = await state(page);
  check(size, 'misión 1: primer paso, subir al carro', s.mis === 'viveres' && s.step === 'car', JSON.stringify(s));
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/${size}-4-panel.png` });
  // sube al Deepal
  await page.evaluate(() => { const g = window.__gye, v = g.ownCar, P = g.player; const s = v.t.W / 2 + 1, h = v.heading; P.pos.x = v.pos.x - Math.sin(h) * s + Math.cos(h) * 0.6; P.pos.z = v.pos.z + Math.cos(h) * s + Math.sin(h) * 0.6; }); // junto a la puerta de adelante: más atrás, E abre la de atrás
  await waitFor(page, () => window.__gye.player.near === window.__gye.ownCar, 4000);
  if (tel) await page.tap('#btn-enter'); else await page.keyboard.press('KeyE');
  check(size, 'sube al Deepal', await waitFor(page, () => window.__gye.player.vehicle === window.__gye.ownCar, 150000), JSON.stringify(await page.evaluate(() => { const g = window.__gye, P = g.player, c = g.ownCar, dx = P.pos.x - c.pos.x, dz = P.pos.z - c.pos.z, h = c.heading; return { adelante: +(dx * Math.cos(h) + dz * Math.sin(h)).toFixed(2), lado: +(dz * Math.cos(h) - dx * Math.sin(h)).toFixed(2), panel: P.panelNear(c), abierta: P.nearPanelOpen, subiendo: !!P.entering, cerca: P.near === c }; })));
  s = await state(page);
  check(size, 'misión 1: ahora a la Alborada', s.step === 'goto', JSON.stringify(s));
  await goNear(page, 'charo', 5);
  check(size, 'llega donde Doña Charo: escena final', await waitFor(page, () => window.__gye.missions.talk.isOpen, 30000));
  await page.waitForTimeout(600);
  await shotLine(page, tel, `${size}-5-charo.png`);
  await skip(page, tel, 1);
  s = await state(page);
  check(size, 'misión 1 cumplida y pagada', s.done.includes('viveres') && s.money >= 19.99, JSON.stringify(s));

  // ---------- 2: El motorizado ----------
  await acceptByPhone(page, tel, size, 'kleber', 'motorizado', { shots: `${size}-5c` });
  await goNear(page, 'kleber', 5);
  check(size, 'misión 2: Goyo', await waitFor(page, () => window.__gye.missions.talk.isOpen, 30000));
  await page.waitForTimeout(600);
  await shotLine(page, tel, `${size}-6-goyo.png`);
  await skip(page, tel);
  s = await state(page);
  check(size, 'misión 2: llevar a Goyo', s.mis === 'motorizado' && s.step === 'deliver', JSON.stringify(s));
  await goNear(page, 'lalo', 5);
  check(size, 'misión 2: llega a la Bahía', await waitFor(page, () => window.__gye.missions.talk.isOpen, 30000));
  await page.waitForTimeout(600);
  await shotLine(page, tel, `${size}-7-lalo.png`);
  await skip(page, tel);
  s = await state(page);
  check(size, 'misión 2 cumplida', s.done.includes('motorizado'), JSON.stringify(s));

  // ---------- 3: La camioneta gris ----------
  await acceptByPhone(page, tel, size, 'karina', 'camioneta');
  await goNear(page, 'karina', 5);
  check(size, 'misión 3: Karina', await waitFor(page, () => window.__gye.missions.talk.isOpen, 30000));
  await page.waitForTimeout(600);
  await shotLine(page, tel, `${size}-8-karina.png`);
  await skip(page, tel);
  check(size, 'aparece la camioneta gris', await waitFor(page, () => { const a = window.__gye.missions.active; return !!(a && a.target); }, 12000));
  await page.waitForTimeout(4000);
  // se pone detrás de la camioneta a 45 m y deja pasar el tiempo del seguimiento
  const follow = async (dist, secs) => {
    const t0 = Date.now();
    const a0 = (await state(page)).step;
    while (Date.now() - t0 < secs * 1000) {
      const st = await page.evaluate((dist) => {
        const g = window.__gye, a = g.missions.active, T = a && a.target, v = g.player.vehicle;
        if (!T || !v) return null;
        const h = T.heading;
        v.pos.x = T.pos.x - Math.cos(h) * dist; v.pos.z = T.pos.z - Math.sin(h) * dist; v.heading = h; v.vel.x = T.vel.x; v.vel.z = T.vel.z; v.sync();
        return { step: a.m.steps[a.i].type, p: a.st.p || 0 };
      }, dist);
      if (st && (st.step === 'talk' || st.step !== a0)) return;
      if (await talkOpen(page)) return;
      await page.waitForTimeout(250);
    }
  };
  await page.evaluate(() => { const a = window.__gye.missions.active; a.st.got = a.m.steps[a.i].time - 2.5; });
  await follow(45, 3);
  await page.screenshot({ path: `${out}/${size}-9-seguir.png` });
  check(size, 'el panel muestra el seguimiento', await page.evaluate(() => !document.getElementById('mis').classList.contains('hidden') && /camioneta/.test(document.getElementById('mis').textContent)), await page.textContent('#mis'));
  await follow(45, 40);
  check(size, 'escena a mitad de la misión', await waitFor(page, () => window.__gye.missions.talk.isOpen, 30000));
  await page.waitForTimeout(400);
  await shotLine(page, tel, `${size}-10-escena.png`);
  await skip(page, tel);
  s = await state(page);
  check(size, 'misión 3: la camioneta escapa', s.step === 'chase', JSON.stringify(s));
  await page.evaluate(() => { const a = window.__gye.missions.active; a.st.got = a.m.steps[a.i].need - 1.5; });
  await follow(18, 2);
  await page.screenshot({ path: `${out}/${size}-11-escapa.png` });
  await follow(18, 40);
  check(size, 'misión 3: la policía la detiene', await waitFor(page, () => window.__gye.missions.talk.isOpen, 30000));
  await page.waitForTimeout(600);
  // la línea de la sargento Vera
  await adv(page, tel);
  await page.waitForTimeout(100);
  await adv(page, tel);
  await page.waitForTimeout(200);
  await shotLine(page, tel, `${size}-12-vera.png`);
  await skip(page, tel);
  s = await state(page);
  check(size, 'misión 3 cumplida', s.done.includes('camioneta'), JSON.stringify(s));

  // ---------- 4: La denuncia ----------
  await acceptByPhone(page, tel, size, 'lalo', 'denuncia', { shots: `${size}-11` });
  await goNear(page, 'lalo', 5);
  check(size, 'misión 4: Don Lalo', await waitFor(page, () => window.__gye.missions.talk.isOpen, 30000));
  await skip(page, tel);
  await goNear(page, 'upc', 5);
  check(size, 'misión 4: llega a la UPC', await waitFor(page, () => window.__gye.missions.talk.isOpen, 30000));
  await page.waitForTimeout(600);
  await skip(page, tel);
  s = await state(page);
  check(size, 'misión 4 cumplida', s.done.includes('denuncia'), JSON.stringify(s));

  // ---------- 5: Antes del toque de queda (empieza sola) ----------
  check(size, 'misión 5 empieza sola', await waitFor(page, () => window.__gye.missions.talk.isOpen, 90000));
  check(size, 'misión 5: la Señora Chelita avisa por el teléfono', await waitFor(page, () => window.__gye.phone.thread('aracely', false).msgs.some((m) => /toque de queda/.test(m.text || '')), 8000));
  await page.waitForTimeout(500);
  await shotLine(page, tel, `${size}-13-narrador.png`);
  await skip(page, tel);
  await goNear(page, 'aracely', 5);
  check(size, 'misión 5: vuelve donde la Señora Chelita', await waitFor(page, () => window.__gye.missions.talk.isOpen, 20000));
  await page.waitForTimeout(400);
  await skip(page, tel);
  s = await state(page);
  check(size, 'capítulo terminado', s.done.length === 5 && !s.mis, JSON.stringify(s));
  check(size, 'pagos de las cinco misiones', s.money >= 5 + 15 + 20 + 40 + 25 + 30 + 20 - 0.01, '$' + s.money);
  await page.screenshot({ path: `${out}/${size}-14-final.png` });

  // ---------- avance guardado ----------
  const saved = await page.evaluate(() => { const k = Object.keys(localStorage).join(','); return { k, mis: localStorage.getItem('estado-de-excepcion.misiones'), part: localStorage.getItem('estado-de-excepcion.partida') }; });
  check(size, 'el avance se guarda', /viveres/.test((saved.mis || '') + (saved.part || '')), saved.k);
  await start(page, tel, '?hora=16');
  const after = await page.evaluate(() => [...window.__gye.missions.done]);
  check(size, 'al recargar sigue el avance', after.length === 5, JSON.stringify(after));
  const chats = await page.evaluate(() => window.__gye.phone.threads.map((t) => t.who + ':' + t.msgs.length));
  check(size, 'al recargar el teléfono tiene los cuatro chats', chats.length === 4, chats.join(' '));

  // ---------- ?mision=3 para probar ----------
  await start(page, tel, '?en=-1300,-6850&mision=3');
  check(size, '?mision=3 empieza en la tercera', await page.evaluate(() => window.__gye.missions.next.id === 'camioneta'));

  // ---------- encargo suelto: JJ, del Rectorado de la ESPOL al aeropuerto en 10 minutos ----------
  await start(page, tel, '?en=rectorado&hora=10');
  await page.evaluate(() => { localStorage.clear(); window.__gye.missions.sideOffered.add('cafivas'); window.__gye.missions.t0 -= 70000; }); // que el mensaje llegue ya
  {
    const d = await page.evaluate(() => { const g = window.__gye, p = g.missions.places.rectorado; return p ? Math.hypot(g.player.pos.x - p.x, g.player.pos.z - p.z) : -1; });
    check(size, 'JJ: ?en=rectorado empieza a una cuadra del paradero, no encima', d > 40 && d < 300, `a ${d.toFixed(0)} m`);
  }
  const jp = await page.evaluate(() => { const M = window.__gye.missions; return ['rectorado', 'aeropuerto'].map((k) => M.places[k] && M.places[k].label + ' (' + Math.round(M.places[k].x) + ', ' + Math.round(M.places[k].z) + ')'); });
  check(size, 'JJ: el Rectorado y el aeropuerto están en el mapa', jp.every(Boolean), jp.join(' · '));
  await acceptByPhone(page, tel, size, 'jj', 'jj', { shots: `${size}-jj-0`, only: 'Voy', pick: true });
  // al Deepal y hasta el paradero del Rectorado
  await page.evaluate(() => { const g = window.__gye, v = g.ownCar, P = g.player; const s = v.t.W / 2 + 1, h = v.heading; P.pos.x = v.pos.x - Math.sin(h) * s + Math.cos(h) * 0.6; P.pos.z = v.pos.z + Math.cos(h) * s + Math.sin(h) * 0.6; }); // junto a la puerta de adelante: más atrás, E abre la de atrás
  await waitFor(page, () => window.__gye.player.near === window.__gye.ownCar, 4000);
  if (tel) await page.tap('#btn-enter'); else await page.keyboard.press('KeyE');
  check(size, 'JJ: sube al Deepal', await waitFor(page, () => window.__gye.player.vehicle === window.__gye.ownCar, 150000));
  await goNear(page, 'rectorado', 16);
  check(size, 'JJ espera en el paradero del Rectorado', await waitFor(page, () => window.__gye.missions.people.has('rectorado'), 8000));
  {
    // el paradero que dio Oswaldo: -2.1485756, -79.9644322 (proyección del juego: x = -9002.8, z = -4768.4)
    const pj = await page.evaluate(() => { const p = window.__gye.missions.people.get('rectorado'); return p && { x: p.g.position.x, z: p.g.position.z }; });
    const dj = pj ? Math.hypot(pj.x + 9002.8, pj.z + 4768.4) : Infinity;
    check(size, 'JJ está a menos de 3 m del punto del paradero', dj < 3, pj ? `(${pj.x.toFixed(1)}, ${pj.z.toFixed(1)}), a ${dj.toFixed(1)} m` : 'no está');
  }
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/${size}-jj-1-espera.png` });
  await goNear(page, 'rectorado', 5);
  check(size, 'JJ: al llegar se abre la escena', await waitFor(page, () => window.__gye.missions.talk.isOpen, 8000));
  await page.waitForTimeout(1200);
  const jimgs = await page.evaluate(() => [...document.querySelectorAll('#talk .tk-fig:not(.hidden) img')].map((i) => ({ id: i.dataset.id, ok: i.complete && i.naturalWidth > 0 })));
  check(size, 'JJ: su retrato y el tuyo cargan', jimgs.length === 2 && jimgs.every((i) => i.ok) && jimgs.some((i) => i.id === 'jj'), JSON.stringify(jimgs));
  await shotLine(page, tel, `${size}-jj-2-te-demoraste.png`);
  await adv(page, tel); await page.waitForTimeout(200);
  await shotLine(page, tel, `${size}-jj-3-le-metia-el-pie.png`);
  await skip(page, tel);
  let js = await state(page);
  check(size, 'JJ: empieza el viaje al aeropuerto', js.mis === 'jj' && js.step === 'deliver', JSON.stringify(js));
  // el reloj corre con el tiempo del juego (en el navegador sin pantalla van pocos cuadros por segundo): se mira que
  // avance y que muestre lo que falta, adelantándolo a los 70 s
  const t0 = await page.evaluate(() => window.__gye.missions.active.st.t);
  await page.waitForTimeout(3000);
  const t1 = await page.evaluate(() => window.__gye.missions.active.st.t);
  await page.evaluate(() => { window.__gye.missions.active.st.t = 70; });
  const shown = await waitFor(page, () => /⏱ 8:[45]\d/.test((document.querySelector('#mis .clock') || {}).textContent || ''), 15000);
  const clock = await page.evaluate(() => { const c = document.querySelector('#mis .clock'), r = c && c.getBoundingClientRect(); return c ? { t: c.textContent, h: Math.round(r.height), vis: r.width > 0 && r.top >= 0 && r.bottom <= innerHeight } : null; });
  check(size, 'JJ: el reloj de 10 minutos se ve en pantalla y corre', t1 > t0 && shown && !!clock && clock.vis && clock.h >= 24, JSON.stringify({ t0, t1, ...clock }));
  await page.screenshot({ path: `${out}/${size}-jj-4-reloj.png` });
  // se acaba el tiempo: falla y JJ vuelve a esperar en el Rectorado
  await page.evaluate(() => { const a = window.__gye.missions.active; if (a && a.st) a.st.t = 601; });
  check(size, 'JJ: al acabarse el tiempo la misión falla', await waitFor(page, () => !window.__gye.missions.active && /perdió su vuelo/.test(document.getElementById('toast').textContent), 20000), await page.evaluate(() => document.getElementById('toast').textContent));
  await page.screenshot({ path: `${out}/${size}-jj-5-fallo.png` });
  check(size, 'JJ: sigue aceptada para reintentar', await page.evaluate(() => window.__gye.missions.accepted.has('jj') && !window.__gye.missions.done.has('jj')));
  // otra vez: ahora sí llega a tiempo
  await goNear(page, 'rectorado', 25);
  // JJ vuelve a estar listo cuando el juego nota que te alejaste (missions.armed): con la máquina de pruebas lenta, eso puede tardar un par de cuadros
  check(size, 'JJ: al alejarte queda listo otra vez', await waitFor(page, () => window.__gye.missions.armed, 20000), await page.evaluate(() => JSON.stringify({ armed: window.__gye.missions.armed, cuadro: Math.round(window.__gye.renderer?.info.render.frame || 0) })));
  await goNear(page, 'rectorado', 5);
  check(size, 'JJ: se puede reintentar', await waitFor(page, () => window.__gye.missions.talk.isOpen, 8000));
  await skip(page, tel);
  const m0 = await page.evaluate(() => window.__gye.wallet.money);
  await goNear(page, 'aeropuerto', 4);
  check(size, 'JJ: llega al aeropuerto a tiempo', await waitFor(page, () => window.__gye.missions.talk.isOpen, 20000));
  await page.waitForTimeout(1200);
  await shotLine(page, tel, `${size}-jj-6-aeropuerto.png`);
  await skip(page, tel);
  js = await state(page);
  check(size, 'JJ: misión cumplida y pagada', js.done.includes('jj') && !js.mis && js.money >= m0 + 30 - 0.01, JSON.stringify(js));

  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}
await browser.close();
console.log(fails ? `\n${fails} fallas` : '\nTodo bien');
process.exit(fails ? 1 : 0);
