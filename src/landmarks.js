// Lugares icónicos del centro, modelados a mano de forma simplificada (arte original).
import * as THREE from 'three';
import { Builder, PRIM, M, box, cyl, addPrism, orientedBox } from './geom.js';
import { heightAt } from './terrain.js';
import { glowMat, poolMat, poolGeo } from './fx.js';
import { North } from './north.js';
import { adminPrefs } from './adminprefs.js';
import { Downtown, DOWNTOWN_INFO } from './downtown.js';
import { perlaModel, faroModel, sagradoModel, SAGRADO_RY, PERLA_RY } from './penas.js';
import { aeroFrames, buildAeroStation, buildCabin, rectCorners, CABLE_H } from './aerovia.js';
import { cabinRoute, placeCabins, CABIN_GAUGE } from './aeroloop.js';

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
  { key: 'proceres', name: 'Columna de los Próceres', desc: 'El monumento a los próceres del 9 de Octubre de 1820, en el centro del Parque Centenario: Olmedo, Villamil, Antepara y Febres Cordero al pie, y la Libertad con la antorcha en la cima.', r: 18 },
  { key: 'sagrado', name: 'Cerro del Carmen', desc: 'El monumento al Sagrado Corazón de Jesús en la cima del cerro.', r: 60 },
  { key: 'cristal', name: 'Palacio de Cristal', desc: 'Antiguo mercado de hierro y vidrio del Malecón, hoy sala de exposiciones.', r: 45, at: [83.5, 1138.5] },
  { key: 'maac', name: 'MAAC', desc: 'Museo Antropológico y de Arte Contemporáneo, en el extremo norte del Malecón.', r: 45, at: [898.3, -769] },
  { key: 'olmedo', name: 'Monumento a Olmedo', desc: 'José Joaquín de Olmedo, al sur del Malecón.', r: 30 },
];

export class Landmarks {
  constructor(scene, world, pois, aerovia, lowSpec, stairs = [], places = null) {
    this.scene = scene; this.world = world; this.lowSpec = lowSpec;
    this.pos = {};
    for (const k in FALLBACK) {
      const p = pois.find((p) => FIND[k].test(p.n));
      this.pos[k] = p ? [p.x, p.z] : FALLBACK[k];
    }
    this.info = [...INFO, ...DOWNTOWN_INFO].map((i) => ({ ...i, x: (i.at || this.pos[i.key] || [0, 0])[0], z: (i.at || this.pos[i.key] || [0, 0])[1] }));
    this.anim = [];
    // reemplazan los edificios genéricos de esa zona
    const ex = { morisca: 9, rotonda: 26, perla: 32, faro: 22, sagrado: 14, proceres: 10, bolivar: 6 };
    for (const k in ex) world.exclusions.push({ x: this.pos[k][0], z: this.pos[k][1], r: ex[k] });
    // la catedral real es la planta en cruz; el rectángulo grande (El Sagrario) cubre toda la manzana y se omite
    // la catedral, el parque y el Bolívar ahora se arman con detalle en seminario.js; aquí solo queda su planta como sólido
    world.nameHooks.push({ re: /Catedral Cat[oó]lica Metropolitana/i, fn: () => ({}) });
    world.nameHooks.push({ re: /El Sagrario/i, fn: () => ({ noSolid: true }) });
    world.nameHooks.push({ re: /Palacio de Cristal/i, fn: (b, g) => g.add(this.crystalPalace(b)) });

    this.place('morisca', this.torreMorisca());
    this.place('rotonda', this.rotonda(), 0);
    // La Perla, el faro y el Sagrado Corazón están en penas.js
    // La Perla mira a lo largo de su muelle, que va de norte a sur junto a la orilla (como en la foto aérea, apenas
    // inclinada de nor-noroeste a sur-sureste); la boletería queda del lado de tierra
    this.place('perla', perlaModel(this), PERLA_RY);
    this.place('faro', faroModel(this));
    this.place('sagrado', sagradoModel(this), SAGRADO_RY);
    // la Columna de los Próceres y el Parque Centenario están en centenario.js; la Catedral, el Parque Seminario y el
    // Bolívar, en seminario.js
    this.place('olmedo', this.statueOnPedestal('#5d4c33', 3.5));
    this.place('sucre', this.statueOnPedestal('#5d4c33', 3));
    this.aerovia(aerovia);
    this.malecon();
    this.boats();
    this.stairs = [];
    for (const st of stairs) this.escalinata(st);
    this.north = new North(this, places);
    this.downtown = new Downtown(this);
  }

  glow(b) { const o = new THREE.Mesh(b.build(), glowMat); return o; }
  // charcos de luz (de noche) bajo una lista de puntos [x, z, tamaño]
  pools(list) {
    if (!list.length) return null;
    const im = new THREE.InstancedMesh(poolGeo, poolMat, list.length);
    list.forEach(([x, z, sz, y = 0.25], i) => im.setMatrixAt(i, M(x, heightAt(x, z) + y, z, sz, 1, sz)));
    im.computeBoundingSphere();
    im.renderOrder = 2;
    return im;
  }

  place(key, obj, ry = 0) {
    const [x, z] = this.pos[key];
    obj.position.set(x, heightAt(x, z), z);
    obj.rotation.y = ry;
    this.scene.add(obj);
    // para el panel de administración (admin.js): verlo aparte y apagarlo
    (this.placed || (this.placed = [])).push({ key, obj });
    obj.visible = !adminPrefs.isOff('lm:' + key);
    return obj;
  }

  mesh(b, m = mat) { const o = new THREE.Mesh(b.build(), m); o.castShadow = true; o.receiveShadow = true; return o; }

  // ---------- Torre Morisca ----------
  torreMorisca() {
    const b = new Builder(), gl = new Builder();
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
      gl.addGeometry(PRIM.cyl16, M(cx * 1.01, 17.6, cz * 1.01, 2.6, 0.14, 2.6, -a, 0, Math.PI / 2), '#fbfbf5');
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
    // arcos de herradura en la base y faroles en las esquinas del zócalo
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2, ox = Math.cos(a) * 2.42, oz = Math.sin(a) * 2.42;
      b.addGeometry(PRIM.box, M(ox, 2.4, oz, 0.1, 2.6, 1.4, -a), D);
      b.addGeometry(PRIM.cyl12, M(ox, 3.7, oz, 1.6, 0.1, 1.6, -a, 0, Math.PI / 2), D);
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      cyl(b, sx * 3.2, 1, sz * 3.2, 0.1, 2.4, '#2d2d2d', 6);
      gl.addGeometry(PRIM.box, M(sx * 3.2, 3.6, sz * 3.2, 0.5, 0.6, 0.5), '#fff3c4');
    }
    const g = new THREE.Group();
    g.add(this.mesh(b), this.glow(gl));
    const pl = this.pools([[3.2, 3.2, 9], [-3.2, 3.2, 9], [3.2, -3.2, 9], [-3.2, -3.2, 9]].map(([x, z, s]) => [x + this.pos.morisca[0], z + this.pos.morisca[1], s]));
    if (pl) this.scene.add(pl);
    return g;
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
    const gl = new Builder();
    const lamps = [[-12, 12], [-12, -12], [18, 15], [18, -15], [-2, 20], [-2, -20], [10, 22], [10, -22]];
    for (const [x, z] of lamps) {
      cyl(b, x, 0, z, 0.15, 5, '#2d2d2d', 6);
      gl.addGeometry(PRIM.sphere, M(x, 5.2, z, 0.8, 0.8, 0.8), '#fff3c4');
    }
    // focos que iluminan las columnas desde abajo
    for (let i = 0; i < 15; i += 2) {
      const a = -Math.PI * 0.47 + (i / 14) * Math.PI * 0.94;
      gl.addGeometry(PRIM.box, M(4 + Math.cos(a) * 11.2, 1.0, Math.sin(a) * 11.2, 0.4, 0.2, 0.4), '#fff3c4');
    }
    const g = new THREE.Group();
    g.add(this.mesh(b), this.glow(gl));
    const [rx, rz] = this.pos.rotonda;
    const pl = this.pools([...lamps.map(([x, z]) => [rx + x, rz + z, 11]), [rx + 4, rz, 30, 0.3]]);
    if (pl) this.scene.add(pl);
    return g;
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

  // ---------- Escalinatas de Las Peñas ----------
  // Pasamanos, faroles coloniales y el número de escalón pintado cada 20 escalones (como en la real).
  escalinata(st) {
    const pts = [];
    for (let i = 0; i < st.p.length; i += 2) pts.push([st.p[i], st.p[i + 1]]);
    const acc = [0];
    for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const total = acc[acc.length - 1];
    const info = { name: st.n, steps: st.steps || 0, pts, acc, total };
    this.stairs.push(info);
    const at = (d) => {
      let j = 1;
      while (j < acc.length - 1 && acc[j] < d) j++;
      const f = (d - acc[j - 1]) / (acc[j] - acc[j - 1] || 1);
      const a = pts[j - 1], c = pts[j];
      const ux = (c[0] - a[0]) / (acc[j] - acc[j - 1] || 1), uz = (c[1] - a[1]) / (acc[j] - acc[j - 1] || 1);
      return { x: a[0] + (c[0] - a[0]) * f, z: a[1] + (c[1] - a[1]) * f, ux, uz };
    };
    const b = new Builder(), gl = new Builder();
    const lamps = [];
    const half = 1.9;
    // pasamanos: postes y baranda que siguen la pendiente
    let prev = null;
    for (let d = 0; d <= total; d += 2.5) {
      const q = at(d);
      for (const s of [-1, 1]) {
        const x = q.x - q.uz * s * half, z = q.z + q.ux * s * half, y = heightAt(x, z);
        b.addGeometry(PRIM.box, M(x, y + 0.5, z, 0.09, 1.0, 0.09), '#f1ede4');
        if (prev) {
          const [px, py, pz] = prev[s];
          const len = Math.hypot(x - px, y - py, z - pz);
          const qq = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3((x - px) / len, (y - py) / len, (z - pz) / len));
          b.addGeometry(PRIM.box, new THREE.Matrix4().compose(new THREE.Vector3((x + px) / 2, (y + py) / 2 + 1.0, (z + pz) / 2), qq, new THREE.Vector3(len, 0.08, 0.1)), '#2f5d8a');
        }
      }
      prev = { [-1]: [q.x + q.uz * half, heightAt(q.x + q.uz * half, q.z - q.ux * half), q.z - q.ux * half], [1]: [q.x - q.uz * half, heightAt(q.x - q.uz * half, q.z + q.ux * half), q.z + q.ux * half] };
    }
    // faroles coloniales a los lados, alternando
    let k = 0;
    for (let d = 6; d < total; d += 13) {
      const q = at(d), s = k++ % 2 ? 1 : -1;
      const x = q.x - q.uz * s * (half + 0.7), z = q.z + q.ux * s * (half + 0.7), y = heightAt(x, z);
      cyl(b, x, y, z, 0.09, 3.2, '#24402f', 6);
      b.addGeometry(PRIM.cone4, M(x, y + 3.95, z, 0.75, 0.45, 0.75, Math.PI / 4), '#24402f');
      gl.addGeometry(PRIM.box, M(x, y + 3.45, z, 0.45, 0.6, 0.45), '#ffe6a8');
      lamps.push([x, z, 9]);
    }
    const g = new THREE.Group();
    g.add(this.mesh(b), this.glow(gl));
    const pl = this.pools(lamps);
    if (pl) g.add(pl);
    // números pintados en el piso, cada 20 escalones
    if (info.steps) {
      const marks = [1];
      for (let n = 20; n < info.steps; n += 20) marks.push(n);
      marks.push(info.steps);
      g.add(numberPlates(marks.map((n) => ({ n, ...at((n / info.steps) * total) }))));
    }
    this.scene.add(g);
  }

  // ¿el jugador está sobre una escalinata? devuelve el escalón aproximado
  stairAt(x, z) {
    for (const s of this.stairs) {
      if (!s.steps) continue;
      for (let i = 1; i < s.pts.length; i++) {
        const [ax, az] = s.pts[i - 1], [bx, bz] = s.pts[i];
        const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
        if (Math.hypot(x - ax - dx * t, z - az - dz * t) < 3) {
          const d = s.acc[i - 1] + Math.sqrt(l2) * t;
          return { name: s.name, step: Math.max(1, Math.min(s.steps, Math.round((d / s.total) * s.steps))), steps: s.steps };
        }
      }
    }
    return null;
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
    // las estaciones con su edificio de OSM (aerovia.js); las torres que OSM marca dentro de una estación son
    // parte de ella (el cable va a la altura de la sala), y las de al lado bajan hacia la estación
    this.aeroFrames = aeroFrames(data, this.world);
    const inHall = (p) => this.aeroFrames.some((f) => { const ox = p[0] - f.x, oz = p[1] - f.z; return Math.abs(ox * f.ux + oz * f.uz) < f.L / 2 + 4 && Math.abs(ox * f.vx + oz * f.vz) < f.W / 2 + 4; });
    const isStation = (p) => data.stations.some((s) => Math.hypot(s.x - p[0], s.z - p[1]) < 25) || inHall(p);
    const nearSt = (p) => Math.min(Infinity, ...this.aeroFrames.map((f) => Math.hypot(p[0] - f.node.x, p[1] - f.node.z)));
    const b = new Builder();
    const hs = pts.map((p) => (isStation(p) ? CABLE_H : isPylon(p) ? CABLE_H + Math.max(2, Math.min(22, (nearSt(p) - 20) * 0.35)) : null));
    const ground = pts.map((p) => heightAt(p[0], p[1]));
    // puntos sin torre en OSM: a 30 m; pero pegado a una estación el cable sube parejo entre sus dos vecinos (si no,
    // daba un salto casi vertical al salir de la sala, y las cabinas con él)
    for (let i = 0; i < hs.length; i++) if (hs[i] == null) {
      hs[i] = 30;
      if (i > 0 && i < hs.length - 1 && hs[i + 1] != null && nearSt(pts[i]) < 90) {
        const d0 = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]), d1 = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
        const y0 = ground[i - 1] + hs[i - 1], y1 = ground[i + 1] + hs[i + 1];
        hs[i] = Math.max(12, y0 + ((y1 - y0) * d0) / (d0 + d1 || 1) - ground[i]);
      }
    }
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
    // sala elevada, cubierta y torre de la escalera de cada estación
    const sgl = new Builder();
    for (const f of this.aeroFrames) {
      this.world.exclusions.push({ x: f.hide.x, z: f.hide.z, r: 4 });
      const r = buildAeroStation(b, sgl, f, { booth: !(f.stop && f.stop.key === 'duran') });
      for (const m of r.signs) this.scene.add(m);
      // la torre de la escalera choca con el jugador
      const T = f.tower, c = rectCorners(f, T.u, T.v, r.tower.sx, r.tower.sz);
      for (let i = 0; i < 4; i++) { const [x1, z1] = c[i], [x2, z2] = c[(i + 1) % 4]; this.world.addSeg(this.world.waterSegs, x1, z1, x2, z2); }
      // ?en=aeroviacentro, aeroviamosqueteros, aeroviadurantorre: al pie de la torre, mirando la estación
      const keys = { centro: ['aeroviacentro', 'aeroviaquito', 'aerovia9deoctubre'], mosqueteros: ['aeroviamosqueteros', 'estacionmosqueteros'], duran: ['aeroviadurantorre'] }[f.stop && f.stop.key];
      if (keys) {
        this.exact = this.exact || {};
        for (const k of keys) { this.exact[k] = { x: f.foot.x, z: f.foot.z, face: { x: f.x, z: f.z } }; this.pos[k] = [f.foot.x - 25, f.foot.z - 25]; }
      }
    }
    if (!sgl.empty) this.scene.add(this.mesh(sgl, glassMat));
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
    const cables = [cable(CABIN_GAUGE), cable(-CABIN_GAUGE)];
    for (const c of cables) for (let i = 0; i < c.length - 1; i++) {
      const [x1, y1, z1] = c[i], [x2, y2, z2] = c[i + 1];
      const len = Math.hypot(x2 - x1, y2 - y1, z2 - z1);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3((x2 - x1) / len, (y2 - y1) / len, (z2 - z1) / len));
      b.addGeometry(PRIM.box, new THREE.Matrix4().compose(new THREE.Vector3((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2), q, new THREE.Vector3(len, 0.12, 0.12)), '#333333');
    }
    this.scene.add(this.mesh(b));
    // cabinas: un circuito cerrado (aeroloop.js). Van por un cable, dan la vuelta en la rueda de la terminal y
    // regresan por el otro: una tras otra y cada lado en su sentido, despacio dentro de las estaciones.
    const route = cabinRoute(cables, this.aeroFrames);
    if (!route) return;
    const cb = new Builder(), cw = new Builder();
    buildCabin(cb, cw);
    // una cabina cada 9 s en cada punto de la línea (unos 54 m entre una y otra); en el celular, cada 12 s
    const N = Math.max(8, Math.round(route.T / (this.lowSpec ? 12 : 9)));
    const im = new THREE.InstancedMesh(cb.build(), mat, N);
    const win = new THREE.InstancedMesh(cw.build(), glowMat, N); // las ventanas se encienden de noche
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    win.instanceMatrix = im.instanceMatrix; // las dos mallas comparten las posiciones
    im.castShadow = true;
    // Sin esto no se veían: three calcula la esfera de recorte una sola vez, con las matrices del primer dibujo,
    // y dejaba de dibujarlas al mover la cámara. Se le da de entrada la esfera de todo el circuito.
    const sphere = new THREE.Sphere(new THREE.Vector3(...route.center), route.radius);
    im.boundingSphere = sphere; win.boundingSphere = sphere;
    let t = Math.random() * route.T;
    placeCabins(route, t, N, im.instanceMatrix.array);
    this.scene.add(im, win);
    this.aeroCabins = { mesh: im, windows: win, route, count: N, get time() { return t; }, set time(v) { t = v; placeCabins(route, t, N, im.instanceMatrix.array); im.instanceMatrix.needsUpdate = true; } };
    this.anim.push((dt, px, pz) => {
      t += dt;
      if (t > route.T) t -= route.T;
      // muy lejos de la línea no se ven ni con la vista baja: no hace falta moverlas
      if (px != null && Math.hypot(px - route.center[0], pz - route.center[2]) > route.radius + 6000) return;
      placeCabins(route, t, N, im.instanceMatrix.array);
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
    const gb = new Builder();
    gb.addGeometry(PRIM.sphere, M(0, 4.9, 0.8, 0.55, 0.55, 0.55), '#fff3c4');
    gb.addGeometry(PRIM.sphere, M(0, 4.9, -0.8, 0.55, 0.55, 0.55), '#fff3c4');
    // los faroles de toda la orilla (más de 1 500) iban en una sola malla que se dibujaba entera en cada cuadro;
    // por cuadros de 800 m, three.js descarta solos los que quedan fuera de la vista
    const cells = new Map();
    for (const q of posts) {
      const k = `${Math.floor(q[0] / 800)}_${Math.floor(q[1] / 800)}`;
      let l = cells.get(k);
      if (!l) cells.set(k, (l = []));
      l.push(q);
    }
    const postGeo = lb.build(), bulbGeo = gb.build();
    for (const list of cells.values()) for (const [geo, m] of [[postGeo, mat], [bulbGeo, glowMat]]) {
      const im = new THREE.InstancedMesh(geo, m, list.length);
      list.forEach(([x, z], i) => im.setMatrixAt(i, M(x, heightAt(x, z), z)));
      im.computeBoundingSphere();
      this.scene.add(im);
    }
    this.scene.add(this.pools(posts.map(([x, z]) => [x, z, 12])));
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

  update(dt, px, pz) { for (const f of this.anim) f(dt, px, pz); this.north.update(dt, px, pz); }
  prepare(x, z, R) { this.north.prepare(x, z, R); }
}


// placas con números sobre la escalinata (un atlas de texto, una sola llamada de dibujo)
function numberPlates(list) {
  const cols = 8, rows = Math.ceil(list.length / cols), cell = 64;
  const c = document.createElement('canvas');
  c.width = cols * cell; c.height = rows * cell;
  const g = c.getContext('2d');
  list.forEach((m, i) => {
    const x = (i % cols) * cell, y = Math.floor(i / cols) * cell;
    g.fillStyle = '#1f4f86';
    g.beginPath(); g.roundRect(x + 4, y + 10, cell - 8, cell - 20, 8); g.fill();
    g.fillStyle = '#ffffff';
    g.font = `bold ${m.n >= 100 ? 26 : 30}px system-ui, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(m.n), x + cell / 2, y + cell / 2 + 1);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const pos = [], uv = [], idx = [];
  list.forEach((m, i) => {
    const u0 = (i % cols) / cols, u1 = u0 + 1 / cols;
    const v1 = 1 - Math.floor(i / cols) / rows, v0 = v1 - 1 / rows;
    // al costado del paso, con el texto derecho para la cámara (norte arriba)
    const x = m.x - m.uz * 1.1, z = m.z + m.ux * 1.1, y = heightAt(x, z) + 0.3, s = 0.8;
    const base = pos.length / 3;
    pos.push(x - s, y, z - s, x + s, y, z - s, x + s, y, z + s, x - s, y, z + s);
    uv.push(u0, v1, u1, v1, u1, v0, u0, v0);
    idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
  mesh.renderOrder = 2;
  return mesh;
}
