import * as THREE from 'three';
import { World } from './world.js';
import { initSuelo, groundY, pisoEn } from './suelo.js';
import { yo, casas } from './interior.js';
import { bajoTecho, pisoAnden } from './anden.js';
import { Traffic } from './traffic.js';
import { setTrailerRoads } from './traileres.js';
import { randomLook } from './crowd.js';
import { cuerpos } from './peatonropa.js';
import { vendedora } from './ropa.js';
import { gente, setGenteK, LOW as GENTE_LOW } from './gente.js';
import { VistaCarro, cuidaTrafico } from './vistacarro.js';
import { BocasTunel } from './bocatunel.js';
import { Player } from './player.js';
import { Vehicle, CAR_TYPES } from './actors.js';
import { Manejo } from './manejo.js';
import { sientaJugador } from './mototaxi.js';
import { tickVagones } from './vagones.js';
import { tickLuces } from './gusanitoluces.js';
import { sientaEnMoto } from './enmoto.js';
import { sientaEnAbierto } from './abierto.js';
import { terminalBuses } from './terminalbuses.js';
import { randomModelType, modelLabel, showroom, repaintCar, setDetailBudget, ownName, ownPaint, OWN_ID } from './carmodels.js';
import { Landmarks } from './landmarks.js';
import { Admin } from './admin.js';
import { adminPrefs } from './adminprefs.js';
import { arranca as ajustesGlobales, vigila as vigilaAjustes, traeEnlace } from './globales.js';
import { HUD } from './hud.js';
import { Sectors } from './sectors.js';
import { input, initTouch, pollInput, consumeEnter, consumeCam, consumeTime, clearPresses, esTactil, consumeView, consumeAtras, consumeLook, initLook } from './input.js';
import { esMovil } from './equipo.js';
import { Horizon, setLowFog } from './horizon.js';
import { StreetLevel } from './streetlevel.js';
import { handleActions, initKeyboardUI } from './keyboard.js';
import { CityMap } from './citymap.js';
import { Ruta } from './ruta.js';
import { Police } from './police.js';
import { Militares3D } from './militares3d.js';
import { Umos3D } from './umo3d.js';
import { Fire } from './fire.js';
import { Ambulances } from './ambulance.js';
import { DayNight } from './daynight.js';
import { NIGHT } from './fx.js';
import { Skids } from './skid.js';
import { Damage } from './damage.js';
import { Carjack } from './carjack.js';
import { Fight } from './fight.js';
import { levanta } from './vuelo.js';
import { Elevated, XRAY } from './elevated.js';
import { CityAudio, VOLUMES } from './audio.js';
import { zoneOf, tierOf } from './zones.js';
import { Radio, STATIONS } from './radio.js';
import { radioPrefs } from './radioprefs.js';
import { riverDist } from './hud.js';
import { heightAt, terrainMeta } from './terrain.js';
import { randomEdgeAround, nearestEdge, edgesNear, distToEdge } from './graph.js';
import { Look, patchTree, patchMaterial } from './look.js';
import { LUZ_MANOS } from './gestos3d.js';
import { Barrio } from './barrio.js';
import { Lluvia } from './lluvia.js';
import { Salpica } from './salpica.js';
import { Noche, patchHeroNight } from './noche.js';
import { Cangrejales } from './cangrejales.js';
import { Parked } from './parked.js';
import { Wallet, money$, round2 } from './economy.js';
import { Fuel } from './fuel.js';
import { MetroRide } from './metroride.js';
import { AeroRide, AERO_FARE } from './aeroride.js';
import { preloadRide, showRide, hideRide, preloadCarga, showCarga } from './rideview.js';
import { LUGARES, Prueba, salida, creaVehiculo } from './prueba.js';
import { Jobs } from './jobs.js';
import { SaveGame } from './save.js';
import { initStartSave } from './savescreen.js';
import { Missions } from './missions.js';
import { Musica } from './musica.js';
import { Algarabia } from './algarabia.js';
import { MISSIONS as MISSION_LIST, ENCARGOS } from './story.js';
import { Options, prefs as optPrefs } from './options.js';
import { setDetailedCars, carCredits, swingDoor, setDetailTex } from './car3d.js';
import { setBusLejos } from './bus3d.js';
import { setTrailerLejos } from './trailer3d.js';
import { Phone } from './phone.js';
import { setOverlayHooks, overlayOpen } from './controls.js';
import { Historial } from './historial.js';
import { Vestuario } from './vestuario.js';
import { Entradas } from './entradas.js';
import { setCerradas } from './cerradas.js';
import { Motor } from './motor.js';
import { alumbra, apagaFaros } from './faros.js';

const lowSpec = esMovil || navigator.hardwareConcurrency <= 4;
setDetailBudget(lowSpec ? 6 : 12); // carros detallados de cerca a la vez (car3d.js)
if (lowSpec) { setDetailTex(1024); setBusLejos(45, 2); setTrailerLejos(38, 1); } // y sus texturas, a menos tamaño; el articulado de la Metrovía, entero solo más cerca
if (esTactil()) document.body.classList.add('touch'); // en una PC con pantalla táctil lo cambia input.js

// ---------- render ----------
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !esMovil, powerPreference: 'high-performance' });
let pixelRatio = Math.min(devicePixelRatio, esMovil ? 1.5 : 2);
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
const skids = new Skids(scene, { lowSpec });
const damage = new Damage(scene, lowSpec); // abolladuras, luces rotas, chispas y humo
const sound = new CityAudio();
const radio = new Radio(sound, { clock: () => daynight.label, mono: esMovil });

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
initSuelo(world); // el piso que pisan los pies del protagonista (suelo.js)
// calidad visual (sombras, nubes, brillo) según el equipo; ?calidad=alta|media|baja la fija
const look = new Look({ renderer, scene, camera, sun, world, esMovil });
const horizon = new Horizon(scene, world, { lowSpec, quality: () => look.tier });
const streetLevel = new StreetLevel(scene, world, { lowSpec }); // plantas bajas en relieve para la vista baja
look.initBloom();
// aguaceros de invierno con calles mojadas (lluvia.js) y la noche con vida: neones, ventanas, puentes (noche.js)
const lluvia = new Lluvia({ scene, camera, world, sound, tier: look.tier });
const salpica = new Salpica(scene, { tier: look.tier, lowSpec, sound }); // el agua que tiran las llantas al pisar un charco (salpica.js)
const noche = new Noche(scene, world, { tier: look.tier, camera });
const elevated = new Elevated(scene, world);
let algarabia, traffic, player, landmarks, hud, cityMap, police, carjack, fight, fire, ambulances, barrio, cangrejales, parkedCars, fuelSt, jobs, missions, metroRide, aeroRide, ownCar = null, startHome = false, manejo, militares, umos, vestuario, entradas;
const wallet = new Wallet(); // el personaje empieza con $5 (economy.js)
const at = new URLSearchParams(location.search).get('en');
// partida guardada en el navegador (save.js): dinero, el Deepal, dónde quedaste y el avance.
// Con ?en= (lugares de prueba) no se lee ni se escribe, para no pisar la partida de verdad.
const saveGame = new SaveGame({ off: !!at });
const saved = saveGame.data;
const resume = !!(saved && saved.player);
const progress = saved ? { ...saved.progress } : { jobs: 0, earned: 0, since: Date.now() };
if (saved) wallet.money = saved.money;
if (saved && saved.hour !== undefined && !Number.isFinite(hq)) { daynight.hour = saved.hour; daynight.apply(); }
initStartSave(saveGame, playBtn);

async function boot() {
  await world.init();
  const [pois, aerovia, stairs, places, sectors, metroRoutes, adminBase, trailerRoads] = await Promise.all([
    fetch('./data/pois.json').then((r) => r.json()),
    fetch('./data/aerovia.json').then((r) => r.json()),
    fetch('./data/stairs.json').then((r) => (r.ok ? r.json() : [])).catch(() => []),
    fetch('./data/places.json').then((r) => (r.ok ? r.json() : null)).catch(() => null),
    fetch('./data/sectors.json').then((r) => (r.ok ? r.json() : null)).catch(() => null),
    fetch('./data/metroroutes.json').then((r) => (r.ok ? r.json() : [])).catch(() => []),
    // la copia de los ajustes de Admin que viene con el juego (adminprefs.js)
    fetch('./admin.json').then((r) => (r.ok ? r.json() : null)).catch(() => null),
    // las vías por donde pasan los tráileres (traileres.js); sin este archivo no sale ninguno
    fetch('./data/trailers.json').then((r) => (r.ok ? r.json() : null)).catch(() => null),
  ]);
  setTrailerRoads(trailerRoads);
  // los ajustes de Admin, iguales para todos los jugadores: los últimos guardados o, si no llegan, los que vienen con el juego (globales.js)
  await traeEnlace();
  await ajustesGlobales(adminBase, fetch('./radio/radio.json').then((r) => (r.ok ? r.json() : null)).catch(() => null));
  // troncales de la Metrovía: recorridos, orden de las paradas y las estaciones (las de OSM y las paradas
  // nuevas de la Troncal 4 y las terminales, en una sola lista; metro-lines.mjs). El formato viejo era solo la lista de recorridos.
  const metro = Array.isArray(metroRoutes) ? { routes: metroRoutes, lines: [], stations: places && places.metro } : metroRoutes;
  if (places && metro.stations) places.metro = metro.stations;
  // barrio de cada edificio, para los colores y estilos de fachada
  if (sectors) world.sectors = new Sectors(sectors);
  // urbanizaciones cerradas de Samborondón: sin rejas en las casas ni tiendas de barrio adentro (cerradas.js)
  setCerradas(places);
  // las paradas de bus no se ponen encima de las estaciones de la Metrovía (streets.js)
  if (places && places.metro) world.metroStops = places.metro;
  await elevated.init();
  scene.traverse((o) => { if (o.isLight) o.layers.enable(XRAY); });
  landmarks = new Landmarks(scene, world, pois, aerovia, lowSpec, stairs, places);
  // panel de administración (⚙️ Opciones → Administración, o ?admin): ver cada modelo aparte, cambiar el color de
  // los carros y apagar modelos; se engancha ahora, antes de armar la ciudad, para que lo apagado no se arme (admin.js)
  prueba = new Prueba({
    ocupado: () => !running || traveling || admin.isOpen || (cityMap && cityMap.isOpen) || (options && options.isOpen) || overlayOpen(),
    precarga: (L) => { const p = salida(L), C = world.C; for (const dx of [-1, 0, 1]) for (const dz of [-1, 0, 1]) { const i = Math.floor((p.x + dx * 220) / C), j = Math.floor((p.z + dz * 220) / C); if (`${i}_${j}` in world.manifest.chunks) world.region(i, j).promise.catch(() => {}); } },
    onEmpieza: (spec, L, gente) => probarVehiculo(spec, L, gente), onReinicia: () => probarVehiculo(prueba.spec, prueba.en.L, prueba.en.gente), onVuelve: () => volverAlAdmin(),
    onCierra: () => { clearPresses(); last = performance.now(); },
  });
  admin = new Admin({
    onProbar: (spec) => prueba.pregunta(spec), motor: new Motor(() => sound), tapado: () => prueba.isOpen,
    world, getLandmarks: () => landmarks, isTouch: esMovil, clock: () => daynight.label,
    onOpen: () => { if (options) options.close(); if (fuelSt) fuelSt.close(); if (sound.ctx) sound.ctx.suspend(); if (radio) radio.pause(); },
    onClose: () => { if (prueba.activa && !traveling) return dejaDeProbar(); clearPresses(); if (sound.ctx && !document.hidden && !traveling && running) sound.ctx.resume(); last = performance.now(); },
  });
  admin.hookGame(landmarks);
  vigilaAjustes(() => admin.isOpen);
  // calles con vida: carros, peatones en las veredas, gente en parques y andenes, buses de la Metrovía
  traffic = new Traffic(scene, world, {
    cars: lowSpec ? 17 : 30, peds: lowSpec ? 26 : 50, park: lowSpec ? 14 : 26, metroBuses: lowSpec ? 3 : 6,
    lowSpec, daynight, metro: places && places.metro, metroRoutes: metro.routes,
  });
  bocas = new BocasTunel(elevated, scene, XRAY);
  cuidaTrafico(traffic, world, camera, vistaCarro, () => lowT > 0.5 && !!player && !!player.vehicle, lowSpec, () => input.mirando); // vista detrás del carro: nada nace a la vista
  traffic.camara = camera; traffic.p3d.alCrear = traffic.crowd.alCrear = LUZ_MANOS.alCrear = patchMaterial;
  traffic.bancas.patch = patchMaterial; traffic.bancas.north = landmarks.north; // las bancas nuevas no caen sobre lo que ya está armado (bancas.js)
  // los militares en 3D: los que estén puestos en cualquier lugar o carro de la ciudad (militares3d.js)
  militares = new Militares3D(scene, { lowSpec, sombras: !lowSpec }); militares.alCrear = patchMaterial;
  // y los policías de la UMO: su cuartel de Durán y los cordones (umo3d.js, cordonumo.js)
  umos = new Umos3D(scene, { lowSpec, sombras: !lowSpec }); umos.alCrear = patchMaterial;
  // los buses urbanos que entran, paran y salen de los andenes del Terminal Terrestre (terminalbuses.js)
  terminalBuses(traffic, Vehicle, { lowSpec });
  // carros parqueados de verdad en los parqueaderos y las entradas de las casas (parked.js)
  parkedCars = new Parked(scene, world, traffic, { lowSpec, Vehicle });
  // vida de barrio: rótulos pintados, grafitis, postes con cables y vendedores ambulantes (antes de la precarga)
  barrio = new Barrio(scene, world, { lowSpec, places });
  if (barrio.crowd) { traffic.multitudes.push(barrio.crowd); barrio.crowd.alCrear = patchMaterial; }
  noche.init(pois);
  // el Bulevar de Los Sauces, la zona de los cangrejales (Av. Isidro Ayora junto a Sauces 6; ?en=cangrejales)
  cangrejales = new Cangrejales(scene, world, traffic, landmarks, { lowSpec, sound, Vehicle, carType: randomModelType, renderer });
  // puestos policiales y retenes (antes del punto de inicio, para que ?en=reten, upc, eas o pai funcionen)
  police = new Police(scene, world, traffic, landmarks, lowSpec);
  await police.load();
  // estaciones de bomberos con sus camiones cisterna (?en=bomberos, cuartel1, cia2…)
  fire = new Fire(scene, world, traffic, landmarks, lowSpec);
  await fire.load();
  // ambulancias en las entradas de emergencia de los hospitales y clínicas (?en=ambulancia, vernaza, htmc…)
  ambulances = new Ambulances(scene, world, traffic, landmarks);
  // gasolineras reales de OpenStreetMap (?en=gasolinera, electrolinera) y los trabajos con pago
  fuelSt = new Fuel(scene, world, landmarks, wallet, damage);
  jobs = new Jobs(scene, world, traffic, landmarks, wallet, damage);
  await Promise.all([fuelSt.load(), jobs.load()]);
  // viajar en la Metrovía de una estación a otra (B o 🚇 junto al andén)
  metroRide = new MetroRide(metro, { wallet, daynight, onRide: metroTo, canRide: rideBlock, onOpen: preloadRide });
  // viajar en la Aerovía entre Av. Quito y 9 de Octubre, Los 4 Mosqueteros y Durán (B o 🚇 junto a la estación)
  aeroRide = new AeroRide(landmarks.aeroFrames || [], { wallet, daynight, onRide: aeroTo, canRide: () => rideBlock('la Aerovía'), onOpen: () => preloadRide('aerovia') });
  metroRide.aero = aeroRide;
  // punto de partida: en Sauces 9, en la vereda de enfrente de la UPC y mirando hacia ella
  // (sin la UPC en los datos, junto a La Rotonda del Malecón)
  const home = police.posts.find((p) => p.k === 'upc' && p.n === 'Sauces 9' && (p.r || p.street));
  const r = landmarks.pos.rotonda;
  const spawn = { x: r[0] - 36, z: r[1] + 6 };
  let face = null;
  if (!at && home && !resume) {
    const q = home.r || home.street, ux = Math.cos(q.a), uz = Math.sin(q.a), nx = -uz, nz = ux, s = -(q.s || 1);
    spawn.x = q.x + nx * s * (q.w / 2 + 1.8); spawn.z = q.z + nz * s * (q.w / 2 + 1.8);
    face = { x: home.b.x, z: home.b.z };
    // el Deepal estacionado en esta orilla, al lado del personaje, cerca de la esquina
    home.car0 = [-1.5, -6.5, -10].map((u) => ({ x: q.x + nx * s * (q.w / 2 - 1.3) + ux * u, z: q.z + nz * s * (q.w / 2 - 1.3) + uz * u, a: q.a }));
    startHome = true;
  }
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
  // partida guardada: donde quedó el personaje
  if (resume) { spawn.x = saved.player.x; spawn.z = saved.player.z; }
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
  // su carro propio, un Deepal S05 plateado (carmodels.js), estacionado al lado
  const ownAt = makeOwnCar;
  // punto de inicio sobre una calle libre
  const e = face || (resume && saved.car) ? null : at ? nearestEdge(spawn.x, spawn.z, 25, (e) => e.drive) : nearestEdge(spawn.x, spawn.z, 60, (e) => e.drive);
  if (face) {
    const c = home.car0.find((c) => !world.blocked(c.x, c.z, 1.2));
    if (c) ownAt(c.x, c.z, c.a);
  }
  if (e) {
    const t = 0.5;
    spawn.x = e.a.x + (e.b.x - e.a.x) * t; spawn.z = e.a.z + (e.b.z - e.a.z) * t;
    const l = e.len || 1, nx = -(e.b.z - e.a.z) / l, nz = (e.b.x - e.a.x) / l;
    spawn.x += nx * (e.w / 2 + 1.8); spawn.z += nz * (e.w / 2 + 1.8);
    const car = ownAt(spawn.x - nx * 3.1, spawn.z - nz * 3.1, Math.atan2(e.b.z - e.a.z, e.b.x - e.a.x));
    car.pos.x += Math.cos(car.heading) * 2.5; car.pos.z += Math.sin(car.heading) * 2.5; car.sync();
  }
  // lugares que dicen exactamente dónde aparecer, hacia dónde mirar y dónde queda el carro (cangrejales.js)
  const ex = at && !resume && landmarks.exact && landmarks.exact[at];
  if (ex) {
    spawn.x = ex.x; spawn.z = ex.z;
    if (ex.face) face = ex.face;
    if (ownCar && ex.car) { ownCar.pos.x = ex.car.x; ownCar.pos.z = ex.car.z; ownCar.heading = ex.car.h; ownCar.sync(); }
  }
  // partida guardada: el Deepal donde lo dejaste, con su color, su batería y sus golpes
  if (resume && saved.car) {
    const c = saved.car;
    const car = ownAt(c.x, c.z, c.heading);
    if (c.paint) repaintCar(car, c.paint);
    car.fuel = c.fuel;
    damage.restore(car, c);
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
  patchHeroNight(player.mesh); // de noche el personaje lleva una luz suave de contorno (noche.js)
  // la ropa (vestuario.js): se cambia en la casa esquinera de Sauces 9 y queda en la partida
  vestuario = new Vestuario({
    player, scene, lm: landmarks,
    alCrear: (m) => { patchHeroNight(m); patchTree(m); },
    isBusy: () => !running || traveling || missions.talk.isOpen || cityMap.isOpen || metroRide.isOpen || aeroRide.isOpen || (phone && phone.isOpen) || options.isOpen || admin.isOpen || overlayOpen(),
    onOpen: () => { fuelSt.close(); if (sound.ctx) sound.ctx.suspend(); radio.pause(); },
    onClose: () => { clearPresses(); if (sound.ctx && !document.hidden && !traveling) sound.ctx.resume(); last = performance.now(); },
    onChange: () => saveGame.soon(1),
  });
  entradas = new Entradas({ player, scene, flash: (t, s) => hud && hud.flash(t, s) }); // las puertas de la calle de las casas a las que se entra
  saveGame.register('ropa', { save: () => vestuario.save(), load: (d) => vestuario.load(d) });
  if (face) player.heading = Math.atan2(face.z - spawn.z, face.x - spawn.x);
  if (resume) {
    player.heading = saved.player.heading;
    // si ibas manejando tu carro, sigues adentro (destrozado o quemado, te bajas al lado)
    if (saved.player.inOwn && ownCar && Math.hypot(ownCar.pos.x - player.pos.x, ownCar.pos.z - player.pos.z) < 12) {
      ownCar.driver = 'player'; player.vehicle = ownCar; player.mesh.visible = false;
      player.pos.x = ownCar.pos.x; player.pos.z = ownCar.pos.z;
      if (ownCar.dead) player.toggleCar();
      lastVeh = player.vehicle;
    }
  }
  // modo de pruebas: el Deepal al lado, sin daño y al 100% (también en la partida guardada y con ?en=)
  deepalAlLado();
  // al arrestarte, el Deepal te espera al lado, reparado y cargado (modo de pruebas)
  police.onBust = () => deepalAlLado();
  // el conductor que se baja cuando le quitas el carro
  carjack = new Carjack(scene, world, traffic, police);
  player.carjack = carjack;
  // carro que ya no anda en un puente o un túnel: el piso libre más cercano que no quede bajo la vía elevada
  player.liftExit = (v) => {
    for (let r = 4; r <= 260; r += 2) {
      const n = Math.max(8, Math.ceil(r * 1.5));
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2, x = v.pos.x + Math.cos(a) * r, z = v.pos.z + Math.sin(a) * r;
        if (footFree(x, z) && !elevated.near(x, z)) return { x, z };
      }
    }
    return null;
  };
  traffic.onRemove = (v) => damage.release(v);
  damage.onGolpe = (v, imp, destrozado) => player.cojera.choca(v, imp, destrozado); // si se baja, cojea (cojera.js)
  // carro destrozado, en llamas o que explota: aviso, sonido y sacudón de cámara
  damage.onEvent = (type, v, d) => {
    if (type === 'fire' && v === player.vehicle) hud.toast('<b>¡Tu carro se está quemando!</b>Bájate y aléjate antes de que explote.', 5);
    if (type === 'dead' && v === player.vehicle) hud.toast('<b>El motor no da más</b>El carro quedó destrozado: bájate y busca otro.', 4);
    if (type === 'boom') {
      sound.boom(d);
      if (d < 70) { const sk = 2.6 * (1 - d / 70); if (sk > shake) { shake = sk; shakeDir.set(0, 0); } }
      // si el jugador seguía adentro, la explosión lo saca
      if (v === player.vehicle) { v.vel.x = v.vel.z = 0; player.toggleCar(); }
      else if (!player.vehicle && d < 9 && d > 0.1) {
        const k = (9 - d) * 0.35;
        player.pos.x += ((player.pos.x - v.pos.x) / d) * k; player.pos.z += ((player.pos.z - v.pos.z) / d) * k;
      }
    }
  };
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
  // puñetes, patadas, combos y cubrirse; la gente que recibe los golpes (fight.js)
  fight = new Fight({ player, traffic, police, carjack, sound, hud, world, input, gente, heightAt, piso: pisoEn });
  traffic.fight = fight;
  lluvia.onStart = (k) => hud.toast(k === 'aguacero' ? '<b>🌧️ Se largó el aguacero</b>Las calles se ponen resbalosas y los faroles se reflejan en los charcos.' : '<b>🌦️ Empezó a llover</b>Garúa sobre la ciudad.', 4);
  // mapa de la ciudad (M): el juego se pausa mientras está abierto
  cityMap = new CityMap({
    world, landmarks, hud, getPlayer: () => player,
    onOpen: () => { if (sound.ctx) sound.ctx.suspend(); radio.pause(); },
    onClose: () => { clearPresses(); if (sound.ctx && !document.hidden && !traveling) sound.ctx.resume(); last = performance.now(); },
  });
  // ruta por las calles hasta el destino (ruta.js): la dibujan el minimapa y el mapa grande
  hud.ruta = new Ruta({ getPlayer: () => player });
  hud.ruta.onChange = () => { if (cityMap.isOpen) { cityMap.paintDest(); cityMap.redraw(); } };
  police.setHUD(hud, sound, elevated);
  radio.setHUD(hud);
  fire.setHUD(hud, sound);
  ambulances.setHUD(hud, sound);
  wallet.bind();
  // el aviso de alerta policial va debajo del dinero y la velocidad, para no taparlos
  { const al = document.getElementById('alert'), dash = document.getElementById('dash'); if (al && dash) dash.after(al); }
  fuelSt.setHUD(hud);
  metroRide.setHUD(hud);
  aeroRide.setHUD(hud);
  jobs.setHUD(hud);
  jobs.camera = camera;
  // la partida se guarda al ganar o gastar plata, cada 15 s y al cerrar la página (save.js)
  wallet.onChange = () => saveGame.soon(1);
  jobs.onPay = (a) => { progress.jobs++; progress.earned = round2(progress.earned + a); };
  saveGame.collect = collectSave;
  saveGame.onFail = () => hud.flash('No se pudo guardar la partida en este navegador', 3);
  // misiones con historia (missions.js): escenas de diálogo con los personajes; el juego se pausa durante la escena
  missions = new Missions({ scene, world, traffic, police, jobs, wallet, hud, camera });
  missions.talk.onOpen = () => { if (sound.ctx) sound.ctx.suspend(); radio.pause(); };
  missions.talk.onClose = () => { clearPresses(); if (sound.ctx && !document.hidden) sound.ctx.resume(); last = performance.now(); };
  // el avance de las misiones va en la partida guardada (save.js); con ?mision= (prueba) no se lee ni se escribe
  if (!missions.test) {
    saveGame.register('misiones', { save: () => missions.save(), load: (d) => missions.load(d) });
    missions.onProgress = () => saveGame.write();
  }
  // «Las Cafivas» (cafivas.js): peleas, música, la hora, el salto al comienzo y el carro cuando queda destrozado
  Object.assign(missions, { fight, daynight, musica: new Musica(sound, radio), camK: 1 });
  algarabia = new Algarabia(sound, fight);
  missions.onSalto = (m, done) => travelTo({ x: m.salto.x, z: m.salto.z, name: m.salto.name }, { x: m.salto.road[0], z: m.salto.road[1] }, { hora: m.salto.hora, aPie: true, done });
  // repetir una misión completada (historial.js): te deja frente a quien la da, en tu carro si la misión lo pide y vas en él
  missions.onIr = (p, m, done) => travelTo({ x: p.x + Math.cos(p.h + Math.PI) * 3, z: p.z + Math.sin(p.h + Math.PI) * 3, name: p.label }, { x: p.x, z: p.z }, { aPie: !m.car, done });
  missions.fixCar = (v) => {
    let c = v;
    if (!c || c.burnt || c.fire || !traffic.vehicles.includes(c)) {
      // quemado o perdido: sigues en tu carro, reparado, en la calle más cercana
      if (player.vehicle) { player.vehicle.driver = null; player.vehicle = null; player.mesh.visible = true; player.standUp(); lastVeh = null; }
      deepalAlLado();
      c = ownCar;
      if (!c) return null;
    }
    c.vel.x = c.vel.z = 0; c.yawRate = 0; c.sliding = false; c.accel = 0; c.impact = 0; c.hit = null;
    damage.repair(c);
    if (c.fuel !== undefined) c.fuel = Math.max(c.fuel, 0.8);
    c.sync();
    return c;
  };
  // menú de opciones (O o el botón ⚙️): el juego se pausa mientras está abierto (options.js)
  options = new Options({
    isBusy: () => !running || traveling || missions.talk.isOpen || cityMap.isOpen || metroRide.isOpen || aeroRide.isOpen || (phone && phone.isOpen) || admin.isOpen || overlayOpen(),
    onOpen: () => { fuelSt.close(); if (sound.ctx) sound.ctx.suspend(); radio.pause(); },
    onClose: () => { clearPresses(); if (sound.ctx && !document.hidden && !traveling) sound.ctx.resume(); last = performance.now(); },
  });
  // pantallas de controles (F1 o ?) y de créditos: el juego se pausa mientras están abiertas (controls.js, start.js)
  setOverlayHooks({
    running: () => running,
    flipRun: () => { input.runToggle = !input.runToggle; },
    isBusy: () => traveling || missions.talk.isOpen || cityMap.isOpen || metroRide.isOpen || aeroRide.isOpen || (phone && phone.isOpen) || options.isOpen || admin.isOpen,
    onOpen: () => { fuelSt.close(); if (sound.ctx) sound.ctx.suspend(); radio.pause(); },
    onClose: () => { clearPresses(); if (sound.ctx && !document.hidden && !traveling) sound.ctx.resume(); last = performance.now(); },
  });
  // historial de misiones (Tab o el botón 📋): las completadas, las que faltan y repetir una; el juego se pausa (historial.js).
  // Mientras está abierto cuenta como una pantalla de encima: overlayOpen(), en controls.js
  historial = new Historial({
    missions,
    isBusy: () => !running || traveling || missions.talk.isOpen || cityMap.isOpen || metroRide.isOpen || aeroRide.isOpen || (phone && phone.isOpen) || options.isOpen || admin.isOpen || overlayOpen(),
    onOpen: () => { fuelSt.close(); if (sound.ctx) sound.ctx.suspend(); radio.pause(); },
    onClose: () => { clearPresses(); if (sound.ctx && !document.hidden && !traveling) sound.ctx.resume(); last = performance.now(); },
  });
  // volumen por canal (general, carro, calle, radio, música): se oye una muestra al moverlo aunque el juego esté en pausa
  let volT = 0;
  options.volume = {
    items: VOLUMES,
    muted: () => sound.muted,
    get: (k) => sound.vol[k],
    set: (k, v) => {
      const ok = sound.setVolume(k, v);
      if (sound.ctx && !document.hidden) {
        sound.ctx.resume();
        sound.sample(k);
        clearTimeout(volT);
        volT = setTimeout(() => { if (sound.ctx && (options.isOpen || admin.isOpen || overlayOpen())) sound.ctx.suspend(); }, 900);
      }
      return ok;
    },
  };
  options.onChange = (k, on) => { if (k === 'gasto') fuelSt.lastPct = null; if (k === 'carros3d') setDetailedCars(on); }; // repinta el medidor
  options.credits = carCredits; // la lista de carros detallados (también la usa la prueba de administración)
  setDetailedCars(optPrefs.carros3d);
  // el teléfono (P o 📱): mensajes de la app QuéFue para aceptar misiones; el juego se pausa mientras está abierto (phone.js)
  phone = new Phone({
    missions, hud, sound, clock: () => daynight.label,
    isBusy: () => !running || traveling || missions.talk.isOpen || cityMap.isOpen || metroRide.isOpen || aeroRide.isOpen || options.isOpen || admin.isOpen || overlayOpen(),
    inCar: () => !!(player && player.vehicle), // manejando, el teléfono se ve en la mano dentro del carro
    onOpen: () => { fuelSt.close(); if (sound.ctx) sound.ctx.suspend(); radio.pause(); },
    onClose: () => { clearPresses(); if (sound.ctx && !document.hidden && !traveling) sound.ctx.resume(); last = performance.now(); },
  });
  missions.phone = phone;
  phone.rebuild([...MISSION_LIST, ...ENCARGOS], (m) => missions.done.has(m.id), (m) => missions.isAccepted(m) && !m.auto);
  hud.extra = (c, x, z, S, R) => { police.drawMinimap(c, x, z, S, R); fire.drawMinimap(c, x, z, S, R); ambulances.drawMinimap(c, x, z, S, R); if (!prueba.activa) missions.drawMinimap(c, x, z, S, R); };
  cityMap.overlay = (...a) => { police.drawCityMap(...a); if (!prueba.activa) missions.drawCityMap(...a); };
  cityMap.onTravel = (d, road) => (prueba.activa ? pruebaAlMapa(d, road) : travelTo(d, road)); // «Ir ahí» o T en el mapa
  { const open = cityMap.open.bind(cityMap); cityMap.open = () => { preloadCarga(); open(); }; } // al abrir el mapa ya se baja la imagen de carga
  camPos.set(player.pos.x, 62, player.pos.z + 26);
  patchTree(scene);
  manejo = new Manejo({ world, elevated, traffic, player }); // la física de lo que manejas (se baja aparte)
  window.__gye.manejo = manejo;
  manejo.cargar();
  await Promise.race([vestuario.listo, new Promise((r) => setTimeout(r, 5000))]); // la ropa de la partida, si ya está bajando
  playBtn.disabled = false;
  if (!overlayOpen()) playBtn.focus({ preventScroll: true });
  loadingEl.textContent = '';
  renderer.render(scene, camera);
  // si se pidió el panel de administración (?admin, o los toques o «admin» mientras cargaba), se abre ahora
  if (wantAdmin) admin.open(adminTab);
}

// ---------- modo de pruebas: el Deepal siempre a mano ----------
// Mientras se desarrolla el juego: cada vez que el personaje aparece (al empezar, al retomar la partida, con ?en=,
// tras un arresto) o se traslada (Ir ahí / T en el mapa, Metrovía, Aerovía), su Deepal S05 queda al lado, sin daño
// y con la batería al 100%. Si se quemó, aparece uno nuevo con el mismo color. Para apagarlo: DEEPAL_SIEMPRE = false.
const DEEPAL_SIEMPRE = true;
function makeOwnCar(x, z, a) {
  const car = new Vehicle(world, 'propio', x, z, a);
  car.own = true;
  // con el color escogido en el panel de administración (sin escoger, el plateado de siempre)
  if (ownPaint() !== car.t.paint) repaintCar(car, ownPaint());
  traffic.addVehicle(car);
  ownCar = car;
  return car;
}
// el color escogido en el panel de administración se le pone de una vez; si está abollado, al arreglarlo
adminPrefs.onChange((k) => {
  if (k !== 'pick:' + OWN_ID && k !== 'pick:*') return;
  const c = ownCar, want = ownPaint();
  if (!c || c.burnt || c.fire || (c.paint || c.t.paint) === want) return;
  c.wantPaint = repaintCar(c, want) ? null : want;
  saveGame.soon(1);
});
damage.onRepair = (v) => {
  if (v !== ownCar || !v.wantPaint) return;
  const p = v.wantPaint;
  v.wantPaint = null;
  repaintCar(v, p);
};
// el borde de la calle para carros más cercano al personaje, en el sentido de la vía (lo más pegado posible)
function curbNear(x, z) {
  const free = (px, pz) => !world.blocked(px, pz, 1.2) && !elevated.near(px, pz) && !traffic.vehicles.some((v) => v !== ownCar && Math.hypot(v.pos.x - px, v.pos.z - pz) < 6);
  const list = [];
  for (const e of edgesNear(x, z, 80)) {
    if (!e.drive || e.steps || !(e.w > 4) || /^(motorway|trunk)/.test(e.t || '')) continue; // en autopista no: travelSpot
    const ex = e.b.x - e.a.x, ez = e.b.z - e.a.z, L2 = ex * ex + ez * ez;
    if (L2 < 25) continue;
    const t = Math.max(0, Math.min(1, ((x - e.a.x) * ex + (z - e.a.z) * ez) / L2));
    list.push({ e, t, d: Math.hypot(e.a.x + ex * t - x, e.a.z + ez * t - z) });
  }
  list.sort((a, b) => a.d - b.d);
  let best = null;
  for (const { e, t, d } of list.slice(0, 12)) {
    if (best && d > best.d + 4) break;
    const L = Math.sqrt((e.b.x - e.a.x) ** 2 + (e.b.z - e.a.z) ** 2), a = Math.atan2(e.b.z - e.a.z, e.b.x - e.a.x);
    const ux = Math.cos(a), uz = Math.sin(a), nx = -uz, nz = ux;
    for (const du of [0, 4, -4, 8, -8, 13, -13]) {
      const tt = t + du / L;
      if (tt < 0.05 || tt > 0.95) continue;
      const mx = e.a.x + (e.b.x - e.a.x) * tt, mz = e.a.z + (e.b.z - e.a.z) * tt;
      for (const sd of e.oneway ? [1] : [1, -1]) {
        const cx = mx + nx * sd * (e.w / 2 - 1.3), cz = mz + nz * sd * (e.w / 2 - 1.3);
        const dd = Math.hypot(cx - x, cz - z);
        if (best && dd >= best.d) continue;
        if (free(cx, cz)) best = { cx, cz, ca: sd > 0 ? a : a + Math.PI, d: dd };
      }
    }
  }
  return best && best.d < 60 ? best : null;
}
// un lugar libre para el carro junto al personaje cuando no hay calle cerca (parque, plaza, cerro)
function carSpotNear(x, z) {
  for (let r = 4; r <= 40; r += 2) {
    const n = Math.max(8, Math.ceil(r * 1.2));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2, cx = x + Math.cos(a) * r, cz = z + Math.sin(a) * r;
      if (world.blocked(cx, cz, 1.4) || elevated.near(cx, cz) || (world.inWater && world.inWater(cx, cz))) continue;
      if (traffic.vehicles.some((v) => v !== ownCar && Math.hypot(v.pos.x - cx, v.pos.z - cz) < 5.5)) continue;
      return { cx, cz, ca: a + Math.PI / 2 };
    }
  }
  return null;
}
// devuelve 'in' si va adentro, 'near' si quedó al lado, '' si apagado o sin lugar
function deepalAlLado() {
  if (!DEEPAL_SIEMPRE || !player || !traffic) return '';
  let c = ownCar, isNew = false;
  const inside = !!c && player.vehicle === c;
  // quemado, en llamas o fuera de la escena: queda la carcasa (ya no es el propio) y aparece uno nuevo
  if (c && (c.burnt || c.fire || !traffic.vehicles.includes(c))) {
    if (inside) { c.driver = null; c.vel.x = c.vel.z = 0; player.vehicle = null; player.mesh.visible = true; player.standUp(); lastVeh = null; }
    const paint = c.paint;
    c.own = false;
    c = makeOwnCar(player.pos.x, player.pos.z, 0);
    if (paint) repaintCar(c, paint);
    isNew = true;
  } else if (!c) {
    c = makeOwnCar(player.pos.x, player.pos.z, 0);
    isNew = true;
  }
  if (player.vehicle !== c) {
    const far = isNew || Math.hypot(c.pos.x - player.pos.x, c.pos.z - player.pos.z) > 15;
    if (far) {
      const spot = curbNear(player.pos.x, player.pos.z) || travelSpot(player.pos.x, player.pos.z) || carSpotNear(player.pos.x, player.pos.z);
      if (!spot) {
        // sin ningún lugar: si era uno nuevo, se descarta (el viejo, si había, ya no sirve)
        if (isNew) { traffic.removeVehicle(c); ownCar = null; }
        return '';
      }
      c.pos.x = spot.cx; c.pos.z = spot.cz; c.heading = spot.ca;
    }
  }
  c.vel.x = c.vel.z = 0; c.yawRate = 0; c.sliding = false; c.accel = 0; c.impact = 0; c.hit = null; c.el = null; c.lift = 0;
  damage.repair(c);
  c.fuel = 1;
  if (fuelSt) { fuelSt.lastPct = null; fuelSt.lowWarned = false; }
  c.sync();
  return player.vehicle === c ? 'in' : 'near';
}
// cómo nombran los avisos al carro del personaje: «tu Deepal», o el nombre que se le puso en el panel
const escH = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const tuC = () => escH(ownName(true));
const DEEPAL_TXT = { in: () => `Vas en tu ${tuC()}, reparado y al 100%.`, near: () => `Tu ${tuC()} está al lado, reparado y al 100%.` };

// ---------- trasladarse desde el mapa ----------
// «Ir ahí» (o T): el personaje aparece a pie en el punto marcado (o en el lugar libre más cercano al que se
// puede llegar caminando), y su Deepal queda estacionado en la calle para carros más cercana. Si iba manejando
// el Deepal, llega adentro, en esa calle. No se puede con la policía detrás (sería escaparse sin más) ni en un
// turno de trabajo (el vehículo de trabajo se quedaría atrás).
let traveling = false, options = null, phone = null, admin = null, historial = null, prueba = null;
function travelTo(d, road, op = null) {
  if (!running || !player || traveling) return 'Espera un momento.';
  if (police.level > 0) return 'Con la policía buscándote no puedes trasladarte. Piérdete de su vista primero.';
  if (jobs.shift) return `Estás de turno de trabajo. Déjalo con ${esTactil() ? 'el botón 💼 Trabajo' : 'la tecla J'} antes de trasladarte.`;
  if (!op && missions && missions.noTravel) return missions.noTravel; // a media pelea o persecución de una misión
  const B = world.bounds;
  if (d.x < B.minX || d.x > B.maxX || d.z < B.minZ || d.z > B.maxZ) return 'Ese punto queda fuera de la ciudad del juego. Marca otro lugar.';
  traveling = true;
  if (fuelSt && fuelSt.open) fuelSt.close(); // la gasolinera no queda abierta durante el viaje
  doTravel(d, road, op);
  return null;
}

// ¿cabe el personaje parado aquí? Sin edificios ni agua, y sin paredes a menos de 0,6 m
const _fp = { x: 0, z: 0 }, _fo = { x: 0, z: 0, hit: false };
function footFree(x, z) {
  const B = world.bounds;
  if (x < B.minX + 5 || x > B.maxX - 5 || z < B.minZ + 5 || z > B.maxZ - 5) return false;
  if (world.blocked(x, z, 0.3)) return false;
  _fp.x = x; _fp.z = z;
  world.collide(_fp, 0.6, _fo, true);
  return !_fo.hit;
}
// ¿está sobre la calzada de una calle para carros? (mejor dejarlo en la vereda)
function onRoadway(x, z) {
  for (const e of edgesNear(x, z, 20)) if (e.drive && e.w > 0 && distToEdge(e, x, z).d < e.w / 2 + 0.4) return true;
  return false;
}
// dónde queda el personaje: el lugar libre más cercano a (tx, tz) al que se llega caminando desde
// (sx, sz), la vereda junto al carro; así nunca cae adentro de un edificio, de un patio cerrado ni en el agua.
// Sin calle cerca (sx = null), el lugar libre más cercano al punto.
function footSpot(tx, tz, sx, sz) {
  const S = 1.1;
  if (sx == null) {
    for (let r = 0; r <= 200; r += S) {
      const n = Math.max(1, Math.ceil((2 * Math.PI * r) / S));
      for (let k = 0; k < n; k++) {
        const a = (k / n) * 2 * Math.PI, x = tx + Math.cos(a) * r, z = tz + Math.sin(a) * r;
        if (footFree(x, z)) return { x, z };
      }
    }
    return null;
  }
  // búsqueda en una cuadrícula de 1,1 m que avanza primero hacia el punto
  const K = (i, j) => (i + 4096) * 8192 + (j + 4096);
  const seen = new Set([K(0, 0)]);
  const heap = [];
  const push = (i, j) => {
    const x = sx + i * S, z = sz + j * S, n = { i, j, x, z, d: Math.hypot(x - tx, z - tz) };
    heap.push(n);
    for (let k = heap.length - 1; k > 0;) { const p = (k - 1) >> 1; if (heap[p].d <= heap[k].d) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      for (let k = 0; ;) {
        const l = 2 * k + 1, r = l + 1;
        let m = k;
        if (l < heap.length && heap[l].d < heap[m].d) m = l;
        if (r < heap.length && heap[r].d < heap[m].d) m = r;
        if (m === k) break;
        [heap[m], heap[k]] = [heap[k], heap[m]]; k = m;
      }
    }
    return top;
  };
  push(0, 0);
  const done = [];
  let best = Infinity;
  const t0 = performance.now();
  while (heap.length && done.length < 60000) {
    const n = pop();
    done.push(n);
    if (n.d < best) best = n.d;
    if (n.d < S * 0.8) break;
    if ((done.length & 1023) === 0 && performance.now() - t0 > 700) break;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const i = n.i + di, j = n.j + dj, k = K(i, j);
      if (Math.abs(i) > 4000 || Math.abs(j) > 4000 || seen.has(k)) continue;
      seen.add(k);
      if (footFree(sx + i * S, sz + j * S)) push(i, j);
    }
  }
  if (!done.length) return null;
  // entre los más cercanos al punto, mejor uno en la vereda que en la mitad de la calzada
  const near = done.filter((n) => n.d <= best + 10).sort((a, b) => a.d - b.d).slice(0, 300);
  let pick = near[0], ps = Infinity;
  for (const n of near) {
    const sc = n.d + (onRoadway(n.x, n.z) ? 8 : 0);
    if (sc < ps) { ps = sc; pick = n; }
  }
  return { x: pick.x, z: pick.z };
}

// carga los chunks alrededor de (x, z); false si no terminó a tiempo
function loadAround(x, z, onTick) {
  world.frameBudget = 8;
  const t0 = performance.now();
  return new Promise((res) => {
    const tick = () => {
      world.update(x, z);
      const n = world.pending;
      if (onTick) onTick(n);
      if (n === 0) { world.frameBudget = 1; res(true); }
      else if (performance.now() - t0 > 30000) { world.frameBudget = 1; res(false); }
      else requestAnimationFrame(tick);
    };
    tick();
  });
}

// un tramo de calle libre cerca de (x, z): dónde va el carro (a la derecha, en el sentido de la vía) y dónde el personaje
// op (probando un vehículo): { medio, ancho }, que quepa entero a lo largo del tramo, sin casas ni agua adelante o atrás
function travelSpot(x, z, op = null) {
  const free = (px, pz, r, m) => !world.blocked(px, pz, m) && !elevated.near(px, pz) && !traffic.vehicles.some((v) => v !== ownCar && !(op && v === prueba.v) && Math.hypot(v.pos.x - px, v.pos.z - pz) < r);
  const der = op ? Math.max(1.3, op.ancho / 2 + 0.25) : 1.3; // del filo de la calzada al centro del vehículo
  const entero = (cx, cz, ux, uz) => !op || [-1, -0.5, 0.5, 1].every((k) => !world.blocked(cx + ux * op.medio * k, cz + uz * op.medio * k, op.ancho / 2));
  for (const R of [40, 120, 300]) {
    const list = [];
    for (const e of edgesNear(x, z, R)) {
      if (!e.drive || e.steps || e.len < 14 || !(e.w > 4)) continue;
      const mx = (e.a.x + e.b.x) / 2, mz = (e.a.z + e.b.z) / 2;
      // mejor una calle de barrio o avenida que una autopista o un acceso de servicio
      const pen = e.t === 'motorway' || e.t === 'motorway_link' ? 80 : e.t === 'trunk' || e.t === 'trunk_link' ? 30 : e.t === 'service' ? 15 : 0;
      list.push({ e, score: Math.hypot(mx - x, mz - z) + pen });
    }
    list.sort((a, b) => a.score - b.score);
    for (const { e } of list.slice(0, 40)) {
      const a = Math.atan2(e.b.z - e.a.z, e.b.x - e.a.x), ux = Math.cos(a), uz = Math.sin(a), nx = -uz, nz = ux;
      for (const t of [0.5, 0.3, 0.7]) {
        const mx = e.a.x + (e.b.x - e.a.x) * t, mz = e.a.z + (e.b.z - e.a.z) * t;
        for (const s of e.oneway ? [1] : [1, -1]) {
          const cx = mx + nx * s * (e.w / 2 - der), cz = mz + nz * s * (e.w / 2 - der);
          const px = mx + nx * s * (e.w / 2 + 1.8), pz = mz + nz * s * (e.w / 2 + 1.8);
          if (!free(cx, cz, 6, 1.2) || !free(px, pz, 2.5, 0.4) || !entero(cx, cz, ux, uz)) continue;
          return { cx, cz, ca: s > 0 ? a : a + Math.PI, px, pz };
        }
      }
    }
  }
  return null;
}

// op (el comienzo de una misión, missions.js): { hora, aPie, done(ok) } — a qué hora llegas, si llegas fuera del carro y
// a quién avisarle
async function doTravel(d, road, op = null) {
  const el = document.getElementById('travel');
  const name = String(d.name || 'el punto marcado').replace(/[<>&]/g, '');
  // una de las imágenes de carga, al azar; se ve por lo menos un par de segundos, aunque la zona ya esté cargada
  const ride = showCarga(el);
  const t0 = performance.now();
  const msg = (n) => ride.setText(`Yendo a ${name}…<small>${n ? `Cargando la zona (${n})` : 'Buscando dónde dejarte'}</small>`);
  msg(1);
  el.classList.remove('hidden');
  const from = { x: player.pos.x, z: player.pos.z };
  // se carga alrededor del punto y de la calle donde va el carro (están a menos de 350 m)
  const cx = road ? (road.x + d.x) / 2 : d.x, cz = road ? (road.z + d.z) / 2 : d.z;
  const ok = await loadAround(cx, cz, msg);
  let spot = null, foot = null;
  const pv = player.vehicle;
  const carOk = !!ownCar && traffic.vehicles.includes(ownCar) && !ownCar.burnt && !ownCar.fire;
  const driving = pv === ownCar && carOk && !(op && op.aPie);
  if (ok) {
    landmarks.prepare(d.x, d.z, 220); // las paredes de los lugares modelados, antes de buscar dónde dejarlo
    spot = road ? travelSpot(road.x, road.z) : null;
    if (!(driving && spot)) foot = footSpot(d.x, d.z, spot ? spot.px : null, spot ? spot.pz : null);
    if (!foot && spot) foot = { x: spot.px, z: spot.pz };
  }
  if (!spot && !foot) {
    // no hubo dónde dejarlo: vuelve a cargar lo de antes y se queda donde estaba
    ride.setText('Volviendo…');
    await loadAround(from.x, from.z);
    finishTravel(el);
    setTimeout(preloadCarga, 3000);
    hud.toast(`<b>No se pudo llegar ahí</b>${ok ? 'No encontré un lugar en tierra firme cerca de ese punto.' : 'La zona tardó demasiado en cargar.'} Prueba marcando otro lugar.`, 5);
    if (op && op.done) op.done(false);
    return;
  }
  await Promise.race([ride.ready, new Promise((r) => setTimeout(r, 1500))]);
  const wait = CARGA_MIN - (performance.now() - t0);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  // un carro ajeno se queda donde estaba, sin conductor; el Deepal también, si no hay calle donde dejarlo
  if (pv && !(driving && spot)) { pv.driver = null; pv.vel.x = pv.vel.z = 0; player.vehicle = null; player.mesh.visible = true; player.standUp(); }
  const parked = carOk && !!spot;
  if (parked) {
    const c = ownCar;
    levanta(c);
    c.pos.x = spot.cx; c.pos.z = spot.cz; c.heading = spot.ca;
    c.vel.x = c.vel.z = 0; c.yawRate = 0; c.sliding = false; c.accel = 0; c.impact = 0; c.hit = null; c.el = null; c.lift = 0;
    c.sync();
  }
  if (player.vehicle === ownCar && parked) { player.pos.x = ownCar.pos.x; player.pos.z = ownCar.pos.z; player.heading = ownCar.heading; }
  else {
    player.pos.x = foot.x; player.pos.z = foot.z;
    const dt = Math.hypot(d.x - foot.x, d.z - foot.z), dc = parked ? Math.hypot(ownCar.pos.x - foot.x, ownCar.pos.z - foot.z) : Infinity;
    // mira hacia el punto marcado; si llegó justo ahí, hacia su carro
    player.heading = dt > 3 ? Math.atan2(d.z - foot.z, d.x - foot.x) : dc < 40 ? Math.atan2(ownCar.pos.z - foot.z, ownCar.pos.x - foot.x) : player.heading;
  }
  player.speed = 0; player.cojera.cura();
  lastVeh = player.vehicle;
  // la cámara salta de una vez, sin cruzar la ciudad volando
  const gy = heightAt(player.pos.x, player.pos.z);
  camPos.set(player.pos.x, gy + camH, player.pos.z + camH * 0.42);
  lead.set(0, 0);
  hud.setDest(null);
  // la partida guarda el nuevo lugar (y el Deepal)
  lastGround = { x: round2(player.pos.x), z: round2(player.pos.z), heading: round2(player.vehicle ? player.vehicle.heading : player.heading) };
  const fresh = deepalAlLado(); // modo de pruebas: el Deepal al lado, reparado y al 100%
  if (op && op.hora != null) { daynight.hour = op.hora; daynight.apply(); }
  finishTravel(el);
  saveGame.write();
  if (op) { setTimeout(preloadCarga, 3000); if (op.done) op.done(true); return; }
  const dCar = parked ? Math.hypot(ownCar.pos.x - player.pos.x, ownCar.pos.z - player.pos.z) : 0;
  const wreck = parked && ownCar.dead ? ', todavía destrozado' : '';
  const far = dCar < 20 ? '' : dCar < 1000 ? `a ${Math.round(dCar / 10) * 10} m` : `a ${(dCar / 1000).toLocaleString('es-EC', { maximumFractionDigits: 1 })} km`;
  const car = fresh ? DEEPAL_TXT[fresh]() : player.vehicle === ownCar ? `Vas en tu ${tuC()}.`
    : parked ? (far ? `Tu ${tuC()} quedó estacionado en la calle más cercana, ${far}${wreck}.` : `Tu ${tuC()} está estacionado al lado${wreck}.`)
    : carOk ? `Tu ${tuC()} se quedó donde lo dejaste, porque no hay una calle para carros cerca de aquí.`
    : ownCar && (ownCar.burnt || ownCar.fire) ? `Tu ${tuC()} se quemó, así que llegaste a pie.` : 'Llegaste a pie.';
  hud.toast(`<b>Llegaste a ${name}</b>${car}`, 5);
  setTimeout(preloadCarga, 3000); // la imagen del próximo traslado
  hud.arriveNote = car; // si al llegar salta el aviso de un lugar, lo lleva también
  setTimeout(() => { hud.arriveNote = ''; }, 4000);
}

// ---------- viajar en la Metrovía ----------
// Igual que «Ir ahí», pero a pie y de una estación a otra: el personaje aparece al pie del andén de destino.
function rideBlock(what = 'la Metrovía') {
  if (!running || !player || traveling) return 'Espera un momento.';
  if (player.vehicle) return `Bájate del carro para subir a ${what}.`;
  if (police.level > 0) return `Con la policía buscándote no puedes subir a ${what}. Piérdete de su vista primero.`;
  if (jobs.shift) return `Estás de turno de trabajo. Déjalo con ${esTactil() ? 'el botón 💼 Trabajo' : 'la tecla J'} antes de viajar.`;
  return null;
}
// dónde queda el personaje al llegar: al pie de la rampa de la estación (o junto a la parada), en un lugar libre
function stationFoot(s) {
  const ux = Math.cos(s.a), uz = Math.sin(s.a);
  const P = (u, v) => ({ x: s.x + u * ux - v * uz, z: s.z + u * uz + v * ux });
  const low = s.k === 'p' || s.k === 't';
  const tries = low
    ? [[-s.l / 2 - 1.4, 0], [s.l / 2 + 1.8, 0], [0, s.w / 2 + 0.9], [-s.l / 2 - 1.4, s.w / 2 + 0.9], [-s.l / 2 - 3, 0]]
    : [[-s.l / 2 - 8.6, 0], [-s.l / 2 - 8.6, 1.6], [-s.l / 2 - 8.6, -1.6], [s.l / 2 + 2.6, 0], [-s.l / 2 - 10.5, 0]];
  for (const [u, v] of tries) {
    const q = P(u, v);
    if (!world.blocked(q.x, q.z, 0.4) && !elevated.near(q.x, q.z)) return { ...q, h: u < 0 ? s.a : s.a + Math.PI };
  }
  const q = P(tries[0][0], tries[0][1]);
  return { ...q, h: s.a };
}
async function metroTo(s, info) {
  if (rideBlock()) return;
  traveling = true;
  if (fuelSt && fuelSt.open) fuelSt.close(); // la gasolinera no queda abierta durante el viaje
  const el = document.getElementById('travel');
  const name = String(info.name).replace(/[<>&]/g, '');
  // la escena del viaje (de pie o sentado, al azar) se ve por lo menos unos segundos, aunque la zona ya esté cargada
  const ride = showRide(el);
  const t0 = performance.now();
  const msg = (n) => ride.setText(`🚇 Viajando a ${name}…<small>${n ? `Cargando la zona (${n})` : 'Llegando al andén'}</small>`);
  msg(1);
  el.classList.remove('hidden');
  const from = { x: player.pos.x, z: player.pos.z };
  const ok = await loadAround(s.x, s.z, msg);
  if (!ok) {
    ride.setText('Volviendo…');
    await loadAround(from.x, from.z);
    finishTravel(el);
    wallet.add(0.3);
    hud.toast('<b>No se pudo llegar</b>La zona de esa estación tardó demasiado en cargar. Te devolvimos el pasaje.', 5);
    return;
  }
  msg(0);
  await Promise.race([ride.ready, new Promise((r) => setTimeout(r, 1500))]);
  const wait = RIDE_MIN - (performance.now() - t0);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  landmarks.prepare(s.x, s.z, 60); // la estación ya armada al llegar (en un teléfono lento aparecía después)
  const q = stationFoot(s);
  player.pos.x = q.x; player.pos.z = q.z; player.heading = q.h; player.speed = 0; player.cojera.cura();
  lastVeh = null;
  const gy = heightAt(player.pos.x, player.pos.z);
  camPos.set(player.pos.x, gy + camH, player.pos.z + camH * 0.42);
  lead.set(0, 0);
  hud.setDest(null);
  // el reloj avanza lo que duró el viaje
  daynight.skip(info.min / 60);
  lastGround = { x: round2(player.pos.x), z: round2(player.pos.z), heading: round2(player.heading) };
  const fresh = deepalAlLado(); // modo de pruebas: el Deepal al lado, reparado y al 100%
  finishTravel(el);
  saveGame.write();
  const car = fresh ? ' ' + DEEPAL_TXT[fresh]() : ownCar && traffic.vehicles.includes(ownCar) && !ownCar.burnt ? ` Tu ${tuC()} se quedó donde lo dejaste.` : '';
  hud.toast(`<b>Llegaste a ${name}</b>${info.text}${car}`, 6);
}
// ---------- viajar en la Aerovía ----------
// Como la Metrovía: el personaje aparece al pie de la torre de escaleras de la estación de destino.
function aeroFoot(f) {
  const tries = [[0, 0], [1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6], [3, 0], [-3, 0], [0, 3], [0, -3]];
  const dx = f.foot.x - f.tower.x, dz = f.foot.z - f.tower.z, dl = Math.hypot(dx, dz) || 1;
  const h = Math.atan2(dz / dl, dx / dl); // de espaldas a la torre
  for (const [a, b] of tries) {
    const q = { x: f.foot.x + a * dx / dl - b * dz / dl, z: f.foot.z + a * dz / dl + b * dx / dl };
    if (!world.blocked(q.x, q.z, 0.4) && !(world.inWater && world.inWater(q.x, q.z)) && !elevated.near(q.x, q.z)) return { ...q, h };
  }
  return { x: f.foot.x, z: f.foot.z, h };
}
async function aeroTo(f, info) {
  if (rideBlock('la Aerovía')) return;
  traveling = true;
  if (fuelSt && fuelSt.open) fuelSt.close(); // la gasolinera no queda abierta durante el viaje
  const el = document.getElementById('travel');
  const name = String(info.name).replace(/[<>&]/g, '');
  const ride = showRide(el, 'aerovia');
  const t0 = performance.now();
  const msg = (n) => ride.setText(`🚡 Viajando a ${name}…<small>${n ? `Cargando la zona (${n})` : 'Llegando a la estación'}</small>`);
  msg(1);
  el.classList.remove('hidden');
  const from = { x: player.pos.x, z: player.pos.z };
  const ok = await loadAround(f.foot.x, f.foot.z, msg);
  if (!ok) {
    ride.setText('Volviendo…');
    await loadAround(from.x, from.z);
    finishTravel(el);
    wallet.add(AERO_FARE);
    hud.toast('<b>No se pudo llegar</b>La zona de esa estación tardó demasiado en cargar. Te devolvimos el pasaje.', 5);
    return;
  }
  msg(0);
  await Promise.race([ride.ready, new Promise((r) => setTimeout(r, 1500))]);
  const wait = RIDE_MIN - (performance.now() - t0);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  const q = aeroFoot(f);
  player.pos.x = q.x; player.pos.z = q.z; player.heading = q.h; player.speed = 0; player.cojera.cura();
  lastVeh = null;
  const gy = heightAt(player.pos.x, player.pos.z);
  camPos.set(player.pos.x, gy + camH, player.pos.z + camH * 0.42);
  lead.set(0, 0);
  hud.setDest(null);
  daynight.skip(info.min / 60);
  lastGround = { x: round2(player.pos.x), z: round2(player.pos.z), heading: round2(player.heading) };
  const fresh = deepalAlLado(); // modo de pruebas: el Deepal al lado, reparado y al 100%
  finishTravel(el);
  saveGame.write();
  const car = fresh ? ' ' + DEEPAL_TXT[fresh]() : ownCar && traffic.vehicles.includes(ownCar) && !ownCar.burnt ? ` Tu ${tuC()} se quedó donde lo dejaste.` : '';
  hud.toast(`<b>Llegaste a ${name}</b>${info.text}${car}`, 6);
}
const RIDE_MIN = 3200; // milisegundos que se ve, como mínimo, la escena del viaje
const CARGA_MIN = 2200; // y la imagen de carga al trasladarse con el mapa

function finishTravel(el) {
  el.classList.add('hidden');
  hideRide(el);
  traveling = false;
  clearPresses();
  if (sound.ctx && !document.hidden) sound.ctx.resume();
  last = performance.now();
}

// ---------- probar un vehículo desde el panel de administración (prueba.js) ----------
// Todo pasa en esta misma página, pero la partida no se toca: se guarda antes de empezar y no se vuelve a guardar. Al
// cerrar el panel después de probar, la página se recarga y la partida sigue como estaba.
const estaCerca = (x, z, r) => { // ¿ya está armado el mapa alrededor de (x, z)?
  const C = world.C, i0 = Math.floor((x - r) / C), i1 = Math.floor((x + r) / C), j0 = Math.floor((z - r) / C), j1 = Math.floor((z + r) / C);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    const k = `${i}_${j}`, c = world.chunks.get(k);
    if (c ? c.state !== 'built' : k in world.manifest.chunks) return false;
  }
  return true;
};
// se sale en cuanto está lo de alrededor (lo de más lejos se sigue armando al andar); con buena conexión llega todo
function cargaPrueba(x, z, onTick) {
  world.frameBudget = 8;
  const t0 = performance.now();
  return new Promise((res) => {
    const tick = () => {
      world.update(x, z);
      const n = world.pending, t = performance.now() - t0, fin = (ok) => { world.frameBudget = 1; res(ok); };
      if (onTick) onTick(n);
      if (n === 0 || (t > 2500 && estaCerca(x, z, 170))) fin(true);
      else if (t > 40000) fin(false);
      else requestAnimationFrame(tick);
    };
    tick();
  });
}
// «Ir ahí» (o T) en el mapa, durante una prueba: el mismo vehículo, sano, en el punto marcado. Devuelve el motivo si no se puede
function pruebaAlMapa(d, road) {
  if (!running || !player || traveling || !prueba.spec) return 'Espera un momento.';
  const B = world.bounds;
  if (d.x < B.minX || d.x > B.maxX || d.z < B.minZ || d.z > B.maxZ) return 'Ese punto queda fuera de la ciudad del juego. Marca otro lugar.';
  if (!road && world.inWater && world.inWater(d.x, d.z)) return 'Ahí solo hay agua. Marca un punto en tierra firme.';
  const agua = world.inWater && world.inWater(d.x, d.z), nom = (agua && hud.sectors && hud.sectors.at(road.x, road.z)) || (!agua && d.name) || 'el punto marcado';
  probarVehiculo(prueba.spec, { id: 'mapa', name: nom.replace(/^./, (c) => c.toUpperCase()), d: { x: d.x, z: d.z }, road }, prueba.en.gente);
  return null;
}
// dónde cabe el vehículo cerca de un punto del mapa: en la calle, si pasa al lado; si no, en terreno casi plano y
// despejado junto al punto, y si tampoco, en la calle más cercana
function sitioPrueba({ d, road }, tipo) {
  const t = CAR_TYPES[tipo] || {}, op = { medio: Math.max(t.L || 5, t.pl || 0) / 2 + Math.abs(t.po || 0), ancho: t.W || 2 };
  const calle = () => { const s = road && travelSpot(road.x, road.z, op); return s ? { x: s.cx, z: s.cz, h: s.ca } : null; };
  return (road && road.d < 60 && calle()) || campoLibre(d.x, d.z, op) || calle();
}
function campoLibre(x, z, { medio, ancho }) {
  const arboles = [], R = 42 + medio, p = { x: 0, z: 0 }, out = { x: 0, z: 0, hit: false };
  for (const ch of world.chunks.values()) { const t = ch.data && ch.data.trees; if (t) for (let k = 0; k < t.length; k += 2) if (Math.hypot(t[k] - x, t[k + 1] - z) < R) arboles.push(t[k], t[k + 1]); }
  const cabe = (cx, cz, h) => {
    const ux = Math.cos(h), uz = Math.sin(h), y = (u, w) => heightAt(cx + ux * u - uz * w, cz + uz * u + ux * w);
    if (Math.abs(y(medio, 0) - y(-medio, 0)) / (2 * medio) > 0.16) return false;
    for (let k = 0; k <= 4; k++) {
      const u = medio * (k / 2 - 1);
      p.x = cx + ux * u; p.z = cz + uz * u;
      if (Math.abs(y(u, 1) - y(u, -1)) / 2 > 0.12 || world.blocked(p.x, p.z, ancho / 2 + 0.4) || elevated.near(p.x, p.z)) return false;
      world.collide(p, ancho / 2 + 0.3, out);
      if (out.hit) return false;
    }
    for (let k = 0; k < arboles.length; k += 2) { const dx = arboles[k] - cx, dz = arboles[k + 1] - cz; if (Math.abs(dx * ux + dz * uz) < medio + 2 && Math.abs(dz * ux - dx * uz) < ancho / 2 + 1) return false; }
    return !traffic.vehicles.some((v) => v !== prueba.v && Math.hypot(v.pos.x - cx, v.pos.z - cz) < medio + 3);
  };
  for (let r = 0; r <= 40; r += 2.5) for (let k = 0, n = Math.max(1, Math.ceil(r * 1.2)); k < n; k++) {
    const a = (k / n) * Math.PI * 2, cx = x + Math.cos(a) * r, cz = z + Math.sin(a) * r;
    if (world.blocked(cx, cz, ancho / 2)) continue;
    for (let g = 0; g < 4; g++) if (cabe(cx, cz, (g * Math.PI) / 4)) return { x: cx, z: cz, h: (g * Math.PI) / 4 };
  }
  return null;
}
async function probarVehiculo(spec, L, gente) {
  if (traveling || !player || !spec) return;
  const nueva = !prueba.activa, antes = prueba.en, desde = { x: player.pos.x, z: player.pos.z };
  let p = salida(L);
  if (nueva) {
    saveNow();
    saveGame.ok = false;
    prueba.activa = true;
    police.forgive(); police.mute = true;
    if (missions) for (const p of missions.people.values()) if (p.g) p.g.visible = false; // los de las misiones, que aquí no corren
    fuelSt.libre = true;
    sound.soloCarro(); radio.update(0, { vehicle: null }); // se oye solo el vehículo, sin radio; la del juego queda como la tenías
  }
  traveling = true;
  if (running) sound.start(); else arranca();
  if (admin.isOpen) admin.close();
  prueba.spec = spec; prueba.en = { L, gente };
  prueba.barra(true);
  ponGente(gente);
  const el = document.getElementById('travel'), lejos = !estaCerca(p.x, p.z, 170), busca = !!L.d && !L.pos;
  let ok = true;
  if (lejos) {
    const carga = showCarga(el), msg = (n) => carga.setText(`🛣️ ${escH(L.name)}<small>${n ? `Preparando la prueba (${n})` : 'Listo'}</small>`);
    msg(1);
    el.classList.remove('hidden');
    ok = await cargaPrueba(p.x, p.z, msg);
    if (!ok && !busca) {
      finishTravel(el);
      volverAlAdmin('No se pudo cargar el mapa de ' + L.name + '. Revisa la conexión y vuelve a probar.');
      return;
    }
  }
  if (ok) landmarks.prepare(p.x, p.z, 220);
  if (busca) { // un punto del mapa: ¿dónde cabe? Si no cabe cerca, o no cargó, sigue donde estaba, sin mover nada
    L.pos = ok ? sitioPrueba(L, spec.tipo) : null;
    if (!L.pos) {
      prueba.en = antes;
      if (lejos) await cargaPrueba(desde.x, desde.z);
      finishTravel(el);
      hud.toast(`<b>No se pudo llegar ahí</b>${ok ? 'No encontré dónde poner el vehículo cerca de ese punto.' : 'La zona tardó demasiado en cargar.'} Prueba marcando otro lugar.`, 5);
      return;
    }
    p = salida(L);
  }
  if (lejos) traffic.started = false; // la calle de allá se llena de una vez
  if (!antes || antes.L !== L) hud.setDest(null);
  // el de antes se va y sale uno nuevo, sano y con el tanque lleno
  const pv = player.vehicle, viejo = prueba.v;
  if (pv) { pv.driver = null; player.vehicle = null; player.standUp(); }
  if (viejo && traffic.vehicles.includes(viejo)) traffic.removeVehicle(viejo);
  for (const v of [...traffic.vehicles]) if (Math.hypot(v.pos.x - p.x, v.pos.z - p.z) < 16 && !v.own) traffic.removeVehicle(v);
  const v = (prueba.v = creaVehiculo(world, spec, p.x, p.z, p.h));
  traffic.addVehicle(v);
  if (v.amb) ambulances.vans.push(v); else if (v.fire === true) fire.trucks.push(v);
  if (v.squad) v.squad.visible = gente === 1;
  v.driver = 'player';
  player.vehicle = v; player.mesh.visible = false; player.cojera.cura();
  player.pos.x = p.x; player.pos.z = p.z; player.heading = p.h; player.speed = 0;
  police.prevVehicle = v; // no es un carro robado
  lastVeh = v;
  shake = 0;
  camPos.set(p.x, heightAt(p.x, p.z) + camH, p.z + camH * 0.42);
  lead.set(0, 0);
  corte = true;
  if (!gente) traffic.timer = 0;
  finishTravel(el);
  const ml = modelLabel(v), quien = [L.monte ? 'sin nadie alrededor' : 'sin nada en la calle', 'con gente y tráfico', 'con otros vehículos y sin personas'];
  hud.toast(`<b>${escH(spec.name || (ml && ml.name) || 'Vehículo')}</b>${escH(L.name)}, ${quien[L.solo ? 0 : gente]}${gente && L.monte && !L.solo ? ' en las calles cercanas' : ''}. Esta prueba no cambia tu partida.`, 5);
}
// quién hay alrededor (MODOS de prueba.js): 2, otros vehículos sin personas; 1, con todo, como en la partida; 0, la calle
// vacía (los edificios y los árboles se quedan)
let hayGente = 1;
function ponGente(modo) {
  if (modo === hayGente) return;
  const vacio = !modo;
  hayGente = modo;
  while (modo !== 1 && carjack.list.length) carjack.remove(carjack.list[0]);
  traffic.ponSinGente(modo === 2);
  if (vacio !== !!traffic.vacio) {
    traffic.ponVacio(vacio, prueba.v);
    fire.rearma();
    if (vacio) parkedCars.refresh(1e6, 1e6);
  }
  police.rearma();
  const mallas = [...militares.mallas || [], ...umos.mallas || []].map((m) => m.mesh).concat(militares.reserva, umos.reserva, barrio.crowd ? barrio.crowd.list : []);
  for (const m of mallas) if (m) m.visible = modo === 1;
}
// el panel otra vez, en el mismo vehículo
function volverAlAdmin(msg = '') {
  if (traveling || admin.isOpen) return;
  prueba.barra(false);
  clearPresses();
  admin.vuelve(prueba.spec && prueba.spec.vista);
  if (msg) prueba.pregunta(prueba.spec, msg);
}
// al cerrar el panel después de probar: se vuelve a cargar la página, con la partida como estaba (sin ?admin, para no volver a entrar aquí)
function dejaDeProbar() {
  const u = new URL(location.href);
  u.searchParams.delete('admin');
  if (/^#admin$/i.test(u.hash)) u.hash = '';
  try { history.replaceState(null, '', u); } catch { /* la página no deja cambiar la dirección */ }
  location.reload();
}

// ---------- partida guardada ----------
// En un puente o en un túnel no se guarda la posición del momento, sino la última a nivel de la calle.
let lastGround = null;
function collectSave() {
  if (!player || !running) return null;
  const pv = player.vehicle, src = pv ? pv.pos : player.pos;
  if (!pv || Math.abs(pv.lift || 0) < 0.5) lastGround = { x: round2(src.x), z: round2(src.z), heading: round2(pv ? pv.heading : player.heading) };
  const here = lastGround || { x: round2(src.x), z: round2(src.z), heading: 0 };
  let car = null;
  if (ownCar && traffic.vehicles.includes(ownCar)) {
    const inside = pv === ownCar;
    car = {
      x: inside ? here.x : round2(ownCar.pos.x), z: inside ? here.z : round2(ownCar.pos.z), heading: round2(inside ? here.heading : ownCar.heading),
      paint: ownCar.paint || null, fuel: Math.round((ownCar.fuel ?? 0.35) * 1000) / 1000,
      ...damage.snapshot(ownCar),
    };
  }
  return {
    money: wallet.money, hour: Math.round(daynight.hour * 100) / 100,
    player: { ...here, inOwn: !!ownCar && pv === ownCar }, car, progress,
  };
}
const saveNow = () => { if (running) saveGame.write(); };
addEventListener('pagehide', saveNow);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });

// ---------- cámara ----------
// Sigue al jugador desde arriba y mira hacia adelante según la velocidad, con movimientos suaves:
// el adelanto, la altura y el ángulo de visión se acomodan cada uno a su propio ritmo.
// Manejando, la cámara reacciona a la velocidad: se aleja y abre el ángulo al ir rápido, se queda
// un poco atrás al acelerar y se adelanta al frenar, vibra levemente a alta velocidad, se inclina
// apenas al derrapar y se sacude con los choques.
const camPos = new THREE.Vector3();
const camTarget = new THREE.Vector3();
const lead = new THREE.Vector2();
const ZOOMS = [0.65, 1, 1.5];
let casaK = 0, zoomIdx = 1, shake = 0, camH = 62, fov = 42, camKick = 0, camRoll = 0, camT = 0;
const shakeDir = new THREE.Vector2();
function updateCamera(dt) {
  camT += dt;
  const v = player.vehicle;
  const sp = v ? v.absSpeed : 0;
  // más alto cuanto más rápido, y un poco más pasados los 65 km/h
  // adentro de una casa (interior.js) baja, para que se vean los cuartos y el personaje en ellos
  casaK += ((yo.adentro && !v ? 1 : 0) - casaK) * Math.min(1, dt * 2.6);
  if (casaK < 0.002) casaK = 0;
  const base = v ? 76 + sp * 1.35 + Math.max(0, sp - 18) * 0.9 : 60 - 38 * casaK;
  // en vertical (celular) se sube la cámara para ver más a los lados
  const portrait = camera.aspect < 1 ? Math.min(1.6, Math.pow(1 / camera.aspect, 0.55)) : 1;
  // en la pelea de una misión se acerca (cafivas.js)
  const hWant = base * ZOOMS[zoomIdx] * portrait * ((missions && missions.camK) || 1);
  camH += (hWant - camH) * Math.min(1, dt * (casaK > 0 ? 3 : 1.6));
  const h = camH;
  // adelanto: mira hacia donde vas, más lejos cuanto más rápido (en vertical, más hacia arriba/abajo)
  const vx = v ? v.vel.x : Math.cos(player.heading) * player.speed;
  const vz = v ? v.vel.z : Math.sin(player.heading) * player.speed;
  const k = v ? 0.95 : 0.25, maxLead = h * 0.42;
  let lx = vx * k, lz = vz * k * (camera.aspect < 1 ? 1.25 : 1);
  const ll = Math.hypot(lx, lz);
  if (ll > maxLead) { lx *= maxLead / ll; lz *= maxLead / ll; }
  // peso: al acelerar la cámara se queda atrás, al frenar fuerte se va hacia adelante
  const kickWant = v ? Math.max(-4, Math.min(5, -v.accel * 0.16)) : 0;
  camKick += (kickWant - camKick) * Math.min(1, dt * 3);
  if (v) { lx += Math.cos(v.heading) * camKick; lz += Math.sin(v.heading) * camKick; }
  const lr = Math.min(1, dt * (v ? 2.2 : 3));
  lead.x += (lx - lead.x) * lr; lead.y += (lz - lead.y) * lr;
  // sobre un paso elevado la cámara sube con el carro; en el túnel se queda a ras del suelo
  const gy = Math.max(heightAt(player.pos.x, player.pos.z), v ? v.y : yo.c ? player.gy ?? -Infinity : -Infinity);
  camTarget.set(player.pos.x + lead.x, gy, player.pos.z + lead.y);
  camPos.x += (camTarget.x - camPos.x) * Math.min(1, dt * 6);
  camPos.z += (camTarget.z + h * 0.42 - camPos.z) * Math.min(1, dt * 6);
  camPos.y += (gy + h - camPos.y) * Math.min(1, dt * 3);
  // a alta velocidad se abre el ángulo para sentir la velocidad
  const fovWant = 42 + Math.pow(Math.min(1, sp / 34), 1.3) * 10;
  if (Math.abs(fovWant - fov) > 0.05) {
    fov += (fovWant - fov) * Math.min(1, dt * 2);
    if (lowT === 0) { camera.fov = fov; camera.updateProjectionMatrix(); }
  }
  damage.setCamera(camera, renderer); // tamaño del humo y las chispas en pantalla
  camera.position.copy(camPos);
  // vibración leve a alta velocidad (y un poco más derrapando)
  if (v) {
    const amp = Math.min(1, Math.max(0, sp - 20) / 18) * 0.16 + (v.sliding && sp > 8 ? 0.1 : 0) + v.damage * Math.min(1, sp / 15) * 0.08;
    if (amp > 0.001) {
      camera.position.x += (Math.sin(camT * 37) + Math.sin(camT * 23.3) * 0.6) * amp;
      camera.position.z += (Math.sin(camT * 31.7 + 1.3) + Math.sin(camT * 19.1) * 0.6) * amp;
    }
  }
  if (shake > 0) {
    // sacudón del choque: más en la dirección del golpe
    camera.position.x += ((Math.random() - 0.5) * 0.5 + shakeDir.x * Math.sin(camT * 40)) * shake;
    camera.position.z += ((Math.random() - 0.5) * 0.5 + shakeDir.y * Math.sin(camT * 40)) * shake;
    shake = Math.max(0, shake - dt * 5);
  }
  camera.lookAt(camPos.x, camPos.y - h, camPos.z - h * 0.42);
  // inclinación leve del horizonte con la fuerza de la curva
  const rollWant = v && sp > 6 ? Math.max(-0.035, Math.min(0.035, -v.yawRate * sp * 0.0011)) : 0;
  camRoll += (rollWant - camRoll) * Math.min(1, dt * 3);
  if (Math.abs(camRoll) > 0.0005) camera.rotateZ(camRoll);
  // vista baja a pie: detrás del hombro, mezclada con la de arriba al cambiar
  const s = updateLowView(dt, v, gy);
  world.setRoofCap(s > 0.01 ? 1e5 : camPos.y - 14);
  // sol o luna (en la vista baja, las sombras se calculan delante de la cámara)
  const tg = s > 0.001 ? sunAim.lerpVectors(camTarget, lowAim, s) : camTarget;
  sun.position.set(tg.x + daynight.dir.x * 300, tg.y + daynight.dir.y * 300, tg.z + daynight.dir.z * 300);
  sun.target.position.copy(tg);
}

// ---------- vista baja ----------
// A pie, la V (o el botón «Vista» en el celular) cambia entre la vista de arriba y una cámara baja
// detrás del hombro. Arrastrar sobre la ciudad mira alrededor; al caminar la cámara vuelve sola
// detrás del personaje. Manejando, la misma V pone la cámara detrás del vehículo (vistacarro.js). Vale para los dos: el
// que camina con la vista baja, al subirse sigue con ella. Se recuerda entre partidas.
const vistaQ = new URLSearchParams(location.search).get('vista');
// (una página de prueba puede empezar con ella puesta: data-vista, pipeline/pagina-prueba.mjs)
let lowView = (vistaQ || (() => { try { return localStorage.getItem('gye-vista'); } catch { return null; } })() || document.documentElement.dataset.vista) === 'baja';
let lowT = lowView ? 1 : 0, camShoulder = 0.55, hidHero = false, camYaw = null, camPitch = 0.14, lookHold = 0, camDist = 5.5, lowFov = 0, lastFov = 42;
const lookD = { x: 0, y: 0 };
const pivot = new THREE.Vector3(), lowPos = new THREE.Vector3(), lowLook = new THREE.Vector3(), lowAim = new THREE.Vector3(), sunAim = new THREE.Vector3();
const topPos = new THREE.Vector3(), topQ = new THREE.Quaternion(), poseCam = new THREE.PerspectiveCamera();
const angD = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
// Al bajarse, la cámara baja se pone a lo largo del vehículo, un poco hacia afuera: se ve al personaje, la puerta y la
// calle. Detrás de él (que sale de espaldas al carro) quedaba el carro en medio, y con un bus se tapaba la pantalla entera.
let lowVeh = null, camGira = null;
// la cámara detrás del vehículo, y el paso de una pose a otra al subirse o bajarse
const vistaCarro = new VistaCarro(world, () => traffic);
// y la que mira hacia atrás mientras se aprieta X o el botón «Mirar atrás»: para ver quién te sigue
const vistaAtras = new VistaCarro(world, () => traffic);
vistaAtras.atras = true;
const TOQUE = 0.25, VISTAZO = 1.4, QUIETA = { x: 0, y: 0 }; // un toque corto deja ver un momento y vuelve solo
let atrasT = 0, atrasFin = 0, corte = false;
// ¿se mira atrás en este cuadro? Va y vuelve de un corte, sin barrer la calle de lado
function miraAtras(dt, v) {
  const era = input.mirando, puede = lowView && !!v && lowT > 0.9 && mixT >= 1 && v === mixV;
  if (consumeAtras() && puede) { input.mirando = true; atrasT = 0; atrasFin = VISTAZO; }
  if (input.mirando) {
    if (input.atras) { if (atrasT > TOQUE) atrasFin = 0; } else if (atrasT >= atrasFin) input.mirando = false;
    atrasT += dt;
    if (!puede) input.mirando = false;
  }
  player.mirandoAtras = input.mirando;
  if (input.mirando !== era) { corte = true; vistaAtras.suelta(); vistaAtras.cols = vistaCarro.cols; }
  return input.mirando;
}
const mixP = new THREE.Vector3(), mixL = new THREE.Vector3(), ultP = new THREE.Vector3(), ultL = new THREE.Vector3(1, 0, 0);
let bocas = null, mixT = 1, mixV, mixG = null;
// ¿hay un vehículo alto (bus, camión) en ese punto y a esa altura?
function altoEn(x, y, z) {
  for (const o of traffic.vehicles) {
    if (o.t.H < 2.1) continue;
    const dx = x - o.pos.x, dz = z - o.pos.z;
    if (dx * dx + dz * dz > (o.t.L / 2 + 2) ** 2 || y > o.y + o.t.H + 0.2) continue;
    const c = Math.cos(o.heading), q = Math.sin(o.heading);
    if (Math.abs(dx * c + dz * q) < o.t.L / 2 + 0.25 && Math.abs(dz * c - dx * q) < o.t.W / 2 + 0.25) return true;
  }
  return false;
}
function yawAlBajar(v) {
  const c = Math.cos(v.heading), q = Math.sin(v.heading), px = player.pos.x, pz = player.pos.z;
  const lado = Math.sign((pz - v.pos.z) * c - (px - v.pos.x) * q) || -1; // de qué lado del vehículo quedó
  let best = player.heading, bd = -1;
  for (const [a, d] of [[0, 0.35], [Math.PI, 0.35], [0, 0.8], [Math.PI, 0.8]]) {
    const yaw = v.heading + a - lado * d * (a ? -1 : 1), fx = Math.cos(yaw), fz = Math.sin(yaw);
    let t = 0.6;
    for (; t < 6; t += 0.4) { const x = px - fx * t, z = pz - fz * t; if (world.blocked(x, z, 0.3) || player.carAt(x, z, null, 0.2)) break; }
    if (t > bd + 0.5) { bd = t; best = yaw; }
  }
  return best;
}
function toggleView() {
  lowView = !lowView;
  try { localStorage.setItem('gye-vista', lowView ? 'baja' : 'arriba'); } catch { /* sin guardar */ }
  if (player.vehicle) { hud.toast(lowView ? `<b>Vista detrás del vehículo</b>${esTactil() ? 'El joystick va con el carro: arriba acelera, a los lados gira, abajo frena y retrocede. Con «Mirar atrás» ves quién te sigue.' : 'Arrastra con el ratón para mirar alrededor. Con X miras hacia atrás.'}` : '<b>Vista desde arriba</b>', 3); return; }
  hud.toast(lowView ? `<b>Vista baja</b>${esTactil() ? 'Arrastra el dedo sobre la ciudad para mirar alrededor.' : 'Arrastra con el ratón para mirar alrededor. W avanza, A y D giran.'}` : '<b>Vista desde arriba</b>', 3);
}
let camTope = 0, camBajo = 0; // bajo el techo de un andén: hasta qué altura sube la cámara, y cuánto se aplica (0 a 1)
function updateLowView(dt, v, gy) {
  const want = lowView;
  lowT += ((want ? 1 : 0) - lowT) * Math.min(1, dt * 2.6);
  if (!want && lowT < 0.002) lowT = 0;
  consumeLook(lookD);
  const s = lowT * lowT * (3 - 2 * lowT);
  // la gente baja a su tamaño real al acercarse la cámara (desde arriba se dibuja más grande)
  // y también en la vista de arriba si está adentro de una casa: si no, no cabría por las puertas
  if (setGenteK(1 - Math.max(s, casaK) * (1 - GENTE_LOW)) && traffic && traffic.crowd) traffic.crowd.repose();
  player.camYaw = want && !v && lowT > 0.5 ? camYaw : null;
  player.vistaCarro = want && !!v && lowT > 0.5; // el joystick va con el carro y no con el mapa (player.js)
  if (lowVeh && !v) camYaw = lowT > 0.5 ? Math.atan2(ultL.z, ultL.x) : null;
  if (lowVeh && !v && want) camGira = { yaw: yawAlBajar(lowVeh), t: 0, suave: lowT > 0.5 };
  else if (v || !want) camGira = null;
  lowVeh = v;
  if (hidHero && (s <= 0.001 || !want || v) && player.mesh) { hidHero = false; if (!player.vehicle) player.mesh.visible = true; }
  const atras = miraAtras(dt, v);
  if (s <= 0.001) {
    camYaw = null; camDist = 5.5; mixT = 1; mixV = v;
    vistaCarro.suelta();
    if (camera.near !== 1 || camera.fov !== fov) { camera.near = 1; camera.far = 1500; camera.fov = fov; camera.updateProjectionMatrix(); }
    lastFov = fov;
    horizon.update(dt, camera, daynight, 0);
    streetLevel.update(player.pos.x, player.pos.z, 0);
    return 0;
  }
  if (v) {
    const o = { mira: atras ? QUIETA : lookD, touch: esTactil(), vertical: camera.aspect < 1, zoom: [0.8, 1, 1.4][zoomIdx], sacude: shake, desde: s > 0.5 ? Math.atan2(ultL.z, ultL.x) : undefined };
    vistaCarro.pose(dt, v, o); // sigue andando aunque se mire atrás: al soltar, la vista de adelante está donde iba
    if (atras) { o.mira = lookD; vistaAtras.pose(dt, v, o); }
    const c = atras ? vistaAtras : vistaCarro;
    lowPos.copy(c.pos); lowLook.copy(c.look); lowAim.copy(c.aim);
  } else { vistaCarro.suelta(); poseAPie(dt, want, s, gy); }
  poseCam.position.copy(lowPos);
  poseCam.lookAt(lowLook);
  if (v && Math.abs(camRoll) > 0.0005) poseCam.rotateZ(atras ? -camRoll : camRoll);
  // al subirse o bajarse, la cámara pasa de un sitio al otro sin cortes (y acompaña al vehículo si ya va andando)
  if (v !== mixV) { mixV = v; mixT = 0; mixP.copy(ultP); mixG = null; }
  if (mixT < 1) {
    mixT = Math.min(1, mixT + dt / 0.85);
    const e = mixT * mixT * (3 - 2 * mixT);
    if (v) { mixP.x += v.vel.x * dt; mixP.z += v.vel.z * dt; }
    if (mixP.distanceToSquared(poseCam.position) > 1600) mixT = 1; // apareció en otra parte (viaje, arresto)
    else { // la mirada pasa por rumbo e inclinación, que mezclando giros enteros la cámara daría la vuelta por arriba
      const q = poseCam.getWorldDirection(mixL), ru = Math.atan2(q.z, q.x), al = Math.asin(q.y);
      if (!mixG) mixG = [angD(ru, Math.atan2(ultL.z, ultL.x)), Math.asin(ultL.y) - al];
      const a = ru + mixG[0] * (1 - e), b = al + mixG[1] * (1 - e);
      poseCam.position.lerpVectors(mixP, poseCam.position, e);
      poseCam.lookAt(mixL.set(poseCam.position.x + Math.cos(a) * Math.cos(b), poseCam.position.y + Math.sin(b), poseCam.position.z + Math.sin(a) * Math.cos(b)));
      if (v && Math.abs(camRoll) > 0.0005) poseCam.rotateZ(camRoll);
    }
  }
  ultP.copy(poseCam.position); poseCam.getWorldDirection(ultL);
  // mezcla con la vista de arriba
  topPos.copy(camera.position); topQ.copy(camera.quaternion);
  camera.position.lerpVectors(topPos, poseCam.position, s);
  camera.quaternion.slerpQuaternions(topQ, poseCam.quaternion, s);
  const fovLow = (camera.aspect < 1 ? 70 : 60) + 8 * casaK + (v ? (fov - 42) * 0.8 : 0); // a alta velocidad se abre un poco
  const f = fov + (fovLow - fov) * s;
  const near = s > 0.3 ? (yo.adentro && !v ? 0.12 : 0.4) : 1, far = s > 0.02 ? 5200 : 1500;
  if (Math.abs(f - lastFov) > 0.05 || camera.near !== near || camera.far !== far) {
    camera.fov = f; camera.near = near; camera.far = far; camera.updateProjectionMatrix(); lastFov = f;
  }
  // neblina: la ciudad cercana se ve limpia; más allá, cerros y torres se pierden poco a poco
  setLowFog(scene.fog, s, world.radius * 0.95, lowSpec ? 520 : 760);
  horizon.update(dt, camera, daynight, s);
  streetLevel.update(player.pos.x + vistaCarro.sesgo.x, player.pos.z + vistaCarro.sesgo.z, s);
  return s;
}
// Túneles con la cámara detrás del vehículo (bocatunel.js): cerca de una boca se dibujan el túnel y la ciudad; muy
// adentro, solo el túnel. Devuelve cuál de las formas toca, o 0 si no hay túnel a la vista.
let tunelT = 0;
function verTunel() {
  const v = player.vehicle, m = bocas ? bocas.mira(lowT > 0.5 && !!v, camera.position, v) : 0;
  if (m !== verTunel.m) { verTunel.m = m; horizon.sky.layers.set(m === 1 || m === 2 ? XRAY : 0); }
  if (m && --tunelT < 0) { // las piezas que un carro estrena (al verse de cerca) también van en su capa
    tunelT = 20;
    for (const c of traffic.vehicles) if (c.xray) elevated.capa(c);
  }
  return m;
}
// detrás del hombro del personaje: deja en lowPos, lowLook y lowAim dónde va la cámara y a dónde mira
function poseAPie(dt, want, s, gy) {
  if (camYaw === null) { camYaw = camGira ? camGira.yaw : player.heading; camPitch = 0.14; lookHold = 0; }
  if (camGira) { // recién bajado: si la vista de arriba no llegó a ponerse, gira rápido en vez de quedarse mirando a donde iba antes
    camGira.t += dt;
    const d = angD(camYaw, camGira.yaw);
    camYaw += camGira.suave ? Math.max(-4.5 * dt, Math.min(4.5 * dt, d * Math.min(1, dt * 5))) : d * (s < 0.15 ? 1 : Math.min(1, dt * 7)); // suave: ya venía mirando desde atrás del vehículo
    if (lookD.x || lookD.y || camGira.t > 1.1 || player.speed > 1) camGira = null;
  }
  if (want) {
    if (lookD.x || lookD.y) {
      camYaw += lookD.x * (esTactil() ? 0.007 : 0.0055);
      camPitch = Math.max(-0.3, Math.min(0.85, camPitch + lookD.y * (esTactil() ? 0.005 : 0.004)));
      lookHold = 1.6;
    }
    lookHold -= dt;
    const sp = player.speed;
    if (lookHold <= 0 && fight && fight.foe) {
      // peleando: la cámara gira con el oponente y lo deja a un lado del personaje, para que no lo tape
      camYaw += angD(camYaw, fight.foeAngle() - 0.5 * Math.sign(camShoulder || 1)) * Math.min(1, dt * 7);
      camPitch += (0.14 - camPitch) * Math.min(1, dt * 0.8);
    } else if (lookHold <= 0 && sp > 0.5) {
      // al caminar, la cámara vuelve detrás del personaje (en el celular solo si va más o menos hacia adelante)
      // (en el caracol se queda media vuelta atrás, por el hueco: pegada a su espalda chocaría con la baranda y no se lo vería)
      const c = yo.escalera && yo.c ? yo.c.sentido : 0, d = angD(camYaw, player.heading - c * 0.85);
      if (c || Math.abs(d) < (input.touchMode ? 1.2 : 2.3)) camYaw += d * Math.min(1, dt * (input.touchMode && !yo.techo ? 1.4 : 3.2) * (c ? 1 : Math.min(1, sp / 3)));
      camPitch += (0.14 - camPitch) * Math.min(1, dt * 0.8);
    }
  }
  if (yo.giro && want && lookHold <= 0) camYaw += Math.max(-3.2 * dt, Math.min(3.2 * dt, yo.giro)); // en el caracol, gira con él
  const py = player.mesh ? player.mesh.position.y : gy, casa = yo.c;
  // dentro de una casa, parado y con la pared en la espalda: la cámara gira de a poco hacia donde sí cabe
  const cabe = (yaw, k) => { const c = Math.cos(yaw), n = Math.sin(yaw), q = Math.cos(camPitch); return casa.alcance(player.pos.x - n * k, py + 1.65, player.pos.z + c * k, -c * q, Math.sin(camPitch), -n * q, 2.6); };
  if (casa && yo.techo && want && !yo.escalera && lookHold <= 0 && player.speed < 0.5 && cabe(camYaw, 0) < 1.5) {
    let g = 0;
    for (const a of [0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6]) if (cabe(camYaw + a, 0) > 1.7) { g = a; break; }
    camYaw += Math.sign(g) * Math.min(1.8 * dt, Math.abs(g));
  }
  const fx = Math.cos(camYaw), fz = Math.sin(camYaw), rx = -fz, rz = fx;
  // hombro derecho; si ahí hay una pared, el izquierdo, o ninguno
  const sh0 = esMovil ? 0.35 : 0.45;
  let sh = sh0;
  if (world.blocked(player.pos.x + rx * 0.75, player.pos.z + rz * 0.75, 0.25)) sh = world.blocked(player.pos.x - rx * 0.75, player.pos.z - rz * 0.75, 0.25) ? 0 : -sh0;
  const pared = (k) => casa.tapa(player.pos.x + rx * k, py + 1.65, player.pos.z + rz * k);
  if (casa && yo.adentro) { sh = pared(0.35) || pared(0.6) ? (pared(-0.35) || pared(-0.6) ? 0 : -0.3) : 0.3; if (yo.escalera || (sh && cabe(camYaw, sh) < Math.min(1.6, cabe(camYaw, 0)))) sh = 0; }
  camShoulder += (sh - camShoulder) * Math.min(1, dt * 4);
  pivot.set(player.pos.x + rx * camShoulder, py + 1.65, player.pos.z + rz * camShoulder);
  // distancia: más atrás en el celular (pantalla angosta) y al correr; se acerca si hay una pared detrás
  const distWant = ((esMovil ? 6.4 : 5.4) + Math.min(1, player.speed / 7) * 0.9) * (1 - (yo.techo ? 0.45 : 0.2) * casaK);
  const cp = Math.cos(camPitch), spch = Math.sin(camPitch);
  let free = distWant;
  for (let t = 0.6; t <= distWant + 0.01; t += 0.35) {
    const x = pivot.x - fx * cp * t, z = pivot.z - fz * cp * t;
    if (world.blocked(x, z, 0.3) || altoEn(x, pivot.y + spch * t, z)) { free = Math.max(0.9, t - 0.45); break; }
  }
  if (casa) free = Math.min(free, casa.alcance(pivot.x, pivot.y, pivot.z, -fx * cp, spch, -fz * cp, distWant));
  camDist = free < camDist ? free : camDist + (free - camDist) * Math.min(1, dt * 2.5);
  let lift = Math.max(0, 1.8 - camDist) * 0.8; // muy pegado a una pared: sube un poco para no tapar al personaje
  lowPos.set(pivot.x - fx * cp * camDist, pivot.y + spch * camDist, pivot.z - fz * cp * camDist);
  if (casa && lift > 0.05) lift = Math.min(lift, casa.alcance(lowPos.x, lowPos.y, lowPos.z, 0, 1, 0, lift)); // sin meterse en el techo
  lowPos.y += lift;
  // en un andén de la Metrovía la cámara va por debajo del techo y del letrero de la entrada (si no, los atraviesa); se
  // acomoda de a poco, ya desde la rampa
  const est = bajoTecho(player.pos.x, player.pos.z, 1.5) || bajoTecho(lowPos.x, lowPos.z, 0.5);
  if (est) camTope = est.y + 1.9;
  camBajo += ((est ? 1 : 0) - camBajo) * Math.min(1, dt * 5);
  if (camBajo > 0.001 && lowPos.y > camTope) lowPos.y += (camTope - lowPos.y) * camBajo;
  const floor = heightAt(lowPos.x, lowPos.z) + 0.5;
  if (lowPos.y < floor) lowPos.y = floor;
  const ahead = 8;
  lowLook.set(pivot.x + fx * ahead, pivot.y - Math.tan(camPitch) * ahead * 0.85 - lift * 0.6, pivot.z + fz * ahead);
  lowAim.set(pivot.x + fx * 42, py, pivot.z + fz * 42);
  // con la cámara pegada a la cabeza (contra una pared) se esconde al personaje para no tapar la vista
  const hide = want && lowT > 0.8 && camDist < (yo.adentro ? 0.6 : 1.15);
  if (player.mesh && hide !== hidHero) { hidHero = hide; player.mesh.visible = !hide; }
}

// ---------- bucle ----------
let last = performance.now(), running = false, fpsAcc = 0, fpsN = 0, fpsCool = 1, lastVeh = null;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if ((cityMap && cityMap.isOpen) || traveling || (missions && missions.talk.isOpen) || (metroRide && metroRide.isOpen) || (aeroRide && aeroRide.isOpen) || (options && options.isOpen) || (phone && phone.isOpen) || (admin && admin.isOpen) || (prueba && prueba.isOpen) || overlayOpen()) { if (running) requestAnimationFrame(frame); return; }
  const enPrueba = !!prueba && prueba.activa, vacio = !!traffic.vacio, solos = hayGente !== 1; // probando un vehículo desde el panel (prueba.js); vacio: «sin nada»; solos: sin personas
  pollInput();
  handleActions(player, hud, sound, enPrueba ? null : radio, () => vestuario.open()); // E / Enter / Espacio: subir y bajar; N sonido; K ayuda de teclas; R/Q radio
  if (consumeCam()) zoomIdx = (zoomIdx + 1) % ZOOMS.length;
  if (consumeView()) toggleView();
  if (consumeTime()) daynight.skip(1);
  daynight.update(dt);
  world.buildMat.emissiveIntensity = NIGHT.value * 0.9;
  world.roofMat.emissiveIntensity = NIGHT.value * 1.1;
  lluvia.update(dt, daynight, look);
  if (yo.techo) lluvia.drops.visible = false; // bajo techo no caen gotas
  yo.arriba = lowT < 0.5; // con la vista de arriba, la casa se abre para verlo adentro
  noche.update(dt, daynight);
  tickVagones(dt, lluvia.wet); // los vagones del gusanito (vagones.js)
  look.update(dt, daynight);
  world.waterFx.update(dt, daynight, sun, look.wind, player.pos.x, player.pos.z); // olas, reflejos y faroles en el agua (water.js)
  hud.setClock(daynight.label, daynight.isDay, lluvia.raining ? '☂' : lluvia.cloud > 0.6 ? '☁' : null);
  fight.update(dt); // antes que el jugador: le dice si un golpe lo planta, hacia dónde se cuadra y cuánto lo empuja
  manejo.antes(); // si subiste o bajaste de un vehículo, Rapier cambia con él
  player.update(dt);
  traffic.update(dt, player);
  vestuario.update(dt, camera); // ¿junto al ropero? (E)
  entradas.update(dt, camera); // ¿frente a la puerta de una casa? (se abre sola, o con E)
  if (!vacio) parkedCars.update(dt, player); // los carros de los parqueos: de verdad cerca, dibujados lejos
  if (solos) barrio.update(dt, 1e6, 1e6); else barrio.update(dt, player.pos.x, player.pos.z); // (sin vendedores, pero los rótulos sí se prenden de noche)
  if (solos) cangrejales.update(dt, 1e6, 1e6); else cangrejales.update(dt, player.pos.x, player.pos.z, { vehicle: player.vehicle });
  police.update(dt, player);
  fire.update(dt, player);
  ambulances.update(dt, player);
  fuelSt.update(dt, player); // gasolina que se gasta, gasolineras y su menú (G)
  if (enPrueba) { const v = prueba.v; if (v && v.police) v.flash(performance.now() / 1000); }
  else aeroRide.update(dt, player); // ¿junto a una estación de la Aerovía? (B)
  if (!enPrueba) metroRide.update(dt, player); // ¿junto a un andén de la Metrovía? (B)
  const pv = player.vehicle;
  if (pv && pv.impact > 5) {
    const sk = Math.min(2.6, (pv.impact - 3) * 0.14);
    if (sk > shake) { shake = sk; if (pv.hit) shakeDir.set(pv.hit.nx, pv.hit.nz); else shakeDir.set(0, 0); }
  }
  if (pv && pv.brinco) { shake = Math.max(shake, 0.9); shakeDir.set(0, 0); pv.brinco = 0; } // le pasó por encima a una moto
  damage.update(dt, traffic.vehicles, player); // abolladuras, luces rotas, chispas y humo
  if (!enPrueba) jobs.update(dt, player); // trabajos de bombero, ambulancia y taxi (J)
  if (!enPrueba) saveGame.update(dt); // guardado automático de la partida
  if (!enPrueba) missions.update(dt, player); // misiones con historia y sus escenas de diálogo
  carjack.update(dt, player, camera); // conductores que se bajaron
  world.baldios.pisa = player.vehicle ? 2.3 : 0.7; // la maleza se aplasta al pasar (baldios.js)
  world.update(player.pos.x, player.pos.z, vistaCarro.sesgo.x, vistaCarro.sesgo.z);
  landmarks.update(dt, player.pos.x, player.pos.z);
  elevated.update(player, traffic.vehicles);
  skids.update(dt, traffic.vehicles, player.pos.x, player.pos.z); // marcas de llanta de todos los vehículos
  sound.hornOn = !!player.vehicle && input.horn;
  // al subirse a un carro: qué modelo es
  if (player.vehicle !== lastVeh) {
    lastVeh = player.vehicle;
    const ml = lastVeh && modelLabel(lastVeh);
    if (ml && !enPrueba) hud.toast(`<b>${escH(ml.name)}</b>${lastVeh.dead ? 'Destrozado: el motor no arranca' : ml.kind}`, 3);
  }
  sound.update(dt, soundEnv(dt));
  tickLuces(dt, (renderer.domElement.height * camera.projectionMatrix.elements[5]) / 2); // los focos del gusanito, al compás de su música
  if (!enPrueba) { radio.update(dt, { vehicle: player.vehicle && player.vehicle.t.group !== 'gusanito' ? player.vehicle : null, muted: sound.muted }); musicaYGente(dt); } // (el gusanito lleva su propia música)
  hud.update(dt, player);
  updateCamera(dt);
  if (corte) { corte = false; if (!vacio) { traffic.p3d.emite(camera); traffic.crowd.flush(0); } } // la gente se escogió con la cámara de antes del corte
  // desde arriba, el techo de la estación donde está el personaje se quita para que se lo vea subir y andar por el andén
  const est = !player.vehicle && lowT < 0.5 && pisoAnden(player.pos.x, player.pos.z) > -Infinity ? bajoTecho(player.pos.x, player.pos.z) : null;
  if (landmarks.north && landmarks.north.metrovia) landmarks.north.metrovia.destapa(est && est.clave);
  salpica.update(dt, { vehicles: traffic.vehicles, wet: lluvia.wet, px: player.pos.x, pz: player.pos.z, player, env: sndEnv, cam: camera, alto: renderer.domElement.height, cielo: daynight.sky }); // el agua de los charcos, a los lados
  sientaJugador(player, dt, groundY); // en la mototaxi, que va abierta, se lo ve manejar (después de la cámara, que cambia el tamaño de la gente)
  sientaEnMoto(player, dt, groundY); // y en la moto
  sientaEnAbierto(player, dt, groundY); // y en los carros sin techo
  if (!solos) { militares.emite(dt, camera); umos.emite(dt, camera); } // con los carros y la cámara ya en su sitio
  alumbra(traffic, player, look.tier); // qué alumbran los faros de noche, con todos ya en su sitio (faros.js)
  const tunel = verTunel();
  if (tunel) {
    camera.layers.set(tunel === 3 ? 0 : XRAY);
    look.render(true);
    if (tunel === 3) { // la ciudad ya está: encima, el túnel
      const fondo = scene.background;
      scene.background = null; renderer.autoClear = false;
      renderer.clearDepth();
      camera.layers.set(XRAY);
      renderer.render(scene, camera);
      scene.background = fondo; renderer.autoClear = true;
    }
    camera.layers.set(0);
    if (tunel === 1) { // y encima la ciudad, sin borrar lo que se ve por la boca
      const fondo = scene.background;
      scene.background = null; renderer.autoClear = false;
      renderer.render(scene, camera);
      scene.background = fondo; renderer.autoClear = true;
    }
  } else look.render(elevated.xray);
  if (!tunel && elevated.xray) {
    // dentro del túnel: se dibuja encima de la ciudad, como visto con rayos X
    renderer.autoClear = false;
    renderer.clearDepth();
    camera.layers.set(XRAY);
    renderer.render(scene, camera);
    camera.layers.set(0);
    renderer.autoClear = true;
  }
  apagaFaros();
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

// deja la portada y arranca el bucle (con JUGAR, o al probar un vehículo desde el panel); va dentro de un clic, por el sonido
function arranca() {
  document.getElementById('start').classList.add('hidden');
  clearPresses();
  playBtn.blur();
  sound.start();
  radio.prime();
  hud.show();
  initTouch();
  initLook(canvas);
  running = true;
  if (options) options.enabled = true;
  if (phone) phone.enabled = true;
  if (historial) historial.enabled = true;
  last = performance.now();
  requestAnimationFrame(frame);
}
playBtn.addEventListener('click', () => {
  if (running) return;
  arranca();
  if (resumed()) hud.toast(resumeToast(), 7);
  else if (startHome) hud.toast('<b>Bienvenido a Sauces 9</b>Estás frente a la UPC de Sauces 9, y tu carro está estacionado al lado. Explora libremente.', 6);
  else if (!at) hud.toast('<b>Bienvenido al Malecón</b>Estás junto a La Rotonda, donde empieza la avenida 9 de Octubre. Explora libremente.', 6);
  // la primera vez: quién te busca para la primera misión
  setTimeout(() => {
    const m = missions && missions.next, p = m && !m.auto && !missions.active && missions.isAccepted(m) && missions.places[m.start];
    if (!p || missions.talk.isOpen) return; // si aún no la aceptas, el aviso llega como mensaje al teléfono
    const d = Math.hypot(p.x - player.pos.x, p.z - player.pos.z);
    const first = m === MISSION_LIST[0];
    hud.toast(`<b>💬 ${first ? 'La Señora Chelita te está buscando' : 'Una misión te espera'}</b>${first ? 'Está a pocos pasos, frente a su tienda' : 'Te esperan'}, a ${d < 1000 ? Math.round(d / 10) * 10 + ' m' : (d / 1000).toFixed(1).replace('.', ',') + ' km'}. Busca el 💬 rosado en el minimapa.`, 7);
  }, 7500);
  // el mapa de la ciudad se descarga en segundo plano para que abra al instante
  setTimeout(() => cityMap && cityMap.load(), 4000);
});

// el aviso al retomar: plata, avance y dónde está tu carro
const resumed = () => resume && !!player;
function resumeToast() {
  let car = '';
  if (ownCar) {
    const d = Math.hypot(ownCar.pos.x - player.pos.x, ownCar.pos.z - player.pos.z);
    const st = ownCar.burnt ? 'quedó calcinado' : ownCar.dead ? 'está destrozado' : `tiene ${Math.round((ownCar.fuel ?? 0) * 100)}% de batería`;
    if (player.vehicle === ownCar) car = `Vas en tu ${tuC()}, que ${st}.`;
    else if (d < 25) car = `Tu ${tuC()} está al lado y ${st}.`;
    else {
      car = `Tu ${tuC()} está a ${d < 1000 ? Math.round(d / 10) * 10 + ' m' : (d / 1000).toFixed(1).replace('.', ',') + ' km'} y ${st}; te lo marqué en el minimapa.`;
      if (!ownCar.burnt) hud.setDest({ x: ownCar.pos.x, z: ownCar.pos.z, name: 'Tu ' + ownName() });
    }
  }
  const jobs$ = progress.jobs ? ` · ${progress.jobs} ${progress.jobs === 1 ? 'trabajo hecho' : 'trabajos hechos'}` : '';
  return `<b>Seguimos donde lo dejaste</b>Tienes ${money$(wallet.money)}${jobs$}. ${car}`;
}

// mapa de la ciudad: tecla M, botón «Mapa» o tocando el minimapa
const openMap = (kbd) => {
  // con otro panel o la pantalla de viaje encima, el mapa no se abre por debajo
  if (traveling || (options && options.isOpen) || (phone && phone.isOpen) || (missions && missions.talk.isOpen) || (metroRide && metroRide.isOpen) || (aeroRide && aeroRide.isOpen) || (admin && admin.isOpen) || overlayOpen()) return;
  if (prueba && prueba.isOpen) return;
  if (running && cityMap) { cityMap.kbd = kbd === true; cityMap.open(); } };
// entrada escondida al panel de administración (no está en ningún menú, para que los jugadores no lo vean):
// ?admin o #admin en la dirección, cinco toques o clics seguidos en la portada, o escribir «admin» en la
// pantalla de inicio. Si la ciudad todavía está cargando, se abre al terminar.
const adminTab = new URLSearchParams(location.search).get('admin') === 'radio' ? 'rad' : undefined; // ?admin=radio entra directo a esa pestaña
let wantAdmin = new URLSearchParams(location.search).has('admin') || /^#admin$/i.test(location.hash);
function askAdmin() { if (admin && !playBtn.disabled) admin.open(); else wantAdmin = true; }
{
  const startEl = document.getElementById('start');
  let typed = '', taps = [];
  addEventListener('keydown', (e) => {
    if (!startEl || startEl.classList.contains('hidden') || e.ctrlKey || e.metaKey || e.altKey || !e.key || e.key.length !== 1) return;
    typed = (typed + e.key.toLowerCase()).slice(-5);
    if (typed === 'admin') { typed = ''; askAdmin(); }
  });
  if (startEl) startEl.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, a, input, .menu, [role="dialog"], [role="alertdialog"]')) return;
    const now = performance.now();
    taps = taps.filter((t) => now - t < 2500);
    taps.push(now);
    if (taps.length >= 5) { taps = []; askAdmin(); }
  });
  addEventListener('hashchange', async () => { if (/^#admin$/i.test(location.hash)) askAdmin(); else if (await traeEnlace()) { if (admin.isOpen) admin.franja.paint(); else askAdmin(); } });
}
addEventListener('keydown', (e) => { if (admin && admin.isOpen) return; if (e.code === 'KeyM' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) openMap(true); });
document.getElementById('btn-map').addEventListener('click', openMap);
document.getElementById('minimap').addEventListener('click', openMap);

document.getElementById('clock').addEventListener('click', () => daynight.skip(1));
const soundBtn = document.getElementById('btn-sound');
const paintSound = () => { soundBtn.textContent = sound.muted ? '🔇' : '🔊'; soundBtn.classList.toggle('off', sound.muted); };
paintSound();
soundBtn.addEventListener('click', () => { sound.start(); sound.setMuted(!sound.muted); paintSound(); });
initKeyboardUI({ soundBtn, playBtn, isRunning: () => running });
// radio del carro: botón 📻 o tocar el nombre de la emisora
document.getElementById('btn-radio').addEventListener('click', () => radio.next(1));
document.getElementById('radio').addEventListener('click', () => radio.next(1));

boot().catch((e) => { console.error(e); loadingEl.textContent = 'No se pudo cargar el mapa: ' + e.message; });

// acceso para depurar desde la consola
// Lo que el sonido necesita saber de la calle (audio.js y ambiente.js). Lo caro (en qué barrio estás, cuántos carros
// y cuánta gente hay cerca, si hay calles) se mira cuatro veces por segundo; lo demás, en cada cuadro.
const sndEnv = { t: 9, zone: 'mixto', tier: 'mixto', wild: 0, airport: 9999, scene: null, air: undefined, ear: { x: 0, z: 0, rx: 1, rz: 0 } };
function soundEnv(dt) {
  const x = player.pos.x, z = player.pos.z, e = sndEnv;
  e.t += dt;
  if (e.t > 0.25) {
    e.t = 0;
    const name = world.sectors ? world.sectors.at(x, z) : '';
    e.zone = zoneOf(name || '');
    e.tier = tierOf(name || '', x, z, e.zone);
    let n = 0;
    for (const ed of edgesNear(x, z, 130)) { if (ed.drive) n++; if (n > 2) break; }
    e.wild = n < 2 ? 1 : 0;
    if (e.air === undefined) e.air = (landmarks && landmarks.info && landmarks.info.find((i) => i.key === 'aeropuerto')) || null;
    e.airport = e.air ? Math.hypot(e.air.x - x, e.air.z - z) : 9999;
    e.scene = traffic.soundScene(player);
  }
  // el oído va con la cámara: lo que suena a tu derecha en la pantalla suena por la derecha
  const m = camera.matrixWorld.elements, l = Math.hypot(m[0], m[2]) || 1;
  e.ear.x = x; e.ear.z = z; e.ear.rx = m[0] / l; e.ear.rz = m[2] / l;
  return {
    vehicle: player.vehicle, cerca: player.near, night: NIGHT.value, hour: daynight.hour, rain: lluvia.rain, wet: lluvia.wet,
    nearRiver: riverDist(x, z, world), near: traffic.nearestAudible(x, z), burn: damage.nearFire,
    foot: player.vehicle ? 0 : (player.fMove ? Math.hypot(player.fMove.x, player.fMove.z) : player.speed) / gente.k,
    zone: e.zone, tier: e.tier, wild: e.wild, airport: e.airport, scene: e.scene, ear: e.ear,
  };
}

// la música del juego (musica.js) y la gente que mira una pelea (algarabia.js)
function musicaYGente(dt) {
  const am = missions.active, paso = am && !missions.talk.isOpen && am.m.steps[am.i];
  const caf = missions.caf, enRuedo = !!caf && caf.cerca === 'pelea', club = sound.ambiente.club.s;
  missions.musica.update(dt, {
    nivel: police.level, perdido: police.hidden, alcanza: !!paso && paso.type === 'chase', pelea: !!fight.threat || !!(fight.duel && !fight.duel.over), hour: daynight.hour,
    // ya hay otra música: la radio prendida, la discoteca, el gusanito, la cumbia de los Cangrejales o el parlante de un vecino
    ocupado: sound.ambiente.gusanito.near > 0.25 || (!!player.vehicle && radio.on && radio.idx >= 0 && sound.vol.radio > 0) || !!(club && club.near > 0.04) || cangrejales.cumbia > 0.01 || !!sound.ambiente.music,
  });
  algarabia.update(dt, { ruedo: enRuedo ? caf.ring.length : 0, peds: traffic.peds, pos: player.pos, viene: enRuedo });
}

window.__gye = { get algarabia() { return algarabia; }, LUGARES, skids, alumbra, interior: { yo, casas }, radioPrefs, adminPrefs, get vestuario() { return vestuario; }, CAR_TYPES, get militares() { return militares; }, get umos() { return umos; }, gente3d: { randomLook, cuerpos, vendedora }, suelo: { groundY, heightAt }, anden: { pisoAnden, bajoTecho }, swingDoor, gente, lluvia, salpica, noche, horizon, streetLevel, setView: (b) => { if (!!b !== lowView) { lowView = !!b; } }, get lowView() { return lowT; }, vistaCarro, vistaAtras, input, elevated, get bocas() { return bocas; }, saveGame, get progress() { return progress; }, repaintCar, look, damage, get carjack() { return carjack; }, get fight() { return fight; }, daynight, sound, radio, Radio, STATIONS, get player() { return player; }, get ownCar() { return ownCar; }, get landmarks() { return landmarks; }, world, get traffic() { return traffic; }, get cityMap() { return cityMap; }, showroom: (h = 0) => showroom(traffic, Vehicle, player.pos.x, player.pos.z, h), get police() { return police; }, get fire() { return fire; }, get ambulances() { return ambulances; }, get barrio() { return barrio; }, get cangrejales() { return cangrejales; }, wallet, get fuel() { return fuelSt; }, get metroRide() { return metroRide; }, get aeroRide() { return aeroRide; }, get options() { return options; }, get admin() { return admin; }, get prueba() { return prueba; }, get hud() { return hud; }, modelLabel, get phone() { return phone; }, get historial() { return historial; }, get parked() { return parkedCars; }, get jobs() { return jobs; }, get missions() { return missions; }, scene, camera, renderer, THREE };
