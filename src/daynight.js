// Ciclo de día y noche. Guayaquil está casi en la línea ecuatorial: amanece cerca de las 6:10,
// anochece cerca de las 18:20 y el sol pasa casi por encima de la cabeza al mediodía.
import * as THREE from 'three';
import { setNight } from './fx.js';
import { adminPrefs } from './adminprefs.js';

// una hora del juego dura 30 segundos: el día completo toma 12 minutos
export const SECONDS_PER_HOUR = 30;

// [hora, horizonte (neblina), color del sol, intensidad del sol, cielo del hemisferio, suelo, intensidad hemisferio, bruma 0–1, cenit]
// El atardecer guayaquileño: dorado desde las 4:45, naranja y rosado hacia las 6, luego la hora azul.
// Al amanecer y al atardecer el piso no se va a negro: el cielo todavía claro lo alumbra.
// La noche no es negra: luz azul verdosa pareja (la ciudad alumbra las nubes) para que calles, árboles,
// edificios y el personaje se lean de lejos; los faroles ponen el contraste cálido.
const KEYS = [
  [0, '#1a2b3e', '#a6c2dc', 0.5, '#6a8aa8', '#2b353f', 0.98, 0.3, '#0b1a2c'],
  [5.2, '#1c2d42', '#a6c2dc', 0.5, '#6c8aaa', '#2c3540', 1.0, 0.35, '#0c1a2e'],
  [5.85, '#4c4f7a', '#ffb27a', 0.42, '#8288b0', '#5a5048', 0.92, 0.9, '#2a3466'],
  [6.45, '#f0a888', '#ffbe85', 0.95, '#efc4a8', '#86765e', 1.04, 0.85, '#7d9cc8'],
  [7.5, '#b9d2e3', '#fff0d6', 1.7, '#d6ecff', '#8c8169', 1.2, 0.4, '#6fa6d6'],
  [12, '#a3cbe6', '#fff6e4', 2.0, '#d9eeff', '#8c8169', 1.28, 0.22, '#5a9bd4'],
  [15.6, '#aacbdf', '#fff0d4', 1.9, '#d9ecff', '#8c8169', 1.22, 0.28, '#5f9bcf'],
  [16.8, '#e2cdb0', '#ffd9a0', 1.8, '#d6dcec', '#86786a', 1.12, 0.44, '#79a2c8'],
  [17.6, '#e9b18c', '#ffb871', 1.55, '#b9b6d8', '#6f6058', 1.02, 0.6, '#8a90b8'],
  [18.15, '#d88a80', '#ff8a5c', 0.95, '#a596bc', '#64575a', 1.02, 0.8, '#6a6aa0'],
  [18.6, '#6d5b8c', '#ff9a6a', 0.48, '#7f80ac', '#3e3a46', 0.92, 0.72, '#33407a'],
  [19.2, '#2b3a5e', '#a2bce0', 0.45, '#6a80aa', '#2a2f3a', 0.95, 0.45, '#13204a'],
  [20, '#1b2c40', '#a6c2dc', 0.5, '#6a8aa8', '#2b353f', 0.98, 0.32, '#0b1a2e'],
  [24, '#1a2b3e', '#a6c2dc', 0.5, '#6a8aa8', '#2b353f', 0.98, 0.3, '#0b1a2c'],
].map(([h, sky, sun, si, hs, hg, hi, haze, zen]) => ({ h, sky: new THREE.Color(sky), sun: new THREE.Color(sun), si, hs: new THREE.Color(hs), hg: new THREE.Color(hg), hi, haze, zen: new THREE.Color(zen) }));

// con el día y la noche apagado en Administración ('juego:diaynoche'), el reloj se queda de día: no avanza y,
// si era de noche, pasa a las 11:00; la tecla T solo adelanta dentro de DAY_FROM a DAY_TO
const DAY_HOUR = 11, DAY_FROM = 7, DAY_TO = 17;

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class DayNight {
  constructor({ scene, sun, hemi, startHour = 16.5 }) {
    this.scene = scene; this.sun = sun; this.hemi = hemi;
    this.hour = startHour;
    this.sky = new THREE.Color();
    this.zenith = new THREE.Color();
    this.haze = 0;
    this.night = 0;
    this.dir = new THREE.Vector3(0.4, 0.8, -0.3); // dirección hacia el sol (o la luna)
    this.apply();
  }

  // adelanta el reloj (botón del reloj o tecla T)
  skip(hours = 1) {
    let h = (this.hour + hours) % 24;
    if (this.frozen && (h < DAY_FROM || h > DAY_TO)) h = DAY_FROM;
    this.hour = h; this.apply();
  }

  // apagado en Administración: siempre de día
  get frozen() { return adminPrefs.isOff('juego:diaynoche'); }

  update(dt) {
    if (this.frozen) { if (this.hour < DAY_FROM || this.hour > DAY_TO) this.hour = DAY_HOUR; }
    else this.hour = (this.hour + dt / SECONDS_PER_HOUR) % 24;
    this.apply();
  }

  get label() {
    const h = Math.floor(this.hour), m = Math.floor((this.hour - h) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  get isDay() { return this.night < 0.5; }

  apply() {
    const t = this.hour;
    let i = 0;
    while (i < KEYS.length - 2 && KEYS[i + 1].h <= t) i++;
    const a = KEYS[i], b = KEYS[i + 1];
    const f = (t - a.h) / (b.h - a.h || 1);
    this.sky.copy(a.sky).lerp(b.sky, f);
    this.zenith.copy(a.zen).lerp(b.zen, f);
    this.haze = a.haze + (b.haze - a.haze) * f;
    this.scene.background.copy(this.sky);
    this.scene.fog.color.copy(this.sky);
    this.sun.color.copy(a.sun).lerp(b.sun, f);
    this.sun.intensity = a.si + (b.si - a.si) * f;
    this.hemi.color.copy(a.hs).lerp(b.hs, f);
    this.hemi.groundColor.copy(a.hg).lerp(b.hg, f);
    this.hemi.intensity = a.hi + (b.hi - a.hi) * f;
    // posición del sol: sale por el este (+x), cruza alto y se pone por el oeste; en diciembre va un poco al sur (+z)
    const day = t >= 6.1 && t <= 18.4;
    let ang;
    if (day) ang = ((t - 6.1) / 12.3) * Math.PI;
    else ang = (((t < 6.1 ? t + 24 : t) - 18.4) / 11.7) * Math.PI; // la luna hace el mismo arco
    const elev = Math.max(0.28, Math.sin(ang)); // nunca rasante: las sombras serían eternas
    this.dir.set(Math.cos(ang), elev * 1.6, 0.35).normalize();
    // factor de noche: los faroles se encienden poco antes de que se ponga el sol
    this.night = 1 - smooth(5.7, 6.6, t) + smooth(17.9, 18.8, t);
    this.night = Math.max(0, Math.min(1, this.night));
    setNight(this.night);
  }
}
