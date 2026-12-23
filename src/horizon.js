// Horizonte para la cámara baja (vista detrás del hombro): cielo con degradado, sol, nubes (casi siempre nublado), luna y luceros;
// las torres de toda la ciudad como siluetas lejanas (data/farcity.json, pipeline/build-farcity.mjs) y
// los cerros más allá de lo que alcanza el fondo de world.js. Con la cámara de arriba no se ve nada de esto.
//
// Neblina: con la vista baja, la ciudad armada (radio de world.js) se desvanece como siempre, pero más
// allá de ese borde la neblina sube despacio en vez de taparlo todo, para que se vean torres y cerros a
// varios kilómetros. Va en el trozo de sombreador de la neblina de three.js (fog_fragment), así lo usan
// todos los materiales. El modo se avisa con fog.near < 0 (lo pone setLowFog); con fog.near ≥ 0 la
// neblina es la de siempre, idéntica a la original.
import * as THREE from 'three';
import { heightAt, terrainMeta, coarseDrops } from './terrain.js';
import { NIGHT } from './fx.js';

const FOREST = new THREE.Color('#355a2c');

const TAIL = 1500; // metros de referencia del tramo lejano (fog.far / TAIL escala con la bruma de la hora)

THREE.ShaderChunk.fog_fragment = /* glsl */ `
#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor;
		if ( fogNear < 0.0 ) {
			// vista baja: -fogNear = borde de la ciudad armada (K); fogFar = largo del tramo lejano
			float gK = - fogNear, gR = fogFar / ${TAIL.toFixed(1)};
			float gIn = smoothstep( 0.15 * gK * gR, 2.2 * gK * gR, min( vFogDepth, gK ) );
			fogFactor = vFogDepth <= gK ? gIn : gIn + ( 1.0 - gIn ) * ( 1.0 - exp( - ( vFogDepth - gK ) / fogFar ) );
		} else {
			fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
		}
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif
`;

// ---------- cielo ----------
function makeSky(clouds) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uHorizon: { value: new THREE.Color() }, uZenith: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() },
      uNight: { value: 0 }, uTime: { value: 0 }, uHaze: { value: 0 }, uCover: { value: 0 },
    },
    defines: clouds ? { CLOUDS: 1 } : {},
    vertexShader: /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww; // siempre al fondo
}`,
    fragmentShader: /* glsl */ `
uniform vec3 uHorizon, uZenith, uSunDir, uSunCol;
uniform float uNight, uTime, uHaze, uCover;
varying vec3 vDir;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  // degradado: bruma clara pegada al horizonte, más azul hacia arriba
  float t = pow(clamp(h, 0.0, 1.0), 0.45);
  vec3 col = mix(uHorizon, uZenith, t);
  // el sol (o la luna): disco y resplandor; de día el resplandor tiñe el cielo cercano
  float s = max(dot(d, normalize(uSunDir)), 0.0);
  float day = 1.0 - uNight;
  // nublado (uCover): el sol queda detrás de las nubes, apenas un brillo difuso
  float sunK = 1.0 - 0.92 * uCover;
  col += uSunCol * (pow(s, 6.0) * 0.18 * day * (sunK + 0.5 * uCover) + pow(s, 64.0) * 0.35 * day * sunK);
  col = mix(col, vec3(1.0, 0.98, 0.92) * (day > 0.5 ? 1.6 : 0.9), smoothstep(0.9993, 0.9997, s) * step(0.0, h) * sunK);
#ifdef CLOUDS
  // nubes: dos capas de ruido sobre un techo plano, más ralas hacia el horizonte
  if (h > 0.0) {
    vec2 uv = d.xz / (h + 0.08) * 1.6 + vec2(uTime * 0.004, uTime * 0.0015);
    float n = noise(uv) * 0.55 + noise(uv * 2.3 + 7.1) * 0.3 + noise(uv * 5.1 + 2.7) * 0.15;
    float c = smoothstep(0.5 - 0.42 * uCover, 0.78 - 0.3 * uCover, n) * smoothstep(0.0, 0.18 - 0.1 * uCover, h) * (0.85 - 0.35 * uHaze + 0.12 * uCover);
    // nubes sueltas blancas; el techo cerrado, gris con vetas más claras y más oscuras
    vec3 cc = mix(mix(uHorizon, vec3(1.0), 0.65 - 0.45 * uCover) * (1.0 - 0.12 * uCover * (1.0 - n)) + uSunCol * 0.12 * day * (1.0 - 0.6 * uCover), uHorizon * 0.55, uNight * 0.8);
    col = mix(col, cc, c);
  }
#endif
  // de noche: con la luz de la ciudad no se ven estrellas; solo la luna (frente al sol) y un par de luceros
  if (uNight > 0.3) {
    float nk = (uNight - 0.3) * 1.43 * (1.0 - 0.85 * uCover); // con el cielo cerrado apenas se adivina la luna
    vec3 md = normalize(-uSunDir);
    if (md.y > -0.02) {
      float mr = distance(d, md);
      float disk = smoothstep(0.0125, 0.0105, mr);
      float spots = 0.82 + 0.18 * noise((d.xz - md.xz) * 520.0);
      col = mix(col, vec3(0.93, 0.92, 0.84) * spots, disk * nk);
      col += vec3(0.5, 0.52, 0.55) * exp(-mr * 22.0) * 0.16 * nk; // halo en la bruma
    }
    // luceros: puntos fijos, uno bajo al oeste y otro más alto
    float l1 = smoothstep(0.0026, 0.0008, distance(d, normalize(vec3(-0.78, 0.24, 0.58))));
    float l2 = smoothstep(0.0021, 0.0006, distance(d, normalize(vec3(0.42, 0.62, -0.66))));
    col += vec3(1.0, 0.97, 0.88) * (l1 * 0.95 + l2 * 0.7) * nk * smoothstep(0.02, 0.1, h);
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1000;
  mesh.matrixAutoUpdate = false;
  return mesh;
}

// ---------- torres lejanas ----------
const FAR_COLS = ['#e8e4da', '#d9d4c7', '#cfd6db', '#eef0f0', '#e5d6bd', '#c9c6bd', '#9fb3c2', '#7f99ad'].map((c) => new THREE.Color(c));
function farMaterial() {
  const mat = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#ffd890', emissiveIntensity: 0 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uNightF = NIGHT_U;
    sh.vertexShader = 'varying vec3 vFarW;\nvarying float vFarWall;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
  vFarW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
  vFarWall = 1.0 - abs(objectNormal.y);`);
    sh.fragmentShader = 'varying vec3 vFarW;\nvarying float vFarWall;\nuniform float uNightF;\n' + sh.fragmentShader
      .replace('#include <emissivemap_fragment>', `
  // pisos: franjas de ventanas que se promedian solas cuando quedan más chicas que un pixel
  float gyF = vFarW.y / 3.2;
  float gyAA = clamp(1.0 - fwidth(gyF) * 1.5, 0.0, 1.0);
  float gyBand = smoothstep(0.3, 0.4, fract(gyF)) * smoothstep(0.92, 0.82, fract(gyF));
  float gyWin = mix(0.45, gyBand, gyAA);
  float gyUp = step(0.5, vFarWall); // solo en las paredes
  diffuseColor.rgb *= 1.0 - 0.22 * gyWin * gyUp;
  float gyLit = fract(sin(dot(floor(vFarW.xz / 4.0) + floor(gyF), vec2(12.9898, 78.233))) * 43758.5453);
  totalEmissiveRadiance = vec3(1.0, 0.85, 0.58) * uNightF * 0.55 * gyWin * gyUp * mix(0.35, step(0.55, gyLit), gyAA);`);
  };
  mat.customProgramCacheKey = () => 'gye-farcity-1';
  return mat;
}
const NIGHT_U = { value: 0 };

export class Horizon {
  constructor(scene, world, { lowSpec, quality }) {
    this.scene = scene; this.world = world; this.lowSpec = lowSpec;
    this.sky = makeSky(!lowSpec);
    this.sky.visible = false;
    scene.add(this.sky);
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);
    this.t = 0; this.hideT = 0;
    this.ready = false;
  }

  async load(base = './data/') {
    try {
      const r = await fetch(base + 'farcity.json');
      if (r.ok) this.buildTowers(await r.json());
    } catch (e) { console.warn('farcity', e); }
    // los cerros lejanos se arman en un momento libre: son unas decenas de miles de muestras del relieve
    const idle = globalThis.requestIdleCallback || ((f) => setTimeout(f, 300));
    idle(() => { try { this.buildHills(); } catch (e) { console.warn('cerros lejanos', e); } });
  }

  buildTowers(d) {
    // d.t: [cx, cz, L, W, ángulo·1000, alto·10, color] por torre
    const t = d.t || [], n = t.length / 7;
    if (!n) return;
    const geo = new THREE.BoxGeometry(1, 1, 1);
    geo.translate(0, 0.5, 0);
    const mesh = new THREE.InstancedMesh(geo, farMaterial(), n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    this.towers = [];
    const C = this.world.C;
    for (let i = 0; i < n; i++) {
      const cx = t[i * 7], cz = t[i * 7 + 1], L = t[i * 7 + 2], W = t[i * 7 + 3], a = t[i * 7 + 4] / 1000, h = t[i * 7 + 5] / 10;
      const y = heightAt(cx, cz);
      q.setFromAxisAngle(up, -a);
      m.compose(p.set(cx, y - 0.5, cz), q, s.set(L, h + 0.5, W));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, FAR_COLS[t[i * 7 + 6] % FAR_COLS.length]);
      this.towers.push({ key: `${Math.floor(cx / C)}_${Math.floor(cz / C)}`, m: m.clone(), shown: true });
    }
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.computeBoundingSphere();
    mesh.frustumCulled = false;
    this.towerMesh = mesh;
    this.group.add(mesh);
    this.ready = true;
  }

  // Cerros: una malla gruesa del relieve, solo donde hay cerro, un poco hundida para que el fondo de
  // world.js y los cuadros armados (que son más exactos) queden siempre encima. Al pie de los cerros se
  // hunde más (coarseDrops), porque ahí la malla gruesa pasaba por encima de la calle.
  buildHills() {
    const meta = terrainMeta();
    const B = this.world.bounds;
    if (!meta || !B) return;
    const S = this.lowSpec ? 100 : 70, SINK = 3.5;
    const nx = Math.ceil((B.maxX - B.minX) / S) + 1, nz = Math.ceil((B.maxZ - B.minZ) / S) + 1;
    const H = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) H[j * nx + i] = heightAt(B.minX + i * S, B.minZ + j * S);
    const cells = [];
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      if (Math.max(H[j * nx + i], H[j * nx + i + 1], H[(j + 1) * nx + i], H[(j + 1) * nx + i + 1]) >= 4) cells.push([i, j]);
    }
    // al pie de los cerros la malla gruesa quedaría encima del suelo de los cuadros: se baja lo justo (terrain.js)
    const drops = coarseDrops(S, B.minX, B.minZ, cells, (i, j) => H[j * nx + i] - SINK, 2, (i, j) => j * nx + i);
    const pos = [], nor = [], col = [], idx = [], vmap = new Int32Array(nx * nz).fill(-1);
    const G = new THREE.Color('#bdb49c'), GH = new THREE.Color('#8f9a6a'), GT = new THREE.Color('#a7a27c'), c = new THREE.Color();
    const vert = (i, j) => {
      const k = j * nx + i;
      if (vmap[k] >= 0) return vmap[k];
      const y = H[k];
      const hx = H[j * nx + Math.min(nx - 1, i + 1)] - H[j * nx + Math.max(0, i - 1)];
      const hz = H[Math.min(nz - 1, j + 1) * nx + i] - H[Math.max(0, j - 1) * nx + i];
      const nl = Math.hypot(hx, 4 * S, hz);
      pos.push(B.minX + i * S, y - SINK - (drops.get(k) || 0), B.minZ + j * S);
      nor.push(-hx / nl, (4 * S) / nl, -hz / nl);
      // cerros verdes de vegetación seca, más pelados arriba
      c.copy(G).lerp(GH, Math.min(1, Math.max(0, (y - 6) / 30))).lerp(GT, Math.min(1, Math.max(0, (y - 70) / 120)));
      // bosque tropical de los cerros protegidos (bosque.js): verde oscuro y cerrado
      if (this.world.bosque && this.world.bosque.has(B.minX + i * S, B.minZ + j * S)) c.copy(FOREST);
      col.push(c.r, c.g, c.b);
      return (vmap[k] = pos.length / 3 - 1);
    };
    for (const [i, j] of cells) {
      const v0 = vert(i, j), v1 = vert(i + 1, j), v2 = vert(i, j + 1), v3 = vert(i + 1, j + 1);
      idx.push(v0, v2, v1, v1, v2, v3);
    }
    if (!idx.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    this.hills = mesh;
    this.hillTris = idx.length / 3;
    this.group.add(mesh);
  }

  // amount: 0 = cámara de arriba (nada), 1 = vista baja del todo
  update(dt, camera, daynight, amount) {
    const on = amount > 0.01;
    this.sky.visible = on;
    this.group.visible = on;
    if (!on) return;
    if (!this.loading) { this.loading = true; this.load(); } // se carga la primera vez que se usa la vista baja
    this.t += dt;
    // el cielo sigue a la cámara
    this.sky.matrix.makeTranslation(camera.position.x, camera.position.y, camera.position.z);
    this.sky.matrixWorldNeedsUpdate = true;
    const u = this.sky.material.uniforms;
    u.uHorizon.value.copy(this.scene.fog.color);
    u.uZenith.value.copy(daynight.zenith);
    u.uSunDir.value.copy(daynight.dir);
    if (daynight.sun) u.uSunCol.value.copy(daynight.sun.color);
    u.uNight.value = daynight.night;
    u.uHaze.value = daynight.haze;
    u.uCover.value = daynight.cloud || 0;
    u.uTime.value = this.t;
    NIGHT_U.value = NIGHT.value;
    // las torres que ya están armadas de verdad en su cuadro se esconden (cada medio segundo)
    this.hideT -= dt;
    if (this.towers && this.hideT <= 0) {
      this.hideT = 0.5;
      const chunks = this.world.chunks;
      let changed = false;
      const zero = HIDE;
      for (let i = 0; i < this.towers.length; i++) {
        const tw = this.towers[i];
        const ch = chunks.get(tw.key);
        const show = !(ch && ch.state === 'built');
        if (show !== tw.shown) { tw.shown = show; this.towerMesh.setMatrixAt(i, show ? tw.m : zero); changed = true; }
      }
      if (changed) this.towerMesh.instanceMatrix.needsUpdate = true;
    }
  }
}
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);

// Neblina de la vista baja. k: 0 = la de siempre (la que dejó look.js este cuadro), 1 = vista baja.
// edge: radio de la ciudad armada. farBase: la distancia de neblina original (sin bruma).
export function setLowFog(fog, k, edge, farBase) {
  if (k <= 0.01) return;
  const r = Math.max(0.35, Math.min(1.2, fog.far / farBase)); // bruma de la hora (o lluvia, si la acorta)
  fog.near = -edge;
  fog.far = TAIL * r * (0.35 + 0.65 * k); // al entrar a la vista baja se abre de a poco
}
