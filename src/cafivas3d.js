// Las Cafivas que ya tienen su propio modelo 3D (public/personajes3d/<archivo>.json y .webp). La que no está aquí se
// dibuja con la figura de la multitud. Para sumar una: su línea aquí. mirada: al mirarte, la cara apunta hacia ti. Lo leen cafivas.js (la misión) y admin.js (el visor).
import { cargaCafiva, matCafiva } from './cafivababy.js';
import { matSweet } from './cafivasweet.js';
import { ESTILO_QUEEN } from './cafivaqueen.js';

export const CAFIVAS3D = {
  baby: { name: 'Cafiva Baby', carga: () => cargaCafiva('cafiva-baby'), mirada: true },
  diva: { name: 'Cafiva Diva', carga: () => cargaCafiva('cafiva-diva', matLentejuelas), mirada: true },
  sweet: { name: 'Cafiva Sweet', carga: () => cargaCafiva('cafiva-sweet', matSweet), mirada: true },
  queen: { name: 'Cafiva Queen', carga: () => cargaCafiva('cafiva-queen', matQueen, ESTILO_QUEEN), mirada: true },
};

// el pelo castaño y el pantalón oscuro de Queen piden un poco más de luz propia de noche
const matQueen = (tex) => Object.assign(matCafiva(tex), { emissiveIntensity: 0.22 });

// El vestido de Diva es de lentejuelas: sobre la tela azul (no las sandalias), cada lentejuela tiene su propia
// inclinación y destella cuando la luz y la cámara la agarran; al caminar o al moverte tú, titila. De lejos, cuando una
// lentejuela mide menos que un punto de la pantalla, se apaga sola para que no parpadee.
function matLentejuelas(tex) {
  const m = matCafiva(tex);
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vAlt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlt = position.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAlt;\nvec3 azarL(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }')
      .replace('#include <opaque_fragment>', `
        float tela = smoothstep(0.05, 0.14, diffuseColor.b - diffuseColor.r * 1.4) * step(0.6, vAlt);
        if (tela > 0.0) {
          vec2 gu = vMapUv * vec2(260.0, 390.0), fu = fract(gu) - 0.5;
          vec3 h = azarL(floor(gu));
          vec3 nl = normalize(normalize(vNormal) + (h - 0.5) * 1.1);
          float ancho = max(length(dFdx(gu)), length(dFdy(gu)));
          float br = pow(max(0.0, dot(nl, normalize(normalize(vViewPosition) + vec3(0.15, 0.55, 0.2)))), 40.0) * smoothstep(0.5, 0.3, length(fu)) * (1.0 - smoothstep(0.55, 1.6, ancho));
          float luz = dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3(0.6, 0.8, 0.5)) * 3.0;
          outgoingLight += vec3(0.62, 0.78, 1.0) * br * tela * (0.10 + min(luz, 1.1));
        }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'lentejuelas';
  return m;
}
