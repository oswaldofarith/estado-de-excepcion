// Vida de barrio: tiendas con rótulos pintados a mano, grafitis y avisos pintados en las paredes,
// postes de cemento con cables enredados y vendedores ambulantes (carretillas de frutas, helados,
// comida y raspados, el que vende agua con su cooler y los puestos con sombrilla).
// Todo es arte propio y los nombres de las tiendas son inventados (sin marcas reales).
//
// Dónde: sobre todo en los barrios populares y de casas (Guasmo, Cristo del Consuelo, Floresta,
// Sauces, Alborada, el centro), poco en las urbanizaciones caras y casi nada en las zonas de torres.
//
// Costo: por chunk, una malla para rótulos y grafitis (un atlas de 1024², dibujado al arrancar) y una
// de cables (líneas); postes, utilería y carretillas fijas van en la malla plana del chunk. Los
// vendedores son instancias: una malla por tipo para toda la ciudad (seis llamadas de dibujo).
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { zoneOf } from './facades.js';
import { makeSoterrado } from './soterrado.js';
import { enCerrada, enUrbAurora } from './cerradas.js';
import { tallAllowed } from './skyline.js';
import { nearestEdge, distToEdge, edgesNear, randomEdgeAround } from './graph.js';
import { heightAt } from './terrain.js';
import { pisoGente } from './suelo.js';
import { NIGHT } from './fx.js';
import { footScaled, footDepth, gente, LOW } from './gente.js';
import { Crowd, randomLook, stepWalk } from './crowd.js';
import { vendedora } from './ropa.js';

export const hash = (x, z, k = 0) => Math.abs(Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453) % 1;
export function rng(seed) { let k = Math.floor(seed * 2147483646) + 1; return () => ((k = (k * 16807) % 2147483647) / 2147483647); }

// ---------------- cuánto barrio hay en cada lugar ----------------
const UPSCALE = /Urdesa|Kennedy|Ceibos|Puerto Azul|Ciudad del Río|Puerto Santa Ana|Santa Cecilia|Los Olivos|Belo Horizonte|Bosques|Entre Ríos|Puntilla|Castellana|Samborond|Villa Club|La Joya|Mocolí|Laguna|Lago|Torres del Salado|Colinas de los Ceibos/i;
// 0 = nada, 1 = barrio popular. `vend`: lo mismo para los vendedores (el centro está lleno de ellos)
// En Samborondón no hay vendedores ambulantes: de La Puntilla y la vía a Samborondón a Ciudad Celeste, Nuevo
// Samborondón, la vía a Salitre y el norte hasta el PAN (la orilla este del Daule, al norte de Durán)
export const sinVendedores = (x, z, sector = null) => (x > 900 && z > -19300 && (z < (x < 3600 ? -3300 : -5600))) || (!!sector && /Samborond|Puntilla|Celeste/i.test(sector));
export function barrioLevel(sector, x, z) {
  const zone = zoneOf(sector);
  const up = sector && UPSCALE.test(sector);
  let k = zone === 'popular' ? 1 : zone === 'centro' ? 0.65 : zone === 'norte' ? (up ? 0.12 : 0.6) : (up ? 0.12 : 0.42);
  let v = zone === 'popular' || zone === 'centro' ? 1 : zone === 'norte' ? (up ? 0.15 : 0.6) : (up ? 0.15 : 0.45);
  if (tallAllowed(x, z, sector)) { k *= zone === 'centro' ? 0.6 : 0.3; v *= 0.6; }
  // ni en las urbanizaciones de La Aurora (La Rioja, Villa Italia, La Joya, Villa Club)
  if (sinVendedores(x, z, sector) || enUrbAurora(x, z)) v = 0;
  return { k, v };
}

// ---------------- atlas: rótulos (arriba) y grafitis (abajo) ----------------
const A = 1024, SW = 256, SH = 64, GW = 256, GH = 128, GY = 512;
// [nombre, debajo, fondo, letras, contorno, dibujo, letra, comida]
const SIGNS = [
  ['Tienda Doña Mary', 'Víveres · Colas heladas', '#f6d743', '#c0392b', '#1d1d1d', 'bottle', 'brush'],
  ['Víveres San Judas', 'Arroz · Azúcar · Aceite', '#ffffff', '#1e4fa3', '#e63946', 'sack', 'block'],
  ['Despensa La Bendición', 'Abierto todos los días', '#5bc0eb', '#ffffff', '#123c69', 'bottle', 'serif'],
  ['Bazar Rosita', 'Útiles · Copias · Regalos', '#f7b2bd', '#7b1e3a', '#ffffff', 'pencil', 'brush'],
  ['Tienda Mi Vecino', 'Recargas · Hielo · Colas', '#e63946', '#ffe066', '#1d1d1d', 'bottle', 'block'],
  ['Frutería Don Lucho', 'Frutas y verduras', '#8cc66a', '#ffffff', '#1f5130', 'fruit', 'brush'],
  ['Comedor Doña Carmita', 'Almuerzos · Meriendas', '#fdf6e3', '#b5332e', '#2b2b2b', 'pot', 'serif', 1],
  ['Encebollados El Pana', 'Desde las 6 de la mañana', '#ffd23f', '#0d47a1', '#ffffff', 'fish', 'block', 1],
  ['Cyber Los Primos', 'Internet · Impresiones', '#2b2d42', '#5bf0c2', '#000000', 'screen', 'block'],
  ['Peluquería Yessenia', 'Cortes · Tintes · Uñas', '#e84a8a', '#ffffff', '#5a1036', 'scissors', 'brush'],
  ['Vulcanizadora El Rápido', 'Llantas las 24 horas', '#f4d35e', '#1d1d1d', '#e63946', 'tire', 'block'],
  ['Ferretería San Pedro', 'Pintura · Clavos · Tubos', '#ff9f1c', '#1d1d1d', '#ffffff', 'wrench', 'block'],
  ['Panadería La Espiga', 'Pan caliente mañana y tarde', '#f3e1b6', '#7a4419', '#ffffff', 'bread', 'serif'],
  ['Picantería La Costeñita', 'Ceviche · Cangrejo', '#ffffff', '#d62828', '#003049', 'crab', 'brush', 1],
  ['Bolones Mi Tía', 'Con queso o chicharrón', '#3bb273', '#fff3b0', '#1d1d1d', 'pot', 'brush', 1],
  ['Cevichería El Manaba', 'Camarón · Concha · Pescado', '#1e88e5', '#ffffff', '#0b2545', 'fish', 'serif', 1],
  ['Sastrería Don Pepe', 'Bastas · Arreglos', '#efe6d2', '#2b2b2b', '#a67c52', 'scissors', 'serif'],
  ['Tienda La Esquinita', 'Víveres en general', '#ffb870', '#7b2d00', '#ffffff', 'bottle', 'brush'],
  ['Lavandería Burbujas', 'Lavado por libra', '#9fd8ea', '#1d4e89', '#ffffff', 'drop', 'block'],
  ['Taller Hnos. Vera', 'Mecánica y enderezada', '#444b55', '#ffd166', '#000000', 'wrench', 'block'],
  ['Arreglo de Celulares', 'Pantallas · Baterías', '#ffffff', '#6a00f4', '#1d1d1d', 'phone', 'block'],
  ['Tienda El Ahorro', 'Víveres · Lácteos', '#57c4a3', '#ffffff', '#0b3d2e', 'sack', 'brush'],
  ['Comedor El Buen Sabor', 'Seco de pollo · Caldo de bola', '#fff3b0', '#9b2226', '#1d1d1d', 'pot', 'serif', 1],
  ['Papelería Génesis', 'Copias a color', '#b58ad6', '#ffffff', '#2e1065', 'pencil', 'brush'],
  ['Agua Purificada', 'Bidones a domicilio', '#dff3ff', '#1565c0', '#ffffff', 'drop', 'block'],
  ['Cangrejal El Guayaco', 'Cangrejo criollo', '#c1121f', '#fdf0d5', '#1d1d1d', 'crab', 'brush', 1],
  ['Guatita Doña Lola', 'Guatita · Seco de chivo', '#f2a65a', '#3d1f00', '#ffffff', 'pot', 'serif', 1],
  ['Mini Market Jireh', 'Víveres · Embutidos', '#1d3557', '#f1faee', '#e63946', 'bottle', 'block'],
  // avisos cortos pintados en la pared, junto a la puerta
  ['HAY HIELO', '', '#f7f7f2', '#d62828', '', '', 'block', 0, 1],
  ['HAY GAS', '', '#f7f7f2', '#1e4fa3', '', '', 'block', 0, 1],
  ['RECARGAS', '', '#fff3b0', '#d62828', '', '', 'block', 0, 1],
  ['SE COSE ROPA', '', '#f7f7f2', '#2b2b2b', '', '', 'brush', 0, 1],
];
export const N_SIGNS = SIGNS.length;
const SHOP_SIGNS = SIGNS.map((s, i) => (s[8] ? -1 : i)).filter((i) => i >= 0);
const AVISOS = SIGNS.map((s, i) => (s[8] ? i : -1)).filter((i) => i >= 0);
// grafitis: [tipo, ...]; los avisos pintados (notice) van solo en paredes que dan a la calle
const GRAF = [
  { k: 'bubble', t: 'GYE', c: ['#ff4fa3', '#ffd23f'] },
  { k: 'tag', t: 'Kevo', c: ['#111111'] },
  { k: 'notice', t: 'SE PROHÍBE', t2: 'BOTAR BASURA', c: ['#d62828'] },
  { k: 'notice', t: 'NO PARQUEAR', t2: 'GARAJE', c: ['#1d1d1d'] },
  { k: 'notice', t: 'SE VENDE', t2: 'Informes aquí', c: ['#1e4fa3'] },
  { k: 'notice', t: 'SE ARRIENDA', t2: 'Cuarto con baño', c: ['#2b7a3d'] },
  { k: 'bubble', t: 'SUR', c: ['#3bb273', '#f4d35e'] },
  { k: 'mural' },
  { k: 'heart', t: 'Kevin y Dayana', c: ['#e63946'] },
  { k: 'tags', t: ['Zona 8', 'TLK', 'Ñaño', 'R2', 'MDK'], c: ['#111111', '#1e4fa3', '#c1121f'] },
  { k: 'bubble', t: 'PAZ', c: ['#2d7dd2', '#9fd8ea'] },
  { k: 'notice', t: 'Dios es amor', c: ['#1e4fa3'], soft: 1 },
  { k: 'notice', t: 'CUIDADO', t2: 'con el perro', c: ['#d62828'] },
  { k: 'bubble', t: 'PUERTO', c: ['#ff9f1c', '#ffe066'] },
  { k: 'bubble', t: 'ÑAÑOS', c: ['#7768ae', '#5bf0c2'] },
  { k: 'tag', t: 'Toño 2025', c: ['#1e4fa3'] },
];
export const N_GRAF = GRAF.length;
const NOTICES = GRAF.map((g, i) => (g.k === 'notice' ? i : -1)).filter((i) => i >= 0);
const ART = GRAF.map((g, i) => (g.k !== 'notice' ? i : -1)).filter((i) => i >= 0);

export const FONTS = {
  brush: '"Marker Felt", "Chalkboard SE", "Comic Sans MS", "Segoe Print", cursive',
  block: 'Impact, "Arial Black", "Helvetica Neue", Arial, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
};
// letras pintadas a mano: cada una un poco torcida, con su contorno
export function handText(g, text, cx, cy, maxW, size, fg, outline, rnd, font, weight = 'bold') {
  g.font = `${weight} ${size}px ${font}`;
  let w = g.measureText(text).width || size * text.length * 0.6;
  if (w > maxW) { size *= maxW / w; g.font = `${weight} ${size}px ${font}`; w = maxW; }
  g.textBaseline = 'middle';
  g.textAlign = 'left';
  let x = cx - w / 2;
  for (const ch of text) {
    const cw = g.measureText(ch).width || size * 0.6;
    g.save();
    g.translate(x + cw / 2, cy + (rnd() - 0.5) * size * 0.08);
    g.rotate((rnd() - 0.5) * 0.09);
    if (outline) { g.lineJoin = 'round'; g.lineWidth = Math.max(2, size * 0.14); g.strokeStyle = outline; g.strokeText(ch, -cw / 2, 0); }
    g.fillStyle = fg;
    g.fillText(ch, -cw / 2, 0);
    g.restore();
    x += cw;
  }
}
// dibujitos pintados a mano (sin logos)
export function icon(g, kind, x, y, s, rnd) {
  g.save();
  g.translate(x, y);
  g.lineCap = 'round'; g.lineJoin = 'round';
  const c = (col) => { g.fillStyle = col; g.strokeStyle = col; };
  switch (kind) {
    case 'bottle':
      c('#2b1a10'); g.beginPath(); g.moveTo(-s * 0.12, -s * 0.42); g.lineTo(s * 0.12, -s * 0.42); g.lineTo(s * 0.12, -s * 0.2);
      g.quadraticCurveTo(s * 0.26, -s * 0.1, s * 0.24, s * 0.05); g.lineTo(s * 0.24, s * 0.44); g.lineTo(-s * 0.24, s * 0.44); g.lineTo(-s * 0.24, s * 0.05);
      g.quadraticCurveTo(-s * 0.26, -s * 0.1, -s * 0.12, -s * 0.2); g.closePath(); g.fill();
      c('#e63946'); g.fillRect(-s * 0.24, 0, s * 0.48, s * 0.2);
      c('#ffffff'); g.fillRect(-s * 0.1, s * 0.07, s * 0.2, s * 0.05);
      break;
    case 'fish':
      c('#3a86ff'); g.beginPath(); g.ellipse(-s * 0.05, 0, s * 0.33, s * 0.17, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.moveTo(s * 0.22, 0); g.lineTo(s * 0.45, -s * 0.18); g.lineTo(s * 0.45, s * 0.18); g.closePath(); g.fill();
      c('#ffffff'); g.beginPath(); g.arc(-s * 0.24, -s * 0.04, s * 0.04, 0, Math.PI * 2); g.fill();
      break;
    case 'crab':
      c('#e85d04'); g.lineWidth = s * 0.06;
      for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(sx * s * 0.2, s * 0.02 + k * s * 0.07); g.lineTo(sx * s * 0.42, s * 0.12 + k * s * 0.1); g.stroke(); }
      for (const sx of [-1, 1]) { g.beginPath(); g.arc(sx * s * 0.3, -s * 0.26, s * 0.1, 0, Math.PI * 2); g.fill(); }
      g.beginPath(); g.ellipse(0, 0, s * 0.27, s * 0.18, 0, 0, Math.PI * 2); g.fill();
      break;
    case 'bread':
      c('#b5651d'); g.beginPath(); g.ellipse(0, s * 0.05, s * 0.4, s * 0.22, 0, 0, Math.PI * 2); g.fill();
      c('#f3c98b'); g.lineWidth = s * 0.05; for (const o of [-0.18, 0, 0.18]) { g.beginPath(); g.moveTo(s * (o - 0.06), -s * 0.06); g.lineTo(s * (o + 0.06), s * 0.12); g.stroke(); }
      break;
    case 'scissors':
      c('#333333'); g.lineWidth = s * 0.07;
      for (const sx of [-1, 1]) { g.beginPath(); g.arc(sx * s * 0.17, s * 0.27, s * 0.12, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.moveTo(sx * s * 0.12, s * 0.16); g.lineTo(-sx * s * 0.16, -s * 0.42); g.stroke(); }
      break;
    case 'tire':
      c('#1d1d1d'); g.beginPath(); g.arc(0, 0, s * 0.42, 0, Math.PI * 2); g.fill();
      c('#9aa0a6'); g.beginPath(); g.arc(0, 0, s * 0.2, 0, Math.PI * 2); g.fill();
      break;
    case 'wrench':
      c('#5c6770'); g.lineWidth = s * 0.13; g.beginPath(); g.moveTo(-s * 0.3, s * 0.3); g.lineTo(s * 0.2, -s * 0.2); g.stroke();
      g.beginPath(); g.arc(s * 0.25, -s * 0.25, s * 0.15, 0, Math.PI * 2); g.fill();
      break;
    case 'fruit':
      c('#f39c12'); g.beginPath(); g.arc(-s * 0.14, s * 0.1, s * 0.2, 0, Math.PI * 2); g.fill();
      c('#e63946'); g.beginPath(); g.arc(s * 0.18, s * 0.14, s * 0.17, 0, Math.PI * 2); g.fill();
      c('#f4d35e'); g.lineWidth = s * 0.12; g.beginPath(); g.arc(0, -s * 0.05, s * 0.32, Math.PI * 1.1, Math.PI * 1.75); g.stroke();
      c('#2b9348'); g.beginPath(); g.ellipse(-s * 0.06, -s * 0.12, s * 0.1, s * 0.04, -0.6, 0, Math.PI * 2); g.fill();
      break;
    case 'pot':
      c('#5c6770'); g.fillRect(-s * 0.32, -s * 0.05, s * 0.64, s * 0.36); g.fillRect(-s * 0.4, -s * 0.1, s * 0.8, s * 0.07);
      c('#bbbbbb'); g.lineWidth = s * 0.04; for (const o of [-0.12, 0.05, 0.2]) { g.beginPath(); g.moveTo(s * o, -s * 0.18); g.quadraticCurveTo(s * (o + 0.08), -s * 0.3, s * o, -s * 0.42); g.stroke(); }
      break;
    case 'sack':
      c('#d8c39a'); g.beginPath(); g.moveTo(-s * 0.3, s * 0.42); g.lineTo(-s * 0.24, -s * 0.24); g.lineTo(s * 0.24, -s * 0.24); g.lineTo(s * 0.3, s * 0.42); g.closePath(); g.fill();
      c('#1e4fa3'); g.fillRect(-s * 0.2, 0, s * 0.4, s * 0.12);
      break;
    case 'pencil':
      g.rotate(-0.7); c('#f4d35e'); g.fillRect(-s * 0.36, -s * 0.08, s * 0.6, s * 0.16);
      c('#f3c98b'); g.beginPath(); g.moveTo(s * 0.24, -s * 0.08); g.lineTo(s * 0.42, 0); g.lineTo(s * 0.24, s * 0.08); g.fill();
      c('#e84a8a'); g.fillRect(-s * 0.44, -s * 0.08, s * 0.08, s * 0.16);
      break;
    case 'screen':
      c('#5bf0c2'); g.lineWidth = s * 0.06; g.strokeRect(-s * 0.34, -s * 0.3, s * 0.68, s * 0.44); g.fillRect(-s * 0.12, s * 0.2, s * 0.24, s * 0.06);
      break;
    case 'phone':
      c('#1d1d1d'); g.fillRect(-s * 0.18, -s * 0.38, s * 0.36, s * 0.76); c('#9fd8ea'); g.fillRect(-s * 0.13, -s * 0.3, s * 0.26, s * 0.54);
      break;
    case 'drop':
      c('#1e88e5'); g.beginPath(); g.moveTo(0, -s * 0.42); g.quadraticCurveTo(s * 0.34, s * 0.05, 0, s * 0.38); g.quadraticCurveTo(-s * 0.34, s * 0.05, 0, -s * 0.42); g.fill();
      break;
    default: break;
  }
  g.restore();
  void rnd;
}
export function weather(g, x, y, w, h, rnd, n = 26) {
  // pintura gastada: manchas claras y oscuras, chorreados
  for (let k = 0; k < n; k++) {
    g.fillStyle = rnd() < 0.5 ? `rgba(255,255,255,${0.05 + rnd() * 0.08})` : `rgba(40,30,20,${0.04 + rnd() * 0.07})`;
    g.beginPath(); g.ellipse(x + rnd() * w, y + rnd() * h, 2 + rnd() * w * 0.06, 1 + rnd() * h * 0.12, rnd() * 3, 0, Math.PI * 2); g.fill();
  }
  for (let k = 0; k < 4; k++) {
    g.fillStyle = 'rgba(60,40,20,0.08)';
    g.fillRect(x + rnd() * w, y + h * 0.5 + rnd() * h * 0.3, 1.5, h * (0.1 + rnd() * 0.3));
  }
}
function drawSign(g, x, y, w, h, s, rnd) {
  const [title, sub, bg, fg, outline, ic, font, , aviso] = s;
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = bg; g.fillRect(x, y, w, h);
  if (!aviso) {
    const gr = g.createLinearGradient(x, y, x, y + h);
    gr.addColorStop(0, 'rgba(255,255,255,0.10)'); gr.addColorStop(1, 'rgba(0,0,0,0.10)');
    g.fillStyle = gr; g.fillRect(x, y, w, h);
    g.strokeStyle = outline || fg; g.lineWidth = 3; g.strokeRect(x + 3, y + 3, w - 6, h - 6);
  }
  let tx = x + w / 2, tw = w - 14;
  if (ic) { icon(g, ic, x + h * 0.55, y + h * 0.5, h * 0.82, rnd); tx = x + h + (w - h) / 2; tw = w - h - 10; }
  if (aviso) handText(g, title, x + w / 2, y + h * 0.52, w - 12, h * 0.68, fg, '', rnd, FONTS[font]);
  else {
    handText(g, title, tx, y + h * 0.4, tw, h * 0.46, fg, outline, rnd, FONTS[font]);
    g.font = `bold ${Math.round(h * 0.17)}px ${FONTS.block === FONTS[font] ? 'Arial, sans-serif' : FONTS[font]}`;
    g.fillStyle = outline && outline !== '#ffffff' && bg !== '#ffffff' ? fg : (outline || fg);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(sub, tx, y + h * 0.8, tw);
  }
  weather(g, x, y, w, h, rnd);
  g.restore();
}
function bubble(g, text, cx, cy, maxW, size, cols, rnd) {
  g.font = `bold ${size}px ${FONTS.block}`;
  let w = g.measureText(text).width || size * text.length * 0.6;
  if (w > maxW) { size *= maxW / w; g.font = `bold ${size}px ${FONTS.block}`; w = maxW; }
  g.textBaseline = 'middle'; g.textAlign = 'left'; g.lineJoin = 'round';
  let x = cx - w / 2;
  const pos = [];
  for (const ch of text) { const cw = g.measureText(ch).width || size * 0.6; pos.push([ch, x + cw / 2, cy + (rnd() - 0.5) * size * 0.18, (rnd() - 0.5) * 0.3, cw]); x += cw * 0.92; }
  // contorno negro grueso, luego relleno con degradado y brillo
  for (const [ch, px, py, r, cw] of pos) { g.save(); g.translate(px, py); g.rotate(r); g.lineWidth = size * 0.32; g.strokeStyle = '#141414'; g.strokeText(ch, -cw / 2, 0); g.restore(); }
  for (const [ch, px, py, r, cw] of pos) {
    g.save(); g.translate(px, py); g.rotate(r);
    g.lineWidth = size * 0.14; g.strokeStyle = '#ffffff'; g.strokeText(ch, -cw / 2, 0);
    const gr = g.createLinearGradient(0, -size / 2, 0, size / 2);
    gr.addColorStop(0, cols[1] || cols[0]); gr.addColorStop(1, cols[0]);
    g.fillStyle = gr; g.fillText(ch, -cw / 2, 0);
    g.restore();
  }
}
function scribble(g, text, cx, cy, maxW, size, col, rnd) {
  g.save();
  g.font = `italic bold ${size}px ${FONTS.brush}`;
  let w = g.measureText(text).width || size * text.length * 0.55;
  const sx = Math.min(1.4, maxW / w);
  g.translate(cx, cy); g.rotate(-0.12 + rnd() * 0.1); g.scale(sx, 1);
  g.lineWidth = Math.max(2, size * 0.07); g.strokeStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.strokeText(text, 0, 0);
  g.fillStyle = col; g.globalAlpha = 0.35; g.fillText(text, 0, 0); g.globalAlpha = 1;
  // subrayado con flecha, como firman los grafiteros
  g.beginPath(); g.moveTo(-w * 0.45, size * 0.45); g.quadraticCurveTo(0, size * 0.6, w * 0.5, size * 0.38); g.stroke();
  g.restore();
}
function drawGraf(g, x, y, w, h, gf, rnd) {
  g.save();
  g.beginPath(); g.rect(x + 2, y + 2, w - 4, h - 4); g.clip();
  const cx = x + w / 2, cy = y + h / 2;
  switch (gf.k) {
    case 'bubble':
      g.shadowColor = gf.c[0]; g.shadowBlur = 6;
      bubble(g, gf.t, cx, cy, w - 40, h * 0.62, gf.c, rnd);
      g.shadowBlur = 0;
      // salpicones de spray
      for (let k = 0; k < 40; k++) { g.fillStyle = gf.c[k % 2]; g.globalAlpha = 0.5; g.fillRect(x + 10 + rnd() * (w - 20), y + 8 + rnd() * (h - 16), 1.5, 1.5); }
      g.globalAlpha = 1;
      break;
    case 'tag':
      scribble(g, gf.t, cx, cy, w - 30, h * 0.5, gf.c[0], rnd);
      break;
    case 'tags':
      gf.t.forEach((t, k) => scribble(g, t, x + 40 + rnd() * (w - 80), y + 22 + (k / gf.t.length) * (h - 40), 110, 22 + rnd() * 14, gf.c[k % gf.c.length], rnd));
      break;
    case 'notice': {
      // aviso pintado con brocha sobre un recuadro claro (bordes irregulares)
      g.fillStyle = gf.soft ? 'rgba(250,246,235,0.0)' : '#f4f1e6';
      if (!gf.soft) {
        g.beginPath(); g.moveTo(x + 10, y + 12 + rnd() * 4);
        for (let k = 1; k <= 8; k++) g.lineTo(x + 10 + (k / 8) * (w - 20), y + 10 + rnd() * 6);
        for (let k = 8; k >= 0; k--) g.lineTo(x + 10 + (k / 8) * (w - 20), y + h - 12 - rnd() * 6);
        g.closePath(); g.fill();
      }
      const two = !!gf.t2;
      handText(g, gf.t, cx, two ? y + h * 0.38 : cy, w - 36, two ? h * 0.36 : h * 0.42, gf.c[0], '', rnd, gf.soft ? FONTS.brush : FONTS.block);
      if (two) handText(g, gf.t2, cx, y + h * 0.72, w - 44, h * 0.24, gf.c[0], '', rnd, FONTS.brush);
      // chorreados de pintura
      g.fillStyle = gf.c[0]; g.globalAlpha = 0.7;
      for (let k = 0; k < 5; k++) g.fillRect(x + 30 + rnd() * (w - 60), y + h * 0.48, 1.6, 6 + rnd() * 16);
      g.globalAlpha = 1;
      break;
    }
    case 'heart':
      g.strokeStyle = gf.c[0]; g.lineWidth = 6;
      g.beginPath(); g.moveTo(cx, y + h * 0.88);
      g.bezierCurveTo(cx - w * 0.5, y + h * 0.4, cx - w * 0.18, y + 6, cx, y + h * 0.3);
      g.bezierCurveTo(cx + w * 0.18, y + 6, cx + w * 0.5, y + h * 0.4, cx, y + h * 0.88); g.stroke();
      scribble(g, gf.t, cx, cy + 4, w * 0.5, h * 0.2, gf.c[0], rnd);
      break;
    case 'mural': {
      // mural del barrio: atardecer sobre el río con manglar y palmeras
      const gr = g.createLinearGradient(0, y + 6, 0, y + h - 6);
      gr.addColorStop(0, '#ff9f1c'); gr.addColorStop(0.5, '#ff6f91'); gr.addColorStop(0.62, '#3a86ff'); gr.addColorStop(1, '#1d3557');
      g.fillStyle = gr; g.fillRect(x + 6, y + 6, w - 12, h - 12);
      g.fillStyle = '#ffe066'; g.beginPath(); g.arc(cx, y + h * 0.56, h * 0.2, Math.PI, 0); g.fill();
      g.fillStyle = '#1b4332'; g.fillRect(x + 6, y + h * 0.6, w - 12, h * 0.07);
      for (const px of [x + 40, x + w - 50]) {
        g.strokeStyle = '#3d2b1f'; g.lineWidth = 5; g.beginPath(); g.moveTo(px, y + h - 8); g.quadraticCurveTo(px + 8, y + h * 0.5, px + 4, y + h * 0.28); g.stroke();
        g.fillStyle = '#2d6a4f'; for (let k = 0; k < 6; k++) { g.beginPath(); g.ellipse(px + 4 + Math.cos(k) * 14, y + h * 0.28 + Math.sin(k * 2) * 4, 16, 4, k, 0, Math.PI * 2); g.fill(); }
      }
      g.strokeStyle = '#f4f1e6'; g.lineWidth = 4; g.strokeRect(x + 6, y + 6, w - 12, h - 12);
      break;
    }
    default: break;
  }
  g.restore();
}
let ATLAS = null;
export function barrioAtlas() {
  if (ATLAS) return ATLAS;
  const c = document.createElement('canvas');
  c.width = A; c.height = A;
  const g = c.getContext('2d');
  g.clearRect(0, 0, A, A);
  const rnd = rng(0.4242);
  SIGNS.forEach((s, i) => drawSign(g, (i % 4) * SW, Math.floor(i / 4) * SH, SW, SH, s, rnd));
  GRAF.forEach((gf, i) => drawGraf(g, (i % 4) * GW, GY + Math.floor(i / 4) * GH, GW, GH, gf, rnd));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  ATLAS = t;
  return t;
}
const signUV = (i) => { const x = (i % 4) * SW, y = Math.floor(i / 4) * SH; return [(x + 1.5) / A, (x + SW - 1.5) / A, 1 - (y + SH - 1.5) / A, 1 - (y + 1.5) / A]; };
const grafUV = (i) => { const x = (i % 4) * GW, y = GY + Math.floor(i / 4) * GH; return [(x + 2) / A, (x + GW - 2) / A, 1 - (y + GH - 2) / A, 1 - (y + 2) / A]; };

let _decalMat = null;
export function decalMaterial() {
  if (!_decalMat) {
    _decalMat = new THREE.MeshLambertMaterial({
      vertexColors: true, map: barrioAtlas(), alphaTest: 0.4,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    });
  }
  return _decalMat;
}
// rótulos con tubo encima: de noche se iluminan (main.js no hace nada; Barrio.update sube el brillo)
let _litMat = null;
export function litSignMaterial() {
  if (!_litMat) {
    _litMat = new THREE.MeshLambertMaterial({
      vertexColors: true, map: barrioAtlas(), emissive: '#ffffff', emissiveMap: barrioAtlas(), emissiveIntensity: 0,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    });
  }
  return _litMat;
}
const WIRE = new THREE.LineBasicMaterial({ color: '#17181a' });
const _w = new THREE.Color('#ffffff');

// cuadro con textura pegado a una pared: centro (x, y, z), normal hacia afuera (nx, nz)
function decal(b, x, y, z, nx, nz, W, H, uv) {
  const rx = nz, rz = -nx; // derecha de quien mira la pared
  const [u0, u1, v0, v1] = uv;
  const i = b.count;
  b.vert(x - rx * W / 2, y - H / 2, z - rz * W / 2, nx, 0, nz, _w, u0, v0);
  b.vert(x + rx * W / 2, y - H / 2, z + rz * W / 2, nx, 0, nz, _w, u1, v0);
  b.vert(x + rx * W / 2, y + H / 2, z + rz * W / 2, nx, 0, nz, _w, u1, v1);
  b.vert(x - rx * W / 2, y + H / 2, z - rz * W / 2, nx, 0, nz, _w, u0, v1);
  b.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
}

// ---------------- índice de edificios del chunk (¿este punto cae dentro de una casa?) ----------------
function pip(p, x, z) {
  let ins = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) ins = !ins;
  }
  return ins;
}
function buildingIndex(buildings) {
  const CS = 16, cells = new Map(), boxes = [];
  buildings.forEach((b, i) => {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let k = 0; k < b.p.length; k += 2) { x0 = Math.min(x0, b.p[k]); x1 = Math.max(x1, b.p[k]); z0 = Math.min(z0, b.p[k + 1]); z1 = Math.max(z1, b.p[k + 1]); }
    boxes.push([x0, z0, x1, z1]);
    for (let a = Math.floor(x0 / CS); a <= Math.floor(x1 / CS); a++) for (let c = Math.floor(z0 / CS); c <= Math.floor(z1 / CS); c++) {
      const k = a * 100003 + c;
      let l = cells.get(k);
      if (!l) cells.set(k, (l = []));
      l.push(i);
    }
  });
  const inside = (x, z) => {
    const l = cells.get(Math.floor(x / CS) * 100003 + Math.floor(z / CS));
    if (!l) return false;
    for (const i of l) { const bb = boxes[i]; if (x >= bb[0] && x <= bb[2] && z >= bb[1] && z <= bb[3] && pip(buildings[i].p, x, z)) return true; }
    return false;
  };
  // libre en un radio r (centro y cuatro puntos)
  return (x, z, r = 0) => !inside(x, z) && (!r || (!inside(x + r, z) && !inside(x - r, z) && !inside(x, z + r) && !inside(x, z - r)));
}
// ¿cae sobre la calzada de alguna calle?
function onRoad(x, z, pad = 0.3) {
  for (const e of edgesNear(x, z, 14)) {
    if (!e.drive) continue;
    if (distToEdge(e, x, z).d < e.w / 2 + pad) return true;
  }
  return false;
}

// ---------------- tiendas, rótulos y grafitis ----------------
const DRIVE_T = (e) => e.drive && e.t !== 'service';
const TOLDO = ['#d1495b', '#00798c', '#edae49', '#30638e', '#3bb273', '#e86f8c', '#f78154'];
const CRATE = ['#d62828', '#f4d35e', '#1e88e5', '#2b9348', '#ff9f1c'];

// paredes de un edificio con su normal hacia afuera; la que da a la calle primero
function walls(b, road) {
  const p = b.p, n = p.length / 2;
  let area = 0;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; area += p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1]; }
  const sgn = area >= 0 ? 1 : -1;
  const out = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const ax = p[i * 2], az = p[i * 2 + 1], bx = p[j * 2], bz = p[j * 2 + 1];
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
    if (len < 2.4) continue;
    const nx = (sgn * dz) / len, nz = (-sgn * dx) / len;
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    let face = 0, dist = Infinity;
    if (road) {
      const rx = road.x - mx, rz = road.z - mz, rl = Math.hypot(rx, rz) || 1;
      face = (rx * nx + rz * nz) / rl; dist = rl;
    }
    out.push({ ax, az, bx, bz, dx: dx / len, dz: dz / len, len, nx, nz, mx, mz, face, dist });
  }
  return out;
}

function decorateBuildings(gen, env) {
  const { deco, flat, bulbs, hfn, level, q, free, box } = env;
  const stats = { shops: 0, avisos: 0, graf: 0, notices: 0 };
  let nShop = 0, nGraf = 0;
  const capShop = q >= 1 ? 40 : 18, capGraf = q >= 1 ? 60 : 16;
  for (const g of gen) {
    const { b, base, top, cx, cz } = g;
    if (cx < box.x0 || cx >= box.x1 || cz < box.z0 || cz >= box.z1) continue;
    const h = top - base;
    if (h > 12.6 || h < 2.8) continue;
    const L = level(cx, cz).k;
    if (L < 0.05) continue;
    const r1 = hash(cx, cz, 201), r2 = hash(cx, cz, 202);
    // en las urbanizaciones cerradas de Samborondón no hay tiendas de barrio
    const wantShop = !b.s && nShop < capShop && r1 < 0.24 * L && !enCerrada(cx, cz);
    const wantGraf = nGraf < capGraf && r2 < (q >= 1 ? 0.3 : 0.12) * L;
    if (!wantShop && !wantGraf) continue;
    const e = nearestEdge(cx, cz, 40, DRIVE_T);
    let road = null, edge = null;
    if (e) { const qq = distToEdge(e, cx, cz); road = { x: qq.px, z: qq.pz }; edge = e; }
    const ws = walls(b, road);
    if (!ws.length) continue;
    const front = ws.filter((w) => w.face > 0.55 && w.dist < 24 && w.len >= 3).sort((a, c) => c.len * c.face - a.len * a.face)[0];
    const gAt = (x, z) => (hfn ? Math.max(base + 0.4, hfn(x, z)) : base);
    let shopWall = null;
    // --- tienda: rótulo sobre la puerta, a veces un toldo, avisos y cosas en la vereda ---
    if (wantShop && front && free(front.mx + front.nx * 1.2, front.mz + front.nz * 1.2)) {
      shopWall = front;
      nShop++; stats.shops++;
      const w = front, gy = gAt(w.mx, w.mz);
      const rnd = rng(hash(cx, cz, 203));
      const si = SHOP_SIGNS[Math.floor(rnd() * SHOP_SIGNS.length)];
      const W = Math.min(w.len * 0.82, 2.6 + rnd() * 1.8), H = W / 4;
      const along = (rnd() - 0.5) * Math.max(0, w.len - W - 0.4);
      const sx = w.mx + w.dx * along, sz = w.mz + w.dz * along;
      const sy = Math.min(gy + 2.75 + H / 2, top - H / 2 - 0.15);
      const ry = Math.atan2(w.nx, w.nz);
      const painted = rnd() < 0.3; // pintado directo en la pared o tablero colgado
      if (!painted) flat.addGeometry(PRIM.box, M(sx + w.nx * 0.05, sy, sz + w.nz * 0.05, W + 0.12, H + 0.12, 0.08, ry), rnd() < 0.5 ? '#3a3a3a' : '#f2f2ee');
      const lit = q >= 1 && rnd() < 0.55; // con tubo fluorescente: el rótulo se ve de noche
      decal(lit ? env.signs : deco, sx + w.nx * (painted ? 0.03 : 0.1), sy, sz + w.nz * (painted ? 0.03 : 0.1), w.nx, w.nz, W, H, signUV(si));
      if (env.shopsAt) env.shopsAt.push({ x: sx, y: sy, z: sz, nx: w.nx, nz: w.nz, name: SIGNS[si][0] });
      // tubo fluorescente encima (se prende de noche)
      if (lit) bulbs.addGeometry(PRIM.box, M(sx + w.nx * 0.14, sy + H / 2 + 0.12, sz + w.nz * 0.14, W * 0.55, 0.05, 0.05, ry), '#f2f7ff');
      // toldo de lona
      if (rnd() < 0.35 && sy - H / 2 - gy > 2.3) {
        flat.addGeometry(PRIM.box, M(sx + w.nx * 0.62, sy - H / 2 - 0.25, sz + w.nz * 0.62, W * 1.05, 0.05, 1.25, ry, 0.35), TOLDO[Math.floor(rnd() * TOLDO.length)]);
      }
      // aviso corto pintado al lado de la puerta
      if (rnd() < 0.45 && w.len > W * 0.6 + 1.6) {
        const ai = AVISOS[Math.floor(rnd() * AVISOS.length)];
        const side = along > 0 ? -1 : 1, aw = 1.3, ah = 0.33;
        const o = Math.min(w.len / 2 - aw / 2 - 0.1, Math.abs(along) + W / 2 * 0.3 + 0.9) * side;
        decal(deco, w.mx + w.dx * o + w.nx * 0.03, gy + 1.65, w.mz + w.dz * o + w.nz * 0.03, w.nx, w.nz, aw, ah, signUV(ai));
        stats.avisos++;
      }
      // en la vereda: congelador, jabas de colas, tanques de gas o mesa con sillas plásticas
      const food = SIGNS[si][7];
      const spots = q >= 1 ? 2 : 1;
      for (let k = 0; k < spots; k++) {
        const o = (k ? -1 : 1) * (W / 2 + 0.2 + rnd() * 0.6);
        const px = w.mx + w.dx * (along + o) + w.nx * 0.55, pz = w.mz + w.dz * (along + o) + w.nz * 0.55;
        if (Math.abs(along + o) > w.len / 2 + 0.3 || !free(px, pz) || onRoad(px, pz, 0.4)) continue;
        if (edge && distToEdge(edge, px, pz).d < edge.w / 2 + 0.5) continue;
        const py = gAt(px, pz) + 0.17;
        const pick = rnd();
        if (food && pick < 0.6) {
          // mesa y dos sillas plásticas
          flat.addGeometry(PRIM.box, M(px + w.nx * 0.3, py + 0.72, pz + w.nz * 0.3, 0.85, 0.05, 0.85, ry), '#f4f4f0');
          flat.addGeometry(PRIM.box, M(px + w.nx * 0.3, py + 0.36, pz + w.nz * 0.3, 0.08, 0.72, 0.08, ry), '#dcdcd6');
          for (const s of [-1, 1]) {
            const cx2 = px + w.nx * 0.3 + w.dx * s * 0.7, cz2 = pz + w.nz * 0.3 + w.dz * s * 0.7;
            flat.addGeometry(PRIM.box, M(cx2, py + 0.43, cz2, 0.45, 0.06, 0.45, ry), '#e63946');
            flat.addGeometry(PRIM.box, M(cx2 + w.dx * s * 0.22, py + 0.68, cz2 + w.dz * s * 0.22, 0.06, 0.5, 0.45, ry + Math.PI / 2), '#e63946');
            flat.addGeometry(PRIM.box, M(cx2, py + 0.2, cz2, 0.38, 0.4, 0.38, ry), '#c92f3b');
          }
        } else if (pick < 0.4) {
          // congelador horizontal blanco
          flat.addGeometry(PRIM.box, M(px, py + 0.43, pz, 1.15, 0.86, 0.66, ry + Math.PI / 2), '#f2f4f5');
          flat.addGeometry(PRIM.box, M(px, py + 0.89, pz, 1.17, 0.06, 0.68, ry + Math.PI / 2), '#2d7dd2');
        } else if (pick < 0.7) {
          // jabas de colas apiladas
          const n = 2 + Math.floor(rnd() * 3);
          for (let j = 0; j < n; j++) flat.addGeometry(PRIM.box, M(px, py + 0.16 + j * 0.31, pz, 0.48, 0.3, 0.36, ry + (rnd() - 0.5) * 0.3), CRATE[Math.floor(rnd() * CRATE.length)]);
        } else {
          // tanques de gas amarillos
          for (let j = 0; j < 3; j++) flat.addGeometry(PRIM.cyl8, M(px + w.dx * (j - 1) * 0.36, py + 0.33, pz + w.dz * (j - 1) * 0.36, 0.32, 0.66, 0.32), j === 1 ? '#e0b000' : '#f2c300');
        }
      }
    }
    // --- grafiti o aviso pintado en una pared que se vea ---
    if (wantGraf) {
      const rnd = rng(hash(cx, cz, 204));
      const cands = ws.filter((w) => w !== shopWall && w.len >= 3.2 && free(w.mx + w.nx * 1.3, w.mz + w.nz * 1.3));
      if (!cands.length) continue;
      cands.sort((a, c) => c.face - a.face);
      const w = rnd() < 0.7 ? cands[0] : cands[Math.floor(rnd() * cands.length)];
      const gy = gAt(w.mx, w.mz);
      const isNotice = w.face > 0.5 && rnd() < 0.35;
      const gi = isNotice ? NOTICES[Math.floor(rnd() * NOTICES.length)] : ART[Math.floor(rnd() * ART.length)];
      let W = Math.min(w.len - 0.6, isNotice ? 1.8 + rnd() * 0.8 : 2.4 + rnd() * 2.6), H = W / 2;
      const maxH = Math.min(2.1, top - gy - 0.5);
      if (maxH < 0.7) continue;
      if (H > maxH) { H = maxH; W = H * 2; }
      const along = (rnd() - 0.5) * Math.max(0, w.len - W - 0.3);
      const y = gy + (isNotice ? 1.2 + H / 2 : 0.3 + H / 2 + rnd() * 0.25);
      decal(deco, w.mx + w.dx * along + w.nx * 0.03, y, w.mz + w.dz * along + w.nz * 0.03, w.nx, w.nz, W, H, grafUV(gi));
      nGraf++;
      if (isNotice) stats.notices++; else stats.graf++;
    }
  }
  return stats;
}

// ---------------- postes de cemento y cables ----------------
const POLE_T = new Set(['residential', 'unclassified', 'living_street', 'tertiary', 'secondary', 'tertiary_link', 'secondary_link', 'road']);
const POLE_GEO = new THREE.CylinderGeometry(0.11, 0.17, 1, 6);
const POLE_COL = '#b9b5ab', ARM_COL = '#a9a59b';
function wire(lines, ax, ay, az, bx, by, bz, sag, seg, jx = 0, jz = 0) {
  let px = ax, py = ay, pz = az;
  for (let k = 1; k <= seg; k++) {
    const t = k / seg, s = Math.sin(Math.PI * t);
    const x = ax + (bx - ax) * t + jx * s, z = az + (bz - az) * t + jz * s;
    const y = ay + (by - ay) * t - sag * 4 * t * (1 - t);
    lines.push(px, py, pz, x, y, z);
    px = x; py = y; pz = z;
  }
}
// maraña de cable enrollado en el poste (rollos de reserva que dejan las empresas de cable)
function tangle(lines, x, y, z, rnd, big) {
  const n = big ? 4 : 2;
  for (let k = 0; k < n; k++) {
    const r = 0.28 + rnd() * 0.3, cy = y + (rnd() - 0.3) * 0.5, tilt = (rnd() - 0.5) * 0.9, a0 = rnd() * 6, ox = (rnd() - 0.5) * 0.3, oz = (rnd() - 0.5) * 0.3;
    let px = 0, py = 0, pz = 0;
    for (let s = 0; s <= 10; s++) {
      const a = a0 + (s / 10) * Math.PI * 2;
      const qx = x + ox + Math.cos(a) * r, qz = z + oz + Math.sin(a) * r * 0.8, qy = cy + Math.sin(a) * r * tilt;
      if (s) lines.push(px, py, pz, qx, qy, qz);
      px = qx; py = qy; pz = qz;
    }
  }
  // un cable que cuelga suelto
  if (big) wire(lines, x + 0.2, y, z, x + 0.5 + rnd() * 0.6, y - 1.6 - rnd() * 1.2, z + (rnd() - 0.5) * 0.8, 0.25, 4);
}
function closestOnPoly(p, x, z) {
  let best = null, bd = Infinity;
  for (let i = 0, n = p.length / 2; i < n; i++) {
    const j = (i + 1) % n;
    const ax = p[i * 2], az = p[i * 2 + 1], dx = p[j * 2] - ax, dz = p[j * 2 + 1] - az;
    const L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
    const qx = ax + dx * t, qz = az + dz * t, d = Math.hypot(qx - x, qz - z);
    if (d < bd) { bd = d; best = [qx, qz, d]; }
  }
  return best;
}
function addPoles(roads, env) {
  const { flat, lines, hfn, level, q, free, box, gen, under, tapa } = env;
  const G = (x, z) => (hfn ? hfn(x, z) : 0);
  let poles = 0;
  for (const r of roads) {
    if (!POLE_T.has(r.t) || r.b || r.u || r.e || r.p.length < 4) continue;
    const mi = Math.floor(r.p.length / 4) * 2;
    const L = level(r.p[mi], r.p[mi + 1]).k;
    if (L < 0.08 || hash(r.p[0], r.p[1], 301) > Math.min(1, L * 1.4)) continue;
    const rnd = rng(hash(r.p[0], r.p[1], 302));
    const side = r.m ? -r.m : rnd() < 0.5 ? 1 : -1;
    const hw = r.w / 2, off = hw + 1.35;
    const step = 31 + rnd() * 6;
    const chain = [];
    let acc = 4 + rnd() * 14;
    const flush = () => {
      for (let k = 0; k + 1 < chain.length; k++) {
        const A2 = chain[k], B = chain[k + 1];
        if (!A2 || !B) continue;
        const d = Math.hypot(B.x - A2.x, B.z - A2.z);
        if (d > 75) continue;
        // alta tensión en las puntas de la cruceta; teléfono y cable más abajo, cada uno con su comba
        for (const o of q >= 1 ? [-0.7, 0, 0.7] : [-0.7, 0.7]) wire(lines, A2.x + A2.nx * o, A2.g + 8.5, A2.z + A2.nz * o, B.x + B.nx * o, B.g + 8.5, B.z + B.nz * o, 0.35 + d * 0.006, 6);
        const nLow = q >= 1 ? 3 + Math.floor(rnd() * 4) : 2;
        for (let i = 0; i < nLow; i++) {
          const ya = A2.g + 5.9 + i * 0.22 + rnd() * 0.15, yb = B.g + 5.9 + i * 0.22 + rnd() * 0.15;
          const j = (rnd() - 0.5) * 0.5;
          wire(lines, A2.x - A2.nx * 0.2, ya, A2.z - A2.nz * 0.2, B.x - B.nx * 0.2, yb, B.z - B.nz * 0.2, 0.5 + rnd() * 1.1, 8, A2.nx * j, A2.nz * j);
        }
      }
      chain.length = 0;
    };
    for (let i = 0; i < r.p.length - 2; i += 2) {
      const ax = r.p[i], az = r.p[i + 1], bx = r.p[i + 2], bz = r.p[i + 3];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.1) continue;
      const ux = (bx - ax) / len, uz = (bz - az) / len;
      while (acc < len) {
        const nx = -uz * side, nz = ux * side; // de la calle hacia las casas
        const x = ax + ux * acc + nx * off, z = az + uz * acc + nz * off;
        acc += step;
        if (x < box.x0 || x >= box.x1 || z < box.z0 || z >= box.z1) { flush(); continue; }
        if (!free(x, z, 0.35) || onRoad(x, z, 0.3)) { chain.push(null); continue; }
        // urbanizaciones de Samborondón y Daule: el cableado va bajo tierra (soterrado.js), sin postes ni cables
        if ((under && under(x, z)) || (tapa && tapa(x, z, 10))) { chain.push(null); continue; } // ni atravesando la losa de un paso elevado
        const g = G(x, z) + 0.17;
        const ry = Math.atan2(nx, nz);
        flat.addGeometry(POLE_GEO, M(x, g + 4.6, z, 1, 9.2, 1), POLE_COL);
        flat.addGeometry(PRIM.box, M(x, g + 8.35, z, 0.13, 0.13, 1.75, ry), ARM_COL);
        for (const o of [-0.7, 0, 0.7]) flat.addGeometry(PRIM.box, M(x + nx * o, g + 8.5, z + nz * o, 0.07, 0.16, 0.07), '#e9e4d6');
        const pr = rnd();
        if (pr < 0.22) {
          // transformador
          flat.addGeometry(PRIM.cyl8, M(x + nx * 0.36, g + 7.0, z + nz * 0.36, 0.62, 1.05, 0.62), '#8a9096');
          flat.addGeometry(PRIM.box, M(x + nx * 0.36, g + 7.6, z + nz * 0.36, 0.5, 0.1, 0.5), '#6f757a');
        }
        if (q >= 1) {
          // cajas de empalme del cable y el teléfono
          const nb = 1 + Math.floor(rnd() * 2);
          for (let k = 0; k < nb; k++) flat.addGeometry(PRIM.box, M(x - nx * 0.2 + ux * (k - 0.5) * 0.3, g + 5.2 + k * 0.45, z - nz * 0.2 + uz * (k - 0.5) * 0.3, 0.26, 0.34, 0.14, ry), k ? '#2b2f33' : '#4a5058');
          if (rnd() < 0.3 + 0.5 * L) tangle(lines, x, g + 6.2, z, rnd, L > 0.5);
        }
        const P = { x, z, g, nx, nz };
        chain.push(P);
        poles++;
        // acometidas: del poste a las casas de este lado (y a veces cruzando la calle)
        let drops = 0;
        const maxDrops = q >= 1 ? 3 : 1;
        for (const h of gen) {
          if (drops >= maxDrops) break;
          const dx = h.cx - x, dz = h.cz - z;
          if (Math.abs(dx) > 18 || Math.abs(dz) > 18) continue;
          const across = dx * nx + dz * nz;
          if (across < 0.5) continue;
          const cp = closestOnPoly(h.b.p, x, z);
          if (!cp || cp[2] > 14 || cp[2] < 1.5) continue;
          if (hash(h.cx, h.cz, 303) > 0.55) continue;
          const ty = Math.min(h.top - 0.4, h.base + 4.3);
          wire(lines, x - nx * 0.15, g + 6.0, z - nz * 0.15, cp[0], ty, cp[1], 0.25, 5);
          drops++;
        }
        if (q >= 1 && rnd() < 0.3) {
          // cable que cruza la calle hacia la otra vereda
          const cx2 = x - nx * (2 * off), cz2 = z - nz * (2 * off);
          wire(lines, x - nx * 0.15, g + 6.4, z - nz * 0.15, cx2, G(cx2, cz2) + 5.0, cz2, 0.6, 7);
        }
      }
      acc -= len;
    }
    flush();
  }
  return poles;
}

// ---------------- vendedores ambulantes ----------------
// Cada tipo es una sola geometría (persona + carretilla) con colores por vértice; la camisa, la piel
// y la sombrilla se pintan por instancia (atributo aTint: 1 camisa, 2 piel, 3 sombrilla).
const S = 1.45; // las personas se dibujan más grandes para leerse desde la cámara alta (como crowd.js)
// En la vista baja se encogen a su tamaño real (gente.k): el de la carretilla se escala alrededor de sus manos,
// que así quedan en el manubrio; los demás, alrededor de sus pies. La carretilla y el puesto no cambian.
const HANDS = 0.82;
const PUSH_BACK = 0.3; // dónde se para quien empuja (crowd.js, gesto 'push'): sus manos llegan al manubrio, x ≈ 0.82
export function tinted(b, tint, geo, m, color, t) { const s = b.count; b.addGeometry(geo, m, color); for (let i = s; i < b.count; i++) tint[i] = t; }
export function person(b, tint, opts = {}) {
  const P = (x, y, z, sx, sy, sz) => M(x * S, y * S, z * S, sx * S, sy * S, sz * S);
  const foot0 = b.foot;
  if (b.feet) b.foot = [opts.push ? HANDS : 0, 0, 0];
  const pants = opts.pants || '#2b2d42';
  for (const z of [-0.12, 0.12]) {
    tinted(b, tint, PRIM.box, P(0, 0.42, z, 0.2, 0.84, 0.2), pants, 0);
    tinted(b, tint, PRIM.box, P(0.05, 0.05, z, 0.3, 0.1, 0.22), '#2a2a2a', 0);
  }
  tinted(b, tint, PRIM.box, P(0, 0.95, 0, 0.3, 0.16, 0.48), pants, 0);
  tinted(b, tint, PRIM.box, P(0, 1.22, 0, 0.32, 0.62, 0.52), '#ffffff', 1);
  if (opts.push) {
    // brazos hacia adelante, empujando
    for (const z of [-0.3, 0.3]) {
      tinted(b, tint, PRIM.box, P(0.28, 1.14, z, 0.5, 0.14, 0.14), '#ffffff', 1);
      tinted(b, tint, PRIM.box, P(0.58, 1.12, z, 0.14, 0.14, 0.12), '#ffffff', 2);
    }
  } else {
    for (const z of [-0.33, 0.33]) {
      tinted(b, tint, PRIM.box, P(0, 1.2, z, 0.18, 0.6, 0.14), '#ffffff', 1);
      tinted(b, tint, PRIM.box, P(0, 0.85, z, 0.14, 0.14, 0.12), '#ffffff', 2);
    }
  }
  if (opts.apron) tinted(b, tint, PRIM.box, P(0.17, 1.05, 0, 0.03, 0.7, 0.42), '#f4f4f0', 0);
  tinted(b, tint, PRIM.box, P(0, 1.72, 0, 0.28, 0.3, 0.27), '#ffffff', 2);
  tinted(b, tint, PRIM.box, P(-0.02, 1.88, 0, 0.32, 0.08, 0.3), '#1b1b1b', 0);
  tinted(b, tint, PRIM.box, P(0.14, 1.75, 0, 0.04, 0.06, 0.18), '#3a3a3a', 0);
  if (opts.hat === 'paja') {
    tinted(b, tint, PRIM.cyl12, P(0, 1.92, 0, 0.62, 0.04, 0.62), '#e8d28a', 0);
    tinted(b, tint, PRIM.cyl12, P(0, 2.0, 0, 0.3, 0.14, 0.3), '#dcc47a', 0);
  } else if (opts.hat === 'gorra') {
    tinted(b, tint, PRIM.box, P(0, 1.93, 0, 0.32, 0.1, 0.31), '#ffffff', 3);
    tinted(b, tint, PRIM.box, P(0.22, 1.9, 0, 0.18, 0.03, 0.26), '#ffffff', 3);
  }
  b.foot = foot0;
}
function wheel(b, tint, x, y, z, r, col = '#1d1d1d') { tinted(b, tint, PRIM.cyl12, M(x, y, z, r * 2, 0.12, r * 2, 0, Math.PI / 2), col, 0); }
function umbrella(b, tint, x, z, h, r) {
  tinted(b, tint, PRIM.cyl6, M(x, h / 2, z, 0.06, h, 0.06), '#d9d9d9', 0);
  tinted(b, tint, PRIM.cone8, M(x, h + 0.2, z, r * 2, 0.45, r * 2), '#ffffff', 3);
}
const KINDS = [
  { key: 'frutas', walk: 1, day: 1, push: 1, hat: 'straw', build(b, t) {
    tinted(b, t, PRIM.box, M(1.9, 1.05, 0, 1.9, 0.3, 1.05), '#8b5a2b', 0);
    tinted(b, t, PRIM.box, M(1.9, 1.25, 0.53, 1.9, 0.18, 0.05), '#7a4b22', 0);
    tinted(b, t, PRIM.box, M(1.9, 1.25, -0.53, 1.9, 0.18, 0.05), '#7a4b22', 0);
    for (const z of [-0.32, 0.32]) tinted(b, t, PRIM.box, M(0.85, 1.1, z, 0.6, 0.06, 0.06), '#6b4423', 0);
    for (const z of [-0.4, 0.4]) tinted(b, t, PRIM.box, M(1.15, 0.45, z, 0.07, 0.9, 0.07), '#6b4423', 0);
    wheel(b, t, 2.75, 0.36, 0, 0.36);
    const FR = ['#f39c12', '#e8b31c', '#d35400', '#6ab04c', '#f0932b', '#e63946', '#f4d35e'];
    let k = 0;
    for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) tinted(b, t, PRIM.ico, M(1.15 + i * 0.3, 1.32 + ((i + j) % 2) * 0.06, -0.33 + j * 0.33, 0.3, 0.28, 0.3), FR[(k++ * 5) % FR.length], 0);
  } },
  { key: 'helados', walk: 1, day: 1, push: 1, hat: 'cap', build(b, t) {
    tinted(b, t, PRIM.box, M(1.45, 1.05, 0, 1.15, 0.9, 0.85), '#f2f4f5', 0);
    tinted(b, t, PRIM.box, M(1.45, 1.52, 0, 1.17, 0.06, 0.87), '#5bc0eb', 0);
    tinted(b, t, PRIM.box, M(1.45, 0.82, 0, 1.17, 0.12, 0.87), '#5bc0eb', 0);
    for (const z of [-0.3, 0.3]) tinted(b, t, PRIM.box, M(0.82, 1.12, z, 0.25, 0.06, 0.06), '#9aa0a6', 0);
    for (const z of [-0.48, 0.48]) wheel(b, t, 1.45, 0.33, z, 0.33);
    umbrella(b, t, 1.45, 0, 2.95, 1.05);
  } },
  { key: 'comida', walk: 1, day: 0, push: 1, apron: 1, build(b, t) {
    tinted(b, t, PRIM.box, M(1.55, 0.92, 0, 1.4, 0.72, 0.9), '#b8bec4', 0);
    tinted(b, t, PRIM.box, M(1.55, 1.6, 0, 1.3, 0.62, 0.82), '#cde8ee', 0);
    tinted(b, t, PRIM.box, M(1.55, 1.93, 0, 1.36, 0.05, 0.86), '#8d949a', 0);
    tinted(b, t, PRIM.box, M(1.55, 2.12, 0, 1.4, 0.3, 0.05), '#f4d03f', 0);
    tinted(b, t, PRIM.box, M(1.55, 2.06, 0.03, 1.42, 0.07, 0.05), '#d62828', 0);
    tinted(b, t, PRIM.cyl8, M(1.25, 0.32, 0, 0.32, 0.5, 0.32), '#f2c300', 0);
    for (const z of [-0.48, 0.48]) wheel(b, t, 1.95, 0.3, z, 0.3);
    tinted(b, t, PRIM.box, M(0.85, 1.12, 0, 0.12, 0.06, 0.7), '#9aa0a6', 0);
  } },
  { key: 'raspados', walk: 1, day: 1, push: 1, hat: 'cap', build(b, t) {
    tinted(b, t, PRIM.box, M(1.45, 0.98, 0, 1.2, 0.72, 0.8), '#2e86de', 0);
    tinted(b, t, PRIM.box, M(1.45, 1.36, 0, 1.24, 0.05, 0.84), '#f4f4f0', 0);
    tinted(b, t, PRIM.box, M(1.7, 1.6, 0, 0.5, 0.42, 0.42), '#e9f5fb', 0);
    const BOT = ['#e63946', '#2b9348', '#f4d35e', '#ff9f1c', '#7768ae'];
    BOT.forEach((c, i) => tinted(b, t, PRIM.cyl8, M(1.08 + (i % 2) * 0.14, 1.56, -0.32 + i * 0.16, 0.13, 0.36, 0.13), c, 0));
    for (const z of [-0.45, 0.45]) wheel(b, t, 1.45, 0.32, z, 0.32);
    tinted(b, t, PRIM.box, M(0.8, 1.1, 0, 0.12, 0.06, 0.66), '#9aa0a6', 0);
    umbrella(b, t, 1.95, 0, 2.9, 0.95);
  } },
  { key: 'cooler', walk: 0, day: 1, hat: 'cap', build(b, t) {
    tinted(b, t, PRIM.box, M(0.25, 0.28, 0.75, 0.75, 0.56, 0.5), '#f5f5f0', 0);
    tinted(b, t, PRIM.box, M(0.25, 0.59, 0.75, 0.77, 0.07, 0.52), '#2d7dd2', 0);
    for (let i = 0; i < 3; i++) tinted(b, t, PRIM.cyl8, M(0.05 + i * 0.2, 0.75, 0.75, 0.1, 0.28, 0.1), i === 1 ? '#e63946' : '#bfe3ea', 0);
  } },
  { key: 'puesto', walk: 0, day: 0, build(b, t) {
    tinted(b, t, PRIM.box, M(1.15, 0.86, 0, 1.05, 0.06, 2.0), '#ffffff', 3);
    tinted(b, t, PRIM.box, M(1.15, 0.6, 0, 1.0, 0.5, 1.96), '#ffffff', 3);
    for (const z of [-0.9, 0.9]) for (const x of [0.7, 1.6]) tinted(b, t, PRIM.box, M(x, 0.42, z, 0.06, 0.84, 0.06), '#7d8389', 0);
    const G2 = ['#f39c12', '#e63946', '#f4d35e', '#2b9348', '#e84a8a', '#5bc0eb', '#ffffff', '#7a4419'];
    for (let i = 0; i < 8; i++) tinted(b, t, PRIM.box, M(0.95 + (i % 2) * 0.4, 0.97, -0.8 + Math.floor(i / 2) * 0.5, 0.34, 0.16 + (i % 3) * 0.06, 0.38), G2[i], 0);
    umbrella(b, t, 1.15, 0, 3.0, 1.55);
    tinted(b, t, PRIM.cyl8, M(-0.55, 0.25, 0.4, 0.42, 0.5, 0.42), '#e63946', 0);
  } },
];
export const VENDOR_KINDS = KINDS.map((k) => k.key);
export const SHIRTS = ['#f4f1e8', '#2d7dd2', '#f2c14e', '#e15554', '#3bb273', '#7768ae', '#ff9f1c', '#ffffff', '#1d3557', '#e84a8a', '#5bc0eb', '#9bc53d', '#f5c400', '#1e4fa3', '#d9d4c5', '#444b55'];
export const SKINS = ['#8d5a3b', '#a26b47', '#c08a63', '#6e4630', '#d4a27c', '#b47a52', '#9a6240'];
const UMB = ['#e63946', '#2d7dd2', '#f4d35e', '#3bb273', '#ff9f1c', '#e84a8a', '#7768ae'];
const _col = new THREE.Color();

export function vendorMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float aTint;\nattribute vec3 aShirt;\nattribute vec3 aSkin;\nattribute vec3 aUmb;\n' + sh.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
  if (aTint > 0.5) vColor.rgb *= aTint > 2.5 ? aUmb : (aTint > 1.5 ? aSkin : aShirt);`);
  };
  m.customProgramCacheKey = () => 'gye-vendedor-1';
  return m;
}

// dónde se para cada vendedor fijo del chunk
function placeVendors(d, env) {
  const { level, hfn, free, box } = env;
  const out = [];
  const cap = env.q >= 1 ? 14 : 7;
  const add = (kind, x, z, ux, uz, seed) => {
    if (out.length >= cap) return;
    if (x < box.x0 || x >= box.x1 || z < box.z0 || z >= box.z1) return;
    if (!free(x, z, 1.2) || onRoad(x, z, 0.6)) return;
    const r = rng(seed);
    out.push({
      kind, x, z, y: (hfn ? hfn(x, z) : 0) + 0.17, ry: Math.atan2(-uz, ux),
      shirt: SHIRTS[Math.floor(r() * SHIRTS.length)], skin: SKINS[Math.floor(r() * SKINS.length)], umb: UMB[Math.floor(r() * UMB.length)],
      ph: r() * 6.28,
    });
  };
  const VEND_T = new Set(['residential', 'unclassified', 'living_street', 'tertiary', 'secondary', 'primary', 'pedestrian']);
  // carretillas y puestos a lo largo de las calles
  for (const r of d.roads) {
    if (!VEND_T.has(r.t) || r.b || r.u || r.e) continue;
    const rnd = rng(hash(r.p[0], r.p[1], 401));
    let acc = 30 + rnd() * 60;
    for (let i = 0; i < r.p.length - 2; i += 2) {
      const ax = r.p[i], az = r.p[i + 1], bx = r.p[i + 2], bz = r.p[i + 3];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.1) continue;
      const ux = (bx - ax) / len, uz = (bz - az) / len;
      while (acc < len) {
        const cx = ax + ux * acc, cz = az + uz * acc;
        acc += 85 + rnd() * 40;
        const V = level(cx, cz).v;
        if (rnd() > 0.24 * V) continue;
        const ped = r.t === 'pedestrian';
        const s = rnd() < 0.5 ? 1 : -1;
        const p = rnd();
        const kind = p < 0.28 ? 'frutas' : p < 0.46 ? 'helados' : p < 0.64 ? 'comida' : p < 0.78 ? 'raspados' : 'puesto';
        const off = ped ? r.w / 2 - 1.2 : r.w / 2 + (kind === 'puesto' ? 0.7 : 1.0);
        const x = cx - uz * s * off, z = cz + ux * s * off;
        const dir = rnd() < 0.5 ? 1 : -1;
        // el del puesto se para junto al bordillo, con la mesa hacia la vereda
        if (kind === 'puesto') add(kind, x, z, -uz * s, ux * s, rnd());
        else add(kind, x, z, ux * dir, uz * dir, rnd());
      }
      acc -= len;
    }
  }
  // en las esquinas de las avenidas: el que vende agua y colas con su cooler
  const deg = new Map();
  for (const r of d.roads) {
    if (!(r.t in RANK) || r.b) continue;
    const n = r.p.length / 2;
    for (let i = 0; i < n; i++) {
      const k = r.p[i * 2] + ',' + r.p[i * 2 + 1];
      let e = deg.get(k);
      if (!e) deg.set(k, (e = { x: r.p[i * 2], z: r.p[i * 2 + 1], n: 0, big: 0, w: 0 }));
      e.n += i === 0 || i === n - 1 ? 1 : 2;
      e.big = Math.max(e.big, RANK[r.t]);
      e.w = Math.max(e.w, r.w);
    }
  }
  for (const e of deg.values()) {
    if (e.n < 3 || e.big < 2) continue;
    const V = level(e.x, e.z).v;
    if (hash(e.x, e.z, 402) > 0.4 * V) continue;
    const a = hash(e.x, e.z, 403) * Math.PI * 2, rr = e.w / 2 + 2.2;
    const x = e.x + Math.cos(a) * rr, z = e.z + Math.sin(a) * rr;
    add('cooler', x, z, e.x - x, e.z - z, hash(e.x, e.z, 404));
  }
  // en el borde de parques y plazas
  for (const a of d.areas) {
    if (a.k !== 'park' && a.k !== 'plaza') continue;
    let cx = 0, cz = 0;
    const n = a.p.length / 2;
    for (let i = 0; i < a.p.length; i += 2) { cx += a.p[i]; cz += a.p[i + 1]; }
    cx /= n; cz /= n;
    const V0 = level(cx, cz).v, V = V0 > 0 ? Math.max(0.35, V0) : 0; // en Samborondón, ninguno
    for (let k = 0; k < Math.min(n, 6); k++) {
      const i = Math.floor(hash(cx + k, cz, 405) * n);
      if (hash(cx, cz + k, 406) > 0.18 * V) continue;
      const px = a.p[i * 2], pz = a.p[i * 2 + 1];
      const dx = cx - px, dz = cz - pz, dl = Math.hypot(dx, dz) || 1;
      const x = px + (dx / dl) * 2.5, z = pz + (dz / dl) * 2.5;
      const kind = hash(px, pz, 407) < 0.5 ? 'puesto' : hash(px, pz, 408) < 0.5 ? 'helados' : 'comida';
      add(kind, x, z, -dx / dl, -dz / dl, hash(px, pz, 409));
    }
  }
  return out;
}
const RANK = { trunk: 3, primary: 3, secondary: 2, tertiary: 1.6, residential: 1, unclassified: 1, living_street: 0.4 };

// arma todo lo de un chunk (sin escena: también lo usa la prueba en Node)
export function decorateChunk(d, box, env0) {
  const env = { ...env0, box, deco: new Builder(), signs: new Builder(), lines: [], shopsAt: [] };
  const inB = buildingIndex(d.buildings || []), ok = env0.isFree, skip = env0.skip;
  const free0 = ok ? (x, z, r) => inB(x, z, r) && ok(x, z) : inB;
  // skip: lugares hechos a mano (el bulevar de los cangrejales) donde no van tiendas, postes ni vendedores
  env.free = skip ? (x, z, r) => !skip(x, z) && free0(x, z, r) : free0;
  const stats = decorateBuildings(skip ? (env0.gen || []).filter((g) => !skip(g.cx, g.cz)) : env0.gen || [], env);
  stats.poles = addPoles((d.roads || []).filter((r) => !r.u && !r.e), env);
  const spots = placeVendors(d, env);
  stats.vendors = spots.length;
  return { deco: env.deco, signs: env.signs, lines: env.lines, spots, stats, shops: env.shopsAt };
}

export class Barrio {
  constructor(scene, world, opts = {}) {
    this.scene = scene;
    this.world = world;
    this.lowSpec = !!opts.lowSpec;
    // dónde el cableado va bajo tierra (urbanizaciones de Samborondón y Daule)
    this.under = makeSoterrado(opts.places, world.sectors);
    this.spots = new Map(); // chunk -> vendedores fijos
    this.walkers = [];
    this.selT = 0;
    this.t = 0;
    this.cap = this.lowSpec ? 18 : 30;
    this.R = this.lowSpec ? 200 : 260;
    this.mat = footScaled(vendorMaterial(), 'pies-1');
    this.meshes = KINDS.map((k) => {
      const b = new Builder().trackFeet(), tint = [];
      k.build(b, tint);
      const g = b.build();
      g.setAttribute('aTint', new THREE.Float32BufferAttribute(Float32Array.from({ length: b.count }, (_, i) => tint[i] || 0), 1));
      for (const a of ['aShirt', 'aSkin', 'aUmb']) g.setAttribute(a, new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 3).fill(1), 3).setUsage(THREE.DynamicDrawUsage));
      const m = new THREE.InstancedMesh(g, this.mat, this.cap);
      m.count = 0;
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.userData.recibeFaros = true; // look.js: los faros de los carros los alumbran
      m.castShadow = !this.lowSpec;
      m.customDepthMaterial = footDepth();
      m.receiveShadow = true;
      scene.add(m);
      return m;
    });
    this.kindIdx = Object.fromEntries(KINDS.map((k, i) => [k.key, i]));
    // la gente que atiende: el mismo cuerpo animado de los peatones (crowd.js); la carretilla solo sale con su dueño
    this.crowd = new Crowd(scene, this.lowSpec ? 18 : 36, !this.lowSpec);
    this.crowd.where = (x, z) => (world.sectors ? world.sectors.at(x, z) : null);
    this.crowd.piso = pisoGente; this.crowd.terreno = heightAt; // sobre la vereda dibujada (suelo.js)
    this.staff = new Set(); // vendedores que tienen cuerpo ahora
    this.extra = []; // muestrario para las capturas de prueba (muestrario())
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._p = new THREE.Vector3(); this._s = new THREE.Vector3(); this._e = new THREE.Euler();
    world.chunkHooks.push((d, group, box) => this.chunk(d, group, box));
  }

  level(x, z) {
    const s = this.world.sectors;
    return barrioLevel(s ? s.at(x, z) : null, x, z);
  }

  chunk(d, group, box) {
    if (!box.flat) return; // versión vieja del mundo, sin lo que hace falta
    const q = this.world.facadeQ ?? 1;
    const { deco, signs, lines, spots, shops } = decorateChunk(d, box, {
      flat: box.flat, bulbs: box.bulbs, hfn: box.hfn, gen: box.gen, isFree: box.isFree, tapa: box.tapa, q, level: (x, z) => this.level(x, z),
      skip: this.world.barrioSkip ? (x, z) => this.world.barrioSkip(x, z) : null,
      under: this.under,
    });
    if (!deco.empty) {
      const m = new THREE.Mesh(deco.build(), decalMaterial());
      m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      group.add(m);
    }
    if (!signs.empty) {
      const m = new THREE.Mesh(signs.build(), litSignMaterial());
      m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      group.add(m);
    }
    if (lines.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
      g.computeBoundingSphere();
      const l = new THREE.LineSegments(g, WIRE);
      l.matrixAutoUpdate = false;
      group.add(l);
    }
    if (box.key) this.spots.set(box.key, { group, list: spots, shops });
    this.selT = 0;
  }

  // vendedores que caminan empujando su carretilla por las calles de barrio
  spawnWalker(px, pz) {
    const e = randomEdgeAround(px, pz, 50, this.R * 0.65, (e) => e.drive && !e.major && e.t !== 'service' && e.len > 15);
    if (!e) return;
    const mx = (e.a.x + e.b.x) / 2, mz = (e.a.z + e.b.z) / 2;
    if (Math.random() > this.level(mx, mz).v * 0.9) return;
    const walkKinds = KINDS.filter((k) => k.walk && (NIGHT.value < 0.5 || !k.day));
    if (!walkKinds.length) return;
    const k = walkKinds[Math.floor(Math.random() * walkKinds.length)];
    this.walkers.push({
      kind: k.key, e, from: Math.random() < 0.5 ? e.a : e.b, d: Math.random() * e.len, side: Math.random() < 0.5 ? 1 : -1,
      speed: 0.65 + Math.random() * 0.3, ph: Math.random() * 6.28,
      shirt: SHIRTS[Math.floor(Math.random() * SHIRTS.length)], skin: SKINS[Math.floor(Math.random() * SKINS.length)], umb: UMB[Math.floor(Math.random() * UMB.length)],
      x: mx, z: mz, y: 0, ry: 0,
    });
  }

  stepWalker(w, dt) {
    w.d += w.speed * dt;
    let guard = 0;
    while (w.d > w.e.len && guard++ < 4) {
      w.d -= w.e.len;
      const node = w.from === w.e.a ? w.e.b : w.e.a;
      const next = node.edges.filter((x) => x !== w.e && x.drive && !x.major && x.t !== 'service');
      if (next.length) { w.e = next[Math.floor(Math.random() * next.length)]; w.from = node; }
      else w.from = node; // calle sin salida: da la vuelta
    }
    const a = w.from, b = w.from === w.e.a ? w.e.b : w.e.a;
    const L = w.e.len || 1, ux = (b.x - a.x) / L, uz = (b.z - a.z) / L, t = Math.min(w.d, L);
    const off = w.e.w / 2 + 1.0;
    // a la derecha de quien camina (como manejan los carros)
    w.x = a.x + ux * t - uz * -off; w.z = a.z + uz * t + ux * -off;
    // la carretilla y su dueño, sobre lo que está dibujado: la vereda o, donde no hay, la calle
    const h = heightAt(w.x, w.z), g = pisoGente(w.x, w.z, h), y = g === g ? g : h + 0.17;
    w.y = w.pisa && Math.abs(y - w.y) < 1 ? w.y + (y - w.y) * Math.min(1, dt * 10) : y;
    w.pisa = true;
    w.ry = Math.atan2(-uz, ux);
  }

  update(dt, px, pz) {
    this.t += dt;
    litSignMaterial().emissiveIntensity = NIGHT.value * 0.55;
    // vendedores de paso
    const maxWalk = this.lowSpec ? 3 : 6;
    this.walkers = this.walkers.filter((w) => Math.hypot(w.x - px, w.z - pz) < this.R && w.e.a.edges.includes(w.e) && !(NIGHT.value > 0.6 && KINDS[this.kindIdx[w.kind]].day));
    if (this.walkers.length < maxWalk && Math.random() < dt * 0.5) this.spawnWalker(px, pz);
    for (const w of this.walkers) this.stepWalker(w, dt);
    // los fijos se eligen cada medio segundo (los más cercanos)
    this.selT -= dt;
    if (this.selT <= 0) {
      this.selT = 0.5;
      const night = NIGHT.value > 0.6;
      const near = [];
      for (const [k, s] of this.spots) {
        const c = this.world.chunks.get(k);
        if (!c || c.group !== s.group) { this.spots.delete(k); continue; }
        for (const v of s.list) {
          if (night && KINDS[this.kindIdx[v.kind]].day) continue;
          const d = Math.hypot(v.x - px, v.z - pz);
          if (d < this.R) near.push([d, v]);
        }
      }
      near.sort((a, b) => a[0] - b[0]);
      this.sel = near.map((n) => n[1]);
    }
    // quién tiene cuerpo: los que caminan y luego los fijos más cercanos, hasta llenar la multitud
    const cr = this.crowd;
    cr.day = NIGHT.value < 0.5;
    cr.ojo = { x: px, z: pz };
    const want = [...this.extra];
    for (const w of this.walkers) if (want.length < cr.cap) want.push(w);
    for (const v of this.sel || []) { if (want.length >= cr.cap) break; want.push(v); }
    const keep = new Set(want);
    for (const v of this.staff) if (!keep.has(v)) { cr.remove(v.h); v.h = null; this.staff.delete(v); }
    for (const v of want) if (!v.h) { v.h = this.hire(v); if (v.h) this.staff.add(v); }
    // escribe las instancias: la carretilla con un leve vaivén y su dueño animado detrás
    const counts = new Array(KINDS.length).fill(0);
    // la carretilla crece con su dueño (desde arriba la gente se dibuja más grande; en la vista baja, tamaño real)
    const k = gente.k, sc = Math.max(1, k / LOW);
    const put = (v, walking) => {
      if (!v.h) return;
      const ki = this.kindIdx[v.kind], K = KINDS[ki], m = this.meshes[ki];
      const n = counts[ki];
      if (n >= this.cap) return;
      counts[ki]++;
      const bob = walking ? Math.abs(Math.sin(this.t * 5.5 + v.ph)) * 0.012 : 0;
      const ry = v.ry + (walking ? 0 : Math.sin(this.t * 0.6 + v.ph) * 0.05);
      this._e.set(0, ry, 0);
      this._m.compose(this._p.set(v.x, v.y + bob, v.z), this._q.setFromEuler(this._e), this._s.set(sc, sc, sc));
      m.setMatrixAt(n, this._m);
      const g = m.geometry;
      _col.set(v.shirt); g.attributes.aShirt.setXYZ(n, _col.r, _col.g, _col.b);
      _col.set(v.skin); g.attributes.aSkin.setXYZ(n, _col.r, _col.g, _col.b);
      _col.set(v.umb); g.attributes.aUmb.setXYZ(n, _col.r, _col.g, _col.b);
      // quien empuja se para un poco atrás, con las manos en el manubrio
      const back = K.push ? PUSH_BACK * sc : 0, c = Math.cos(ry), sn = Math.sin(ry);
      if (walking) stepWalk(v, v.speed, this.dt);
      else v.swing = v.bob = 0;
      cr.pose(v.h, v.x + c * back, v.y, v.z - sn * back, -ry, v.swing, v.bob);
    };
    this.dt = dt;
    for (const v of this.extra) put(v, false);
    for (const w of this.walkers) put(w, true);
    for (const v of this.sel || []) put(v, false);
    cr.flush(dt);
    this.meshes.forEach((m, i) => {
      m.count = counts[i];
      if (!counts[i]) return;
      m.instanceMatrix.needsUpdate = true;
      for (const a of ['aShirt', 'aSkin', 'aUmb']) m.geometry.attributes[a].needsUpdate = true;
    });
  }

  // le da cuerpo a un vendedor: ropa según el barrio, y lo que su oficio pide (sombrero, gorra, mandil)
  hire(v) {
    const K = KINDS[this.kindIdx[v.kind]];
    const seed = v.seed ?? (v.seed = Math.random());
    const r = rng(seed);
    const L = randomLook(r, { kind: r() < (K.push ? 0.78 : 0.55) ? 'man' : 'woman', skin: v.skin });
    const h = this.crowd.add(L);
    if (!h) return null;
    this.crowd.dress(h, v.x, v.z);
    // las manos ocupadas con el negocio: sin paraguas, cartera ni mochila
    L.acc = null; L.phone = L.phone && !K.push; L.walkText = false; L.holdStrap = false;
    L.idles = L.phone ? ['rest', 'look', 'phone'] : ['rest', 'look'];
    if (L.shawl || L.poncho || L.longSkirt) { /* vestimenta indígena: se queda como está */ }
    else if (K.hat) { L.hat = K.hat; L.hatCol = K.hat === 'straw' ? '#e3cc84' : v.umb; }
    if (K.apron) { L.shirt = '#f4f4f0'; L.pat = 0; L.team = null; }
    if (L.fem && !L.indig && r() < 0.8) vendedora(L);
    this.crowd.paint(h.i, L);
    if (K.push) h.act = 'push';
    return h;
  }

  // un vendedor de cada tipo en fila, quietos, para las capturas de prueba; muestrario() sin nada los quita
  muestrario(x, z, y) {
    this.extra = x == null ? [] : KINDS.map((K, i) => ({ kind: K.key, x: x + i * 6, z, y, ry: -0.35, ph: i, seed: (i + 1) / 9,
      shirt: SHIRTS[i * 3 % SHIRTS.length], skin: SKINS[i % SKINS.length], umb: UMB[i % UMB.length] }));
    return this.extra;
  }

  // tienda con rótulo más cercana (para las capturas de prueba y para depurar)
  nearestShop(x, z) {
    let best = null, bd = Infinity;
    for (const s of this.spots.values()) for (const h of s.shops || []) {
      const d = Math.hypot(h.x - x, h.z - z);
      if (d < bd) { bd = d; best = h; }
    }
    return best;
  }

  get visible() { return this.meshes.reduce((n, m) => n + m.count, 0); }
  get people() { return this.crowd.n; }
}
