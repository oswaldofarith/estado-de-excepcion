// La franja de arriba del panel de administración (admin.js): dice si lo que se cambia vale ya para todos los
// jugadores, guarda lo que falte y deja poner la llave con que se guarda. Lo que hace está en globales.js.
import { G, puede, CREAR, BORRAR, ponLlave, quitaLlave, guarda, ponAntes, olvidaAntes, ponEnlace, olvidaEnlace, enlaceDe } from './globales.js';
import { adminPrefs } from './adminprefs.js';
import { radioPrefs } from './radioprefs.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cosas = (n) => `${n} ${n === 1 ? 'ajuste' : 'ajustes'}`;
const hora = (d) => d.toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit', hour12: false });

export class Franja {
  // refresca(): vuelve a dibujar el panel cuando los ajustes cambian por aquí
  constructor(panel, refresca) {
    this.refresca = refresca;
    this.el = document.createElement('div');
    this.el.className = 'adm-glob';
    this.el.setAttribute('aria-live', 'polite');
    panel.querySelector('.adm-head').after(this.el);
    this.dlg = document.createElement('div');
    this.dlg.className = 'adm-llave hidden';
    panel.append(this.dlg);
    for (const q of [this.el, this.dlg]) q.onclick = (e) => { e.stopPropagation(); this.click(e); };
    this.dlg.oninput = (e) => e.stopPropagation();
    this.dlg.onchange = (e) => e.stopPropagation();
    this.dlg.onsubmit = (e) => { e.preventDefault(); this.prueba(); };
    this.paint();
  }
  // qué se ve: [clase, texto, botones]
  estado() {
    const n = G.pendientes, antes = G.antes, link = G.enlace;
    const seguro = (k, t) => [k, this.sure === k ? '¿Seguro? Se borran' : t];
    if (!puede) return n || antes ? ['ojo', `${cosas(n + antes)} que solo ves tú. Desde esta página no se guardan para todos.`, this.href ? [['a', '↗ Llevarlos al Admin de GitHub']] : []] : ['', 'Lo que cambies en esta página solo lo ves tú. Para cambiarlo para todos, usa el Admin de la página de GitHub.', []];
    if (link) return ['ojo', `Llegaron ${cosas(link)} en el enlace que abriste. Guárdalos solo si el enlace lo hiciste tú.`, [G.llave ? ['enlace', 'Guardarlos para todos'] : ['llave', '🔑 Poner mi llave'], ['noenlace', 'Descartar']]];
    if (G.estado === 'guardando' || G.estado === 'espera') return ['', '⏳ Guardando para todos…', []];
    if (G.estado === 'error') return ['mal', 'No se guardó para todos. ' + G.error, [['guarda', 'Reintentar'], ['llave', '🔑 Llave']]];
    if (!G.llave) return n + antes ? ['ojo', `${cosas(n + antes)} que solo ves tú. Para guardarlos para todos hace falta la llave.`, [['llave', '🔑 Poner mi llave']]] : ['', 'Lo que cambies aquí solo lo ves tú, a menos que pongas la llave del juego.', [['llave', '🔑 Poner mi llave']]];
    if (G.viejos) return ['ojo', `Tienes ${cosas(n)} que solo están en este navegador.`, [['guarda', 'Guardarlos para todos'], seguro('noviejos', 'Descartar')]];
    if (antes) return ['ojo', `${cosas(antes)} de otra visita no se guardaron para todos.`, [['antes', 'Guardarlos para todos'], seguro('noantes', 'Descartar')]];
    return ['bien', G.hora ? `✓ Guardado para todos a las ${hora(G.hora)}. A quien ya está jugando le llega en unos minutos.` : '✓ Lo que cambies aquí se guarda solo y vale para todos.', [['llave', '🔑 Llave']]];
  }
  paint() {
    const [c, t, b] = this.estado();
    this.el.className = 'adm-glob ' + c;
    const h = `<span>${esc(t)}</span>${b.length ? `<div>${b.map(([k, x]) => (k === 'a' ? `<a href="${esc(this.href)}" target="_blank" rel="noopener">${x}</a>` : `<button data-glob="${k}"${this.sure === k ? ' class="sure"' : ''}>${x}</button>`)).join('')}</div>` : ''}`;
    if (h !== this.html) { this.html = h; this.el.innerHTML = h; }
    if (!puede) { clearTimeout(this.reloj); this.reloj = setTimeout(async () => { const l = await enlaceDe().catch(() => null); if (l !== this.href) { this.href = l; this.paint(); } }, this.href === undefined ? 0 : 400); }
  }
  async click(e) {
    const q = e.target.closest('[data-glob]'), k = q && q.dataset.glob;
    if (!k) { if (e.target === this.dlg) this.cierra(); return; }
    if ((k === 'noviejos' || k === 'noantes') && this.sure !== k) { this.sure = k; this.paint(); return; }
    this.sure = null;
    if (k === 'llave') return this.abre();
    if (k === 'cierra') return this.cierra();
    if (k === 'quita') { quitaLlave(); return this.abre(); }
    if (k === 'guarda') await guarda();
    else if (k === 'antes') await ponAntes();
    else if (k === 'noantes') olvidaAntes();
    else if (k === 'enlace') await ponEnlace();
    else if (k === 'noenlace') olvidaEnlace();
    else if (k === 'noviejos') { adminPrefs.useBase(); await radioPrefs.reset(); }
    this.refresca(); this.paint();
  }
  get abierta() { return !this.dlg.classList.contains('hidden'); }
  cierra() { this.dlg.classList.add('hidden'); this.dlg.innerHTML = ''; }
  abre() {
    this.dlg.innerHTML = `<form class="caja" role="dialog" aria-modal="true" aria-label="La llave del juego" autocomplete="off">
      <button type="button" class="adm-close" data-glob="cierra" aria-label="Cerrar">✕</button>
      <h3>🔑 La llave del juego</h3>
      ${G.llave ? `<p>Este navegador ya tiene la llave: lo que cambies en Admin se guarda para todos.</p>
      <p>Si la perdiste o la vio alguien más, <a href="${BORRAR}" target="_blank" rel="noopener">bórrala en GitHub</a> y pon una nueva.</p>
      <div class="bts"><button type="button" class="pri" data-glob="cierra">Listo</button><button type="button" data-glob="quita">Quitarla de este navegador</button></div>`
    : `<p>Solo quien tiene la llave puede cambiar el juego para todos. La creas tú en tu cuenta de GitHub, una vez al año.</p>
      <ol><li><a class="gh" href="${esc(CREAR)}" target="_blank" rel="noopener">Abre GitHub</a> con tu cuenta. El nombre y el permiso ya vienen puestos.</li>
      <li>En <b>Repository access</b>, marca <b>Only select repositories</b> y escoge <b>estado-de-excepcion</b>.</li>
      <li>Baja, toca <b>Generate token</b> y copia la llave que sale. Empieza con «github_pat_».</li>
      <li>Pégala aquí:</li></ol>
      <input type="password" data-llave autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="github_pat_…" aria-label="La llave">
      <p class="aviso">Pégala solo aquí. No la mandes por el chat ni se la pases a nadie.</p>
      <p class="err" role="alert"></p>
      <div class="bts"><button class="pri">Guardar la llave</button></div>`}
    </form>`;
    this.dlg.classList.remove('hidden');
    const i = this.dlg.querySelector('[data-llave]') || this.dlg.querySelector('.pri');
    if (i && matchMedia('(hover: hover)').matches) i.focus();
  }
  async prueba() {
    const i = this.dlg.querySelector('[data-llave]'), err = this.dlg.querySelector('.err'), b = this.dlg.querySelector('.pri');
    if (!i || b.disabled) return;
    if (!i.value.trim()) { err.textContent = 'Pega la llave primero.'; return; }
    err.textContent = ''; b.disabled = true; b.textContent = 'Comprobando…';
    try {
      const queda = await ponLlave(i.value);
      this.cierra();
      if (!queda) { this.html = null; this.el.innerHTML = '<span>La llave sirve, pero este navegador no la guarda: tendrás que ponerla cada vez.</span>'; } else this.paint();
    } catch (e) {
      if (!e.claro) console.warn(e);
      err.textContent = e.claro || 'No se pudo comprobar la llave. Prueba otra vez.';
      b.disabled = false; b.textContent = 'Guardar la llave';
    }
  }
  // al cerrar el panel: lo que falta se guarda ya
  fin() { if (G.estado === 'espera') guarda(); }
}
