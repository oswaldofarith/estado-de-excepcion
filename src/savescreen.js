// Pantalla de inicio y partida guardada (save.js): «Continuar» con hace cuánto se guardó y
// «Partida nueva», que pide confirmar antes de borrar. Si el navegador no deja guardar, lo avisa.
import { ago } from './save.js';

const $ = (id) => document.getElementById(id);

export function initStartSave(save, playBtn) {
  const info = $('save-info'), newBtn = $('btn-new'), box = $('new-confirm'), yes = $('new-yes'), no = $('new-no');
  if (!info) return;
  if (!save.ok) {
    if (save.off) return; // ?en= (prueba): ni se guarda ni se avisa
    info.innerHTML = '<span>Este navegador no deja guardar la partida aquí: puedes jugar, pero lo avanzado se pierde al cerrar el juego.</span>';
    info.classList.add('warn');
    info.classList.remove('hidden');
    return;
  }
  if (!save.has) return;
  const d = save.data;
  playBtn.textContent = 'Continuar';
  info.innerHTML = `<b>Partida guardada ${ago(d.savedAt)}</b>`;
  info.classList.remove('hidden');
  newBtn.classList.remove('hidden');

  const open = () => { box.classList.remove('hidden'); newBtn.classList.add('hidden'); yes.focus({ preventScroll: true }); };
  const close = () => {
    if (box.classList.contains('hidden')) return;
    box.classList.add('hidden'); newBtn.classList.remove('hidden'); newBtn.focus({ preventScroll: true });
  };
  newBtn.addEventListener('click', open);
  no.addEventListener('click', close);
  yes.addEventListener('click', () => {
    // se borra la partida y el juego arranca de cero (en Sauces 9, con $5)
    save.clear();
    yes.disabled = no.disabled = true;
    yes.textContent = 'Empezando de cero…';
    location.reload();
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !box.classList.contains('hidden')) { e.preventDefault(); close(); } });
}
