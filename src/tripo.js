// Los vehículos hechos para el juego con Tripo (a partir de las láminas y fotos de Oswaldo) y con qué ficha salen en el
// panel de administración (admin.js), donde van juntos en un grupo propio.
// Clave: el archivo en public/carros3d (sin .json). Valor: sus fichas, 'car:<modelo de la calle>' o 'veh:<tipo>'.
// Al agregar un vehículo nuevo hay que ponerlo aquí: si se olvida, pipeline/smoke-panel.mjs falla y lo nombra.
export const TRIPO = {
  m_deepal_s05: ['car:m_deepal_s05', 'veh:propio'],
  m_chevrolet_tahoe: ['veh:mis_tahoe'],
  m_haval_h6: ['car:m_haval_h6'],
  m_great_wall_ora_5: ['car:m_great_wall_ora_5'],
  m_hyundai_sonata: ['car:m_hyundai_sonata'],
  m_chevrolet_d_max: ['car:m_chevrolet_d_max'],
  m_dongfeng_z9: ['car:m_dongfeng_z9'],
  m_kia_pregio: ['car:m_kia_pregio', 'veh:expreso'], // la misma malla con dos pinturas (expreso.js)
  m_ford_f_150: ['car:m_ford_f_150'],
  m_ford_f_350: ['car:m_ford_f_350'],
  m_ford_f_600: ['car:m_ford_f_600'],
  m_chiva_fiestera: ['car:m_chiva_fiestera'],
  m_chevrolet_kodiak_4x4: ['car:m_chevrolet_kodiak_4x4'],
  m_chevrolet_kodiak_volqueta: ['car:m_chevrolet_kodiak_volqueta'],
  m_chevrolet_kodiak_tanquero: ['car:m_chevrolet_kodiak_tanquero'],
  m_hino_dutro_furgon: ['car:m_hino_dutro_furgon'],
  m_hino_dutro_gas: ['car:m_hino_dutro_gas'],
  m_hino_dutro_cerdos: ['car:m_hino_dutro_cerdos'],
  m_hyundai_ioniq_hybrid: ['car:m_hyundai_ioniq_hybrid'],
  m_chevrolet_spark: ['car:m_chevrolet_spark'],
  m_suzuki_forsa_1: ['car:m_suzuki_forsa_1'],
  m_suzuki_forsa_1_tuneado: ['car:m_suzuki_forsa_1_tuneado'],
  m_chevrolet_vitara: ['car:m_chevrolet_vitara'],
  m_chevrolet_vitara_4x4: ['car:m_chevrolet_vitara_4x4'],
  m_ford_mustang_gt: ['car:m_ford_mustang_gt'],
  m_chevrolet_impala_64: ['car:m_chevrolet_impala_64'],
  m_datsun_1200: ['car:m_datsun_1200'],
  m_datsun_1200_chatarrera: ['car:m_datsun_1200_chatarrera'],
  m_datsun_1200_cocos: ['car:m_datsun_1200_cocos'],
  m_lada_niva: ['car:m_lada_niva'],
  m_toyota_land_cruiser_fj40: ['car:m_toyota_land_cruiser_fj40'],
  m_jeep_cj_5_v8: ['car:m_jeep_cj_5_v8'],
  m_chevrolet_blazer_k5: ['car:m_chevrolet_blazer_k5'],
  m_chevrolet_c10_silverado: ['car:m_chevrolet_c10_silverado'],
  m_aymesa_andino: ['car:m_aymesa_andino'],
  m_aymesa_condor: ['car:m_aymesa_condor'],
  m_chevrolet_aveo: ['car:m_chevrolet_aveo'], // y su taxi, la misma malla con otra pintura (car3d.js, VARIANTES)
  m_renault_logan: ['car:m_renault_logan'], // y su taxi
  m_swm_g01: ['car:m_swm_g01'],
  m_toyota_hilux: ['car:m_toyota_hilux'], // vacía o cargada: la misma ficha, con su botón «Carga»
  m_toyota_hilux_cargas: ['car:m_toyota_hilux'],
  m_byd_yuan_pro: ['car:m_byd_yuan_pro'],
  m_renault_duster: ['car:m_renault_duster'],
  m_chery_tiggo_2_pro: ['car:m_chery_tiggo_2_pro'],
  m_vw_escarabajo: ['car:m_vw_escarabajo'],
  m_segura_ep: ['veh:muni_dmax'],
  m_policia_z9: ['veh:pol_z9'],
  metrovia: ['veh:metro'],
  bus_urbano: ['veh:metro2_T4', 'veh:bus_urbano'],
  recolector: ['veh:basura'],
  mototaxi: ['veh:mototaxi'],
  gusanito_cabeza: ['veh:gusanito'], // la cabeza y el vagón, que se repite
  gusanito_vagon: ['veh:gusanito'],
  moto_policia: ['veh:moto_policia'],
  moto_civil: ['veh:moto_civil'],
  cnel_poer: ['veh:cnel_poer'],
  trailer_cabezal: ['veh:rig_p0', 'veh:rig_p10'], // el mismo cabezal con y sin contenedor
  trailer_remolque: ['veh:rig_p0', 'veh:rig_p10'],
};
