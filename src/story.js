// Historia del primer capítulo, «La vacuna»: cinco misiones en cadena durante el estado de excepción,
// de Sauces 9 a la Alborada, Kennedy Norte, La Bahía, una UPC del centro y de vuelta a Sauces 9.
// Personajes, nombres y negocios son inventados para el juego. El protagonista es el hombre de la portada;
// nadie lo llama por su nombre (en los diálogos aparece como «Tú», con su retrato enmarcado: framed).
//
// Cada misión: id, título, dónde empieza (start: un lugar de PLACES), si hace falta llegar en carro (car),
// la escena de entrada (intro), los pasos (steps), la escena de salida (outro) y el pago (pay).
// Con auto: true empieza sola apenas termina la anterior, sin marca en el mapa.
// postal: la postal de Guayaquil que va de fondo en sus escenas (src/postales.js); sin postal, rota entre todas.
// Las líneas son [quién, texto]; 'narra' es el narrador (sin retrato).
//
// Pasos:
//  · car: súbete a un carro.
//  · goto: llega a un lugar en carro y detente (con limit, una cuenta regresiva; soft: no falla, solo pierde el bono).
//  · deliver: lleva a quien subió (who) hasta un lugar y detente; si el carro queda destrozado, falla.
//  · follow: sigue a la camioneta gris sin acercarte ni alejarte demasiado durante time segundos.
//  · chase: la camioneta escapa; mantente a menos de near metros hasta sumar need segundos.
//  · talk: una escena en medio de la misión.
//
// chat: el mensaje con el que te ofrecen la misión en el teléfono (phone.js, app de mensajería QuéFue).
//  from: quién escribe; msgs: sus mensajes; yes / no: tus dos respuestas (con yes aceptas la misión);
//  ok: lo que te contestan al aceptar (después mandan la ubicación del lugar donde empieza);
//  wait: lo que te contestan si dices que ahorita no; later: tu respuesta para aceptar después de decir que no.
//  En una misión automática (auto) el chat es solo un aviso: no se responde.

// img: el retrato de los diálogos; foto: el recorte cuadrado de la cara para los círculos pequeños (pipeline/fotos-perfil.py)
export const CHARACTERS = {
  tu: { name: 'Tú', role: 'Vecino de Sauces 9', img: 'personajes/tu.webp', framed: true },
  // la señora Chelita se llamaba Aracely: su clave se queda igual para que sirvan las partidas y lo guardado en Admin
  aracely: {
    name: 'Señora Chelita', role: 'Dueña de Víveres Chelita, en Sauces 9', img: 'personajes/chelita.webp', framed: true, foto: 'personajes/foto-chelita.webp',
    look: { skin: '#b9825c', hair: 'curly', hairC: '#2a1c16', shirt: '#efe0cf', wear: 'floral', mood: 'worried', earrings: true, wrinkles: true },
    npc: { shirt: '#efe0cf', pants: '#3d405b', hair: '#2a1c16', skin: '#b9825c' },
  },
  charo: {
    name: 'Doña Charo', role: 'Hermana de la Señora Chelita, en la Alborada',
    look: { skin: '#a8714c', hair: 'curly', hairC: '#3a2418', shirt: '#3aa38f', wear: 'floral', mood: 'worried', wrinkles: true, bgTop: '#2b1a5c', bgBottom: '#e0526b' },
    npc: { shirt: '#3aa38f', pants: '#3aa38f', hair: '#3a2418', skin: '#a8714c' },
  },
  kleber: {
    name: 'Kléber', role: 'Motorizado de entregas, sobrino de la Señora Chelita',
    look: { skin: '#9b6a45', hair: 'none', hairC: '#1b1b1b', hat: 'cap', hatC: '#1f6fb3', shirt: '#2b2d42', wear: 'vest', mood: 'grin', bgTop: '#1d2a6b', bgBottom: '#f08a4b' },
    npc: { shirt: '#f2b705', pants: '#2b2d42', hair: '#1f6fb3', skin: '#9b6a45' },
  },
  lalo: {
    name: 'Don Lalo', role: 'Comerciante de la Bahía',
    look: { skin: '#8a5a3a', hair: 'short', hairC: '#2a2320', hat: 'straw', shirt: '#4fa8de', wear: 'stripes', mustache: '#2a2320', mood: 'serious', wrinkles: true, bgTop: '#3b1556', bgBottom: '#f2a541' },
    npc: { shirt: '#4fa8de', pants: '#5c4b3a', hair: '#e9d7a0', skin: '#8a5a3a' },
  },
  karina: {
    name: 'Karina', role: 'Reportera de La Voz del Estero (1220 AM)',
    look: { skin: '#b97f58', hair: 'long', hairC: '#24150f', shirt: '#e9e4d8', wear: 'press', earrings: true, mood: 'smile', bgTop: '#4a1460', bgBottom: '#ff8c5a' },
    npc: { shirt: '#2d3e50', pants: '#1f4e79', hair: '#24150f', skin: '#b97f58' },
  },
  vera: {
    name: 'Sargento Vera', role: 'Policía de la UPC',
    look: { skin: '#a06a46', hair: 'none', hairC: '#1b1b1b', hat: 'police', hatC: '#55603a', shirt: '#55603a', wear: 'uniform', mood: 'serious', bgTop: '#14203c', bgBottom: '#c2456b' },
    npc: { shirt: '#55603a', pants: '#3f4a2c', hair: '#3f4a2c', skin: '#a06a46' },
  },
  // JJ: su retrato es la ilustración que mandó Oswaldo (con marco de metal, como el tuyo)
  jj: {
    name: 'JJ', role: 'Te escribe desde la ESPOL', img: 'personajes/jj.webp', framed: true, foto: 'personajes/foto-jj.webp',
    npc: { shirt: '#a8742f', pants: '#2b2d42', hair: '#1b1410', skin: '#b07a52' },
  },
  // las Cafivas (misión «Las Cafivas»): sus retratos son recortes de las ilustraciones de Oswaldo. En la calle se
  // dibujan con la multitud (cafivas.js), no con el muñeco de npc
  baby: { name: 'Cafiva Baby', role: 'Te escribe desde SA', img: 'personajes/cafiva-baby.webp', framed: true, foto: 'personajes/foto-baby.webp', npc: { shirt: '#141416', pants: '#141416', hair: '#1c1310', skin: '#d9a27c' } },
  queen: { name: 'Cafiva Queen', role: 'De farra en SA', img: 'personajes/cafiva-queen.webp', framed: true, npc: { shirt: '#1f5fbf', pants: '#17181c', hair: '#1c1310', skin: '#d9a27c' } },
  diva: { name: 'Cafiva Diva', role: 'De farra en SA', img: 'personajes/cafiva-diva.webp', framed: true, npc: { shirt: '#2350c0', pants: '#2350c0', hair: '#1c1310', skin: '#d9a27c' } },
  sweet: { name: 'Cafiva Sweet', role: 'De farra en SA', img: 'personajes/cafiva-sweet.webp', framed: true, npc: { shirt: '#c4152b', pants: '#c4152b', hair: '#1c1310', skin: '#d9a27c' } },
};

// Lugares de la historia: un punto ancla; el juego busca la vereda más cercana (jobspots.json).
//  near: cerca de otro lugar (entre min y max metros); post: el puesto policial más cercano a la Bahía, a más de min metros.
export const PLACES = {
  aracely: { home: true, min: 22, max: 70, who: 'aracely', label: 'Víveres Chelita' },
  charo: { at: [-1846, -5394], who: 'charo', label: 'Casa de Doña Charo' },
  kleber: { at: [-1891, -3731], who: 'kleber', label: 'Kléber' },
  lalo: { at: [130, 760], who: 'lalo', label: 'Puesto de Don Lalo' },
  karina: { near: 'lalo', min: 22, max: 60, who: 'karina', label: 'Karina' },
  upc: { post: true, from: [130, 760], min: 650, who: 'vera', label: 'UPC' },
  // spot: un punto exacto [x, z, h] (h: hacia dónde queda la vereda), sacado de las calles de OSM
  // · el paradero del Rectorado (-2.14858, -79.96443, que dio Oswaldo; en OSM la parada con banca y caseta está a 2 m):
  //   en la isla entre la bahía de buses que corre junto a la Av. Principal de la ESPOL y la entrada al campus,
  //   mirando hacia la bahía
  rectorado: { spot: [-9000.4, -4768.4, -0.953], who: 'jj', label: 'Paradero del Rectorado de la ESPOL', street: 'Av. Principal de la ESPOL' },
  // · la vía de llegada frente a la terminal de pasajeros (Callejón 2A en OSM)
  aeropuerto: { spot: [-146.5, -4797.5, 2.09], label: 'Aeropuerto José Joaquín de Olmedo', street: 'Terminal de pasajeros' },
  // · SA, en la vereda del edificio Del Portal (samborondón), junto al carril que baja hacia el sur.
  //   troupe: quienes esperan ahí los dibuja cafivas.js
  sa: { spot: [2031.2, -5768.6, 3.14], who: 'baby', troupe: true, label: 'SA, edificio Del Portal', street: 'Vía a Samborondón' },
  // · a dónde llevas a las Cafivas. Para cambiar el destino basta esta línea: afuera de la garita de la etapa Bolonia
  cafivas_casa: { spot: [-5451, -15592, 1.57], label: 'La Rioja, etapa Bolonia', street: 'afuera de la garita de Bolonia' },
};

// Encargos sueltos: no son parte del capítulo. Te escriben al teléfono un rato después de empezar a jugar
// (offerAfter segundos), los puedes hacer cuando quieras y se hacen una sola vez. Un paso con limit y sin
// soft falla al acabarse el tiempo (late: el porqué) y quien te lo pidió te espera donde mismo para reintentar.
// La ruta del Rectorado de la ESPOL a la terminal es de unos 12,1 km (Av. Principal de la ESPOL, viaducto
// Flavio Alfaro, Juan Tanca Marengo, Joaquín Orrantia y Av. de las Américas).
export const ENCARGOS = [
  {
    id: 'jj', side: true, offerAfter: 60, postal: 'mono', title: 'Vuelo a Quito', start: 'rectorado', car: true, who: ['jj'], pay: 30,
    chat: {
      from: 'jj',
      msgs: ['¿Puedes venir ahorita al rectorado de la ESPOL? Urgente'],
      yes: 'Voy',
    },
    intro: [
      ['jj', 'Te demoraste. Vamos rápido al aeropuerto, tengo un vuelo a Quito y no puedo perderlo.'],
      ['tu', 'Pero me hubieras dicho eso y le metía más el pie.'],
    ],
    steps: [
      { type: 'deliver', to: 'aeropuerto', limit: 600, late: 'Se acabó el tiempo y JJ perdió su vuelo a Quito.', text: 'Lleva a JJ al aeropuerto José Joaquín de Olmedo en 10 minutos' },
    ],
    outro: [
      ['jj', '¡Llegamos a tiempo! Gracias, ahí te debo una.'],
    ],
  },
  // «Las Cafivas» (idea, guion e ilustraciones de Oswaldo). Los diálogos van dentro de las 10 imágenes (vinetas.js); las
  // peleas, la persecución y la gente de afuera de SA las lleva cafivas.js.
  //  salto: al aceptar por el teléfono, apareces en ese punto y a esa hora. pagoEn: el paso (viñeta) que trae el pago
  {
    id: 'cafivas', side: true, offerAfter: 150, title: 'Las Cafivas', start: 'sa', car: true, who: ['baby', 'queen', 'diva', 'sweet'], whoName: 'Las Cafivas', pay: 30,
    ctl: 'cafivas',
    salto: { x: 2085, z: -5623, road: [2085, -5614.4], hora: 1.5, name: 'Village Plaza' },
    chat: {
      from: 'baby',
      msgs: ['Holiii, nos puedes recoger en SA que ya estamos por salir?'],
      yes: 'Voy. En 8 minutos estoy ahí.',
      noLoc: true,
    },
    steps: [
      { type: 'goto', to: 'sa', enCarro: true, text: 'Recoge a las Cafivas afuera de SA: detente en el punto, frente al edificio Del Portal' },
      { type: 'vinetas', n: [1, 2, 3] },
      { type: 'pelea', rival: 'pelado', text: 'Noquea a Pelado Sambo' },
      { type: 'vinetas', n: [4] },
      { type: 'pelea', rival: 'amigo', text: 'Noquea al amigo de Pelado Sambo' },
      { type: 'vinetas', n: [5] },
      { type: 'maneja', text: 'Sácalas de ahí: maneja' },
      { type: 'vinetas', n: [6] },
      { type: 'huida', text: 'Deja atrás a la Tahoe negra', gana: 500 },
      { type: 'vinetas', n: [7] },
      { type: 'deliver', to: 'cafivas_casa', text: 'Lleva a las Cafivas a su casa' },
      { type: 'vinetas', n: [8, 9], pago: true },
      { type: 'espera', secs: 5 },
      { type: 'vinetas', n: [10] },
    ],
  },
];

// Las imágenes de la misión «Las Cafivas»: public/misiones/cafivas/<n>.webp (1920×1080). p: los cuadros de cada una
// [x0, y0, x1, y1] en fracciones de la imagen (en el celular vertical se ven de uno en uno); t: qué pasa, para quien
// usa lector de pantalla.
const q = (w, h, ...r) => r.map(([a, b, c, d]) => [a / w, b / h, c / w, d / h]);
export const VINETAS = {
  cafivas: {
    dir: './misiones/cafivas/', w: 1920, h: 1080,
    1: { p: q(2000, 1125, [37, 38, 662, 1088], [688, 38, 1312, 1088], [1337, 38, 1963, 1088]), t: 'Cafiva Baby se acerca al carro y llama a las chicas. Queen y Diva se suben atrás. Pelado Sambo toma del brazo a Cafiva Sweet: «Tú no te vas».' },
    2: { p: q(1500, 844, [27, 27, 497, 816], [515, 27, 985, 816], [1003, 27, 1473, 816]), t: 'El protagonista se baja del carro y le pide a Pelado Sambo que se calme. Pelado Sambo le dice que no se meta y le quita la cartera a Cafiva Sweet.' },
    3: { p: q(1500, 844, [27, 26, 951, 833], [965, 26, 1474, 833]), t: '«¡Suéltala!». Pelado Sambo le lanza un puñete en la cara al protagonista, que se toma la cara y lo mira.' },
    4: { p: q(2000, 1125, [38, 38, 988, 1088], [1013, 38, 1963, 1088]), t: 'Pelado Sambo queda noqueado y sale su amigo a pelear.' },
    5: { p: q(1500, 844, [28, 28, 942, 830], [962, 28, 1472, 830]), t: '«Súbete», le dice el protagonista a Cafiva Sweet. Otro amigo grita desde atrás: «¿No sabes quiénes somos?».' },
    6: { p: q(1500, 844, [16, 16, 496, 826], [510, 16, 990, 826], [1003, 16, 1485, 826]), t: 'Cafiva Queen: «¡Esos manes nos están siguiendo! ¡Ese es el carro del amigo!». Cafiva Baby: «¡Dale más rápido, porfa!». Protagonista: «Pónganse el cinturón».' },
    7: { p: q(1500, 844, [27, 27, 742, 833], [759, 27, 1473, 833]), t: 'Cafiva Baby, aliviada: «Creo que ya no los veo…». Protagonista: «Sí, igual hay que estar pendientes».' },
    8: { p: q(2000, 1125, [38, 38, 988, 1088], [1013, 38, 1963, 1088]), t: 'Cafiva Baby le transfiere por el celular. El protagonista bromea con que la próxima son $20 extra por cada pelado belicoso.' },
    9: { p: q(1500, 844, [14, 14, 1486, 828]), t: 'Se ríen y todas las Cafivas dicen: «¡Graciaaaas!».' },
    10: { p: q(2000, 1125, [53, 53, 987, 1072], [1014, 53, 1946, 1072]), t: 'Le vibra el teléfono: un contacto le manda un video de la pelea y le pregunta si es él. Responde: «vym».' },
  },
};

export const MISSIONS = [
  {
    id: 'viveres', postal: 'guacamayo', title: 'Víveres antes del toque de queda', start: 'aracely', pay: 15,
    chat: {
      from: 'aracely',
      msgs: ['Vecino, buenas tardes. ¿Está por aquí por Sauces 9?', 'Necesito un favorcito antes del toque de queda 🙏 Le tengo una caja para mi hermana en la Alborada. ¿Me la lleva en su carro?'],
      yes: 'Claro, Señora Chelita. Ya voy para allá.',
      no: 'Ahorita no puedo, le aviso apenas me desocupe.',
      ok: ['¡Dios le pague, vecino! Lo espero frente a la tienda.'],
      wait: 'Ya, vecino, no se preocupe. Pero no se demore mucho, que la caja no se va sola 😅',
      later: 'Ya me desocupé, Señora Chelita. Voy para allá.',
    },
    intro: [
      ['aracely', '¡Vecino! Qué bueno verlo. ¿Ya escuchó? Con el estado de excepción el toque de queda empieza a las once, y aquí todos andamos a la carrera.'],
      ['tu', 'Así mismo, Señora Chelita. ¿En qué le ayudo?'],
      ['aracely', 'Mi hermana Charo vive en la Alborada, en la tercera etapa. Le armé una caja con víveres y sus pastillas de la presión. ¿Me la lleva en su carro?'],
      ['tu', 'Claro, de una. Me paga con un bolón el domingo.'],
      ['aracely', 'Con bolón y café pasado. Y ojo: si ve una camioneta gris rondando, no se pare. Dicen que anda cobrando la vacuna a los negocios.'],
      ['narra', 'Súbete a un carro y lleva la caja a la casa de Doña Charo, en la Alborada.'],
    ],
    steps: [
      { type: 'car', text: 'Súbete a un carro: tu Deepal está al lado' },
      { type: 'goto', to: 'charo', text: 'Lleva la caja a Doña Charo, en la Alborada' },
    ],
    outro: [
      ['charo', '¡Ay, mijo, Dios le pague! Chelita siempre tan pendiente.'],
      ['charo', 'Aquí en la etapa también pasó la camioneta gris. Al de la farmacia de la esquina le dejaron un papelito: que pague cada viernes o le cierran el negocio.'],
      ['tu', '¿Y nadie ha puesto la denuncia?'],
      ['charo', 'Todo el mundo tiene miedo, mijo. Uno no sabe quién está mirando.'],
      ['narra', '📱 Te vibra el teléfono: un mensaje de Kléber, el sobrino de la Señora Chelita.'],
    ],
  },
  {
    id: 'motorizado', postal: 'iguana', title: 'El motorizado', start: 'kleber', car: true, who: ['kleber'], pay: 20,
    chat: {
      from: 'kleber',
      msgs: ['¡Pana! Se me apagó la moto en Kennedy Norte 😩', 'Tengo que llevarle un pedido a Don Lalo en la Bahía. ¿Me das un aventón? Te explico en el camino'],
      yes: 'De una, Kléber. Mándame la ubicación.',
      no: 'Ahorita no, pana. Más rato te escribo.',
      ok: ['¡Bacán! Aquí te espero, frente al edificio 👇'],
      wait: 'Ya, pana. Aquí sigo empujando la moto 🛵',
      later: 'Ya estoy libre, Kléber. Voy por ti.',
    },
    intro: [
      ['kleber', '¡Llegaste, bacán! La moto no prende ni a empujones. Se la dejé encargada al guardia del edificio.'],
      ['kleber', 'Ahora sí, a la Bahía. Llevo unos repuestos de celular para el puesto de Don Lalo.'],
      ['tu', 'Súbete. ¿Y esa cara de susto?'],
      ['kleber', 'Hace rato me siguió una camioneta gris desde la Garzota. Me pitaban y me hacían señas. Mejor vámonos ya.'],
    ],
    steps: [
      { type: 'deliver', to: 'lalo', text: 'Lleva a Kléber al puesto de Don Lalo, en la Bahía' },
    ],
    outro: [
      ['lalo', '¡Kléber, muchacho! Pensé que ya no llegabas.'],
      ['kleber', 'Gracias a mi pana, Don Lalo. Si no, todavía estaba empujando la moto.'],
      ['lalo', 'Ustedes no saben lo que ha sido esta semana. La camioneta gris viene cada viernes. Que veinte dólares por puesto, que es «por seguridad».'],
      ['karina', 'Por eso estoy aquí. Soy Karina, de La Voz del Estero. Estamos haciendo un reportaje sobre la vacuna en la Bahía.'],
      ['karina', 'Si la gente denuncia con pruebas, la Policía puede actuar. Nos falta saber a dónde va esa camioneta después de cobrar.'],
      ['tu', '¿Y cómo piensa averiguarlo?'],
      ['karina', 'Con su ayuda, si se anima. Le escribo apenas esa camioneta vuelva a aparecer.'],
    ],
  },
  {
    id: 'camioneta', postal: 'mono', title: 'La camioneta gris', start: 'karina', car: true, who: ['karina'], pay: 40,
    chat: {
      from: 'karina',
      msgs: ['Hola, soy Karina, de La Voz del Estero. Don Lalo me pasó su número.', 'La camioneta gris está otra vez rondando la Bahía. ¿Me ayuda a seguirla? Solo mirar y anotar, nada más.'],
      yes: 'Cuente conmigo, Karina. ¿Dónde la encuentro?',
      no: 'Hoy no puedo, Karina. Disculpe.',
      ok: ['Gracias. Estoy a una cuadra del puesto de Don Lalo. Venga en carro 🚗'],
      wait: 'Entiendo. Si cambia de idea, me escribe. La camioneta vuelve cada rato.',
      later: 'Ya puedo, Karina. Voy para la Bahía.',
    },
    intro: [
      ['karina', 'Ahí está la gris, saliendo por la calle de atrás. Yo me voy con usted.'],
      ['karina', 'Sígala sin que nos vea: ni muy cerca, ni muy lejos. No se le pegue.'],
      ['tu', 'Tranquila. No se nos va.'],
      ['karina', 'Y nada de hacerse el héroe. Nosotros solo miramos y anotamos. Lo demás le toca a la Policía.'],
    ],
    steps: [
      { type: 'follow', time: 60, near: 16, far: 110, text: 'Sigue a la camioneta gris sin que te vea' },
      {
        type: 'talk', lines: [
          ['karina', '¡Se paró frente a ese local! Ya tengo la placa y las fotos.'],
          ['karina', 'Uy… el de la gorra nos está mirando. ¡Nos vio! Se están yendo.'],
          ['karina', 'Ya llamé al 911 y a la UPC. No se le acerque mucho: solo no la pierda de vista hasta que lleguen los patrulleros.'],
        ],
      },
      { type: 'chase', need: 20, near: 40, lost: 230, limit: 150, text: '¡Se escapa! No la pierdas de vista hasta que llegue la Policía' },
    ],
    outro: [
      ['narra', 'Dos patrulleros le cierran el paso a la camioneta gris en la siguiente esquina.'],
      ['vera', 'Sargento Vera, de la UPC. Ya los tenemos. Buen trabajo con la placa y las fotos, señorita.'],
      ['vera', 'Y usted, caballero: la próxima vez llame al 911 desde el primer momento. Estas cosas se hacen con la Policía, no solos.'],
      ['tu', 'Entendido, mi sargento.'],
      ['vera', 'Para que esto llegue a algo, los comerciantes tienen que poner la denuncia. Tráigalos a la UPC.'],
      ['karina', 'Voy a hablar con Don Lalo. Seguro le escribe.'],
    ],
  },
  {
    id: 'denuncia', postal: 'iguana', title: 'La denuncia', start: 'lalo', car: true, who: ['lalo', 'karina'], pay: 25,
    chat: {
      from: 'lalo',
      msgs: ['Buenas, joven. Le habla Don Lalo, el de la Bahía.', 'Ya me decidí: vamos a poner la denuncia. ¿Nos lleva a la UPC a Karina y a mí?'],
      yes: 'Claro, Don Lalo. Voy a la Bahía a recogerlos.',
      no: 'Ahorita no puedo, Don Lalo. Le escribo más tarde.',
      ok: ['Aquí lo esperamos en el puesto. Que Dios lo bendiga.'],
      wait: 'Está bien, joven. Pero no lo deje para muy tarde, que después me arrepiento.',
      later: 'Ya puedo, Don Lalo. Voy para allá.',
    },
    intro: [
      ['lalo', 'Ya me contó Karina. ¿Usted cree que sirva de algo denunciar?'],
      ['tu', 'Si nadie denuncia, siguen cobrando, Don Lalo. Y ya no está solo.'],
      ['lalo', 'Tiene razón. Vamos. Karina nos acompaña para contar lo que vio.'],
    ],
    steps: [
      { type: 'deliver', to: 'upc', text: 'Lleva a Don Lalo y a Karina a la UPC' },
    ],
    outro: [
      ['vera', 'Pasen, pasen. Aquí les tomamos la declaración.'],
      ['lalo', 'Me pidieron veinte dólares cada viernes. A mí y a los vecinos del puesto.'],
      ['vera', 'Con su denuncia y las fotos de la señorita, la Fiscalía puede abrir el caso. Hicieron lo correcto.'],
      ['karina', 'Esta noche sale el reportaje en La Voz del Estero, sin los nombres de los comerciantes, para cuidarlos.'],
      ['karina', 'Por cierto, la Señora Chelita dice que le guardó comida. Y ya mismo empieza el toque de queda.'],
    ],
  },
  {
    id: 'toque', postal: 'guacamayo', title: 'Antes del toque de queda', auto: true, pay: 30, bonus: 20,
    chat: {
      from: 'aracely',
      msgs: ['Vecino, ya mismo empieza el toque de queda ⏰', 'Véngase rapidito a la tienda, que le guardé comida. ¡Antes de que baje la reja!'],
    },
    intro: [
      ['narra', 'Faltan pocos minutos para el toque de queda. Vuelve a Sauces 9, a la tienda de la Señora Chelita.'],
    ],
    steps: [
      { type: 'goto', to: 'aracely', limit: 540, soft: true, text: 'Vuelve a la tienda de la Señora Chelita antes del toque de queda' },
    ],
    outroOnTime: [['aracely', '¡Llegó justito, vecino! Ya iba a bajar la reja.']],
    outroLate: [['aracely', '¡Vecino, ya pasó la hora! Menos mal que la patrulla de la UPC lo conoce. Entre rapidito.']],
    outro: [
      ['kleber', '¡Pana! Ya salió el reportaje en la radio. Dicen que la Policía detuvo a los de la camioneta gris.'],
      ['aracely', 'Y en la Bahía los comerciantes se están organizando con la UPC. Eso es lo que hacía falta: que nadie se quede callado.'],
      ['tu', 'Yo solo manejé, Señora Chelita.'],
      ['aracely', 'Manejó cuando otros se escondían. Siéntese, que el bolón está caliente.'],
      ['narra', 'Fin del primer capítulo, «La vacuna». Tu avance queda guardado en este dispositivo.'],
    ],
  },
];
