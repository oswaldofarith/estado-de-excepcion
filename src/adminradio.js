// Pestaña Radio del panel de administración (admin.js): por emisora, frases y diálogos propios para los locutores,
// las del juego (oírlas y callarlas), cada cuánto salen, el nombre de cada locutor y canciones subidas desde el
// aparato. El carro lo toca de una vez (radio.js, radioprefs.js) y, con la llave del juego puesta, se guarda solo para que
// lo oigan todos (globales.js). El paquete .zip es un respaldo y sirve para pasarlo a otro aparato.
import { STATIONS, pickVoices, utter } from './radio.js';
import { talkGroups, HUECOS, Talker } from './radio-talk.js';
import { radioPrefs, FREQS, huella, MAX_TXT, MAX_LINES, MAX_NAME, MAX_TITLE } from './radioprefs.js';
import { decode, gainFor } from './radioaudio.js';
import { zip, unzip, songFile } from './radiozip.js';
import { G, puede } from './globales.js';

export const MAX_MB = 25, MAX_MIN = 12, PART_MB = 28; // un archivo adjunto de la app admite 30 MB
const PAGINA = 'oswaldofarith.github.io/estado-de-excepcion';
const MIME = { mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', wav: 'audio/wav', flac: 'audio/flac', webm: 'audio/webm' };
const SECS = [['f', '🎙️', 'Frases'], ['d', '💬', 'Diálogos'], ['s', '🎵', 'Canciones'], ['p', '📦', 'Respaldo']];
const WHO = { A: 'Locutor 1', B: 'Locutor 2', C: 'Oyente' };
const NO_STORE = 'Este navegador no deja guardar: el cambio vale hasta que cierres el juego.';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mb = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB');
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const enMarco = () => { try { return window.self !== window.top; } catch { return true; } };
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;

// «03 - Los Panas - Mi canción (Official Video).mp3» → artista «Los Panas», título «Mi canción»
export function nameOf(file) {
  let s = file.replace(/\.[^.]{1,5}$/, '').replace(/_+/g, ' ').replace(/[([][^)\]]*(official|oficial|video|audio|lyric|letra|visualizer|remaster|\bhd\b|\bhq\b|4k)[^)\]]*[)\]]/gi, '');
  s = s.replace(/^\s*\d{1,3}\s*[-.)]\s+/, '').replace(/\s+/g, ' ').trim();
  const m = s.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  return m ? { a: m[1].slice(0, MAX_TITLE), t: m[2].slice(0, MAX_TITLE) } : { a: '', t: (s || 'Sin título').slice(0, MAX_TITLE) };
}

export class RadioPanel {
  constructor(el, { isTouch, clock } = {}) {
    this.el = el; this.isTouch = isTouch; this.clock = clock || (() => '12:00');
    this.st = 'salsa'; this.sec = 'f';
    this.msg = ''; this.bad = false;
    this.abiertos = new Set(); // grupos de frases del juego desplegados
    this.nueva();
    this.talker = new Talker(Math.random); // para llenar los huecos al escuchar
    this.speech = 'speechSynthesis' in window ? window.speechSynthesis : null;
    if (this.speech) this.speech.getVoices(); // algunos navegadores las cargan al pedirlas la primera vez
    el.onclick = (e) => { e.stopPropagation(); this.click(e); };
    el.oninput = (e) => { e.stopPropagation(); this.input(e); };
    el.onchange = (e) => { e.stopPropagation(); this.change(e); };
    el.ondragover = (e) => { if (this.sec === 's') { e.preventDefault(); el.classList.add('drag'); } };
    el.ondragleave = () => el.classList.remove('drag');
    el.ondrop = (e) => { el.classList.remove('drag'); if (this.sec === 's') { e.preventDefault(); this.addFiles([...e.dataTransfer.files]); } };
    this.paint();
  }
  close() { this.quiet(); this.el.innerHTML = ''; }
  nueva() { this.fr = { id: null, t: '', v: 'A' }; this.di = { id: null, l: [['A', ''], ['B', '']] }; }
  say(t, bad = false) { this.msg = t; this.bad = bad; const m = this.el.querySelector('.rad-msg'); if (m) { m.textContent = t; m.classList.toggle('bad', bad); } }
  saved(ok, t) { this.say(ok ? t : NO_STORE, !ok); }
  station() { return STATIONS.find((s) => s.id === this.st); }
  who(v) { return radioPrefs.view(this.st).n[v] || WHO[v]; }

  // ---------- dibujo ----------
  paint() {
    const top = this.el.scrollTop, v = radioPrefs.view(this.st);
    const n = { f: v.f.length, d: v.d.length, s: v.songs.length };
    this.el.innerHTML = `<div class="rad-in">
      <div class="rad-sts" role="group" aria-label="Emisora">${STATIONS.map((s) => {
        const w = radioPrefs.view(s.id), k = w.items.length + w.songs.length;
        return `<button data-st="${s.id}" class="${s.id === this.st ? 'on' : ''}" aria-pressed="${s.id === this.st}"><b>${esc(s.name)}</b><small>${esc(s.freq)}${k ? ` · ${plural(k, 'tuya', 'tuyas')}` : ''}</small></button>`;
      }).join('')}</div>
      <div class="rad-secs" role="group" aria-label="Qué agregar">${SECS.map(([k, i, t]) => `<button data-sec="${k}" class="${k === this.sec ? 'on' : ''}" aria-pressed="${k === this.sec}">${i} ${t}${n[k] ? ` <small>${n[k]}</small>` : ''}</button>`).join('')}</div>
      <div class="rad-msg${this.bad ? ' bad' : ''}" role="status">${esc(this.msg)}</div>
      ${{ f: () => this.frases(v), d: () => this.dialogos(v), s: () => this.canciones(v), p: () => this.llevar() }[this.sec]()}
    </div>`;
    this.el.scrollTop = top;
  }
  huecos() { return `<div class="rad-hue"><span>Que cambie solo:</span>${HUECOS.map(([h, t]) => `<button data-hueco="${h}">+ ${t}</button>`).join('')}</div>`; }
  acciones(q, kind) {
    return `<div class="acc"><button data-play="${q.id}" aria-label="Escuchar">${this.playing === q.id ? '⏹' : '🔊'}</button><button data-edit="${q.id}" aria-label="Editar">✏️</button>${this.borrar(`${kind}:${q.id}`)}</div>`;
  }
  borrar(k) { return `<button data-del="${k}" class="${this.sure === k ? 'sure' : ''}" aria-label="${this.sure === k ? 'Confirmar que se borra' : 'Borrar'}">${this.sure === k ? '¿Borrar?' : '🗑'}</button>`; }

  frases(v) {
    const f = this.fr;
    return `<section class="rad-card">
      <h3>${f.id ? 'Editar la frase' : 'Frase nueva'} <small>${esc(this.station().name)}</small></h3>
      <div class="rad-seg" role="group" aria-label="Quién la dice">${['A', 'B'].map((k) => `<button data-frv="${k}" class="${f.v === k ? 'on' : ''}" aria-pressed="${f.v === k}">${esc(this.who(k))}</button>`).join('')}</div>
      <textarea class="rad-in-t" data-frt rows="3" maxlength="${MAX_TXT}" placeholder="Escribe lo que dice el locutor…" aria-label="Frase">${esc(f.t)}</textarea>
      ${this.huecos()}
      <div class="rad-btns"><button data-try="f">${this.playing === 'try' ? '⏹ Parar' : '🔊 Escuchar'}</button><button class="pri" data-add="f">${f.id ? 'Guardar' : 'Agregar'}</button>${f.id ? '<button data-cancel>Cancelar</button>' : ''}</div>
    </section>
    ${this.modo(v)}
    <section><h3>Tus frases <small>${v.f.length}</small></h3>
      ${v.f.length ? v.f.map((q) => `<div class="rad-row${f.id === q.id ? ' cur' : ''}"><div class="txt"><small>${esc(this.who(q.v))}${q.base ? ' · ya la oyen todos' : ''}</small>${esc(q.t)}</div>${this.acciones(q, 'f')}</div>`).join('') : '<p class="rad-nada">Todavía no hay. Lo que agregues sale entre las frases del juego.</p>'}
    </section>
    <section class="rad-card"><h3>Nombres de los locutores</h3>
      <div class="rad-two">${['A', 'B'].map((k) => `<label>${WHO[k]}<input type="text" data-name="${k}" maxlength="${MAX_NAME}" value="${esc(v.n[k] || '')}" placeholder="Sin nombre"></label>`).join('')}</div>
      <p class="rad-nota">Se ve junto a lo que dice, al manejar${this.isTouch ? ' en computadora' : ''}.</p></section>
    ${this.delJuego(v, 'f')}`;
  }
  modo(v) {
    if (!v.items.length) return '';
    return `<section class="rad-card"><h3>Cada cuánto salen las tuyas</h3><div class="rad-seg" role="group" aria-label="Cada cuánto salen">${FREQS.map(([k, t]) => `<button data-mode="${k}" class="${v.m === k ? 'on' : ''}" aria-pressed="${v.m === k}">${t}</button>`).join('')}</div></section>`;
  }
  dialogos(v) {
    const d = this.di;
    return `<section class="rad-card">
      <h3>${d.id ? 'Editar el diálogo' : 'Diálogo nuevo'} <small>${esc(this.station().name)}</small></h3>
      ${d.l.map(([w, t], i) => `<div class="rad-lin"><select data-dv="${i}" aria-label="Quién habla en la línea ${i + 1}">${Object.keys(WHO).map((k) => `<option value="${k}"${k === w ? ' selected' : ''}>${esc(k === 'C' ? WHO.C : this.who(k))}</option>`).join('')}</select>
        <textarea class="rad-in-t" data-dt="${i}" rows="2" maxlength="${MAX_TXT}" placeholder="Línea ${i + 1}" aria-label="Línea ${i + 1}">${esc(t)}</textarea>${d.l.length > 2 ? `<button data-dx="${i}" aria-label="Quitar la línea ${i + 1}">✕</button>` : ''}</div>`).join('')}
      ${d.l.length < MAX_LINES ? '<button class="rad-mas" data-dmas>+ Otra línea</button>' : ''}
      ${this.huecos()}
      <div class="rad-btns"><button data-try="d">${this.playing === 'try' ? '⏹ Parar' : '🔊 Escuchar'}</button><button class="pri" data-add="d">${d.id ? 'Guardar' : 'Agregar'}</button>${d.id ? '<button data-cancel>Cancelar</button>' : ''}</div>
    </section>
    ${this.modo(v)}
    <section><h3>Tus diálogos <small>${v.d.length}</small></h3>
      ${v.d.length ? v.d.map((q) => `<div class="rad-row${d.id === q.id ? ' cur' : ''}"><div class="txt">${q.base ? '<small>ya está en el juego</small>' : ''}${this.lineas(q.l)}</div>${this.acciones(q, 'd')}</div>`).join('') : '<p class="rad-nada">Todavía no hay. Un diálogo son varias líneas seguidas entre los locutores o con un oyente.</p>'}
    </section>
    ${this.delJuego(v, 'd')}`;
  }
  lineas(l) { return l.map(([w, t]) => `<p><b>${esc(w === 'C' ? WHO.C : this.who(w))}:</b> ${esc(t)}</p>`).join(''); }
  delJuego(v, kind) {
    const G = talkGroups(this.st)[kind];
    const g = kind === 'f' ? 'la' : 'lo';
    return `<section><h3>${kind === 'f' ? 'Frases' : 'Diálogos'} que trae el juego</h3><p class="rad-nota">Apaga ${g}s que no quieras oír en ${esc(this.station().name)}, o cópial${g.slice(1)}s para cambiarl${g.slice(1)}s a tu gusto.</p>
      ${G.map(([n, l, w], g) => {
        const k = `${this.st}:${kind}:${g}`, on = l.filter((x) => !v.off.has(huella(x))).length;
        return `<details data-g="${k}"${this.abiertos.has(k) ? ' open' : ''}><summary>${esc(n)} <small>${on}/${l.length}</small></summary>${this.abiertos.has(k) ? l.map((x, i) => {
          const ok = !v.off.has(huella(x)), id = `${kind}.${g}.${i}`;
          return `<div class="rad-row game${ok ? '' : ' off'}"><div class="txt">${kind === 'f' ? esc(this.legible(x)) : this.lineas(x.map(([a, t]) => [a, this.legible(t)]))}</div><div class="acc"><button data-gplay="${id}" aria-label="Escuchar">${this.playing === id ? '⏹' : '🔊'}</button><button data-gcopy="${id}" aria-label="Copiar para cambiarla">✏️</button><button class="sw ${ok ? 'on' : ''}" data-gsw="${id}" role="switch" aria-checked="${ok}" aria-label="Que se diga"><i></i></button></div></div>`;
        }).join('') : ''}</details>`;
      }).join('')}</section>`;
  }
  // los huecos del juego, con los nombres que se usan aquí
  legible(t) { return t.replace(/\{b\}/g, '{barrio}').replace(/\{n\}/g, '{nombre}').replace(/\{r\}/g, '{calle}').replace(/\{t\}/g, 'la canción').replace(/\{a\}/g, 'el artista'); }

  canciones(v) {
    const am = this.station().am;
    return `<section class="rad-card">
      <h3>Subir canciones <small>${esc(this.station().name)}</small></h3>
      <label class="rad-up${this.busy ? ' busy' : ''}"><input type="file" data-files multiple accept="audio/*,.mp3,.m4a,.aac,.ogg,.opus,.wav,.flac"${this.busy ? ' disabled' : ''}><span>${this.busy ? esc(this.busy) : `🎵 Escoger canciones${this.isTouch ? '' : ' o soltarlas aquí'}`}</span></label>
      <p class="rad-nota">MP3, M4A, OGG, WAV o FLAC de hasta ${MAX_MB} MB y ${MAX_MIN} minutos cada una. ${G.llave ? 'Al subirlas las oyen todos los jugadores' : 'Sin la llave del juego, suenan solo aquí'}${am ? '; en esta emisora van entre las noticias' : ''}. Usa canciones tuyas o con permiso de su dueño.</p>
      ${puede ? '' : `<p class="rad-nota ojo">Desde esta página las canciones no llegan a los demás. Para eso, súbelas en el Admin de ${PAGINA}.</p>`}
    </section>
    ${v.songs.length && !am ? `<section class="rad-card"><h3>Qué suena en ${esc(this.station().name)}</h3><div class="rad-seg" role="group" aria-label="Qué suena">${[['mezcla', 'Mezcladas con las del juego'], ['solo', 'Solo las mías']].map(([k, t]) => `<button data-smode="${k}" class="${v.sm === k ? 'on' : ''}" aria-pressed="${v.sm === k}">${t}</button>`).join('')}</div></section>` : ''}
    <section><h3>Tus canciones en esta emisora <small>${v.songs.length}</small></h3>
      ${v.songs.length ? v.songs.map((s) => `<div class="rad-song" data-song="${s.id}">
        <button class="ply" data-splay="${s.id}" aria-label="${this.playing === s.id ? 'Parar' : 'Escuchar'}">${this.playing === s.id ? '⏹' : '▶'}</button>
        <div class="dat"><input type="text" data-stt="${s.id}" maxlength="${MAX_TITLE}" value="${esc(s.t)}" placeholder="Título" aria-label="Título"><input type="text" data-sta="${s.id}" maxlength="${MAX_TITLE}" value="${esc(s.a)}" placeholder="Artista" aria-label="Artista"></div>
        <div class="pie"><small>${mmss(s.dur)}${s.size ? ' · ' + mb(s.size) : ''}${s.base ? ' · ya la oyen todos' : ''}</small>
          <label>Emisora <select data-sst="${s.id}">${STATIONS.map((q) => `<option value="${q.id}"${q.id === s.st ? ' selected' : ''}>${esc(q.name)}</option>`).join('')}</select></label>${this.borrar('s:' + s.id)}</div>
      </div>`).join('') : '<p class="rad-nada">Todavía no hay. El locutor las presenta con el título y el artista que pongas.</p>'}
    </section>`;
  }

  llevar() {
    const all = STATIONS.reduce((a, s) => { const v = radioPrefs.view(s.id); a.f += v.f.filter((q) => !q.base).length; a.d += v.d.filter((q) => !q.base).length; return a; }, { f: 0, d: 0 });
    const songs = radioPrefs.songs, peso = songs.reduce((a, s) => a + s.size, 0), todo = radioPrefs.exportAll(), hay = todo.songs.length > 0 || Object.keys(todo.st).length > 0, marco = enMarco();
    const nada = !all.f && !all.d && !songs.length;
    return `<section class="rad-card"><h3>${nada ? 'La radio de todos' : 'Lo que solo oyes tú'}</h3>
      ${nada ? '<p>Todo lo que ves en esta pestaña ya lo oyen todos los jugadores.</p>' : `<p><b>${plural(all.f, 'frase', 'frases')}</b>, <b>${plural(all.d, 'diálogo', 'diálogos')}</b> y <b>${plural(songs.length, 'canción', 'canciones')}</b>${songs.length ? ` (${mb(peso)})` : ''} que todavía no se guardan para todos. Arriba dice qué falta.</p>`}</section>
    <section class="rad-card"><h3>Guardar un respaldo</h3>
      <p>El paquete trae toda la radio agregada, con sus canciones.</p>
      ${marco ? `<p class="rad-nota ojo">Esta página no deja bajar archivos. Las frases sí se pueden copiar.</p>` : ''}
      <div class="rad-btns">${marco ? '' : `<button class="pri" data-pack${hay && !this.busy ? '' : ' disabled'}>${this.busy ? esc(this.busy) : '📦 Bajar el paquete'}</button>`}<button data-copyt${hay ? '' : ' disabled'}>📋 Copiar solo las frases</button></div>
      ${this.parts && this.parts.length > 1 ? `<p class="rad-nota">Son ${this.parts.length} partes, para que cada una quepa en el chat:</p><div class="rad-btns">${this.parts.map((p, i) => `<button data-part="${i}">Parte ${i + 1} · ${mb(p.size)}</button>`).join('')}</div>` : ''}
      <textarea class="rad-in-t hidden" data-json rows="4" readonly aria-label="Tus frases en texto"></textarea>
    </section>
    <section class="rad-card"><h3>Traer un paquete</h3>
      <p>Abre aquí un paquete bajado en otro aparato, o recupera el tuyo si el navegador borró sus datos.</p>
      <label class="rad-up${this.busy ? ' busy' : ''}"><input type="file" data-import multiple accept=".zip,.json,application/zip,application/json"${this.busy ? ' disabled' : ''}><span>📂 Abrir un paquete</span></label></section>
    ${radioPrefs.count || radioPrefs.pendientes ? `<section class="rad-card"><h3>Volver a la radio de todos</h3><div class="rad-btns">${this.borrarTodo()}</div></section>` : ''}`;
  }
  borrarTodo() { return `<button data-del="todo:x" class="${this.sure === 'todo:x' ? 'sure' : ''}">${this.sure === 'todo:x' ? '¿Seguro? Se borra lo que solo oyes tú' : '🗑 Borrar lo que no está guardado para todos'}</button>`; }

  // ---------- escuchar ----------
  quiet() {
    this.tk = null;
    if (this.playing) { this.playing = null; if (this.speech) this.speech.cancel(); }
    if (this.au) { this.au.pause(); if (this.url) URL.revokeObjectURL(this.url); this.au = this.url = null; }
  }
  // dice las líneas una tras otra; si ya sonaba lo mismo, para
  talk(id, lines) {
    const was = this.playing === id;
    this.quiet();
    if (was) return this.paint();
    lines = lines.filter((l) => l[1].trim());
    if (!lines.length) return this.say('Escribe algo primero.', true);
    const vo = this.speech ? pickVoices(this.speech.getVoices()) : [];
    if (!vo.length) { this.paint(); return this.say(this.isTouch ? 'Este teléfono no tiene una voz en español: instálala en sus ajustes para oír a los locutores.' : 'Este navegador no tiene una voz en español: en el carro se verá escrito.', true); }
    const ex = {}, am = this.station().am, tk = (this.tk = {});
    const fill = (t) => this.talker.fillOwn(t.replace(/\{t\}/g, 'Mi canción').replace(/\{a\}/g, 'Mi artista'), ex, this.clock());
    const say = (i) => {
      if (this.tk !== tk) return;
      if (i >= lines.length) { this.playing = null; this.paint(); return; }
      const u = utter({ voice: lines[i][0], text: fill(lines[i][1]) }, vo, am);
      let once = false;
      const end = () => { if (!once) { once = true; say(i + 1); } };
      u.onend = end; u.onerror = end;
      this.speech.speak(u);
    };
    this.playing = id;
    this.say('');
    say(0);
    this.paint();
  }
  async playSong(id) {
    const was = this.playing === id;
    this.quiet();
    this.paint();
    if (was) return;
    const s = radioPrefs.view(this.st).songs.find((q) => q.id === id);
    const au = (this.au = new Audio());
    this.playing = id; this.paint();
    try {
      const b = await radioPrefs.audio(s);
      if (this.au !== au) return;
      au.src = this.url = URL.createObjectURL(new Blob([b], { type: s.type }));
      au.onended = () => { if (this.au === au) { this.quiet(); this.paint(); } };
      await au.play();
    } catch (e) {
      if (this.au !== au) return;
      this.quiet(); this.say(`«${s.t}» no se pudo tocar: falta su audio. Bórrala y súbela otra vez.`, true); this.paint();
    }
  }

  // ---------- botones ----------
  click(e) {
    const b = e.target.closest('button, summary');
    if (!b) return;
    const d = b.dataset, was = this.sure;
    this.sure = null;
    if (b.tagName === 'SUMMARY') {
      e.preventDefault();
      const k = b.parentElement.dataset.g;
      if (this.abiertos.has(k)) this.abiertos.delete(k); else this.abiertos.add(k);
      return this.paint();
    }
    if (d.st) { if (d.st !== this.st) { this.quiet(); this.st = d.st; if (this.fr.id || this.di.id) this.nueva(); this.say(''); } return this.paint(); }
    if (d.sec) { this.quiet(); this.sec = d.sec; this.say(''); this.el.scrollTop = 0; return this.paint(); }
    if (d.frv) { this.fr.v = d.frv; return this.paint(); }
    if (d.hueco) return this.insert(d.hueco);
    if (d.try) return this.talk('try', d.try === 'f' ? [[this.fr.v, this.fr.t]] : this.di.l);
    if (d.add) return this.add(d.add);
    if ('cancel' in d) { this.nueva(); this.say(''); return this.paint(); }
    if ('dmas' in d) { const l = this.di.l; l.push([l[l.length - 1][0] === 'A' ? 'B' : 'A', '']); this.paint(); const t = this.el.querySelector(`[data-dt="${l.length - 1}"]`); if (t) t.focus(); return; }
    if (d.dx) { this.di.l.splice(+d.dx, 1); return this.paint(); }
    if (d.mode) { this.saved(radioPrefs.setMode(this.st, d.mode), ''); return this.paint(); }
    if (d.smode) { this.saved(radioPrefs.setSongMode(this.st, d.smode), ''); return this.paint(); }
    const v = radioPrefs.view(this.st);
    if (d.play) { const q = v.items.find((x) => x.id === d.play); return this.talk(q.id, q.l || [[q.v, q.t]]); }
    if (d.edit) {
      const q = v.items.find((x) => x.id === d.edit);
      if (q.l) this.di = { id: q.id, l: q.l.map((l) => [...l]) }; else this.fr = { id: q.id, t: q.t, v: q.v };
      if (this.di.l.length < 2) this.di.l.push(['B', '']);
      this.say(''); this.paint(); this.el.scrollTop = 0;
      const t = this.el.querySelector('textarea'); if (t) t.focus({ preventScroll: true });
      return;
    }
    if (d.del) {
      if (was !== d.del) { this.sure = d.del; return this.paint(); }
      return this.del(d.del);
    }
    const g = d.gplay || d.gcopy || d.gsw;
    if (g) {
      const [kind, gi, i] = g.split('.'), [, l, w] = talkGroups(this.st)[kind][+gi], x = l[+i];
      if (d.gsw) { this.saved(radioPrefs.setOn(this.st, x, v.off.has(huella(x))), ''); return this.paint(); }
      if (d.gplay) return this.talk(g, kind === 'f' ? [[w || 'A', x]] : x);
      const ok = (t) => t.replace(/\{b\}/g, '{barrio}').replace(/\{n\}/g, '{nombre}').replace(/\{r\}/g, '{calle}').replace(/«\{t\}»|\{t\}/g, 'esta canción').replace(/\{a\}/g, 'este artista');
      if (kind === 'f') this.fr = { id: null, t: ok(x), v: w || 'A' }; else this.di = { id: null, l: x.map(([a, t]) => [a, ok(t)]) };
      this.say('Cámbiala y toca Agregar. La del juego sigue hasta que la apagues.'); this.paint(); this.el.scrollTop = 0;
      return;
    }
    if (d.splay) return this.playSong(d.splay);
    if ('pack' in d) return this.pack();
    if (d.part) return this.bajar(this.parts[+d.part]);
    if ('copyt' in d) return this.copyText();
    this.paint();
  }
  input(e) {
    const t = e.target, d = t.dataset;
    if ('frt' in d) { this.fr.t = t.value; this.foco = t; } else if (d.dt) { this.di.l[+d.dt][1] = t.value; this.foco = t; }
    else if (d.name) this.saved(radioPrefs.setName(this.st, d.name, t.value), '');
    else if (d.stt && t.value.trim()) this.saved(radioPrefs.setSong(d.stt, { t: t.value }), '');
    else if (d.sta) this.saved(radioPrefs.setSong(d.sta, { a: t.value }), '');
  }
  change(e) {
    const t = e.target, d = t.dataset;
    if ('files' in d) { const l = [...t.files]; t.value = ''; return this.addFiles(l); }
    if ('import' in d) { const l = [...t.files]; t.value = ''; return this.importar(l); }
    if (d.dv) { this.di.l[+d.dv][0] = t.value; return; }
    if (d.stt && !t.value.trim()) return this.paint(); // el título no puede quedar vacío: vuelve el que tenía
    if (d.sst) {
      const s = radioPrefs.view(this.st).songs.find((q) => q.id === d.sst), to = STATIONS.find((q) => q.id === t.value);
      this.quiet(); this.saved(radioPrefs.setSong(d.sst, { st: t.value }), `«${s.t}» pasó a ${to.name}.`); this.paint();
    }
  }
  // mete el hueco donde está el cursor (en un diálogo, en la última línea que se tocó)
  insert(h) {
    const inputs = [...this.el.querySelectorAll('textarea[data-frt], textarea[data-dt]')];
    const t = inputs.find((x) => this.foco && x.dataset.dt === this.foco.dataset.dt) || inputs[0];
    if (!t) return;
    const a = t.selectionStart ?? t.value.length, b = t.selectionEnd ?? a;
    const pre = t.value.slice(0, a), put = (pre && !/\s$/.test(pre) ? ' ' : '') + h;
    if (t.value.length + put.length > MAX_TXT) return;
    t.value = pre + put + t.value.slice(b);
    t.focus(); t.setSelectionRange(a + put.length, a + put.length);
    this.input({ target: t });
  }
  add(kind) {
    const q = kind === 'f' ? this.fr : this.di;
    if (kind === 'f' ? !q.t.trim() : q.l.filter((l) => l[1].trim()).length < 2) return this.say(kind === 'f' ? 'Escribe la frase primero.' : 'Un diálogo necesita al menos dos líneas escritas.', true);
    const ed = !!q.id, r = radioPrefs.save(this.st, kind, kind === 'f' ? { id: q.id, t: q.t, v: q.v } : { id: q.id, l: q.l });
    this.quiet(); this.nueva();
    this.saved(r && r.ok, ed ? 'Guardado.' : `${kind === 'f' ? 'Frase agregada' : 'Diálogo agregado'}: ya sale en ${this.station().name}.`);
    this.paint();
  }
  async del(k) {
    const [kind, id] = k.split(':');
    this.quiet();
    if (kind === 'todo') { this.parts = null; const ok = await radioPrefs.reset(); this.nueva(); this.saved(ok, 'La radio quedó como la oyen todos.'); }
    else if (kind === 's') { await radioPrefs.removeSong(id); this.say('Canción borrada.'); }
    else { this.saved(radioPrefs.remove(this.st, kind, id), kind === 'f' ? 'Frase borrada.' : 'Diálogo borrado.'); if (this.fr.id === id || this.di.id === id) this.nueva(); }
    this.paint();
  }

  // ---------- subir ----------
  work(t) { this.busy = t; this.paint(); }
  async addFiles(files) {
    if (this.busy || !files.length) return;
    this.quiet();
    const st = this.st, bad = [], ok = [];
    for (const [i, f] of files.entries()) {
      this.work(files.length > 1 ? `Cargando ${i + 1} de ${files.length}…` : `Cargando «${f.name.slice(0, 40)}»…`);
      try { ok.push(await this.addFile(f, st)); } catch (e) { bad.push(e.claro || `«${f.name}» no se pudo guardar.`); if (!e.claro) console.warn(e); }
    }
    this.busy = null;
    // que el navegador no la borre si le falta espacio
    if (ok.length && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    const nm = STATIONS.find((s) => s.id === st).name;
    this.say([ok.length ? (ok.length === 1 ? `«${ok[0].t}» ya suena en ${nm}.` : `${ok.length} canciones ya suenan en ${nm}.`) : '', ...bad].filter(Boolean).join(' '), bad.length > 0);
    this.paint();
  }
  async addFile(f, st) {
    const no = (t) => Object.assign(new Error(t), { claro: t }), n = `«${f.name}»`;
    const ext = (f.name.match(/\.([a-z0-9]+)$/i) || [])[1], byExt = MIME[(ext || '').toLowerCase()];
    if (!byExt && !/^audio\//.test(f.type)) throw no(`${n} no es un archivo de audio.`);
    if (f.size > MAX_MB * 1e6) throw no(`${n} pesa ${mb(f.size)} y el máximo es ${MAX_MB} MB. Conviértela a MP3 para que pese menos.`);
    if (!f.size) throw no(`${n} está vacío.`);
    const type = byExt || f.type, dur = await duration(f, type);
    if (dur > MAX_MIN * 60) throw no(`${n} dura ${mmss(dur)} y el máximo es ${MAX_MIN} minutos.`);
    let buf;
    try { buf = await decode(await f.arrayBuffer(), true); } catch { throw no(`${n} no se pudo leer como audio en este navegador. Prueba con MP3.`); }
    if (buf.duration > MAX_MIN * 60) throw no(`${n} dura ${mmss(buf.duration)} y el máximo es ${MAX_MIN} minutos.`);
    const g = gainFor(buf);
    if (!g) throw no(`${n} no tiene sonido.`);
    const nm = nameOf(f.name);
    if (radioPrefs.songs.some((s) => s.st === st && s.size === f.size && Math.abs(s.dur - buf.duration) < 0.1)) throw no(`${n} ya estaba en esta emisora.`);
    try { return await radioPrefs.addSong({ st, ...nm, dur: Math.round(buf.duration * 10) / 10, size: f.size, type, g }, f); } catch (e) {
      console.warn(e);
      throw no(`${n} no cupo: este ${this.isTouch ? 'teléfono' : 'navegador'} no tiene espacio para guardarla o no deja guardar.`);
    }
  }

  // ---------- paquete ----------
  async pack() {
    if (this.busy) return;
    this.quiet(); this.parts = null; this.work('Preparando…');
    try {
      const d = radioPrefs.exportAll(), files = [], sin = [];
      delete d.gone;
      for (const s of d.songs) {
        const b = await radioPrefs.audio(s).catch(() => null);
        if (b) files.push([songFile(s), new Uint8Array(b)]); else sin.push(s.t);
        delete s.file;
      }
      const json = new TextEncoder().encode(JSON.stringify(d, null, 1)), groups = [[]];
      let w = json.length;
      for (const f of files) { if (w + f[1].length > PART_MB * 1e6 && groups[groups.length - 1].length) { groups.push([]); w = json.length; } groups[groups.length - 1].push(f); w += f[1].length; }
      const day = new Date(), dd = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
      this.parts = groups.map((g, i) => ({ name: `radio-${dd}${groups.length > 1 ? `-parte-${i + 1}-de-${groups.length}` : ''}.zip`, blob: new Blob(zip([['radio.json', json], ...g]), { type: 'application/zip' }) }));
      for (const p of this.parts) p.size = p.blob.size;
      this.busy = null;
      if (this.parts.length === 1) this.bajar(this.parts[0]);
      this.say((this.parts.length === 1 ? `Bajando ${this.parts[0].name} (${mb(this.parts[0].size)}).` : 'Listo: baja cada parte.') + (sin.length ? ` Falta el audio de ${sin.map((t) => `«${t}»`).join(', ')}.` : ''), sin.length > 0);
    } catch (e) { console.warn(e); this.busy = null; this.say('No se pudo armar el paquete.', true); }
    this.paint();
  }
  bajar(p) {
    const a = document.createElement('a'), u = URL.createObjectURL(p.blob);
    a.href = u; a.download = p.name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 60e3);
  }
  async copyText() {
    const d = radioPrefs.exportAll(); delete d.gone; delete d.songs;
    const t = JSON.stringify(d);
    try { await navigator.clipboard.writeText(t); this.say('Copiado.'); } catch {
      const j = this.el.querySelector('[data-json]');
      j.classList.remove('hidden'); j.value = t; j.focus(); j.select();
      this.say('Copia el texto de abajo.');
    }
  }
  async importar(files) {
    if (this.busy || !files.length) return;
    this.quiet(); this.work('Abriendo…');
    const sum = { f: 0, d: 0, songs: 0 }, bad = [];
    for (const f of files) {
      try {
        if (f.size > 60e6) throw new Error('muy grande');
        const b = new Uint8Array(await f.arrayBuffer());
        let d, get = async () => null;
        if (b[0] === 0x50 && b[1] === 0x4b) {
          const z = unzip(b), find = (n) => [...z.keys()].find((k) => k === n || k.endsWith('/' + n)), j = find('radio.json');
          if (!j) throw new Error('sin radio.json');
          d = JSON.parse(new TextDecoder().decode(await z.get(j)()));
          get = async (s) => { const k = find(songFile(s)); return k ? z.get(k)() : null; };
        } else d = JSON.parse(new TextDecoder().decode(b));
        const n = await radioPrefs.merge(d, get);
        for (const k of Object.keys(sum)) sum[k] += n[k];
      } catch (e) { console.warn(e); bad.push(`«${f.name}» no se pudo abrir: no es un paquete de la radio, está dañado o no hay espacio.`); }
    }
    this.busy = null;
    const t = sum.f + sum.d + sum.songs ? `Entraron ${plural(sum.f, 'frase', 'frases')}, ${plural(sum.d, 'diálogo', 'diálogos')} y ${plural(sum.songs, 'canción', 'canciones')}.` : bad.length ? '' : 'Ya tenías todo lo de ese paquete.';
    this.say([t, ...bad].filter(Boolean).join(' '), bad.length > 0);
    this.paint();
  }
}

// cuánto dura, leyendo solo el encabezado: así una grabación de horas no se carga entera (0 si no se sabe)
function duration(f, type) {
  return new Promise((ok) => {
    const a = new Audio(), u = URL.createObjectURL(f.type ? f : new Blob([f], { type }));
    const end = (d) => { clearTimeout(t); a.removeAttribute('src'); URL.revokeObjectURL(u); ok(Number.isFinite(d) ? d : 0); };
    const t = setTimeout(() => end(0), 5000);
    a.preload = 'metadata'; a.onloadedmetadata = () => end(a.duration); a.onerror = () => end(0);
    a.src = u;
  });
}
