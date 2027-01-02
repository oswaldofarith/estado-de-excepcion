// La ficha de cada vehículo: de aquí sale cómo se maneja el que lleva el jugador (rapierfisica.js y, sin Rapier, actors.js).
//
// REAL tiene los datos de fábrica del modelo de verdad, investigados uno por uno (las páginas de donde salieron, y qué quedó
// estimado, en pipeline/fichas-fuentes.json). De ellos y de su clase sale el valor de juego de cada parámetro (`deFabrica`):
// la potencia, el torque, el peso, la tracción y la carga van tal cual; la velocidad, el giro y el centro de gravedad se
// acercan a lo que cabe en la ciudad y es divertido. Lo que se cambia en el panel de administración (adminprefs.js,
// «manejo») manda sobre eso, y «restablecer» lo borra. El tráfico y la policía siguen con max, acc y mass de su tipo.
//
// Vehículo nuevo: se investiga su ficha, se agrega su fila en REAL (y su fuente en pipeline/fichas-fuentes.json) y, si hace
// falta, lo suyo en AJUSTE. pipeline/smoke-fichas.mjs falla mientras no la tenga; mientras tanto maneja con la de su clase.
import { adminPrefs } from './adminprefs.js';

const G = 9.81, PERSONA = 70;

// lo que se puede ajustar. k: clave · n: nombre · u: unidad · [min, max, paso] · d: decimales · a: qué hace
export const PARAMS = [
  { k: 'vmax', n: 'Velocidad máxima', u: 'km/h', min: 10, max: 220, s: 1, a: 'Hasta dónde llega en plano.' },
  { k: 'hp', n: 'Potencia', u: 'hp', min: 1, max: 1000, s: 1, a: 'Manda a media y alta velocidad: cuánto sigue empujando.' },
  { k: 'nm', n: 'Torque', u: 'Nm', min: 5, max: 3500, s: 5, a: 'Manda al arrancar y en las cuestas.' },
  { k: 'acel', n: 'Aceleración', u: '%', min: 40, max: 300, s: 5, a: 'Cuánto de su fuerza real usa: 100 % es la de fábrica.' },
  { k: 'kg', n: 'Peso vacío', u: 'kg', min: 80, max: 30000, s: 10, a: 'Más peso: arranca y frena peor, pero empuja más al chocar.' },
  { k: 'carga', n: 'Carga', u: 'kg', min: 0, max: 40000, s: 50, a: 'Se suma al peso y va arriba: se ladea y frena más largo.' },
  { k: 'gente', n: 'Personas a bordo', u: '', min: 1, max: 180, s: 1, a: 'Cada una pesa 70 kg.' },
  { k: 'cg', n: 'Centro de gravedad', u: 'cm', min: 15, max: 220, s: 1, a: 'Alto desde el piso, vacío. Más alto: se vuelca más fácil en los giros.' },
  { k: 'trac', n: 'Tracción', op: [['D', 'Delantera'], ['T', 'Trasera'], ['4', 'En las cuatro']], a: 'Delantera se abre en la curva; trasera se va de cola; en las cuatro sale con todo.' },
  { k: 'pend', n: 'Pendiente que sube', u: '%', min: 5, max: 100, s: 1, a: 'En una cuesta más empinada pierde fuerza y se regresa.' },
  { k: 'agarre', n: 'Agarre en curvas', u: 'g', min: 0.4, max: 2.2, s: 0.01, d: 2, a: 'Cuánto aguantan las llantas antes de resbalar.' },
  { k: 'freno', n: 'Frenado de 50 a 0', u: 'm', min: 3.5, max: 25, s: 0.1, d: 1, a: 'Metros que necesita vacío; cargado, más.' },
  { k: 'giro', n: 'Radio de giro', u: 'm', min: 1.5, max: 14, s: 0.1, d: 1, a: 'Menos metros: dobla más cerrado.' },
];
const PAR = Object.fromEntries(PARAMS.map((p) => [p.k, p]));

// ---------- los datos reales ----------
// id: [versión, clase, máxima km/h, 0 a 100 en s, hp, Nm, kg vacío, tracción, radio de giro m, pendiente %, lo estimado, { … }]
// 0: no se encontró. Lo estimado: v máxima · a aceleración · h potencia · n torque · k peso · c carga · t tracción · g giro ·
// p pendiente · z centro de gravedad. En { }: cz y cl, el alto del centro de gravedad vacío y lleno, cm; cmax, carga máxima,
// kg; a50, 0 a 50 en s.
export const REAL = {
  m_byd_seal: ['Seal AWD 390 kW (ficha BYD México 2024)', 'sedan', 180, 3.8, 523, 670, 2185, '4', 5.7, 50, ''],
  m_byd_sealion: ['Sealion 7 AWD 390 kW', 'suv', 215, 4.5, 522, 690, 2340, '4', 6.15, 0, ''],
  m_byd_tang: ['Tang EV 108,8 kWh AWD 380 kW', 'suvg', 180, 4.4, 510, 700, 2560, '4', 5.9, 50, ''],
  m_byd_yuan_plus: ['Yuan Plus 60,48 kWh 150 kW', 'suv', 160, 7.3, 201, 310, 1750, 'D', 5.35, 0, ''],
  m_byd_yuan_pro: ['Yuan Pro 130 kW', 'suv', 160, 7.9, 174, 290, 1550, 'D', 0, 0, ''],
  m_deepal_s05: ['S05 eléctrico 175 kW (E-Max, Colombia)', 'suv', 180, 6.8, 235, 320, 1777, 'T', 5.8, 0, ''],
  m_dongfeng_nammi: ['Nammi 01, Box 42,3 kWh 70 kW', 'hatch', 140, 14, 94, 160, 1355, 'D', 5.1, 0, ''],
  m_dongfeng_vigo: ['Vigo, Nammi 06 E2+ 51,87 kWh', 'suv', 150, 9.2, 160, 230, 1570, 'D', 5.75, 0, ''],
  m_gac_aion_ut: ['Aion UT 60 kWh 150 kW', 'hatch', 160, 7.3, 201, 210, 1670, 'D', 5.35, 0, ''],
  m_gac_aion_v: ['Aion V 75 kWh 150 kW', 'suv', 160, 7.9, 201, 240, 1780, 'D', 5.6, 0, ''],
  m_geely_ex2: ['EX2 85 kW', 'hatch', 140, 10.2, 114, 150, 1300, 'T', 4.95, 0, ''],
  m_geely_ex5: ['EX5 Max 60,22 kWh 160 kW', 'suv', 175, 7.1, 215, 320, 1765, 'D', 5.4, 0, ''],
  m_great_wall_ora_5: ['Ora 5 58 kWh 150 kW', 'suv', 170, 7.7, 201, 260, 1685, 'D', 5.45, 0, ''],
  m_hyundai_ioniq_5: ['Ioniq 5 72,6 kWh 2WD 160 kW', 'hatch', 185, 7.4, 215, 350, 1910, 'T', 5.99, 0, ''],
  m_kia_ev2: ['EV2 42,2 kWh 107 kW', 'suv', 161, 8.7, 144, 250, 1545, 'D', 5.3, 0, ''],
  m_kia_ev5: ['EV5 Air 64,2 kWh 2WD 160 kW', 'suv', 185, 8.5, 215, 310, 1910, 'D', 5.87, 0, ''],
  m_omoda_e5: ['Omoda E5 Comfort BEV 150 kW', 'suv', 172, 7.2, 201, 340, 1785, 'D', 5.45, 0, ''],
  m_hyundai_ioniq_hybrid: ['Ioniq híbrido 1.6 GDI DCT', 'sedan', 185, 10.8, 139, 265, 1436, 'D', 5.3, 0, ''],
  m_hyundai_sonata: ['Sonata híbrido 2.0 GDI DN8 (2020-2023)', 'sedan', 190, 8.5, 192, 300, 1601, 'D', 5.5, 0, 'van'],
  m_chery_arrizo_5: ['Arrizo 5 1.5 DVVT CVT', 'sedan', 180, 13.1, 115, 141, 1265, 'D', 5.65, 0, 'g'],
  m_chevrolet_aveo: ['Aveo sedán 1.5 manual (2024)', 'sedan', 160, 12.5, 98, 140, 1140, 'D', 5.3, 0, 'a'],
  m_kia_rio: ['Rio sedán 1.4 MPI manual', 'sedan', 185, 12.2, 99, 135, 1150, 'D', 0, 0, ''],
  m_kia_soluto: ['Soluto 1.4 manual', 'sedan', 170, 12, 94, 132, 1036, 'D', 5.2, 0, 'a'],
  m_mazda_3: ['Mazda 3 sedán 2.0 e-Skyactiv G', 'sedan', 211, 9.1, 153, 200, 1391, 'D', 5.3, 0, 'va'],
  m_renault_logan: ['Logan 1.6 16V manual', 'sedan', 184, 11, 111, 156, 1082, 'D', 5.3, 0, ''],
  m_toyota_yaris: ['Yaris sedán 1.5', 'sedan', 182, 11.8, 106, 140, 1130, 'D', 5.5, 0, ''],
  pol_cerato: ['Cerato sedán 1.6 MPI manual (2018-2022)', 'sedan', 200, 10.6, 126, 155, 1281, 'D', 5.3, 0, ''],
  m_chery_tiggo_2_pro: ['1.5 gasolina MT Luxury, 2022', 'suv', 170, 13.2, 105, 135, 1260, 'D', 5.25, 0, ''],
  m_chery_tiggo_4_pro: ['1.5 turbo mild hybrid CVT, 2023', 'suv', 180, 10.5, 145, 230, 1364, 'D', 0, 0, ''],
  m_chevrolet_groove: ['1.5 gasolina MT LTZ, RS, 2026', 'suv', 160, 14.1, 98, 143, 1260, 'D', 5.35, 0, ''],
  m_chevrolet_spark: ['Spark GT 1.2 gasolina MT, 2013-2019', 'hatch', 164, 12.1, 80.5, 108, 966, 'D', 4.95, 0, ''],
  m_dongfeng_mage: ['1.5 turbo gasolina DCT, 2025-2026', 'suv', 190, 8.2, 194, 305, 1480, 'D', 0, 0, ''],
  m_haval_h6: ['2.0 turbo gasolina DCT 4x4 Supreme, 2021', 'suv', 204.6, 9.6, 187, 345, 1700, '4', 0, 0, ''],
  m_hyundai_tucson: ['NX4 2.0 gasolina AT 4x2, 2023-2025', 'suv', 181, 11.4, 154, 192, 1530, 'D', 5.9, 0, ''],
  m_kia_seltos: ['1.5 gasolina, 2026', 'suv', 170, 12.1, 114, 144, 1270, 'D', 5.3, 0, 'vk'],
  m_kia_sportage: ['NQ5 2.0 gasolina AT 4x2, 2022-2025', 'suv', 181, 11.4, 154, 192, 1538, 'D', 5.7, 0, ''],
  m_mazda_cx_5: ['2.0 Skyactiv-G AT 4x2', 'suv', 188, 10.3, 156, 200, 1505, 'D', 5.5, 0, ''],
  m_nissan_kicks: ['1.6 gasolina CVT, 2021-2026', 'suv', 175, 12, 118, 152, 1152, 'D', 5.1, 0, ''],
  m_nissan_x_trail: ['T33 2.5 gasolina CVT 4x4, 2022-2025', 'suv', 190, 8.9, 181, 244, 1668, '4', 5.55, 0, 'va'],
  m_renault_duster: ['II 1.6 gasolina MT 4x2, 2021-2026', 'suv', 172, 12.1, 114, 156, 1256, 'D', 5.45, 0, ''],
  m_suzuki_fronx: ['1.5 gasolina MT, 2023-2025', 'suv', 175, 12.3, 103, 138, 1010, 'D', 4.8, 0, ''],
  m_suzuki_swift: ['1.2 gasolina MT, 2017-2020', 'hatch', 180, 11.9, 90, 120, 915, 'D', 4.8, 0, ''],
  m_toyota_corolla_cross: ['1.8 híbrido e-CVT, 2023', 'suv', 170, 13, 120, 142, 1400, 'D', 5.5, 0, ''],
  m_toyota_fortuner: ['2.7 gasolina MT 4x4, 2019', 'suvg', 175, 12.4, 163, 245, 2010, '4', 5.8, 0, ''],
  m_toyota_raize: ['1.0 turbo gasolina CVT 4x2', 'suv', 180, 9.6, 98, 140, 1035, 'D', 4.9, 0, 'v'],
  m_swm_g01: ['1.5 turbo gasolina, 2022', 'suv', 180, 10.3, 154, 230, 1520, 'D', 0, 0, ''],
  m_chevrolet_d_max: ['3.0 turbodiésel MT 4x4 cabina doble (Isuzu D-Max 163 CV)', 'pickup', 175, 13, 161, 360, 1915, '4', 6.4, 0, 'a'],
  m_great_wall_poer: ['2.0 turbodiésel 4x4, 2025', 'pickup', 165, 13.5, 161, 400, 2100, '4', 6.55, 0, 'va'],
  m_toyota_hilux: ['2.8 turbodiésel AT 4x4 cabina doble, 2020-2024', 'pickup', 175, 10.1, 201, 500, 2200, '4', 6.4, 0, ''],
  m_dongfeng_z9: ['2.3 turbodiésel AT 4x4, 2026', 'pickup', 170, 12, 190, 500, 2280, '4', 6.75, 100, 'a'],
  m_ford_f_150: ['5.0 V8 gasolina AT 4x4 SuperCrew, 2021-2026', 'pickup', 172, 6.4, 400, 556, 2274, '4', 7.3, 0, 'a'],
  pol_tasman: ['2.2 turbodiésel AT 4x4, 2026', 'pickup', 185, 10.4, 207, 440, 2065, '4', 6.17, 0, ''],
  m_ceibo_chongon: ['Chevrolet Tahoe 5.3 V8 gasolina AT 4x4, 2024', 'suvg', 183, 8, 355, 518, 2568, '4', 6.05, 0, 'va'],
  m_vw_escarabajo: ['1300 gasolina MT 44 PS, 1970-1973', 'clasico', 125, 25, 43, 86, 800, 'T', 0, 0, 'a'],
  m_chevrolet_vitara: ['1.6 8v gasolina MT 4x4 3 puertas, 1988-1995', 'clasico', 144, 15, 79, 127, 1020, '4', 0, 0, ''],
  m_ford_mustang_gt: ['Mustang GT 5.0 V8 Coyote, MT 6 velocidades, séptima generación, 2024', 'sedan', 250, 5.3, 446, 540, 1733, 'T', 6.1, 0, ''],
  m_chevrolet_impala_64: ['Impala Sport Coupe 1964, V8 327 Turbo-Fire de 300 hp, automática Powerglide de 2 marchas', 'clasico', 185, 9.5, 300, 488, 1690, 'T', 6.7, 0, 'vak'],
  m_datsun_1200: ['Datsun 1200 de balde largo (GB120), A12 1.2 gasolina, MT 4 velocidades, 1973', 'clasico', 140, 18, 67, 95, 705, 'T', 4.6, 0, 'az', { cz: 50, cl: 60, cmax: 500 }],
  m_datsun_1200_chatarrera: ['Datsun 1200 de balde largo (GB120), A12 1.2 gasolina, MT 4 velocidades, vieja y con chatarra en el balde', 'clasico', 140, 18, 67, 95, 705, 'T', 4.6, 0, 'az', { cz: 50, cl: 60, cmax: 500 }],
  m_datsun_1200_cocos: ['Datsun 1200 de balde largo (GB120), A12 1.2 gasolina, MT 4 velocidades, con cocos y sacos en el balde', 'clasico', 140, 18, 67, 95, 705, 'T', 4.6, 0, 'az', { cz: 50, cl: 60, cmax: 500 }],
  m_lada_niva: ['VAZ-2121 1600 gasolina MT 4 velocidades, 4x4 permanente con reductora, 1977-1993', 'clasico', 132, 23, 78, 120, 1150, '4', 5.5, 58, ''],
  m_toyota_land_cruiser_fj40: ['FJ40 techo duro, 2F 4.2 gasolina de 6 cilindros, MT 4 velocidades, 4x4 con reductora, 1975-1978', 'clasico', 130, 20, 135, 271, 1710, '4', 5.3, 0, 'ap'],
  m_jeep_cj_5_v8: ['CJ-5 de 1977, V8 304 (5.0) gasolina, MT 3 velocidades, 4x4 con reductora', 'clasico', 140, 12.5, 121, 296, 1209, '4', 5, 0, 'vankp'],
  m_chevrolet_blazer_k5: ['Blazer K5 Silverado V10, 350 V8 5.7 gasolina, 4x4 con reductora, 1987', 'clasico', 160, 10.3, 210, 407, 1986, '4', 6, 0, 'vngp'],
  m_ford_f_350: ['F-350 Crew Cab 4x4 de balde largo, V8 7.3 turbodiésel Power Stroke, 1994', 'pickup', 150, 17, 210, 576, 3110, '4', 8.4, 0, 'vakgpcz', { cz: 82, cl: 110, cmax: 1617 }],
  m_chevrolet_c10_silverado: ['C10 Silverado de cabina simple y balde corto, 350 V8 5.7 gasolina, automática de 3 velocidades, 1979', 'clasico', 160, 11.5, 165, 366, 1640, 'T', 6, 0, 'vapg'],
  m_aymesa_andino: ['1.256 cc gasolina MT 4 velocidades (GM BTV), 1973-1976', 'clasico', 95, 45, 37, 78, 750, 'T', 0, 0, 'vankt'],
  m_aymesa_condor: ['Aymesa Cóndor 1.4 gasolina con carburador, MT 4 velocidades, 1980', 'clasico', 143, 16.5, 63, 101, 836, 'T', 4.6, 0, 'a'],
  m_suzuki_forsa_1: ['1.0 G10 gasolina MT, 1986-1988', 'clasico', 145, 15.9, 49, 75, 670, 'D', 0, 0, ''],
  m_kia_pregio: ['2.7 diésel MT, 1997-2004', 'van', 140, 22, 82, 172, 1774, 'T', 0, 0, 'a'],
  bus_urbano: ['Mercedes-Benz OF 1721 (153 kW) carrozado urbano de 12 m', 'bus', 111, 59.6, 205, 780, 9800, 'T', 12.2, 37, 'akz', { cz: 115, cl: 135, cmax: 5600 }],
  metro2: ['Volvo B7R 4x2 (D7E, 213 kW) carrozado alimentador de 12 m', 'bus', 100, 0, 286, 1200, 11500, 'T', 11, 0, 'avkgz', { cz: 110, cl: 130, cmax: 5600, a50: 10.6 }],
  metro: ['Volvo B12M, B340M articulado de 18 m (DH12, 340 hp)', 'bus', 85, 0, 340, 1700, 17000, 'T', 11.5, 25, 'avnkgpz', { cz: 110, cl: 130, cmax: 11200, a50: 12.2 }],
  m_ford_f_600: ['Ford F-600 1977, V8 361 FT a gasolina, caja de 5 marchas, con cajón de madera', 'camion', 105, 45.8, 140, 339, 4200, 'T', 8, 0, 'avkcgz', { cz: 95, cl: 145, cmax: 4500 }],
  m_chiva_fiestera: ['Chiva sobre chasis Ford F-600 (V8 361) con carrocería abierta', 'bus', 80, 0, 140, 339, 5200, 'T', 8, 0, 'avkcgz', { cz: 125, cl: 160, cmax: 2450, a50: 11.3 }],
  m_chevrolet_kodiak_4x4: ['Chevrolet Kodiak C70 de los 80, Cat 3208 V8 diésel de 10,4 L, con balde y pasada a tracción en las cuatro', 'camion', 110, 27, 214, 655, 4700, '4', 7.6, 0, 'vakctgz', { cz: 98, cl: 125, cmax: 3000 }],
  m_chevrolet_kodiak_volqueta: ['Chevrolet Kodiak C70 de los 80, Cat 3208 V8 diésel de 10,4 L (214 hp), con tolva de unos 5 m³', 'camion', 100, 36, 214, 655, 6300, 'T', 7.8, 0, 'vakcgz', { cz: 105, cl: 142, cmax: 6200 }],
  m_chevrolet_kodiak_tanquero: ['Chevrolet Kodiak C70 de los 80, Cat 3208 V8 diésel de 10,4 L (177 hp), con tanque de agua de unos 1300 galones', 'camion', 95, 44, 177, 540, 6100, 'T', 7.8, 0, 'vakcgz', { cz: 104, cl: 130, cmax: 5600 }],
  m_hino_dutro_furgon: ['Hino Dutro de la serie 300, N04C turbodiésel de 4 litros, caja de 6 marchas, con furgón de aluminio', 'camion', 115, 20, 150, 420, 3150, 'T', 6.3, 44, 'vakcgz', { cz: 96, cl: 132, cmax: 3350 }],
  m_hino_dutro_gas: ['Hino Dutro de la serie 300, N04C turbodiésel de 4 litros, caja de 6 marchas, con jaula para cilindros de gas', 'camion', 110, 20, 150, 420, 3000, 'T', 6.3, 44, 'vakcgz', { cz: 92, cl: 115, cmax: 4000 }],
  m_hino_dutro_cerdos: ['Hino Dutro de la serie 300, N04C turbodiésel de 4 litros, caja de 6 marchas, con jaula de dos pisos para cerdos', 'camion', 110, 20, 150, 420, 3300, 'T', 6.3, 44, 'vakcgz', { cz: 104, cl: 126, cmax: 3200 }],
  camion: ['Hino GD8JLSA (7,7 L, 247 hp) con furgón', 'camion', 115, 31.4, 247, 739, 5800, 'T', 8.5, 0, 'avkcgz', { cz: 105, cl: 170, cmax: 7400 }],
  volqueta: ['Hino GH 1826, GH8J 4x2 (191 kW) con tolva de 8 m³', 'camion', 111, 36.8, 256, 794, 8100, 'T', 10.1, 54, 'akcz', { cz: 110, cl: 160, cmax: 9900 }],
  mixer: ['Foton Auman 3535 6x4 (350 hp) con tambor de 8 m³', 'camion', 90, 0, 350, 1800, 13000, 'T', 8.3, 0, 'avkcgz', { cz: 135, cl: 195, cmax: 18800, a50: 11 }],
  tracto: ['Hino SS1EKSA 6x4 (12,9 L, 473 hp) con plataforma y contenedor de 40 pies', 'camion', 125, 37.2, 473, 2157, 14800, 'T', 7, 0, 'akcgz', { cz: 105, cl: 195, cmax: 33200 }],
  basura: ['Hino GH 1826 4x2 con caja compactadora trasera Heil PT1000 de 20 yd³', 'camion', 111, 54.6, 256, 794, 10865, 'T', 10.1, 54, 'acz', { cz: 140, cl: 165, cmax: 7100 }],
  cisterna: ['Autobomba sobre Freightliner M2 (Cummins L9, 360 hp) con tanque de 1000 galones', 'camion', 105, 34.8, 360, 1560, 11800, 'T', 10, 0, 'avnkcgz', { cz: 130, cl: 150, cmax: 5300 }],
  ambulancia: ['Hyundai H350 Cargo L2 2.5 CRDi 150 PS equipado como ambulancia', 'van', 170, 19.4, 148, 373, 2850, 'T', 6, 0, 'akcz', { cz: 78, cl: 85, cmax: 650 }],
  moto_policia: ['Suzuki DR 650 SE (644 cc)', 'moto', 160, 5.4, 43, 54, 166, 'T', 0, 0, 'az', { cz: 56, cl: 80, cmax: 191 }],
  moto_civil: ['Shineray XY200GY-5 (200 cc doble propósito)', 'moto', 95, 0, 15, 15, 128, 'T', 0, 0, 'ahnz', { cz: 52, cl: 80, cmax: 150, a50: 5.5 }],
  mototaxi: ['Bajaj RE 4S a gasolina (ficha de Ecuador)', 'mototaxi', 65, 0, 10.2, 17, 362, 'T', 2.88, 0, 'az', { cz: 52, cl: 68, cmax: 310, a50: 14.6 }],
  chocon: ['Carro chocón de pista eléctrica para 2 adultos (1,2 kW)', 'chocon', 12.6, 0, 1.6, 15, 200, 'D', 1, 0, 'ntgz', { cz: 35, cl: 48, cmax: 140 }],
  circo_casa: ['Motorhome clase C sobre Ford E-450 7.3 V8, tipo Winnebago 25B de 8 m', 'camion', 130, 14.8, 350, 610, 5300, 'T', 8, 0, 'avnkcgz', { cz: 115, cl: 125, cmax: 1277 }],
  circo_semi: ['Camión rígido pesado Hino GH 1826 4x2 con carrocería alta de circo', 'camion', 111, 46.5, 256, 794, 8500, 'T', 10.1, 54, 'akcz', { cz: 125, cl: 205, cmax: 9500 }],
};

// ---------- de lo real al juego ----------
// Cada clase: cg real, cm · kcg: por cuánto se multiplica · agarre, g · freno, m · acel, % · pend, % · hc y hp: a qué alto van la
// carga y la gente, cm (en los que traen { cz, cl } sale de ahí)
const CLASE = {
  sedan: { cg: 54.5, kcg: 0.77, agarre: 1.45, freno: 5.6, acel: 150, pend: 32, hc: 45, hp: 55 },
  hatch: { cg: 53, kcg: 0.77, agarre: 1.42, freno: 5.5, acel: 150, pend: 32, hc: 45, hp: 55 },
  suv: { cg: 64.5, kcg: 0.77, agarre: 1.33, freno: 6, acel: 150, pend: 34, hc: 60, hp: 65 },
  suvg: { cg: 75, kcg: 0.8, agarre: 1.2, freno: 6.7, acel: 150, pend: 62, hc: 75, hp: 80 },
  pickup: { cg: 72, kcg: 0.8, agarre: 1.12, freno: 7.1, acel: 150, pend: 68, hc: 105, hp: 85 },
  van: { cg: 78, kcg: 0.85, agarre: 1.05, freno: 7.6, acel: 165, pend: 32, hc: 80, hp: 85 },
  clasico: { cg: 54, kcg: 0.77, agarre: 1.1, freno: 7.4, acel: 115, pend: 36, hc: 50, hp: 55 },
  camion: { cg: 110, kcg: 0.9, agarre: 0.82, freno: 9.2, acel: 185, pend: 32, hc: 180, hp: 130 },
  bus: { cg: 115, kcg: 0.9, agarre: 0.84, freno: 9, acel: 185, pend: 28, hc: 160, hp: 160 },
  moto: { cg: 55, kcg: 0.8, agarre: 1.35, freno: 6, acel: 120, pend: 60, hc: 80, hp: 80 },
  mototaxi: { cg: 52, kcg: 0.9, agarre: 0.92, freno: 7.8, acel: 170, pend: 22, hc: 70, hp: 70 },
  chocon: { cg: 35, kcg: 0.9, agarre: 1.1, freno: 6, acel: 300, pend: 10, hc: 38, hp: 38 },
};
// Lo propio de un vehículo del juego. de: de qué ficha real sale · x: carga que se le ve encima, además de la suya · lo demás,
// valores de juego que no son los de la fórmula
const AJUSTE = {
  // el carro del personaje: un poco más vivo que el mismo modelo en la calle
  propio: { de: 'm_deepal_s05', acel: 165 },
  // los clásicos y los de tierra
  m_vw_escarabajo: { cg: 40, pend: 42, giro: 4.7 }, // el motor sobre las ruedas que empujan: sube bien
  m_chevrolet_vitara: { cg: 47, pend: 70, giro: 4.3 },
  m_chevrolet_vitara_4x4: { de: 'm_chevrolet_vitara', vmax: 105, kg: 1180, cg: 72, agarre: 0.98, freno: 8.8, pend: 85, giro: 5.2 }, // levantado, con llantas de barro
  m_lada_niva: { cg: 44, agarre: 1.04, freno: 7.9, pend: 88, giro: 4.7 }, // siempre en las cuatro y con reductora: despacio, trepa casi todo
  m_toyota_land_cruiser_fj40: { cg: 47, agarre: 0.95, freno: 8.6, pend: 94, giro: 4.9 }, // alto, pesado y de tambores; en la baja trepa más que ninguno
  m_jeep_cj_5_v8: { cg: 42, agarre: 0.92, freno: 8.2, pend: 92, giro: 4.4 }, // corto, liviano y con fuerza de sobra: dobla cerrado, salta y trepa casi como el FJ40
  m_chevrolet_blazer_k5: { cg: 64, agarre: 0.96, freno: 8.4, pend: 92, giro: 5.5, acel: 125 }, // levantada y con llantas de barro: mucha fuerza, pero alta y pesada
  m_ford_f_350: { cg: 66, agarre: 0.92, freno: 9.2, pend: 82, giro: 6.6, acel: 135 }, // larga, levantada y de más de tres toneladas: fuerza de sobra desde abajo, pero dobla abierto y frena largo
  m_chevrolet_c10_silverado: { cg: 38, agarre: 1.08, freno: 7.3, giro: 5.3, acel: 130, pend: 36 }, // bajada y con llantas anchas: pegada al piso, pero con el balde vacío se va de cola
  m_aymesa_andino: { cg: 52, agarre: 1.02, pend: 38, giro: 4.7 },
  m_aymesa_condor: { vmax: 120, cg: 34, agarre: 1.14, freno: 7.2, giro: 4.3, pend: 38 }, // cupé liviano, de rally: bajo y vivo en la curva, de cola suelta y con poco motor
  m_suzuki_forsa_1: { cg: 38, giro: 3.9 },
  m_suzuki_forsa_1_tuneado: { de: 'm_suzuki_forsa_1', vmax: 160, acel: 150, hp: 115, nm: 130, kg: 690, cg: 28, agarre: 1.62, freno: 4.9, giro: 4.2 }, // bajo, con otro motor y llantas anchas
  m_ford_mustang_gt: { cg: 28, agarre: 1.55, freno: 4.8, giro: 4.9, acel: 130, pend: 38 }, // deportivo: pegado al piso, con llantas anchas y frenos grandes
  m_chevrolet_impala_64: { cg: 38, agarre: 1.06, freno: 7.6, giro: 5.5, acel: 125, pend: 34 }, // largo y blando: dobla abierto, se mece y de tambores frena largo
  m_datsun_1200: { cg: 32, agarre: 0.98, freno: 7.6, giro: 4.2, pend: 38 }, // liviana y de cola suelta: viva en lo lento, de poca punta
  m_datsun_1200_chatarrera: { vmax: 88, hp: 50, nm: 82, kg: 725, carga: 320, cg: 35, agarre: 0.9, freno: 9, giro: 4.5, pend: 30 }, // motor cansado, llantas lisas y el balde lleno de fierros
  m_datsun_1200_cocos: { vmax: 95, hp: 58, nm: 88, carga: 450, cg: 31, agarre: 0.9, freno: 8.3, giro: 4.4, pend: 31 }, // unos 200 cocos y dos sacos: pesa bastante más que vacía
  m_ford_f_600: { acel: 125, freno: 11.5, agarre: 0.78 },
  m_chevrolet_kodiak_4x4: { acel: 85, freno: 10, agarre: 0.88, pend: 66 }, // alta y pesada, pero sube por donde los otros camiones no
  m_chevrolet_kodiak_volqueta: { carga: 1500, acel: 105, freno: 11.5, agarre: 0.79, pend: 30 }, // casi vacía: se le ve el fondo a la tolva
  m_chevrolet_kodiak_tanquero: { carga: 5000, gente: 2, acel: 135, freno: 11.8, cg: 84, agarre: 0.7, pend: 27 }, // lleno de agua: se ladea bastante, pero no se vuelca solo por doblar
  // las Hino Dutro son angostas y van cargadas arriba: el chasis, con el peso bien abajo, para que se ladeen sin volcarse solas al doblar
  m_hino_dutro_furgon: { carga: 900, acel: 100, freno: 9.6, cg: 55, agarre: 0.76, pend: 34 }, // a medio repartir: el más vivo de los camiones
  m_hino_dutro_gas: { carga: 3600, gente: 3, acel: 120, freno: 11, cg: 50, agarre: 0.68, pend: 28 }, // tres pisos de cilindros: pesado y de frenada larga
  m_hino_dutro_cerdos: { carga: 2000, acel: 110, freno: 10.5, cg: 52, agarre: 0.68, pend: 30 }, // dos pisos de chanchos: la carga va alta y se ladea
  m_chiva_fiestera: { gente: 35, acel: 140, freno: 12, agarre: 0.74, pend: 24 },
  // el gusanito (gusanito.js): el chasis y el motor del FJ40 con carrocería liviana (1,5 t) y tres vagones de 350 kg, lleno: el que maneja y 32
  // pasajeros, casi 5 t. Preparado para que salga con ganas aun así; vacío (menos gente en el panel) sale mucho más rápido y frena más corto
  gusanito: { de: 'm_toyota_land_cruiser_fj40', gente: 33, kg: 2550, vmax: 88, acel: 180, cg: 44, agarre: 0.84, freno: 9.6, pend: 34, giro: 4.9 },
  // los que van llenos
  expreso: { de: 'm_kia_pregio', gente: 15 },
  bus_urbano: { gente: 80 }, metro2: { gente: 80 }, metro: { gente: 160, pend: 22 },
  ambulancia: { gente: 3, carga: 300, acel: 200, freno: 7.2 },
  muni_dmax: { gente: 6 }, mil_poer: { gente: 6 }, blanca: { gente: 4 },
  mis_tahoe: { de: 'm_ceibo_chongon', gente: 2 },
  mototaxi: { gente: 3, vmax: 62 },
  // los de carga. El tráiler pesa 14,8 t sin contenedor; con él, unas 18 t más
  camion: { carga: 5000 }, volqueta: { carga: 7000 }, mixer: { carga: 12000 }, basura: { carga: 4500, gente: 3 }, cisterna: { carga: 4800, gente: 3 },
  rig_box: { de: 'tracto', carga: 18000 }, rig_box20: { de: 'tracto', carga: 14000 }, rig_van: { de: 'tracto', carga: 12000 }, rig_flat: { de: 'tracto', carga: 0 },
  circo_semi: { carga: 5000, gente: 2 }, circo_casa: { carga: 400, gente: 3, acel: 130 },
  chocon: { vmax: 20 }, moto_civil: { acel: 170 }, moto: { de: 'moto_civil', acel: 170 }, // más viva que la de verdad, para colarse entre los carros
  // las formas sencillas de antes (salen si no baja la lista de modelos)
  sedan: { de: 'm_chevrolet_aveo' }, taxi: { de: 'm_kia_soluto' }, compact: { de: 'm_chevrolet_spark' }, pickup: { de: 'm_toyota_hilux' },
};
// de qué modelo real son los que en el juego van con otra pinta
const DE = { pol_sportage: 'm_kia_sportage', pol_z9: 'm_dongfeng_z9', mil_poer: 'm_great_wall_poer', cnel_poer: 'm_great_wall_poer', muni_dmax: 'm_chevrolet_d_max', mis_gris: 'm_toyota_hilux' };
const CARGA_HILUX = { cajas: 450, viveres: 600, platanos: 800 }; // lo que se ve en el balde, kg

// La clave de sus ajustes: la misma para todas las pintas de un mismo vehículo
const TRAILER = { trailer40: 'rig_box', trailer20: 'rig_box20', trailerVan: 'rig_van' };
export function claveDe(type, t = {}) {
  if (type === 'm_deepal_propio') return 'propio';
  if (TRAILER[type]) return TRAILER[type];
  if (/^camion_p\d+$/.test(type)) return 'camion';
  if (/^metro2_/.test(type)) return 'metro2';
  if (/^(taxi|blanca)_p\d+$/.test(type) && t.model) return t.model.id; // son los mismos de la calle
  if (/^(rig_|mixer|volqueta|circo_|chocon|moto$)/.test(t.group || '')) return t.group;
  return type.replace(/_tx$/, '').replace(/^(m_toyota_hilux)_\w+$/, '$1');
}
// la fila de REAL que le toca, o null si nadie la ha investigado todavía
export function realDe(clave) {
  const id = (AJUSTE[clave] && AJUSTE[clave].de) || DE[clave] || clave;
  return Object.hasOwn(REAL, id) ? { id, d: REAL[id] } : null;
}
export const tieneFicha = (type, t) => !!realDe(claveDe(type, t));

const cla = (v, a, b) => Math.max(a, Math.min(b, v));
const red = (v, s) => { const n = Math.round(v / s) * s; return +n.toFixed(3); };
// sin ficha: lo que se puede deducir de su tipo (el vehículo recién agregado se maneja igual, con lo de su clase)
function supuesto(t) {
  const m = t.mass || 1, sil = t.model ? t.model.sil : '', c = t.W < 1 ? 'moto' : t.H > 2.4 ? 'camion' : sil === 'p' ? 'pickup' : sil === 'x' ? 'suvg' : sil === 'u' ? 'suv' : sil === 'h' ? 'hatch' : 'sedan';
  const kg = Math.round((c === 'camion' ? 2600 : 1250) * m), hp = Math.round((kg / 1000) * (c === 'camion' ? 22 : 90));
  return ['', c, 170, 0, hp, Math.round(hp * (c === 'camion' ? 3.2 : 1.4)), kg, c === 'camion' || c === 'moto' ? 'T' : c === 'pickup' ? '4' : 'D', 0, 0, 'vahnkctgpz'];
}

// Los valores de fábrica del juego: { vmax, hp, nm, acel, kg, carga, gente, cg, trac, pend, agarre, freno, giro }
const FAB = new Map();
export function deFabrica(clave, t = {}) {
  let f = FAB.get(clave);
  if (f) return f;
  const r = realDe(clave), d = r ? r.d : supuesto(t), [, cl, v, , hp, nm, kg, trac, giro, pend, , e] = d, c = CLASE[cl], { de, ...mio } = AJUSTE[clave] || {};
  const pt = (hp / kg) * 1000, grande = cl === 'camion' || cl === 'bus', auto = !grande && cl !== 'moto' && cl !== 'mototaxi' && cl !== 'chocon';
  f = {
    // la mitad de lo que se pasa de 100, y algo más o menos según cuánto empuja cada kilo
    vmax: auto ? Math.min(v, 95 + 0.5 * (v - 100) + cla((pt - 80) * 0.12, -5, 35)) : grande ? 45 + 0.45 * v : cl === 'moto' ? Math.min(v, 75 + 0.4 * v) : v,
    hp, nm, acel: c.acel, kg, carga: 0, gente: 1,
    cg: (e ? e.cz : c.cg) * c.kcg - (t.ev && auto ? 4 : 0), // la batería va en el piso
    trac,
    pend: pend ? Math.min(pend, cl === 'pickup' ? 78 : grande ? 34 : 55) : trac === '4' ? Math.max(c.pend, 50) : c.pend + (auto ? cla((pt - 70) * 0.07, -2, 9) : 0),
    agarre: c.agarre + (auto ? cla((pt - 95) * 0.0011, -0.05, 0.17) : 0),
    freno: c.freno - (auto ? cla((pt - 95) * 0.004, -0.2, 0.6) : 0),
    // despacio y en calles angostas: un poco más cerrado que el de verdad
    giro: grande ? (giro || 9) * 0.62 : cl === 'moto' ? 2.6 : cl === 'mototaxi' ? 2.9 : cl === 'chocon' ? 1.8 : giro ? 4.2 + (giro - 4.8) * 0.6 : 4.4 + Math.max(0, (t.L || 4.4) - 4.4) * 0.45,
    ...mio,
  };
  // un carro común no se vuelca solo por doblar: su peso, tan bajo como haga falta para el ancho que tiene
  if (auto && !('cg' in mio) && ['sedan', 'hatch', 'suv'].includes(cl) && t.W) f.cg = Math.min(f.cg, (80 * (t.W / 2 - 0.12)) / f.agarre);
  for (const p of PARAMS) if (p.s) f[p.k] = cla(red(f[p.k], p.s), p.min, p.max);
  FAB.set(clave, f);
  return f;
}
// deja un valor dentro de lo que se puede (null: no vale)
export function limpiaManejo(k, v) {
  const p = PAR[k];
  if (!p) return null;
  if (p.op) return p.op.some(([o]) => o === v) ? v : null;
  if (v === null || v === '' || typeof v === 'boolean' || !Number.isFinite(+v)) return null;
  return cla(red(+v, p.s), p.min, p.max);
}
// el dato de verdad de un parámetro, para el panel: { v, est } (est: es una estimación); null: no hay
const LETRA = { vmax: 'v', hp: 'h', nm: 'n', kg: 'k', trac: 't', giro: 'g', pend: 'p', cg: 'z' }, COL = { vmax: 2, hp: 4, nm: 5, kg: 6, trac: 7, giro: 8, pend: 9 };
export function realParam(clave, k) {
  const r = realDe(clave);
  if (!r || !LETRA[k]) return null;
  const v = k === 'cg' ? (r.d[11] ? r.d[11].cz : CLASE[r.d[1]].cg) : r.d[COL[k]];
  return v ? { v, est: k === 'cg' || r.d[10].includes(LETRA[k]) } : null;
}
// los de ahora: los de fábrica y, encima, lo cambiado en el panel
export function valoresDe(clave, t) {
  const f = { ...deFabrica(clave, t) }, m = adminPrefs.manejo(clave);
  if (m) for (const k in m) { const v = limpiaManejo(k, m[k]); if (v !== null) f[k] = v; }
  return f;
}

// ---------- lo que usa la física ----------
// La ficha lista de un tipo de vehículo, con su carga y su gente ya sumadas
const LISTAS = new Map();
adminPrefs.onChange((k) => { if (k.startsWith('manejo:')) LISTAS.clear(); });
export function fichaDe(type, t) {
  let f = LISTAS.get(type);
  if (!f) LISTAS.set(type, (f = arma(type, t)));
  return f;
}
export function arma(type, t, v = null) {
  const clave = claveDe(type, t);
  v = v || valoresDe(clave, t);
  const r = realDe(clave), d = r ? r.d : supuesto(t), c = CLASE[d[1]], e = d[11], k = c.kcg;
  const x = (t.carga && CARGA_HILUX[t.carga]) || 0, carga = v.carga + x, gente = v.gente * PERSONA, masa = v.kg + carga + gente;
  // la carga va arriba: a qué alto, para que lleno quede donde de verdad queda
  const alto = e && e.cmax ? ((e.cl * (d[6] + e.cmax) - e.cz * d[6]) / e.cmax) * k : 0, hc = alto || c.hc, hp = alto || c.hp;
  const w = masa / 1500;
  return {
    clave, tipo: d[1], v, masa, vacio: v.kg + PERSONA, carga, gente: v.gente,
    max: v.vmax / 3.6,
    par: (v.nm * (t.ev ? 38 : d[1] === 'camion' || d[1] === 'bus' ? 55 : 44) * v.acel) / 100, // empuje al arrancar, N
    pot: (v.hp * 745.7 * v.acel) / 100, // W
    ev: !!t.ev,
    cg: (v.kg * v.cg + carga * hc + gente * hp) / masa / 100,
    trac: v.trac === 'D' ? 2 : v.trac === 'T' ? 0 : 1,
    pend: v.pend / 100, mu: v.agarre,
    frena: (96.5 / v.freno) * Math.pow((v.kg + PERSONA) / masa, 0.4), // m/s²; lleno frena más largo
    giro: v.giro, cierra: deFabrica(clave, t).giro / v.giro, // cuánto más cerrado que el de fábrica
    volante: cla(1 / Math.sqrt(0.6 + 0.4 * Math.min(8, w)), 0.5, 1.15) * ((t.man && t.man.volante) || 1),
  };
}
// Lo que empuja el motor a esa velocidad, m/s²: al arrancar manda el torque, y de ahí en adelante la potencia, que se reparte
// entre más metros. Cerca de la máxima se acaba. max, k: con el motor golpeado baja.
export function empuje(f, v, max = f.max, k = 1) {
  v = Math.max(0, v);
  const a = Math.min(f.par, f.pot / Math.max(0.5, v)) / f.masa, q = v / max;
  return Math.max(0, a * k * (1 - q * q * q * q * q * q) + (q < 1 ? 0.0011 * v * v : 0)); // y lo que se lleva el aire
}
// en una cuesta: por debajo de su límite siempre sale; pasado, el empuje no alcanza a sostenerlo (s: seno de la subida)
export function enCuesta(f, a, s, v, gas = 1) {
  if (s <= 0.02) return a;
  const tan = s / Math.sqrt(Math.max(0.01, 1 - s * s)), pasa = cla((tan / f.pend - 1) / 0.12, 0, 1);
  a = Math.max(a, (G * s + 1.1) * gas * cla(1.6 - Math.abs(v) / 5, 0, 1));
  return pasa ? Math.min(a, (G * s * (0.72 + (1 - pasa) * 0.5)) * gas) : a;
}
// 0 a 100 km/h (o a lo que llegue), en segundos y sin contar que patine: para el panel
export function ceroA(f, kmh) {
  if (f.max * 3.6 <= kmh * 1.02) return null;
  let v = 0, s = 0;
  const g = Math.min(f.mu, 1.6) * G * (f.trac === 1 ? 0.95 : 0.55);
  while (v < kmh / 3.6 && s < 120) { v += (Math.min(g, empuje(f, v)) - 0.0011 * v * v) * 0.02; s += 0.02; }
  return s < 120 ? s : null;
}
// la máxima del vehículo que maneja el jugador; los demás, la de su tipo (el motor que se oye, la aguja)
export const maxDe = (v) => (v.driver === 'player' ? fichaDe(v.type, v.t).max : v.t.max);
