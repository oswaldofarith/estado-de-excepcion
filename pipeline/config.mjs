// Zona del juego: del centro de Guayaquil (Malecón 2000, Las Peñas, 9 de Octubre) hacia el norte:
// Atarazana, FAE, aeropuerto, terminal terrestre, Kennedy, Urdesa con el Estero Salado,
// Policentro, San Marino y Mall del Sol; más al norte La Garzota, Alborada, Sauces, Brisas y Acuarela del Río,
// Samanes, Guayacanes, Sanabria, Vergeles y Las Orquídeas con el Parque Samanes y el Estadio Christian Benítez,
// más al norte Metrópolis 1 y 2, Veranda, La Perla y La Romareda con el puente Guayaquil–Daule hasta la entrada
// de La Joya, al oeste el cementerio Jardines de Esperanza,
// los cerros de Mapasingue, San Eduardo, San Felipe y Mirador del Norte hasta el borde oeste,
// al oeste la Av. Barcelona, el Estadio Monumental, la Ciudad Deportiva, San Eduardo con sus túneles,
// El Paraíso, la embajada de Estados Unidos y El Salitral en la Vía a la Costa,
// al sur el Estadio Capwell, el Parque Forestal, el Barrio Centenario, La Saiba y el Mall del Sur,
// y más al sur la Ciudadela 9 de Octubre, Riocentro Sur, la Terminal 25 de Julio, La Floresta y el Guasmo Norte,
// y aún más al sur el Guasmo Sur (ANDEC, El Pedregal, la Maternidad, el Hospital, el Monasterio de Santa Clara,
// La Plazita, el mercado y el balneario de La Playita), la Base Naval Sur con el Planetario, La Cartonera
// y el Puerto Marítimo con sus patios de contenedores,
// Los Ceibos, Ceibos Norte, Santa Cecilia y Los Olivos, y la ESPOL (campus Gustavo Galindo) con su lago,
// la Vía a la Costa hasta Laguna Club: Cerro Azul con sus antenas, el Terminal Terrestre Costa, el Panteón Metropolitano,
// Bosques de la Costa, Puerto Azul con el Guayaquil Yacht Club, Belo Horizonte, Portofino y los ramales del Estero Mongón,
// y más al oeste, del km 10 al peaje de Chongón (km 26): Terra Nostra, Puerto Seymour, Arcadia, Vía al Sol y Costalmar,
// las canteras de Huayco y San Antonio, Puerto Hondo con su terminal portuario, la planta de Holcim y su cantera,
// Costasol, la Salesiana, Costa Brisa, el SEK, Valle Alto, Villas del Bosque, las industrias del camino, Chongón con
// sus urbanizaciones (Costanera, Vía di Vento, Ciudad Olimpo, Villa Geranio, Paseo del Sol, Boquetto, Rosedal) y el peaje,
// al suroeste Las Malvinas y la Isla Trinitaria con el Trinipuerto (TPG), y la Perimetral sur entre manglares,
// por el Terminal Tres Bocas de Petroecuador, hasta el intercambiador de la Vía a la Costa,
// al norte, ya en La Aurora (Daule), las urbanizaciones Villa Italia y La Rioja con todas sus etapas,
// junto a la Av. León Febres Cordero, y más al norte La Joya con sus etapas y Villa del Rey, el cerro que las separa
// de La Rioja, Bali, El Condado, Plaza Madeira, Vicrieel, el colegio Torremar y el camposanto Parque de la Paz,
// al este, cruzando el puente de la Unidad Nacional, la primera parte de Durán: el Monumento del Pez, La Ferroviaria,
// la estación del tren, el centro con el Municipio y sus mercados, el malecón, Primavera II, Abel Gilbert y la Aerovía,
// al noreste la vía a Samborondón desde La Puntilla hasta el km 10, con sus urbanizaciones y la Isla Mocolí, con El Batán y Ciudad Celeste (el Buijo,
// sus plazas y colegios, el parque Bicentenario, Jardines de Parque Magno e Isla Celeste con Estribor y Babor
// a orillas del Babahoyo), y más al norte hasta los límites del mapa: la vía a Salitre hasta Málaga, la vía a Samborondón
// hasta su peaje y la vía al PAN con el Puente Alterno Norte y su peaje,
// al noroeste la Perimetral norte de la Prosperina a Pascuales: La Florida, Pancho Jácome, El Fortín con su mall,
// la Entrada de la 8 (Av. Casuarina), Montebello, Bastión Popular y la zona industrial de la vía a Daule, hasta
// Pascuales y el puente Vicente Rocafuerte, donde se une con la Narcisa de Jesús y la Francisco de Orellana,
// al oeste de la Perimetral, por la Av. Casuarina, Flor de Bastión, Socio Vivienda, Sergio Toral y Monte Sinaí,
// y desde ahí la vía a Daule hasta el Zoológico El Pantanal (km 17 a 24): la Penitenciaría del Litoral, la Regional
// y La Roca, El Rosado, Ciudad Santiago, Los Lojas, el Guayaquil Country Club, RANSA, Unilever, el Lago de Capeira
// y Protisa, y al este los puentes hacia Samborondón y Durán (lo que queda fuera de KEEP se descarta en build-chunks),
// la Isla Santay en medio del Guayas con sus dos puentes peatonales (al Malecón de Guayaquil y a Durán), y el sur de
// Durán: Los Helechos, El Bosque, Brisas de Santay, Panorama, La Delia y la zona industrial de la vía Durán–Tambo,
// y el norte de Durán: Primavera 1, Abel Gilbert, Pedro Menéndez Gilbert, Héctor Cobos, Los Arbolitos, San Gabriel,
// el Club El Pedregal y Peñón del Río con su cerro, a orillas del Babahoyo,
// y el resto de Durán: El Recreo con sus etapas, su mercado y la parroquia San Juan XXIII, y la vía a Yaguachi con
// el Cerro Grande y su cantera, las gasolineras, las bodegas y las urbanizaciones (Gran Colonia, Villa Hermosa,
// Villas de Santay) hasta el Redondel La Toma, donde termina el cantón (pipeline/recreo.mjs).
// Para crecer la ciudad, amplía BBOX y vuelve a correr el pipeline.
export const BBOX = { south: -2.2950, west: -80.0990, north: -2.0000, east: -79.7700 };
// la Perimetral norte y la vía a Daule (ver pipeline/perimetral.mjs): lo que se descarga para esa zona
export const PERIMETRAL_FETCH = { south: -2.1360, west: -79.9600, north: -2.0420, east: -79.9340 };
// el noroeste: de la Entrada de la 8 (Av. Casuarina) a Monte Sinaí
export const NOROESTE_FETCH = { south: -2.1450, west: -80.0250, north: -2.0870, east: -79.9600 };
// Overpass descarga por partes, para no pedir toda la franja oeste de norte a sur (Los Ceibos, Mapasingue…)
export const FETCH = [
  { south: -2.2400, west: -79.9340, north: -2.0420, east: -79.8420 },
  // el oeste: de la Av. Barcelona y el Monumental hasta El Salitral, El Paraíso y los túneles de San Eduardo
  { south: -2.2020, west: -79.9630, north: -2.1600, east: -79.9340 },
  // Los Ceibos norte, Ceibos Norte, Santa Cecilia y la ESPOL (campus Gustavo Galindo)
  { south: -2.1600, west: -79.9740, north: -2.1360, east: -79.9340 },
  // la Vía a la Costa: Puerto Azul, Bosques de la Costa, Belo Horizonte, Portofino, Laguna Club y el Estero Mongón
  { south: -2.2150, west: -79.9990, north: -2.1600, east: -79.9630 },
  // la Vía a la Costa del km 10 al peaje de Chongón: Terra Nostra, Puerto Hondo, Holcim y su cantera, Valle Alto y
  // Chongón con sus urbanizaciones (ver pipeline/costa2.mjs)
  { south: -2.2470, west: -80.0970, north: -2.1620, east: -79.9990 },
  // el sur: La Floresta, el Guasmo Norte y el Guasmo Sur hasta el río, la Base Naval Sur y el Puerto Marítimo
  { south: -2.2950, west: -79.9250, north: -2.2400, east: -79.8550 },
  // Las Malvinas, la Isla Trinitaria, la Perimetral sur con Tres Bocas y los manglares del Estero Salado
  { south: -2.2950, west: -79.9700, north: -2.2020, east: -79.9250 },
  // La Aurora (Daule): el lado oeste de Villa Italia y de La Rioja, hasta el río que las rodea
  { south: -2.0700, west: -79.9480, north: -2.0420, east: -79.9340 },
  // Ciudad Celeste al este del km 10 de la vía a Samborondón: Isla Celeste, Estribor, Babor y la orilla del Babahoyo
  { south: -2.0950, west: -79.8420, north: -2.0580, east: -79.8200 },
  // la Perimetral norte y la vía a Daule: El Fortín, la Entrada de la 8, la zona industrial y Pascuales
  PERIMETRAL_FETCH,
  // La Joya con todas sus etapas y Villa del Rey, del puente Guayaquil–Daule hacia el norte (ver pipeline/lajoya.mjs)
  { south: -2.0440, west: -79.9340, north: -2.0100, east: -79.8920 },
  // Villa Club, Casa Laguna (Paradisa a Pontiana), Plaza Parque Town Center y Vistana, al norte de la Av. León
  // Febres Cordero y al este de La Joya (ver pipeline/villaclub.mjs)
  { south: -2.0440, west: -79.8920, north: -2.0180, east: -79.8680 },
  // la vía a Daule de Pascuales al Zoológico El Pantanal (km 17 a 23): la Penitenciaría del Litoral y La Roca, Ciudad
  // Santiago, el Lago de Capeira y las industrias del camino (ver pipeline/viadaule.mjs)
  { south: -2.0440, west: -79.9760, north: -2.0000, east: -79.9340 },
  // Durán, al este de la caja grande: Primavera II y el borde este de La Ferroviaria (pipeline/duran.mjs)
  { south: -2.1950, west: -79.8420, north: -2.1550, east: -79.8340 },
  // el noroeste, al oeste de la Perimetral: Flor de Bastión, Socio Vivienda, Sergio Toral y Monte Sinaí
  // (ver pipeline/noroeste.mjs)
  NOROESTE_FETCH,
  // la Isla Santay y el sur de Durán con la zona industrial de la vía Durán–Tambo (ver pipeline/santay.mjs)
  { south: -2.2600, west: -79.8560, north: -2.1550, east: -79.7880 },
  // el norte de Samborondón (ver pipeline/sambonorte.mjs): la vía a Samborondón del km 11 al peaje, el redondel, la vía
  // al PAN con el Puente Alterno Norte sobre el Babahoyo y su peaje
  { south: -2.0640, west: -79.8420, north: -2.0280, east: -79.7930 },
  // y la vía a Salitre hasta las urbanizaciones Málaga 1 y 2
  { south: -2.0420, west: -79.8800, north: -2.0120, east: -79.8420 },
  // el Nuevo Samborondón al este de Ciudad Celeste (ver pipeline/nuevosamb.mjs): el Guayaquil Country Club con su golf,
  // y Santiago del Nuevo Samborondón con el Hospital Santiago y el Hombre Renacido, hasta la orilla del Babahoyo
  { south: -2.0980, west: -79.8200, north: -2.0580, east: -79.7990 },
  // el norte de Durán (ver pipeline/duranorte.mjs): Héctor Cobos, Los Arbolitos, San Gabriel, el Club El Pedregal y
  // Peñón del Río con su cerro, hasta la orilla del Babahoyo
  { south: -2.1550, west: -79.8420, north: -2.1150, east: -79.8150 },
  // el resto de Durán (ver pipeline/recreo.mjs): el norte de El Recreo y la vía a Yaguachi hasta el Redondel La Toma
  { south: -2.1900, west: -79.8150, north: -2.1450, east: -79.7700 },
];
// Lo que se guarda del recuadro: la ciudad y, al otro lado de los ríos, solo donde llegan los puentes.
// Fuera de estas zonas se conservan el agua y los puentes, pero no edificios, calles ni árboles.
export const KEEP = [
  // del centro al aeropuerto y el Terminal Terrestre
  { south: -2.2075, west: -79.9200, north: -2.1350, east: -79.8710 },
  // el sur: Capwell, Parque Forestal, Centenario, La Saiba, Ciudadela 9 de Octubre y el Mall del Sur
  { south: -2.2390, west: -79.9080, north: -2.2075, east: -79.8760 },
  // más al sur: Riocentro Sur, la Terminal 25 de Julio, el Complejo Judicial, La Floresta y el Guasmo Norte
  { south: -2.2630, west: -79.9020, north: -2.2390, east: -79.8660 },
  // el Guasmo Sur hasta la orilla del Guayas: ANDEC, El Pedregal, la Maternidad, La Plazita y La Playita
  { south: -2.2920, west: -79.9020, north: -2.2630, east: -79.8600 },
  // la Av. 25 de Julio hasta el Puerto Marítimo: Fertisa, la Base Naval Sur, el Planetario y los muelles
  { south: -2.2920, west: -79.9200, north: -2.2390, east: -79.9020 },
  // La Garzota, Alborada, Sauces, Brisas del Río y Acuarela del Río, hasta la orilla del Daule
  { south: -2.1350, west: -79.9200, north: -2.1120, east: -79.8750 },
  // Samanes, Guayacanes, Sanabria, Vergeles y Las Orquídeas, con el Parque Samanes hasta el Daule
  { south: -2.1120, west: -79.9250, north: -2.0800, east: -79.8760 },
  // Metrópolis 1 y 2, Veranda, La Perla y La Romareda, hasta el puente Guayaquil–Daule
  { south: -2.0800, west: -79.9270, north: -2.0505, east: -79.8960 },
  // La Aurora (Daule): Villa Italia y La Rioja con todas sus etapas, a lo largo de la Av. León Febres Cordero
  // y la Av. La Rioja, hasta el redondel donde se unen con la vía que baja de Metrópolis y La Joya
  { south: -2.0650, west: -79.9395, north: -2.0463, east: -79.9250 },
  // La Joya (Daule) con todas sus etapas y Villa del Rey, del puente Guayaquil–Daule hacia el norte por la Av. León
  // Febres Cordero, con el cerro que las separa de La Rioja (pipeline/lajoya.mjs)
  { south: -2.0560, west: -79.9300, north: -2.0110, east: -79.9040 },
  // al este de La Joya: El Condado, Bali, Plaza Design, el Parque de la Paz, Vicrieel y el colegio Torremar
  { south: -2.0560, west: -79.9100, north: -2.0430, east: -79.8930 },
  // Villa Club, Santa María de Casa Grande, Casa Laguna, Vistana, Bosquira, Plaza Parque Town Center, el centro de
  // La Aurora, Ciudad Millenium, El Dorado, Matices y Casole, a lo largo de la Av. León Febres Cordero (pipeline/villaclub.mjs)
  { south: -2.0670, west: -79.9100, north: -2.0200, east: -79.8690 },
  // el oeste: Av. Barcelona, Monumental, Ciudad Deportiva, San Eduardo, la embajada, El Paraíso y los túneles
  { south: -2.1995, west: -79.9500, north: -2.1620, east: -79.9200 },
  // la Vía a la Costa hasta El Salitral
  { south: -2.2010, west: -79.9620, north: -2.1880, east: -79.9500 },
  // Ceibos Norte, Santa Cecilia, Los Olivos y el norte de Los Ceibos
  { south: -2.1625, west: -79.9500, north: -2.1400, east: -79.9335 },
  // la ESPOL: campus Gustavo Galindo con el Rectorado, la Biblioteca Central, las facultades y el lago
  { south: -2.1560, west: -79.9735, north: -2.1385, east: -79.9500 },
  // la Vía a la Costa: Terminal Terrestre Costa, Panteón Metropolitano, Bosques de la Costa, Puerto Azul,
  // Belo Horizonte, Portofino y Laguna Club
  { south: -2.1990, west: -79.9935, north: -2.1720, east: -79.9450 },
  // la Vía a la Costa del km 10 a Puerto Hondo: Terra Nostra, Puerto Seymour, Arcadia, Porto Alegre, Vía al Sol,
  // Costalmar, Ciudad Royale, el pueblo de Puerto Hondo y su terminal portuario (pipeline/costa2.mjs)
  { south: -2.1990, west: -80.0300, north: -2.1660, east: -79.9935 },
  // las canteras de Caliza Huayco y Minas San Antonio, al norte de la vía
  { south: -2.1770, west: -79.9935, north: -2.1660, east: -79.9820 },
  // de Puerto Hondo a Costasol: la planta de Holcim, el GIR, Alba de la Costa, la Salesiana y Costasol
  { south: -2.2140, west: -80.0560, north: -2.1690, east: -80.0300 },
  // Costa Brisa, Costamar, el SEK, Valle Alto, Oporto, Viasole y Villas del Bosque
  { south: -2.2120, west: -80.0720, north: -2.1850, east: -80.0560 },
  // la cantera de Holcim, al pie de la cordillera de Chongón
  { south: -2.1760, west: -80.0830, north: -2.1620, east: -80.0650 },
  // Chongón con sus urbanizaciones y el peaje (km 24 a 26)
  { south: -2.2460, west: -80.0960, north: -2.2050, east: -80.0600 },
  // Cerro Azul con sus antenas
  { south: -2.1760, west: -79.9630, north: -2.1600, east: -79.9450 },
  // el Suburbio: Calle 29, Barrio Cuba y el Hospital Guayaquil Dr. Abel Gilbert Pontón (calle 29 y Oriente)
  { south: -2.2165, west: -79.9345, north: -2.2050, east: -79.9195 },
  // el resto del Suburbio, entre la Av. Portete y la Calle 29 hasta el estero (Batallón del Suburbio)
  { south: -2.2165, west: -79.9450, north: -2.1995, east: -79.9080 },
  // Las Malvinas, el sur del Suburbio y la Isla Trinitaria con el Trinipuerto (TPG) y su parque ecológico
  { south: -2.2790, west: -79.9400, north: -2.2165, east: -79.9080 },
  // la Perimetral al oeste de la Trinitaria: el puente sobre el estero, el Terminal Tres Bocas y las islas de manglar
  // entre la Perimetral y la Trinitaria (la reserva Manglares El Salado)
  { south: -2.2790, west: -79.9660, north: -2.2165, east: -79.9400 },
  // la Perimetral de Tres Bocas al intercambiador de la Vía a la Costa
  { south: -2.2165, west: -79.9660, north: -2.1985, east: -79.9450 },
  // Jardines de Esperanza, al oeste de la Av. Juan Tanca Marengo
  { south: -2.1380, west: -79.9335, north: -2.1240, east: -79.9195 },
  // las laderas de los cerros hasta el borde oeste: San Felipe y Mirador del Norte
  { south: -2.1380, west: -79.9340, north: -2.1120, east: -79.9200 },
  // y el Cerro de Mapasingue y el Cerro San Eduardo
  { south: -2.2000, west: -79.9340, north: -2.1380, east: -79.9200 },
  // La Puntilla (Samborondón), donde bajan el puente de la Unidad Nacional y el de Sauces
  { south: -2.1650, west: -79.8750, north: -2.1180, east: -79.8530 },
  // la vía a Samborondón de La Puntilla al km 10: una franja a cada lado de la Av. Samborondón
  { south: -2.1185, west: -79.8780, north: -2.1000, east: -79.8630 },
  { south: -2.1000, west: -79.8800, north: -2.0860, east: -79.8665 },
  // El Batán y Ciudad Celeste (km 9 a 11): el Buijo, Plaza Batán, La Piazza, Plaza Celeste, el parque
  // Bicentenario, los colegios, Jardines de Parque Magno e Isla Celeste con Estribor y Babor, hasta el Babahoyo
  { south: -2.0860, west: -79.8800, north: -2.0630, east: -79.8250 },
  // los límites del mapa por el norte de Samborondón (pipeline/sambonorte.mjs): la vía a Salitre de La Aurora a las
  // urbanizaciones Málaga 1 y 2 con sus vecinas (Parque Norte, La Delicia, Bonaterra, Castilla, Mallorca, Compostela)
  // y el CC Plaza Málaga; la vía Samborondón con la ECOTEC hasta el redondel y el peaje de Samborondón, Barranca, y la
  // vía al PAN con el Puente Alterno Norte sobre el Babahoyo hasta su peaje
  { south: -2.0630, west: -79.8690, north: -2.0175, east: -79.8520 },
  { south: -2.0200, west: -79.8780, north: -2.0175, east: -79.8690 },
  { south: -2.0630, west: -79.8520, north: -2.0300, east: -79.8240 },
  { south: -2.0500, west: -79.8240, north: -2.0380, east: -79.7930 },
  // el Nuevo Samborondón (pipeline/nuevosamb.mjs): del borde este de Ciudad Celeste con La Costa al Guayaquil Country
  // Club y a Santiago del Nuevo Samborondón con el Hospital Santiago y el Hombre Renacido, hasta el Babahoyo
  { south: -2.0960, west: -79.8250, north: -2.0600, east: -79.8020 },
  // la Isla Mocolí entera (pipeline/mocoli.mjs): sus urbanizaciones (L'Isola, Sotavento, Arrecife, Ensenada, Barlovento,
  // Pacífica, Puerto Mocolí, Blue Bay, Isla del Río, Península, Sotileza, Mónaco, Dubái, Apolo y El Parque), el Mocolí
  // Golf Club, el redondel, la Feria Gastronómica y la subestación, hasta la orilla del Babahoyo
  { south: -2.1185, west: -79.8700, north: -2.0895, east: -79.8520 },
  // y el borde este de Terrasol, entre la isla y El Batán
  { south: -2.0895, west: -79.8665, north: -2.0855, east: -79.8600 },
  // la primera parte de Durán (pipeline/duran.mjs): del pie del puente de la Unidad Nacional con el Monumento del Pez
  // al malecón y la estación de la Aerovía: La Ferroviaria, la estación del tren con el inicio de la línea férrea, el
  // centro con el Municipio, el mercado antiguo y el de Las Manuelas, Abel Gilbert y la Unidad Educativa Isla Santay
  { south: -2.1890, west: -79.8600, north: -2.1580, east: -79.8440 },
  // y al este, Primavera II con su parque y el borde este de La Ferroviaria
  { south: -2.1815, west: -79.8440, north: -2.1640, east: -79.8380 },
  // la Perimetral norte entre la Prosperina y Montebello, con la vía a Daule y sus barrios: La Florida, Pancho Jácome,
  // El Fortín (el mall y la Entrada de la 8 de la Av. Casuarina), Bastión Popular y la zona industrial
  { south: -2.1400, west: -79.9600, north: -2.0800, east: -79.9250 },
  // Pascuales y la zona industrial del norte (Pronaca, Acesco, el terminal de Petroecuador) hasta el puente
  // Vicente Rocafuerte, donde la Perimetral se une con la Narcisa de Jesús y la Francisco de Orellana
  { south: -2.0800, west: -79.9560, north: -2.0440, east: -79.9250 },
  // la vía a Daule del km 17 al 24 (pipeline/viadaule.mjs): las cárceles, El Rosado y la cantera; Ciudad Santiago, el
  // reservorio y Los Lojas, a orillas del Daule; el Country Club, RANSA, Unilever, el Lago de Capeira, Protisa y
  // el Zoológico El Pantanal
  { south: -2.0440, west: -79.9580, north: -2.0280, east: -79.9380 },
  { south: -2.0300, west: -79.9560, north: -2.0100, east: -79.9300 },
  { south: -2.0240, west: -79.9760, north: -2.0000, east: -79.9540 },
  // el noroeste al oeste de la Perimetral (pipeline/noroeste.mjs): Flor de Bastión, Valerio Estacio, Janeth Toral,
  // Nueva Prosperina y Socio Vivienda 1 a 4 con Sueño Guayaquileño
  { south: -2.1440, west: -79.9800, north: -2.0880, east: -79.9600 },
  // y más al oeste Sergio Toral, Hogar de Cristo y Monte Sinaí con su hospital, el cementerio y el complejo deportivo
  { south: -2.1360, west: -80.0240, north: -2.1000, east: -79.9800 },
  // y el norte de Sergio Toral, hasta la depuradora y las escuelas de la calle principal
  { south: -2.1000, west: -80.0000, north: -2.0920, east: -79.9800 },
  // la Isla Santay entera, en medio del Guayas, con la Eco Aldea, el museo, la cocodrilera y el muelle, y los dos puentes
  // peatonales: el basculante desde el Malecón de Guayaquil y el de Durán (pipeline/santay.mjs)
  { south: -2.2560, west: -79.8830, north: -2.1920, east: -79.8290 },
  // el sur de Durán: Los Helechos, Brisas del Guayas, El Bosque y la Antigua Feria, el Hospital General Dr. Enrique
  // Ortega Moreira y el club de Difare, hasta la vía Durán–Tambo
  { south: -2.2000, west: -79.8600, north: -2.1700, east: -79.8300 },
  // Panorama, Brisas de Santay con su lago, la plaza de toros y las industrias de la vía Durán–Tambo
  { south: -2.2100, west: -79.8300, north: -2.1700, east: -79.8030 },
  // La Delia y la vía Durán–Virgen de Fátima con el Imperio
  { south: -2.2250, west: -79.8250, north: -2.2000, east: -79.8000 },
  // las bodegas del este: Novoparc, GrandPark, Cofare y la vía Durán–Tambo hasta el borde del mapa
  { south: -2.2050, west: -79.8030, north: -2.1700, east: -79.7880 },
  // el norte de Durán (pipeline/duranorte.mjs): Primavera 1, Abel Gilbert 1, Pedro Menéndez Gilbert, La Unión, el
  // Arbolito, el cementerio y la Av. Jaime Nebot, del lado norte de la Av. Nicolás Lapentti
  { south: -2.1720, west: -79.8440, north: -2.1550, east: -79.8150 },
  // y más al norte Héctor Cobos, Los Arbolitos, San Gabriel, el SECAP, el Club El Pedregal y Peñón del Río con su cerro
  { south: -2.1550, west: -79.8420, north: -2.1180, east: -79.8200 },
  // el resto de Durán (pipeline/recreo.mjs): El Recreo con sus etapas, el mercado Mariana de Jesús y la parroquia
  // San Juan XXIII, al norte de la vía a Yaguachi
  { south: -2.1720, west: -79.8200, north: -2.1480, east: -79.7880 },
  // y la vía a Yaguachi desde las bodegas hasta el Redondel La Toma: el Cerro Grande con su cantera, Plaza Río Durán,
  // las gasolineras, Roquetas del Mar, Gran Colonia, Villa Hermosa y Villas de Santay
  { south: -2.1850, west: -79.7880, north: -2.1480, east: -79.7700 },
];
// Origen del sistema de coordenadas local (metros). x = este, z = sur, y = arriba.
export const ORIGIN = { lat: -2.1917, lon: -79.8835 };
export const CHUNK = 200; // tamaño de cada chunk en metros
export const OVERPASS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];
