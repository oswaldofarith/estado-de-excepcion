// Prueba en Chromium sin pantalla de la pantalla del celular: la emisora de la radio no sale escrita (la radio suena
// igual y se cambia con 📻) y los avisos (nombres de lugares y demás) salen arriba a la izquierda, bajo el dinero,
// donde iba la emisora, sin tapar al personaje ni los controles. Celular parado y acostado, a pie y en carro.
// En computadora todo sigue igual: la emisora escrita y el aviso arriba al centro.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-avisos-tel.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const results = [];
let fails = 0;
const check = (name, ok, extra = '') => { results.push({ name, ok, extra }); if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${name} ${extra}`); };
const shot = async (page, path) => { try { await page.screenshot({ path, timeout: 90000 }); } catch (e) { console.log('sin captura', path, String(e).split('\n')[0]); } };
const waitFor = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };

const LUGAR = { name: 'Faro del Cerro Santa Ana', desc: 'El faro mirador de 18,75 m, con franjas celestes y blancas, en la cima de Las Peñas: al final de la escalinata de 444 escalones, junto a la capilla y al Fortín del Cerro.' };

// dónde está el aviso y qué toca en la pantalla
const estado = (page) => page.evaluate(() => {
  const g = window.__gye, P = g.player;
  const vis = (el) => {
    if (!el || el.closest('.hidden')) return null;
    const cs = getComputedStyle(el), r = el.getBoundingClientRect();
    if (!r.width || !r.height || cs.display === 'none' || cs.visibility === 'hidden') return null;
    return { l: r.left, t: r.top, r: r.right, b: r.bottom };
  };
  const hits = (a, b) => !!a && !!b && !(a.r <= b.l || a.l >= b.r || a.b <= b.t || a.t >= b.b);
  const toast = document.getElementById('toast'), T = vis(toast);
  // el personaje (o su carro) en la pantalla
  const obj = (P.vehicle && P.vehicle.mesh) || P.mesh;
  const V = g.camera.position.constructor, w = new V();
  obj.getWorldPosition(w);
  const px = (v) => { const q = v.clone().project(g.camera); return { x: (q.x + 1) / 2 * innerWidth, y: (1 - q.y) / 2 * innerHeight }; };
  const top = w.clone(); top.y += 2;
  const a = px(w), b = px(top), half = P.vehicle ? 60 : 26;
  const who = { l: Math.min(a.x, b.x) - half, r: Math.max(a.x, b.x) + half, t: Math.min(a.y, b.y) - 12, b: Math.max(a.y, b.y) + (P.vehicle ? 40 : 12) };
  const cosas = [['personaje', who]];
  for (const id of ['street', 'zone', 'spot', 'dash', 'minimap', 'stick-base', 'job', 'mis']) cosas.push([id, vis(document.getElementById(id))]);
  const al = document.getElementById('alert'); if (al && al.classList.contains('on')) cosas.push(['alerta', vis(al)]);
  const hint = document.getElementById('hint'); if (hint.classList.contains('show')) cosas.push(['pista', vis(hint)]);
  for (const el of document.querySelectorAll('#corner button, #touch .tbtn')) cosas.push([el.id || el.textContent, vis(el)]);
  const tapa = T ? cosas.filter(([, r]) => hits(T, r)).map(([n]) => n) : [];
  const radio = document.getElementById('radio'), dash = vis(document.getElementById('dash'));
  const bajo = ['street', 'zone', 'spot', 'dash'].map((id) => vis(document.getElementById(id))).filter(Boolean).concat(al && al.classList.contains('on') ? [vis(al)].filter(Boolean) : []);
  const piso = Math.max(...bajo.map((r) => r.b));
  const job = vis(document.getElementById('job'));
  const pista = hint.classList.contains('show') ? vis(hint) : null;
  return {
    T: T && [T.l, T.t, T.r, T.b].map(Math.round), who: [who.l, who.t, who.r, who.b].map(Math.round), tapa,
    dentro: !!T && T.l >= 0 && T.t >= 0 && T.r <= innerWidth && T.b <= innerHeight,
    enSitio: !!T && !!dash && Math.abs(T.l - dash.l) <= 2 && T.t >= piso && T.t - piso <= 12,
    piso: Math.round(piso), shown: toast.classList.contains('show'), open: toast.classList.contains('abierto'),
    opacidad: +getComputedStyle(toast).opacity, alinea: getComputedStyle(toast).textAlign,
    texto: toast.innerText.replace(/\s+/g, ' ').trim(),
    radioVisible: !!vis(radio), radioOn: g.radio.on, radioIdx: g.radio.idx, radioOut: g.radio.out ? +g.radio.out.gain.value.toFixed(2) : null,
    btnRadio: !!vis(document.getElementById('btn-radio')), pista: hint.classList.contains('show') ? hint.textContent : '',
    job: job && [job.l, job.t, job.r, job.b].map(Math.round), jobTapaPista: hits(job, pista),
    enCarro: !!P.vehicle, centro: T ? Math.round((T.l + T.r) / 2 - innerWidth / 2) : null,
  };
});

// saca el aviso de un lugar y lo deja quieto mientras duran las capturas (WebGL por software va a pocos cuadros)
const aviso = async (page, note = '') => {
  await page.evaluate(([l, note]) => { const h = window.__gye.cityMap.hud; h.placeToast(l, note); h.toastTimer = 600; }, [LUGAR, note]);
  // a pocos cuadros por segundo el aviso tarda en terminar de aparecer
  await waitFor(page, () => +getComputedStyle(document.getElementById('toast')).opacity > 0.95, 30000);
  await page.waitForTimeout(600);
};
const quieto = (page) => page.evaluate(() => {
  const h = window.__gye.cityMap.hud;
  // mientras se prueba, ningún otro aviso (mensajes del teléfono, misiones) reemplaza al del lugar
  if (!h.__solo) { const t = h.toast.bind(h); h.__solo = true; h.toast = (m, ...r) => (/class="lugar|PRUEBA/.test(m) ? t(m, ...r) : undefined); }
});
const tocarNombre = async (page) => {
  const r = await page.evaluate(() => { const b = document.querySelector('#toast b.lugar').getBoundingClientRect(); return { x: b.left + 12, y: b.top + b.height / 2 }; });
  await page.touchscreen.tap(r.x, r.y);
  await page.waitForTimeout(700);
};

// el panel del trabajo y la pista se reacomodan en el cuadro siguiente al cambio del aviso: se esperan dos cuadros
const cuadros = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 60)))));

async function revisar(page, tag, nombre, { abierto = false } = {}) {
  await cuadros(page);
  const s = await estado(page);
  check(`${tag}: ${nombre}: el aviso se ve`, s.shown && s.opacidad > 0.9 && /Faro del Cerro/.test(s.texto) && s.open === abierto, `«${s.texto.slice(0, 60)}»`);
  check(`${tag}: ${nombre}: sale arriba a la izquierda, bajo el dinero`, s.enSitio && s.alinea === 'left', `aviso ${JSON.stringify(s.T)} · bloque de arriba termina en ${s.piso}`);
  check(`${tag}: ${nombre}: no tapa al personaje`, !s.tapa.includes('personaje'), `personaje ${JSON.stringify(s.who)}`);
  // con la descripción abierta en el celular acostado el recuadro puede rozar el aro del joystick (se ve a través y el joystick sigue sirviendo)
  const otros = s.tapa.filter((n) => n !== 'personaje' && !(abierto && n === 'stick-base'));
  check(`${tag}: ${nombre}: no tapa botones, minimapa ni textos`, otros.length === 0, otros.join(', ') || (s.tapa.includes('stick-base') ? '(roza el aro del joystick)' : ''));
  check(`${tag}: ${nombre}: cabe en la pantalla`, s.dentro, JSON.stringify(s.T));
  const fl = await page.evaluate(() => { const f = document.querySelector('#toast .lugar-fin'), m = document.querySelector('#toast .lugar-mas'); if (!f || !m) return null; const a = f.getBoundingClientRect(), b = m.getBoundingClientRect(); return Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2); });
  check(`${tag}: ${nombre}: la flechita va en el renglón de la última palabra`, fl !== null && fl < 8, String(fl));
  return s;
}

const tels = [
  { name: 'tel-parado', viewport: { width: 390, height: 844 } },
  { name: 'tel-acostado', viewport: { width: 844, height: 390 } },
];

for (const size of tels) {
  const tag = size.name;
  const ctx = await browser.newContext({ viewport: size.viewport, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  try {
    await page.goto(`${base}?hora=13&calidad=baja`, { waitUntil: 'load' });
    await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
    await page.tap('#play');
    await page.waitForFunction(() => window.__gye && window.__gye.cityMap && window.__gye.cityMap.hud && window.__gye.player, null, { timeout: 60000 });
    await page.waitForTimeout(4000);
    await quieto(page);

    // ---------- a pie ----------
    await aviso(page);
    await revisar(page, tag, 'a pie');
    await shot(page, `${out}/${tag}-1-a-pie.png`);
    await tocarNombre(page);
    await page.evaluate(() => { window.__gye.cityMap.hud.toastTimer = 600; });
    const ab = await revisar(page, tag, 'a pie, descripción abierta', { abierto: true });
    check(`${tag}: a pie: al tocar el nombre se abre la descripción`, ab.open && /444 escalones/.test(ab.texto), `«${ab.texto.slice(0, 80)}»`);
    // una pista (p. ej. «Toca Subir para manejar») y el panel de un trabajo bajan mientras el aviso está
    await page.evaluate(() => {
      window.__gye.cityMap.hud.flash('PRUEBA: pista de ejemplo', 600);
      const j = document.getElementById('job');
      j.innerHTML = '<b>Taxi</b><span class="task">Lleva al cliente al Malecón 2000</span><span class="meta">$3,50 · 2:10</span>';
      // el panel de mentira no lo pinta jobs.js (no hay turno): se le pide solo que lo acomode, como en cada cuadro
      const J = window.__gye.jobs; J.__pp = J.paintPanel; J.paintPanel = () => {};
      j.classList.remove('hidden'); document.body.classList.add('job-on');
      window.__acomoda = setInterval(() => J.placeTouch(true, true), 200);
    });
    await waitFor(page, () => document.getElementById('hint').classList.contains('show') && /PRUEBA/.test(document.getElementById('hint').textContent), 15000);
    await page.waitForTimeout(900);
    await cuadros(page);
    const pj = await estado(page);
    check(`${tag}: a pie: el trabajo y la pista quedan debajo del aviso, sin taparse`, !pj.tapa.includes('pista') && !pj.tapa.includes('job') && !pj.jobTapaPista && !!pj.job && pj.job[1] >= pj.T[3], `aviso ${JSON.stringify(pj.T)} · trabajo ${JSON.stringify(pj.job)}`);
    await shot(page, `${out}/${tag}-2-a-pie-descripcion-trabajo-y-pista.png`);
    await page.evaluate(() => {
      const h = window.__gye.cityMap.hud; h.flashT = 0;
      clearInterval(window.__acomoda);
      const J = window.__gye.jobs; J.paintPanel = J.__pp;
      document.getElementById('job').classList.add('hidden'); document.body.classList.remove('job-on');
      h.toastTimer = 0.01;
    });
    await waitFor(page, () => !document.getElementById('toast').classList.contains('show'), 15000);
    await page.waitForTimeout(700);
    const ido = await page.evaluate(() => ({ fin: document.body.style.getPropertyValue('--aviso-fin'), b: (() => { const t = document.getElementById('toast').getBoundingClientRect(); const e = document.elementFromPoint(t.left + 20, t.top + 12); return !!e && !!e.closest('#toast'); })() }));
    check(`${tag}: cuando el aviso se va no ataja toques y lo de abajo vuelve a su sitio`, !ido.fin && !ido.b, JSON.stringify(ido));

    // ---------- en carro ----------
    await page.tap('#btn-enter');
    check(`${tag}: sube al carro`, await waitFor(page, () => !!window.__gye.player.vehicle, 90000));
    await waitFor(page, () => window.__gye.radio.on, 15000);
    await page.waitForTimeout(2500);
    let s = await estado(page);
    check(`${tag}: en carro: la radio está prendida y la emisora no sale escrita`, s.radioOn && !s.radioVisible, `emisora ${s.radioIdx} · salida ${s.radioOut}`);
    check(`${tag}: en carro: el botón 📻 sigue en pantalla`, s.btnRadio);
    await shot(page, `${out}/${tag}-3-en-carro-sin-emisora.png`);
    const i0 = s.radioIdx;
    await page.tap('#btn-radio');
    const cambio = await waitFor(page, (w) => window.__gye.radio.idx !== w, 15000, i0);
    await waitFor(page, () => /📻/.test(document.getElementById('hint').textContent), 8000);
    s = await estado(page);
    check(`${tag}: en carro: 📻 cambia de emisora`, cambio && s.radioIdx !== i0 && !s.radioVisible, `${i0} → ${s.radioIdx} · pista «${s.pista}»`);
    await waitFor(page, () => !/📻/.test(document.getElementById('hint').textContent), 30000);
    await aviso(page, 'Tu Deepal te espera al lado');
    await revisar(page, tag, 'en carro');
    await shot(page, `${out}/${tag}-4-en-carro.png`);
    await tocarNombre(page);
    await page.evaluate(() => { window.__gye.cityMap.hud.toastTimer = 600; });
    await revisar(page, tag, 'en carro, descripción abierta', { abierto: true });
    await shot(page, `${out}/${tag}-5-en-carro-descripcion.png`);
  } catch (err) {
    check(`${tag}: la prueba corrió`, false, String(err).split('\n')[0]);
    await shot(page, `${out}/${tag}-error.png`);
  }
  check(`${tag}: sin errores en la página`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ---------- computadora: igual que antes ----------
{
  const tag = 'pc';
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  try {
    await page.goto(`${base}?hora=13&calidad=media`, { waitUntil: 'load' });
    await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__gye && window.__gye.cityMap && window.__gye.cityMap.hud && window.__gye.player, null, { timeout: 60000 });
    await page.waitForTimeout(4000);
    await quieto(page);
    await page.keyboard.press('Space');
    check(`${tag}: sube al carro`, await waitFor(page, () => !!window.__gye.player.vehicle, 90000));
    await waitFor(page, () => window.__gye.radio.on && !document.getElementById('radio').classList.contains('hidden'), 15000);
    await page.waitForTimeout(1500);
    await aviso(page);
    const s = await estado(page);
    check(`${tag}: la emisora sigue escrita en pantalla`, s.radioOn && s.radioVisible && s.btnRadio, `emisora ${s.radioIdx}`);
    check(`${tag}: el aviso sigue arriba al centro`, s.shown && Math.abs(s.centro) <= 2 && s.T[1] >= 10 && s.T[1] <= 20 && s.alinea === 'center', `aviso ${JSON.stringify(s.T)} · centro ${s.centro}`);
    check(`${tag}: no se usan las medidas del celular`, await page.evaluate(() => !document.body.style.getPropertyValue('--aviso-top') && !document.body.style.getPropertyValue('--aviso-fin')));
    await shot(page, `${out}/${tag}-en-carro.png`);
  } catch (err) {
    check(`${tag}: la prueba corrió`, false, String(err).split('\n')[0]);
  }
  check(`${tag}: sin errores en la página`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

fs.writeFileSync(`${out}/resumen.json`, JSON.stringify({ fails, results }, null, 2));
await browser.close();
console.log(fails ? `${fails} fallas` : 'todo bien');
process.exit(fails ? 1 : 0);
