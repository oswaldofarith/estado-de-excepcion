// Ciclo de día y noche. Guayaquil está casi en la línea ecuatorial: amanece cerca de las 6:10,
// anochece cerca de las 18:20 y el sol pasa casi por encima de la cabeza al mediodía.
import * as THREE from 'three';
import { setNight } from './fx.js';

// una hora del juego dura 30 segundos: el día completo toma 12 minutos
export const SECONDS_PER_HOUR = 30;

// [hora, cielo/neblina, color del sol, intensidad del sol, cielo del hemisferio, suelo, intensidad hemisferio]
const KEYS = [
  [0, '#0d1a33', '#8fa6e6', 0.32, '#3f5585', '#1b1c26', 0.62],
  [5.2, '#0f1d3a', '#8fa6e6', 0.3, '#3f5585', '#1b1c26', 0.62],
  [5.9, '#5a5f86', '#ffb27a', 0.45, '#8a8fb5', '#4a4038', 0.8],
  [6.5, '#f0b88f', '#ffc58a', 1.0, '#e8c9b0', '#7e6f58', 1.0],
  [7.6, '#a9cbe3', '#fff0d6', 1.7, '#d6ecff', '#8c8169', 1.2],
  [12, '#9cc8e6', '#fff6e4', 2.0, '#d6ecff', '#8c8169', 1.28],
  [16.6, '#a2c6df', '#ffeccd', 1.8, '#d6ecff', '#8c8169', 1.2],
  [17.7, '#f2b27c', '#ffb36b', 1.25, '#f0cfae', '#7a6550', 1.05],
  [18.35, '#b5677a', '#ff8c5a', 0.6, '#a27f9a', '#4f4040', 0.85],
  [18.9, '#2d3560', '#8fa6e6', 0.3, '#56628f', '#25232c', 0.68],
  [19.6, '#0f1d3a', '#8fa6e6', 0.32, '#3f5585', '#1b1c26', 0.62],
  [24, '#0d1a33', '#8fa6e6', 0.32, '#3f5585', '#1b1c26', 0.62],
].map(([h, sky, sun, si, hs, hg, hi]) => ({ h, sky: new THREE.Color(sky), sun: new THREE.Color(sun), si, hs: new THREE.Color(hs), hg: new THREE.Color(hg), hi }));

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class DayNight {
  constructor({ scene, sun, hemi, startHour = 16.5 }) {
    this.scene = scene; this.sun = sun; this.hemi = hemi;
    this.hour = startHour;
    this.sky = new THREE.Color();
    this.night = 0;
    this.dir = new THREE.Vector3(0.4, 0.8, -0.3); // dirección hacia el sol (o la luna)
    this.apply();
  }

  // adelanta el reloj (botón del reloj o tecla T)
  skip(hours = 1) { this.hour = (this.hour + hours) % 24; this.apply(); }

  update(dt) {
    this.hour = (this.hour + dt / SECONDS_PER_HOUR) % 24;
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
