import * as THREE from 'three';
import { World } from './world.js';
import { Traffic } from './traffic.js';
import { Player } from './player.js';
import { Vehicle } from './actors.js';
import { randomModelType, modelLabel, showroom } from './carmodels.js';
import { Landmarks } from './landmarks.js';
import { HUD } from './hud.js';
import { Sectors } from './sectors.js';
import { input, initTouch, pollInput, consumeEnter, consumeCam, consumeTime, clearPresses, isTouch } from './input.js';
import { handleActions, initKeyboardUI } from './keyboard.js';
import { CityMap } from './citymap.js';
import { Police } from './police.js';
import { DayNight } from './daynight.js';
import { NIGHT } from './fx.js';
import { Skids } from './skid.js';
import { Elevated, XRAY } from './elevated.js';
import { CityAudio } from './audio.js';
import { riverDist } from './hud.js';
import { heightAt, terrainMeta } from './terrain.js';
import { randomEdgeAround, nearestEdge } from './graph.js';
import { Look, patchTree } from './look.js';

const lowSpec = isTouch || navigator.hardwareConcurrency <= 4;
if (isTouch) document.body.classList.add('touch');

// ---------- render ----------
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isTouch, powerPreference: 'high-performance' });
let pixelRatio = Math.min(devicePixelRatio, isTouch ? 1.5 : 2);
renderer.setPixelRatio(pixelRatio);
renderer.setSize(innerWidth, innerHeight);

const SKY = new THREE.Color('#9cc8e6');
const scene = new THREE.Scene();
scene.background = SKY;
scene.fog = new THREE.Fog(SKY, lowSpec ? 260 : 340, lowSpec ? 520 : 760);
const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 1, 1500);

const hemi = new THREE.HemisphereLight('#d6ecff', '#8c8169', 1.25);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff1d8', 1.9);
sun.position.set(120, 260, -80);
scene.add(sun, sun.target);

// día y noche: empieza a las 4:30 de la tarde (o ?hora=20 para otra hora)
const hq = parseFloat(new URLSearchParams(location.search).get('hora'));
const daynight = new DayNight({ scene, sun, hemi, startHour: Number.isFinite(hq) ? ((hq % 24) + 24) % 24 : 16.5 });
const skids = new Skids(scene);
const sound = new CityAudio();

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  look.setSize(innerWidth, innerHeight);
});

// ---------- mundo ----------
const loadingEl = document.getElementById('loading');
const playBtn = document.getElementById('play');
playBtn.disabled = true;

const world = new World(scene, { radius: lowSpec ? 300 : 400 });
// calidad visual (sombras, nubes, brillo) según el equipo; ?calidad=alta|media|baja la fija
const look = new Look({ renderer, scene, camera, sun, world, isTouch });
look.initBloom();
const elevated = new Elevated(scene, world);
let traffic, player, landmarks, hud, cityMap, police;
const at = new URLSearchParams(location.search).get('en');

async function boot() {
  await world.init();
  const [pois, aerovia, stairs, places, sectors, metroRoutes] = await Promise.all([
    fetch('./data/pois.json').then((r) => r.json()),
    fetch('./data/aerovia.json').then((r) => r.json()),
    fetch('./data/stairs.json').then((r) => (r.ok ? r.json() : [])).catch(() => []),
    fetch('./data/places.json').then((r) => (r.ok ? r.json() : null)).catch(() => null),
    fetch('./data/sectors.json').then((r) => (r.ok ? r.json() : null)).catch(() => null),
    fetch('./data/metroroutes.json').then((r) => (r.ok ? r.json() : [])).catch(() => []),
  ]);
  // barrio de cada edificio, para los colores y estilos de fachada
  if (sectors) world.sectors = new Sectors(sectors);
  await elevated.init();
  scene.traverse((o) => { if (o.isLight) o.layers.enable(XRAY); });
  landmarks = new Landmarks(scene, world, pois, aerovia, lowSpec, stairs, places);
  // calles con vida: carros, peatones en las veredas, gente en parques y andenes, buses de la Metrovía
  traffic = new Traffic(scene, world, {
    cars: lowSpec ? 13 : 22, peds: lowSpec ? 22 : 40, park: lowSpec ? 14 : 26, metroBuses: lowSpec ? 2 : 4,
    lowSpec, daynight, metro: places && places.metro, metroRoutes,
  });
  // puestos policiales y retenes (antes del punto de inicio, para que ?en=reten, upc, eas o pai funcionen)
  police = new Police(scene, world, traffic, landmarks, lowSpec);
  await police.load();
  const r = landmarks.pos.rotonda;
  const spawn = { x: r[0] - 36, z: r[1] + 6 };
  // ?en=faro (o cualquier lugar de la lista), ?en=<cerro> o ?en=x,z para empezar en otro punto
  if (at) {
    const m = at.split(',').map(Number);
    if (m.length === 2 && m.every(Number.isFinite)) { spawn.x = m[0]; spawn.z = m[1]; }
    else if (landmarks.pos[at]) { spawn.x = landmarks.pos[at][0] + 25; spawn.z = landmarks.pos[at][1] + 25; }
    else {
      // ?en=santaana, carmen, sauces9, lomasurdesa, mapasingue, saneduardo, miradornorte, sanfelipe: la cima de cada cerro
      const h = (terrainMeta()?.hills || []).find((q) => q && q.key === at);
      if (h) { spawn.x = h.x + 10; spawn.z = h.z + 10; }
    }
  }
  // precarga los chunks alrededor del inicio
  world.frameBudget = 8;
  world.update(spawn.x, spawn.z);
  await new Promise((res) => {
    const tick = () => {
      world.update(spawn.x, spawn.z);
      const n = world.pending;
      loadingEl.textContent = n ? `Cargando el mapa… (${n})` : '';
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
    traffic.addVehicle(new Vehicle(world, randomModelType(0), x, z, Math.atan2(pe.b.z - pe.a.z, pe.b.x - pe.a.x)));
  }
  traffic.spawnIguanas(...landmarks.pos.seminario);
  hud = new HUD(world, landmarks, new Sectors(sectors));
  // mapa de la ciudad (M): el juego se pausa mientras está abierto
  cityMap = new CityMap({
    world, landmarks, hud, getPlayer: () => player,
    onOpen: () => { if (sound.ctx) sound.ctx.suspend(); },
    onClose: () => { clearPresses(); if (sound.ctx && !document.hidden) sound.ctx.resume(); last = performance.now(); },
  });
  police.setHUD(hud, sound, elevated);
  hud.extra = (c, x, z, S, R) => police.drawMinimap(c, x, z, S, R);
  cityMap.overlay = (...a) => police.drawCityMap(...a);
  camPos.set(player.pos.x, 62, player.pos.z + 26);
  patchTree(scene);
  playBtn.disabled = false;
  if (!document.getElementById('info') || document.getElementById('info').classList.contains('hidden')) playBtn.focus({ preventScroll: true });
  loadingEl.textContent = '';
  renderer.render(scene, camera);
}

// ---------- cámara ----------
// Sigue al jugador desde arriba y mira hacia adelante según la velocidad, con movimientos suaves:
// el adelanto, la altura y el ángulo de visión se acomodan cada uno a su propio ritmo.
const camPos = new THREE.Vector3();
const camTarget = new THREE.Vector3();
const lead = new THREE.Vector2();
const ZOOMS = [0.65, 1, 1.5];
let zoomIdx = 1, shake = 0, camH = 62, fov = 42;
function updateCamera(dt) {
  const v = player.vehicle;
  const sp = v ? v.absSpeed : 0;
  const base = v ? 78 + sp * 1.5 : 60;
  // en vertical (celular) se sube la cámara para ver más a los lados
  const portrait = camera.aspect < 1 ? Math.min(1.6, Math.pow(1 / camera.aspect, 0.55)) : 1;
  const hWant = base * ZOOMS[zoomIdx] * portrait;
  camH += (hWant - camH) * Math.min(1, dt * 1.6);
  const h = camH;
  // adelanto: mira hacia donde vas, más lejos cuanto más rápido (en vertical, más hacia arriba/abajo)
  const vx = v ? v.vel.x : Math.cos(player.heading) * player.speed;
  const vz = v ? v.vel.z : Math.sin(player.heading) * player.speed;
  const k = v ? 0.95 : 0.25, maxLead = h * 0.42;
  let lx = vx * k, lz = vz * k * (camera.aspect < 1 ? 1.25 : 1);
  const ll = Math.hypot(lx, lz);
  if (ll > maxLead) { lx *= maxLead / ll; lz *= maxLead / ll; }
  const lr = Math.min(1, dt * (v ? 2.2 : 3));
  lead.x += (lx - lead.x) * lr; lead.y += (lz - lead.y) * lr;
  // sobre un paso elevado la cámara sube con el carro; en el túnel se queda a ras del suelo
  const gy = Math.max(heightAt(player.pos.x, player.pos.z), v ? v.y : -Infinity);
  camTarget.set(player.pos.x + lead.x, gy, player.pos.z + lead.y);
  camPos.x += (camTarget.x - camPos.x) * Math.min(1, dt * 6);
  camPos.z += (camTarget.z + h * 0.42 - camPos.z) * Math.min(1, dt * 6);
  camPos.y += (gy + h - camPos.y) * Math.min(1, dt * 3);
  // a alta velocidad se abre un poco el ángulo para sentir la velocidad
  const fovWant = 42 + Math.min(1, sp / 30) * 6;
  if (Math.abs(fovWant - fov) > 0.05) {
    fov += (fovWant - fov) * Math.min(1, dt * 2);
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  camera.position.copy(camPos);
  if (shake > 0) {
    camera.position.x += (Math.random() - 0.5) * shake;
    camera.position.z += (Math.random() - 0.5) * shake;
    shake = Math.max(0, shake - dt * 6);
  }
  camera.lookAt(camPos.x, camPos.y - h, camPos.z - h * 0.42);
  world.setRoofCap(camPos.y - 14);
  // sol o luna
  sun.position.set(camTarget.x + daynight.dir.x * 300, gy + daynight.dir.y * 300, camTarget.z + daynight.dir.z * 300);
  sun.target.position.copy(camTarget);
}

// ---------- bucle ----------
let last = performance.now(), running = false, fpsAcc = 0, fpsN = 0, fpsCool = 1, lastVeh = null;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (cityMap && cityMap.isOpen) { if (running) requestAnimationFrame(frame); return; }
  pollInput();
  handleActions(player, hud, sound); // E / Enter / Espacio: subir y bajar; N sonido; K ayuda de teclas
  if (consumeCam()) zoomIdx = (zoomIdx + 1) % ZOOMS.length;
  if (consumeTime()) daynight.skip(1);
  daynight.update(dt);
  world.buildMat.emissiveIntensity = NIGHT.value * 0.9;
  world.roofMat.emissiveIntensity = NIGHT.value * 1.1;
  look.update(dt, daynight);
  hud.setClock(daynight.label, daynight.isDay);
  player.update(dt);
  traffic.update(dt, player);
  police.update(dt, player);
  if (player.vehicle && player.vehicle.impact > 7) shake = Math.min(2.5, player.vehicle.impact * 0.12);
  world.update(player.pos.x, player.pos.z);
  landmarks.update(dt, player.pos.x, player.pos.z);
  elevated.update(player, traffic.vehicles);
  skids.update(player.vehicle);
  sound.hornOn = !!player.vehicle && input.horn;
  // al subirse a un carro: qué modelo es
  if (player.vehicle !== lastVeh) {
    lastVeh = player.vehicle;
    const ml = lastVeh && modelLabel(lastVeh);
    if (ml) hud.toast(`<b>${ml.name}</b>${ml.kind}`, 3);
  }
  sound.update(dt, { vehicle: player.vehicle, night: NIGHT.value, nearRiver: riverDist(player.pos.x, player.pos.z, world), near: traffic.nearestAudible(player.pos.x, player.pos.z) });
  hud.update(dt, player);
  updateCamera(dt);
  look.render(elevated.xray);
  if (elevated.xray) {
    // dentro del túnel: se dibuja encima de la ciudad, como visto con rayos X
    renderer.autoClear = false;
    renderer.clearDepth();
    camera.layers.set(XRAY);
    renderer.render(scene, camera);
    camera.layers.set(0);
    renderer.autoClear = true;
  }
  // calidad adaptativa en teléfonos lentos
  fpsAcc += dt; fpsN++;
  if (fpsAcc > 3) {
    const avg = fpsAcc / fpsN;
    // primero se apagan brillo, sombras y nubes; después se baja la resolución.
    // tras cada cambio se deja pasar una ventana (el cambio de sombreadores da un tirón)
    if (fpsCool > 0) fpsCool--;
    else if (avg > 1 / 38) {
      if (look.degrade()) fpsCool = 1;
      else if (pixelRatio > 1 && !look.fixed) { pixelRatio = Math.max(1, pixelRatio - 0.25); renderer.setPixelRatio(pixelRatio); look.setPixelRatio(pixelRatio); }
    }
    fpsAcc = 0; fpsN = 0;
  }
  if (running) requestAnimationFrame(frame);
}

playBtn.addEventListener('click', () => {
  if (running) return;
  document.getElementById('start').classList.add('hidden');
  clearPresses();
  playBtn.blur();
  sound.start();
  hud.show();
  if (isTouch) initTouch();
  running = true;
  last = performance.now();
  if (!at) hud.toast('<b>Bienvenido al Malecón</b>Estás junto a La Rotonda, donde empieza la avenida 9 de Octubre. Explora libremente.', 6);
  requestAnimationFrame(frame);
  // el mapa de la ciudad se descarga en segundo plano para que abra al instante
  setTimeout(() => cityMap && cityMap.load(), 4000);
});

// mapa de la ciudad: tecla M, botón «Mapa» o tocando el minimapa
const openMap = (kbd) => { if (running && cityMap) { cityMap.kbd = kbd === true; cityMap.open(); } };
addEventListener('keydown', (e) => { if (e.code === 'KeyM' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) openMap(true); });
document.getElementById('btn-map').addEventListener('click', openMap);
document.getElementById('minimap').addEventListener('click', openMap);

document.getElementById('clock').addEventListener('click', () => daynight.skip(1));
const soundBtn = document.getElementById('btn-sound');
const paintSound = () => { soundBtn.textContent = sound.muted ? '🔇' : '🔊'; soundBtn.classList.toggle('off', sound.muted); };
paintSound();
soundBtn.addEventListener('click', () => { sound.start(); sound.setMuted(!sound.muted); paintSound(); });
initKeyboardUI({ soundBtn, playBtn, isRunning: () => running });

boot().catch((e) => { console.error(e); loadingEl.textContent = 'No se pudo cargar el mapa: ' + e.message; });

// acceso para depurar desde la consola
window.__gye = { look, daynight, sound, get player() { return player; }, get landmarks() { return landmarks; }, world, get traffic() { return traffic; }, get cityMap() { return cityMap; }, showroom: (h = 0) => showroom(traffic, Vehicle, player.pos.x, player.pos.z, h), get police() { return police; }, scene, camera, renderer };
