// Materiales compartidos que cambian con la hora: focos que se encienden, charcos de luz
// en el piso y conos de los faros de los carros. Todo es "luz falsa" (sin luces reales),
// para que la noche cueste casi nada en el celular.
import * as THREE from 'three';

export const NIGHT = { value: 0 }; // 0 = día, 1 = noche cerrada

function radialTex(size, stops) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, col] of stops) grd.addColorStop(o, col);
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function beamTex() {
  // cono de luz de los faros: más intenso cerca del carro, se abre hacia adelante
  const W = 64, H = 128;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const img = g.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = y / H; // 0 cerca del carro, 1 lejos
    const half = 0.12 + t * 0.38;
    const dx = Math.abs(x / W - 0.5);
    let a = Math.max(0, 1 - dx / half) * Math.pow(1 - t, 1.3) * Math.min(1, t * 8);
    a = Math.min(1, a * 1.2);
    const i = (y * W + x) * 4;
    img.data[i] = 255; img.data[i + 1] = 236; img.data[i + 2] = 190; img.data[i + 3] = a * 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// focos, ventanas de faroles, relojes: color propio + brillo que sube de noche
export const glowMat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#ffd58a', emissiveIntensity: 0 });
// luces de freno y faros traseros
export const tailMat = new THREE.MeshLambertMaterial({ color: '#a32020', emissive: '#ff2a1a', emissiveIntensity: 0 });
export const headMat = new THREE.MeshLambertMaterial({ color: '#fffbe0', emissive: '#fff4c8', emissiveIntensity: 0 });

const additive = (map, color) => new THREE.MeshBasicMaterial({
  map, color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
});
// charco de luz bajo cada poste: blanco cálido (LED), suave y sin borde marcado, para que la calle
// se vea iluminada sin encandilar ni tapar lo que hay debajo
export const poolMat = additive(radialTex(128, [[0, 'rgba(255,232,196,0.62)'], [0.22, 'rgba(255,226,186,0.46)'], [0.5, 'rgba(255,214,168,0.2)'], [0.78, 'rgba(255,204,150,0.06)'], [1, 'rgba(255,200,140,0)']]), '#ffffff');
// halo alrededor del foco (se ve desde arriba como un punto brillante)
export const haloMat = additive(radialTex(64, [[0, 'rgba(255,242,214,0.9)'], [0.2, 'rgba(255,226,180,0.45)'], [0.6, 'rgba(255,210,150,0.1)'], [1, 'rgba(255,200,120,0)']]), '#ffffff');
export const beamMat = additive(beamTex(), '#ffffff');
// haz giratorio del faro del cerro
export const lighthouseMat = additive(beamTex(), '#fff3cf');

export const poolGeo = (() => { const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); return g; })();

export function setNight(n) {
  NIGHT.value = n;
  glowMat.emissiveIntensity = n * 1.0;
  headMat.emissiveIntensity = 0.2 + n * 1.2;
  tailMat.emissiveIntensity = 0.15 + n * 0.9;
  poolMat.opacity = n * 0.5;
  haloMat.opacity = n * 0.55;
  beamMat.opacity = n * 0.55;
  lighthouseMat.opacity = n * 0.45;
  poolMat.visible = haloMat.visible = beamMat.visible = lighthouseMat.visible = n > 0.02;
}
