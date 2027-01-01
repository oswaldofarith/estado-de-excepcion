// Acciones de teclado y manejo del juego sin ratón.
// E, F o Enter: subir o bajar del carro. Espacio: a pie sube al carro cercano; manejando es el freno de mano
// y, con el carro ya detenido, te baja. Shift cambia entre caminar y correr (lo lleva input.js).
// N silencia, K muestra u oculta la ayuda de teclas, R y Q cambian la emisora de la radio del carro. En la pantalla de inicio, Enter o Espacio empiezan el juego.
// X manejando con la vista baja: mirar atrás mientras se aprieta (main.js).
// U o Z: puñete; I o X: patada; Y apretada: cubrirse (input.js los anota y fight.js los usa).
// Peleando, dos toques seguidos de una dirección: evasión a un lado, atrás o adelante (con U o I, gancho lateral o golpe volador).
import { input, consumeEnter, consumeSpace, consumeSound, consumeKeys, consumeRadio } from './input.js';

let soundBtnRef = null;

const WHY = {
  fast: 'Frena para bajarte',
  lift: 'Aquí no te puedes bajar',
};

// ropa: abre el ropero (vestuario.js) cuando está junto a su marca; ahí E es para la ropa y Espacio sigue subiendo al carro
// y frente a la puerta de una casa (entradas.js), E la abre
export function handleActions(player, hud, sound, radio, ropa) {
  const enter = consumeEnter(), space = consumeSpace();
  let r = null;
  if (enter && player.nearRopa && ropa) ropa();
  else if (enter && player.nearPuerta && !player.vehicle) player.nearPuerta.abre();
  else if (enter) r = player.toggleCar();
  else if (space) r = player.spaceAction();
  if (r && WHY[r] && hud) hud.flash(WHY[r]);
  const c = player.cojera;
  if (c && c.nueva) { c.nueva = false; input.runToggle = false; if (hud) hud.flash('Te golpeaste: no puedes correr', 3.5); }
  else if (input.quiereCorrer && hud) hud.flash('Todavía cojeas: no puedes correr');
  input.quiereCorrer = false;
  if (consumeSound() && soundBtnRef) soundBtnRef.click();
  if (consumeKeys() && hud) hud.toggleKeys();
  const rd = consumeRadio();
  if (rd && radio) { if (player.vehicle) radio.next(rd); else if (hud) hud.flash('La radio suena dentro de un carro'); }
  if (hud && hud.paintKeys) hud.paintKeys(player, input.runToggle, !!(sound && sound.muted), input.foco);
}

export function initKeyboardUI({ soundBtn, playBtn, isRunning }) {
  soundBtnRef = soundBtn;
  const startEl = document.getElementById('start');
  const infoEl = document.getElementById('info');
  // pantalla de inicio: Enter o Espacio = Jugar, aunque no haya ningún botón enfocado
  addEventListener('keydown', (e) => {
    if (e.repeat || isRunning() || startEl.classList.contains('hidden')) return;
    if (infoEl && !infoEl.classList.contains('hidden')) return;
    const ctrlsEl = document.getElementById('ctrls'); // controles (controls.js)
    if (ctrlsEl && !ctrlsEl.classList.contains('hidden')) return;
    const nc = document.getElementById('new-confirm'); // confirmando «Partida nueva» (savescreen.js)
    if (nc && !nc.classList.contains('hidden')) return;
    if (e.code !== 'Enter' && e.code !== 'NumpadEnter' && e.code !== 'Space') return;
    const a = document.activeElement;
    if (a && a !== document.body && (a.tagName === 'BUTTON' || a.tagName === 'A')) return; // el botón enfocado ya responde solo
    e.preventDefault();
    if (!playBtn.disabled) playBtn.click();
  });
  // tras un clic en los botones del juego o del mapa se suelta el foco,
  // para que Espacio y Enter sigan siendo del juego y no vuelvan a apretar el botón
  for (const id of ['hud', 'map', 'touch']) {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', (e) => { const b = e.target.closest('button, a'); if (b && b.blur) b.blur(); });
  }
}
