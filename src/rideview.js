// La imagen del viaje en la Metrovía: mientras el personaje va de una estación a otra se ve una de dos escenas
// dentro del bus, escogida al azar (de pie, agarrado del pasamanos, o sentado). Cada una tiene una versión
// horizontal (computadora) y una vertical (celular); se usa la que va con la forma de la pantalla, igual que la portada.
// En la Aerovía (kind 'aerovia') hay una sola escena: el personaje sentado en la cabina cruzando el río.
const POSES = ['parado', 'sentado'];
const vertical = () => matchMedia('(max-aspect-ratio: 1/1)').matches;
const src = (pose, v, ext) => pose === 'aerovia' ? `./aerovia/viaje-${v ? 'vertical' : 'horizontal'}.${ext}` : `./metrovia/viaje-${pose}-${v ? 'vertical' : 'horizontal'}.${ext}`;
const ALT = {
  parado: 'Vas de pie en el bus de la Metrovía, agarrado del pasamanos',
  sentado: 'Vas sentado en el bus de la Metrovía, mirando por la ventana',
  aerovia: 'Vas sentado en una cabina de la Aerovía, cruzando sobre el río Guayas',
};
const webp = (() => { try { const c = document.createElement('canvas'); return c.toDataURL('image/webp').startsWith('data:image/webp'); } catch { return false; } })();

let next = null; // la escena del próximo viaje, ya escogida y cargándose
const cache = new Map();
function load(pose, v) {
  const url = src(pose, v, webp ? 'webp' : 'jpg');
  if (!cache.has(url)) {
    const img = new Image();
    img.decoding = 'async';
    const ready = new Promise((r) => { img.onload = () => r(true); img.onerror = () => r(false); });
    img.src = url;
    cache.set(url, { img, url, ready });
  }
  return cache.get(url);
}
// al abrir el menú: se escoge la escena y se empieza a bajar, para que esté lista al viajar
export function preloadRide(kind) {
  if (kind === 'aerovia') return load('aerovia', vertical());
  if (!next) next = POSES[Math.floor(Math.random() * POSES.length)];
  return load(next, vertical());
}
// arma la escena dentro de #travel; devuelve { ready, setText }
export function showRide(el, kind) {
  const it = preloadRide(kind);
  const pose = kind === 'aerovia' ? 'aerovia' : next;
  if (kind !== 'aerovia') next = null; // el siguiente viaje vuelve a sortear
  el.classList.add('ride');
  el.innerHTML = `<img class="ride-img" alt="${ALT[pose]}" src="${it.url}" /><div class="ride-text" role="status"></div>`;
  const box = el.querySelector('.ride-text');
  return { pose, ready: it.ready, setText: (html) => { box.innerHTML = html; } };
}
export function hideRide(el) { el.classList.remove('ride'); }
