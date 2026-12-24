// Historial de misiones: tecla Tab o el botón 📋 de la esquina. El juego se pausa mientras está abierto.
// Muestra todas las misiones del juego (story.js), primero las completadas y después las que faltan:
//  · Una completada se puede repetir: «Repetir» te lleva a donde empieza y se juega igual, de principio a fin.
//    Sigue contando como completada, no se vuelve a pagar y no cambia por dónde vas (missions.js, repetir).
//  · De las que faltan se ve el nombre desde que te la ofrecen por el teléfono; antes sale como «Misión por descubrir»,
//    con la pista de cómo se abre, para no adelantar la historia.
//  · Mientras repites una, arriba sale el botón para dejarla.
// En el teclado: flechas o W/S para escoger, Enter o Espacio (o el número) para repetirla, Tab o Esc cierran.
//
// Una misión nueva en MISSIONS o ENCARGOS aparece aquí sola, sin tocar este archivo.
import { CHARACTERS, MISSIONS, ENCARGOS } from './story.js';
import { escapeHTML, portraitOf } from './talk.js';

const nombre = (id) => (CHARACTERS[id] ? CHARACTERS[id].name : '');

// La lista que se dibuja: { m, estado, titulo, detalle, quien } por misión, en el orden del juego.
// estado: 'hecha' | 'curso' (la estás haciendo) | 'lista' (aceptada: te esperan) | 'sola' (la automática que sigue) | 'mensaje' (te escribieron) | 'oculta'
export function listaMisiones(mis, { touch = false } = {}) {
  const hilos = (mis.phone && mis.phone.threads) || [];
  const ofrecida = (m) => hilos.some((t) => t.offer === m || (t.offer && t.offer.id === m.id));
  const tel = touch ? '📱' : 'P';
  return [...MISSIONS, ...ENCARGOS].map((m) => {
    const de = m.chat ? m.chat.from : (mis.places[m.start] || {}).who, i = MISSIONS.indexOf(m);
    const parte = m.side ? 'Encargo suelto' : `Capítulo 1 · misión ${i + 1}`;
    const f = { m, quien: de, parte, titulo: m.title, detalle: '', estado: 'oculta' };
    const a = mis.active && mis.active.m === m ? mis.active : null;
    if (mis.done.has(m.id)) { f.estado = 'hecha'; f.detalle = a ? 'La estás repitiendo ahora' : `Con ${m.whoName || nombre(de)}`; return f; }
    if (a) {
      const st = m.steps[a.i];
      return { ...f, estado: 'curso', detalle: (st && st.text) || 'La estás haciendo ahora' };
    }
    if (m.auto && i > 0 && mis.done.has(MISSIONS[i - 1].id)) {
      const ya = mis.pending && mis.pending.m === m;
      return { ...f, estado: 'sola', detalle: ya ? 'Empieza sola en un momento' : `Empieza sola al terminar «${MISSIONS[i - 1].title}»: repítela para jugar esta` };
    }
    if (!m.auto && mis.accepted.has(m.id) && (m.side || mis.next === m)) return { ...f, estado: 'lista', detalle: `${m.whoName || nombre(de)} ${m.whoName ? 'te esperan' : 'te espera'}: busca el 💬 en el mapa` };
    if (ofrecida(m)) return { ...f, estado: 'mensaje', detalle: `${nombre(de)} te escribió: respóndele en el teléfono (${tel})` };
    return {
      ...f, quien: null, titulo: 'Misión por descubrir',
      detalle: m.side ? 'Te escriben al teléfono mientras recorres la ciudad' : mis.next === m ? 'Atento al teléfono: ya mismo te escriben' : 'Se abre al terminar la misión anterior',
    };
  });
}

const ETIQUETA = { curso: 'En curso', lista: 'Aceptada', mensaje: 'Mensaje nuevo' };

export class Historial {
  constructor({ missions, onOpen, onClose, isBusy }) {
    Object.assign(this, { mis: missions, onOpen, onClose, isBusy });
    this.isOpen = false; this.sel = 0; this.aviso = '';
    this.enabled = false; // se habilita cuando el juego arranca
    this.el = document.getElementById('hist');
    this.btn = document.getElementById('btn-hist');
    if (this.btn) this.btn.addEventListener('click', () => { this.btn.blur(); this.open(); });
    if (this.el) this.el.addEventListener('click', (e) => {
      if (e.target === this.el || e.target.closest('[data-close]')) return this.close();
      if (e.target.closest('[data-dejar]')) return this.dejar();
      const b = e.target.closest('[data-rep]');
      if (b) { this.sel = this.filas.findIndex((f) => f.m.id === b.dataset.rep); this.repetir(); }
    });
    addEventListener('keydown', (e) => this.key(e), true);
  }
  lista() { return listaMisiones(this.mis, { touch: this.touch }); }
  get touch() { return document.body.classList.contains('touch'); }

  key(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!this.isOpen) {
      if (e.code !== 'Tab' || !this.enabled || (this.isBusy && this.isBusy())) return;
      e.preventDefault(); // jugando, Tab no pasea por los botones de la pantalla
      if (e.repeat || !this.puede()) return;
      e.stopImmediatePropagation();
      return this.open();
    }
    e.preventDefault();
    e.stopImmediatePropagation();
    const c = e.code, n = /^(Digit|Numpad)([1-9])$/.exec(c), N = this.filas.length;
    if (c === 'ArrowDown' || c === 'KeyS') return this.mueve(Math.min(N - 1, this.sel + 1));
    if (c === 'ArrowUp' || c === 'KeyW') return this.mueve(Math.max(0, this.sel - 1));
    if (e.repeat) return;
    if (c === 'Tab' || c === 'Escape') return this.close();
    if (n && +n[2] <= N) { this.sel = +n[2] - 1; return this.repetir(); }
    if (c === 'Enter' || c === 'NumpadEnter' || c === 'Space') return this.repetir();
    if (c === 'Delete' || c === 'Backspace') return this.dejar();
  }
  // con la gasolinera u otra ventana abierta, no se abre encima
  puede() { return !['shop', 'travel', 'start', 'vin'].some((id) => { const el = document.getElementById(id); return el && !el.classList.contains('hidden'); }); }

  open() {
    if (this.isOpen || !this.el || !this.enabled || (this.isBusy && this.isBusy()) || !this.puede()) return;
    this.isOpen = true; this.aviso = ''; this.sel = 0;
    this.paint();
    this.el.classList.remove('hidden');
    this.el.firstElementChild.scrollTop = 0;
    if (this.btn) this.btn.classList.add('on');
    if (this.onOpen) this.onOpen();
  }
  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.el.classList.add('hidden');
    if (this.btn) this.btn.classList.remove('on');
    if (this.onClose) this.onClose();
  }
  mueve(i) {
    this.sel = i; this.aviso = '';
    this.paint();
    const s = this.el.querySelector('.sel');
    if (i === 0) this.el.firstElementChild.scrollTop = 0; else if (s) s.scrollIntoView({ block: 'nearest' });
  }

  repetir() {
    const f = this.filas[this.sel];
    if (!f) return;
    const no = f.estado !== 'hecha' ? 'Esa todavía no la completas: solo se repiten las completadas.' : this.mis.noRepetir;
    if (no) return this.avisa(no);
    // primero se cierra, para que el juego siga y pueda llevarte
    this.close();
    const why = this.mis.repetir(f.m);
    if (why && this.mis.hud) this.mis.hud.toast(`<b>No se puede repetir ahora</b>${escapeHTML(why)}`, 5);
  }
  dejar() {
    if (!this.mis.replay) return;
    this.close();
    this.mis.dejarRepeticion();
  }
  avisa(t) { this.aviso = t; this.paint(); const w = this.el.querySelector('.h-aviso'); if (w) w.scrollIntoView({ block: 'nearest' }); }

  fila(f, i) {
    const pic = f.quien ? portraitOf(f.quien) : '', hecha = f.estado === 'hecha', rep = this.mis.replay;
    return `<li class="h-fila ${f.estado}${i === this.sel && !this.touch ? ' sel' : ''}">
      <span class="h-pic">${pic ? `<img src="${escapeHTML(pic)}" alt="" draggable="false">` : '?'}${hecha ? '<i>✓</i>' : ''}</span>
      <span class="h-txt"><small>${this.touch ? '' : `<kbd>${i + 1}</kbd> `}${escapeHTML(f.parte)}</small><b>${escapeHTML(f.titulo)}</b><span>${escapeHTML(f.detalle)}</span></span>
      ${hecha ? (rep === f.m ? '<em>Repitiendo</em>' : `<button type="button" data-rep="${f.m.id}" aria-label="Repetir ${escapeHTML(f.titulo)}">🔁 Repetir</button>`) : ETIQUETA[f.estado] ? `<em>${ETIQUETA[f.estado]}</em>` : ''}</li>`;
  }
  paint() {
    if (!this.el) return;
    const todas = this.lista();
    const si = todas.filter((f) => f.estado === 'hecha'), no = todas.filter((f) => f.estado !== 'hecha');
    this.filas = [...si, ...no];
    this.sel = Math.max(0, Math.min(this.filas.length - 1, this.sel));
    const rep = this.mis.replay, top = this.el.firstElementChild ? this.el.firstElementChild.scrollTop : 0;
    this.el.innerHTML = `<div class="sheet"><button class="close" data-close aria-label="Cerrar">✕</button>
      <h2>📋 Historial de misiones</h2>
      <div class="h-avance"><span>${si.length} de ${todas.length} completadas</span><span class="h-barra"><i style="width:${Math.round((si.length / todas.length) * 100)}%"></i></span></div>
      ${rep ? `<div class="h-rep"><span>🔁 Estás repitiendo <b>${escapeHTML(rep.title)}</b></span><button type="button" data-dejar>Dejar de repetir</button></div>` : ''}
      ${this.aviso ? `<div class="h-aviso" role="alert">${escapeHTML(this.aviso)}</div>` : ''}
      <h3>✅ Completadas <small>${si.length}</small></h3>
      ${si.length ? `<ul>${si.map((f, i) => this.fila(f, i)).join('')}</ul><p class="h-nota">Repetir te lleva a donde empieza la misión. No borra tu avance ni vuelve a pagar.</p>` : '<p class="h-nota">Todavía no completas ninguna. Cuando termines una, la puedes repetir desde aquí.</p>'}
      <h3>⏳ No completadas <small>${no.length}</small></h3>
      ${no.length ? `<ul>${no.map((f, i) => this.fila(f, si.length + i)).join('')}</ul>` : '<p class="h-nota">Las completaste todas. ¡Buena!</p>'}
      <div class="foot">${this.touch ? 'El juego está en pausa · toca fuera para cerrar' : `<kbd>↑</kbd> <kbd>↓</kbd> escoger · <kbd>Enter</kbd> repetir${rep ? ' · <kbd>Supr</kbd> dejar de repetir' : ''} · <kbd>Tab</kbd> o <kbd>Esc</kbd> cierra`}</div></div>`;
    this.el.firstElementChild.scrollTop = top;
  }
}
