import * as THREE from 'three';
import { World } from './world.js';
import { Traffic } from './traffic.js';
import { Player } from './player.js';
import { Vehicle } from './actors.js';
import { Landmarks } from './landmarks.js';
import { HUD } from './hud.js';
import { input, initTouch, pollInput, consumeEnter, consumeCam, isTouch } from './input.js';
import { heightAt } from './terrain.js';
import { randomEdgeAround, nearestEdge } from './graph.js';

const lowSpec = isTouch || navigator.hardwareConcurrency <= 4;
if (isTouch) document.body.classList.add('touch');

// ---------- render ----------
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isTouch, powerPreference: 'high-performance' });
let pixelRatio = Math.min(devicePixelRatio, isTouch ? 1.5 : 2);
renderer.setPixelRatio(pixelRatio);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = !lowSpec;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const SKY = new THREE.Color('#9cc8e6');
const scene = new THREE.Scene();
scene.background = SKY;
scene.fog = new THREE.Fog(SKY, lowSpec ? 260 : 340, lowSpec ? 520 : 760);
const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 1, 1500);

scene.add(new THREE.HemisphereLight('#d6ecff', '#8c8169', 1.25));
const sun = new THREE.DirectionalLight('#fff1d8', 1.9);
sun.position.set(120, 260, -80);
scene.add(sun, sun.target);
if (renderer.shadowMap.enabled) {
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const s = sun.shadow.camera;
  s.left = -140; s.right = 140; s.top = 140; s.bottom = -140; s.near = 10; s.far = 700;
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.6;
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ---------- mundo ----------
const loadingEl = document.getElementById('loading');
const playBtn = document.getElementById('play');
playBtn.disabled = true;

const world = new World(scene, { radius: lowSpec ? 300 : 400 });
let traffic, player, landmarks, hud;
const at = new URLSearchParams(location.search).get('en');

async function boot() {
  await world.init();
  const [pois, aerovia] = await Promise.all([
    fetch('./data/pois.json').then((r) => r.json()),
    fetch('./data/aerovia.json').then((r) => r.json()),
  ]);
  landmarks = new Landmarks(scene, world, pois, aerovia, lowSpec);
  traffic = new Traffic(scene, world, { cars: lowSpec ? 10 : 18, peds: lowSpec ? 18 : 34 });
  const r = landmarks.pos.rotonda;
  const spawn = { x: r[0] - 36, z: r[1] + 6 };
  // ?en=faro (o cualquier lugar de la lista) o ?en=x,z para empezar en otro punto
  if (at) {
    const m = at.split(',').map(Number);
    if (m.length === 2 && m.every(Number.isFinite)) { spawn.x = m[0]; spawn.z = m[1]; }
    else if (landmarks.pos[at]) { spawn.x = landmarks.pos[at][0] + 25; spawn.z = landmarks.pos[at][1] + 25; }
  }
  // precarga los chunks alrededor del inicio
  world.frameBudget = 8;
  world.update(spawn.x, spawn.z);
  await new Promise((res) => {
    const tick = () => {
      world.update(spawn.x, spawn.z);
      const n = world.pending;
      loadingEl.textContent = n ? `Cargando el mapa… (${n})` : 'Listo';
      if (n === 0) res(); else requestAnimationFrame(tick);
    };
    tick();
  });
  world.frameBudget = 1;
  // punto de inicio sobre una calle libre
  const e = at ? nearestEdge(spawn.x, spawn.z, 25, (e) => e.drive) : nearestEdge(spawn.x, spawn.z, 60, (e) => e.drive);
  if (e) {
    const t = 0.5;
    spawn.x = e.a.x + (e.b.x - e.a.x) * t; spawn.z = e.a.z + (e.b.z - e.a.z) * t;
    const l = e.len || 1, nx = -(e.b.z - e.a.z) / l, nz = (e.b.x - e.a.x) / l;
    spawn.x += nx * (e.w / 2 + 1.8); spawn.z += nz * (e.w / 2 + 1.8);
    // carro estacionado al lado
    const car = new Vehicle(world, 'taxi', spawn.x - nx * 3.1, spawn.z - nz * 3.1, Math.atan2(e.b.z - e.a.z, e.b.x - e.a.x));
    car.pos.x += Math.cos(car.heading) * 2.5; car.pos.z += Math.sin(car.heading) * 2.5; car.sync();
    traffic.addVehicle(car);
  }
  // si el punto cae en el agua o dentro de un edificio, busca el lugar libre más cercano
  if (world.blocked(spawn.x, spawn.z)) {
    search: for (let rr = 4; rr < 160; rr += 4) {
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * Math.PI * 2, x = spawn.x + Math.cos(a) * rr, z = spawn.z + Math.sin(a) * rr;
        if (!world.blocked(x, z, 1.5)) { spawn.x = x; spawn.z = z; break search; }
      }
    }
  }
  player = new Player(scene, world, traffic, spawn.x, spawn.z);
  // algunos carros estacionados cerca
  for (let i = 0; i < 4; i++) {
    const pe = randomEdgeAround(spawn.x, spawn.z, 15, 90, (e) => e.drive && !e.major && e.t !== 'service');
    if (!pe) continue;
    const l = pe.len || 1, nx = -(pe.b.z - pe.a.z) / l, nz = (pe.b.x - pe.a.x) / l;
    const x = (pe.a.x + pe.b.x) / 2 + nx * (pe.w / 2 - 1.1), z = (pe.a.z + pe.b.z) / 2 + nz * (pe.w / 2 - 1.1);
    if (world.blocked(x, z) || traffic.vehicles.some((v) => Math.hypot(v.pos.x - x, v.pos.z - z) < 7)) continue;
    traffic.addVehicle(new Vehicle(world, ['sedan', 'compact', 'pickup'][i % 3], x, z, Math.atan2(pe.b.z - pe.a.z, pe.b.x - pe.a.x)));
  }
  traffic.spawnIguanas(...landmarks.pos.seminario);
  hud = new HUD(world, landmarks);
  camPos.set(player.pos.x, 62, player.pos.z + 26);
  playBtn.disabled = false;
  loadingEl.textContent = 'Listo';
  renderer.render(scene, camera);
}

// ---------- cámara ----------
const camPos = new THREE.Vector3();
const camTarget = new THREE.Vector3();
const ZOOMS = [0.65, 1, 1.5];
let zoomIdx = 1, shake = 0;
function updateCamera(dt) {
  const v = player.vehicle;
  const sp = v ? v.absSpeed : 0;
  const base = v ? 80 + sp * 1.7 : 62;
  // en vertical (celular) se sube la cámara para ver más a los lados
  const portrait = camera.aspect < 1 ? Math.min(1.6, Math.pow(1 / camera.aspect, 0.55)) : 1;
  const h = base * ZOOMS[zoomIdx] * portrait;
  const look = v ? 0.7 : 0.2;
  const vx = v ? v.vel.x : Math.cos(player.heading) * player.speed;
  const vz = v ? v.vel.z : Math.sin(player.heading) * player.speed;
  const gy = heightAt(player.pos.x, player.pos.z);
  camTarget.set(player.pos.x + vx * look, gy, player.pos.z + vz * look);
  const want = new THREE.Vector3(camTarget.x, gy + h, camTarget.z + h * 0.42);
  camPos.lerp(want, Math.min(1, dt * 3.2));
  camera.position.copy(camPos);
  if (shake > 0) {
    camera.position.x += (Math.random() - 0.5) * shake;
    camera.position.z += (Math.random() - 0.5) * shake;
    shake = Math.max(0, shake - dt * 6);
  }
  camera.lookAt(camPos.x, camPos.y - h, camPos.z - h * 0.42);
  world.setRoofCap(camPos.y - gy - 14 + gy);
  if (renderer.shadowMap.enabled) {
    sun.position.set(camTarget.x + 120, 260, camTarget.z - 80);
    sun.target.position.copy(camTarget);
  }
}

// ---------- bucle ----------
let last = performance.now(), running = false, fpsAcc = 0, fpsN = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  pollInput();
  if (consumeEnter()) player.toggleCar();
  if (consumeCam()) zoomIdx = (zoomIdx + 1) % ZOOMS.length;
  player.update(dt);
  traffic.update(dt, player);
  if (player.vehicle && player.vehicle.impact > 7) shake = Math.min(2.5, player.vehicle.impact * 0.12);
  world.update(player.pos.x, player.pos.z);
  landmarks.update(dt);
  hud.update(dt, player);
  updateCamera(dt);
  renderer.render(scene, camera);
  // calidad adaptativa en teléfonos lentos
  fpsAcc += dt; fpsN++;
  if (fpsAcc > 3) {
    const avg = fpsAcc / fpsN;
    if (avg > 1 / 38 && pixelRatio > 1) { pixelRatio = Math.max(1, pixelRatio - 0.25); renderer.setPixelRatio(pixelRatio); }
    fpsAcc = 0; fpsN = 0;
  }
  if (running) requestAnimationFrame(frame);
}

playBtn.addEventListener('click', () => {
  document.getElementById('start').classList.add('hidden');
  hud.show();
  if (isTouch) initTouch();
  running = true;
  last = performance.now();
  if (!at) hud.toast('<b>Bienvenido al Malecón</b>Estás junto a La Rotonda, donde empieza la avenida 9 de Octubre. Explora libremente.', 6);
  requestAnimationFrame(frame);
});

boot().catch((e) => { console.error(e); loadingEl.textContent = 'No se pudo cargar el mapa: ' + e.message; });

// acceso para depurar desde la consola
window.__gye = { get player() { return player; }, get landmarks() { return landmarks; }, world, get traffic() { return traffic; }, scene, camera, renderer };
