// El teléfono del protagonista: la app de mensajería «QuéFue» (nombre e ícono inventados para el juego).
// Tecla P o el botón 📱 lo abren; el juego se pausa mientras está abierto, como el mapa y las opciones.
//
// Las personas de la historia (story.js) te escriben para ofrecerte la siguiente misión. Abres el teléfono,
// eliges el chat y respondes con una de las dos respuestas: con la primera aceptas (missions.accept) y te
// mandan la ubicación; desde ahí la persona te espera en la vereda con el 💬 rosado, como antes. Con la
// segunda dices que ahorita no, y el chat queda con una respuesta para aceptar después.
//
// Teclado: ↑ ↓ (o W S) eligen, Enter o → abre el chat o manda la respuesta, 1 y 2 responden directo,
// Esc, Retroceso o ← vuelven a la lista, P cierra. Con el dedo: toca el chat, toca la respuesta, ‹ vuelve.
//
// El historial no se guarda aparte: se arma con el avance de las misiones (rebuild), y lo nuevo llega
// con offer() e info(). Missions se encarga de cuándo ofrecer cada misión.
import { CHARACTERS } from './story.js';
import { portraitOf, escapeHTML } from './talk.js';

export const APP = 'QuéFue';
// el ícono de la app: un globo de diálogo blanco con «¿?» sobre un cuadrado celeste y azul
export const APP_ICON = `<svg viewBox="0 0 48 48" aria-hidden="true"><defs><linearGradient id="qf-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5fd3ff"/><stop offset="1" stop-color="#1c5fd6"/></linearGradient></defs><rect width="48" height="48" rx="12" fill="url(#qf-g)"/><path d="M10 13a5 5 0 0 1 5-5h18a5 5 0 0 1 5 5v13a5 5 0 0 1-5 5H22l-8 7v-7h-0.5A3.5 3.5 0 0 1 10 27.5z" fill="#fff"/><text x="24" y="25.5" text-anchor="middle" font-family="system-ui,sans-serif" font-weight="900" font-size="15" fill="#1c5fd6">¿?</text></svg>`;

const nameOf = (id) => (CHARACTERS[id] ? CHARACTERS[id].name : id);
const fmtD = (d) => (d < 1000 ? Math.round(d / 10) * 10 + ' m' : (d / 1000).toLocaleString('es-EC', { maximumFractionDigits: 1 }) + ' km');
// otros paneles que, abiertos, no dejan abrir el teléfono
const BLOCKERS = ['map', 'start', 'shop', 'metro', 'aero', 'opts', 'talk', 'vin', 'admin'];
const blocked = () => BLOCKERS.some((id) => { const el = document.getElementById(id); return el && !el.classList.contains('hidden'); });

// las fotos del celular en la mano (public/telefono/), 2688×1512 de diseño, y el rectángulo de la
// pantalla del celular en ellas: centro, ancho, alto, radio de las esquinas y el giro de la foto.
// Manejando: una de las 6 del interior del carro (solo cambia la canción); a pie: la vereda
// (keepLeft: en horizontal se pega a la izquierda para que el logo de abajo no se corte).
const PIC_W = 2688, PIC_H = 1512;
const SCENES = {
  car: { pics: 6, file: (n) => `carro-${n}`, screen: { x: 1078, y: 716, w: 456, h: 982, rot: -1.15, r: 46 } },
  foot: { pics: 1, file: () => 'a-pie', keepLeft: true, screen: { x: 1344, y: 693, w: 420, h: 908, rot: 0, r: 46 } },
};

export class Phone {
  constructor({ missions, hud, sound, clock, isBusy, inCar, onOpen, onClose } = {}) {
    Object.assign(this, { missions, hud, sound, clock, isBusy, inCar, onOpen, onClose });
    this.scene = null; // la foto de fondo (SCENES): en el carro o a pie
    this.carPic = Math.floor(Math.random() * SCENES.car.pics);
    this.threads = []; // { who, msgs: [{ me, text, t, loc }], read, offer: misión pendiente de respuesta, declined }
    this.isOpen = false;
    this.view = 'list'; this.sel = 0; this.chat = null; this.rsel = 0;
    this.enabled = false;
    this.queue = []; this.qt = 0; // mensajes que van llegando uno por uno
    this.typing = null; // quién está escribiendo
    this.el = document.getElementById('phone');
    this.btn = document.getElementById('btn-phone');
    if (this.btn) this.btn.addEventListener('click', () => (this.isOpen ? this.close() : this.open()));
    if (this.el) this.el.addEventListener('click', (e) => this.click(e));
    addEventListener('keydown', (e) => this.key(e), true);
    addEventListener('resize', () => { if (this.isOpen && this.scene) this.layout(); });
  }

  // ---------- conversaciones ----------
  thread(who, create = true) {
    let th = this.threads.find((t) => t.who === who);
    if (!th && create) { th = { who, msgs: [], read: 0, offer: null, declined: false }; this.threads.push(th); }
    return th;
  }
  get unread() { return this.threads.reduce((n, t) => n + Math.max(0, t.msgs.length - t.read), 0); }
  now() { return this.clock ? this.clock() : ''; }

  // el historial según el avance: lo ya hablado llega leído
  rebuild(list, isDone, isAccepted) {
    this.threads = [];
    for (const m of list) {
      const c = m.chat;
      if (!c || !(isDone(m) || isAccepted(m))) continue;
      const th = this.thread(c.from);
      for (const t of c.msgs) th.msgs.push({ text: t, t: '' });
      if (c.yes) {
        th.msgs.push({ me: true, text: c.yes, t: '' });
        for (const t of c.ok || []) th.msgs.push({ text: t, t: '' });
        if (!c.noLoc) th.msgs.push({ loc: m.start, t: '' });
      }
      th.read = th.msgs.length;
    }
    this.sortThreads();
    this.paintBadge();
  }
  sortThreads() { this.threads.sort((a, b) => (b.last || 0) - (a.last || 0)); }

  // llegan los mensajes de una oferta de misión (o de un aviso), uno tras otro, con «escribiendo…»
  offer(m) {
    const c = m.chat;
    if (!c) return;
    const th = this.thread(c.from);
    th.offer = null; th.declined = false;
    c.msgs.forEach((text, i) => this.queue.push({ who: c.from, msg: { text }, first: i === 0, offer: i === c.msgs.length - 1 && c.yes ? m : null }));
    this.pump();
  }
  info(m) { this.offer(m); }
  pump() {
    if (this.timer || !this.queue.length) return;
    const q = this.queue[0];
    this.typing = q.who;
    if (this.isOpen) this.paint();
    this.timer = setTimeout(() => {
      this.timer = 0;
      this.queue.shift();
      this.typing = null;
      this.deliver(q);
      this.pump();
    }, q.first ? 900 : 1500);
  }
  deliver(q) {
    const th = this.thread(q.who);
    th.msgs.push({ ...q.msg, t: this.now() });
    th.last = performance.now();
    if (q.offer) th.offer = q.offer;
    const seen = this.isOpen && this.view === 'chat' && this.chat === q.who;
    if (seen) th.read = th.msgs.length;
    if (!this.isOpen && q.first) {
      this.ping();
      if (this.hud) this.hud.toast(`<b>📱 ${escapeHTML(nameOf(q.who))} · ${APP}</b>${escapeHTML(q.msg.text)} <span class="ph-hint">${this.touch() ? 'Toca 📱 para responder' : 'Abre el teléfono con P'}</span>`, 7);
    }
    if (!this.isOpen) this.sortThreads();
    this.paintBadge();
    if (this.isOpen) this.paint();
  }
  // un mensaje tuyo y lo que te contestan
  send(th, text, then) {
    th.msgs.push({ me: true, text, t: this.now() });
    th.last = performance.now();
    th.read = th.msgs.length;
    for (const [i, msg] of then.entries()) this.queue.push({ who: th.who, msg, first: false, quick: i });
    this.paint();
    this.pump();
  }
  // las respuestas que puedes mandar en este chat
  replies(th) {
    const m = th && th.offer;
    if (!m) return [];
    const c = m.chat;
    // sin c.no (como el encargo de JJ) solo se puede aceptar
    return th.declined ? [{ text: c.later || c.yes, yes: true }] : [{ text: c.yes, yes: true }, ...(c.no ? [{ text: c.no, yes: false }] : [])];
  }
  answer(i) {
    const th = this.thread(this.chat, false), r = this.replies(th)[i];
    if (!r) return;
    const m = th.offer, c = m.chat;
    if (r.yes) {
      th.offer = null; th.declined = false;
      this.send(th, r.text, [...(c.ok || []).map((text) => ({ text })), ...(c.noLoc ? [] : [{ loc: m.start }])]);
      if (this.missions) this.missions.accept(m);
      // con salto (story.js) la misión sigue sola: se alcanza a leer tu respuesta y el teléfono se guarda
      if (m.salto) { clearTimeout(this.cierra); this.cierra = setTimeout(() => this.close(), 1600); }
    } else {
      th.declined = true;
      this.send(th, r.text, [{ text: c.wait }]);
    }
    this.rsel = 0;
  }

  // un sonidito de notificación (si hay sonido)
  ping() {
    const s = this.sound, ctx = s && s.ctx;
    if (!ctx || s.muted || ctx.state !== 'running') return;
    const t = ctx.currentTime, g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.connect(s.master || ctx.destination);
    [[988, 0], [1319, 0.11]].forEach(([f, d]) => {
      const o = ctx.createOscillator();
      o.type = 'sine'; o.frequency.value = f;
      o.connect(g); o.start(t + d); o.stop(t + d + 0.12);
    });
    g.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
  }

  // ---------- abrir y cerrar ----------
  touch() { return document.body.classList.contains('touch'); }
  open() {
    if (this.isOpen || !this.el || !this.enabled || blocked() || (this.isBusy && this.isBusy())) return;
    this.isOpen = true;
    this.view = 'list'; this.chat = null; this.rsel = 0;
    // si hay un chat sin leer, queda elegido
    const i = this.threads.findIndex((t) => t.msgs.length > t.read);
    this.sel = i >= 0 ? i : 0;
    this.setScene(this.inCar && this.inCar() ? 'car' : 'foot');
    this.paint();
    this.el.classList.remove('hidden');
    this.layout();
    if (this.btn) this.btn.classList.add('on');
    if (this.onOpen) this.onOpen();
  }
  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.el.classList.add('hidden');
    document.body.classList.remove('phone-pic');
    if (this.btn) this.btn.classList.remove('on');
    this.sortThreads();
    this.paintBadge();
    if (this.onClose) this.onClose();
  }
  // el teléfono se ve en la mano, sobre una foto: dentro del carro (cambia cada vez que lo abres) o en la vereda,
  // con la app encima de la pantalla del celular de la foto
  setScene(name) {
    const sc = SCENES[name];
    this.scene = sc;
    this.car = name === 'car';
    this.el.classList.add('pic');
    this.el.classList.toggle('car', this.car);
    document.body.classList.add('phone-pic'); // la foto tapa todo: el juego de atrás no se dibuja
    let n = 1;
    if (this.car) { this.carPic = (this.carPic + 1) % sc.pics; n = this.carPic + 1; }
    const f = sc.file(n);
    this.el.innerHTML = `<div class="ph-pic"><img class="ph-pic-bg" data-close alt="" draggable="false" src="./telefono/${f}.webp" onerror="this.onerror=null;this.src='./telefono/${f}.jpg'"><div class="ph-pic-scr"></div></div>`;
    this.host = this.el.querySelector('.ph-pic-scr');
    if (this.car) { const next = new Image(); next.src = `./telefono/${sc.file(((this.carPic + 1) % sc.pics) + 1)}.webp`; } // la siguiente ya cargada
  }
  // encuadre: la foto llena la pantalla; en el celular vertical (o una pantalla baja) se acerca al teléfono para que se lea
  layout() {
    const img = this.el.querySelector('.ph-pic-bg'), scr = this.host, body = scr && scr.firstElementChild;
    if (!img || !body || !this.scene) return;
    const vw = innerWidth, vh = innerHeight, S = this.scene.screen;
    const portrait = vw < vh * 1.1;
    const cover = Math.max(vw / PIC_W, vh / PIC_H);
    const s = Math.max(cover, (portrait ? 0.9 : vh < 640 ? 0.92 : 0.62) * vh / S.h);
    const near = portrait || s > cover * 1.02;
    const cx = near ? S.x : PIC_W / 2, cy = near ? S.y : PIC_H / 2;
    let tx = Math.min(0, Math.max(vw - PIC_W * s, vw / 2 - cx * s));
    if (this.scene.keepLeft && !portrait && (S.x + S.w / 2) * s <= vw - 16) tx = 0;
    const ty = Math.min(0, Math.max(vh - PIC_H * s, vh / 2 - cy * s));
    // tamaños en píxeles de la pantalla (sin escalar una capa enorme, que algunos navegadores no alcanzan a pintar)
    Object.assign(img.style, { left: `${tx}px`, top: `${ty}px`, width: `${PIC_W * s}px`, height: `${PIC_H * s}px` });
    Object.assign(scr.style, { left: `${tx + (S.x - S.w / 2) * s}px`, top: `${ty + (S.y - S.h / 2) * s}px`, width: `${S.w * s}px`, height: `${S.h * s}px`, borderRadius: `${S.r * s}px`, transform: S.rot ? `rotate(${S.rot}deg)` : '' });
    // la app se dibuja a tamaño legible y se escala a la pantalla de la foto
    const u = Math.min(1.15, Math.max(0.72, (s * S.w) / 340));
    body.style.width = `${(S.w * s) / u}px`; body.style.height = `${(S.h * s) / u}px`;
    body.style.transform = `scale(${u})`;
  }
  openChat(who) {
    const th = this.thread(who, false);
    if (!th) return;
    this.view = 'chat'; this.chat = who; this.rsel = 0;
    th.read = th.msgs.length;
    this.paintBadge();
    this.paint();
  }
  back() { this.view = 'list'; this.chat = null; this.sel = Math.max(0, this.threads.findIndex((t) => t.who === this.lastChat)); this.paint(); }

  key(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!this.isOpen) {
      if (e.code === 'KeyP' && !e.repeat && this.enabled && !blocked() && !(this.isBusy && this.isBusy())) { e.preventDefault(); e.stopImmediatePropagation(); this.open(); }
      return;
    }
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat && ['KeyP', 'Escape', 'Enter', 'NumpadEnter', 'Space', 'Backspace'].includes(e.code)) return;
    if (e.code === 'KeyP') return this.close();
    const up = e.code === 'ArrowUp' || e.code === 'KeyW', down = e.code === 'ArrowDown' || e.code === 'KeyS' || e.code === 'Tab';
    const go = e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space' || e.code === 'ArrowRight' || e.code === 'KeyD';
    const out = e.code === 'Escape' || e.code === 'Backspace' || e.code === 'ArrowLeft' || e.code === 'KeyA';
    if (this.view === 'list') {
      const n = this.threads.length;
      if (out) return this.close();
      if (!n) return;
      if (up) { this.sel = (this.sel + n - 1) % n; return this.paint(); }
      if (down) { this.sel = (this.sel + 1) % n; return this.paint(); }
      const d = /^(Digit|Numpad)([1-9])$/.exec(e.code);
      if (d && +d[2] <= n) { this.sel = +d[2] - 1; return this.openChat(this.threads[this.sel].who); }
      if (go) return this.openChat(this.threads[this.sel].who);
      return;
    }
    // dentro de un chat
    const rs = this.replies(this.thread(this.chat, false));
    if (out) { this.lastChat = this.chat; return this.back(); }
    if (up && rs.length) { this.rsel = (this.rsel + rs.length - 1) % rs.length; return this.paint(); }
    if (down && rs.length) { this.rsel = (this.rsel + 1) % rs.length; return this.paint(); }
    const d = /^(Digit|Numpad)([1-9])$/.exec(e.code);
    if (d && +d[2] <= rs.length) return this.answer(+d[2] - 1);
    if (go && rs.length) return this.answer(this.rsel);
  }
  click(e) {
    const t = e.target;
    if (t === this.el || t.closest('[data-close]')) return this.close();
    if (t.closest('[data-back]')) { this.lastChat = this.chat; return this.back(); }
    const row = t.closest('[data-chat]');
    if (row) { this.sel = +row.dataset.i; return this.openChat(row.dataset.chat); }
    const r = t.closest('[data-reply]');
    if (r) return this.answer(+r.dataset.reply);
  }

  // ---------- dibujo ----------
  paintBadge() {
    if (!this.btn) return;
    const n = this.unread, wait = this.threads.some((t) => t.offer);
    this.btn.classList.toggle('new', n > 0 || wait);
    this.btn.dataset.n = n > 9 ? '9+' : n ? String(n) : '!';
    this.btn.title = n ? `Teléfono (P): ${n} ${n === 1 ? 'mensaje nuevo' : 'mensajes nuevos'}` : wait ? 'Teléfono (P): tienes un mensaje por responder' : 'Teléfono (P)';
  }
  avatar(who) {
    const src = portraitOf(who);
    return src ? `<img class="ph-av" src="${escapeHTML(src)}" alt="" draggable="false">` : `<span class="ph-av">${escapeHTML(nameOf(who)[0] || '?')}</span>`;
  }
  locText(id) {
    const M = this.missions, p = M && M.places[id];
    if (!p) return { name: 'Ubicación', where: '' };
    const P = M.player;
    const d = P ? fmtD(Math.hypot(p.x - P.pos.x, p.z - P.pos.z)) : '';
    return { name: p.label, where: [M.where(p), d && 'a ' + d].filter(Boolean).join(' · ') };
  }
  preview(m) {
    if (!m) return '';
    if (m.loc) return '📍 Ubicación';
    return (m.me ? 'Tú: ' : '') + m.text;
  }
  paint() {
    if (!this.el) return;
    const touch = this.touch();
    const clock = this.now();
    const bar = `<div class="ph-status"><span>${escapeHTML(clock)}</span><span class="ph-notch"></span><span>📶 🔋</span></div>`;
    let body;
    if (this.view === 'list') {
      const rows = this.threads.map((th, i) => {
        const last = th.msgs[th.msgs.length - 1], n = th.msgs.length - th.read;
        const typing = this.typing === th.who;
        return `<button class="ph-row${i === this.sel && !touch ? ' sel' : ''}${n > 0 ? ' unread' : ''}" data-chat="${escapeHTML(th.who)}" data-i="${i}">
          ${this.avatar(th.who)}<span class="ph-txt"><b>${escapeHTML(nameOf(th.who))}</b><small>${typing ? '<i>escribiendo…</i>' : escapeHTML(this.preview(last))}</small></span>
          <span class="ph-side"><small>${escapeHTML(last ? last.t : '')}</small>${n > 0 ? `<span class="ph-n">${n}</span>` : th.offer ? '<span class="ph-n ph-q">!</span>' : ''}</span></button>`;
      }).join('');
      // alguien escribe por primera vez: todavía no tiene chat
      const newTyping = this.typing && !this.thread(this.typing, false)
        ? `<div class="ph-row ph-ghost">${this.avatar(this.typing)}<span class="ph-txt"><b>${escapeHTML(nameOf(this.typing))}</b><small><i>escribiendo…</i></small></span></div>` : '';
      body = `<div class="ph-head">${APP_ICON}<b>${APP}</b><button class="ph-x" data-close aria-label="Cerrar el teléfono">✕</button></div>
        <div class="ph-list">${newTyping}${rows || (newTyping ? '' : '<div class="ph-empty">Todavía no tienes mensajes.</div>')}</div>
        <div class="ph-foot">${touch ? 'Toca un chat para abrirlo · toca fuera para cerrar' : '<kbd>↑</kbd><kbd>↓</kbd> elegir · <kbd>Enter</kbd> abrir · <kbd>P</kbd> o <kbd>Esc</kbd> cerrar'}</div>`;
    } else {
      const th = this.thread(this.chat, false);
      const c = CHARACTERS[this.chat];
      const msgs = th.msgs.map((m) => {
        if (m.loc) {
          const l = this.locText(m.loc);
          return `<div class="ph-msg them ph-loc"><span class="ph-map">📍</span><b>${escapeHTML(l.name)}</b><small>${escapeHTML(l.where)}</small><span class="ph-tip">Marcado con 💬 en tu mapa</span><em>${escapeHTML(m.t)}</em></div>`;
        }
        return `<div class="ph-msg ${m.me ? 'me' : 'them'}">${escapeHTML(m.text)}<em>${escapeHTML(m.t)}${m.me ? ' ✓✓' : ''}</em></div>`;
      }).join('');
      const typing = this.typing === this.chat ? '<div class="ph-msg them ph-typing"><i></i><i></i><i></i></div>' : '';
      const rs = this.replies(th);
      const replies = rs.length
        ? `<div class="ph-replies"><div class="ph-rh">Responder:</div>${rs.map((r, i) => `<button class="ph-reply${r.yes ? ' yes' : ''}${i === this.rsel && !touch ? ' sel' : ''}" data-reply="${i}">${touch ? '' : `<kbd>${i + 1}</kbd>`}${escapeHTML(r.text)}</button>`).join('')}</div>`
        : `<div class="ph-replies ph-none">${th.offer || this.typing === this.chat ? '' : 'Sin nada que responder por ahora'}</div>`;
      body = `<div class="ph-head ph-chat-head"><button class="ph-back" data-back aria-label="Volver a los chats">‹</button>${this.avatar(this.chat)}<span class="ph-who"><b>${escapeHTML(nameOf(this.chat))}</b><small>${this.typing === this.chat ? 'escribiendo…' : escapeHTML(c ? c.role : '')}</small></span><button class="ph-x" data-close aria-label="Cerrar el teléfono">✕</button></div>
        <div class="ph-msgs">${msgs}${typing}</div>
        ${replies}
        <div class="ph-foot">${touch ? 'Toca una respuesta para mandarla · ‹ vuelve a los chats' : (rs.length ? '<kbd>1</kbd><kbd>2</kbd> o <kbd>Enter</kbd> responder · ' : '') + '<kbd>Esc</kbd> volver · <kbd>P</kbd> cerrar'}</div>`;
    }
    const host = this.scene && this.host ? this.host : this.el;
    const style = this.scene && host.firstElementChild && host.firstElementChild.getAttribute('style');
    host.innerHTML = `<div class="ph-body" role="document"${style ? ` style="${style}"` : ''}>${bar}<div class="ph-screen">${body}</div></div>`;
    const box = this.el.querySelector('.ph-msgs');
    if (box) box.scrollTop = box.scrollHeight;
  }
}
