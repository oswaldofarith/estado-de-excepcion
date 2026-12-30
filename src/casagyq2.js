// La casa de tres pisos de Guayas y Quil 2, sobre la calle Rumiñahui (-2.2782959, -79.8814283): el cerramiento de
// piedra con el portón verde oliva y las ventanas ovaladas, el balcón rosado con sus maceteros, los dos aleros de teja,
// las ventanas azules de esquina, la cubierta de zinc y el tanque azul en la terraza de atrás.
// El modelo salió de una lámina de referencia (frente, lado, atrás y planta) con Tripo H3.1; pipeline/casa-gyq2 lo
// aligera, lo lleva a metros y le rehace el dibujo. Hay dos: el de cerca (19 mil triángulos, dibujo de 3072) y el
// ligero (9 mil, 1536), que es el único que baja el teléfono y el que se ve de lejos en la computadora.
// El lote estaba vacío en el mapa. ?en=casagyq2 empieza en la vereda de enfrente.
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { Builder, PRIM, M } from './geom.js';
import { glowMat, haloMat } from './fx.js';
import { heightAt } from './terrain.js';
import { decodePart } from './car3d.js';

// el marco: A es un punto del eje de la Rumiñahui, s corre por la calle (hacia la derecha de quien mira la fachada)
// y t se aleja de ella. La calzada llega a t = 4 y la vereda a t = 5,7.
const A = [193.8, 9562.1], U = [0.82578, 0.56399], N = [U[1], -U[0]];
const X = (s, t) => A[0] + U[0] * s + N[0] * t, Z = (s, t) => A[1] + U[1] * s + N[1] * t;
// el centro del frente y las medidas de la casa: 8 m de ancho, 19,6 de fondo y 12,5 hasta la cumbrera
const S0 = 37.5, T0 = 5.8, ANCHO = 8.05, FONDO = 19.6, PISO = 0.1;
export const CASA_GYQ2 = { A, U, N, S0, T0, ANCHO, FONDO, ALTO: 12.5, X, Z };
const PORTON = [-2.51, 0.61]; // de dónde a dónde va el portón, desde el centro del frente
const CERCA = 45; // m hasta donde se ve el modelo de cerca (computadora)

export function casaGyq2(north, h) {
  const w = north.world, lm = north.lm;
  const rect = (s0, s1, t0, t1) => h.ccw([X(s0, t0), Z(s0, t0), X(s1, t0), Z(s1, t0), X(s1, t1), Z(s1, t1), X(s0, t1), Z(s0, t1)]);
  const m = ANCHO / 2, cs = S0, ct = T0 + FONDO / 2;
  // el lote queda libre de árboles, postes y monte, y también el paso del portón en la vereda
  w.exclusions.push({ x: X(cs, ct), z: Z(cs, ct), r: 14, p: rect(S0 - m - 0.6, S0 + m + 0.6, T0 - 0.1, T0 + FONDO + 0.4) });
  w.exclusions.push({ x: X(S0 - 0.95, 4.8), z: Z(S0 - 0.95, 4.8), r: 2.2 });
  // paredes: el cerramiento va por todo el borde del lote
  north.solid(rect(S0 - m, S0 + m, T0, T0 + FONDO));
  north.site('casa-gyq2', X(cs, ct), Z(cs, ct), 15, () => build(north));
  // en la vereda de enfrente, en diagonal al portón (main.js suma 25 m)
  lm.pos.casagyq2 = [X(S0 - 5, -4.9) - 25, Z(S0 - 5, -4.9) - 25];
}

// ---- los modelos: se bajan la primera vez que uno se acerca
const datos = {}; // archivo → { geo, mat } | promesa
const LUZ = 1.4;
const matCasa = (map) => { const m = new THREE.MeshLambertMaterial({ map, vertexColors: true }); m.color.setScalar(LUZ); return m; };
export function decodeCasa(j) {
  const p = decodePart(j.parts.casa), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(p.nrm, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(p.uv, 2));
  // el dibujo ya trae las sombras de los aleros: en la mañana, con la fachada a la sombra, se veía muy apagada. Las
  // paredes reciben algo más de luz (la fachada más), y los techos se quedan igual (LUZ es el tope, en matCasa)
  const n = p.pos.length / 3, c = new Uint8Array(n * 3);
  for (let i = 0; i < n; i++) {
    const pared = 1 - Math.min(1, Math.abs(p.nrm[i * 3 + 1])), k = 1 + pared * (0.14 + (LUZ - 1.14) * Math.max(0, p.nrm[i * 3 + 2]));
    c.fill(Math.min(255, Math.round((k / LUZ) * 255)), i * 3, i * 3 + 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3, true));
  g.setIndex(new THREE.BufferAttribute(p.idx, 1));
  g.computeBoundingSphere();
  return g;
}
function trae(f) {
  if (typeof document === 'undefined') return Promise.resolve(null); // pruebas en Node
  return (datos[f] ||= Promise.all([
    fetch(`./casas3d/${f}.json`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }),
    new THREE.TextureLoader().loadAsync(`./casas3d/${f}.webp`),
    MeshoptDecoder.ready,
  ]).then(([j, map]) => {
    map.flipY = false;
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    return { geo: decodeCasa(j), mat: matCasa(map) };
  }).catch(() => { delete datos[f]; return null; })); // sin señal: se intenta la próxima vez que se acerque
}
function pieza(north, d) {
  const o = new THREE.Mesh(d.geo, d.mat);
  o.userData.own = true; // al alejarse suelta la memoria del dibujo (three.js lo vuelve a subir si uno regresa)
  if (!north.lowSpec) { o.castShadow = true; o.receiveShadow = true; }
  o.matrixAutoUpdate = false;
  return o;
}

function build(north) {
  const g = new THREE.Group();
  const y = heightAt(X(S0, T0), Z(S0, T0));
  g.position.set(X(S0, T0), y, Z(S0, T0));
  g.rotation.y = -Math.atan2(U[1], U[0]); // x hacia la derecha de quien mira la fachada, z hacia la calle
  const low = !!north.lowSpec;

  const lod = new THREE.LOD();
  lod.position.y = PISO;
  g.add(lod);
  if (low) trae('casa_gyq2-l').then((d) => { if (d) lod.addLevel(pieza(north, d), 0); });
  else {
    trae('casa_gyq2-l').then((d) => { if (d) lod.addLevel(pieza(north, d), lod.levels.length ? CERCA : 0); });
    trae('casa_gyq2').then((d) => {
      if (!d) return;
      for (const l of lod.levels) l.distance = CERCA;
      lod.addLevel(pieza(north, d), 0);
    });
  }

  // la entrada: la losa del portón sobre la vereda, con su grada a cada lado, y el zócalo bajo el cerramiento
  const b = new Builder();
  const box = (x0, x1, z0, z1, y0, y1, c) => b.addGeometry(PRIM.box, M((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0), c);
  const [p0, p1] = PORTON;
  box(p0 + 0.1, p1 - 0.1, -0.35, 1.72, 0.02, 0.215, '#a9a59b');
  box(p0 - 0.35, p0 + 0.1, 0, 0.95, 0.02, 0.24, '#9b978d');
  box(p1 - 0.1, p1 + 0.35, 0, 0.95, 0.02, 0.24, '#9b978d');
  box(-ANCHO / 2 + 0.03, ANCHO / 2 - 0.03, -FONDO + 0.05, -0.05, -0.3, PISO + 0.02, '#8d897f');
  g.add(north.mesh(b));

  // de noche: los dos faroles del tercer piso y los dos focos bajo el balcón
  const gl = new Builder(), halos = [];
  for (const [x, yy, z, r] of [[-1.84, 10.76, -1.72, 0.05], [1.845, 10.78, -1.72, 0.05], [-1.87, 3.98, -1.9, 0.06], [1.85, 3.98, -1.9, 0.06]]) {
    gl.addGeometry(PRIM.box, M(x, yy + PISO, z, r * 1.6, r * 2, r * 1.6), '#ffe9bd');
    halos.push([x, yy + PISO, z + 0.2]);
  }
  g.add(new THREE.Mesh(gl.build(), glowMat));
  const hg = new THREE.PlaneGeometry(1.5, 1.5), im = new THREE.InstancedMesh(hg, haloMat, halos.length);
  halos.forEach((p, i) => im.setMatrixAt(i, new THREE.Matrix4().makeTranslation(...p)));
  g.add(im);
  // y dos cuartos con la luz prendida: la ventana derecha del tercer piso y la puerta izquierda del balcón (del
  // resplandor solo se usa el centro, para que llene la ventana sin salirse)
  const vs = [], uv = [], ix = [];
  for (const [x0, x1, y0, y1, z] of [[0.95, 3.75, 9.66, 10.66, -2.14], [-2.45, -0.88, 5.5, 6.95, -3.1]]) {
    const k = vs.length / 3;
    vs.push(x0, y0 + PISO, z, x1, y0 + PISO, z, x1, y1 + PISO, z, x0, y1 + PISO, z);
    uv.push(0.32, 0.4, 0.68, 0.4, 0.68, 0.6, 0.32, 0.6);
    ix.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(vs, 3));
  lg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  lg.setIndex(ix);
  g.add(new THREE.Mesh(lg, haloMat));
  return g;
}
