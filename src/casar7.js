// La casa esquinera de Sauces 9, manzana R7 villa 1, entre la Peatonal 3A NE y la peatonal que baja hacia la UPC de
// Sauces 9 (el punto de partida, a unos 47 m): el solar, la casa del modelo de Oswaldo (casasauces.js) y la peatonal
// como en su foto:
// - el piso de cemento gastado, con la piedrita a la vista, manchas de humedad, musgo al pie de las paredes y la línea
//   blanca despintada; de pared a pared, sin las rejas que el relleno ponía del lado de enfrente;
// - la mancha de humedad del cerramiento; al lado de la casa, el muro color durazno con moho y la pared gris más alta;
// - los cables y los brazos de hierro verde sobre el cuarto de atrás; enfrente, en la Peatonal 3A, la casa crema de tres
//   pisos con sus balcones de balaustres;
// - el poste de luz de cemento en la esquina de enfrente.
// Las casas de relleno de al lado se corren lo que hace falta con pipeline/casa-sauces9/lote.mjs.
// ?en=casasauces9 empieza en la esquina de enfrente, mirándola.
// Lo aproximado: lo que no se ve en la foto (el resto de la peatonal, hacia la UPC).
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { patchLamps } from './noche.js';
import { heightAt } from './terrain.js';
import { CasaSauces } from './casasauces.js';

// el marco del solar: A es la esquina de la casa que da a las dos peatonales; s va por la Peatonal 3A (hacia la
// casa vecina), t por la peatonal del garaje (hacia el fondo, rumbo a la UPC). El eje de la Peatonal 3A queda en
// t = -3,3 y el de la otra peatonal en s = -2,7 (las dos de 3 m).
const A = [-1301.3, -6907.6], E1 = [0.63857, 0.76956], E2 = [-E1[1], E1[0]];
export const CASA_R7 = { A, E1, E2 };
const X = (s, t) => A[0] + E1[0] * s + E2[0] * t, Z = (s, t) => A[1] + E1[1] * s + E2[1] * t;
// el ropero (vestuario.js): la marca al lado del portón gris, en la peatonal del garaje. No delante: ahí se entra a la casa,
// y E abriría la ropa en vez de la puerta
export const ROPERO = { x: X(-2.6, 7.4), z: Z(-2.6, 7.4), r: 2.2 };
const ANG = Math.atan2(E1[1], E1[0]);

const PARED = -1.15; // la cara de afuera del cerramiento, en s
const ENFRENTE = -6; // las casas del otro lado
const POSTE = [-4.3, -5.9]; // el poste de luz de la esquina de enfrente (en el pedazo de grama entre las casas)
const MURO = [15.25, 17.95]; // el muro color durazno, en t

export function casaR7(north, h) {
  const w = north.world, lm = north.lm;
  const fuera = (s, t, r) => w.exclusions.push({ x: X(s, t), z: Z(s, t), r });
  // la casa genérica del solar (su centro) y el patio con reja que el pipeline le pone por delante
  fuera(3.05, 5.8, 3); fuera(3.05, 0, 1.2);
  // las rejas del otro lado de la peatonal, y los postecitos que quedaban en medio del paso
  for (const t of [9.2, 15.7, 21.6, 27.4]) fuera(-6.1, t, 1.2);
  for (const [s, t] of [[-1.05, 12.9], [-4.4, 12.9], [-3.5, -1.65]]) fuera(s, t, 0.7);
  const rect = (s0, s1, t0, t1) => h.ccw([X(s0, t0), Z(s0, t0), X(s1, t0), Z(s1, t0), X(s1, t1), Z(s1, t1), X(s0, t1), Z(s0, t1)]);
  north.solid(rect(POSTE[0] - 0.2, POSTE[0] + 0.2, POSTE[1] - 0.2, POSTE[1] + 0.2));
  north.solid(rect(PARED, 7.8, ...MURO));
  const casa = new CasaSauces(north, (s, t) => [X(s, t), Z(s, t)], E2);
  north.site('casa-r7-sauces9', X(3.6, 7), Z(3.6, 7), 160, (s) => casa.arma(s));
  north.site('peatonal-r7-sauces9', X(-3, 12), Z(-3, 12), 120, () => peatonal(north));
  // ?en=casasauces9: en la esquina de enfrente, entre las casas del otro lado de la Peatonal 3A (main.js suma 25 m)
  lm.pos.casasauces9 = [X(-4.2, -6.4) - 25, Z(-4.2, -6.4) - 25];
  // ?en=ropero: a unos pasos de la marca para cambiarse de ropa
  lm.pos.ropero = [X(-2.8, 11.4) - 25, Z(-2.8, 11.4) - 25];
}

// ---------- los dibujos: el cemento, el moho y la humedad ----------
const azar = (n) => () => (n = (n * 16807) % 2147483647) / 2147483647;
const lienzo = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
// manchas redondas de borde suave; repite: la misma mancha del otro lado, para que el dibujo empate consigo mismo
function manchas(x, W, H, r, n, r0, r1, col, a0, a1, repite) {
  for (let i = 0; i < n; i++) {
    const cx = r() * W, cy = r() * H, R = r0 + r() * (r1 - r0), a = a0 + r() * (a1 - a0);
    for (const dx of repite ? [-W, 0, W] : [0]) for (const dy of repite ? [-H, 0, H] : [0]) {
      if (cx + dx < -R || cx + dx > W + R || cy + dy < -R || cy + dy > H + R) continue;
      const g = x.createRadialGradient(cx + dx, cy + dy, 0, cx + dx, cy + dy, R);
      g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`);
      x.fillStyle = g; x.fillRect(cx + dx - R, cy + dy - R, 2 * R, 2 * R);
    }
  }
}
let mats = null;
function materiales(low) {
  if (mats) return mats;
  const k = low ? 256 : 512, e = k / 512;
  const cemento = lienzo(k, k, (x, W, H) => {
    const r = azar(977);
    x.fillStyle = '#8d877a'; x.fillRect(0, 0, W, H);
    manchas(x, W, H, r, 26, 30 * e, 120 * e, '70,66,56', 0.12, 0.34, true);
    manchas(x, W, H, r, 12, 20 * e, 80 * e, '176,170,154', 0.1, 0.3, true);
    // la piedrita que asoma: clara, gris y rojiza, cada una con su sombra
    for (let i = 0; i < 5200; i++) {
      const px = r() * W, py = r() * H, a = (0.7 + r() * 1.9) * e, c = r();
      x.fillStyle = 'rgba(40,37,31,0.5)'; x.beginPath(); x.ellipse(px + 0.6 * e, py + 0.9 * e, a * 1.15, a * 0.85, r() * 3, 0, 7); x.fill();
      x.fillStyle = c < 0.45 ? '#b3ac9c' : c < 0.75 ? '#7b766b' : c < 0.9 ? '#c9c4b6' : '#8a6b5a';
      x.beginPath(); x.ellipse(px, py, a, a * 0.75, r() * 3, 0, 7); x.fill();
    }
  });
  cemento.wrapS = cemento.wrapT = THREE.RepeatWrapping;
  const moho = lienzo(k, k, (x, W, H) => {
    const r = azar(4211);
    x.fillStyle = '#d3b394'; x.fillRect(0, 0, W, H);
    manchas(x, W, H, r, 30, 25 * e, 110 * e, '232,206,176', 0.15, 0.4);
    manchas(x, W, H, r, 14, 20 * e, 70 * e, '150,112,84', 0.08, 0.22);
    // el moho negro chorrea desde arriba
    for (let i = 0; i < 150; i++) { const px = r() * W, l = (12 + r() * r() * 150) * e, g = x.createLinearGradient(0, 0, 0, l); g.addColorStop(0, 'rgba(38,34,30,0.55)'); g.addColorStop(1, 'rgba(38,34,30,0)'); x.fillStyle = g; x.fillRect(px, 0, (2 + r() * 9) * e, l); }
    x.fillStyle = 'rgba(34,31,28,0.75)'; for (let i = 0; i < 500; i++) x.fillRect(r() * W, r() * r() * 46 * e, (1 + r() * 4) * e, (1 + r() * 4) * e);
    for (let i = 0; i < 260; i++) x.fillRect(r() * W, H - r() * r() * 60 * e, (1 + r() * 4) * e, (1 + r() * 3) * e);
    // las rajaduras
    x.strokeStyle = 'rgba(78,54,40,0.7)'; x.lineWidth = 1.2 * e;
    for (let i = 0; i < 9; i++) { let px = r() * W, py = r() * H * 0.7; x.beginPath(); x.moveTo(px, py); for (let j = 0; j < 14; j++) { px += (r() - 0.5) * 22 * e; py += r() * 20 * e; x.lineTo(px, py); } x.stroke(); }
  });
  const humedad = lienzo(k, k / 4, (x, W, H) => {
    const r = azar(733);
    for (let i = 0; i < 2600; i++) { const px = r() * W, alto = H * (0.35 + 0.6 * Math.abs(Math.sin(px / W * 9.4 + 1) * Math.sin(px / W * 23))); x.fillStyle = `rgba(${r() < 0.75 ? '46,42,36' : '78,82,52'},${0.25 + r() * 0.45})`; x.fillRect(px, H - r() * r() * alto, (1 + r() * 4) * e, (1 + r() * 5) * e); }
    for (let i = 0; i < 26; i++) { const px = r() * W, R = (8 + r() * 26) * e, g = x.createRadialGradient(px, H, 0, px, H, R); g.addColorStop(0, 'rgba(44,41,35,0.55)'); g.addColorStop(1, 'rgba(44,41,35,0)'); x.fillStyle = g; x.fillRect(px - R, H - R, 2 * R, R); }
  });
  const L = (o) => new THREE.MeshLambertMaterial({ vertexColors: true, ...o });
  mats = { piso: L({ map: cemento }), moho: L({ map: moho }), humedad: L({ map: humedad, transparent: true, depthWrite: false }) };
  patchLamps(mats.piso); // y recibe la luz de los postes (noche.js)
  return mats;
}

// ---------- la peatonal ----------
function peatonal(north) {
  const g = new THREE.Group(), b = new Builder(), low = !!north.lowSpec || (north.world.facadeQ ?? 1) < 1, m = materiales(low), r = azar(31);
  const y0 = heightAt(X(-3, 6), Z(-3, 6)), P = (s, t, y) => [X(s, t), y0 + y, Z(s, t)];
  const box = (s0, s1, t0, t1, a, c, col) => b.addGeometry(PRIM.box, M(X((s0 + s1) / 2, (t0 + t1) / 2), y0 + (a + c) / 2, Z((s0 + s1) / 2, (t0 + t1) / 2), Math.abs(s1 - s0), c - a, Math.abs(t1 - t0), -ANG), col);
  const malla = (q, mat, sombra) => { const o = new THREE.Mesh(q.build(), mat); if (sombra && !low) o.receiveShadow = true; g.add(o); return o; };
  const C = new THREE.Color(), ONDA = (s, t) => 0.5 + 0.25 * Math.sin(s * 1.7 + t * 0.9) + 0.25 * Math.sin(s * 0.6 - t * 1.3 + 2);
  // el piso, en cuadros, para teñir de verde el pie de las paredes y oscurecer por tramos
  const piso = new Builder();
  const cuadros = (s0, s1, ns, t0, t1, nt, verde) => {
    const v = [];
    for (let j = 0; j <= nt; j++) for (let i = 0; i <= ns; i++) {
      const s = s0 + ((s1 - s0) * i) / ns, t = t0 + ((t1 - t0) * j) / nt, k = verde(s, t), o = 0.82 + 0.26 * ONDA(s, t);
      C.setRGB(o * (1 - 0.5 * k), o * (1 - 0.34 * k), o * (1 - 0.62 * k));
      v.push(piso.vert(X(s, t), heightAt(X(s, t), Z(s, t)) + 0.09, Z(s, t), 0, 1, 0, C, s / 2.6, t / 2.6));
    }
    for (let j = 0; j < nt; j++) for (let i = 0; i < ns; i++) { const a = j * (ns + 1) + i; piso.quad(v[a], v[a + ns + 1], v[a + ns + 2], v[a + 1]); }
  };
  const pie = (d, t) => Math.max(0, 1 - d / 0.75) * (0.45 + 0.55 * ONDA(t * 2.1, 3));
  cuadros(ENFRENTE, PARED, 11, -1.8, 31, low ? 26 : 52, (s, t) => Math.max(pie(PARED - s, t), pie(s - ENFRENTE, t + 9), 0.35 * Math.max(0, ONDA(s * 0.7, t * 0.5) - 0.62)));
  cuadros(PARED, 8, 6, -1.8, -1.1, 1, (s, t) => (t > -1.5 ? 0.6 * ONDA(s, 1) : 0.1));
  malla(piso, m.piso, true);
  // las juntas del cemento y la línea blanca, despintada a tramos
  const raya = (s0, s1, t0, t1, y, col) => { C.set(col); const q = [[s0, t0], [s0, t1], [s1, t1], [s1, t0]].map(([s, t]) => b.vert(X(s, t), heightAt(X(s, t), Z(s, t)) + y, Z(s, t), 0, 1, 0, C)); b.quad(q[0], q[1], q[2], q[3]); };
  for (let t = 2.4; t < 30; t += 3.6) raya(ENFRENTE, PARED, t - 0.012, t + 0.012, 0.095, '#57534a');
  raya(-4.62, -4.6, -1.8, 31, 0.095, '#57534a');
  for (const [t0, t1] of [[0.9, 3.1], [3.3, 7.3], [7.5, 9.3], [9.7, 12.7], [13, 13.6], [14.1, 17], [17.6, 19.4]]) {
    for (let t = t0; t < t1 - 0.05; t += 0.32) { if (r() < 0.06) continue; const a = 0.055 - r() * 0.02, c = r() * 0.02; raya(-3.3 - a + c, -3.3 + a + c, t, Math.min(t1, t + 0.33), 0.1, r() < 0.7 ? '#dcd9cf' : '#b9b5a8'); }
  }
  // la humedad al pie del cerramiento
  const hum = new Builder();
  const tira = (t0, t1, alto) => { C.set('#ffffff'); const s = PARED - 0.025, n = [-E1[0], 0, -E1[1]], k = (t1 - t0) / 5, q = [[t0, 0.08, 0, 0], [t1, 0.08, k, 0], [t1, 0.08 + alto, k, 1], [t0, 0.08 + alto, 0, 1]].map(([t, y, u, v]) => hum.vert(...P(s, t, y), ...n, C, u, v)); hum.quad(q[0], q[1], q[2], q[3]); };
  m.humedad.map.wrapS = THREE.RepeatWrapping;
  tira(-1, 1.05, 0.55); tira(4.3, 7.2, 0.6); tira(7.35, 10.6, 0.8);
  malla(hum, m.humedad);
  // el muro color durazno con su moho, y la pared gris de atrás
  const mur = new Builder();
  const cara = (s, t0, t1, a, c, col) => { C.set(col); const q = [[t0, a, 0, 0], [t1, a, 1, 0], [t1, c, 1, 1], [t0, c, 0, 1]].map(([t, y, u, v]) => mur.vert(...P(s, t, y), -E1[0], 0, -E1[1], C, u, v)); mur.quad(q[0], q[1], q[2], q[3]); };
  box(PARED + 0.05, PARED + 0.2, ...MURO, -0.4, 3.05, '#b89c80'); cara(PARED + 0.04, ...MURO, 0, 3.05, '#ffffff');
  box(PARED + 0.02, PARED + 0.23, ...MURO, 3.05, 3.09, '#4a443c');
  box(0.45, 7.8, ...MURO, -0.4, 5.7, '#6d6661'); cara(0.44, ...MURO, 2.6, 5.7, '#83796f');
  malla(mur, m.moho, true);
  // un tubo delgado de p a q
  const va = new THREE.Vector3(), vb = new THREE.Vector3(), arr = new THREE.Vector3(0, 1, 0), mt = new THREE.Matrix4();
  const tubo = (p, q, d, col) => { va.set(...p); vb.set(...q); const l = va.distanceTo(vb); mt.lookAt(va, vb, arr).setPosition((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2); b.addGeometry(PRIM.box, mt.multiply(new THREE.Matrix4().makeScale(d, d, l)), col); };
  // los brazos de hierro verde del cuarto de atrás
  const VERDE = '#3d5a4b';
  tubo(P(PARED, 14.75, 3.05), P(-2.75, 14.75, 5.5), 0.1, VERDE); tubo(P(PARED, 14.75, 5.0), P(-2.6, 14.75, 5.45), 0.09, VERDE);
  box(PARED - 0.05, PARED, 14.6, 14.9, 2.9, 3.25, VERDE); box(PARED - 0.05, PARED, 14.6, 14.9, 4.85, 5.15, VERDE);
  // los cables: del poste de la esquina a la fachada, y de ahí hacia la UPC
  const cable = (p, q, cae, n) => { let a = p; for (let i = 1; i <= n; i++) { const k = i / n, c = [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k - cae * 4 * k * (1 - k), p[2] + (q[2] - p[2]) * k]; tubo(a, c, 0.018, '#1d1c1b'); a = c; } };
  for (let i = 0; i < (low ? 4 : 7); i++) {
    const d = i * 0.09;
    cable(P(POSTE[0] + 0.1, POSTE[1] + 0.1, 7.6 - d * 2), P(-1.75 - d * 0.8, 14.75, 4.55 + d * 0.6), 0.9 + (i % 3) * 0.22, low ? 7 : 14);
    if (i < 4) cable(P(-1.75 - d * 0.8, 14.75, 4.55 + d * 0.6), P(-1.6, 30, 5.6 + d), 0.5 + i * 0.1, low ? 5 : 10);
  }
  crema(box, b, P, low);
  // ---------- el poste de luz de cemento de la esquina de enfrente ----------
  {
    const [s, t] = POSTE, yy = heightAt(X(s, t), Z(s, t)) - y0, H = 10;
    b.addGeometry(PRIM.cyl8, M(X(s, t), y0 + yy + H / 2, Z(s, t), 0.3, H, 0.3), '#a19e96');
    b.addGeometry(PRIM.box, M(X(s, t), y0 + yy + H - 0.9, Z(s, t), 1.8, 0.12, 0.12, -ANG - Math.PI / 4), '#8d8a83');
    b.addGeometry(PRIM.box, M(X(s, t), y0 + yy + 2.6, Z(s, t), 0.32, 0.22, 0.32, -ANG), '#3f4a3f');
    // el tubo de metal de al lado, un poco torcido
    b.addGeometry(PRIM.cyl6, M(X(s + 0.5, t - 0.4), y0 + yy + 1.6, Z(s + 0.5, t - 0.4), 0.09, 3.2, 0.09, 0, 0.05, 0.04), '#5b4a3c');
    b.addGeometry(PRIM.box, M(X(s, t), y0 + yy + 0.25, Z(s, t), 1.0, 0.5, 0.8, -ANG + 0.3), '#8c8a80');
  }

  g.add(north.mesh(b));
  return g;
}

// la casa crema de tres pisos que se ve al fondo de la foto (la de relleno, del otro lado de la Peatonal 3A): los
// balcones de balaustres, las ventanas con reja y las molduras verdosas, sobre su pared
function crema(box, b, P, low) {
  const T = -6.54, S = [-2.18, 4.65], CREMA = '#e6dcc2', MOLD = '#aaa55c', VANO = '#38352f', BALA = '#efe9da';
  const f = (s0, s1, y0, y1, a, c, col) => box(s0, s1, T + a, T + c, y0, y1, col);
  f(S[0], S[1], 2.95, 9.75, -0.1, 0.07, CREMA);
  for (const y of [3, 6.2]) {
    f(S[0] - 0.05, S[1] + 0.05, y, y + 0.16, 0, 0.6, CREMA); f(S[0] - 0.05, S[1] + 0.05, y + 0.02, y + 0.08, 0.6, 0.64, MOLD);
    // el balcón: el vano oscuro, su marco y la baranda
    f(-1.7, 1.35, y + 0.2, y + 2.55, 0.07, 0.09, VANO);
    f(-1.82, -1.68, y + 0.2, y + 2.7, 0.07, 0.16, MOLD); f(1.33, 1.47, y + 0.2, y + 2.7, 0.07, 0.16, MOLD); f(-1.82, 1.47, y + 2.55, y + 2.7, 0.07, 0.16, MOLD);
    f(-1.75, 1.4, y + 0.95, y + 1.07, 0.46, 0.6, BALA); f(-1.75, 1.4, y + 0.16, y + 0.26, 0.46, 0.6, BALA);
    if (low) f(-1.75, 1.4, y + 0.26, y + 0.95, 0.52, 0.54, '#cfc8b6');
    else for (let s = -1.66; s < 1.4; s += 0.2) { b.addGeometry(PRIM.cyl6, M(...P(s, T + 0.53, y + 0.6), 0.075, 0.7, 0.075), BALA); b.addGeometry(PRIM.cyl6, M(...P(s, T + 0.53, y + 0.46), 0.12, 0.24, 0.12), BALA); }
    // la ventana con su reja
    f(2.1, 4.2, y + 0.75, y + 2.35, 0.07, 0.09, VANO);
    for (const [s0, s1, a, c] of [[1.98, 2.1, 0.63, 2.47], [4.2, 4.32, 0.63, 2.47], [1.98, 4.32, 2.35, 2.47], [1.98, 4.32, 0.63, 0.75]]) f(s0, s1, y + a, y + c, 0.07, 0.16, MOLD);
    const n = low ? 6 : 13; for (let i = 0; i < n; i++) { const s = 2.1 + (2.1 * (i + 0.5)) / n; f(s - 0.012, s + 0.012, y + 0.75, y + 2.35, 0.14, 0.16, '#5b3f33'); }
    for (const k of [1.25, 1.85]) f(2.1, 4.2, y + k, y + k + 0.03, 0.14, 0.16, '#5b3f33');
  }
  f(S[0] - 0.05, S[1] + 0.05, 9.45, 9.75, 0, 0.2, CREMA); f(S[0] - 0.05, S[1] + 0.05, 9.4, 9.46, 0.05, 0.22, MOLD);
}
