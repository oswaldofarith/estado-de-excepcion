// Lo que dicen los locutores de la radio del carro. Todo es inventado para el juego: emisoras,
// locutores, oyentes, negocios, canciones y noticias. Los barrios y las calles son de Guayaquil.
// Cada lista se reparte como un mazo barajado: no se repite una frase hasta que salieron las demás,
// y nunca sale la misma línea dos veces seguidas. Algunas frases cambian según la hora del juego.
// Lo que se agrega o se calla en Admin → Radio llega por Talker.own (radioprefs.js) y se mezcla con esto.

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const low = (s) => s.charAt(0).toLowerCase() + s.slice(1);

// ---------- piezas que se combinan ----------
const BARRIOS = ['Sauces', 'la Alborada', 'Urdesa', 'el Guasmo', 'la Florida', 'Mapasingue', 'el Cristo del Consuelo', 'la Atarazana',
  'el Centenario', 'la Martha de Roldós', 'los Ceibos', 'Bastión Popular', 'la Prosperina', 'el Suburbio', 'Las Peñas', 'la Kennedy',
  'la Garzota', 'Samanes', 'Pascuales', 'la Floresta', 'Fertisa', 'la Isla Trinitaria', 'el Barrio del Seguro', 'la Ferroviaria',
  'Lomas de Urdesa', 'la Bahía', 'el Astillero', 'Huancavilca', 'Acuarela del Río', 'la Pradera'];
const NOMBRES = ['Doña Chabelita', 'Don Washington', 'la Kerly', 'el Flaco Jefferson', 'Doña Mercedes', 'Jonathan', 'la Mayra', 'Don Galo',
  'Lady', 'Don Aníbal', 'la Tía Narcisa', 'Bryan', 'Doña Pilar', 'el Gordo Ítalo', 'Maritza', 'Don Segundo', 'la Jenny', 'Don Clemente',
  'Doña Zoila', 'el Negro Franklin', 'Tatiana', 'Don Eusebio', 'la Shirley', 'Kevin'];
const ROADS = ['la avenida nueve de Octubre', 'el puente de la Unidad Nacional', 'la Perimetral a la altura de la vía a Daule',
  'la avenida Pedro Menéndez Gilbert', 'la avenida de las Américas', 'la calle Chile, en la Bahía', 'la avenida Francisco de Orellana',
  'el túnel del cerro Santa Ana', 'la avenida Quito', 'la vía a la Costa', 'la avenida Juan Tanca Marengo', 'la avenida Benjamín Rosales',
  'la avenida del Bombero', 'la avenida Carlos Julio Arosemena', 'la calle Pedro Carbo', 'la avenida Machala', 'la avenida Domingo Comín',
  'la avenida veinticinco de Julio', 'la avenida Plaza Dañín', 'la vía a Daule a la altura de Pascuales', 'la avenida Barcelona',
  'el Malecón Simón Bolívar', 'la avenida Rodrigo Chávez', 'la avenida Víctor Emilio Estrada'];
const ROAD_STATE = ['está lenta como procesión de Viernes Santo', 'está despejada; aproveche', 'tiene un carro dañado en el carril derecho',
  'está llena por la salida de los colegios', 'tiene un retén policial; tenga a mano sus papeles', 'avanza a vuelta de rueda por un bus atravesado',
  'fluye con normalidad, cosa rara', 'tiene un choque leve; los conductores ya se bajaron a discutir', 'está con un semáforo dañado y un vigilante haciendo magia',
  'se llenó porque un camión de plátanos regó media carga', 'está mojada por la garúa; frene con tiempo', 'tiene una manifestación de taxistas pitando',
  'tiene trabajos de bacheo en dos carriles', 'está tranquila; ni los buses van apurados', 'está trancada por un desfile de colegio con banda y todo',
  'tiene un carro varado sin gasolina; alguien preste un galón', 'avanza bien, pero cuidado con los motorizados que se cuelan',
  'está cerrada un tramo por un árbol caído'];
// de noche, con el toque de queda, las calles se ven de otra manera
const ROAD_STATE_NIGHT = ['está vacía; solo pasan patrulleros y alguna ambulancia', 'tiene un retén policial; baje la velocidad y prenda la luz de adentro',
  'está despejada, pero con poca luz en un tramo; maneje con cuidado', 'tiene un camión de la basura haciendo su recorrido', 'está tranquila; se escuchan hasta los grillos',
  'tiene un retén a la altura del paso a desnivel; tenga su permiso a mano', 'está mojada por la garúa de la noche'];

// ---------- cuñas de negocios inventados ----------
const ADS = [
  '¿Hambre después del partido? Bolones Doña Pochita: de queso, de chicharrón o mixtos. ¡El bolón que te levanta!',
  'Encebollados El Pescador Bravo, en la Bahía. Con chifle, limón y su cola bien helada. Cura todo, hasta el chuchaqui.',
  'Seguros Tranquilón: porque en Guayaquil el que maneja, sufre. Tranquilón, tranquilo tú.',
  'Academia de manejo Frena Pana. Aprende a manejar sin pitarle a nadie. Bueno, casi.',
  '¿Calor? Ventiladores El Huracán. Tres velocidades: brisa, ventarrón y aguaje.',
  'Cyber El Rapidito: copias, impresiones y recargas. Si no es rápido, es gratis. Aplican condiciones.',
  'Mudanzas Cuesta Arriba: subimos tu refrigeradora hasta el cerro Santa Ana. Cuatrocientos cuarenta y cuatro escalones, cero excusas.',
  'Lavadora de carros La Espumita: tu carro brillando como el Malecón un domingo.',
  'Víveres Aracely, en Sauces nueve: arroz, aceite, huevitos y su conversa. Abierto hasta antes del toque de queda.',
  'Vulcanizadora El Clavo Feliz: arreglamos tu llanta mientras te tomas un café. Si te reímos del clavo, va gratis.',
  'Cevichería La Ola Brava: camarón, concha y mixto. ¡Con el limón que te hace cerrar los ojos!',
  'Ópticas Visión Porteña: para que veas el bache antes de caer en él.',
  'Panadería El Pan de Cada Día: pan de yuca calientito desde las seis de la mañana. Huele hasta la esquina.',
  'Ferretería El Tornillo Flojo: si no lo tenemos, lo conseguimos. Y si no, le damos un consejo.',
  'Gimnasio Músculo Porteño: ponte fuerte para subir las escaleras del cerro sin pedir tregua.',
  'Repuestos El Chatarrero Fino: piezas de todo carro, hasta del que tu papá tenía en los noventa.',
  'Agua purificada La Gotita: el bidón llega a tu puerta más rápido que el bus.',
  'Heladería Polito Helado: de coco, de mora y de naranjilla. ¡Para el calor de treinta y tres grados!',
  'Taller El Mecánico Honrado: te decimos lo que tiene el carro, y nada más. Así de raro.',
  'Farmacia La Salud del Barrio: abierta para emergencias. Pregunte por el turno de la noche.',
  'Carnes y Parrilladas El Toro Sentado: la parrillada del domingo para toda la familia, con su menestra.',
  'Escuela de baile Pie Ligero: salsa, cumbia y bachata. En tres clases ya no le pisa a nadie.',
  'Celulares El Tío Chip: arreglamos tu pantalla rota en una hora. Y sí, se nota que se te cayó.',
  'Cooperativa de taxis Rueda Amiga: llámanos y llegamos. Con aire acondicionado, cuando funciona.',
];

// ---------- presentaciones de canción ----------
const NEXT = ['Ahora viene «{t}», de {a}.', 'Sigue «{t}», con {a}.', 'Y para usted, «{t}», de {a}.', 'No se mueva, que aquí suena «{t}», de {a}.',
  'Atento, que se viene «{t}», de {a}.', 'Pedido de los oyentes: «{t}», con {a}.', 'Esta es para {b}: «{t}», de {a}.',
  'Directo a sus parlantes, «{t}», de {a}.', 'Una que nunca falla: «{t}», con {a}.', 'Le dejo con {a} y «{t}».'];
const BACK = ['Eso fue «{t}», de {a}.', 'Acabamos de escuchar «{t}», con {a}.', 'Sonó «{t}», de {a}.', 'Qué tal «{t}», de {a}. Una joya.',
  '{a}, con «{t}». Ya la estaban pidiendo.', 'Se nos fue «{t}», de {a}, pero vuelve más tarde.'];

// frases de cualquier emisora musical cuando ya empezó el toque de queda (de once de la noche a cinco de la mañana en el juego)
// para las canciones subidas sin artista
const NEXT_SOLO = ['Ahora viene «{t}».', 'Sigue «{t}».', 'Y para usted, «{t}».', 'No se mueva, que aquí suena «{t}».', 'Súbale, que ya suena «{t}».'];
const BACK_SOLO = ['Eso fue «{t}».', 'Acabamos de escuchar «{t}».', 'Sonó «{t}».'];
const CURFEW_MUSIC = [
  'Ya pasaron las once, mi gente. Si anda manejando, que sea para llegar a la casa. Con el toque de queda no se juega.',
  'Recuerde: con el estado de excepción, a esta hora solo circula quien tiene salvoconducto. Nosotros lo acompañamos con música.',
  'Toque de queda en marcha. Calles vacías, radio prendida. Maneje despacio y con las luces encendidas.',
  'Si le para un retén, baje la música, prenda la luz de adentro y tenga sus papeles a la mano. Y después, vuelve el volumen.',
];
// al final de la tarde, antes del toque de queda
const PRECURFEW_MUSIC = [
  'Ojo, que ya mismo son las once y empieza el toque de queda. Haga sus compras y váyase acomodando.',
  'Faltan poquito para el toque de queda: si tiene que pasar por la tienda, que sea ahorita.',
  'Ya va cayendo la noche. Recuerde que el toque de queda empieza a las once. Planifique su regreso.',
];

// ---------- lo propio de cada emisora musical ----------
const MUSIC = {
  salsa: {
    ids: [
      '¡Salsa Brava, noventa y siete punto tres! La salsa que suena desde el Astillero hasta la Atarazana.',
      'Sube el volumen, pana, que esto es salsa brava de verdad.',
      'Las calles de Guayaquil y la salsa de siempre: Salsa Brava, noventa y siete punto tres.',
      'Aquí no hay salsa de sobre: aquí hay Salsa Brava, hecha a mano y con clave.',
      'Noventa y siete punto tres. Si suena el cencerro, es que estás en Salsa Brava.',
      'Salsa Brava, la emisora que pone a bailar hasta al semáforo.',
      'Con el sabor del puerto y la clave en la mano: Salsa Brava.',
      'Más trombón, más conga y menos bulla: esto es Salsa Brava.',
      'En Salsa Brava la pista nunca se enfría, ni con el aguacero.',
      'Salsa Brava: para bailar pegadito, pero con mascarilla de buena onda.',
    ],
    shout: [
      'Saludos para los taxistas de la nueve de Octubre. ¡Que no pare el sabor!',
      'Un saludo para la gente de {b}. Aquí suena Salsa Brava.',
      '{n} nos escribe desde {b} y pide que le mandemos un saludo a toda la cuadra. ¡Ahí va, vecinos!',
      'Saludito para los guardias del turno largo en {b}. Esta salsa es para que no se duerman.',
      'Para las señoras del bailoterapia del parque de {b}: ¡a mover la cintura!',
      'Me escriben de {b}: dicen que la fiesta no empieza hasta que suena Salsa Brava. Así mismo es.',
      'Un abrazo para {n}, que hoy cumple años en {b}. ¡Que viva la salsa y que viva el cumpleañero!',
      'Saludos a los panas de la cancha de {b}, que juegan índor con la radio a todo volumen.',
    ],
    jokes: [
      'Me dicen que en {b} hay un señor que baila salsa tan bien que hasta la vecina chismosa se quedó sin palabras.',
      '¿Sabe cómo se reconoce a un salsero guayaco? Cuando cuenta uno, dos, tres, y en el cuatro ya está pidiendo otra.',
      'Mi abuela decía: la salsa se baila con los pies, pero se goza con el alma. Y con un pancito de yuca al lado.',
      'Dicen que el calor de Guayaquil es culpa de los salseros. Nosotros solo calentamos el ambiente.',
      'El trombonista de la orquesta se demoró: estaba atrapado en la Perimetral, ensayando dentro del carro.',
      'Un oyente dice que aprendió a bailar salsa esquivando baches. Paso adelante, paso atrás y vuelta.',
    ],
    hour: {
      manana: ['¡Buenos días, Guayaquil! Arrancamos la mañana con salsa, café pasado y pan de yuca.', 'Buenos días a los que van al trabajo en bus: agárrense bien, que aquí viene la salsa.', 'Mañana de salsa en Salsa Brava. El que madruga baila primero.'],
      tarde: ['Buenas tardes, mi gente. Después del almuerzo, nada como una salsa para despertarse.', 'Tarde caliente en el puerto, y la salsa más caliente todavía.', 'Buenas tardes desde Salsa Brava. Que el sol pique, pero que la clave pique más.'],
      noche: ['Buenas noches, Guayaquil. La noche es de los salseros.', 'Noche de salsa en el puerto: luces del Malecón y trompetas en la radio.', 'Buenas noches a los que cierran el negocio. Cuenten la plata con ritmo.'],
      madrugada: ['Madrugada salsera para los que trabajan mientras la ciudad duerme. Los acompañamos.', 'A esta hora solo quedan los guardias, los panaderos y los salseros de corazón.', 'Madrugada en Salsa Brava: bajito, para no despertar al vecino, pero con sabor.'],
    },
  },
  perreo: {
    ids: [
      '¡Perreo del Puerto, ciento cuatro punto uno! Desde el Guasmo para todo el mundo.',
      'Esto está que arde, mi gente. Ponle volumen al barrio.',
      'Abajo del puente, arriba del cerro: aquí manda el perreo.',
      'Perreo del Puerto. Si no se mueve, revise que esté vivo.',
      'Ciento cuatro punto uno, el bajo que se siente en la planta de los pies.',
      'Perreo del Puerto: el dembow que hace temblar los vidrios del carro.',
      'Aquí no se baja el volumen: aquí se sube el ánimo.',
      'La emisora que suena en todas las tricimotos del puerto: Perreo del Puerto.',
      'Si tu vecino te tocó la puerta, es porque quiere saber qué emisora es. Dile: ciento cuatro punto uno.',
      'Perreo del Puerto. Con calor, con garúa, con lo que sea, pero con ritmo.',
    ],
    shout: [
      'Saludos a los que van atrapados en la Perimetral. ¡Que suene duro!',
      'Un saludo para los motorizados de {b}. Cascos puestos y el ritmo adentro.',
      '{n} desde {b} manda saludos a su combo. ¡Ya saben quién manda en la cuadra!',
      'Un saludo para los de la cancha de {b}. Ganen o pierdan, aquí se perrea.',
      'Saludos a {n}, que me escribe que está lavando el carro en {b} con este tema a todo volumen.',
      'Para toda la gente de {b} que está en la esquina: ¡esto va para ustedes!',
      'Me reportan desde {b} que hay fiesta en una terraza. Que no se caiga la losa, por favor.',
      '{n} pide un saludo para su mamá en {b}. Mamita, su hijo dice que ya mismo llega y que ya lavó los platos.',
    ],
    jokes: [
      'Un oyente me dice que su carro no tiene aire acondicionado, pero que con este bajo se le abren solas las ventanas.',
      'En {b} hay un parlante tan grande que lo usan de mesa cuando no hay fiesta.',
      'Mi pana dice que perreó tanto el sábado que el domingo se despertó en Durán. Eso ya es mucho perreo.',
      'Dicen que el dembow se inventó en el Caribe, pero el sudor se lo pusimos los guayacos.',
      'Si su abuelita se pone a bailar con este tema, mándenos el video. Bueno, no, que no se canse.',
      'El de la camioneta de las frutas ya no pita: pone el dembow y todo el barrio sale a comprar.',
    ],
    hour: {
      manana: ['Buenos días, mi gente. Sí, perreo en la mañana también. Para despertarse no hay café que valga.', 'Mañana en el puerto y el bajo ya suena. A trabajar con ritmo.', 'Buenos días a los que van al colegio. Estudien, y después perrean.'],
      tarde: ['Buenas tardes, barrio. El sol está fuerte y el bajo más todavía.', 'Tarde de calor y dembow en Perreo del Puerto.', 'Buenas tardes a los que salen del trabajo: el fin de semana empieza aquí, aunque sea martes.'],
      noche: ['Buenas noches, puerto. Empieza la noche y el perreo se pone serio.', 'Noche de luces y bajo en el ciento cuatro punto uno.', 'Buenas noches a la gente de las terrazas: que no se apague la fiesta.'],
      madrugada: ['Madrugada en Perreo del Puerto. Bajito, que la ciudad duerme, pero el ritmo sigue.', 'Para los que siguen despiertos a esta hora: el dembow no tiene horario.', 'Madrugada y el puerto en silencio. Menos aquí.'],
    },
  },
  manglar: {
    ids: [
      '¡Sabor Manglar, ciento uno punto cinco, la tropical del estero!',
      'A bailar, que la cumbia no se para ni con el aguaje.',
      'Desde el puerto Santa Ana hasta el Guasmo Sur, ¡pura sabrosura!',
      'Sabor Manglar: la radio que le pone ritmo al tráfico.',
      'Ciento uno punto cinco: la cumbia que huele a cangrejo y a río.',
      'Sabor Manglar. Agarre a su pareja, o a la escoba, pero baile.',
      'La tropical que suena en las lanchas, en los mercados y en su carro: Sabor Manglar.',
      'Con güiro, con acordeón y con cariño: Sabor Manglar.',
      'Sabor Manglar, la emisora de las fiestas de barrio y las bodas sin presupuesto.',
      'Aquí la cumbia va despacito, como la marea, pero llega lejos.',
    ],
    shout: [
      'Un saludo para las caseritas del mercado Caraguay, que madrugan con cumbia.',
      'Saludos a los cangrejeros de {b}. ¡Que no les falte la ensalada y la cerveza!',
      '{n} manda saludos desde {b} a toda su familia que vive en la Puná. ¡Ahí les llega la cumbia por el río!',
      'Para la gente de {b} que está haciendo la fiesta del barrio: ¡que no se corte la luz!',
      'Saludos a {n}, que celebra quince años de casada en {b}. ¡Que siga la cumbia y que siga el amor!',
      'Un saludo para los pescadores que salen del estero. Buena pesca y buena cumbia.',
      'Saludito para los de la tienda de la esquina de {b}, que ponen la radio para los clientes.',
      'Desde {b} nos pide {n} una cumbia para su suegra. Con mucho cariño, dice. Le creemos.',
    ],
    jokes: [
      'Me cuentan que en {b} un cangrejo se escapó de la olla y se fue bailando cumbia. Nadie lo pudo agarrar.',
      'La cumbia es como el arroz con menestra: no falla en ninguna fiesta.',
      'Un oyente dice que su acordeón es tan viejo que ya toca solo, de memoria.',
      'En las bodas guayacas primero se baila el vals, y después la cumbia de verdad.',
      'Dicen que si pone cumbia cerca del manglar, los mosquitos bailan en vez de picar. No lo hemos comprobado.',
      'Mi compadre baila cumbia tan lento que lo confunden con la estatua del parque.',
    ],
    hour: {
      manana: ['Buenos días, gente linda. Mañana fresca con cumbia del estero.', 'Arranca el día en Sabor Manglar: el mercado abre y la cumbia también.', 'Buenos días a las caseritas, a los choferes y a los que van tarde.'],
      tarde: ['Buenas tardes, Guayaquil. Una cumbia para el calor y una cola bien helada.', 'Tarde tropical en Sabor Manglar. El río brilla y el acordeón suena.', 'Buenas tardes a los que están en la hamaca: no se levanten, aquí les llevamos la cumbia.'],
      noche: ['Buenas noches, mi gente. Llega la noche y la cumbia se pone romántica.', 'Noche en el estero, luna sobre el río y Sabor Manglar en la radio.', 'Buenas noches a las parejas que bailan en la sala con la luz bajita.'],
      madrugada: ['Madrugada tropical para los que pescan, para los que hornean y para los que no pueden dormir.', 'Es tarde, pero la cumbia no se cansa. Sabor Manglar sigue con usted.', 'Madrugada en el ciento uno punto cinco. El estero duerme; nosotros no.'],
    },
  },
  lagrimon: {
    ids: [
      'Radio Lagrimón, noventa punto nueve. Para los que extrañan y para los que recuerdan.',
      'Un pasillo para el corazón guayaquileño, que llora pero no se rinde.',
      'Radio Lagrimón: si le duele, súbale el volumen.',
      'Noventa punto nueve, la emisora de las guitarras que lloran y los recuerdos que no se van.',
      'Radio Lagrimón, donde cada canción tiene un nombre y una despedida.',
      'Aquí suena la rocola de siempre: Radio Lagrimón.',
      'Para las penas, un pasillo. Para las alegrías, también. Radio Lagrimón.',
      'Radio Lagrimón: la música que se escucha con la mano en el pecho.',
      'Noventa punto nueve. Que no le dé vergüenza llorar en el carro: aquí nadie lo ve.',
      'La voz de las guitarras y del requinto: Radio Lagrimón.',
    ],
    shout: [
      'Esta va dedicada a los que miran el río desde Las Peñas pensando en alguien.',
      'Sírvase otra, compadre, que la noche es larga y la rocola no perdona.',
      '{n}, desde {b}, le dedica esta canción a quien se fue y no ha vuelto. Dice que la puerta sigue abierta.',
      'Un saludo para los compadres de la cantina de {b}. Con moderación, señores, que mañana se trabaja.',
      '{n} nos escribe desde {b}: pide un pasillo para su esposa, que hoy cumplen cuarenta años juntos.',
      'Para los que trabajan lejos de {b} y extrañan su casa: esta música es para ustedes.',
      'Desde {b}, {n} manda un saludo a su mamá, que le enseñó todos estos pasillos.',
      'Un recuerdo para los abuelitos de {b}, que todavía bailan pasillo en la sala.',
    ],
    jokes: [
      'Un oyente me dice que lloró tanto con el último pasillo que se le empañó el parabrisas. Prenda el desempañador, compadre.',
      'En {b} hay una rocola que solo acepta monedas de veinticinco centavos y corazones rotos.',
      'Dicen que no hay guayaquileño que no se sepa un pasillo. Aunque sea el coro, aunque sea tarareado.',
      'Mi tío dice que el requinto llora porque le pisaron el cable. Yo digo que llora porque se enamoró.',
      'Si su ex le escribe a esta hora, no conteste: mejor escuche otro pasillo.',
      'La garúa de Guayaquil es la única lluvia que llora despacito, como estas guitarras.',
    ],
    hour: {
      manana: ['Buenos días. Un pasillo con el café para empezar el día con el corazón tranquilo.', 'Mañana de recuerdos en Radio Lagrimón. El sol sale, pero la nostalgia no se va.', 'Buenos días a los que madrugan con el alma un poquito pesada. Aquí estamos.'],
      tarde: ['Buenas tardes. La tarde es perfecta para recordar viejos amores.', 'Tarde gris en Guayaquil, y las guitarras de Radio Lagrimón la acompañan.', 'Buenas tardes a los que esperan una llamada que no llega.'],
      noche: ['Buenas noches. La noche es de la rocola y de las confesiones.', 'Noche de pasillos en el noventa punto nueve. Que nadie se quede solo.', 'Buenas noches a los que miran el río desde el Malecón. El río sabe guardar secretos.'],
      madrugada: ['Madrugada en Radio Lagrimón. A esta hora las canciones duelen más bonito.', 'Para los desvelados y los que no pueden olvidar: madrugada de pasillo.', 'La madrugada es larga, compadre, pero aquí la rocola no se apaga.'],
    },
  },
};

// llamadas de oyentes a las emisoras musicales (B es quien llama)
const MUSIC_CALLS = [
  [['A', 'Tenemos una llamada. ¡Aló! ¿Con quién hablamos?'], ['B', 'Aló, con {n}, de {b}. Quería pedir una canción para mi esposo, que está manejando.'], ['A', 'Ahí va, y que maneje con cuidado.']],
  [['A', 'Al aire, ¿quién nos llama?'], ['B', '¡Hola! Soy {n}. Solo quería decir que su emisora es lo único que me salva del tráfico.'], ['A', 'Gracias, de verdad. Aguante, que ya mismo llega.']],
  [['A', 'Aló, aló, ¿me escucha?'], ['B', 'Sí, sí, le escucho. Llamo desde {b}. ¿Me puede saludar a toda la cuadra?'], ['A', '¡Saludos para toda la cuadra de {b}! Ya los escuchamos gritando desde aquí.']],
  [['A', 'Tenemos a alguien en la línea.'], ['B', 'Buenas, buenas. Le habla {n}. Es que mi hija se gradúa mañana y quiero que le mande un saludo.'], ['A', '¡Felicitaciones a la nueva graduada! Que sea la primera de muchas.']],
  [['A', '¿Aló? ¿Desde dónde nos llama?'], ['B', 'Desde un taxi en {r}, compañero. Tengo un pasajero que no se quiere bajar porque le gusta la canción.'], ['A', '¡Entonces que se quede una vuelta más! Pero que pague el taxímetro.']],
  [['A', 'Llamada al aire. Adelante.'], ['B', 'Hola, soy {n}. Llamo para reclamar: la canción de hace un rato era tan buena que se me quemó el arroz.'], ['A', 'Disculpe, la próxima avisamos antes.']],
  [['A', 'Tenemos a un oyente. ¿Cómo se llama?'], ['B', '{n}, de {b}. Llamo nomás para decir que ya llegué a la casa sano y salvo.'], ['A', 'Qué bueno. Eso es lo más importante. Descanse.']],
];

// ---------- La Voz del Estero, 1220 AM: noticias, tráfico, clima, tertulia y llamadas ----------
const NEWS_EXC = [
  'Las autoridades recordaron que, por el estado de excepción, el toque de queda rige desde las once de la noche hasta las cinco de la mañana.',
  'Los retenes continúan en las principales avenidas. Si le piden detenerse, baje la velocidad, prenda la luz de adentro y muestre sus documentos.',
  'Los comerciantes de la Bahía adelantan el cierre de sus puestos para que los empleados lleguen a casa antes del toque de queda.',
  'Los buses urbanos harán su último recorrido a las diez de la noche mientras dure el estado de excepción. Planifique su regreso.',
  'Las farmacias de turno sí pueden atender durante el toque de queda. Pregunte en su barrio cuál está abierta esta noche.',
  'Si alguien le cobra «vacuna» a su negocio, no pague en silencio: llame al nueve uno uno y ponga la denuncia en la UPC más cercana.',
  'Los motorizados de entregas deben llevar su permiso visible durante el estado de excepción. Así se evitan demoras en los retenes.',
  'Los vecinos de {b} organizaron una red por chat para avisarse cuando llegan a casa antes del toque de queda. Una idea que se está copiando en otros barrios.',
  'Las autoridades piden no difundir audios ni videos sin confirmar. En estos días, antes de reenviar, pregunte.',
  'El estado de excepción sigue vigente. Los eventos con mucha gente en la calle necesitan permiso. Consulte antes de organizar su fiesta.',
  'Los taxistas piden a los pasajeros que tomen la última carrera con tiempo. Después de las once, solo con salvoconducto.',
  'Las tiendas de barrio cuentan que la gente compra más temprano: el arroz, el aceite y el pan se acaban antes de las nueve de la noche.',
  'Nuestra reportera Karina recorrió los mercados de la ciudad: los comerciantes piden más patrullajes y menos miedo.',
  'En {b}, los vecinos pintaron las veredas y prendieron más luces en la calle. Dicen que una cuadra iluminada se cuida mejor.',
];
const NEWS_CITY = [
  'En el Malecón, una iguana se llevó el sánduche de un turista y escapó hacia el parque Seminario. Nadie la pudo alcanzar.',
  'Vecinos de Urdesa reportan un bache tan grande que ya tiene nombre propio: le dicen El Lago.',
  'Los cangrejos están en temporada, y en los cangrejales de la ciudad ya hay cola desde temprano.',
  'Un taxista del centro asegura que conoce un atajo que no aparece en ningún mapa. Nadie le cree.',
  'La Aerovía cruza el río con normalidad. Desde arriba, dicen, hasta el tráfico se ve bonito.',
  'Un perro callejero lleva tres días durmiendo en la misma banca del parque Centenario. Los vecinos ya le pusieron nombre: Coronel.',
  'En {b}, un gallo empezó a cantar a las tres de la mañana. Los vecinos piden que alguien le explique la hora.',
  'El torneo de índor de {b} llegó a la final: Deportivo Manglar contra Atlético Estero. Se espera lleno total en la cancha.',
  'Una señora de {b} hizo un bolón de un kilo para el cumpleaños de su nieto. Dicen que alcanzó para toda la cuadra.',
  'Las escalinatas del cerro Santa Ana tuvieron visita de turistas que contaron los escalones en voz alta. Cuatrocientos cuarenta y cuatro, confirmado.',
  'En la Bahía ya venden ventiladores de mano con lucecitas. El calor no da tregua y el ingenio tampoco.',
  'Un bus de la línea más famosa de {b} cambió de pintura. Los pasajeros no lo reconocieron y lo dejaron pasar.',
  'Se busca al dueño de un loro que repite «¡bolón, bolón!» en una esquina de {b}. El loro está bien y con hambre.',
  'Los vendedores de cocos del Malecón dicen que esta semana se vendió el doble. Récord por el calor.',
  'En {b}, un grupo de jubilados pinta murales con la historia del barrio. Ya van tres cuadras.',
  'La garúa de la mañana dejó resbaladizas las calles de {b}. Sin heridos, pero con muchos sustos.',
];
const WEATHER = {
  manana: ['Mañana nublada, como siempre en Guayaquil; el sol sale después del mediodía.', 'Amanece con garúa ligera; lleve paraguas o, mínimo, una gorra.', 'Mañana fresca para lo que es Guayaquil: veinticuatro grados, que aquí es casi abrigo.'],
  tarde: ['Sol picante en la tarde; no olvide el protector y su botella de agua.', 'Tarde calurosa con brisa del río que alivia un poquito.', 'Aguacero en camino para la tarde; ojo con los pasos a desnivel que se inundan.', 'Tarde húmeda y pesada: de esas en que la camisa se pega sola.'],
  noche: ['Noche templada y sin lluvia. Buena para salir, pero recuerde el toque de queda.', 'Noche con brisa del Guayas. Si va al Malecón, regrese con tiempo.', 'Noche nublada con posibles lloviznas hacia la madrugada.'],
  madrugada: ['Madrugada fresca y húmeda; neblina en la vía a la Costa. Maneje con las luces bajas.', 'Madrugada tranquila, sin lluvia. Veintidós grados en el centro.', 'Madrugada con garúa ligera en el norte de la ciudad.'],
};
const TALKS = [
  [['A', 'Compadre, ¿usted qué opina? ¿Encebollado o guatita para el desayuno?'], ['B', 'Encebollado, sin duda. La guatita es para el almuerzo.'], ['A', 'Eso lo dice porque no ha probado la de mi suegra.']],
  [['A', '¿Y este calor de hoy?'], ['B', 'Terrible. Salí a la calle y el asfalto me saludó.'], ['A', 'Así es Guayaquil, querido: caliente pero acogedor.']],
  [['A', 'Dicen que manejar en la Perimetral es deporte extremo.'], ['B', 'Deporte olímpico, más bien. Con medalla para el que llega.']],
  [['A', '¿Ya subió al cerro Santa Ana a ver el atardecer?'], ['B', 'Cuatrocientos cuarenta y cuatro escalones, mi pana. Llegué sin aire, pero valió la pena.']],
  [['A', 'Me preguntan los oyentes cuál es el mejor bolón de la ciudad.'], ['B', 'El de la esquina de su casa. Siempre es el de la esquina de su casa.']],
  [['A', 'Hablemos del toque de queda. ¿Cómo lo lleva la gente?'], ['B', 'Con paciencia. La gente compra temprano, se avisa por chat y se cuida entre vecinos.'], ['A', 'Eso es lo que nos queda: cuidarnos entre todos.']],
  [['A', '¿Usted le pone limón al encebollado o es de los que le ponen mostaza?'], ['B', '¡Mostaza! Eso es un pecado, compadre. Limón, chifle y canguil, como manda la ley.']],
  [['A', 'Me escribe un oyente: ¿por qué los guayaquileños hablamos tan rápido?'], ['B', 'Porque hace calor y hay que terminar la frase antes de sudar.']],
  [['A', '¿Usted cree que el clásico del barrio lo gana el Deportivo Manglar?'], ['B', 'Si el arquero no se duerme, sí. La última vez se distrajo mirando una iguana.']],
  [['A', 'Un oyente pregunta si es verdad que en Guayaquil hay dos estaciones.'], ['B', 'Claro: la de calor y la de más calor. Y en medio, el aguacero.']],
  [['A', '¿Qué es lo primero que hace al llegar a su casa?'], ['B', 'Prender el ventilador, quitarme los zapatos y avisarle a mi mamá que ya llegué.'], ['A', 'Eso último es lo más importante, sobre todo en estos días.']],
  [['A', 'Hablemos de los retenes. ¿Qué consejos le da a la gente?'], ['B', 'Calma, luces adentro encendidas, documentos a la mano y nada de hacerse el apurado.'], ['A', 'Y si algo no está bien, se anota la hora y el lugar y se reporta después.']],
  [['A', 'Me dicen que en la Bahía se consigue de todo.'], ['B', 'De todo, compadre: desde un cargador de celular hasta un traje para la boda de la prima.']],
  [['A', '¿Usted es de cangrejo con mazo o de cangrejo con la mano?'], ['B', 'Con mazo, pero con cuidado. La última vez le di al vaso de mi suegro.'], ['A', 'Eso explica muchas cosas.']],
  [['A', 'Los oyentes preguntan dónde se ve el mejor atardecer de la ciudad.'], ['B', 'Desde el Malecón, con el río dorado. O desde el puente, si el tráfico le deja mirar.']],
  [['A', '¿Usted recuerda cuando el bus costaba unos centavitos nomás?'], ['B', 'Claro. Y el chofer igual pasaba volando por los baches. Algunas cosas no cambian.']],
  [['A', 'Dicen que el guayaquileño siempre dice «ya mismo».'], ['B', 'Y «ya mismo» puede ser en cinco minutos o la próxima semana. Depende del calor.']],
  [['A', '¿Qué le diría a alguien que visita Guayaquil por primera vez?'], ['B', 'Que pruebe un encebollado, suba al cerro, camine por el Malecón y no se olvide del agua.'], ['A', 'Y que maneje con paciencia, que aquí todos pitan pero nadie se enoja.']],
];
const AM_CALLS = [
  [['A', 'Tenemos un oyente en la línea. Adelante, está al aire.'], ['B', 'Buenas, le habla {n}, de {b}. Quiero reportar un bache enorme en la esquina de mi casa. Ya se cayeron dos motos.'], ['A', 'Gracias por avisar. Pasamos la denuncia al municipio. Mientras tanto, vecinos, ojo con esa esquina.']],
  [['A', 'Al aire, ¿quién nos llama?'], ['B', 'Soy {n}. En {b} llevamos dos días sin agua. ¿Alguien sabe hasta cuándo?'], ['A', 'Vamos a consultar y le damos la respuesta en el próximo bloque. Paciencia, vecina.']],
  [['A', 'Tenemos una llamada desde {b}.'], ['B', 'Hola, soy {n}. Solo quiero agradecer a los policías del retén de anoche: me ayudaron a cambiar la llanta.'], ['A', 'Qué buena noticia. También hay que contar las cosas buenas.']],
  [['A', 'Aló, buenos días, está al aire.'], ['B', 'Le habla {n}. En {b} se apagó el semáforo de la esquina principal y es un caos.'], ['A', 'Gracias. Conductores, si pasan por {b}, despacio y cediendo el paso.']],
  [['A', 'Otro oyente en la línea.'], ['B', 'Sí, buenas. Soy {n}, de {b}. Encontré una billetera con cédula en la parada del bus. ¿Cómo la devuelvo?'], ['A', 'Qué honradez. Llévela a la UPC más cercana o déjenos el dato, que le ayudamos a encontrar al dueño.']],
  [['A', 'Adelante, oyente.'], ['B', 'Habla {n}. Quiero saber si las farmacias atienden durante el toque de queda, que mi papá necesita su medicina.'], ['A', 'Sí, las farmacias de turno atienden. Y si es una emergencia, llame al nueve uno uno.']],
  [['A', 'Al aire desde {b}.'], ['B', 'Buenas. Soy {n}. En la esquina hay una camioneta que da vueltas y vueltas. Los vecinos estamos preocupados.'], ['A', 'No se acerquen ni la enfrenten. Anoten la placa si pueden y llamen al nueve uno uno.']],
  [['A', 'Tenemos a {n} en la línea.'], ['B', 'Buenas tardes. Quería invitar a todos a la minga de limpieza del parque de {b} el sábado temprano.'], ['A', 'Ahí está la invitación, vecinos. Lleven escobas, guantes y buena voluntad.']],
  [['A', 'Una llamada más antes de la pausa.'], ['B', 'Le habla {n}. Quiero mandar un saludo a mi hijo, que es enfermero y está de turno esta noche.'], ['A', 'Un saludo y un gracias enorme para él y para todos los que trabajan mientras la ciudad duerme.']],
  [['A', 'Adelante, está al aire.'], ['B', 'Soy {n}, de {b}. ¿Usted sabe si mañana hay clases? Con tanto aguacero no sabemos.'], ['A', 'Hasta ahora sí hay clases. Si algo cambia, lo decimos aquí primero.']],
];
const AM_IDS = [
  'Usted escucha La Voz del Estero, mil doscientos veinte AM.',
  'La Voz del Estero, mil doscientos veinte AM: la radio que le cuenta lo que pasa en su barrio.',
  'Mil doscientos veinte AM. La Voz del Estero, con la noticia a tiempo y sin cuentos.',
  'Sintoniza La Voz del Estero, la amplitud modulada del puerto.',
  'La Voz del Estero: informando a Guayaquil desde el Astillero.',
  'Aquí La Voz del Estero. Si pasa en Guayaquil, aquí se cuenta.',
];
const AM_HOUR = {
  manana: ['Buenos días, Guayaquil. Empieza el noticiero de la mañana.', 'Buenos días, queridos oyentes. Café en mano y vamos con las noticias.', 'Arranca la mañana en La Voz del Estero.'],
  tarde: ['Buenas tardes, Guayaquil. Seguimos informando.', 'Buenas tardes. Vamos con el resumen de la tarde.', 'Tarde informativa en La Voz del Estero.'],
  noche: ['Buenas noches, Guayaquil. Este es el noticiero de la noche.', 'Buenas noches. Cerramos el día con las noticias más importantes.', 'Noche informativa. Estamos con usted.'],
  madrugada: ['Madrugada en La Voz del Estero. Acompañamos a los que trabajan a esta hora.', 'Buenas madrugadas a los guardias, a los taxistas con permiso y a los panaderos.', 'Seguimos en el aire en la madrugada, con información y compañía.'],
};
const AM_CURFEW = [
  'Les recordamos que el toque de queda está vigente desde las once de la noche. Si no tiene permiso, quédese en casa.',
  'Toque de queda en curso. Las calles están vacías y los retenes, atentos. Si sale por una emergencia, llame primero al nueve uno uno.',
  'Para los que trabajan esta noche con salvoconducto: maneje despacio, luces encendidas y documentos a la mano.',
];
const AM_PRECURFEW = [
  'Faltan pocas horas para el toque de queda, que empieza a las once. Haga sus compras con tiempo.',
  'Recuerde que a las diez pasa el último bus. A las once empieza el toque de queda.',
];
export const AM_SEGMENTS = 7;

// ---------- el que reparte las frases ----------
export function hourOf(clock) {
  const h = parseInt(String(clock || '').split(':')[0], 10);
  return Number.isFinite(h) ? h : 15;
}
export function partOfDay(h) { return h < 5 ? 'madrugada' : h < 12 ? 'manana' : h < 19 ? 'tarde' : 'noche'; }
export const curfewAt = (h) => h >= 23 || h < 5;
const preCurfewAt = (h) => h >= 20 && h < 23;

// Las frases del juego de una emisora, en grupos con nombre: para verlas, oírlas y callarlas en Admin → Radio.
// Las piezas sueltas (vías, barrios, nombres) no salen porque no son frases enteras.
export function talkGroups(id) {
  const h = (H) => [['Por la mañana', H.manana], ['Por la tarde', H.tarde], ['Por la noche', H.noche], ['En la madrugada', H.madrugada]];
  if (id === 'estero') {
    return {
      f: [['Presentación de la emisora', AM_IDS], ...h(AM_HOUR), ['Noticias del estado de excepción', NEWS_EXC], ['Noticias de la ciudad', NEWS_CITY],
        ...h(WEATHER).map(([n, l]) => ['El clima ' + low(n), l]), ['Antes del toque de queda', AM_PRECURFEW], ['Durante el toque de queda', AM_CURFEW], ['Cuñas de negocios', ADS, 'B']],
      d: [['Tertulia de los dos locutores', TALKS], ['Llamadas de oyentes', AM_CALLS]],
    };
  }
  const M = MUSIC[id];
  return {
    f: [['Presentación de la emisora', M.ids], ['Saludos', M.shout], ['Ocurrencias', M.jokes], ...h(M.hour), ['Presenta la canción que viene', NEXT], ['Despide la canción que sonó', BACK],
      ['Antes del toque de queda', PRECURFEW_MUSIC], ['Durante el toque de queda', CURFEW_MUSIC], ['Cuñas de negocios', ADS, 'B']],
    d: [['Llamadas de oyentes', MUSIC_CALLS]],
  };
}

// los huecos que se pueden poner en las frases propias, con su nombre fácil
export const HUECOS = [['{barrio}', 'un barrio'], ['{nombre}', 'un nombre'], ['{calle}', 'una calle'], ['{hora}', 'la hora']];

export class Talker {
  constructor(rng) {
    this.r = rng;
    this.own = null; // (emisora) → lo de Admin → Radio; null: solo lo del juego
    this.cur = null; // la vista de la emisora que está hablando
    this.bags = new Map();
    this.recent = []; // últimas frases dichas, para que no se repitan seguidas aunque vengan de listas distintas
    this.lastText = '';
  }

  // saca la siguiente de un mazo barajado; al acabarse se baraja de nuevo sin repetir la última
  draw(key, list) {
    if (!list.length) return undefined; // todas calladas en Admin
    let bag = this.bags.get(key);
    if (!bag || bag.list !== list || !bag.order.length) {
      const order = list.map((_, i) => i);
      for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(this.r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
      const last = bag && bag.list === list ? bag.last : -1;
      if (order.length > 1 && order[order.length - 1] === last) [order[0], order[order.length - 1]] = [order[order.length - 1], order[0]];
      bag = { list, order, last };
      this.bags.set(key, bag);
    }
    const i = bag.order.pop();
    bag.last = i;
    return list[i];
  }

  fill(text, extra = {}) {
    if (!text) return '';
    return text
      .replace(/\{b\}/g, () => extra.b || (extra.b = this.draw('barrio', BARRIOS)))
      .replace(/\{n\}/g, () => extra.n || (extra.n = this.draw('nombre', NOMBRES)))
      .replace(/\{r\}/g, () => extra.rd || (extra.rd = this.draw('road', ROADS)))
      .replace(/\{t\}/g, extra.t || '')
      .replace(/\{a\}/g, extra.a || '');
  }

  // una frase de la lista que no se haya dicho hace poco (prueba unas cuantas antes de rendirse)
  one(key, list, extra) {
    let text = '';
    if (this.cur) list = this.cur.list(list);
    for (let k = 0; k < 4; k++) {
      text = this.fill(this.draw(key, list), extra ? { ...extra } : {});
      if (!this.recent.includes(text)) break;
    }
    return text;
  }

  // un diálogo: los huecos ({n}, {b}) se llenan igual en todas sus líneas
  dialog(key, list) {
    const ex = {};
    if (this.cur) list = this.cur.list(list);
    return (this.draw(key, list) || []).map(([voice, text]) => ({ voice, text: this.fill(text, ex) }));
  }

  remember(lines) {
    lines = lines.filter((l) => l.text);
    for (const l of lines) { this.recent.push(l.text); }
    while (this.recent.length > 60) this.recent.shift();
    // nunca dos líneas iguales seguidas, ni entre un bloque y el siguiente
    const out = [];
    for (const l of lines) {
      if (l.text === this.lastText) continue;
      out.push(l); this.lastText = l.text;
    }
    return out;
  }

  // ---------- lo agregado en Admin ----------
  // busca lo propio de la emisora; sin nada agregado no se gasta ni un número al azar y todo sale como siempre
  look(id) { this.cur = this.own ? this.own(id) : null; return this.cur && this.cur.items.length ? this.cur : null; }

  // la siguiente frase o el siguiente diálogo propio, en su propio mazo
  mine(id, own, clock) {
    const q = this.draw(`${id}:propias`, own.items), ex = {};
    return (q.l || [[q.v, q.t]]).map(([voice, text]) => ({ voice, text: this.fillOwn(text, ex, clock) }));
  }
  fillOwn(text, ex, clock) {
    return this.fill(text.replace(/\{barrio\}/gi, '{b}').replace(/\{nombre\}/gi, '{n}').replace(/\{calle\}/gi, '{r}').replace(/\{hora\}/gi, clock || 'la hora de siempre'), ex);
  }

  // cómo se presenta la canción que viene y se despide la que sonó (una subida puede no tener artista)
  next(id, s) { this.look(id); return s.artist ? this.one(`${id}:next`, NEXT, { t: s.title, a: s.artist }) : this.one(`${id}:nextsolo`, NEXT_SOLO, { t: s.title }); }
  back(id, s) { this.look(id); return s.artist ? this.one(`${id}:back`, BACK, { t: s.title, a: s.artist }) : this.one(`${id}:backsolo`, BACK_SOLO, { t: s.title }); }

  // al sintonizar una emisora musical a veces se cae justo en el locutor: dice el nombre o saluda según la hora
  ident(st, clock) {
    const M = MUSIC[st.id] || MUSIC.salsa, part = partOfDay(hourOf(clock)), own = this.look(st.id);
    if (own && this.r() < own.p) return this.remember(this.mine(st.id, own, clock));
    const text = this.r() < 0.5 ? this.one(`${st.id}:id`, M.ids) : this.one(`${st.id}:hour:${part}`, M.hour[part]);
    return this.remember([{ text, voice: 'A' }]);
  }

  // emisora musical: despide la canción que sonó, dice algo y presenta la que viene
  music(st, prev, next, clock) {
    const M = MUSIC[st.id] || MUSIC.salsa, r = this.r, h = hourOf(clock), part = partOfDay(h), id = st.id;
    const A = (text) => ({ text, voice: 'A' });
    const L = [], own = this.look(id);
    if (r() < 0.55) L.push(A(this.back(id, prev)));
    if (own && r() < own.p) {
      L.push(...this.mine(id, own, clock));
      if (own.m === 'solo') { L.push(A(this.next(id, next))); return this.remember(L); }
      if (r() < 0.25) L.push({ text: this.one('ads', ADS), voice: 'B' });
      L.push(A(this.next(id, next)));
      return this.remember(L);
    }
    const roll = r();
    if (roll < 0.22) L.push(A(this.one(`${id}:id`, M.ids)));
    else if (roll < 0.42) L.push(A(this.one(`${id}:hour:${part}`, M.hour[part])));
    else if (roll < 0.64) L.push(A(this.one(`${id}:shout`, M.shout)));
    else if (roll < 0.82) L.push(A(this.one(`${id}:joke`, M.jokes)));
    else L.push(...this.dialog('music:call', MUSIC_CALLS));
    if (curfewAt(h) && r() < 0.4) L.push(A(this.one('music:curfew', CURFEW_MUSIC)));
    else if (preCurfewAt(h) && r() < 0.3) L.push(A(this.one('music:precurfew', PRECURFEW_MUSIC)));
    if (r() < 0.4) L.push({ text: this.one('ads', ADS), voice: 'B' });
    L.push(A(this.next(id, next)));
    return this.remember(L);
  }

  // La Voz del Estero: un segmento por pausa, en orden y con variaciones
  am(seg, clock) {
    const r = this.r, h = hourOf(clock), part = partOfDay(h);
    const A = (text) => ({ text, voice: 'A' });
    const news = () => (r() < (curfewAt(h) ? 0.6 : 0.4) ? this.one('am:exc', NEWS_EXC) : this.one('am:city', NEWS_CITY));
    const kind = seg % AM_SEGMENTS, own = this.look('estero');
    let L;
    if (own && r() < own.p) {
      L = this.mine('estero', own, clock);
      if (own.items.length > 1 && r() < 0.5) L.push(...this.mine('estero', own, clock));
      if (own.m !== 'solo' && r() < 0.3) L.push({ text: this.one('ads', ADS), voice: 'B' });
      return this.remember(L);
    }
    if (kind === 0) {
      L = [A(`${this.one('am:hour:' + part, AM_HOUR[part])} ${this.one('am:id', AM_IDS)}${clock ? ` Son las ${clock} en Guayaquil.` : ''}`.trim()), A(news())];
      if (curfewAt(h)) L.push(A(this.one('am:curfew', AM_CURFEW)));
      else if (preCurfewAt(h)) L.push(A(this.one('am:precurfew', AM_PRECURFEW)));
    } else if (kind === 1) {
      const rs = curfewAt(h) ? ['roadnight', ROAD_STATE_NIGHT] : ['roadstate', ROAD_STATE];
      const a = this.draw('road', ROADS); let b = this.draw('road', ROADS); if (b === a) b = this.draw('road', ROADS);
      L = [A(pickOf(r, ['Reporte de tráfico.', 'Vamos con el tráfico.', 'Así están las vías en este momento.', 'El tráfico, reportado por nuestros oyentes.'])),
        A(`${cap(a)} ${this.draw(...rs)}.`), A(`Y ${b} ${this.draw(...rs)}.`)];
      if (curfewAt(h)) L.push(A('Durante el toque de queda, solo circulan vehículos con permiso.'));
    } else if (kind === 2) {
      const sky = this.one('am:sky:' + part, WEATHER[part]);
      L = [A(sky && `El clima: ${low(sky)}`), A(news())];
    } else if (kind === 3) {
      L = this.dialog('am:talk', TALKS);
    } else if (kind === 4) {
      L = this.dialog('am:call', AM_CALLS);
    } else if (kind === 5) {
      L = [A(pickOf(r, ['Vamos con unos mensajes.', 'Una pausa con nuestros auspiciantes.', 'Esto es lo que nos mantiene al aire:'])),
        { text: this.one('ads', ADS), voice: 'B' }, { text: this.one('ads', ADS), voice: 'B' }];
    } else {
      L = [A(pickOf(r, ['Boletín del estado de excepción.', 'Información de servicio para la ciudad.', 'Lo que debe saber hoy.'])), A(this.one('am:exc', NEWS_EXC))];
      if (curfewAt(h)) L.push(A(this.one('am:curfew', AM_CURFEW)));
    }
    return this.remember(L);
  }
}
const pickOf = (r, a) => a[Math.floor(r() * a.length) % a.length];

export const TALK_COUNTS = { ADS, MUSIC, MUSIC_CALLS, NEWS_EXC, NEWS_CITY, TALKS, AM_CALLS, AM_SEGMENTS };
