// Lugares icónicos del centro, modelados a mano de forma simplificada (arte original).
import * as THREE from 'three';
import { Builder, PRIM, M, box, cyl } from './geom.js';
import { heightAt } from './terrain.js';

const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
const glassMat = new THREE.MeshPhongMaterial({ vertexColors: true, transparent: true, opacity: 0.78, shininess: 90, specular: '#ffffff' });

// posiciones de respaldo (coordenadas locales del pipeline) por si un POI no aparece
const FALLBACK = {
  morisca: [345.2, 442.9], rotonda: [475.7, 98], perla: [849.3, -583.2], faro: [890, -1196.5],
  sagrado: [-26.7, -1270.1], proceres: [-468.7, -209], bolivar: [33.8, 328.9], seminario: [39.4, 336.1],
  olmedo: [105.3, 965.5], sucre: [268.3, 341],
};
const FIND = {
  morisca: /Torre Morisca/i, rotonda: /Monumento La Rotonda/i, perla: /La Perla/i, faro: /Faro del Cerro Santa Ana/i,
  sagrado: /Sagrado Coraz/i, proceres: /Columna de los Pr[oó]ceres/i, bolivar: /^Sim[oó]n Bol[ií]var$/i, seminario: /^Parque Seminario$/i,
  olmedo: /Monumento a Jos[eé] Joaqu[ií]n de Olmedo/i, sucre: /Jos[eé] de Sucre/i,
};

export const INFO = [
  { key: 'rotonda', name: 'La Rotonda', desc: 'Hemiciclo del Malecón con el encuentro de Bolívar y San Martín, al final de la avenida 9 de Octubre.', r: 45 },
  { key: 'morisca', name: 'Torre Morisca', desc: 'La torre del reloj del Malecón Simón Bolívar.', r: 35 },
  { key: 'perla', name: 'La Perla', desc: 'La noria del Malecón 2000, junto al río Guayas.', r: 50 },
  { key: 'faro', name: 'Faro del Cerro Santa Ana', desc: 'La cima de Las Peñas, al final de la escalinata de 444 escalones.', r: 45 },
  { key: 'penas', name: 'Las Peñas', desc: 'Barrio histórico de casas de colores al pie del Cerro Santa Ana.', r: 120, at: [880, -930] },
  { key: 'seminario', name: 'Parque Seminario', desc: 'El Parque de las Iguanas, frente a la Catedral.', r: 55 },
  { key: 'catedral', name: 'Catedral Metropolitana', desc: 'La catedral de Guayaquil, frente al Parque Seminario.', r: 35, at: [-52.7, 319.7] },
  { key: 'proceres', name: 'Parque Centenario', desc: 'La Columna de los Próceres del 9 de Octubre, en el corazón del centro.', r: 60 },
  { key: 'sagrado', name: 'Cerro del Carmen', desc: 'El monumento al Sagrado Corazón de Jesús en la cima del cerro.', r: 60 },
  { key: 'cristal', name: 'Palacio de Cristal', desc: 'Antiguo mercado de hierro y vidrio del Malecón, hoy sala de exposiciones.', r: 45, at: [83.5, 1138.5] },
  { key: 'maac', name: 'MAAC', desc: 'Museo Antropológico y de Arte Contemporáneo, en el extremo norte del Malecón.', r: 45, at: [898.3, -769] },
  { key: 'olmedo', name: 'Monumento a Olmedo', desc: 'José Joaquín de Olmedo, al sur del Malecón.', r: 30 },
];

export class Landmarks {
  constructor(scene, world, pois, aerovia, lowSpec) {
    this.scene = scene; this.world = world; this.lowSpec = lowSpec;
    this.pos = {};
    for (const k in FALLBACK) {
      const p = pois.find((p) => FIND[k].test(p.n));
      this.pos[k] = p ? [p.x, p.z] : FALLBACK[k];
    }
    this.info = INFO.map((i) => ({ ...i, x: (i.at || this.pos[i.key] || [0, 0])[0], z: (i.at || this.pos[i.key] || [0, 0])[1] }));
    this.anim = [];
    // reemplazan los edificios genéricos de esa zona
    const ex = { morisca: 9, rotonda: 26, perla: 32, faro: 22, sagrado: 14, proceres: 10, bolivar: 6 };
    for (const k in ex) world.exclusions.push({ x: this.pos[k][0], z: this.pos[k][1], r: ex[k] });
    world.nameHooks.push({ re: /Catedral Metropolitana de Guayaquil/i, fn: (b, g) => g.add(this.cathedral(b)) });
    world.nameHooks.push({ re: /Palacio de Cristal/i, fn: (b, g) => g.add(this.crystalPalace(b)) });

    this.place('morisca', this.torreMorisca());
    this.place('rotonda', this.rotonda(), 0);
    this.place('perla', this.perla());
    this.place('faro', this.faro());
    this.place('sagrado', this.sagrado());
    this.place('proceres', this.proceres());
    this.place('bolivar', this.equestrian(), Math.PI);
    this.place('olmedo', this.statueOnPedestal('#5d4c33', 3.5));
    this.place('sucre', this.statueOnPedestal('#5d4c33', 3));
    this.aerovia(aerovia);
    this.malecon();
    this.boats();
  }

  place(key, obj, ry = 0) {
    const [x, z] = this.pos[key];
    obj.position.set(x, heightAt(x, z), z);
    obj.rotation.y = ry;
    this.scene.add(obj);
    return obj;
  }

  mesh(b, m = mat) { const o = new THREE.Mesh(b.build(), m); o.castShadow = true; o.receiveShadow = true; return o; }

  // ---------- Torre Morisca ----------
  torreMorisca() {
    const b = new Builder();
    const W = '#f5f0e4', S = '#ddd0b6', D = '#2f3a44';
    box(b, 0, 0, 0, 7, 1, 7, S);
    box(b, 0, 1, 0, 4.8, 14, 4.8, W);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(b, sx * 2.3, 1, sz * 2.3, 0.5, 14.5, 0.5, S);
    // ventanas alargadas
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      b.addGeometry(PRIM.box, M(Math.cos(a) * 2.42, 8, Math.sin(a) * 2.42, 0.1, 5, 0.9, -a), D);
    }
    box(b, 0, 15, 0, 5.6, 0.6, 5.6, S);
    box(b, 0, 15.6, 0, 5, 4, 5, W);
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      const cx = Math.cos(a) * 2.52, cz = Math.sin(a) * 2.52;
      b.addGeometry(PRIM.cyl16, M(cx, 17.6, cz, 2.9, 0.12, 2.9, -a, 0, Math.PI / 2), '#222222');
      b.addGeometry(PRIM.cyl16, M(cx * 1.01, 17.6, cz * 1.01, 2.6, 0.14, 2.6, -a, 0, Math.PI / 2), '#fbfbf5');
      b.addGeometry(PRIM.box, M(cx * 1.03, 18.05, cz * 1.03, 0.08, 0.9, 0.12, -a), '#111111');
      b.addGeometry(PRIM.box, M(cx * 1.03 - Math.sin(a) * 0.3, 17.6, cz * 1.03 + Math.cos(a) * 0.3, 0.08, 0.1, 0.7, -a), '#111111');
    }
    box(b, 0, 19.6, 0, 5.5, 0.5, 5.5, S);
    // arcos moriscos del campanario
    box(b, 0, 20.1, 0, 4.4, 3.2, 4.4, W);
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      for (const o of [-1.1, 0, 1.1]) {
        const ox = Math.cos(a) * 2.22 - Math.sin(a) * o, oz = Math.sin(a) * 2.22 + Math.cos(a) * o;
        b.addGeometry(PRIM.box, M(ox, 21.4, oz, 0.1, 2, 0.7, -a), D);
        b.addGeometry(PRIM.cyl8, M(ox, 22.4, oz, 0.7, 0.1, 0.7, -a, 0, Math.PI / 2), D);
      }
    }
    box(b, 0, 23.3, 0, 5, 0.4, 5, S);
    cyl(b, 0, 23.7, 0, 1.6, 1.2, W, 8);
    b.addGeometry(PRIM.hemi, M(0, 24.9, 0, 3.2, 2.6, 3.2), '#e7dcc4');
    b.addGeometry(PRIM.cone8, M(0, 27, 0, 0.5, 1.6, 0.5), '#c9a74a');
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.addGeometry(PRIM.cone4, M(sx * 2.3, 24.2, sz * 2.3, 0.5, 1.4, 0.5), S);
    return this.mesh(b);
  }

  // ---------- La Rotonda ----------
  rotonda() {
    const b = new Builder();
    const stone = '#ebe4d4', step = '#d7cdb8', bronze = '#6a5634';
    b.addGeometry(PRIM.cyl16, M(0, 0.07, 0, 44, 0.14, 44), '#e5ddcb');
    b.addGeometry(PRIM.cyl16, M(4, 0.3, 0, 30, 0.6, 30), step);
    b.addGeometry(PRIM.cyl16, M(4, 0.75, 0, 26, 0.3, 26), stone);
    const R = 12.5, n = 15;
    const cols = [];
    for (let i = 0; i < n; i++) {
      const a = -Math.PI * 0.47 + (i / (n - 1)) * Math.PI * 0.94;
      const x = 4 + Math.cos(a) * R, z = Math.sin(a) * R;
      cols.push([x, z, a]);
      b.addGeometry(PRIM.box, M(x, 1.3, z, 1.5, 0.8, 1.5, -a), step);
      b.addGeometry(PRIM.cyl12, M(x, 5.6, z, 1.05, 8, 1.05), '#f4efe3');
      b.addGeometry(PRIM.box, M(x, 9.8, z, 1.5, 0.5, 1.5, -a), step);
    }
    for (let i = 0; i < n - 1; i++) {
      const [x1, z1] = cols[i], [x2, z2] = cols[i + 1];
      const len = Math.hypot(x2 - x1, z2 - z1);
      const ry = Math.atan2(-(z2 - z1), x2 - x1);
      b.addGeometry(PRIM.box, M((x1 + x2) / 2, 10.6, (z1 + z2) / 2, len + 0.4, 1.3, 1.7, ry), stone);
      b.addGeometry(PRIM.box, M((x1 + x2) / 2, 11.4, (z1 + z2) / 2, len + 0.5, 0.35, 2.0, ry), step);
    }
    // pedestal con los dos libertadores dándose la mano
    box(b, 2, 0.9, 0, 3.2, 4.2, 4.6, '#cfc6b2');
    box(b, 2, 5.1, 0, 3.6, 0.4, 5, step);
    for (const s of [-1, 1]) {
      const z = s * 0.75;
      box(b, 2, 5.5, z, 0.7, 1.6, 0.9, bronze);
      box(b, 2, 7.1, z, 0.8, 1.6, 1.05, bronze);
      b.addGeometry(PRIM.sphere, M(2, 8.3, z, 0.6, 0.65, 0.6), bronze);
      b.addGeometry(PRIM.box, M(2.1, 7.4, -s * 0.05, 0.35, 0.3, 0.9), bronze);
    }
    // faroles
    for (const [x, z] of [[-12, 12], [-12, -12], [18, 15], [18, -15]]) {
      cyl(b, x, 0, z, 0.15, 5, '#2d2d2d', 6);
      b.addGeometry(PRIM.sphere, M(x, 5.2, z, 0.8, 0.8, 0.8), '#fff3c4');
    }
    return this.mesh(b);
  }

  // ---------- La Perla ----------
  perla() {
    const g = new THREE.Group();
    const b = new Builder();
    const steel = '#e8ecef', blue = '#2f6fa8';
    const H = 30, R = 25;
    box(b, 0, 0, 0, 30, 1, 14, '#d4ccbb');
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x0 = sx * 11, z0 = sz * 4.5;
      const len = Math.hypot(x0, H, z0 - sz * 1.8);
      const dirx = -x0 / len, diry = H / len, dirz = (sz * 1.8 - z0) / len;
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dirx, diry, dirz));
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x0 / 2, H / 2 + 0.5, (z0 + sz * 1.8) / 2), q, new THREE.Vector3(0.8, len, 0.8));
      b.addGeometry(PRIM.box, m, blue);
    }
    box(b, 0, 1, 0, 6, 3, 5, '#f2f2f2');
    g.add(this.mesh(b));
    const w = new Builder();
    w.addGeometry(PRIM.cyl12, M(0, 0, 0, 2.4, 4.4, 2.4, 0, Math.PI / 2), steel);
    const seg = 48;
    for (const zz of [-1.4, 1.4]) {
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * Math.PI * 2, a2 = ((i + 1) / seg) * Math.PI * 2;
        const x1 = Math.cos(a) * R, y1 = Math.sin(a) * R, x2 = Math.cos(a2) * R, y2 = Math.sin(a2) * R;
        w.addGeometry(PRIM.box, M((x1 + x2) / 2, (y1 + y2) / 2, zz, Math.hypot(x2 - x1, y2 - y1) + 0.1, 0.6, 0.5, 0, 0, Math.atan2(y2 - y1, x2 - x1)), steel);
      }
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        w.addGeometry(PRIM.box, M(Math.cos(a) * R / 2, Math.sin(a) * R / 2, zz, R, 0.25, 0.25, 0, 0, a), steel);
      }
    }
    const wheel = this.mesh(w);
    wheel.position.y = H + 0.5;
    g.add(wheel);
    // góndolas (siempre derechas)
    const gb = new Builder();
    gb.addGeometry(PRIM.box, M(0, -1.6, 0, 2.2, 2.2, 2.2), '#ffffff');
    gb.addGeometry(PRIM.box, M(0, -1.4, 0, 2.25, 1.0, 2.25), '#3a5a78');
    gb.addGeometry(PRIM.box, M(0, -0.3, 0, 0.15, 0.8, 0.15), '#888888');
    const N = 32;
    const gond = new THREE.InstancedMesh(gb.build(), mat, N);
    const colors = ['#e63946', '#f4a261', '#2a9d8f', '#e9c46a', '#457b9d', '#9b5de5', '#f15bb5', '#00bbf9'];
    for (let i = 0; i < N; i++) gond.setColorAt(i, new THREE.Color(colors[i % colors.length]));
    g.add(gond);
    let ang = 0;
    const tmp = new THREE.Matrix4();
    this.anim.push((dt) => {
      ang += dt * 0.06;
      wheel.rotation.z = ang;
      for (let i = 0; i < N; i++) {
        const a = ang + (i / N) * Math.PI * 2;
        tmp.makeTranslation(Math.cos(a) * R, H + 0.5 + Math.sin(a) * R, 0);
        gond.setMatrixAt(i, tmp);
      }
      gond.instanceMatrix.needsUpdate = true;
    });
    return g;
  }

  // ---------- Faro y capilla del Cerro Santa Ana ----------
  faro() {
    const b = new Builder();
    b.addGeometry(PRIM.cyl16, M(0, 0.4, 0, 30, 0.8, 30), '#d9cfba');
    cyl(b, 0, 0.8, 0, 3, 1.2, '#cfc3aa', 12);
    for (let i = 0; i < 7; i++) cyl(b, 0, 2 + i * 2, 0, 1.75 - i * 0.05, 2, i % 2 ? '#1f5fa8' : '#f7f7f2', 16);
    cyl(b, 0, 16, 0, 2.4, 0.35, '#f7f7f2', 16);
    for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; cyl(b, Math.cos(a) * 2.2, 16.3, Math.sin(a) * 2.2, 0.06, 0.9, '#333333', 6); }
    cyl(b, 0, 16.35, 0, 1.25, 2.1, '#ffe7a3', 8);
    b.addGeometry(PRIM.cone8, M(0, 19.1, 0, 3, 1.8, 3), '#b33a2b');
    b.addGeometry(PRIM.sphere, M(0, 20.1, 0, 0.5, 0.5, 0.5), '#b33a2b');
    // capilla
    const cx = -15, cz = 7;
    box(b, cx, 0, cz, 10, 6.5, 6.5, '#f5f2ea');
    b.addGeometry(PRIM.box, M(cx, 6.5, cz + 1.7, 10.2, 0.3, 3.9, 0, 0.55), '#b85b3a');
    b.addGeometry(PRIM.box, M(cx, 6.5, cz - 1.7, 10.2, 0.3, 3.9, 0, -0.55), '#b85b3a');
    box(b, cx + 5.8, 0, cz, 3, 10, 3, '#f5f2ea');
    b.addGeometry(PRIM.cone4, M(cx + 5.8, 11.2, cz, 3.4, 2.4, 3.4, Math.PI / 4), '#b85b3a');
    box(b, cx + 7.35, 7.4, cz, 0.1, 1.6, 1, '#3b2f2f');
    b.addGeometry(PRIM.box, M(cx + 5.8, 13.2, cz, 0.15, 1.6, 0.15), '#333');
    b.addGeometry(PRIM.box, M(cx + 5.8, 13.4, cz, 0.15, 0.15, 0.9), '#333');
    // asta con bandera de Guayaquil (franjas celeste y blanco)
    cyl(b, 10, 0, -8, 0.12, 12, '#d0d0d0', 6);
    for (let i = 0; i < 5; i++) box(b, 11.6, 10 + i * 0.36, -8, 3, 0.36, 0.05, i % 2 ? '#ffffff' : '#5aa9e6');
    box(b, 11.6, 10.72, -8, 0.6, 0.36, 0.07, '#ffffff');
    const o = this.mesh(b);
    // destello del faro
    const light = new THREE.Mesh(new THREE.SphereGeometry(1.1, 10, 8), new THREE.MeshBasicMaterial({ color: '#fff6c8' }));
    light.position.y = 17.4;
    o.add(light);
    return o;
  }

  // ---------- Sagrado Corazón (Cerro del Carmen) ----------
  sagrado() {
    const b = new Builder();
    const w = '#f6f5f0';
    b.addGeometry(PRIM.cyl16, M(0, 0.3, 0, 24, 0.6, 24), '#d7d0c0');
    box(b, 0, 0.6, 0, 6, 2, 6, '#cfc8b8');
    box(b, 0, 2.6, 0, 4, 6, 4, '#e3ddd0');
    cyl(b, 0, 8.6, 0, 1.6, 7, w, 12, 0.9);
    box(b, 0, 13.6, 0, 1.4, 1.6, 4.8, w); // brazos abiertos
    b.addGeometry(PRIM.sphere, M(0, 16.2, 0, 1.3, 1.5, 1.3), w);
    box(b, 0.75, 13.8, 0, 0.1, 0.7, 0.7, '#c94b4b'); // corazón
    return this.mesh(b);
  }

  // ---------- Columna de los Próceres ----------
  proceres() {
    const b = new Builder();
    const marble = '#f1eee7', bronze = '#5c4a2f';
    box(b, 0, 0, 0, 16, 0.6, 16, '#d6cdbb');
    box(b, 0, 0.6, 0, 12, 0.8, 12, '#cbc1ac');
    box(b, 0, 1.4, 0, 7, 7, 7, marble);
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      const x = Math.cos(a) * 4.4, z = Math.sin(a) * 4.4;
      box(b, x, 1.4, z, 1.6, 1, 1.6, '#cbc1ac');
      box(b, x, 2.4, z, 0.8, 1.6, 1, bronze);
      box(b, x, 4, z, 0.9, 1.5, 1.1, bronze);
      b.addGeometry(PRIM.sphere, M(x, 5.2, z, 0.65, 0.7, 0.65), bronze);
    }
    cyl(b, 0, 8.4, 0, 1.25, 20, marble, 16, 1.05);
    box(b, 0, 28.4, 0, 3, 1, 3, marble);
    box(b, 0, 29.4, 0, 0.9, 2.2, 1.1, bronze);
    b.addGeometry(PRIM.sphere, M(0, 31.1, 0, 0.7, 0.8, 0.7), bronze);
    b.addGeometry(PRIM.box, M(-0.3, 30.6, 1.3, 0.2, 2.4, 1.6, 0, 0.3), bronze); // alas
    b.addGeometry(PRIM.box, M(-0.3, 30.6, -1.3, 0.2, 2.4, 1.6, 0, -0.3), bronze);
    b.addGeometry(PRIM.box, M(0.4, 32.1, 0, 0.18, 1.6, 0.18), bronze); // antorcha
    return this.mesh(b);
  }

  // ---------- Bolívar ecuestre (Parque Seminario) ----------
  equestrian() {
    const b = new Builder();
    const bronze = '#5a4a30';
    box(b, 0, 0, 0, 9, 0.5, 9, '#d6cdbb');
    box(b, 0, 0.5, 0, 3.2, 4.5, 6.2, '#bfb6a4');
    box(b, 0, 5, 0, 3.6, 0.4, 6.6, '#d6cdbb');
    box(b, 0, 6.8, 0, 1.3, 1.4, 3.4, bronze, Math.PI / 2 * 0); // cuerpo del caballo (a lo largo de z)
    b.addGeometry(PRIM.box, M(0, 6.8, 0, 1.2, 1.3, 3.2), bronze);
    b.addGeometry(PRIM.box, M(0, 8, -1.9, 0.6, 1.6, 0.7, 0, 0.5), bronze);
    b.addGeometry(PRIM.box, M(0, 8.6, -2.5, 0.5, 0.6, 1.1), bronze);
    for (const [x, z, rx] of [[0.4, -1.2, -0.5], [-0.4, -1.2, 0.2], [0.4, 1.2, 0.2], [-0.4, 1.2, -0.2]]) b.addGeometry(PRIM.box, M(x, 5.9, z, 0.28, 1.6, 0.28, 0, rx), bronze);
    b.addGeometry(PRIM.box, M(0, 6.8, 2, 0.2, 1.2, 0.2, 0, 0.5), bronze);
    b.addGeometry(PRIM.box, M(0, 8.3, 0.2, 0.8, 1.4, 0.6), bronze);
    b.addGeometry(PRIM.sphere, M(0, 9.3, 0.1, 0.5, 0.55, 0.5), bronze);
    b.addGeometry(PRIM.box, M(0.5, 9.1, -0.5, 0.15, 0.15, 1.4, 0, -0.6), bronze);
    return this.mesh(b);
  }

  statueOnPedestal(color, h) {
    const b = new Builder();
    box(b, 0, 0, 0, 5, 0.4, 5, '#d6cdbb');
    box(b, 0, 0.4, 0, 2.2, h, 2.2, '#cbc3b1');
    box(b, 0, 0.4 + h, 0, 0.8, 1.4, 1.0, color);
    box(b, 0, 1.8 + h, 0, 0.9, 1.4, 1.1, color);
    b.addGeometry(PRIM.sphere, M(0, 3.6 + h, 0, 0.6, 0.65, 0.6), color);
    return this.mesh(b);
  }

  // ---------- Catedral Metropolitana (sobre la huella de OSM) ----------
  cathedral(bld) {
    const obb = orientedBox(bld.p);
    const b = new Builder();
    const W = '#f4f2ec', T = '#e3ded2', R = '#8f8a80';
    const { L, Wd } = obb;
    // fachada hacia el Parque Seminario
    const [px, pz] = this.pos.seminario;
    const dirToPark = (px - obb.cx) * obb.ux + (pz - obb.cz) * obb.uz;
    const front = dirToPark >= 0 ? 1 : -1;
    box(b, 0, 0, 0, L - 4, 17, Wd, W);
    // techo a dos aguas
    const roofW = Wd / 2 / Math.cos(0.5) + 0.3;
    b.addGeometry(PRIM.box, M(0, 17 + Math.sin(0.5) * Wd / 4, Wd / 4, L - 4, 0.4, roofW, 0, 0.5), R);
    b.addGeometry(PRIM.box, M(0, 17 + Math.sin(0.5) * Wd / 4, -Wd / 4, L - 4, 0.4, roofW, 0, -0.5), R);
    // contrafuertes
    for (let x = -L / 2 + 6; x < L / 2 - 6; x += 6) for (const s of [-1, 1]) box(b, x, 0, s * (Wd / 2 + 0.5), 1.2, 13, 1, T);
    // torres gemelas con agujas góticas
    const fx = front * (L / 2 - 2.5);
    box(b, fx, 0, 0, 5, 24, Wd - 9, W);
    b.addGeometry(PRIM.cyl16, M(fx + front * 2.55, 15, 0, 4.2, 0.2, 4.2, 0, 0, Math.PI / 2), '#2d4f7c'); // rosetón
    for (const s of [-1, 1]) {
      const tz = s * (Wd / 2 - 3);
      box(b, fx, 0, tz, 6, 34, 6, W);
      box(b, fx, 34, tz, 6.6, 0.8, 6.6, T);
      b.addGeometry(PRIM.box, M(fx + front * 3.05, 26, tz, 0.1, 5, 1.4), '#3a4250');
      b.addGeometry(PRIM.cone4, M(fx, 41, tz, 6.2, 13, 6.2, Math.PI / 4), '#e8e4da');
      b.addGeometry(PRIM.cone4, M(fx, 48.5, tz, 0.6, 2, 0.6, Math.PI / 4), '#c9a74a');
    }
    box(b, fx + front * 2.6, 0, 0, 0.3, 7, 4, '#5b3d2a'); // puerta
    const o = this.mesh(b);
    o.position.set(obb.cx, 0, obb.cz);
    o.rotation.y = -obb.angle;
    return o;
  }

  // ---------- Palacio de Cristal ----------
  crystalPalace(bld) {
    const obb = orientedBox(bld.p);
    const g = new THREE.Group();
    const frame = new Builder(), glass = new Builder();
    const { L, Wd } = obb;
    const iron = '#3d5c78';
    glass.addGeometry(PRIM.box, M(0, 4, 0, L - 0.4, 8, Wd - 0.4), '#a9d2e8');
    const roof = new THREE.CylinderGeometry(Wd / 2, Wd / 2, L - 0.4, 16, 1, true, 0, Math.PI);
    glass.addGeometry(roof, M(0, 8, 0, 1, 1, 0.45, 0, 0, Math.PI / 2), '#bde0f0');
    roof.dispose();
    for (let x = -L / 2; x <= L / 2 + 0.01; x += L / Math.max(4, Math.round(L / 6))) {
      for (const s of [-1, 1]) frame.addGeometry(PRIM.box, M(x, 4, s * Wd / 2, 0.35, 8, 0.35), iron);
      for (let k = 0; k <= 8; k++) {
        const a = (k / 8) * Math.PI;
        frame.addGeometry(PRIM.box, M(x, 8 + Math.sin(a) * Wd / 2 * 0.45, Math.cos(a) * Wd / 2, 0.3, 0.3, Wd * 0.22), iron);
      }
    }
    frame.addGeometry(PRIM.box, M(0, 8, Wd / 2, L, 0.4, 0.4), iron);
    frame.addGeometry(PRIM.box, M(0, 8, -Wd / 2, L, 0.4, 0.4), iron);
    frame.addGeometry(PRIM.box, M(0, 0.4, 0, L + 1, 0.8, Wd + 1), '#cfc6b4');
    g.add(this.mesh(frame));
    g.add(this.mesh(glass, glassMat));
    g.position.set(obb.cx, 0, obb.cz);
    g.rotation.y = -obb.angle;
    return g;
  }

  // ---------- Aerovía ----------
  aerovia(data) {
    if (!data || !data.lines.length) return;
    const line = data.lines[0].p;
    const pts = [];
    for (let i = 0; i < line.length; i += 2) pts.push([line[i], line[i + 1]]);
    const pylons = [];
    for (let i = 0; i < data.pylons.length; i += 2) pylons.push([data.pylons[i], data.pylons[i + 1]]);
    const isPylon = (p) => pylons.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 1);
    const isStation = (p) => data.stations.some((s) => Math.hypot(s.x - p[0], s.z - p[1]) < 25);
    const b = new Builder();
    const hs = pts.map((p) => (isStation(p) ? 14 : isPylon(p) ? 36 : null));
    // interpola alturas faltantes
    for (let i = 0; i < hs.length; i++) if (hs[i] == null) hs[i] = 30;
    const ground = pts.map((p) => heightAt(p[0], p[1]));
    for (let i = 0; i < pts.length; i++) {
      const [x, z] = pts[i];
      const y0 = ground[i];
      if (isStation(pts[i])) continue;
      // torre de celosía simplificada
      const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(pts.length - 1, i + 1)];
      const ry = Math.atan2(-(next[1] - prev[1]), next[0] - prev[0]);
      b.addGeometry(PRIM.box, M(x, y0 + hs[i] / 2, z, 1.6, hs[i], 2.2, ry), '#c7ccd1');
      b.addGeometry(PRIM.box, M(x, y0 + hs[i], z, 1.4, 0.8, 9, ry), '#9aa3ab');
    }
    for (const s of data.stations) {
      const y0 = heightAt(s.x, s.z);
      // orientación de la estación según la línea
      let ry = 0, best = Infinity;
      for (let i = 0; i < pts.length - 1; i++) {
        const d = Math.hypot(pts[i][0] - s.x, pts[i][1] - s.z);
        if (d < best) { best = d; ry = Math.atan2(-(pts[i + 1][1] - pts[i][1]), pts[i + 1][0] - pts[i][0]); }
      }
      if (best > 40) continue;
      box(b, s.x, y0, s.z, 6, 11, 6, '#d9dde0', ry);
      box(b, s.x, y0 + 11, s.z, 26, 6, 14, '#f0f2f3', ry);
      box(b, s.x, y0 + 17, s.z, 28, 0.8, 16, '#2c7fb8', ry);
    }
    // cables (dos sentidos)
    const cable = (off) => {
      const out = [];
      for (let i = 0; i < pts.length; i++) {
        const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(pts.length - 1, i + 1)];
        const dx = next[0] - prev[0], dz = next[1] - prev[1], l = Math.hypot(dx, dz) || 1;
        out.push([pts[i][0] - (dz / l) * off, ground[i] + hs[i] - 0.5, pts[i][1] + (dx / l) * off]);
      }
      return out;
    };
    const cables = [cable(3.5), cable(-3.5)];
    for (const c of cables) for (let i = 0; i < c.length - 1; i++) {
      const [x1, y1, z1] = c[i], [x2, y2, z2] = c[i + 1];
      const len = Math.hypot(x2 - x1, y2 - y1, z2 - z1);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3((x2 - x1) / len, (y2 - y1) / len, (z2 - z1) / len));
      b.addGeometry(PRIM.box, new THREE.Matrix4().compose(new THREE.Vector3((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2), q, new THREE.Vector3(len, 0.12, 0.12)), '#333333');
    }
    this.scene.add(this.mesh(b));
    // cabinas
    const cb = new Builder();
    cb.addGeometry(PRIM.box, M(0, -3.2, 0, 2.6, 2.4, 2.4), '#ffffff');
    cb.addGeometry(PRIM.box, M(0, -3.0, 0, 2.65, 1.1, 2.45), '#2c4a66');
    cb.addGeometry(PRIM.box, M(0, -3.9, 0, 2.7, 0.3, 2.5), '#e74c3c');
    cb.addGeometry(PRIM.box, M(0, -1.1, 0, 0.15, 2.2, 0.15), '#555555');
    const lens = cables.map((c) => { let t = 0; const acc = [0]; for (let i = 1; i < c.length; i++) { t += Math.hypot(c[i][0] - c[i - 1][0], c[i][2] - c[i - 1][2]); acc.push(t); } return acc; });
    const N = this.lowSpec ? 16 : 30;
    const im = new THREE.InstancedMesh(cb.build(), mat, N * 2);
    this.scene.add(im);
    let t = 0;
    const tmp = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    this.anim.push((dt) => {
      t += dt * 5; // m/s
      for (let k = 0; k < 2; k++) {
        const c = cables[k], acc = lens[k], total = acc[acc.length - 1];
        for (let i = 0; i < N; i++) {
          let d = (t + (i / N) * total) % total;
          if (k === 1) d = total - d;
          let j = 1;
          while (j < acc.length - 1 && acc[j] < d) j++;
          const f = (d - acc[j - 1]) / (acc[j] - acc[j - 1] || 1);
          const a = c[j - 1], bb = c[j];
          p.set(a[0] + (bb[0] - a[0]) * f, a[1] + (bb[1] - a[1]) * f, a[2] + (bb[2] - a[2]) * f);
          q.setFromAxisAngle(up, Math.atan2(-(bb[2] - a[2]), bb[0] - a[0]));
          tmp.compose(p, q, s);
          im.setMatrixAt(k * N + i, tmp);
        }
      }
      im.instanceMatrix.needsUpdate = true;
    });
  }

  // ---------- faroles del Malecón ----------
  malecon() {
    const edges = this.world.riverEdge || [];
    const posts = [];
    let acc = 0;
    for (const [x1, z1, x2, z2] of edges) {
      const len = Math.hypot(x2 - x1, z2 - z1);
      let nx = (z2 - z1) / len, nz = -(x2 - x1) / len;
      const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
      if (!this.world.inWater(mx + nx * 3, mz + nz * 3)) { nx = -nx; nz = -nz; }
      for (let s = (24 - acc) % 24; s < len; s += 24) {
        const x = x1 + ((x2 - x1) * s) / len - nx * 2.2, z = z1 + ((z2 - z1) * s) / len - nz * 2.2;
        posts.push([x, z]);
      }
      acc = (acc + len) % 24;
    }
    if (!posts.length) return;
    const lb = new Builder();
    lb.addGeometry(PRIM.cyl6, M(0, 2.5, 0, 0.22, 5, 0.22), '#2d3436');
    lb.addGeometry(PRIM.box, M(0, 5, 0, 0.2, 0.2, 1.6), '#2d3436');
    lb.addGeometry(PRIM.sphere, M(0, 4.9, 0.8, 0.55, 0.55, 0.55), '#fff3c4');
    lb.addGeometry(PRIM.sphere, M(0, 4.9, -0.8, 0.55, 0.55, 0.55), '#fff3c4');
    const im = new THREE.InstancedMesh(lb.build(), mat, posts.length);
    posts.forEach(([x, z], i) => im.setMatrixAt(i, M(x, heightAt(x, z), z)));
    im.computeBoundingSphere();
    this.scene.add(im);
  }

  // ---------- barcos en el Guayas ----------
  boats() {
    const B = this.world.bounds;
    const lanes = [1180, 1290, 1080];
    lanes.forEach((x, i) => {
      if (!this.world.inWater(x, 0)) return;
      const b = new Builder();
      const big = i === 1;
      const L = big ? 26 : 14, W = big ? 7 : 4.5;
      box(b, 0, -0.5, 0, L, 2, W, i === 2 ? '#7b3f2a' : '#2d4059');
      box(b, 0, 1.5, 0, L - 0.5, 0.3, W - 0.3, '#c9b28f');
      box(b, -L * 0.1, 1.8, 0, L * 0.45, big ? 4 : 2.2, W - 1.5, '#f4f4f4');
      if (big) box(b, -L * 0.1, 5.8, 0, L * 0.3, 2, W - 2.5, '#ececec');
      if (i === 2) { cyl(b, L * 0.15, 1.8, 0, 0.15, 9, '#5b4636', 6); box(b, L * 0.15, 4, 0, 0.1, 4, 4, '#f5f0e1'); }
      const o = this.mesh(b);
      const z0 = B.minZ + 200 + i * 900;
      let z = z0, dir = i % 2 ? 1 : -1;
      const speed = big ? 2.2 : 3;
      o.position.set(x, 0, z);
      this.scene.add(o);
      this.anim.push((dt) => {
        z += dir * speed * dt;
        if (z > B.maxZ - 60 || z < B.minZ + 60 || !this.world.inWater(x, z + dir * 20)) dir = -dir;
        o.position.z = z;
        o.rotation.y = dir > 0 ? -Math.PI / 2 : Math.PI / 2;
        o.position.y = Math.sin(performance.now() * 0.0012 + i) * 0.15;
      });
    });
  }

  update(dt) { for (const f of this.anim) f(dt); }
}

// caja orientada mínima (por los ángulos de los lados)
function orientedBox(p) {
  const n = p.length / 2;
  let best = null;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const a = Math.atan2(p[j * 2 + 1] - p[i * 2 + 1], p[j * 2] - p[i * 2]);
    const ux = Math.cos(a), uz = Math.sin(a);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (let k = 0; k < n; k++) {
      const x = p[k * 2], z = p[k * 2 + 1];
      const u = x * ux + z * uz, v = -x * uz + z * ux;
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
    }
    const area = (u1 - u0) * (v1 - v0);
    if (!best || area < best.area) {
      let L = u1 - u0, Wd = v1 - v0, ang = a, uxx = ux, uzz = uz;
      const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
      const cx = cu * ux - cv * uz, cz = cu * uz + cv * ux;
      if (Wd > L) { [L, Wd] = [Wd, L]; ang = a + Math.PI / 2; uxx = Math.cos(ang); uzz = Math.sin(ang); }
      best = { area, L, Wd, angle: ang, ux: uxx, uz: uzz, cx, cz };
    }
  }
  return best;
}
