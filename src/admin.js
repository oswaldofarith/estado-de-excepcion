// Panel de administración del juego: los modelos 3D de los vehículos, las personas y los edificios, cada uno aparte
// en un visor que se gira con el dedo o el ratón y se acerca con la rueda o pellizcando. Cada modelo de la calle,
// tipo de persona o edificio se puede apagar; a cada carro de la calle se le cambia el nombre y se le escogen los
// colores con que sale (agregar con el selector, quitar) y la frecuencia con que sale en cada sector (sectores.js).
// A la gente se le pone cuánta camina en cada sector y cuánto sale cada tipo de persona en cada uno; en la pestaña
// Lugares se cambia la descripción que se abre al tocar el aviso de cada lugar. El juego lo respeta.
// Lo que se cambia vale para todos los jugadores si está puesta la llave del juego; sin ella, solo lo ve quien lo cambia
// (globales.js; la franja de arriba, que lo dice y lo guarda, es de adminglobal.js). Todo ajuste nuevo tiene que ser global:
// se agrega en datos() y clean() de adminprefs.js y nunca en un localStorage aparte.
// La pestaña Vehículos va distinta: la lista a la derecha, el modelo girando a la izquierda y, debajo de él, las opciones
// del que se escogió (.adm-opts: nombre, colores, frecuencia y si sale). En el celular de pie el modelo queda arriba y
// debajo se pasa de las opciones a la lista con dos botones (.adm-seg; la clase «ver-opts» dice cuál se ve).
// La pestaña Radio (frases, diálogos y canciones de las emisoras) no usa el visor: es de adminradio.js.
//
// No está en ningún menú: se abre con ?admin (o #admin) en la dirección, con cinco toques seguidos en la portada o
// escribiendo «admin» en la pantalla de inicio (main.js). Mientras está abierto el juego queda en pausa. El visor
// tiene su propio dibujo (un segundo lienzo WebGL), que se libera al cerrar.
//
// Qué hace «apagar» en el juego:
// - un carro de la calle: no sale más en el tráfico (ni de taxi); los parqueos lo dejan de usar al recargar la página
// - un tipo de persona: no sale más entre los peatones (los que ya caminan se van yendo solos)
// - un lugar hecho a mano: no se arma (ahí queda el terreno; sus paredes siguen siendo sólidas)
// - un edificio del mapa reemplazado (Palacio Municipal, El Telégrafo…): vuelve el edificio sencillo del mapa
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { adminPrefs } from './adminprefs.js';
import { RadioPanel } from './adminradio.js';
import { Franja } from './adminglobal.js';
import { G } from './globales.js';
import { radioPrefs } from './radioprefs.js';
import { STATIONS } from './radio.js';
import { nombreColor } from './colores.js';
import { MODELS, DETAILED, TAXI, randomModelType, pickPaint, OWN_ID, ownPaint, ownColors, carColors, CARGAS } from './carmodels.js';
import { SECTORES, sectorOf } from './sectores.js';
import { CAR_TYPES, makePerson, animatePerson, makeCarMesh } from './actors.js';
import { PARAMS, claveDe, realDe, realParam, deFabrica, limpiaManejo, valoresDe, fichaDe, ceroA } from './fichas.js';
import { buildCarBody, buildCarLights, buildCarga } from './carbody.js';
import { matCar } from './carpaint.js';
import { headMat, tailMat } from './fx.js';
import { loadIndex, detailFor, detailedBody, detailedShared, attachWheels, attachSueltas, detailedDoors, attachDoors, doorGeos, PANEL_IDS, hasDetail, detailedCarsOn, detId, dibujoTaxi, cargasFor, ponCarga } from './car3d.js';
import { Crowd, randomLook, stepWalk, KINDS } from './crowd.js';
import { makeHero, animateHero } from './hero.js';
import { makeOfficer } from './police.js';
import { POSES, POSES_HEROE } from './poses.js';
import { BAILES } from './baile.js';
import { nuevoRato, rato } from './ratos.js';
import { disposeTree } from './north.js';
import { makeBaby } from './cafivababy.js';
import { CAFIVAS3D } from './cafivas3d.js';
import { cargaJJ, makeJJ } from './jj.js';
import { cargaChelita, makeChelita } from './chelita.js';
import { cargaGoyo, makeGoyo } from './goyo.js';
import { cargaPelado, cuerpoPelado } from './pelado.js';
import { PEATONES3D, Peatones3D, interruptor } from './peatones3d.js';
import { MILITAR, Soldado3D, Militares3D } from './militares3d.js';
import { UMO, Umo3D, Umos3D, PASO } from './umo3d.js';
import { gente, LOW } from './gente.js';
import { heightAt } from './terrain.js';
import { cargaAmigo } from './amigo.js';
import { FightLayer } from './fightanim.js';
import { CHARACTERS, MISSIONS, PLACES } from './story.js';
import { TRIPO } from './tripo.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- edificios del mapa que el juego reemplaza por uno hecho a mano (world.nameHooks) ----------
// name: un nombre que el gancho reconoce; chunk: el cuadro del mapa donde está (para bajar sus datos y verlo aparte)
const HOOKS = [
  { id: 'palacio', name: 'Palacio Municipal', osm: 'Palacio Municipal de Guayaquil', chunk: [1, 1], desc: 'En el Malecón Simón Bolívar, con sus torres de cúpulas de escamas y el pasaje de bóveda de vidrio.' },
  { id: 'yacht', name: 'Yacht Club Naval y buque escuela Guayas', osm: 'Yacht Club Naval', chunk: [1, 1], desc: 'El club en el Malecón y, en su muelle, el BAE Guayas.', offExtra: ' El casco del barco sigue siendo sólido.' },
  { id: 'gobernacion', name: 'Universidad de las Artes (antigua Gobernación)', osm: 'Universidad de las Artes (antigua Gobernación)', chunk: [1, 1], desc: 'Toda la manzana: portales de arcos, el gran arco con la cúpula hacia el Malecón, la esquina ochavada y el techo en cruz.' },
  { id: 'previsora', name: 'Edificio La Previsora', osm: 'La Previsora', chunk: [2, 0], desc: 'La torre de vidrio con zócalo de piedra en la 9 de Octubre y el Malecón.' },
  { id: 'telegrafo', name: 'Edificio El Telégrafo', osm: 'Edificio El Telégrafo', chunk: [-1, 1], desc: 'El edificio del antiguo diario, con su torre del reloj.' },
  { id: 'cristal', name: 'Palacio de Cristal', osm: 'Palacio de Cristal', chunk: [0, 5], desc: 'El antiguo mercado de hierro y vidrio del Malecón.' },
];
// los fijos de landmarks.js que no tienen nombre en su lista
const LM_NAMES = { sucre: ['Monumento a Sucre', 'Antonio José de Sucre sobre su pedestal.'] };

// ---------- los vehículos que no son del tráfico de siempre (los usan la policía, los trabajos y los parqueos) ----------
// tipo, nombre (null: el de su modelo) y, si hace falta, dónde se lo ve
const OTHER_CARS = [
  ['propio', null], ['mis_tahoe', null],
  ['cnel_poer', 'Camioneta de CNEL EP (Great Wall Poer)', 'La de las unidades operativas: junto al edificio de CNEL en La Garzota y, a veces, en la calle'],
  ['expreso', 'Expreso escolar (Kia Pregio)', 'Espera frente a las escuelas y los colegios, y anda por las calles de alrededor'],
  ['metro', 'Bus articulado de la Metrovía', 'El que recorre las troncales, con su fuelle'], ['metro2_T4', 'Bus de la Troncal 4 (Metrovía)', 'Recorre la Troncal 4'],
  ['bus_urbano', 'Bus urbano de calle', 'Es el bus de las avenidas, de los terminales y de las troncales de la Metrovía donde no va el articulado'], ['mototaxi', 'Mototaxi', 'Circula solo por sus sectores: el sur, el Suburbio, el noroeste, Pascuales y Durán'],
  ['gusanito', 'Gusanito', 'De tarde y de noche pasea de vez en cuando por los barrios de las mototaxis, con sus vagones llenos, sus luces y su música. Adentro lleva un Toyota Land Cruiser FJ40'],
  ['pol_sportage', null], ['pol_cerato', null], ['pol_tasman', null], ['pol_z9', null], ['moto_policia', 'Moto de la Policía', 'La de los L 911, con su agente encima: da vueltas por la ciudad, en los barrios peligrosos van dos y se suma a las persecuciones'], ['mil_poer', null], ['muni_dmax', null],
  ['moto_civil', 'Moto de calle', 'La misma de la Policía pero de civil, en varios colores: anda en el tráfico con gente del barrio'],
  ['ambulancia', 'Ambulancia'], ['cisterna', 'Camión cisterna de los bomberos'],
  ['basura', 'Recolector de basura (Urvaseo)', 'Recoge la basura en los barrios'], ['camion_p0', 'Camión con cajón'], ['rig_p0', 'Tráiler con contenedor', 'Va y viene entre los puertos y la Perimetral, y espera en los patios de contenedores'], ['@rig_box20', 'Tráiler con contenedor de 20 pies', 'En los patios de contenedores'], ['@rig_van', 'Tráiler con furgón', 'En los patios de contenedores'], ['rig_p10', 'Tráiler sin contenedor', 'El mismo cabezal con el chasis vacío: en la calle y en los patios de contenedores'],
  ['@mixer', 'Mixer de concreto'], ['@volqueta', 'Volqueta'], ['@moto', 'Moto'], ['@circo_semi', 'Camión del circo'], ['@circo_casa', 'Casa rodante del circo'], ['@chocon', 'Carro chocón'],
];
// los hechos con Tripo van juntos, arriba de los demás, y salen buscando «tripo» o con el botón de la lista
const GRUPO_TRIPO = 'Hechos con Tripo';
const DE_TRIPO = new Set(Object.values(TRIPO).flat());
const SIL = { h: 'Hatchback', s: 'Sedán', f: 'Sedán', u: 'SUV', x: 'SUV grande', p: 'Camioneta' };
const PEOPLE = {
  man: ['Hombre', 'Guayaberas, polos y camisetas de Barcelona o Emelec; a veces gorra, cartera o paraguas.'],
  woman: ['Mujer', 'Blusas, faldas y vestidos de colores; cartera, mochila o paraguas para el sol.'],
  teen: ['Joven', 'Camisetas, gorra y mochila; casi siempre con el celular.'],
  old: ['Adulto mayor', 'Camina más despacio y un poco encorvado; sombrero de paja o pelo canoso.'],
  kid: ['Niño o niña', 'Muchos con uniforme de escuela y mochila.'],
};
// el color del visor para lo que no trae los suyos
const DEFAULT_PAINT = '#b9bec3';
// la paleta de la ficha: la del carro del personaje es de donde se escoge su color
const colsOf = (it) => (it.own ? ownColors() : carColors(it.m.id));
const freqLabel = (v) => (v <= 0 ? 'Nunca' : '×' + String(v).replace('.', ','));
// la descripción de un lugar como texto simple (algunas traen marcas)
const plain = (h) => String(h || '').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const PLACE_GROUP = { metro: 'Estaciones de la Metrovía', fuel: 'Gasolineras y electrolineras', ev: 'Gasolineras y electrolineras', fire: 'Estaciones de bomberos' };
// la pestaña Personas va en dos secciones: los personajes con nombre (el tuyo primero) y la gente que aparece por la ciudad.
// Un grupo que no esté en ninguna cae en la segunda. [clave, ícono, título, nombre corto del botón, grupos en su orden]
const SECCIONES = [
  ['pj', '⭐', 'Personajes del juego', 'Personajes', ['Personajes']],
  ['calle', '🚶', 'Peatones y gente de la ciudad', 'Peatones', ['Peatones en 3D', 'Gente de la calle', 'Policía y clientes de taxi']],
];
const seccionDe = (it) => (SECCIONES.find((s) => s[4].includes(it.group)) || SECCIONES[1])[0];
const ordenSeccion = (it) => { const k = SECCIONES.flatMap((s) => s[4]).indexOf(it.group); return it.tab !== 'ped' ? -1 : k < 0 ? 99 : k; };
// los personajes de la historia que no tienen modelo propio: salen con el muñeco sencillo de la misión (missions.js)
const CON_MODELO = new Set(['tu', 'jj', 'aracely', 'kleber', ...Object.keys(CAFIVAS3D)]);
const DE_HISTORIA = Object.entries(CHARACTERS).filter(([id, c]) => c.npc && !CON_MODELO.has(id));
const TABS = [['car', '🚗', 'Vehículos'], ['ped', '🧍', 'Personas'], ['bld', '🏛️', 'Edificios'], ['lug', '📍', 'Lugares'], ['rad', '📻', 'Radio']];

// las poses de los personajes (poses.js) en el visor
const conPoses = (it) => !!(it.kind || it.hero || it.cafiva || it.jj || it.pelado || it.p3d);
const anda = (V, camina, corre = 4.4) => (V.pose === 'corre' ? corre : V.walk ? camina : 0); // a qué velocidad mueve los pies, sin avanzar
const ponPose = (h, V) => { h.gesto = V.pose; h.trote = V.pose === 'corre' ? 4.4 : 0; };

export class Admin {
  constructor({ world, getLandmarks, isTouch = false, clock, onOpen, onClose, onProbar, motor, tapado } = {}) {
    this.motor = motor; this.tapado = tapado; // el sonido del vehículo que se ve (motor.js); tapado: hay otra ventana encima
    this.clock = clock; this.onProbar = onProbar; // «Probar»: pregunta dónde y te deja al volante (prueba.js)
    this.world = world; this.getLandmarks = getLandmarks; this.isTouch = isTouch;
    this.onOpen = onOpen; this.onClose = onClose;
    this.isOpen = false;
    this.tab = 'car';
    this.items = null; // catálogo, se arma la primera vez que se abre
    this.sel = { car: null, ped: null, bld: null };
    this.filter = '';
    this.msg = '';
    this.giraSolo = true; // los vehículos giran solos al escogerlos, hasta que se apague con su botón
    this.reglas = false; // las reglas del juego, desplegadas arriba de la lista de Vehículos
    this.el = document.getElementById('admin');
    this.hooks = new Map(); // id → función original del gancho (para verlo aparte)
    addEventListener('keydown', (e) => this.key(e), true);
    G.onChange(() => { if (this.isOpen && this.franja) { this.franja.paint(); this.paintFoot(); } });
    G.llega = () => { if (this.isOpen) this.refresca(); };
    if (motor) {
      addEventListener('keyup', (e) => { if (e.code === 'ArrowUp') motor.pisa = false; else if (e.code === 'KeyH') motor.pito = false; else if (e.code === 'Space' || e.code === 'Enter') motor.suelta(); this.paintMotor(); }, true);
      addEventListener('blur', () => { motor.suelta(); this.paintMotor(); });
      // los navegadores solo dejan sonar después de un toque, un clic o una tecla
      for (const ev of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(ev, () => { if (this.isOpen) motor.despierta(); }, true);
    }
  }

  // ---------- engancharse al juego (al terminar de cargar el mundo, antes de armar los cuadros del mapa) ----------
  hookGame(landmarks) {
    const w = this.world;
    for (const H of HOOKS) {
      const h = w.nameHooks.find((q) => q.re.test(H.osm));
      if (!h || h.adminWrapped) continue;
      const orig = h.fn;
      this.hooks.set(H.id, { fn: orig, re: h.re });
      h.fn = (b, g, c) => (adminPrefs.isOff('hook:' + H.id) ? { keep: true } : orig(b, g, c));
      h.adminWrapped = true;
    }
    adminPrefs.onChange((k, on) => {
      if (k.startsWith('lm:')) {
        const p = landmarks.placed && landmarks.placed.find((q) => 'lm:' + q.key === k);
        if (p) p.obj.visible = on;
      } else if (k.startsWith('hook:')) {
        // se vuelve a armar ese cuadro del mapa (con o sin el edificio hecho a mano) apenas el juego siga
        const H = HOOKS.find((q) => 'hook:' + q.id === k), ch = H && w.chunks.get(H.chunk.join('_'));
        if (ch && ch.state === 'built') w.unload(ch);
      }
    });
  }

  // ---------- catálogo ----------
  catalog() {
    if (this.items) return this.items;
    loadIndex();
    const items = [];
    for (const m of MODELS) {
      const kind = m.ev ? 'eléctrico' : m.hybrid ? 'híbrido' : m.v8 ? 'V8' : m.diesel ? 'diésel' : null;
      items.push({ tab: 'car', id: 'car:' + m.id, group: 'Tráfico de la calle', name: m.name, name0: m.name, m, type: m.id,
        sub: [m.o.van ? 'Furgoneta' : m.o.big ? 'Camión' : SIL[m.sil], kind, m.o.tx ? 'también taxi' : null, m.o.note || null].filter(Boolean).join(' · '), toggle: 'car:' + m.id });
    }
    for (const [k0, label, donde] of OTHER_CARS) {
      const k = k0[0] === '@' ? Object.keys(CAR_TYPES).find((q) => CAR_TYPES[q].group === k0.slice(1)) : k0;
      const t = k && CAR_TYPES[k];
      if (!t) continue;
      const name = label || (t.model ? `${t.model.name}${t.tag ? ' · ' + t.tag : ''}` : k);
      // el del personaje se edita como los de la calle (nombre y color), aunque no se pueda apagar
      items.push({ tab: 'car', id: 'veh:' + k, group: t.own ? 'Tu carro' : 'Otros vehículos (policía, servicios, carga)', name, type: k, m: t.livery || t.fijo ? t.model : null,
        ...(t.own ? { own: true, name0: t.model.name } : {}),
        sub: t.own ? 'SUV eléctrico: el carro con que empiezas, estacionado a tu lado' : t.livery === 'muni' ? 'La que patrulla la ciudad con militares en el balde' : donde ? donde : t.fijo && t.livery === 'policia' ? 'La que hace rondas y te persigue cuando sube la alerta' : t.fijo ? 'La que te persigue en la misión «Las Cafivas»' : (t.livery ? 'Con sus colores de servicio' : 'Lo usa el juego en sus lugares y trabajos'),
        lock: t.own ? 'Siempre activo: es el carro de tu personaje' : t.livery === 'muni' ? 'Siempre activa: patrulla la ciudad y las EAS' : donde ? 'Siempre activo' : t.fijo && t.livery === 'policia' ? 'Siempre activa: la usa la policía' : t.fijo ? 'Siempre activa: sale en la misión «Las Cafivas»' : 'Siempre activo: lo usa el juego en patrullas, trabajos o parqueos' });
    }
    // los de la calle, solo si ya tienen su modelo
    for (const it of items) if (DE_TRIPO.has(it.id) && (it.lock || DETAILED.includes(it.m.id))) { it.tripo = true; if (!it.own) it.group = GRUPO_TRIPO; }
    for (const [k] of KINDS) {
      items.push({ tab: 'ped', id: 'ped:' + k, group: 'Gente de la calle', name: PEOPLE[k][0], sub: PEOPLE[k][1], kind: k, toggle: 'ped:' + k });
    }
    for (const [id, c] of Object.entries(PEATONES3D)) if (!c.con) items.push({ tab: 'ped', id: 'p3d:' + id, group: 'Peatones en 3D', name: c.name, sub: c.sub, p3d: id, toggle: interruptor(id) });
    items.push({ tab: 'ped', group: 'Peatones en 3D', mil: true, ...MILITAR, id: 'p3d:' + MILITAR.id });
    items.push({ tab: 'ped', group: 'Peatones en 3D', umo: true, ...UMO, id: 'p3d:' + UMO.id });
    items.push({ tab: 'ped', id: 'hero', group: 'Personajes', name: 'Protagonista', sub: 'Con esqueleto y animaciones: camina, trota y corre.', hero: true, lock: 'Siempre activo: es tu personaje' });
    for (const [id, c] of Object.entries(CAFIVAS3D)) items.push({ tab: 'ped', id, group: 'Personajes', name: c.name, sub: 'Modelo 3D según su hoja de personaje: espera, camina y saluda.', cafiva: c, lock: 'Siempre activa: sale en la misión «Las Cafivas»' });
    items.push({ tab: 'ped', id: 'pelado', group: 'Personajes', name: 'Pelado Sambo', sub: 'Modelo 3D según su hoja de personaje: conversa, camina y pelea.', pelado: cargaPelado, lock: 'Siempre activo: sale en la misión «Las Cafivas»' });
    items.push({ tab: 'ped', id: 'amigo-pelado', group: 'Personajes', name: 'Amigo de Pelado Sambo', sub: 'Modelo 3D según su hoja de personaje: conversa, camina y pelea.', pelado: cargaAmigo, lock: 'Siempre activo: sale en la misión «Las Cafivas»' });
    items.push({ tab: 'ped', id: 'jj', group: 'Personajes', name: 'JJ', sub: 'Modelo 3D según su hoja de personaje: levanta el brazo, mira la hora, conversa y camina.', jj: { carga: cargaJJ, make: makeJJ, alto: 1.02 }, lock: 'Siempre activo: te espera en el Rectorado de la ESPOL para ir al aeropuerto' });
    items.push({ tab: 'ped', id: 'pj:aracely', group: 'Personajes', name: CHARACTERS.aracely.name, sub: 'Dueña de Víveres Chelita, en Sauces 9. Modelo 3D según su lámina: saluda, mira la hora, conversa y camina.', jj: { carga: cargaChelita, make: makeChelita, alto: 0.9 }, lock: 'Siempre en el juego: te espera frente a su tienda en las misiones de «La vacuna»' });
    items.push({ tab: 'ped', id: 'pj:kleber', group: 'Personajes', name: CHARACTERS.kleber.name, sub: CHARACTERS.kleber.role + '. Modelo 3D según su lámina: saluda, mira la hora, conversa y camina.', jj: { carga: cargaGoyo, make: makeGoyo, alto: 1 }, lock: 'Siempre en el juego: te espera en Kennedy Norte en la misión «El motorizado»' });
    // quien te ofrece una misión te espera con el brazo en alto, igual que aquí
    for (const [id, c] of DE_HISTORIA) items.push({ tab: 'ped', id: 'pj:' + id, group: 'Personajes', name: c.name, sub: c.role, hail: true, npc: c.npc, llama: MISSIONS.some((m) => m.start && PLACES[m.start].who === id), lock: 'Siempre en el juego: sale en las misiones de «La vacuna»' });
    items.push({ tab: 'ped', id: 'officer', group: 'Policía y clientes de taxi', name: 'Policía a pie', sub: 'Uniforme verde oliva, gorra y chaleco reflectivo.', officer: true, lock: 'Siempre activo: lo usa la policía' });
    items.push({ tab: 'ped', id: 'hail', group: 'Policía y clientes de taxi', name: 'Persona que pide un taxi', sub: 'Los clientes de los trabajos, con el brazo en alto.', hail: true, lock: 'Siempre activo: lo usan los trabajos' });

    const lm = this.getLandmarks();
    if (lm) {
      const info = lm.info || [];
      const byKey = new Map(info.map((i) => [i.key, i]));
      const near = (x, z) => {
        let best = null, bd = 600;
        for (const i of info) { const d = Math.hypot(i.x - x, i.z - z); if (d < bd && i.name) { bd = d; best = i; } }
        return best;
      };
      for (const H of HOOKS) {
        if (!this.hooks.has(H.id)) continue;
        items.push({ tab: 'bld', id: 'hook:' + H.id, group: 'Edificios con nombre', name: H.name, sub: H.desc, hook: H, toggle: 'hook:' + H.id,
          offNote: 'Apagado: en su lugar va el edificio sencillo del mapa.' + (H.offExtra || '') });
      }
      for (const p of lm.placed || []) {
        const i = byKey.get(p.key), nm = LM_NAMES[p.key];
        items.push({ tab: 'bld', id: 'lm:' + p.key, group: 'Edificios con nombre', name: (i && i.name) || (nm && nm[0]) || pretty(p.key), sub: (i && i.desc) || (nm && nm[1]) || '', placed: p, toggle: 'lm:' + p.key });
      }
      const sites = (lm.north && lm.north.sites) || [];
      for (const s of sites) {
        const i = byKey.get(s.key);
        if (i) items.push({ tab: 'bld', id: 'site:' + s.key, group: 'Edificios con nombre', name: i.name, sub: i.desc || '', site: s, toggle: 'site:' + s.key,
          offNote: 'Apagado: no se arma en la ciudad (queda el terreno; sus paredes siguen siendo sólidas).' });
        else {
          const n = near(s.x, s.z);
          items.push({ tab: 'bld', id: 'site:' + s.key, group: 'Otras piezas del decorado', name: pretty(s.key), sub: n ? 'Cerca de ' + n.name : '', site: s, toggle: 'site:' + s.key,
            offNote: 'Apagado: no se arma en la ciudad.' });
        }
      }
    }
    // los lugares con aviso (los que se acercan muestran su nombre y, al tocarlo, la descripción)
    for (const i of (lm && lm.info) || []) {
      if (!i.key || !i.name) continue;
      items.push({ tab: 'lug', id: 'lug:' + i.key, group: PLACE_GROUP[i.kind] || 'Lugares de la ciudad', name: plain(i.name), place: i, desc0: plain(i.desc), sub: '' });
    }
    const order = (a, b) => a.name.localeCompare(b.name, 'es');
    const groups = ['Tu carro', GRUPO_TRIPO, 'Tráfico de la calle', 'Otros vehículos (policía, servicios, carga)', 'Gente de la calle', 'Personajes', 'Edificios con nombre', 'Otras piezas del decorado',
      'Lugares de la ciudad', 'Gasolineras y electrolineras', 'Estaciones de bomberos', 'Estaciones de la Metrovía'];
    items.sort((a, b) => groups.indexOf(a.group) - groups.indexOf(b.group) || (a.group === 'Gente de la calle' || a.group === 'Personajes' ? 0 : order(a, b)));
    items.sort((a, b) => ordenSeccion(a) - ordenSeccion(b)); // las dos secciones de Personas, cada una con sus grupos en orden
    // un mismo lugar puede salir dos veces (dos piezas con la misma clave): se deja una
    const seen = new Set();
    this.items = items.filter((it) => (seen.has(it.id) ? false : seen.add(it.id)));
    this.refreshTexts();
    return this.items;
  }
  // los nombres de los carros y las descripciones de los lugares, con lo cambiado en el panel
  refreshTexts() {
    for (const it of this.items || []) {
      if (it.name0) it.name = adminPrefs.text('nombre:' + it.m.id) || it.name0;
      if (it.place) { const t = adminPrefs.text('desc:' + it.place.key); it.sub = t || it.desc0; it.edited = !!t; }
    }
  }

  // ---------- abrir y cerrar ----------
  open(tab) {
    if (this.isOpen || !this.el) return;
    this.isOpen = true;
    if (tab) this.tab = tab;
    this.catalog();
    this.el.classList.remove('hidden');
    this.$ = null; // lienzo nuevo cada vez: el del visor anterior se soltó al cerrar
    this.el.classList.toggle('en-autos', this.tab === 'car');
    this.paint();
    this.startViewer();
    this.paintRadio();
    for (const [t] of TABS) if (!this.sel[t]) this.sel[t] = this.items.find((it) => it.tab === t) || null;
    if (this.tab !== 'rad') this.show(this.sel[this.tab]);
    if (this.motor) { this.motor.despierta(); this.paintMotor(); }
    if (this.onOpen) this.onOpen();
  }
  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    if (this.franja) this.franja.fin();
    this.el.classList.add('hidden');
    this.stopViewer();
    if (this.motor) this.motor.apaga();
    if (this.radio) { this.radio.close(); this.radio = null; }
    if (this.onClose) this.onClose();
  }

  // los ajustes cambiaron por fuera de los botones del panel (se descartaron, o llegó lo guardado desde otro aparato)
  refresca() {
    this.refreshTexts(); this.lastShown = this.optsDe = null;
    if (this.tab !== 'rad') this.show(this.cur, false); else if (this.radio) this.radio.paint();
    this.paintList(true); this.paintHead(); this.paintFoot();
  }

  key(e) {
    if (!this.isOpen) return;
    // con la ventana de la llave encima, el teclado es de ella
    if (this.franja && this.franja.abierta) { e.stopImmediatePropagation(); if (e.code === 'Escape') { e.preventDefault(); this.franja.cierra(); } return; }
    if (e.target && e.target.closest && e.target.closest('.adm-glob') && e.code !== 'Escape') { e.stopImmediatePropagation(); return; }
    const typing = e.target && e.target.tagName === 'INPUT' && e.target.type === 'search';
    // escribiendo un nombre o una descripción: Esc solo sale del cuadro de texto
    if (e.target && (e.target.tagName === 'TEXTAREA' || (e.target.tagName === 'INPUT' && e.target.type === 'text'))) {
      e.stopImmediatePropagation();
      if (e.code === 'Escape' || (e.code === 'Enter' && e.target.matches('input[data-text]'))) { e.preventDefault(); e.target.blur(); }
      return;
    }
    e.stopImmediatePropagation();
    if (e.code === 'Escape') { e.preventDefault(); if (typing && this.filter) { e.target.value = ''; this.filter = ''; this.paintList(); } else this.close(); return; }
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (this.motor && this.tab === 'car' && this.teclaMotor(e)) return;
    // en los controles de colores y frecuencia, las flechas y el Espacio son de esos controles
    if (e.target && e.target.closest && e.target.closest('.adm-edit, summary')) return;
    if (this.tab === 'rad' && !/^Digit/.test(e.code)) return;
    const list = this.visible();
    const i = list.indexOf(this.sel[this.tab]);
    // en Vehículos la flecha arriba es el acelerador: la lista se recorre con ← y →
    const auto = this.tab === 'car' && !!this.motor, sig = auto ? 'ArrowRight' : 'ArrowDown', ant = auto ? 'ArrowLeft' : 'ArrowUp';
    if (e.code === sig || e.code === ant) {
      e.preventDefault();
      const it = list[Math.max(0, Math.min(list.length - 1, i + (e.code === sig ? 1 : -1)))];
      if (it) { this.show(it); this.paintList(true); }
    } else if (e.code === 'Space' || e.code === 'Enter') {
      if (e.target && e.target.closest && e.target.closest('[data-probar]')) return; // ese botón hace lo suyo
      e.preventDefault();
      if (this.sel[this.tab]) this.toggle(this.sel[this.tab]);
    } else if (/^Digit[1-5]$/.test(e.code)) { e.preventDefault(); this.setTab(TABS[+e.code[5] - 1][0]); }
    else if (e.code === 'KeyP' && this.tab === 'car') { e.preventDefault(); if (!e.repeat) this.probar(); }
    else if (e.code === 'KeyR') { e.preventDefault(); if (this.controls) this.giraSolo = this.controls.autoRotate = !this.controls.autoRotate; this.paintTools(); }
  }

  // ---------- el motor y el pito del vehículo que se ve (motor.js) ----------
  teclaMotor(e) {
    const m = this.motor, b = e.target && e.target.closest && e.target.closest('[data-motor]');
    const k = e.code === 'ArrowUp' ? 'gas' : e.code === 'KeyH' ? 'pito' : b && (e.code === 'Space' || e.code === 'Enter') ? b.dataset.motor : e.code === 'ArrowDown' && !(e.target && e.target.tagName === 'INPUT') ? 'nada' : null;
    if (!k || k === 'son') return !!k; // el botón de silencio hace lo suyo con su clic
    e.preventDefault();
    if (k === 'gas') m.pisa = true; else if (k === 'pito') m.pito = true;
    this.paintMotor();
    return true;
  }
  // «Acelerar» y «Pito» suenan mientras se los mantiene pulsados, los dos a la vez si hace falta
  engancheMotor() {
    const el = this.$.motor, m = this.motor;
    if (!m) { el.remove(); this.$.motor = null; return; }
    let sonaba = false;
    const pon = (e, on) => { const b = e.target.closest('[data-motor]'), k = b && b.dataset.motor; if (k === 'gas') m.pisa = on; else if (k === 'pito') m.pito = on; else return; this.paintMotor(); return b; };
    el.addEventListener('pointerdown', (e) => { sonaba = m.suena; if (e.button) return; const b = pon(e, true); if (b) try { b.setPointerCapture(e.pointerId); } catch { /* toque de mentira de las pruebas */ } });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, (e) => pon(e, false));
    el.addEventListener('contextmenu', (e) => e.preventDefault()); // dejar el dedo puesto no abre el menú del teléfono
    // si todavía no sonaba porque el navegador esperaba el primer toque, ese toque lo enciende y no lo apaga
    el.addEventListener('click', (e) => { if (!e.target.closest('[data-motor="son"]')) return; if (m.callado) m.calla(false); else if (sonaba || !e.detail) m.calla(true); this.paintMotor(); });
  }
  paintMotor() {
    const el = this.$ && this.$.motor, m = this.motor;
    if (!el || !m) return;
    const it = this.cur, t = it && it.tab === 'car' && CAR_TYPES[it.type], s = (t && t.snd) || {}, son = m.suena;
    const nota = !t ? '' : s.ev ? 'Eléctrico: parado no suena' : s.hybrid ? 'Híbrido: parado no suena' : '';
    const est = [m.pisa, m.pito, son, nota].join();
    if (est === this.estMotor && el.childElementCount) return;
    this.estMotor = est;
    if (!el.childElementCount) el.innerHTML = '<button data-motor="gas">▲ Acelerar</button><button data-motor="pito">📣 Pito</button><button data-motor="son"></button><span></span>';
    const [g, p, c, n] = el.children, pon = (b, txt) => { b.title = txt; b.setAttribute('aria-label', txt); };
    g.classList.toggle('on', m.pisa); p.classList.toggle('on', m.pito);
    pon(g, 'Acelerar: mantener pulsado (tecla ↑)'); pon(p, 'Pito: mantener pulsado (tecla H)');
    c.textContent = son ? '🔊' : '🔇'; pon(c, son ? 'Silenciar el motor' : 'Oír el motor'); c.setAttribute('aria-pressed', !son);
    n.textContent = nota;
  }
  // cada cuadro: el motor del vehículo a la vista, o silencio en las otras pestañas y con otra ventana encima
  suenaMotor(dt) {
    if (!this.motor) return;
    const it = this.cur;
    this.motor.tick(dt, this.tab === 'car' && it && it.tab === 'car' && !(this.tapado && this.tapado()) ? it.type : null);
    this.paintMotor();
  }

  setTab(t) {
    if (t === this.tab) return;
    this.tab = t; this.msg = '';
    this.paintRadio();
    if (t === 'rad') { this.paintHead(); return; }
    if (!this.sel[t]) this.sel[t] = this.items.find((it) => it.tab === t) || null;
    this.paint();
    if (t === 'ped' && this.$) this.$.list.scrollTop = 0; // desde arriba: primero los personajes
    this.show(this.sel[t]);
  }

  // la pestaña Radio ocupa todo el panel; el visor queda tapado y quieto
  paintRadio() {
    const on = this.tab === 'rad';
    this.el.classList.toggle('en-radio', on);
    this.el.classList.toggle('en-autos', this.tab === 'car');
    if (this.radio && !on) { this.radio.close(); this.radio = null; }
    if (on && !this.radio) { this.$.radio.scrollTop = 0; this.radio = new RadioPanel(this.$.radio, { isTouch: this.isTouch, clock: this.clock }); }
  }

  visible() {
    const f = this.filter.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return this.items.filter((it) => it.tab === this.tab && (!f || (it.name + ' ' + it.sub + (it.tripo ? ' tripo' : '')).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(f)));
  }

  soloTripo() { return this.filter.trim().toLowerCase() === 'tripo'; }
  // si un vehículo se ve con su modelo de cerca: los de Tripo, siempre; los demás, con «Carros reales de cerca» prendida
  deCerca(it) { return !!it.m && (detailedCarsOn() || !!it.tripo); }
  isOn(it) { return !it.toggle || !adminPrefs.isOff(it.toggle); }

  // encender o apagar; nunca deja sin ningún carro o sin ningún tipo de persona en la calle
  toggle(it) {
    if (!it.toggle) { this.msg = it.lock || ''; this.paintMsg(); return; }
    const on = !this.isOn(it);
    if (!on && !it.p3d && !it.mil && !it.umo && (it.tab === 'car' || it.tab === 'ped') && it.toggle) {
      const left = this.items.filter((q) => q.tab === it.tab && q.toggle && !q.p3d && !q.mil && !q.umo && q !== it && this.isOn(q)).length;
      if (!left) { this.msg = it.tab === 'car' ? 'Tiene que quedar al menos un carro en la calle.' : 'Tiene que quedar al menos un tipo de persona en la calle.'; this.paintMsg(true); return; }
    }
    const ok = adminPrefs.set(it.toggle, on);
    this.msg = ok ? '' : 'Este navegador no deja guardar: el cambio vale hasta que cierres el juego.';
    this.paintList(true);
    this.paintHead();
    this.paintInfo();
    if (it.tab === 'car') this.paintMsg(true);
  }

  // ---------- dibujo del panel ----------
  // el esqueleto del panel se arma una vez por apertura (el lienzo del visor no se puede cambiar con el visor andando);
  // después solo se repintan las pestañas, la lista y la ficha
  paint() {
    if (!this.el) return;
    if (this.$) { this.paintHead(); this.paintList(); this.paintMsg(); return; }
    const touch = this.isTouch;
    this.el.innerHTML = `<div class="adm-head">
        <h2>🛠️ Administración</h2>
        <div class="adm-tabs" role="tablist"></div>
        <button class="adm-close" data-close aria-label="Cerrar">✕</button>
      </div>
      <div class="adm-body">
        <div class="adm-view"><canvas class="adm-canvas"></canvas>
          <div class="adm-loading hidden">Cargando el modelo…</div>
          <div class="adm-info"></div>
          <div class="adm-help">Arrastra para girar<span class="mas">${touch ? ' · pellizca para acercar' : ' · rueda para acercar · clic derecho para mover'}</span></div>
          <div class="adm-chip"></div>
          <div class="adm-motor" role="group" aria-label="Motor"></div>
        </div>
        <div class="adm-seg" role="group" aria-label="Qué se ve debajo del modelo"><button data-ver="opts">🎨 Opciones</button><button data-ver="lista">📋 Lista <small></small></button></div>
        <div class="adm-opts"><div class="adm-optmsg" aria-live="polite"></div><div class="adm-optin"></div></div>
        <div class="adm-side">
          <input class="adm-search" type="search" placeholder="Buscar…" aria-label="Buscar" value="${esc(this.filter)}">
          <button class="adm-tripo hidden" data-tripo></button>
          <div class="adm-msg" aria-live="polite"></div>
          <div class="adm-secs hidden" role="group" aria-label="Secciones de Personas"></div>
          <div class="adm-list" role="list"></div>
          <div class="adm-foot">
            <div class="adm-btns"><button class="adm-reset" data-reset>Encender todo</button><button class="adm-reset" data-copy>📋 Copiar ajustes</button><button class="adm-reset hidden" data-base>Volver a los de todos</button></div>
            <span>${touch ? 'Toca un modelo para verlo y su interruptor para apagarlo' : '<span class="solo-otros"><kbd>↑</kbd><kbd>↓</kbd> escoger</span><span class="solo-autos"><kbd>←</kbd><kbd>→</kbd> escoger · <kbd>↑</kbd> acelerar · <kbd>H</kbd> pito · <kbd>P</kbd> probar</span> · <kbd>Espacio</kbd> apagar o encender · <kbd>1</kbd>…<kbd>5</kbd> pestañas · <kbd>Esc</kbd> cerrar'}</span>
          </div>
        </div>
        <div class="adm-radio"></div>
      </div>`;
    const q = (s) => this.el.querySelector(s);
    this.$ = { tabs: q('.adm-tabs'), list: q('.adm-list'), info: q('.adm-info'), msg: q('.adm-msg'), canvas: q('.adm-canvas'), view: q('.adm-view'), loading: q('.adm-loading'), search: q('.adm-search'), tripo: q('.adm-tripo') };
    this.$.motor = q('.adm-motor'); this.engancheMotor();
    this.$.secs = q('.adm-secs'); this.$.radio = q('.adm-radio');
    this.$.opts = q('.adm-opts'); this.$.optin = q('.adm-optin'); this.$.optmsg = q('.adm-optmsg'); this.$.chip = q('.adm-chip'); this.$.seg = q('.adm-seg');
    this.franja = new Franja(this.el, () => this.refresca());
    this.optsDe = null;
    this.verOpts(false); // en el celular de pie se empieza por la lista
    this.$.list.addEventListener('toggle', (e) => { if (e.target.matches('details.adm-rules')) this.reglas = e.target.open; }, true);
    this.$.list.addEventListener('scroll', () => this.marcaSeccion(), { passive: true });
    this.$.search.addEventListener('input', () => { this.filter = this.$.search.value; this.paintList(); });
    this.el.onclick = (e) => {
      if (e.target.closest('[data-close]')) return this.close();
      if (e.target.closest('[data-reset]')) { adminPrefs.reset(); this.msg = 'Todo encendido otra vez.'; this.paintList(true); this.paintHead(); this.paintInfo(); this.paintMsg(); return; }
      if (e.target.closest('[data-tripo]')) { this.filter = this.$.search.value = this.soloTripo() ? '' : 'Tripo'; this.paintList(); return; }
      if (e.target.closest('[data-copy]')) return this.copySettings();
      if (e.target.closest('[data-base]')) { adminPrefs.useBase(); this.msg = 'Volvieron los ajustes que ven todos.'; this.refresca(); this.franja.paint(); this.paintMsg(); return; }
      const ver = e.target.closest('[data-ver]');
      if (ver) return this.verOpts(ver.dataset.ver === 'opts');
      if (e.target.closest('[data-cabsw]')) return this.toggle(this.cur);
      if (e.target.closest('[data-probar]')) return this.probar();
      if (e.target.matches('input[data-coladd]')) { this.nuevo = null; return; } // se abre el selector: lo que se escoja ahora es un color nuevo
      const rule = e.target.closest('[data-rule]');
      if (rule) return this.toggleRule(rule.dataset.rule);
      const crm = e.target.closest('[data-colrm]');
      if (crm) return this.removeColor(crm.dataset.colrm);
      if (e.target.closest('[data-colreset]')) return this.setColors(null);
      const frs = e.target.closest('[data-freqreset]');
      if (frs) { for (const [k] of SECTORES) adminPrefs.setFreq(frs.dataset.freqreset, k, 1); if (this.tab === 'car') this.paintOpts(); else this.paintList(true); this.paintFoot(); return; }
      const trs = e.target.closest('[data-textreset]');
      if (trs) { this.setText(trs.dataset.textreset, null); if (this.tab === 'car') this.paintOpts(); this.paintList(true); return; }
      const mrs = e.target.closest('[data-manreset]');
      if (mrs) return this.restableceManejo(mrs.dataset.manreset || null);
      if (e.target.closest('.adm-edit')) {
        const sw3 = e.target.closest('[data-paint]');
        if (sw3) return this.setPaint(sw3.dataset.paint);
        return;
      }
      const irA = e.target.closest('[data-irsec]');
      if (irA) return this.irSeccion(irA.dataset.irsec);
      const tab = e.target.closest('[data-tab]');
      if (tab) return this.setTab(tab.dataset.tab);
      const sw = e.target.closest('[data-sw]');
      if (sw) { const it = this.items.find((q2) => q2.id === sw.dataset.sw); if (it) { if (this.sel[this.tab] !== it) this.show(it); this.toggle(it); } return; }
      const row = e.target.closest('[data-id]');
      if (row) { const it = this.items.find((q2) => q2.id === row.dataset.id); if (it) { this.show(it); this.paintList(true); this.verOpts(true); } return; }
      const sw2 = e.target.closest('[data-paint]');
      if (sw2) return this.setPaint(sw2.dataset.paint);
      const pose = e.target.closest('[data-pose]');
      if (pose) return this.setPose(pose.dataset.pose);
      const tool = e.target.closest('[data-tool]');
      if (tool) return this.tool(tool.dataset.tool);
    };
    // la frecuencia: el número cambia mientras se arrastra y se guarda al soltar
    // el nombre y la descripción se guardan mientras se escribe (la lista se repinta al salir del cuadro)
    this.el.oninput = (e) => {
      const mk = e.target.closest('input[data-mk]'); if (mk) { const o = mk.closest('.mq').querySelector('output'); if (o) o.textContent = this.manejoTxt(mk.dataset.mk, +mk.value); return; }
      const r = e.target.closest('[data-freq]'); if (r) { const o = r.parentElement.querySelector('output'); if (o) o.textContent = freqLabel(+r.value); return; }
      const t = e.target.closest('[data-text]'); if (t) { this.setText(t.dataset.text, t.value, t); return; }
      // el selector de color abierto: el modelo se va pintando con lo que se ve ahí, sin guardar todavía (tick)
      if (e.target.matches('input[data-coladd]')) this.prueba = e.target.value;
    };
    this.el.onchange = (e) => {
      const mk = e.target.closest('[data-mk]');
      if (mk) return this.setManejo(mk.dataset.mk, mk.tagName === 'SELECT' ? mk.value : +mk.value);
      const r = e.target.closest('[data-freq]');
      if (r) { adminPrefs.setFreq(r.dataset.fid, r.dataset.freq, +r.value); this.paintFoot(); this.marcaOpts(); return; }
      // (el nombre ya quedó en la lista mientras se escribía: no se la repinta, para no perder el toque que viene)
      if (this.tab === 'car' && e.target.closest('[data-text]')) { e.target.value = this.cur.name; return; }
      if (e.target.closest('[data-text]')) { this.paintList(true); this.paintInfo(); return; }
      if (e.target.matches('input[data-coladd]')) { this.dejaPrueba(); this.addColor(e.target.value); }
    };
    this.paintHead();
    this.paintList();
    this.paintMsg();
  }
  paintFoot() { if (this.$) this.el.querySelector('[data-base]').classList.toggle('hidden', !adminPrefs.own); }
  // las reglas del juego van arriba de la lista (se desplazan con ella), en todas las pestañas y sin búsqueda
  rulesHtml() {
    const autos = this.tab === 'car'; // en Vehículos van plegadas, para que la lista empiece por los carros
    return (autos ? `<details class="adm-rules"${this.reglas ? ' open' : ''}><summary>⚙️ Reglas del juego</summary>` : '<div class="adm-rules" role="group" aria-label="Reglas del juego"><div class="adm-group">Reglas del juego</div>') + RULES.map(([k, ico, name, sub, g]) => {
      const on = !adminPrefs.isOff(k);
      return `<div class="adm-row rule${on ? '' : ' off'}"><span class="ico" aria-hidden="true">${ico}</span><span class="txt"><b>${esc(name)}</b><small>${on ? `Encendid${g} en el juego` : esc(sub)}</small></span>
        <button class="sw${on ? ' on' : ''}" data-rule="${k}" role="switch" aria-checked="${on}" aria-label="${on ? 'Apagar' : 'Encender'} ${esc(name)}"><i></i></button></div>`;
    }).join('') + (autos ? '</details>' : '</div>');
  }
  paintRules() {
    const el = this.$ && this.$.list.querySelector('.adm-rules');
    if (el) el.outerHTML = this.rulesHtml(); else this.paintList(true);
  }
  toggleRule(k) {
    const r = RULES.find((x) => x[0] === k);
    if (!r) return;
    const on = adminPrefs.isOff(k);
    const ok = adminPrefs.set(k, on);
    this.msg = ok ? `${r[2]}: ${on ? 'encendid' : 'apagad'}${r[4]}.` : 'Este navegador no deja guardar: vale hasta que cierres el juego.';
    this.paintRules(); this.paintFoot(); this.paintMsg();
  }
  paintHead() {
    this.paintFoot();
    if (!this.$) return;
    this.$.tabs.innerHTML = TABS.map(([t, ico, label]) => {
      const all = this.items.filter((it) => it.tab === t && (it.toggle || it.place)), on = all.filter((it) => this.isOn(it)).length;
      const n = t === 'rad' ? STATIONS.length : t === 'lug' ? `${all.length}` : `${on}/${all.length}`;
      return `<button role="tab" data-tab="${t}" aria-selected="${t === this.tab}" class="${t === this.tab ? 'on' : ''}">${ico} ${label} <small>${n}</small></button>`;
    }).join('');
  }
  paintList(keepScroll = false) {
    if (!this.$) return;
    const st = this.$.list.scrollTop;
    const list = this.visible();
    let html = '', grp = null, sec = null;
    for (const it of list) {
      if (it.tab === 'ped' && seccionDe(it) !== sec) {
        if (sec) html += '</section>';
        sec = seccionDe(it); grp = sec === 'pj' ? it.group : null; // (los personajes van en un solo grupo: basta el título)
        const S = SECCIONES.find((s) => s[0] === sec);
        html += `<section class="adm-sec" data-sec="${sec}" aria-label="${S[2]}"><h3>${S[1]} ${S[2]} <small>${list.filter((q) => seccionDe(q) === sec).length}</small></h3>${sec === 'calle' && !this.filter.trim() ? this.crowdHtml() : ''}`;
      }
      if (it.group !== grp) { grp = it.group; html += `<div class="adm-group">${esc(grp)}</div>`; }
      const on = this.isOn(it), cur = this.sel[this.tab] === it;
      html += `<div class="adm-row${cur ? ' cur' : ''}${on ? '' : ' off'}" data-id="${esc(it.id)}" role="listitem">
        <span class="txt"><b>${esc(it.name)}</b>${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</span>
        ${it.toggle ? `<button class="sw${on ? ' on' : ''}" data-sw="${esc(it.id)}" role="switch" aria-checked="${on}" aria-label="${on ? 'Apagar' : 'Encender'} ${esc(it.name)}"><i></i></button>`
          : it.place ? (it.edited ? '<span class="lock" title="Descripción cambiada">cambiada</span>' : '') : '<span class="lock" title="Siempre activo">siempre</span>'}</div>`;
      // (las opciones de un vehículo no van aquí: van debajo del modelo, paintOpts)
      if (cur && it.kind && it.toggle) html += this.pedEditHtml(it);
      else if (cur && it.place) html += this.placeEditHtml(it);
    }
    if (sec) html += '</section>';
    if (!list.length) html = '<div class="adm-empty">Nada con ese nombre.</div>';
    if (!this.filter.trim()) html = this.rulesHtml() + html;
    if (this.tab === 'car') this.$.seg.querySelector('small').textContent = list.length;
    this.$.list.innerHTML = html;
    this.paintSecciones(list);
    const n = this.items.filter((it) => it.tab === this.tab && it.tripo).length, solo = this.soloTripo();
    this.$.tripo.classList.toggle('hidden', !n);
    this.$.tripo.classList.toggle('on', solo);
    this.$.tripo.innerHTML = solo ? 'Ver todos<span class="mas"> los vehículos</span>' : `✨ <span class="mas">Ver solo los hechos con </span>Tripo (${n})`;
    this.$.tripo.setAttribute('aria-label', solo ? 'Ver todos los vehículos' : `Ver solo los hechos con Tripo (${n})`);
    if (keepScroll) {
      this.$.list.scrollTop = st;
      const cur = this.$.list.querySelector('.cur');
      if (cur) cur.scrollIntoView({ block: 'nearest' });
    }
  }
  // los dos botones de Personas, siempre a la vista sobre la lista: llevan a cada sección y muestran en cuál estás
  paintSecciones(list) {
    const el = this.$.secs, ped = this.tab === 'ped';
    el.classList.toggle('hidden', !ped);
    el.innerHTML = ped ? SECCIONES.map(([k, ico, , corto]) => {
      const n = list.filter((it) => seccionDe(it) === k).length;
      return `<button data-irsec="${k}"${n ? '' : ' disabled'}>${ico} ${corto} <small>${n}</small></button>`;
    }).join('') : '';
    this.marcaSeccion();
  }
  irSeccion(k) {
    const L = this.$.list, s = L.querySelector(`[data-sec="${k}"]`);
    if (s) L.scrollTop += s.getBoundingClientRect().top - L.getBoundingClientRect().top;
    this.marcaSeccion(k);
  }
  marcaSeccion(k = null) {
    if (!this.$ || this.tab !== 'ped') return;
    const L = this.$.list, top = L.getBoundingClientRect().top + 60;
    if (!k) for (const s of L.querySelectorAll('.adm-sec')) if (!k || s.getBoundingClientRect().top <= top) k = s.dataset.sec;
    for (const b of this.$.secs.children) { const on = b.dataset.irsec === k; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
  }
  // deOpts: el aviso es de lo que se tocó en las opciones de un vehículo, y sale ahí en vez de sobre la lista
  paintMsg(deOpts = false) {
    if (!this.$) return;
    this.$.msg.textContent = this.$.optmsg.textContent = this.msg || '';
    this.el.classList.toggle('msg-opts', deOpts && this.tab === 'car');
  }
  // en el celular de pie: debajo del modelo van las opciones o la lista (en lo demás se ven las dos)
  verOpts(on) {
    this.el.classList.toggle('ver-opts', on);
    for (const b of this.$.seg.children) { const y = (b.dataset.ver === 'opts') === on; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); }
  }
  // sobre el modelo de un vehículo, solo los botones para mirarlo; lo demás va debajo, en sus opciones
  paintInfoAuto(it) {
    const V = this.view, B = [], btn = (k, label, largo, on) => `<button data-tool="${k}" class="${on ? 'on' : ''}" title="${largo}" aria-label="${largo}">${label}</button>`;
    if (this.deCerca(it) && hasDetail(detId(it.m)) && !it.lock) B.push(btn('detail', V.detail ? '✨ Detallado' : '🧊 Sencillo', V.detail ? 'Modelo detallado: tocar para ver el sencillo' : 'Modelo sencillo: tocar para ver el detallado', V.detail));
    if (this.hasDoors) B.push(btn('open', V.open ? '🚪 Cerrar' : '🚪 Abrir', V.open ? 'Cerrar las puertas' : this.hasDoors === 'motor' ? 'Abrir las puertas, el baúl de adelante y el motor de atrás' : this.hasDoors === 'todo' ? 'Abrir puertas, capó y compuerta' : 'Abrir las puertas', V.open));
    if (it.m && it.m.o.cargas && !it.lock) { const c = CARGAS[V.carga]; B.push(btn('carga', c ? '📦 ' + c[0].toUpperCase() + c.slice(1) : '📦 Vacía', 'Cambiar la carga: vacía, ' + Object.values(CARGAS).join(', '), !!c)); }
    B.push(btn('spin', '🔄 Girar', 'Girar solo', this.controls && this.controls.autoRotate), btn('fit', '🎯 Centrar', 'Volver a encuadrar'));
    this.$.info.innerHTML = `<div class="adm-tools">${B.join('')}</div>`;
    this.$.chip.textContent = it.name;
    this.paintCab(it);
  }
  paintInfo() {
    if (!this.$) return;
    const it = this.cur;
    if (!it) { this.$.info.innerHTML = ''; return; }
    if (it.tab === 'car') return this.paintInfoAuto(it);
    if (it.place) {
      // los lugares no tienen un modelo aparte: la ficha muestra el aviso tal como sale en el juego
      this.$.info.innerHTML = `<div class="nm"><b>📍 ${esc(it.name)}</b><small>${esc(it.sub || 'Sin descripción: el aviso muestra solo el nombre.')}</small>
        <span class="st ${it.edited ? 'on' : 'lock'}">${it.edited ? 'Descripción cambiada en el panel' : 'Descripción del juego'}</span></div>`;
      return;
    }
    const on = this.isOn(it);
    let tools = '';
    const btn = (k, label, on2) => `<button data-tool="${k}" class="${on2 ? 'on' : ''}">${label}</button>`;
    const B = [];
    if (it.kind || it.hero || it.officer || it.hail || it.cafiva || it.jj || it.pelado || it.p3d) B.push(btn('walk', this.view.walk ? '🚶 Caminando' : '🧍 Quieto', this.view.walk));
    if (it.mil) for (const [k, l] of [['guardia', '💂 De guardia'], ['balde', '🛻 En la camioneta'], ['sentado', '🪑 Sentado']]) B.push(btn('mil:' + k, l, (this.view.mil || 'guardia') === k));
    if (it.umo) for (const [k, l] of [['guardia', '🛡️ Con escudo'], ['descanso', '💂 Descanso'], ['firme', '🧍 Sin escudo'], ['alerta', '🚨 En alerta'], ['anda', '🚶 Caminando']]) B.push(btn('umo:' + k, l, (this.view.umo || 'guardia') === k));
    if (it.kind) B.push(btn('again', '🎲 Otra persona'));
    // las poses, por su nombre (los policías y quien pide carrera son figuras de una pieza: no mueven los brazos)
    if (conPoses(it)) tools += `<div class="adm-poses" role="group" aria-label="Poses"><b>Poses</b>${(it.hero ? [...POSES_HEROE, ...POSES] : POSES).map((p) => `<button data-pose="${p.id}" class="${this.view.pose === p.id ? 'on' : ''}" aria-pressed="${this.view.pose === p.id}">${p.nombre}</button>`).join('')}</div>`;
    if (it.cafiva) tools += `<div class="adm-poses" role="group" aria-label="Bailes"><b>Bailes</b>${BAILES.map((p) => `<button data-pose="${p.id}" class="${this.view.pose === p.id ? 'on' : ''}" aria-pressed="${this.view.pose === p.id}">${p.nombre}</button>`).join('')}</div>`;
    B.push(btn('spin', '🔄 Girar solo', this.controls && this.controls.autoRotate));
    B.push(btn('fit', '🎯 Encuadrar'));
    tools += `<div class="adm-tools">${B.join('')}</div>`;
    const state = it.toggle ? (on ? '<span class="st on">Encendido en el juego</span>' : `<span class="st off">Apagado en el juego</span>${it.offNote ? `<small>${esc(it.offNote)}</small>` : ''}`)
      : `<span class="st lock">${esc(it.lock || 'Siempre activo')}</span>`;
    this.$.info.innerHTML = `<div class="nm"><b>${esc(it.name)}</b>${it.sub ? `<small>${esc(it.sub)}</small>` : ''}${state}</div>${tools}`;
    const X = this.posesX || (this.posesX = []); // en el celular cada fila (poses, bailes) se desliza: que se vea la escogida
    this.$.info.querySelectorAll('.adm-poses').forEach((fila, i) => { const cur = fila.querySelector('.on'); fila.scrollLeft = X[i] || 0; if (cur) { const a = cur.offsetLeft - 60, b = cur.offsetLeft + cur.offsetWidth + 60 - fila.clientWidth; if (fila.scrollLeft > a) fila.scrollLeft = a; else if (fila.scrollLeft < b) fila.scrollLeft = b; } fila.onscroll = () => { X[i] = fila.scrollLeft; }; });
  }
  // escoger una pose; tocar la misma otra vez la quita
  setPose(id) { const V = this.view; V.pose = V.pose === id ? null : id; V.walk = false; this.paintInfo(); }
  paintTools() { this.paintInfo(); }

  // ---------- visor ----------
  startViewer() {
    const cv = this.$.canvas;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: !this.isTouch, alpha: false }));
    r.setPixelRatio(Math.min(devicePixelRatio, this.isTouch ? 1.75 : 2));
    const scene = (this.scene = new THREE.Scene());
    scene.background = new THREE.Color('#2a3440');
    scene.add(new THREE.HemisphereLight('#dfeeff', '#6b6355', 1.35));
    const sun = new THREE.DirectionalLight('#fff3dd', 1.9);
    sun.position.set(60, 120, 40);
    scene.add(sun);
    const back = new THREE.DirectionalLight('#9fc2ff', 0.55);
    back.position.set(-70, 40, -60);
    scene.add(back);
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.05, 4000);
    const c = (this.controls = new OrbitControls(this.camera, cv));
    c.enableDamping = true; c.dampingFactor = 0.1;
    c.autoRotate = true; c.autoRotateSpeed = 1.6;
    c.maxPolarAngle = Math.PI * 0.495;
    c.addEventListener('start', () => { this.tocado = true; if (c.autoRotate) { c.autoRotate = false; this.paintTools(); } });
    this.floor = new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#59626b' }));
    this.grid = new THREE.GridHelper(2, 20, '#7d8792', '#6a737c');
    scene.add(this.floor, this.grid);
    this.holder = new THREE.Group();
    scene.add(this.holder);
    this.militares = new Militares3D(this.holder, { cap: 24, siempre: true }); // los soldados que tenga lo que se esté viendo
    this.umos = new Umos3D(this.holder, { cap: 24, siempre: true }); // y los de la UMO
    this.view = { paint: DEFAULT_PAINT, taxi: false, detail: true, walk: false, pose: null, open: false, seed: 1, carga: '' };
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(this.$.view);
    this.resize();
    this.last = performance.now();
    const loop = (now) => {
      if (!this.isOpen) return;
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.suenaMotor(dt);
      if (this.tab === 'rad') return; // el visor está tapado
      this.tick(dt);
      c.update(dt); // con el tiempo que pasó: gira igual de rápido en cualquier pantalla
      r.render(scene, this.camera);
    };
    this.raf = requestAnimationFrame(loop);
  }
  stopViewer() {
    cancelAnimationFrame(this.raf);
    this.clearModel();
    if (this.militares) { this.militares.dispose(); this.militares = null; }
    if (this.umos) { this.umos.dispose(); this.umos = null; }
    if (this.ro) this.ro.disconnect();
    if (this.controls) this.controls.dispose();
    if (this.floor) { this.floor.geometry.dispose(); this.floor.material.dispose(); }
    if (this.grid) { this.grid.geometry.dispose(); this.grid.material.dispose(); }
    if (this.renderer) { this.renderer.dispose(); this.renderer.forceContextLoss(); }
    this.renderer = this.scene = this.controls = this.floor = this.grid = this.ro = null;
  }
  // la franja del visor que dejan libre la ayuda de arriba y la ficha y las poses de abajo: [arriba, abajo] en píxeles
  libre() {
    const V = this.$.view.getBoundingClientRect(), q = (s) => { const e = this.el.querySelector(s); return e && e.getBoundingClientRect(); };
    const ay = q('.adm-help'), po = q('.adm-info .adm-poses'), nm = q('.adm-info .nm');
    if (!po || !V.height) return null;
    const a = (ay && ay.height && V.width < 760 ? ay.bottom - V.top : 0) + 8, b = (nm && nm.right > V.left + V.width * 0.42 ? nm.top : po.top) - V.top - 8;
    return b - a > V.height * 0.3 ? [a, b] : null;
  }
  // lo mismo para un vehículo: entre el borde de arriba y sus botones (acostado el celular, los botones van a un lado)
  libreAuto() {
    const V = this.$.view.getBoundingClientRect(), t = this.el.querySelector('.adm-info .adm-tools'), T = t && t.getBoundingClientRect(), h = V.height;
    const a = V.width < 500 ? (this.motor ? 44 : 26) : 8, b = T && T.height && T.height < 100 && T.top - V.top > h * 0.5 ? T.top - V.top - 4 : h - 8;
    return b - a > h * 0.4 ? [a, b] : [0, h];
  }
  resize() {
    if (!this.renderer) return;
    const w = Math.max(10, this.$.view.clientWidth), h = Math.max(10, this.$.view.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.corre();
    if (this.cur && this.cur.tab === 'car' && !this.tocado) this.fit(true); // al voltear el celular o la tablet, si no se lo ha movido con el dedo
  }
  // en pantallas angostas la ficha tapa la parte de abajo: el modelo se dibuja un poco más arriba
  corre() {
    const w = Math.max(10, this.$.view.clientWidth), h = Math.max(10, this.$.view.clientHeight), auto = !!this.cur && this.cur.tab === 'car', gente = this.cur && (auto ? this.libreAuto() : conPoses(this.cur) && this.libre()), up = gente ? Math.round(h / 2 - (gente[0] + gente[1]) / 2 + (auto ? this.desfase || 0 : 0)) : w < 760 ? Math.round(h * 0.16) : 0;
    if (up) this.camera.setViewOffset(w, h, 0, up, w, h); else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }

  // quita el modelo que se está viendo y libera lo que se armó solo para el visor
  clearModel() {
    if (this.model) { this.holder.remove(this.model); this.model.traverse((o) => { if (o.name === 'manos') { o.geometry.dispose(); o.material.dispose(); } }); }
    if (this.crowd && this.crowd.manos) { this.crowd.manos.dispose(); this.crowd.manos = null; }
    if (this.alQuitar) { this.alQuitar(); this.alQuitar = null; }
    if (this.crowd) { for (const m of this.crowd.list) { this.holder.remove(m); m.dispose(); } this.crowd.mat.dispose(); this.crowd = null; }
    if (this.p3d) { this.p3d.dispose(); this.p3d = null; }
    if (this.siteObj) { disposeTree(this.siteObj); this.siteObj = null; }
    for (const g of this.own || []) g.dispose();
    this.own = [];
    this.model = null; this.anim = null; this.hasDoors = null; this.waitDetail = null; this.waitCarga = null; this.waitFull = null; this.waitVitrina = null; this.hookJob = (this.hookJob || 0) + 1;
    if (this.$) this.$.loading.classList.add('hidden');
  }

  show(it, refit = true) {
    if (!it) return;
    this.sel[it.tab] = it;
    this.cur = it;
    if (!this.renderer) return;
    const auto = it.tab === 'car', otro = it !== this.lastShown;
    if (otro) {
      this.prueba = this.antes = this.nuevo = null;
      if (auto && refit) { this.controls.autoRotate = this.giraSolo; this.tocado = false; }
      // color guardado del modelo (el último que se escogió en el visor)
      if (it.m && it.own) { this.view.taxi = false; this.view.paint = ownPaint(); }
      else if (it.m) {
        const p = adminPrefs.paint(it.m.id), cols = it.toggle ? carColors(it.m.id) : [];
        this.view.taxi = p === 'taxi' && !!it.m.o.tx;
        this.view.paint = p && p !== 'taxi' && (!it.toggle || cols.includes(p)) ? p : cols.includes(DEFAULT_PAINT) || !cols.length ? DEFAULT_PAINT : cols[0];
      }
      this.view.walk = false; this.view.open = false; this.view.carga = ''; // (la pose escogida se queda, para verla en otro personaje)
      this.lastShown = it;
    }
    this.clearModel();
    if (auto && this.optsDe !== it) this.paintOpts();
    if (auto && refit) { this.paintInfo(); this.resize(); } // sus opciones le dejan más o menos alto al visor
    let obj = null, err = null;
    try { obj = this.build(it); } catch (e) { err = e; console.error(e); }
    if (obj) this.place(obj, refit);
    else if (!err && it.hook) { /* se arma cuando llegan los datos */ }
    this.$.info && this.paintInfo();
    if (obj && auto && (refit || !this.tocado)) this.fit(!refit);
    if (obj && conPoses(it)) { this.resize(); if (refit) this.fit(); } // ya con la ficha puesta: la persona va entera en lo que queda libre
    if (err) { this.msg = 'No se pudo armar este modelo aparte.'; this.paintMsg(); }
    else if (this.msg && !/guardar|al menos/.test(this.msg)) { this.msg = ''; this.paintMsg(); }
  }

  // pone el modelo centrado sobre el piso y la cámara a su medida
  place(obj, refit = true) {
    const wrap = new THREE.Group();
    wrap.add(obj);
    wrap.updateMatrixWorld(true);
    const box = this.boxOf(obj);
    if (!box.isEmpty()) {
      const c = box.getCenter(new THREE.Vector3());
      obj.position.x -= c.x; obj.position.z -= c.z; obj.position.y -= box.min.y;
      if (obj.matrixAutoUpdate === false) obj.updateMatrix();
    }
    this.model = wrap;
    this.holder.add(wrap);
    wrap.updateMatrixWorld(true);
    if (refit) this.fit();
  }
  // tall: solo lo que se levanta del piso (sin pistas, patios ni parqueos), para encuadrar lo que importa
  boxOf(obj, tall = false) {
    if (this.personBox) return this.personBox.clone();
    const box = new THREE.Box3(), b = new THREE.Box3();
    const parts = [];
    const add = (bb, m) => { b.copy(bb).applyMatrix4(m); if (!tall) box.union(b); else if (b.max.y - b.min.y > 1.5) parts.push(b.clone()); };
    obj.updateMatrixWorld(true);
    obj.traverse((o) => {
      if (!o.isMesh || o.visible === false || !o.geometry) return;
      if (o.material === this.shadowMat) return;
      const g = o.geometry;
      // con esqueleto: la caja de la pose de verdad, no la de la malla en reposo
      if (o.isSkinnedMesh) { o.computeBoundingBox(); if (o.boundingBox && !o.boundingBox.isEmpty()) add(o.boundingBox, o.matrixWorld); return; }
      if (o.isInstancedMesh) { if (!o.boundingBox) o.computeBoundingBox(); if (o.boundingBox && !o.boundingBox.isEmpty()) add(o.boundingBox, o.matrixWorld); return; }
      if (!g.boundingBox) g.computeBoundingBox();
      if (g.boundingBox && !g.boundingBox.isEmpty()) add(g.boundingBox, o.matrixWorld);
    });
    if (tall && parts.length) {
      // lo principal: la pieza alta más grande y lo que está cerca de ella (sin postes ni aviones sueltos)
      const vol = (q) => { const z = q.getSize(new THREE.Vector3()); return z.x * z.y * z.z; };
      let big = parts[0];
      for (const q of parts) if (vol(q) > vol(big)) big = q;
      const bc = big.getCenter(new THREE.Vector3()), bz = big.getSize(new THREE.Vector3());
      const R = Math.max(40, Math.max(bz.x, bz.z) * 1.5), qc = new THREE.Vector3();
      for (const q of parts) { q.getCenter(qc); if (Math.hypot(qc.x - bc.x, qc.z - bc.z) < R) box.union(q); }
    }
    return box;
  }
  // a qué distancia un vehículo cabe entero dando toda la vuelta: las esquinas de su caja, en la franja libre
  distAuto(box, dir) {
    const V = this.$.view, H = Math.max(1, V.clientHeight), [a, b] = this.libreAuto(), s = box.getSize(new THREE.Vector3()).multiplyScalar(0.5), cos = Math.hypot(dir.x, dir.z);
    const tv = Math.tan((this.camera.fov * Math.PI) / 360), P = [];
    for (let i = 0; i < 24; i++) for (const q of [1, -1]) for (const y of [s.y, -s.y]) {
      const t = (i / 24) * Math.PI * 2, cerca = s.x * Math.sin(t) + q * s.z * Math.cos(t);
      P.push([Math.abs(s.x * Math.cos(t) - q * s.z * Math.sin(t)), y * cos - cerca * dir.y, cerca * cos + y * dir.y]);
    }
    // a esa distancia, hasta dónde llega dando la vuelta: a los lados, arriba y abajo (1: el borde del visor)
    const mide = (d) => { let x = 0, m = -9, n = 9; for (const [l, y, z] of P) { const k = tv * Math.max(0.05, d - z); x = Math.max(x, l / k / this.camera.aspect); m = Math.max(m, y / k); n = Math.min(n, y / k); } return [x, m, n]; };
    let lo = Math.max(...P.map((c) => c[2])) + 0.1, hi = lo + 200;
    for (let i = 0; i < 40; i++) { const d = (lo + hi) / 2, [x, m, n] = mide(d); if (x > 0.94 || (m - n) / 2 > (0.95 * (b - a)) / H) lo = d; else hi = d; }
    const [, m, n] = mide(hi);
    this.desfase = -((m + n) / 2) * (H / 2); // lo de cerca baja más de lo que sube lo de lejos: se lo centra en la franja
    this.corre();
    return hi;
  }
  // sigue: un vehículo se vuelve a encuadrar desde donde se lo estaba viendo, sin saltar
  fit(sigue = false) {
    if (!this.model) return;
    this.tocado = false;
    let box = this.boxOf(this.model);
    if (box.isEmpty()) return;
    // un lugar grande con pista o patio: se encuadra lo que se levanta, si es bastante más chico que el todo
    const tall = this.boxOf(this.model, true), all = box.getSize(new THREE.Vector3());
    if (!tall.isEmpty()) { const ts = tall.getSize(new THREE.Vector3()); if (Math.max(ts.x, ts.z) < Math.max(all.x, all.z) * 0.6) box = tall; }
    // personas: un poco de aire arriba para que la cabeza no quede al borde
    if (this.cur && this.cur.tab === 'ped' && !this.personBox) box = box.clone().expandByVector(new THREE.Vector3(0, box.getSize(new THREE.Vector3()).y * 0.08, 0));
    const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    const rad = Math.max(0.5, size.length() / 2);
    const cam = this.camera, fov = (cam.fov * Math.PI) / 180;
    const fit = rad / Math.sin(Math.min(fov, fov * cam.aspect) / 2);
    // una persona sola es angosta y alta: con más aire, para que en el celular no se corte la cabeza
    const dist0 = fit * (this.cur && this.cur.tab === 'ped' && !this.personBox ? 1.35 : 1.05);
    const dir = new THREE.Vector3(0.78, 0.42, 0.62).normalize(), fr0 = this.cur && conPoses(this.cur) && this.libre();
    let dist = dist0;
    if (this.cur && this.cur.tab === 'car') {
      const va = cam.position.clone().sub(this.controls.target);
      if (sigue && va.length() > 0.1) dir.copy(va); else dir.set(0.78, 0.36, 0.62);
      dir.normalize(); dist = this.distAuto(box, dir);
    }
    if (fr0) { // una persona: de los pies a la mano levantada, en la franja libre
      const V = this.$.view, alto = box.max.y * 1.2, seno = 0.32, vis = alto * Math.sqrt(1 - seno * seno) + box.max.y * 0.32 * seno * 2;
      dir.set(0.78, seno / Math.sqrt(1 - seno * seno) * Math.hypot(0.78, 0.62), 0.62).normalize(); c.y = alto * 0.49;
      dist = V.clientHeight / 2 / Math.tan(fov / 2) * Math.max((vis * 0.86) / (fr0[1] - fr0[0]), (box.max.y * 0.85) / V.clientWidth) + box.max.y * 0.2;
    }
    cam.position.copy(c).addScaledVector(dir, dist);
    cam.near = Math.max(0.02, dist / 400); cam.far = dist * 12 + rad * 4;
    cam.updateProjectionMatrix();
    this.controls.target.copy(c);
    this.controls.minDistance = rad * 0.35;
    this.controls.maxDistance = dist * 4;
    this.controls.update();
    const fr = Math.max(all.x, all.z) * 0.6 + 1.5;
    this.floor.scale.setScalar(fr);
    this.grid.scale.setScalar(fr * 1.0);
    this.floor.position.y = -0.02; this.grid.position.y = 0.005;
  }

  build(it) {
    this.personBox = null;
    if (it.tab === 'car') return this.buildVehicle(it);
    if (it.tab === 'ped') return this.buildPerson(it);
    if (it.tab === 'lug') return null;
    return this.buildBuilding(it);
  }

  // ---------- vehículos ----------
  buildVehicle(it) {
    const t = CAR_TYPES[it.type];
    if (!t) return null;
    const m = it.m, V = this.view;
    if (m && !it.lock) {
      const taxi = V.taxi && m.o.tx, color = taxi ? TAXI : V.paint;
      if (V.detail && this.deCerca(it) && hasDetail(detId(m))) {
        const cual = (taxi && dibujoTaxi(m.id)) || detId(m), dd = detailFor(cual, it.tripo);
        if (dd) return this.cargar(this.detailedCar(dd, color, taxi), m, true);
        // todavía bajando: se muestra el sencillo y se cambia cuando llegue
        this.waitDetail = cual;
        this.$.loading.classList.remove('hidden');
      }
      return this.cargar(this.simpleCar(m, color, taxi), m, false);
    }
    if (m && t.fijo) {
      // el carro del personaje y la Tahoe: su modelo detallado (se ve así aunque la opción de carros reales esté apagada)
      const dd = detailFor(detId(m), true), color = t.own ? V.paint || ownPaint() : t.paint;
      if (dd) return this.detailedCar(dd, color, false);
      if (hasDetail(detId(m))) { this.waitDetail = detId(m); this.$.loading.classList.remove('hidden'); }
      return this.simpleCar(m, color, false);
    }
    if (m && t.livery) return this.simpleCar(m, t.paint, false, t.livery);
    // los demás: su dibujo de parqueo (entero y recto) si lo tiene, o el de la calle
    if (t.parkGeo && !t.completo) {
      const [g, mat] = t.parkGeo();
      return new THREE.Mesh(g, mat);
    }
    let g = t.completo ? t.completo() : null; // los que bajan su modelo aparte (los buses, el recolector): entero, o el sencillo mientras llega
    if (t.completo && !g) { this.waitFull = () => { const q = t.completo(); if (q && t.suelta) t.suelta({ mesh: q }); return !!q; }; this.$.loading.classList.remove('hidden'); }
    g ||= (t.make || makeCarMesh)(it.type, () => 0.3);
    if (t.suelta) this.alQuitar = () => t.suelta({ mesh: g }); // el fuelle del articulado vuelve a los que usa la calle
    if (t.vitrina && !t.vitrina(g)) this.waitVitrina = () => t.vitrina(g); // la mototaxi: su modelo completo, en cuanto baje
    const beam = g.userData && g.userData.beam;
    if (beam) beam.visible = false;
    return g;
  }
  // la carga escogida con el botón «Carga» (los que salen vacíos o cargados: carmodels.js)
  cargar(body, m, cerca) {
    const c = m.o.cargas && m.o.cargas.includes(this.view.carga) ? this.view.carga : null;
    if (!c) return body;
    const de = cerca && cargasFor(detId(m));
    if (de && de[c]) ponCarga(body, de[c].g, de.mat);
    else {
      const g = buildCarga(m, c);
      this.own.push(g);
      ponCarga(body, g, matCar);
      if (cerca) this.waitCarga = detId(m); // se cambia por la de verdad cuando llegue
    }
    return body;
  }
  simpleCar(m, color, taxi, livery) {
    const geo = buildCarBody(m, color, taxi, livery), lg = buildCarLights(m);
    this.own.push(geo, lg.f, lg.b);
    const body = new THREE.Mesh(geo, matCar);
    body.add(new THREE.Mesh(lg.f, headMat), new THREE.Mesh(lg.b, tailMat));
    return body;
  }
  detailedCar(dd, color, taxi) {
    const geo = detailedBody(dd, color, taxi), s = detailedShared(dd);
    this.own.push(geo);
    const body = new THREE.Mesh(geo, s.mat);
    body.add(new THREE.Mesh(s.f, headMat), new THREE.Mesh(s.b, tailMat));
    attachWheels(body, s, color); attachSueltas(body, s);
    const dr = detailedDoors(dd, color);
    if (dr) {
      this.own.push(...doorGeos(dr)); attachDoors(body, dr);
      // el botón «Abrir todo»: las puertas y, en los que los traen, el capó y la compuerta, se abren despacio
      const V = this.view, m = body.userData.doors, leaves = [1, -1, ...PANEL_IDS].filter((k) => m[k]);
      let a = 0;
      this.hasDoors = leaves.length > 2 ? (m.gate && m.gate.userData.nombre === 'motor' ? 'motor' : 'todo') : 'puertas';
      this.anim = (dt) => {
        const want = V.open ? 1 : 0;
        if (a === want) return;
        a = want > a ? Math.min(1, a + dt * 1.6) : Math.max(0, a - dt * 1.6);
        const e = a * a * (3 - 2 * a);
        for (const k of leaves) m[k].rotation[m[k].userData.axis] = m[k].userData.open * e;
      };
    }
    return body;
  }
  setPaint(c) {
    const it = this.cur;
    this.dejaPrueba();
    if (it && it.m && it.own) return this.setOwnPaint(c);
    if (!it || !it.m || it.lock) return;
    if (c === 'taxi') { this.view.taxi = !!it.m.o.tx; }
    else { this.view.taxi = false; this.view.paint = c; }
    adminPrefs.setPaint(it.m.id, this.view.taxi ? 'taxi' : this.view.paint);
    this.show(it, false);
    this.marcaOpts();
  }

  // ---------- las opciones del vehículo escogido, debajo del modelo ----------
  // nombre, colores y frecuencia por sector de los de la calle; nombre y color del carro del personaje; los demás solo se ven
  paintOpts() {
    if (!this.$) return;
    const it = this.sel.car, O = this.$.opts, st = this.optsDe === it ? O.scrollTop : 0;
    this.optsDe = it;
    this.$.optin.innerHTML = it ? `<div class="cab">${this.cabHtml(it)}</div>${it.toggle || it.own ? this.autoHtml(it) : ''}${this.manejoHtml(it)}` : '';
    this.marcaOpts();
    O.scrollTop = st;
  }
  // el nombre del vehículo y si sale en el juego
  cabHtml(it) {
    const on = this.isOn(it);
    return `<div class="txt"><b>${esc(it.name)}</b>${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</div>
      ${it.toggle ? `<label class="sale${on ? '' : ' no'}"><span>${on ? 'Sale en la calle' : 'Apagado: no sale'}</span><button class="sw${on ? ' on' : ''}" data-cabsw role="switch" aria-checked="${on}" aria-label="${on ? 'Apagar' : 'Encender'} ${esc(it.name)}"><i></i></button></label>`
        : ''}
      ${this.onProbar && it.tab === 'car' ? `<button class="probar" data-probar aria-label="Probar ${esc(it.name)}">Probar</button>` : ''}
      ${it.toggle ? '' : `<p class="fijo">🔒 ${esc(it.lock || 'Siempre activo')}${it.own ? '' : it.tab === 'car' ? '. Aquí se lo puede ver, probar y ajustarle el manejo.' : '. Aquí solo se lo puede ver.'}</p>`}`;
  }
  // el vehículo que se ve, con lo que tiene puesto en el visor (color, taxi, carga), para salir a manejarlo
  paraProbar(it = this.cur) {
    if (!it || it.tab !== 'car') return null;
    const m = it.m, V = this.view, t = CAR_TYPES[it.type], libre = !!m && !it.lock;
    const taxi = libre && V.taxi && !!m.o.tx, carga = libre && !taxi && V.carga && (m.o.cargas || []).includes(V.carga) ? V.carga : '';
    const con = taxi ? m.id + '_tx' : carga ? m.id + '_' + carga : it.type;
    return { id: it.id, name: it.name, tipo: CAR_TYPES[con] ? con : it.type, color: t && t.own ? V.paint || ownPaint() : libre && !taxi ? V.paint : null };
  }
  probar() {
    const s = this.paraProbar(), V = this.view;
    if (s && this.onProbar) this.onProbar({ ...s, vista: { taxi: V.taxi, paint: V.paint, carga: V.carga } });
  }
  // al volver de la prueba: el mismo vehículo, como se lo dejó en el visor
  vuelve(vista) {
    this.open('car');
    if (!vista || !this.cur) return;
    Object.assign(this.view, vista);
    this.show(this.cur, false);
    this.paintOpts();
  }
  paintCab(it) {
    const c = this.$.optin.querySelector('.cab');
    if (!c || this.optsDe !== it) return;
    const foco = c.contains(document.activeElement);
    c.innerHTML = this.cabHtml(it);
    if (foco) { const b = c.querySelector('[data-cabsw]') || c.querySelector('button'); if (b) b.focus(); }
  }
  autoHtml(it) {
    const id = it.m.id, own = !!it.own, volver = (d, t) => `<button class="lnk" ${d}>${t}</button>`;
    return `<div class="adm-edit auto${own ? ' mio' : ''}" data-edit="${esc(id)}">
      <section class="nom">
        <div class="ttl"><span>Nombre</span>${volver(`data-textreset="nombre:${esc(id)}"`, 'Volver al del juego')}</div>
        <input class="txtin" type="text" maxlength="60" value="${esc(it.name)}" data-text="nombre:${esc(id)}" aria-label="Nombre ${own ? 'de tu carro' : 'del carro'}" autocomplete="off" spellcheck="false" enterkeyhint="done">
      </section>
      ${it.m.o.sinPintar ? '<section><div class="ttl"><span>Color</span></div><p>Sale siempre con su propia pintura.</p></section>' : `<section class="col">
        <div class="ttl"><span>${own ? 'Color' : 'Colores en la calle'}</span>${volver('data-colreset', own ? 'Volver al plateado' : 'Volver a los de fábrica')}</div>
        <p>${own ? 'Toca uno y tu carro queda de ese color en el juego.' : 'Toca uno para verlo. En la calle sale con uno de estos, al azar.'} <b class="cual"></b></p>
        <div class="cols"><span class="chips">${this.chipsHtml(it)}</span>${it.m.o.tx && !own ? '<button class="taxi" data-paint="taxi" aria-label="Ver de taxi">TAXI</button>' : ''}<label class="add" title="Agregar un color">＋<input type="color" value="#2f6fb0" data-coladd aria-label="Agregar un color"></label></div>
        <button class="quitar" data-colrm=""><i></i><span>Quitar este color</span></button>
      </section>`}
      ${own ? '' : `<section class="fre">
        <div class="ttl"><span>Cuánto sale en cada sector</span>${volver(`data-freqreset="${esc(id)}"`, 'Todo normal')}</div>
        ${this.freqRows(id, 4, 'Frecuencia', false)}
      </section>`}
    </div>`;
  }
  // ---------- cómo se maneja (fichas.js): sus parámetros, con el dato real de cada uno al lado ----------
  manejoTxt(k, v) {
    const p = PARAMS.find((q) => q.k === k);
    if (p.op) return (p.op.find(([o]) => o === v) || ['', ''])[1];
    return (+v).toLocaleString('es-EC', { minimumFractionDigits: p.d || 0, maximumFractionDigits: p.d || 0 }) + (p.u ? ' ' + p.u : '');
  }
  manejoHtml(it) {
    const t = CAR_TYPES[it.type];
    if (!t || it.tab !== 'car') return '';
    const c = claveDe(it.type, t), v = valoresDe(c, t), f0 = deFabrica(c, t), real = realDe(c), f = fichaDe(it.type, t), propio = adminPrefs.manejo(c) || {}, hay = Object.keys(propio).length > 0;
    const seg = (s) => s.toLocaleString('es-EC', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' s', cien = ceroA(f, 100), a = cien ? ['0 a 100 km/h', cien] : f.max * 3.6 > 52 ? ['0 a 50 km/h', ceroA(f, 50)] : null;
    const datos = [a && a[1] ? `<b>${a[0]}</b> ${seg(a[1])}${cien && real && real.d[3] ? ` (el de verdad, ${seg(real.d[3])})` : ''}` : '', `<b>Peso total</b> ${Math.round(f.masa).toLocaleString('es-EC')} kg con su carga y su gente`].filter(Boolean).join(' · ');
    const filas = PARAMS.map((p) => {
      const r = realParam(c, p.k), otro = p.k in propio && v[p.k] !== f0[p.k], id = 'mj-' + p.k;
      const nota = [r ? `Real: ${this.manejoTxt(p.k, r.v)}${r.est ? ' (estimado)' : ''}` : '', otro ? `de fábrica: ${this.manejoTxt(p.k, f0[p.k])}` : ''].filter(Boolean).join(' · ');
      return `<div class="mq${otro ? ' otro' : ''}" title="${esc(p.a)}"><label for="${id}">${esc(p.n)}</label>${p.op
        ? `<select id="${id}" data-mk="${p.k}">${p.op.map(([o, n]) => `<option value="${o}"${o === v[p.k] ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>`
        : `<input id="${id}" type="range" min="${p.min}" max="${p.max}" step="${p.s}" value="${v[p.k]}" data-mk="${p.k}"><output>${this.manejoTxt(p.k, v[p.k])}</output>`}
        <small>${esc(nota)}</small>${otro ? `<button class="lnk" data-manreset="${p.k}" aria-label="Restablecer ${esc(p.n)}">Restablecer</button>` : ''}</div>`;
    }).join('');
    return `<div class="adm-edit man" data-man="${esc(c)}"><section>
      <div class="ttl"><span>Cómo se maneja</span><button class="lnk" data-manreset=""${hay ? '' : ' hidden'}>Restablecer todo</button></div>
      <p>${real ? `Sale de la ficha real: ${esc(real.d[0])}.` : 'Todavía sin ficha propia: usa la de su clase.'} Cámbialo y toca Probar para sentirlo.</p>
      <p class="datos">${datos}</p>
      <div class="mqs">${filas}</div>
      <details${this.ayudaMan ? ' open' : ''}><summary>Qué hace cada uno</summary><ul>${PARAMS.map((p) => `<li><b>${esc(p.n)}:</b> ${esc(p.a)}</li>`).join('')}</ul></details>
    </section></div>`;
  }
  paintManejo(k) { // se repinta solo esta parte, y el foco se queda donde estaba
    const E = this.$ && this.$.optin.querySelector('.adm-edit.man');
    if (!E || !this.sel.car) return;
    const d = E.querySelector('details'); this.ayudaMan = !!(d && d.open);
    E.outerHTML = this.manejoHtml(this.sel.car);
    const n = k && this.$.optin.querySelector(`[data-mk="${k}"]`);
    if (n) n.focus({ preventScroll: true });
  }
  setManejo(k, v) {
    const it = this.sel.car, t = it && CAR_TYPES[it.type];
    if (!t) return;
    const c = claveDe(it.type, t), n = limpiaManejo(k, v);
    if (n === null) return this.paintManejo(k);
    const ok = adminPrefs.setManejo(c, k, n === deFabrica(c, t)[k] ? null : n);
    this.msg = ok ? '' : 'Este navegador no deja guardar: vale hasta que cierres el juego.';
    this.paintManejo(k); this.paintFoot(); this.paintMsg(true);
  }
  restableceManejo(k) {
    const it = this.sel.car, t = it && CAR_TYPES[it.type];
    if (!t) return;
    const ok = adminPrefs.setManejo(claveDe(it.type, t), k, null);
    this.msg = ok ? (k ? '' : `${it.name}: volvió a su manejo de fábrica.`) : 'Este navegador no deja guardar: vale hasta que cierres el juego.';
    this.paintManejo(k); this.paintFoot(); this.paintMsg(true);
  }
  chipsHtml(it) { return colsOf(it).map((c) => { const n = esc(nombreColor(it.m.id, c) || c); return `<span class="chip"><button data-paint="${c}" style="background:${c}" title="${n}" aria-label="${it.own ? 'Ponerle' : 'Ver en'} ${n}"></button></span>`; }).join(''); }
  // la paleta cambió: se repinta sola, sin tocar el selector de color (puede seguir abierto)
  paintColores() {
    const c = this.$ && this.$.optin.querySelector('.chips');
    if (c && this.cur) c.innerHTML = this.chipsHtml(this.cur);
    this.marcaOpts();
  }
  // marca el color que se ve, el que se puede quitar, y qué «volver» hace falta
  marcaOpts() {
    const E = this.$ && this.$.optin.querySelector('.adm-edit.auto'), it = this.sel.car;
    if (!E || !it) return;
    const V = this.view, id = it.m.id, q = (s) => E.querySelector(s), ver = V.taxi ? 'taxi' : V.paint;
    for (const b of E.querySelectorAll('[data-paint]')) {
      const on = b.dataset.paint === ver;
      (b.closest('.chip') || b).classList.toggle('on', on); b.setAttribute('aria-pressed', on);
    }
    q('[data-textreset]').hidden = !adminPrefs.text('nombre:' + id);
    const f = q('[data-freqreset]'); if (f) f.hidden = !adminPrefs.hasFreq(id);
    if (it.m.o.sinPintar) return;
    const x = q('.quitar'), cols = colsOf(it), hay = !V.taxi && cols.includes(V.paint) && cols.length > 1;
    x.disabled = !hay; x.dataset.colrm = hay ? V.paint : ''; x.firstElementChild.style.background = V.taxi ? TAXI : V.paint;
    q('.cual').textContent = V.taxi ? '' : nombreColor(id, V.paint);
    q('[data-colreset]').hidden = !adminPrefs.colors(id) && !(it.own && adminPrefs.pick(id));
  }
  // el selector de color abierto pinta el modelo sin guardar; al escoger (o al tocar otra cosa) vuelve lo que había
  verPrueba(c) {
    const V = this.view;
    if (!this.cur || !this.cur.m || !/^#[0-9a-f]{6}$/i.test(c)) return;
    this.antes = this.antes || { paint: V.paint, taxi: V.taxi };
    V.paint = c.toLowerCase(); V.taxi = false;
    this.show(this.cur, false);
  }
  dejaPrueba() {
    this.prueba = null;
    if (this.antes) Object.assign(this.view, this.antes);
    this.antes = null;
  }
  setOwnPaint(c) {
    const it = this.cur;
    if (!it || !/^#[0-9a-f]{6}$/i.test(c)) return;
    const ok = adminPrefs.setPick(it.m.id, c);
    this.msg = ok ? '' : 'Este navegador no deja guardar: vale hasta que cierres el juego.';
    this.view.taxi = false; this.view.paint = c.toLowerCase();
    this.show(it, false);
    this.marcaOpts(); this.paintFoot(); this.paintMsg(true);
  }
  // los ocho sectores con su deslizador; fid: de quién es la frecuencia (un carro, 'ped:<tipo>' o 'ped:*')
  freqRows(fid, max, what, volver = true) {
    const rows = SECTORES.map(([k, name]) => {
      const v = adminPrefs.freq(fid, k);
      return `<label class="fq"><span>${esc(name)}</span><input type="range" min="0" max="${max}" step="0.25" value="${v}" data-fid="${esc(fid)}" data-freq="${k}" aria-label="${what} en ${esc(name)}"><output>${freqLabel(v)}</output></label>`;
    }).join('');
    return `<div class="fqs">${rows}</div>${volver && adminPrefs.hasFreq(fid) ? `<button class="lnk" data-freqreset="${esc(fid)}">Todo normal</button>` : ''}`;
  }
  // cuánto sale este tipo de persona en cada sector
  pedEditHtml(it) {
    return `<div class="adm-edit" data-edit="${esc(it.id)}">
      <div class="ttl">Dónde camina <small>×1 es lo normal; «Nunca» no sale en ese sector</small></div>
      ${this.freqRows('ped:' + it.kind, 4, 'Frecuencia')}
    </div>`;
  }
  // cuánta gente camina en cada sector (al empezar la sección de los peatones)
  crowdHtml() {
    return `<div class="adm-crowd"><div class="adm-group">Peatones por sector</div>
      <div class="adm-edit solo"><div class="ttl">Cuánta gente camina <small>×1 es lo normal; «Nunca»: nadie camina por la calle en ese sector</small></div>
      ${this.freqRows('ped:*', 3, 'Cantidad de gente')}</div></div>`;
  }
  // la descripción que se abre al tocar el aviso del lugar
  placeEditHtml(it) {
    const k = 'desc:' + it.place.key;
    return `<div class="adm-edit" data-edit="${esc(it.id)}">
      <div class="ttl">Descripción <small>se abre al tocar el nombre del lugar en el aviso; vacía, vuelve la del juego</small></div>
      <textarea class="txtin" rows="4" maxlength="600" data-text="${esc(k)}" aria-label="Descripción de ${esc(it.name)}">${esc(it.sub || '')}</textarea>
      ${it.edited ? `<button class="lnk" data-textreset="${esc(k)}">Volver a la descripción del juego</button>` : ''}
    </div>`;
  }
  // guarda un nombre o una descripción; el: el cuadro donde se escribe (se actualiza la fila sin repintar la lista)
  setText(k, v, el = null) {
    const ok = adminPrefs.setText(k, v);
    this.refreshTexts();
    this.msg = ok ? '' : 'Este navegador no deja guardar: vale hasta que cierres el juego.';
    const it = this.cur;
    this.paintMsg(true); this.paintFoot();
    if (it && it.tab === 'car') {
      // el nombre de un vehículo: en su fila de la lista y sobre las opciones, mientras se escribe
      for (const f of this.$.list.querySelectorAll('.adm-row[data-id]')) if (f.dataset.id === it.id) f.querySelector('.txt b').textContent = it.name;
      const b = this.$.optin.querySelector('.cab .txt b');
      if (b) b.textContent = it.name;
      this.$.chip.textContent = it.name;
      this.marcaOpts();
    } else if (el) {
      const row = el.closest('.adm-edit') && el.closest('.adm-edit').previousElementSibling;
      if (row && it) {
        const b = row.querySelector('.txt b'), sm = row.querySelector('.txt small');
        if (b) b.textContent = it.name;
        if (sm && it.place) sm.textContent = it.sub;
      }
      if (it && it.place) this.paintInfo();
    } else this.paintInfo();
  }
  setColors(list) {
    const it = this.cur;
    if (!it || !it.m || it.m.o.sinPintar) return;
    this.dejaPrueba();
    adminPrefs.setColors(it.m.id, list);
    if (it.own) {
      // sin lista: vuelve también al plateado; si se quitó el color que tenía, se le pone otro de la paleta
      if (!list) adminPrefs.setPick(it.m.id, null);
      const cols = ownColors();
      if (list && !cols.includes(ownPaint())) { this.setOwnPaint(cols[cols.length - 1]); this.paintColores(); return; }
      this.view.taxi = false; this.view.paint = ownPaint(); this.show(it, false); this.paintColores(); this.paintFoot();
      return;
    }
    const cols = carColors(it.m.id);
    if (!this.view.taxi && !cols.includes(this.view.paint)) this.setPaint(cols[cols.length - 1]);
    this.paintColores();
    this.paintFoot();
  }
  addColor(c) {
    const it = this.cur;
    if (!it || !it.m || it.m.o.sinPintar || !/^#[0-9a-f]{6}$/i.test(c)) return;
    c = c.toLowerCase();
    // con el selector todavía abierto se puede cambiar de idea: el color de recién se cambia por este, no se amontonan
    const todos = colsOf(it), cols = todos.filter((q) => q !== this.nuevo);
    if (!cols.includes(c)) { this.nuevo = c; this.setColors([...cols, c]); }
    else if (cols.length < todos.length) { this.nuevo = null; this.setColors(cols); }
    this.setPaint(c);
  }
  removeColor(c) {
    const it = this.cur;
    if (!it || !it.m) return;
    const cols = colsOf(it);
    if (cols.length <= 1) { this.msg = 'Tiene que quedar al menos un color.'; this.paintMsg(true); return; }
    this.nuevo = null;
    this.setColors(cols.filter((q) => q !== c));
  }
  async copySettings() {
    const json = adminPrefs.export();
    let ok = false;
    try { await navigator.clipboard.writeText(json); ok = true; } catch { /* sin portapapeles */ }
    if (!ok) {
      // sin permiso para el portapapeles: se muestra para copiarlo a mano
      const t = document.createElement('textarea');
      t.value = json; t.readOnly = true; t.className = 'adm-json';
      this.$.msg.textContent = '';
      this.$.msg.appendChild(t);
      t.select();
      try { ok = document.execCommand('copy'); } catch { /* nada */ }
      if (ok) { this.msg = 'Ajustes copiados.'; this.paintMsg(); }
      return;
    }
    this.msg = 'Ajustes copiados: sirven de respaldo.';
    this.paintMsg();
  }

  // ---------- personas ----------
  buildPerson(it) {
    const V = this.view;
    if (it.kind) {
      // la gente de la calle va en instancias: se encuadra a la medida de una persona de pie
      const H = 1.8 * 1.45; // del tamaño que se ven desde arriba en el juego
      this.personBox = new THREE.Box3(new THREE.Vector3(-0.7, 0, -0.7), new THREE.Vector3(0.7, H * 1.02, 0.7));
      let s = V.seed * 9301 + it.kind.length * 49297;
      const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
      const crowd = (this.crowd = new Crowd(this.holder, 1, false));
      const h = crowd.add(randomLook(rnd, { kind: it.kind }));
      const p = { phase: 0, swing: 0, bob: 0 };
      this.anim = (dt) => {
        const sp = anda(V, 1.4);
        if (sp) stepWalk(p, sp, dt); else { p.swing = 0; p.bob = 0; }
        ponPose(h, V);
        crowd.pose(h, 0, 0, 0, 0, p.swing, p.bob);
        crowd.flush(dt);
      };
      this.anim(0);
      // la multitud ya está en el visor; un grupo vacío hace de modelo para el encuadre
      const g = new THREE.Group();
      return g;
    }
    let g;
    if (it.cafiva) {
      // el modelo se baja la primera vez; el encuadre ya queda a su medida
      const H = 1.86 * 0.98 * 1.45, caja = new THREE.Group();
      this.personBox = new THREE.Box3(new THREE.Vector3(-0.7, 0, -0.7), new THREE.Vector3(0.7, H * 1.04, 0.7));
      let b = null, t = 0;
      this.anim = (dt) => {
        if (!b) { const d = it.cafiva.carga(); if (!d) return; b = makeBaby(d); b.scale.setScalar(0.98 * 1.45); caja.add(b); }
        t = (t + dt) % 21;
        b.userData.gesto = V.pose; const v = anda(V, 1.9, 3.6);
        b.userData.posa(dt, v || V.pose ? { v } : { act: t < 5 ? 'saluda' : t < 11 ? null : t < 16 ? 'talk' : 'phone', v: 0 });
      };
      this.anim(0);
      return caja;
    }
    if (it.p3d) {
      // el mismo cuerpo de la calle, sobre una figura de la multitud; la mujer, con su hijo de la mano
      const c = PEATONES3D[it.p3d], K = gente.k / LOW, H = 1.8 * K, w = c.par ? 0.75 * K : 0.5 * K, caja = new THREE.Group();
      this.personBox = new THREE.Box3(new THREE.Vector3(-0.5 * K, 0, -w), new THREE.Vector3(0.5 * K, H, w));
      const crowd = (this.crowd = new Crowd(this.holder, 2, false)), p3d = (this.p3d = new Peatones3D(this.holder, { cap: 2 })), p = { pos: { x: 0, z: c.par ? -0.33 * K : 0 }, heading: 0, phase: 0, swing: 0, bob: 0 };
      let h = null;
      const plano = { pisoY: (x, z) => -heightAt(x, z) };
      this.anim = (dt) => {
        if (!h) {
          if (c.par) { const par = p3d.formaPareja(crowd); if (!par) return; h = par.h; p.nino = par.nino; }
          else { const q = crowd.add(Object.assign(randomLook(Math.random, { kind: c.kind }), { dressed: true })); if (!p3d.viste(q, it.p3d)) { crowd.remove(q); return; } h = q; }
        }
        const sp = anda(V, 1.2);
        if (sp) stepWalk(p, sp, dt); else { p.swing = 0; p.bob = 0; }
        ponPose(h, V); if (p.nino) ponPose(p.nino.h || p.nino, V);
        crowd.pose(h, p.pos.x, 0, p.pos.z, 0, p.swing, p.bob);
        if (p.nino) p3d.ponNino(p, crowd, plano);
        crowd.flush(dt); p3d.emite();
      };
      this.anim(0);
      return caja;
    }
    if (it.mil) {
      // el mismo de las cárceles, el Malecón y las patrullas, a tamaño real
      const caja = new THREE.Group(), s = new Soldado3D(0, 0, 0, 0), banca = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.9), new THREE.MeshLambertMaterial({ color: '#8a8f94' }));
      banca.position.set(-0.03, 0.22, 0); caja.add(s, banca); this.own.push(banca.geometry, banca.material);
      this.personBox = new THREE.Box3(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1.8, 0.5));
      this.anim = () => { s.pose = V.mil || 'guardia'; banca.visible = s.pose === 'sentado'; };
      this.anim(0);
      return caja;
    }
    if (it.umo) {
      // el mismo de su cuartel y de los cordones, a tamaño real
      const caja = new THREE.Group(), s = new Umo3D(0, 0, 0, 0); caja.add(s);
      this.personBox = new THREE.Box3(new THREE.Vector3(-0.5, 0, -0.55), new THREE.Vector3(0.7, 1.85, 0.55));
      this.anim = (dt) => { const a = V.umo === 'anda'; s.pose = a ? 'guardia' : V.umo || 'guardia'; s.anda = a ? 1 : 0; if (a) s.fase += dt * 1.3 * PASO; };
      this.anim(0);
      return caja;
    }
    if (it.pelado) {
      // el mismo cuerpo que en la misión, sobre una figura de la multitud: conversa y, cada tanto, muestra cómo pelea
      const s = 1.03 * 1.45, H = 1.86 * s, caja = new THREE.Group();
      this.personBox = new THREE.Box3(new THREE.Vector3(-0.7, 0, -0.7), new THREE.Vector3(0.7, H * 1.04, 0.7));
      const crowd = (this.crowd = new Crowd(this.holder, 1, false)), h = crowd.add(Object.assign(randomLook(Math.random, { kind: 'man', shirt: '#17171b', pants: '#1b1b20', hair: '#15100d' }), { scale: s, wide: 1, acc: null, beard: false, dressed: true }));
      const p = { phase: 0 }, lay = (h.fx = new FightLayer()), GOLPES = ['punchR', 'punchL', 'kickLow', 'hitHigh', 'guard', 'fall', 'getUp'];
      let t = 0, k = -1;
      this.anim = (dt) => {
        if (!h.m3) { const d = it.pelado(); if (d) h.m3 = cuerpoPelado(d, caja); }
        t = (t + dt) % 22;
        const sp = anda(V, 1.4);
        if (sp) stepWalk(p, sp, dt); else { p.swing = 0; p.bob = 0; }
        ponPose(h, V);
        const n = sp || V.pose || t < 8 ? -1 : Math.min(GOLPES.length, Math.floor((t - 8) / 1.8)); // 0: se pone en guardia
        if (n !== k) { k = n; if (n < 0) lay.stop(); else lay.play(n ? GOLPES[n - 1] : 'ready', { fade: 0.15 }); }
        else if (n >= 0 && lay.done && lay.name !== 'fall') lay.play('ready', { fade: 0.2 });
        lay.update(dt);
        h.act = V.pose ? 'rest' : 'talk';
        crowd.pose(h, 0, 0, 0, 0, p.swing, p.bob);
        crowd.flush(dt);
      };
      this.anim(0);
      return caja;
    }
    if (it.jj) {
      const H = 1.86 * it.jj.alto * 1.45, caja = new THREE.Group();
      this.personBox = new THREE.Box3(new THREE.Vector3(-0.7, 0, -0.7), new THREE.Vector3(0.7, H * 1.04, 0.7));
      let j = null, t = 0;
      this.anim = (dt) => {
        if (!j) { const d = it.jj.carga(); if (!d) return; j = it.jj.make(d); j.scale.setScalar(it.jj.alto * 1.45); caja.add(j); }
        t = (t + dt) % 20;
        j.userData.gesto = V.pose; const v = anda(V, 2.2, 4);
        j.userData.posa(dt, v || V.pose ? { v } : { act: t < 5 ? 'brazo' : t < 9 ? null : t < 15 ? 'habla' : 'reloj', v: 0 });
      };
      this.anim(0);
      return caja;
    }
    if (it.hero) {
      g = makeHero();
      this.personBox = new THREE.Box3(new THREE.Vector3(-0.7, 0, -0.7), new THREE.Vector3(0.7, 1.84 * g.scale.x, 0.7)); // de pie, aunque se lo abra agachado
      const rt = nuevoRato(4, [2.5, 4], 0), solo = () => true; // sin escoger nada, va haciendo sus movimientos
      this.anim = (dt) => { const r = rato(rt, g.userData, !V.pose && !V.walk, solo, dt); g.userData.gesto = V.pose || r; animateHero(g, anda(V, 1.5, 6), dt); };
    } else if (it.officer) {
      g = makeOfficer();
      this.anim = (dt) => animatePerson(g, V.walk ? 1.5 : 0, dt);
    } else {
      g = makePerson(Math.random, it.npc ? { ...it.npc, hail: it.llama, scale: 1.06 } : { hail: true, scale: 1.08 });
      let t = 0;
      this.anim = (dt) => { t += dt; animatePerson(g, V.walk ? 1.5 : 0, dt); if (g.userData.arm) g.userData.arm.rotation.x = Math.sin(t * 5) * 0.35; };
    }
    this.anim(0.016);
    return g;
  }

  // ---------- edificios ----------
  buildBuilding(it) {
    if (it.placed) {
      // los fijos ya están en la ciudad: una copia que comparte su geometría
      const o = it.placed.obj.clone(true);
      o.position.set(0, 0, 0);
      o.visible = true;
      return o;
    }
    if (it.site) {
      const s = it.site, lm = this.getLandmarks();
      const copy = { ...s, obj: null, anim: null };
      // se arma en un cajón aparte: lo que la pieza agregaría a la ciudad (paredes sólidas, cosas sueltas en la
      // escena, animaciones) se queda en el visor y el juego sigue igual que antes
      const o = this.sandbox(() => s.make(copy));
      if (!o) return null;
      this.siteObj = o;
      if (copy.anim) { let time = 0; this.anim = (dt) => { time += dt; try { copy.anim(dt, time); } catch { this.anim = null; } }; }
      return o;
    }
    if (it.hook) {
      const H = it.hook, job = this.hookJob, w = this.world, [i, j] = H.chunk;
      this.$.loading.classList.remove('hidden');
      w.region(i, j).promise.then((reg) => {
        if (job !== this.hookJob || !this.isOpen) return;
        const hk = this.hooks.get(H.id), d = reg[i + '_' + j];
        const b = hk && d && d.buildings && d.buildings.find((q) => q.n && hk.re.test(q.n));
        if (!b) throw new Error('sin datos');
        const fn = hk.fn;
        let cx = 0, cz = 0; const n = b.p.length / 2;
        for (let k = 0; k < b.p.length; k += 2) { cx += b.p[k]; cz += b.p[k + 1]; }
        const g = this.sandbox(() => { const g2 = new THREE.Group(); fn(b, g2, { cx: cx / n, cz: cz / n }); return g2; });
        this.siteObj = g;
        this.$.loading.classList.add('hidden');
        this.place(g, true);
      }).catch((e) => {
        if (job !== this.hookJob) return;
        console.error(e);
        this.$.loading.classList.add('hidden');
        this.msg = 'No se pudo bajar este edificio.'; this.paintMsg();
      });
      return null;
    }
    return null;
  }

  // arma algo de la ciudad solo para el visor: lo que agregaría al juego (paredes sólidas, cosas sueltas en la
  // escena, animaciones) se queda en el visor, y el juego sigue igual que antes
  sandbox(make) {
    const lm = this.getLandmarks(), w = this.world, sc = lm.scene, extra = new THREE.Group();
    const anims = lm.north.sites.map((q) => q.anim), nA = lm.anim ? lm.anim.length : 0;
    w.addSeg = () => {};
    sc.add = (...a) => extra.add(...a);
    let o;
    try { o = make(); } finally {
      delete w.addSeg; delete sc.add;
      lm.north.sites.forEach((q, k) => { q.anim = anims[k]; });
      if (lm.anim) lm.anim.length = nA;
    }
    if (o && extra.children.length) o.add(...extra.children);
    return o;
  }

  // para las pruebas: n sorteos del tráfico y de la gente, como los hace el juego
  // para las pruebas: qué modelos y personas sortea el juego (en x, z: con la frecuencia de ese sector)
  sample(n = 2000, x = null, z = null) {
    const cars = new Set(), kinds = new Set(), count = {};
    for (let i = 0; i < n; i++) {
      const id = CAR_TYPES[randomModelType(0.3, Math.random, x, z)].model.id;
      cars.add(id); count[id] = (count[id] || 0) + 1;
      kinds.add(randomLook(Math.random, { kid: Math.random() < 0.3 }).kind);
    }
    // la gente que sale a caminar en ese lugar, por tipo (como en traffic.js)
    const people = {}, sector = x == null || z == null ? null : sectorOf(x, z);
    for (let i = 0; i < n; i++) { const k = randomLook(Math.random, { sector }).kind; people[k] = (people[k] || 0) + 1; }
    return { cars: [...cars], kinds: [...kinds], count, people };
  }
  // para las pruebas: los colores con que sale un modelo en la calle
  sampleColors(id, n = 400) { const s = new Set(); for (let i = 0; i < n; i++) s.add(pickPaint(Math.random, id)); return [...s]; }

  tool(k) {
    const V = this.view, it = this.cur;
    if (k === 'detail') { V.detail = !V.detail; this.show(it, false); }
    else if (k === 'walk') { V.walk = !V.walk; V.pose = null; this.paintInfo(); }
    else if (k === 'carga') { const c = ['', ...it.m.o.cargas]; V.carga = c[(c.indexOf(V.carga || '') + 1) % c.length]; this.show(it, false); }
    else if (k === 'open') { V.open = !V.open; this.paintInfo(); }
    else if (k === 'again') { V.seed++; this.show(it, false); }
    else if (k === 'spin') { this.giraSolo = this.controls.autoRotate = !this.controls.autoRotate; this.paintInfo(); }
    else if (k === 'fit') this.fit();
    else if (k.startsWith('mil:')) { V.mil = k.slice(4); this.paintInfo(); }
    else if (k.startsWith('umo:')) { V.umo = k.slice(4); this.paintInfo(); }
  }

  tick(dt) {
    this.pruebaT = Math.max(0, (this.pruebaT || 0) - dt);
    if (this.prueba && !this.pruebaT) { const c = this.prueba; this.prueba = null; this.pruebaT = 0.12; this.verPrueba(c); }
    if (this.anim) this.anim(dt);
    if (this.militares) this.militares.emite(dt);
    if (this.umos) this.umos.emite(dt);
    // llegó el carro detallado que se estaba bajando
    if (this.waitVitrina && this.waitVitrina()) this.waitVitrina = null;
    if (this.waitFull && this.waitFull()) { this.waitFull = null; this.show(this.cur, false); }
    if (this.waitCarga && cargasFor(this.waitCarga)) { this.waitCarga = null; this.show(this.cur, false); }
    if (this.waitDetail && detailFor(this.waitDetail, true)) { this.waitDetail = null; this.show(this.cur, false); }
    // el índice de los detallados llegó después de abrir: se ofrece el botón
    if (!this.idxSeen && loadIndex()) { this.idxSeen = true; if (this.cur && this.deCerca(this.cur)) this.show(this.cur, false); }
  }
}

// 'cartel-sauces-3' → 'Cartel sauces 3'
// reglas del juego que se prenden y apagan aquí (las claves van en adminPrefs junto con los modelos apagados)
const RULES = [
  ['juego:persecucion', '🚓', 'Persecución de policías y militares', 'Apagada: nadie te persigue ni sube la alerta, aunque choques un patrullero o te pases un retén', 'a'],
  ['juego:dano', '💥', 'Daño de los vehículos', 'Apagado: los choques no abollan, no rompen luces ni dejan carros sin motor o quemándose', 'o'],
  ['juego:lluvia', '🌧️', 'Lluvia', 'Apagada: no llueve nunca y las calles se secan; las nubes siguen', 'a'],
  ['juego:diaynoche', '🌗', 'Día y noche', 'Apagado: siempre es de día; el reloj se queda quieto y, si era de noche, pasa a las 11:00', 'o'],
];

function pretty(k) {
  const s = String(k).replace(/[-_]+/g, ' ').replace(/([a-z])(\d)/g, '$1 $2').trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}
