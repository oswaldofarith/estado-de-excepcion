// El motor y el pito del vehículo que se está viendo en el panel de administración, con los mismos sonidos que tiene en el
// juego (audio.js): parado en ralentí al escogerlo, acelerando mientras se mantiene ↑ o «Acelerar», y otra vez en ralentí al soltar.
// Es un sonido aparte del de la partida, que mientras tanto queda en pausa: aquí no hay calle, lluvia, llantas ni radio.
import { CityAudio } from './audio.js';
import { CAR_TYPES } from './actors.js';
import { fichaDe, empuje } from './fichas.js';

const CLAVE = 'gye-admin-sonido', RALENTI = 0.14;
// un carro parado casi no suena entre todo lo del juego; aquí está solo y se lo oye de cerca
class Vitrina extends CityAudio {
  busGain(k) { return super.busGain(k) * (k === 'general' ? 2 : 1); }
  start() {
    const nuevo = !this.ctx;
    super.start();
    if (!nuevo || !this.ctx) return;
    // un motor en ralentí es casi todo grave, y el parlante de un teléfono no da graves: se le suben los armónicos de encima,
    // que en el juego los ponen las llantas, el viento y la calle
    const f = (this.claro = this.ctx.createBiquadFilter()); f.type = 'highshelf'; f.frequency.value = 150; f.gain.value = 20;
    f.connect(this.fx);
    for (const n of [this.eng, this.boxer, this.rough.g]) { n.disconnect(); n.connect(f); }
  }
}

export class Motor {
  constructor(delJuego) {
    this.delJuego = delJuego; // el sonido de la partida (función)
    this.a = null; // el de aquí: nace con el primer toque o tecla, porque antes los navegadores no dejan sonar nada
    this.tipo = null; this.v = null; this.espera = 0;
    this.pisa = false; this.pito = false;
    let g = null; try { g = localStorage.getItem(CLAVE); } catch { /* sin almacenamiento */ }
    const j = delJuego && delJuego();
    this.callado = g ? g === 'off' : !!(j && j.muted);
  }

  get suena() { return !!(this.a && this.a.ctx && this.a.ctx.state === 'running' && !this.callado); }

  // dentro de un toque, un clic o una tecla
  despierta() {
    if (this.a && this.a.ctx && this.a.ctx.state === 'running') return;
    if (!this.a) {
      const a = (this.a = new Vitrina()), j = this.delJuego && this.delJuego();
      if (j) a.vol = { ...j.vol }; // el volumen de los carros, el mismo de Opciones
      a.muted = this.callado; a.lastVeh = null;
    }
    this.a.start();
  }
  calla(m) {
    this.callado = m;
    try { localStorage.setItem(CLAVE, m ? 'off' : 'on'); } catch { /* sin almacenamiento */ }
    const a = this.a;
    if (a) { a.muted = m; if (a.ctx) a.master.gain.setTargetAtTime(m ? 0 : a.busGain('general'), a.ctx.currentTime, 0.03); }
  }
  suelta() { this.pisa = this.pito = false; }

  // cada cuadro del visor; tipo: el vehículo a la vista (null: ninguno, o hay otra ventana encima)
  tick(dt, tipo) {
    const j = this.delJuego && this.delJuego();
    if (j && j.ctx && j.ctx.state === 'running') j.ctx.suspend(); // la partida sigue en pausa (al volver a la pestaña se despierta sola)
    if (tipo !== this.tipo) { this.tipo = tipo; this.v = null; this.espera = 0.2; } // el anterior se corta ya; al pasar rápido por la lista no arrancan todos
    if (!tipo) this.suelta();
    if (tipo && !this.v && (this.espera -= dt) <= 0) {
      const t = CAR_TYPES[tipo];
      if (t) this.v = { t, type: tipo, driver: 'player', absSpeed: 0, throttle: 0, damage: 0 };
    }
    const v = this.v, a = this.a;
    if (v) {
      const fi = fichaDe(v.type, v.t), M = fi.max; // con su ficha, como al manejarlo
      if (this.pisa) { v.throttle = 1; v.rpm = undefined; v.absSpeed = Math.min(M * 0.97, v.absSpeed + empuje(fi, v.absSpeed) * dt); } // sube de cambios como al salir en el juego
      else {
        const k = Math.exp(-dt * 2.6);
        v.throttle = 0; v.absSpeed = v.absSpeed < 0.05 ? 0 : v.absSpeed * k;
        v.rpm = RALENTI + ((v.rpm ?? (a && a.rpm) ?? RALENTI) - RALENTI) * k; // las vueltas caen parejo hasta el ralentí
      }
    }
    if (!a || !a.ctx) return;
    a.hornOn = this.pito && !!tipo;
    a.update(dt, { vehicle: v, soloMotor: true, night: 0 });
    // subido de vueltas ya trae sus agudos: ahí se le suben menos
    if (v && a.claro) a.claro.gain.setTargetAtTime(20 - 10 * Math.min(1, Math.max(0, ((a.rpm ?? RALENTI) - RALENTI) / 0.3)), a.ctx.currentTime, 0.08);
  }

  // al cerrar el panel o salir a probar
  apaga() {
    this.suelta(); this.tipo = this.v = null;
    const a = this.a; this.a = null;
    if (a && a.ctx) { const c = a.ctx; a.ctx = null; c.close(); }
  }
}
