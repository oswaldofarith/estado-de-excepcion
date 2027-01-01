// Que quien ya jugó reciba la versión nueva sin recargar a la fuerza. GitHub Pages le dice al navegador que guarde todo diez
// minutos (eso no se puede cambiar), y una pestaña abierta se queda con la que tenía. Cada armado lleva su versión en
// index.html y en version.json (vite.config.js); aquí se pregunta cuál es la publicada, saltándose lo guardado:
//  · recién abierta la página, si es otra, se carga sola la nueva;
//  · si ya está jugando (o tocó algo), sale un aviso con un botón: la partida se guarda al salir (main.js, pagehide).
// Y los primeros minutos con una versión nueva, los modelos y los datos (que no cambian de nombre) se le preguntan al
// servidor aunque estén guardados; si son los mismos, contesta en unos bytes.
// La página de Claude no lleva version.json (pack-claude.mjs): ella misma pasa a la versión nueva.
const meta = document.querySelector('meta[name="version"]'), mia = meta ? meta.content : '';
const red = window.fetch.bind(window), MIN = 60e3;

let desde = Date.now();
try {
  const d = JSON.parse(localStorage.getItem('gye-version') || 'null');
  if (d && d.v === mia) desde = d.t; else localStorage.setItem('gye-version', JSON.stringify({ v: mia, t: desde }));
} catch { /* sin dónde guardar: se pregunta siempre */ }
if (mia && Date.now() - desde < 15 * MIN) {
  window.__frescos = { cache: 'no-cache' }; // (también lo usa paquetes-pagina.js)
  window.fetch = (u, o) => (o || typeof u !== 'string' || /^[a-z][a-z0-9+.-]*:/i.test(u) ? red(u, o) : red(u, window.__frescos));
}

let ultima = 0, toco = false, aviso = null;
for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => { toco = true; }, { capture: true, once: true });

async function publicada() {
  ultima = Date.now();
  try {
    const r = await red('./version.json?' + ultima, { cache: 'no-store' });
    return (r.ok && (await r.json()).v) || '';
  } catch { return ''; } // sin conexión, o donde no hay version.json
}
async function carga() {
  try { await red(location.href.split('#')[0], { cache: 'reload' }); } catch { /* la recarga lo vuelve a pedir */ }
  location.reload();
}
// sola, una vez por versión: si al volver sigue la de antes, no se queda dando vueltas
function primera(v) {
  try { if (sessionStorage.getItem('gye-recarga') === v) return false; sessionStorage.setItem('gye-recarga', v); return true; } catch { return false; }
}
function avisa() {
  if (aviso) return;
  aviso = document.createElement('div');
  aviso.id = 'version-nueva';
  aviso.setAttribute('role', 'status');
  aviso.innerHTML = '<span>Hay una versión nueva del juego</span><button type="button" class="ya">Actualizar</button><button type="button" class="no" aria-label="Ahora no">✕</button>';
  aviso.querySelector('.ya').addEventListener('click', (e) => { e.target.disabled = true; e.target.textContent = 'Cargando…'; carga(); });
  aviso.querySelector('.no').addEventListener('click', () => aviso.classList.add('hidden')); // no insiste hasta que recargue
  document.body.appendChild(aviso);
}
async function mira() {
  const v = await publicada();
  if (!v || v === mia) return;
  if (!toco && primera(v)) carga(); else avisa();
}
if (mia) {
  mira();
  setInterval(() => { if (!document.hidden && Date.now() - ultima > 10 * MIN) mira(); }, MIN);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - ultima > MIN) mira(); });
  addEventListener('pageshow', (e) => { if (e.persisted) mira(); });
}
