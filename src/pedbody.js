// Cuerpo de la gente de la calle, del mismo molde que el protagonista (hero.js): tronco, brazos, piernas y
// cuello son superficies de anillos que se doblan como piel y tela, con el mismo esqueleto de 14 huesos y las
// mismas capturas de movimiento. Es una sola geometría para todos: el color de cada parte (piel, camisa,
// pantalón, pelo, zapatos…) y el diseño de la camisa los pone el sombreador de crowd.js con los datos de
// cada persona. Por eso cada vértice lleva su zona (aZone) y sus dos huesos con el peso del segundo.
// Tiene menos anillos y segmentos que el protagonista: va repetida en cien personas (unos 1500 triángulos).
// Mira hacia +x; los pies apoyan en y = 0.
import * as THREE from 'three';

// huesos: nombre, padre, posición de la articulación de pie (igual que hero.js, así sirven sus animaciones)
export const PED_BONES = [
  ['hips', -1, 0, 0.95, 0],
  ['spine', 0, 0, 1.05, 0],
  ['chest', 1, 0, 1.27, 0],
  ['head', 2, 0, 1.6, 0],
  ['armL', 2, 0, 1.47, -0.245], ['foreL', 4, 0, 1.2, -0.25],
  ['armR', 2, 0, 1.47, 0.245], ['foreR', 6, 0, 1.2, 0.25],
  ['thighL', 0, 0, 0.93, -0.12], ['shinL', 8, 0, 0.52, -0.12], ['footL', 9, 0, 0.1, -0.12],
  ['thighR', 0, 0, 0.93, 0.12], ['shinR', 11, 0, 0.52, 0.12], ['footR', 12, 0, 0.1, 0.12],
];
export const PB = Object.fromEntries(PED_BONES.map((b, i) => [b[0], i]));

// zonas (el sombreador elige el color de cada una con los datos de la persona)
export const Z = { SKIN: 0, TORSO: 1, PELVIS: 2, HAIR: 3, BEARD: 4, SHOE: 5, SOLE: 6, FADE: 7, DARK: 8, TEETH: 9, SKIND: 10, ARM: 11, LEG: 12, NECK: 13, BROW: 14 };
export const HEAD_Y = 1.785; // centro de la cabeza

const smoothW = (y, top, bottom) => { let t = (top - y) / (top - bottom); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
const torsoW = (y) => (y > 1.26 ? [PB.spine, PB.chest, 1 - smoothW(y, 1.34, 1.2)] : [PB.hips, PB.spine, 1 - smoothW(y, 1.11, 0.99)]);
const limbW = (a, b, top, bottom) => (y) => [a, b, smoothW(y, top, bottom)];
const one = (bone) => () => [bone, bone, 0];

// anillo: [y, radio adelante (x+), radio atrás (x−), radio a los lados (z), tono (1 = blanco)]
const TORSO = [
  [0.892, 0.115, 0.1, 0.155, 0.8], [0.885, 0.185, 0.165, 0.232, 0.9], [0.9, 0.188, 0.166, 0.232, 1],
  [0.99, 0.2, 0.158, 0.222, 1], [1.11, 0.232, 0.15, 0.212, 1], [1.21, 0.228, 0.15, 0.211, 1],
  [1.3, 0.205, 0.154, 0.216, 1], [1.38, 0.182, 0.156, 0.222, 1], [1.45, 0.155, 0.14, 0.214, 1],
  [1.51, 0.12, 0.114, 0.2, 1], [1.545, 0.09, 0.086, 0.13, 1], [1.56, 0.078, 0.076, 0.085, 1],
];
const PELVIS = [[0.79, 0.06, 0.06, 0.06, 1], [0.84, 0.125, 0.125, 0.16, 1], [0.93, 0.138, 0.143, 0.195, 1], [1.03, 0.12, 0.13, 0.17, 1]];
const NECK = [[1.53, 0.078, 0.078, 0.082, 1], [1.575, 0.074, 0.074, 0.078, 1], [1.578, 0.057, 0.057, 0.06, 1], [1.66, 0.056, 0.058, 0.057, 1], [1.7, 0.05, 0.055, 0.055, 1]];
const ARM = [
  [1.535, 0.028, 0.028, 0.028, 1], [1.505, 0.062, 0.064, 0.062, 1], [1.42, 0.07, 0.072, 0.069, 1], [1.31, 0.069, 0.07, 0.068, 1],
  [1.3, 0.05, 0.05, 0.049, 1], [1.2, 0.047, 0.05, 0.046, 1], [1.1, 0.047, 0.044, 0.043, 1], [0.99, 0.036, 0.032, 0.033, 1], [0.94, 0.03, 0.026, 0.026, 1],
];
const LEG = [
  [1.0, 0.1, 0.1, 0.098, 1], [0.84, 0.097, 0.097, 0.094, 1], [0.68, 0.086, 0.083, 0.082, 1], [0.53, 0.075, 0.07, 0.071, 1],
  [0.4, 0.07, 0.073, 0.07, 1], [0.25, 0.063, 0.066, 0.064, 1], [0.13, 0.061, 0.062, 0.062, 1], [0.104, 0.045, 0.045, 0.045, 1],
];

function buildPed() {
  const P = [], N = [], C = [], ZN = [], BI = [], BW = [], I = [];
  const count = () => P.length / 3;
  const v = new THREE.Vector3(), n = new THREE.Vector3(), m3 = new THREE.Matrix3(), col = new THREE.Color();
  const push = (x, y, z, nx, ny, nz, c, zone, wfn) => {
    P.push(x, y, z); N.push(nx, ny, nz); C.push(c.r, c.g, c.b); ZN.push(zone);
    const [a, b, t] = wfn(y);
    BI.push(a, b); BW.push(t);
  };
  // geometría de Three.js transformada por una matriz, de una zona y un hueso
  const part = (geo, mat, zone, bone, tint = '#ffffff') => {
    const p = geo.attributes.position, nn = geo.attributes.normal, base = count();
    m3.getNormalMatrix(mat);
    col.set(tint);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(mat);
      n.fromBufferAttribute(nn, i).applyMatrix3(m3).normalize();
      push(v.x, v.y, v.z, n.x, n.y, n.z, col, zone, one(bone));
    }
    if (geo.index) for (let i = 0; i < geo.index.count; i++) I.push(base + geo.index.getX(i));
    else for (let i = 0; i < p.count; i++) I.push(base + i);
  };
  // superficie de anillos alrededor de (x0, z0), con tapas; las normales se calculan al final
  const loft = (rings, seg, x0, z0, zone, wfn) => {
    const base = count(), f = rings[0], l = rings[rings.length - 1], dn = f[0] > l[0];
    col.setRGB(f[4], f[4], f[4]); push(x0, f[0] + (dn ? 0.006 : -0.006), z0, 0, dn ? 1 : -1, 0, col, zone, wfn);
    col.setRGB(l[4], l[4], l[4]); push(x0, l[0] + (dn ? -0.006 : 0.006), z0, 0, dn ? -1 : 1, 0, col, zone, wfn);
    for (const [y, rf, rb, rz, t] of rings) {
      col.setRGB(t, t, t);
      for (let j = 0; j < seg; j++) {
        const a = (j / seg) * Math.PI * 2, ca = Math.cos(a);
        push(x0 + (ca >= 0 ? rf : rb) * ca, y, z0 + rz * Math.sin(a), 0, 0, 0, col, zone, wfn);
      }
    }
    const r0 = base + 2;
    for (let r = 0; r < rings.length - 1; r++) for (let j = 0; j < seg; j++) {
      const a = r0 + r * seg + j, b = r0 + r * seg + ((j + 1) % seg), c = a + seg, d = b + seg;
      if (rings[r][0] <= rings[r + 1][0]) I.push(a, c, b, b, c, d); else I.push(a, b, c, b, d, c);
    }
    const lastR = r0 + (rings.length - 1) * seg;
    for (let j = 0; j < seg; j++) {
      const jn = (j + 1) % seg;
      if (dn) { I.push(base, r0 + jn, r0 + j); I.push(base + 1, lastR + j, lastR + jn); }
      else { I.push(base, r0 + j, r0 + jn); I.push(base + 1, lastR + jn, lastR + j); }
    }
    loftRanges.push([base, count()]);
  };
  const loftRanges = [];
  const M = (x, y, z, sx, sy, sz, rz = 0, ry = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));
  const ico1 = new THREE.IcosahedronGeometry(0.5, 1), ico0 = new THREE.IcosahedronGeometry(0.5, 0);
  const hemi = new THREE.SphereGeometry(0.5, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2);
  const box = new THREE.BoxGeometry(1, 1, 1), cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);

  // ---- tronco, cadera y cuello
  loft(PELVIS, 8, 0, 0, Z.PELVIS, one(PB.hips));
  loft(TORSO, 12, 0, 0, Z.TORSO, torsoW);
  loft(NECK, 7, 0.012, 0, Z.NECK, limbW(PB.chest, PB.head, 1.62, 1.58));
  // ---- cabeza: cara, mentón de piel; la barba es una capa aparte que se esconde si no hay barba
  const hy = HEAD_Y;
  part(ico1, M(0, hy, 0, 0.23, 0.265, 0.2), Z.SKIN, PB.head);
  part(ico1, M(-0.03, hy, 0, 0.222, 0.2, 0.208), Z.FADE, PB.head); // lados y nuca
  part(hemi, M(-0.012, hy + 0.012, 0, 0.25, 0.29, 0.218, 0.5), Z.HAIR, PB.head); // arriba
  part(ico1, M(0.035, hy - 0.085, 0, 0.17, 0.12, 0.165), Z.SKIN, PB.head); // mentón y quijada
  part(ico1, M(0.0, hy - 0.04, 0, 0.17, 0.135, 0.212), Z.BEARD, PB.head); // patillas
  part(ico1, M(0.042, hy - 0.1, 0, 0.195, 0.152, 0.184), Z.BEARD, PB.head); // barba
  part(ico0, M(0.112, hy - 0.058, 0, 0.034, 0.026, 0.09), Z.BEARD, PB.head); // bigote
  part(box, M(0.125, hy - 0.07, 0, 0.008, 0.009, 0.042), Z.TEETH, PB.head, '#efe9de'); // la sonrisa
  part(ico0, M(0.112, hy - 0.022, 0, 0.05, 0.062, 0.042), Z.SKIND, PB.head); // nariz
  for (const s of [-1, 1]) {
    part(ico0, M(0.0, hy - 0.005, s * 0.1, 0.035, 0.06, 0.026), Z.SKIND, PB.head); // orejas
    part(ico0, M(0.104, hy + 0.005, s * 0.04, 0.02, 0.018, 0.026), Z.DARK, PB.head, '#17110d'); // ojos
    part(box, M(0.106, hy + 0.03, s * 0.042, 0.014, 0.012, 0.05), Z.BROW, PB.head); // cejas
  }
  // ---- brazos y manos
  for (const [arm, fore, s] of [[PB.armL, PB.foreL, -1], [PB.armR, PB.foreR, 1]]) {
    loft(ARM, 7, 0, s * 0.247, Z.ARM, limbW(arm, fore, 1.27, 1.15));
    part(ico1, M(0.008, 0.875, s * 0.252, 0.085, 0.15, 0.05, 0.12), Z.SKIN, fore);
  }
  // ---- piernas y zapatos
  for (const [th, sh, ft, s] of [[PB.thighL, PB.shinL, PB.footL, -1], [PB.thighR, PB.shinR, PB.footR, 1]]) {
    loft(LEG, 7, 0, s * 0.12, Z.LEG, limbW(th, sh, 0.62, 0.45));
    part(ico1, M(0.058, 0.07, s * 0.12, 0.29, 0.14, 0.112, 0.06), Z.SHOE, ft);
    part(cyl, M(0.058, 0.014, s * 0.12, 0.295, 0.028, 0.116), Z.SOLE, ft);
  }
  [ico1, ico0, hemi, box, cyl].forEach((g) => g.dispose());

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute('aZone', new THREE.Float32BufferAttribute(ZN, 1));
  g.setAttribute('aBone', new THREE.Float32BufferAttribute(BI, 2));
  g.setAttribute('aBW', new THREE.Float32BufferAttribute(BW, 1));
  g.setIndex(I);
  // normales de las superficies de anillos (las piezas ya traen las suyas)
  const tmp = new THREE.BufferGeometry();
  tmp.setAttribute('position', g.attributes.position);
  tmp.setIndex(I);
  tmp.computeVertexNormals();
  const tn = tmp.attributes.normal, gn = g.attributes.normal;
  for (const [a, b] of loftRanges) for (let i = a; i < b; i++) gn.setXYZ(i, tn.getX(i), tn.getY(i), tn.getZ(i));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.6);
  return g;
}

let geo = null;
export const pedGeometry = () => (geo ??= buildPed());

// ---------- lo que se lleva encima, en la posición de reposo del cuerpo (crowd.js lo pone con la matriz de su hueso)
// manto que baja desde el cuello: sube cerrado, se abre sobre los hombros y cae recto hasta y0
const capa = (y0, r0) => new THREE.LatheGeometry([
  [0.335, y0 - 0.002], [r0, y0], [r0 - 0.012, y0 + 0.2], [0.345, 1.42], [0.338, 1.5], [0.3, 1.56], [0.2, 1.6], [0.1, 1.625], [0.095, 1.63],
].map(([r, y]) => new THREE.Vector2(r, y)), 16);
const pieces = (fn) => {
  const P = [], N = [], C = [], I = [];
  const v = new THREE.Vector3(), n = new THREE.Vector3(), m3 = new THREE.Matrix3(), col = new THREE.Color();
  const add = (geo, mat, tint = '#ffffff') => {
    const p = geo.attributes.position, nn = geo.attributes.normal, base = P.length / 3;
    m3.getNormalMatrix(mat); col.set(tint);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(mat); n.fromBufferAttribute(nn, i).applyMatrix3(m3).normalize();
      P.push(v.x, v.y, v.z); N.push(n.x, n.y, n.z); C.push(col.r, col.g, col.b);
    }
    if (geo.index) for (let i = 0; i < geo.index.count; i++) I.push(base + geo.index.getX(i));
    else for (let i = 0; i < p.count; i++) I.push(base + i);
  };
  fn(add);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I);
  g.computeBoundingSphere();
  return g;
};
const Mx = (x, y, z, sx, sy, sz, rz = 0, rx = 0, ry = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
  new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));
const DK = '#2a2a2a';
let acc = null;
export function pedAccessories() {
  if (acc) return acc;
  const ico1 = new THREE.IcosahedronGeometry(0.5, 1), ico0 = new THREE.IcosahedronGeometry(0.5, 0);
  const hemi = new THREE.SphereGeometry(0.5, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2);
  const box = new THREE.BoxGeometry(1, 1, 1), cyl12 = new THREE.CylinderGeometry(0.5, 0.5, 1, 12), cone8 = new THREE.ConeGeometry(0.5, 1, 8);
  const hy = HEAD_Y;
  acc = {
    // pelo largo: cae por la espalda y a los lados de la cara
    hairL: pieces((add) => {
      add(ico1, Mx(-0.07, hy - 0.08, 0, 0.17, 0.4, 0.23));
      for (const s of [-1, 1]) add(ico1, Mx(-0.01, hy - 0.06, s * 0.1, 0.13, 0.3, 0.06, 0.15));
    }),
    // gorra con visera
    cap: pieces((add) => {
      add(hemi, Mx(-0.008, hy + 0.045, 0, 0.258, 0.25, 0.226, 0.12));
      add(cyl12, Mx(0.14, hy + 0.06, 0, 0.17, 0.012, 0.2, -0.12));
      add(box, Mx(-0.01, hy + 0.049, 0, 0.262, 0.018, 0.232), '#d8d8d8'); // costura
    }),
    // sombrero de paja toquilla
    hat: pieces((add) => {
      add(cyl12, Mx(0, hy + 0.075, 0, 0.42, 0.014, 0.42));
      add(cyl12, Mx(0, hy + 0.13, 0, 0.24, 0.11, 0.24));
      add(cyl12, Mx(0, hy + 0.1, 0, 0.245, 0.025, 0.245), DK);
    }),
    // gafas de sol
    glasses: pieces((add) => {
      for (const s of [-1, 1]) {
        add(ico1, Mx(0.118, hy + 0.006, s * 0.044, 0.016, 0.04, 0.058));
        add(box, Mx(0.06, hy + 0.018, s * 0.098, 0.12, 0.008, 0.006)); // patas
      }
      add(box, Mx(0.124, hy + 0.016, 0, 0.008, 0.008, 0.03));
    }),
    // cartera al costado con la tira cruzada
    bag: pieces((add) => {
      add(box, Mx(0.0, 0.97, 0.255, 0.24, 0.19, 0.07));
      add(box, Mx(0.205, 1.25, 0.04, 0.02, 0.62, 0.035, 0, -0.78));
      add(box, Mx(-0.17, 1.25, 0.04, 0.02, 0.62, 0.035, 0, -0.78));
    }),
    // en los cuerpos 3D (peatones3d.js) la correa y los tirantes van pintados sobre la ropa, y aquí queda solo lo que cuelga
    bolso: pieces((add) => add(box, Mx(0.0, 0.97, 0.255, 0.24, 0.19, 0.07))),
    mochila: pieces((add) => { add(box, Mx(-0.245, 1.22, 0, 0.16, 0.42, 0.32)); add(box, Mx(-0.315, 1.11, 0, 0.06, 0.17, 0.26)); }),
    // mochila en la espalda con sus tirantes
    pack: pieces((add) => {
      add(box, Mx(-0.245, 1.22, 0, 0.16, 0.42, 0.32));
      add(box, Mx(-0.315, 1.11, 0, 0.06, 0.17, 0.26));
      for (const s of [-1, 1]) add(box, Mx(0.13, 1.35, s * 0.11, 0.02, 0.3, 0.05, 0.35), DK);
    }),
    phone: pieces((add) => add(box, Mx(0.035, 0.855, 0.25, 0.075, 0.15, 0.03))),
    // paraguas: el origen es la mano; bastón, tela y punta
    umb: pieces((add) => {
      add(box, Mx(0, 0.5, 0, 0.025, 1.0, 0.025), DK);
      add(cone8, Mx(0, 1.1, 0, 1.3, 0.3, 1.3));
      add(box, Mx(0, 1.28, 0, 0.03, 0.08, 0.03), DK);
    }),
    // falda o la parte de abajo del vestido
    skirt: pieces((add) => add(new THREE.CylinderGeometry(0.19, 0.29, 0.37, 12), Mx(0.01, 0.735, 0, 0.86, 1, 1))), // nace por dentro de la blusa
    // ---- vestimenta indígena de la Sierra (mercados)
    // sombrero de paño: copa redondeada, ala corta y cinta
    felt: pieces((add) => {
      add(cyl12, Mx(0, hy + 0.072, 0, 0.44, 0.012, 0.42));
      add(new THREE.CylinderGeometry(0.46, 0.5, 1, 12), Mx(0, hy + 0.13, 0, 0.245, 0.11, 0.235));
      add(hemi, Mx(0, hy + 0.183, 0, 0.226, 0.07, 0.216));
      add(cyl12, Mx(0, hy + 0.094, 0, 0.252, 0.03, 0.242), DK);
    }),
    // trenza larga por la espalda, desde la nuca (va con el pecho, así no sigue los giros de la cabeza)
    braid: pieces((add) => {
      // va por encima del chal o del poncho (todas las que la llevan tienen uno): sigue el perfil del manto
      const PR = [[1.63, 0.095], [1.6, 0.2], [1.56, 0.3], [1.5, 0.338], [1.42, 0.345], [1.15, 0.388], [0.95, 0.4]];
      const capeR = (y) => { for (let k = 1; k < PR.length; k++) if (y >= PR[k][0]) { const [y0, r0] = PR[k - 1], [y1, r1] = PR[k]; return r1 + (r0 - r1) * (y - y1) / (y0 - y1); } return 0.4; };
      const back = (y) => Math.min(-0.1 - Math.max(0, y - 1.56) * 0.12, 0.03 - 0.7 * capeR(y) - 0.018);
      for (let k = 0; k < 11; k++) {
        const y = 1.73 - k * 0.058;
        add(ico0, Mx(back(y) - 0.012, y, (k % 2 ? 1 : -1) * 0.008, 0.05, 0.075, 0.05 - k * 0.0015, 0, 0, (k % 2 ? 1 : -1) * 0.5));
      }
      add(ico1, Mx(back(1.08) - 0.01, 1.085, 0, 0.026, 0.032, 0.026), '#c8321e'); // la cinta del final
    }),
    // falda larga hasta la pantorrilla
    longskirt: pieces((add) => {
      add(new THREE.CylinderGeometry(0.19, 0.32, 0.75, 12), Mx(0.01, 0.545, 0, 0.88, 1, 1));
      add(new THREE.CylinderGeometry(0.318, 0.322, 0.035, 12, 1, true), Mx(0.01, 0.2, 0, 0.88, 1, 1), '#7a4f9a'); // ribete
    }),
    // chal o rebozo sobre los hombros y la parte de arriba de los brazos (un manto que baja desde el cuello)
    shawl: pieces((add) => {
      add(capa(1.15, 0.36), Mx(0.03, 0, 0, 0.68, 1, 1));
      add(new THREE.CylinderGeometry(0.362, 0.37, 0.05, 16, 1, true), Mx(0.03, 1.15, 0, 0.68, 1, 1), '#8a8a8a'); // flecos
    }),
    // poncho: cae desde el cuello hasta la cadera y cubre los brazos hasta el codo
    poncho: pieces((add) => {
      add(capa(0.95, 0.4), Mx(0.03, 0, 0, 0.7, 1, 1));
      for (const y of [0.99, 1.035]) add(new THREE.CylinderGeometry(0.398, 0.4, 0.018, 16, 1, true), Mx(0.03, y, 0, 0.7, 1, 1), '#3a2a6a');
    }),
    // collares de cuentas, varias vueltas
    necklace: pieces((add) => {
      const tor = new THREE.TorusGeometry(0.5, 0.11, 3, 12);
      for (let k = 0; k < 3; k++) {
        const r = 0.19 + k * 0.014;
        add(tor, new THREE.Matrix4().makeTranslation(0.02, 1.535 - k * 0.02, 0).multiply(new THREE.Matrix4().makeRotationZ(-0.3))
          .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)).multiply(new THREE.Matrix4().makeScale(r, r * 1.05, 0.2)));
      }
      tor.dispose();
    }),
  };
  [ico1, ico0, hemi, box, cyl12, cone8].forEach((g) => g.dispose());
  return acc;
}
