// La gente de relleno: los de la fila del Registro Civil o del consulado, quienes esperan en un andén, los marineros en formación, los que
// pasean por la feria… Antes eran muñecos de cajas dentro del decorado; ahora el decorado solo anota dónde va cada uno (persona()) y, al
// acercarse, ahí se para una persona de la multitud (crowd.js) con cuerpo 3D (peatones3d.js), como las que caminan por la vereda.
import { randomLook, kindWeights } from './crowd.js';
import { gente } from './gente.js';
import { vida, muerta, viva, Celdas, azar, huella } from './vida.js';

const TODOS = new Celdas(48);
export const gentesFijas = () => TODOS;

// b: el decorado al que pertenece · (x, y, z): donde pisa, en el mundo · a: hacia dónde mira
// o: { nino, fijo: { shirt, pants } (uniforme), act ('look', 'talk'…), firme (no se mueve de su sitio ni hace gestos) }
export function persona(b, x, y, z, a, o = {}) {
  const v = b ? vida(b) : null;
  let ya = null;
  TODOS.cerca(x, z, 0.3, (s) => { if (Math.hypot(s.x - x, s.z - z) < 0.25 && Math.abs(s.y - y) < 1) ya = s; });
  if (ya) { ya.vida = v; return ya; } // el mismo decorado, armado otra vez
  return TODOS.pon({ x, y, z, a, o, vida: v, h: null, look: null, hasta: 0, id: huella(x, z), p: null });
}

function aspecto(s) {
  const R = azar(s.id), o = s.o;
  for (let k = 0; k < 9; k++) R();
  let kind = 'kid';
  if (!o.nino) {
    const w = kindWeights().filter(([k, v]) => k !== 'kid' && v > 0);
    let r = R() * w.reduce((t, q) => t + q[1], 0);
    kind = o.fijo ? 'man' : 'woman';
    if (!o.fijo) for (const [k, v] of w) if ((r -= v) < 0) { kind = k; break; }
  }
  const L = randomLook(R, { kind });
  if (o.fijo) { L.fixed = o.fijo; L.acc = null; L.belly = Math.min(L.belly | 0, 2); L.beard = false; }
  if (o.firme) L.idles = ['rest'];
  return L;
}

export class GenteFija {
  constructor(T, { lowSpec = false } = {}) {
    this.T = T; this.low = lowSpec;
    this.cap = lowSpec ? 34 : 84; this.R = lowSpec ? 85 : 135;
    this.on = []; this.t = 0; this.n = 0; this.reloj = 0;
  }
  stats(x, z) { let cerca = 0, vivas = 0; TODOS.cerca(x, z, 200, (s) => { cerca++; if (viva(s.vida)) vivas++; }); return { todas: TODOS.n, cerca, vivas, on: this.on.length, cupo: this.cap, lleno: !!this.T.crowd.full, escala: this.T.scale }; }
  quita(s) { if (s.h) { this.T.crowd.remove(s.h); s.h = null; } s.p = null; }
  vacia() { for (const s of this.on) this.quita(s); this.on = []; } // sin personas en la calle (traffic.js ponSinGente)
  escoge(px, pz) {
    const R = this.R, l = [], muertas = [];
    TODOS.cerca(px, pz, R + 25, (s) => {
      if (muerta(s.vida)) { muertas.push(s); return; }
      if (!viva(s.vida) || s.hasta > this.reloj) return;
      const d = Math.hypot(s.x - px, s.z - pz) - (s.h ? 15 : 0);
      if (d < R) l.push([d, s]);
    });
    for (const s of muertas) { this.quita(s); TODOS.quita(s); }
    l.sort((a, b) => a[0] - b[0]);
    l.length = Math.min(l.length, Math.max(8, Math.round(this.cap * (this.T.scale ?? 1))));
    const van = new Set(l.map((q) => q[1]));
    this.on = this.on.filter((s) => { if (s.h && (van.has(s) || s.p.down > 0) && !muerta(s.vida)) return true; this.quita(s); return false; });
    for (const [, s] of l) {
      if (s.h) continue;
      if (this.T.crowd.full) break;
      const L = s.look || (s.look = aspecto(s)), h = this.T.crowd.add(L);
      if (!h) break;
      s.h = h; h.act = s.o.act || null;
      s.p = { h, pos: { x: s.x, z: s.z }, heading: s.a, down: 0 }; s.nuevo = true;
      this.on.push(s);
    }
  }
  update(dt, px, pz) {
    const T = this.T, cr = T.crowd;
    this.reloj += dt; this.n++;
    if ((this.t -= dt) <= 0) { this.t = 0.5; this.escoge(px, pz); }
    const k = gente.k;
    for (let i = this.on.length - 1; i >= 0; i--) {
      const s = this.on[i], p = s.p;
      if (p.down > 0) { // lo atropellaron: se levanta y se va caminando; su puesto queda libre un rato
        p.down -= dt;
        cr.pose(s.h, p.pos.x, s.y, p.pos.z, p.heading, 0, 0, 1);
        if (p.down <= 0) {
          this.on.splice(i, 1); s.hasta = this.reloj + 120; s.look = null;
          s.h.act = null; if (!T.adoptPed || !T.adoptPed({ h: s.h, pos: p.pos, heading: p.heading, speed: 1.4 })) cr.remove(s.h);
          s.h = null; s.p = null;
        }
        continue;
      }
      const d = Math.hypot(s.x - px, s.z - pz);
      if (d < 60 && s.y < 1 && T.hitBy && T.hitBy(p)) continue;
      // de lejos no hace falta mover cada cuadro a quien está parado
      const cada = d < 25 * Math.max(1, k * 1.2) ? 1 : d < 55 ? 3 : 8;
      if (!s.nuevo && (this.n + i) % cada) continue;
      s.nuevo = false;
      cr.pose(s.h, s.x, s.y, s.z, s.a);
    }
  }
}
