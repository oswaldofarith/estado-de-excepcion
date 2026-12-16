// Panel de controles y créditos de la pantalla de inicio.
// Va aparte de main.js para que funcione aunque el juego todavía esté cargando o no pueda arrancar.
// Se maneja también con teclado: Tab recorre los botones, Enter abre, Esc cierra.
const infoEl = document.getElementById('info');
const infoBtn = document.getElementById('btn-info');
const closeBtn = document.getElementById('info-close');
const open = () => { infoEl.classList.remove('hidden'); closeBtn.focus({ preventScroll: true }); };
const close = () => {
  if (infoEl.classList.contains('hidden')) return;
  infoEl.classList.add('hidden');
  infoBtn.focus({ preventScroll: true });
};
infoBtn.addEventListener('click', open);
closeBtn.addEventListener('click', close);
infoEl.addEventListener('click', (ev) => { if (ev.target === infoEl) close(); });
addEventListener('keydown', (ev) => {
  if (infoEl.classList.contains('hidden')) return;
  if (ev.key === 'Escape') { ev.preventDefault(); close(); return; }
  // con el panel abierto, Tab se queda dentro del panel
  if (ev.key === 'Tab') {
    const f = [...infoEl.querySelectorAll('button, a[href]')];
    if (!f.length) return;
    const i = f.indexOf(document.activeElement);
    if (ev.shiftKey && i <= 0) { ev.preventDefault(); f[f.length - 1].focus(); }
    else if (!ev.shiftKey && (i === -1 || i === f.length - 1)) { ev.preventDefault(); f[0].focus(); }
  }
  // el panel tiene texto largo: las flechas lo desplazan
  const sheet = infoEl.querySelector('.sheet');
  if (ev.key === 'ArrowDown' || ev.key === 'PageDown') { sheet.scrollBy(0, ev.key === 'PageDown' ? sheet.clientHeight * 0.8 : 40); ev.preventDefault(); }
  if (ev.key === 'ArrowUp' || ev.key === 'PageUp') { sheet.scrollBy(0, ev.key === 'PageUp' ? -sheet.clientHeight * 0.8 : -40); ev.preventDefault(); }
});
