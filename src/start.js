// Panel de controles y créditos de la pantalla de inicio.
// Va aparte de main.js para que funcione aunque el juego todavía esté cargando o no pueda arrancar.
const infoEl = document.getElementById('info');
const open = () => infoEl.classList.remove('hidden');
const close = () => infoEl.classList.add('hidden');
document.getElementById('btn-info').addEventListener('click', open);
document.getElementById('info-close').addEventListener('click', close);
infoEl.addEventListener('click', (ev) => { if (ev.target === infoEl) close(); });
addEventListener('keydown', (ev) => { if (ev.key === 'Escape') close(); });
