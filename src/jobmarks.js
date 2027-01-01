// Marcas de los trabajos en el mundo (jobs.js): dónde está el cliente o el paciente y dónde hay que dejarlo.
//  · Recoger: un alfiler amarillo con 🙋 (o 🚑) que flota y rebota sobre la persona, con un anillo que late en la vereda.
//  · Dejar: una columna de luz verde que se ve de lejos, un anillo en el suelo del tamaño de la zona
//    donde hay que detenerse y un alfiler verde con 🏁 encima.
// El alfiler mira siempre a la cámara, se dibuja por encima de los edificios y crece con la distancia.
// Si el punto queda fuera de la pantalla, una flecha en el borde (#job-arrow) señala hacia dónde ir.
import * as THREE from 'three';
import { heightAt } from './terrain.js';

// pick: persona que espera; drop: llegada; mis: quien da una misión (missions.js); target: el carro a seguir; ropa: el ropero (vestuario.js); puerta: por dónde se entra a una casa (entradas.js)
const COLORS = { puerta: '#ff8a1f', ropa: '#4db8ff', pick: '#ffc21a', drop: '#2fd36b', mis: '#ff4f9a', target: '#ff3b3b' };
const v3 = new THREE.Vector3();

// alfiler dibujado en un lienzo: se ve de frente desde cualquier ángulo de la cámara
function pinTexture(color, icon) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 168;
  const g = c.getContext('2d');
  const x = 64, r = 52, cy = 60;
  g.beginPath();
  g.moveTo(x, 162);
  g.bezierCurveTo(x - 20, 128, x - r, 104, x - r, cy);
  g.arc(x, cy, r, Math.PI, 0);
  g.bezierCurveTo(x + r, 104, x + 20, 128, x, 162);
  g.closePath();
  g.fillStyle = color; g.fill();
  g.lineWidth = 8; g.strokeStyle = '#1a1206'; g.stroke();
  g.beginPath(); g.arc(x, cy, 34, 0, Math.PI * 2); g.fillStyle = '#ffffff'; g.fill();
  g.font = '44px system-ui, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#1a1206';
  g.fillText(icon, x, cy + 3);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export class JobMarks {
  constructor(scene) {
    this.scene = scene;
    this.t = 0;
    this.tam = 1; // qué tan grandes el alfiler y su anillo
    this.kind = null; // 'pick' | 'drop' | null
    this.pinMat = new THREE.SpriteMaterial({ depthTest: false, depthWrite: false, fog: false, transparent: true });
    this.pin = new THREE.Sprite(this.pinMat);
    this.pin.center.set(0.5, 0); // la punta abajo, sobre el punto
    this.pin.renderOrder = 21;
    this.tex = {};
    this.ringMat = new THREE.MeshBasicMaterial({ color: COLORS.pick, transparent: true, opacity: 0.7, depthWrite: false, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 48).rotateX(-Math.PI / 2), this.ringMat);
    this.ring.renderOrder = 4;
    this.diskMat = new THREE.MeshBasicMaterial({ color: COLORS.pick, transparent: true, opacity: 0.16, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4 });
    this.disk = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), this.diskMat);
    this.disk.renderOrder = 4;
    this.beamMat = new THREE.MeshBasicMaterial({ color: COLORS.drop, transparent: true, opacity: 0.28, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    const bg = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true); bg.translate(0, 0.5, 0);
    this.beam = new THREE.Mesh(bg, this.beamMat);
    this.beam.renderOrder = 5;
    this.group = new THREE.Group();
    this.group.add(this.pin, this.ring, this.disk, this.beam);
    this.group.visible = false;
    scene.add(this.group);
    this.arrow = null;
  }

  bindArrow(id = 'job-arrow') {
    this.arrow = document.getElementById(id);
    this.arrowIcon = this.arrow && this.arrow.querySelector('.ja-icon');
    this.arrowDist = this.arrow && this.arrow.querySelector('.ja-dist');
    this.arrowPoint = this.arrow && this.arrow.querySelector('.ja-point');
  }

  // kind 'pick': persona en (x, z); 'drop': zona de llegada de radio r. icon: texto para la flecha del borde
  show(kind, x, z, r = 3, icon = '') {
    this.obj = null;
    this.kind = kind; this.x = x; this.z = z; this.r = r; this.icon = icon;
    this.y = heightAt(x, z);
    const c = COLORS[kind];
    const key = kind + icon;
    if (!this.tex[key]) this.tex[key] = pinTexture(c, icon);
    this.pinMat.map = this.tex[key]; this.pinMat.needsUpdate = true;
    this.ringMat.color.set(c); this.diskMat.color.set(c);
    this.beam.visible = kind === 'drop';
    this.group.position.set(x, this.y, z);
    this.group.visible = true;
    if (this.arrow) { this.arrow.dataset.kind = kind; if (this.arrowIcon) this.arrowIcon.textContent = icon; }
  }
  // la marca sigue a algo que se mueve (un carro: v.pos)
  track(obj) { this.obj = obj; }
  untrack() { this.obj = null; }
  hide() {
    this.kind = null;
    this.obj = null;
    this.group.visible = false;
    if (this.arrow) this.arrow.classList.add('hidden');
  }

  update(dt, camera, from) {
    if (!this.kind) return;
    this.t += dt;
    if (this.obj && this.obj.pos) {
      this.x = this.obj.pos.x; this.z = this.obj.pos.z; this.y = this.obj.y ?? heightAt(this.x, this.z);
      this.group.position.set(this.x, this.y, this.z);
    }
    const t = this.t, drop = this.kind === 'drop';
    // la flecha crece con la distancia de la cámara para que se lea igual de cerca que de lejos
    const cd = camera ? camera.position.distanceTo(v3.set(this.x, this.y, this.z)) : 60;
    const s = Math.min(4.5, Math.max(1, cd / 55));
    const head = drop ? 6 : 3.4; // sobre la cabeza de la persona, o más alto en la llegada
    this.pin.scale.set(3 * s * this.tam, 3.9 * s * this.tam, 1);
    this.pin.position.y = head + Math.abs(Math.sin(t * 3.2)) * 0.9 * s;
    // anillo que late en el suelo
    const R = drop ? this.r : 2.2 * this.tam;
    const pulse = drop ? 1 : 1 + ((t * 0.9) % 1) * 0.8;
    this.ring.scale.set(R * pulse, 1, R * pulse);
    this.ring.position.y = 0.08;
    this.ringMat.opacity = drop ? 0.75 : 0.85 * (1 - ((t * 0.9) % 1));
    this.disk.visible = drop;
    this.disk.scale.set(R, 1, R);
    this.disk.position.y = 0.06;
    this.diskMat.opacity = 0.14 + 0.08 * Math.sin(t * 3);
    if (drop) {
      this.beam.scale.set(Math.min(R, 6) * 0.55, 70, Math.min(R, 6) * 0.55);
      this.beamMat.opacity = 0.2 + 0.08 * Math.sin(t * 2.4);
    }
    this.edgeArrow(camera, from);
  }

  // zona libre de la pantalla para la flecha: debajo de todo lo de arriba y encima de los controles de abajo
  safeBox(W, H) {
    const touch = document.body.classList.contains('touch');
    let top = 90;
    for (const id of ['place', 'job', 'mis', 'corner', 'minimap', 'hint']) {
      const el = document.getElementById(id);
      if (!el || el.classList.contains('hidden') || (id === 'hint' && !el.classList.contains('show'))) continue;
      const r = el.getBoundingClientRect();
      if (r.height && r.top < H * 0.45) top = Math.max(top, r.bottom);
    }
    let bottom = H - 120; // el aviso de abajo en la computadora
    if (touch) {
      for (const id of ['stick-base', 'btn-horn', 'btn-enter', 'btn-b', 'btn-cam', 'btn-view', 'btn-atras', 'btn-siren']) {
        const el = document.getElementById(id);
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (r.height && r.top > H * 0.4) bottom = Math.min(bottom, r.top);
      }
      bottom = Math.min(bottom, H - 260);
    }
    const T = Math.min(top + 40, H * 0.45), B = Math.max(bottom - 46, T + 80);
    return { L: 46, R: W - 46, T, B };
  }

  // flecha en el borde de la pantalla cuando el punto no se ve
  edgeArrow(camera, from) {
    const el = this.arrow;
    if (!el || !camera) return;
    v3.set(this.x, this.y + 2, this.z).project(camera);
    const behind = v3.z > 1;
    let nx = v3.x, ny = v3.y;
    if (behind) { nx = -nx; ny = -ny; }
    const m = from ? Math.hypot(this.x - from.x, this.z - from.z) : 1e9;
    // ya estás encima (o la cámara aún llega tras un salto): la flecha sobra
    const on = m < 15 || (!behind && Math.abs(nx) < 0.94 && Math.abs(ny) < 0.92);
    el.classList.toggle('hidden', on);
    if (on) return;
    const W = innerWidth, H = innerHeight;
    // márgenes: no tapar el bloque de arriba, el minimapa, los botones ni los controles táctiles
    if (!this.box || (this.boxN = (this.boxN || 0) + 1) % 15 === 0) this.box = this.safeBox(W, H);
    const { L, R: Rm, T, B } = this.box;
    const cx = W / 2, cy = (T + B) / 2;
    let dx = nx * W / 2, dy = -ny * H / 2;
    if (!dx && !dy) dy = -1;
    const k = Math.min(dx > 0 ? (Rm - cx) / dx : dx < 0 ? (L - cx) / dx : Infinity, dy > 0 ? (B - cy) / dy : dy < 0 ? (T - cy) / dy : Infinity);
    const sx = cx + dx * k, sy = cy + dy * k;
    el.style.transform = `translate(${Math.round(sx)}px, ${Math.round(sy)}px)`;
    if (this.arrowPoint) this.arrowPoint.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
    if (this.arrowDist && from) {
      const txt = m < 1000 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(1).replace('.', ',') + ' km';
      if (this.arrowDist.textContent !== txt) this.arrowDist.textContent = txt;
    }
  }
}
