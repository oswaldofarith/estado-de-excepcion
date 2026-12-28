// El fusil del militar (militares3d.js), armado a mano: cada parte es un perfil con grosor o un tubo, y la foto de su costado
// (public/personajes3d/militar-fusil.webp, pipeline/peatones/6-fusil.py) se proyecta encima. Unos 500 triángulos. Sin three, para poder probarlo en Node.
// Las medidas están en píxeles de esa foto (2000 de ancho). En la malla: +x hacia la boca, +y hacia la mira, +z el lado derecho, y el origen
// es el centro de la empuñadura, donde va la mano derecha. La escala es la de los cuerpos 3D (1,86 de alto).
const PX = 0.00051, OX = 655, OY = 700;
const CAJA = [100, 230, 1800, 680]; // el recorte de la foto que quedó en la textura
// [perfil, medio grosor]
const PERFILES = [
  [[[130, 440], [505, 444], [505, 540], [435, 545], [430, 582], [340, 585], [275, 640], [206, 680], [205, 712], [160, 712], [136, 640]], 21], // culata
  [[[600, 446], [650, 415], [1060, 415], [1060, 540], [1030, 545], [1036, 636], [885, 664], [872, 604], [760, 604], [745, 598], [660, 596], [610, 560]], 26], // caja de mecanismos
  [[[752, 650], [882, 652], [882, 665], [752, 665]], 7], // guardamonte
  [[[806, 600], [820, 600], [806, 645], [796, 645]], 4], // disparador
  [[[665, 594], [752, 597], [742, 660], [716, 720], [675, 812], [557, 775], [602, 690]], 22], // empuñadura
  [[[885, 662], [1030, 636], [1046, 740], [1076, 850], [940, 890], [905, 780]], 16], // cargador
  [[[1449, 440], [1505, 346], [1520, 334], [1549, 336], [1552, 520], [1526, 525], [1450, 500]], 8], // punto de mira
  [[[828, 370], [978, 370], [978, 418], [828, 418]], 20], // base de la mira
  [[[798, 258], [925, 258], [925, 296], [798, 296]], 24],
  [[[654, 384], [775, 384], [775, 418], [680, 418]], 15], // alza
  [[[1246, 520], [1306, 520], [1298, 662], [1240, 662]], 21, [0, -110]], // empuñadura delantera (toma el color del guardamanos)
];
// [de, a, centro, radio, radio a lo ancho]
const TUBOS = [[503, 602, 482, 32, 32], [1058, 1100, 480, 52, 52], [1100, 1446, 478, 62, 54], [1446, 1772, 475, 18, 18], [1772, 1876, 475, 25, 25], [766, 980, 328, 42, 40], [980, 1060, 326, 47, 47]];
const cruz = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
function orejas(P) { // triángulos de un perfil, cortando orejas
  const v = P.map((_, i) => i), o = []; let ar = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; ar += a[0] * b[1] - b[0] * a[1]; }
  const s = Math.sign(ar);
  for (let g = 0; v.length > 3 && g < 500; g++) for (let i = 0; i < v.length; i++) {
    const [a, b, c] = [v[(i + v.length - 1) % v.length], v[i], v[(i + 1) % v.length]];
    if (cruz(P[a], P[b], P[c]) * s <= 0) continue;
    if (v.some((q) => q !== a && q !== b && q !== c && cruz(P[a], P[b], P[q]) * s >= 0 && cruz(P[b], P[c], P[q]) * s >= 0 && cruz(P[c], P[a], P[q]) * s >= 0)) continue;
    o.push([a, b, c]); v.splice(i, 1); break;
  }
  o.push([v[0], v[1], v[2]]); return s > 0 ? o : o.map(([a, b, c]) => [a, c, b]);
}
export function fusil() {
  const pos = [], nor = [], uv = [], idx = [];
  const pt = (x, y, z, n, u = [0, 0]) => { pos.push((x - OX) * PX, (OY - y) * PX, z * PX); nor.push(...n); uv.push((x + u[0] - CAJA[0]) / CAJA[2], (y + u[1] - CAJA[1]) / CAJA[3]); return pos.length / 3 - 1; };
  // el triángulo, con su cara hacia n
  const tri = (a, b, c, n) => {
    const p = (i, k) => pos[i * 3 + k], u = [0, 1, 2].map((k) => p(b, k) - p(a, k)), v = [0, 1, 2].map((k) => p(c, k) - p(a, k));
    const d = (u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2]; if (d >= 0) idx.push(a, b, c); else idx.push(a, c, b);
  };
  for (const [P, w, u] of PERFILES) {
    const T = orejas(P), cx = P.reduce((s, p) => s + p[0], 0) / P.length, cy = P.reduce((s, p) => s + p[1], 0) / P.length;
    for (const s of [1, -1]) { const n = [0, 0, s], i0 = P.map(([x, y]) => pt(x, y, w * s, n, u)); for (const t of T) tri(i0[t[0]], i0[t[1]], i0[t[2]], n); }
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); let n = [(b[1] - a[1]) / l, (b[0] - a[0]) / l, 0];
      if (n[0] * ((a[0] + b[0]) / 2 + n[0] - cx) - n[1] * ((a[1] + b[1]) / 2 - n[1] - cy) < 0 && T.length) n = n.map((v) => -v);
      // hacia afuera: un paso en esa dirección tiene que salir del perfil
      const mx = (a[0] + b[0]) / 2 + n[0] * 2, my = (a[1] + b[1]) / 2 - n[1] * 2, dentro = P.reduce((q, p, k) => { const r = P[(k + 1) % P.length]; return (p[1] > my) !== (r[1] > my) && mx < ((r[0] - p[0]) * (my - p[1])) / (r[1] - p[1]) + p[0] ? !q : q; }, false);
      if (dentro) n = n.map((v) => -v);
      const q = [pt(...a, w, n, u), pt(...b, w, n, u), pt(...b, -w, n, u), pt(...a, -w, n, u)]; tri(q[0], q[1], q[2], n); tri(q[0], q[2], q[3], n);
    }
  }
  const N = 8;
  for (const [x0, x1, y, r, rz] of TUBOS) {
    const an = (i) => { const t = ((i + 0.5) / N) * Math.PI * 2; return [Math.cos(t), Math.sin(t)]; };
    for (let i = 0; i < N; i++) {
      const [c0, s0] = an(i), [c1, s1] = an(i + 1), n0 = [0, c0, s0], n1 = [0, c1, s1], k = 0.93; // la foto, un poco adentro del filo
      const v = (x, c, s, n) => { const j = pt(x, y - c * r, s * rz, n); uv[j * 2 + 1] = (y - c * r * k - CAJA[1]) / CAJA[3]; return j; };
      const q = [v(x0, c0, s0, n0), v(x1, c0, s0, n0), v(x1, c1, s1, n1), v(x0, c1, s1, n1)], m = [0, c0 + c1, s0 + s1]; tri(q[0], q[1], q[2], m); tri(q[0], q[2], q[3], m);
    }
    for (const [x, s] of [[x0, -1], [x1, 1]]) { const n = [s, 0, 0], I = Array.from({ length: N }, (_, i) => { const [c, d] = an(i); return pt(x, y - c * r, d * rz, n, [-s * 6, 0]); }); for (let i = 1; i + 1 < N; i++) tri(I[0], I[i], I[i + 1], n); }
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), uv: new Float32Array(uv), idx: new Uint16Array(idx) };
}
// dónde agarra cada mano (en la malla) y hacia dónde va su pulgar: la derecha en la empuñadura, la izquierda envuelve el guardamano por debajo
const P = (x, y, z = 0) => [(x - OX) * PX, (OY - y) * PX, z * PX];
export const AGARRE = { der: P(655, 690), izq: P(1230, 530, 30), boca: P(1877, 475), culata: P(130, 560) };
