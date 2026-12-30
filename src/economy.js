// Dinero, combustible y precios del juego. El personaje empieza la partida con $5 (se guarda en save.js):
// gana plata con los trabajos (jobs.js) y la gasta en las gasolineras (fuel.js) en gasolina o carga,
// en arreglar el carro o en cambiarle el color. Los precios son de juego, no los oficiales.

export const START_MONEY = 5;
export const PRICE = {
  extra: 2.75, // $ por galón
  diesel: 2.8,
  kwh: 0.2, // $ por kWh en un cargador rápido
  paint: 20, // pintura completa
};

// Tanque (galones o kWh) y consumo por kilómetro, según el vehículo. El consumo está comprimido para
// el juego: un tanque lleno alcanza para unos 25 a 60 km de recorrido.
export function fuelSpec(v) {
  const t = v.t || {}, m = t.model;
  if (v.fire) return { ev: false, diesel: true, cap: 60, perKm: 1.0 };
  if (v.amb) return { ev: false, diesel: true, cap: 20, perKm: 0.5 };
  if (t.ev) {
    // los Deepal S05 (el del personaje y los de la calle) traen una batería de 56 kWh
    const cap = m && /deepal/i.test(m.name) ? 56 : m && m.L > 4.6 ? 70 : 45;
    return { ev: true, diesel: false, cap, perKm: cap / 22 };
  }
  if (m && t.big) return { ev: false, diesel: true, cap: 30, perKm: 1.1 }; // los camiones viejos (Ford F-600 y chiva)
  const sil = m ? m.sil : t.mass > 1.3 ? 'p' : 's';
  const cap = { h: 10, s: 12, f: 13, u: 14, x: 18, p: 18 }[sil] || (t.L > 8 ? 40 : 12);
  const diesel = !!(m && m.diesel);
  return { ev: false, diesel, cap, perKm: cap / ({ h: 32, s: 30, f: 28, u: 27, x: 24, p: 25 }[sil] || 28) };
}

// cuánto cuesta una unidad (galón o kWh) para este carro
export const unitPrice = (spec) => (spec.ev ? PRICE.kwh : spec.diesel ? PRICE.diesel : PRICE.extra);

// llenar el tanque: con poca plata, se carga lo que alcanza
export function fillQuote(v, money) {
  const spec = fuelSpec(v);
  const need = Math.max(0, 1 - (v.fuel ?? 1)) * spec.cap; // galones o kWh que faltan
  const full = round2(need * unitPrice(spec));
  if (full < 0.01) return { spec, need: 0, cost: 0, units: 0, full: 0, partial: false };
  const cost = Math.min(full, Math.floor(money * 100) / 100);
  return { spec, need, full, cost, units: cost / unitPrice(spec), partial: cost < full };
}

// arreglo: según qué tan golpeado está; quemado no tiene arreglo
export function repairQuote(v) {
  // ojo: en los camiones de bomberos v.fire es true (fire.js); en llamas es un objeto (damage.js)
  if (v.burnt || (v.fire && typeof v.fire === 'object')) return { ok: false, cost: 0, why: v.burnt ? 'quedó calcinado' : 'se está quemando' };
  const d = v.damage || 0;
  if (d < 0.02 && !v.lightsOut && !v.dead) return { ok: false, cost: 0, why: 'está sano' };
  const big = (v.t && v.t.mass) || 1;
  return { ok: true, cost: Math.round((12 + d * 160 + (v.dead ? 40 : 0)) * Math.min(1.8, Math.max(0.9, big))) };
}

// solo los carros de modelo y de color propio se pintan (no taxis, policías ni emergencias)
export function canPaint(v) {
  const t = v.t || {};
  if (!t.model || t.taxi || t.livery || t.sinPintar || v.fire || v.amb) return false;
  return true;
}

export const PAINTS = [
  ['Rojo', '#b3261e'], ['Negro', '#1b1d22'], ['Blanco', '#f1f1ec'], ['Azul', '#1f4fa3'],
  ['Plateado', '#c5cacf'], ['Verde', '#2f7d4f'], ['Vino', '#6d1f2f'],
];

export const round2 = (n) => Math.round(n * 100) / 100;
export const money$ = (n) => '$' + (Math.round(n * 100) / 100).toLocaleString('es-EC', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// ---------- pagos de los trabajos ----------
// incendio: base por distancia y bono si llegas rápido
export function firePay(distM, timeLeft, timeTotal) {
  const base = 35 + Math.min(35, distM / 40);
  const bonus = Math.max(0, timeLeft / timeTotal) * 20;
  return Math.round(base + bonus);
}
// paciente: base por el recorrido total, menos lo que lo golpeaste en el camino
export function ambPay(distM, timeLeft, timeTotal, bumps) {
  const base = 25 + Math.min(30, distM / 60);
  const bonus = Math.max(0, timeLeft / timeTotal) * 15;
  return Math.max(10, Math.round(base + bonus - bumps * 4));
}
// taxi: banderazo, por kilómetro y propina si llegas a tiempo y sin golpes
export function taxiFare(distM, onTime, bumps) {
  const fare = 3 + (distM / 1000) * 3;
  const tip = onTime && bumps === 0 ? Math.min(5, 1 + fare * 0.15) : 0;
  return { fare: round2(fare), tip: round2(tip) };
}

// ---------- puntos de trabajo (jobspots.json) ----------
// un punto de acera entre minD y maxD del jugador; con fachada si es para un incendio
export function pickSpot(data, x, z, minD, maxD, needFacade = false, rnd = Math.random, ok = null) {
  const S = data.spots;
  for (let tries = 0; tries < 400; tries++) {
    const s = S[Math.floor(rnd() * S.length)];
    if (needFacade && s.length < 6) continue;
    const d = Math.hypot(s[0] - x, s[1] - z);
    if (d < minD || d > maxD) continue;
    if (ok && !ok(s)) continue;
    return spotObj(data, s);
  }
  // sin suerte al azar: el más cercano a la distancia del medio
  let best = null, bd = Infinity;
  const mid = (minD + maxD) / 2;
  for (const s of S) {
    if (needFacade && s.length < 6) continue;
    const e = Math.abs(Math.hypot(s[0] - x, s[1] - z) - mid);
    if (e < bd && (!ok || ok(s))) { bd = e; best = s; }
  }
  return best ? spotObj(data, best) : null;
}
const spotObj = (data, s) => ({ x: s[0], z: s[1], h: s[2] / 100, street: data.names[s[3]] || '', fx: s.length > 5 ? s[4] : null, fz: s.length > 5 ? s[5] : null });

// ---------- billetera ----------
export class Wallet {
  constructor() {
    this.money = START_MONEY;
    this.el = null; this.deltaEl = null; this.t = 0;
    this.onChange = null; // la partida se guarda al ganar o gastar (save.js)
  }
  bind() {
    this.el = document.getElementById('money');
    this.deltaEl = document.getElementById('money-delta');
    this.paint();
  }
  paint() { if (this.el) this.el.textContent = money$(this.money); }
  add(n) { this.money = round2(this.money + n); this.show(n); }
  spend(n) {
    if (n > this.money + 1e-6) return false;
    this.money = round2(Math.max(0, this.money - n));
    this.show(-n);
    return true;
  }
  show(n) {
    this.paint();
    if (this.onChange) this.onChange(n);
    if (!this.deltaEl) return;
    this.deltaEl.textContent = (n >= 0 ? '+' : '−') + money$(Math.abs(n));
    this.deltaEl.className = n >= 0 ? 'up show' : 'down show';
    clearTimeout(this.t);
    this.t = setTimeout(() => { if (this.deltaEl) this.deltaEl.classList.remove('show'); }, 2200);
  }
}
