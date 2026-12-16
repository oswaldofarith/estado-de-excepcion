// HUD: nombre de la calle, velocidad, avisos de lugares y minimapa.
import { edgesNear, nearestEdge } from './graph.js';

export class HUD {
  constructor(world, landmarks) {
    this.world = world; this.landmarks = landmarks;
    this.el = (id) => document.getElementById(id);
    this.street = this.el('street'); this.zone = this.el('zone');
    this.speedBox = this.el('speed'); this.kmh = this.el('kmh');
    this.toastEl = this.el('toast'); this.hintEl = this.el('hint');
    this.mm = this.el('minimap');
    this.ctx = this.mm.getContext('2d');
    this.t = 0; this.lastInfo = null; this.toastTimer = 0; this.mmTimer = 0;
    this.lastStreet = '';
    this.enterBtn = this.el('btn-enter');
    this.bBtn = this.el('btn-b');
    this.hornBtn = this.el('btn-horn');
    this.timeEl = this.el('time'); this.sunEl = this.el('sunmoon');
    this.lastLabel = '';
  }
  setClock(label, isDay) {
    if (label === this.lastLabel) return;
    this.lastLabel = label;
    this.timeEl.textContent = label;
    this.sunEl.textContent = isDay ? '☀' : '☾';
  }
  show() { this.el('hud').classList.remove('hidden'); }

  toast(html, secs = 5) {
    this.toastEl.innerHTML = html;
    this.toastEl.classList.add('show');
    this.toastTimer = secs;
  }

  update(dt, player) {
    this.t += dt;
    const x = player.pos.x, z = player.pos.z;
    if (this.toastTimer > 0) { this.toastTimer -= dt; if (this.toastTimer <= 0) this.toastEl.classList.remove('show'); }
    // calle actual (cada 0.3 s)
    if (this.t > 0.3) {
      this.t = 0;
      const e = nearestEdge(x, z, 25, (e) => !!e.name && e.drive) || nearestEdge(x, z, 12, (e) => !!e.name);
      const name = e ? e.name : '';
      if (name !== this.lastStreet) { this.lastStreet = name; this.street.textContent = name || 'Centro de Guayaquil'; }
      // lugar cercano
      let best = null, bd = Infinity;
      for (const i of this.landmarks.info) {
        const d = Math.hypot(i.x - x, i.z - z);
        if (d < i.r && d < bd) { bd = d; best = i; }
      }
      // sobre una escalinata: el número de escalón, como las placas pintadas de Las Peñas
      const st = !player.vehicle && this.landmarks.stairAt ? this.landmarks.stairAt(x, z) : null;
      this.zone.textContent = st ? `Escalón ${st.step} de ${st.steps}` : best ? best.name : zoneName(x, z, this.world);
      if (st && st.step === st.steps && !this.topToast) { this.topToast = true; this.toast('<b>¡Llegaste a la cima!</b>Subiste los ${st.steps} escalones del Cerro Santa Ana.', 5); }
      if (st && st.step < 20) this.topToast = false;
      if (best && best !== this.lastInfo) this.toast(`<b>${best.name}</b>${best.desc}`, 6);
      this.lastInfo = best;
    }
    // velocidad
    if (player.vehicle) {
      this.speedBox.classList.remove('hidden');
      this.kmh.textContent = Math.round(player.vehicle.absSpeed * 3.6);
    } else this.speedBox.classList.add('hidden');
    // pista de subir/bajar
    const hint = player.vehicle ? '' : player.near ? 'Presiona E para subir al carro' : '';
    const touchHint = player.vehicle ? '' : player.near ? 'Toca «Subir» para manejar' : '';
    const h = document.body.classList.contains('touch') ? touchHint : hint;
    this.hintEl.textContent = h;
    this.hintEl.classList.toggle('show', !!h);
    if (this.enterBtn) {
      this.enterBtn.textContent = player.vehicle ? 'Bajar' : 'Subir';
      this.enterBtn.classList.toggle('dim', !player.vehicle && !player.near);
      this.bBtn.textContent = player.vehicle ? 'Freno' : 'Correr';
      if (this.hornBtn) this.hornBtn.classList.toggle('hidden', !player.vehicle);
    }
    this.mmTimer -= dt;
    if (this.mmTimer <= 0) { this.mmTimer = 0.1; this.drawMinimap(player); }
  }

  drawMinimap(player) {
    const c = this.ctx, W = this.mm.width, H = this.mm.height;
    const x = player.pos.x, z = player.pos.z;
    const S = player.vehicle ? 0.32 : 0.55; // px por metro
    const R = W / 2 / S;
    c.fillStyle = '#d6cfbd'; c.fillRect(0, 0, W, H);
    c.save();
    c.translate(W / 2, H / 2);
    // agua
    c.fillStyle = '#5c93bd';
    for (const p of this.world.waterPolys) {
      c.beginPath();
      for (let i = 0; i < p.length; i += 2) {
        const px = (p[i] - x) * S, pz = (p[i + 1] - z) * S;
        i ? c.lineTo(px, pz) : c.moveTo(px, pz);
      }
      c.fill();
    }
    // calles
    c.lineCap = 'round';
    for (const e of edgesNear(x, z, R * 1.1)) {
      c.strokeStyle = e.drive ? (e.major ? '#ffffff' : '#f4f1ea') : '#e3d6b8';
      c.lineWidth = Math.max(1, (e.drive ? e.w : e.w * 0.6) * S * 0.9);
      c.beginPath();
      c.moveTo((e.a.x - x) * S, (e.a.z - z) * S);
      c.lineTo((e.b.x - x) * S, (e.b.z - z) * S);
      c.stroke();
    }
    // lugares
    for (const i of this.landmarks.info) {
      const px = (i.x - x) * S, pz = (i.z - z) * S;
      if (Math.hypot(px, pz) > W / 2 - 6) continue;
      c.fillStyle = '#e63946';
      c.beginPath(); c.arc(px, pz, 4, 0, Math.PI * 2); c.fill();
    }
    // jugador
    const hd = player.vehicle ? player.vehicle.heading : player.heading;
    c.rotate(hd);
    c.fillStyle = '#1d3557';
    c.beginPath(); c.moveTo(8, 0); c.lineTo(-6, 5); c.lineTo(-3, 0); c.lineTo(-6, -5); c.closePath(); c.fill();
    c.restore();
    c.fillStyle = '#1d3557'; c.font = 'bold 12px system-ui'; c.textAlign = 'center';
    c.fillText('N', W / 2, 13);
  }
}

export function riverDist(x, z, world) {
  let best = Infinity;
  for (const [x1, z1, x2, z2] of world.riverEdge || []) {
    const dx = x2 - x1, dz = z2 - z1, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / l2));
    best = Math.min(best, Math.hypot(x - x1 - dx * t, z - z1 - dz * t));
  }
  return best;
}
function zoneName(x, z, world) {
  if (z < -850 && x > 600) return 'Las Peñas';
  if (z < -1000) return 'Cerro del Carmen';
  if (z > -800 && z < 1300 && x > 150 && riverDist(x, z, world) < 110) return 'Malecón Simón Bolívar';
  return 'Centro';
}
