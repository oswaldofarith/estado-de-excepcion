// Los choques entre vehículos según lo que pesa cada uno.
//
// El peso es el de verdad, cargado y con su gente (fichas.js): una chiva pesa unas 38 veces lo que una moto. En un choque
// los dos se empujan con la misma fuerza, pero el liviano cambia mucho más de velocidad: eso es lo que se siente adentro y
// lo que daña. Por eso cada golpe tiene dos medidas:
//   · choque: qué tan rápido se encontraron. Es la misma para los dos (el ruido, la policía).
//   · impact: lo que sintió este. Entre dos del mismo peso es igual al choque; el pesado siente menos y el liviano más.
// Contra una pared son lo mismo. Lo usan manejo.js (el del jugador), traffic.js (los demás) y vuelo.js.
import { fichaDe } from './fichas.js';

const cla = (v, a, b) => Math.max(a, Math.min(b, v));

export const pesoDe = (v) => fichaDe(v.type, v.t).masa; // kg
// qué parte del empujón le toca a uno de `yo` kilos contra otro de `otro` kilos: entre iguales, la mitad
export const parteDe = (yo, otro) => otro / (yo + otro);
// cuánto siente de lo que fue el choque: 0 contra algo que no pesa nada, 1 entre iguales, 1,25 contra algo enorme
export const siente = (parte) => (parte < 0.5 ? parte * 2 : 0.75 + parte / 2);

// Una moto o una mototaxi no tiene carrocería que la proteja: contra algo mucho más pesado queda destrozada.
export const esLigera = (v) => v.t.group === 'moto' || v.t.group === 'mototaxi' || !!v.t.moto || pesoDe(v) < 700;
// 0 contra algo de hasta el doble de su peso; con un carro, un tercio; con una chiva o un bus, 1
export const aplasta = (v, otro) => (esLigera(v) ? cla(Math.log2(otro / pesoDe(v) / 2) / 4, 0, 1) : 0);

// anota en `a` el choque contra `b` (n: hacia dónde empujó a `a`); masaB: si no es la de siempre (el bus parado en el andén)
export function golpea(a, b, choque, x, z, nx, nz, masaB = pesoDe(b)) {
  const parte = parteDe(pesoDe(a), masaB), dv = choque * parte;
  a.bump(choque * siente(parte), x, z, nx, nz, choque, aplasta(a, masaB));
  if (dv > 3 && !(a.tumbo && a.tumbo.dv >= dv)) a.tumbo = { dv, nx, nz, o: b }; // ¿lo tumbó? (vuelo.js)
}
