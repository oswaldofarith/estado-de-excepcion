// El cordón de la UMO (diciembre de 2026): desde la alerta 4, una fila de agentes con escudo (umo3d.js) cierra una calle más adelante del jugador.
// Son policías como los de los retenes (police.js los trata igual): te ven, te detienen si te quedas quieto junto a ellos y golpear a uno sube la alerta.
// Se hacen a un lado, no siempre a tiempo, cuando un carro se les viene encima; a pie, avanzan hacia ti. Con la alerta en cero descansan y después se van.
import { Umo3D, UMO, PASO } from './umo3d.js';
import { randomEdgeAround, nearestEdge } from './graph.js';
import { heightAt } from './terrain.js';
import { pisoEn } from './suelo.js';
import { regPerson, LOW } from './gente.js';
import { adminPrefs } from './adminprefs.js';

const SEPARA = 1.15, DESDE = 4; // m entre agentes; alerta desde la que salen
const vuelta = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

export class CordonUmo {
  constructor(police) { this.police = police; this.officers = []; this.sitio = null; this.espera = 3; this.avance = 0; this.avisado = false; }

  // una calle adelante del jugador, mejor si es la misma por la que va
  busca(px, pz, dx, dz) {
    const P = this.police, mia = nearestEdge(px, pz, 25, (e) => e.drive), libre = (x, z, m) => !P.world.blocked(x, z, m) && !(P.elev && P.elev.near(x, z));
    let mejor = null, top = -9;
    for (let k = 0; k < 8; k++) {
      const e = randomEdgeAround(px, pz, 80, 165, (e) => e.drive && !e.steps && e.t !== 'service' && e.len > 16 && e.w >= 5 && e.w <= 14);
      if (!e) return null;
      const x = (e.a.x + e.b.x) / 2, z = (e.a.z + e.b.z) / 2, d = Math.hypot(x - px, z - pz), frente = ((x - px) * dx + (z - pz) * dz) / d;
      let ux = (e.b.x - e.a.x) / e.len, uz = (e.b.z - e.a.z) / e.len; if (ux * (px - x) + uz * (pz - z) < 0) { ux = -ux; uz = -uz; } // u: hacia el jugador
      const cara = (ux * (px - x) + uz * (pz - z)) / d, nota = frente * 2 + cara + (mia && mia.name && mia.name === e.name ? 1.5 : 0);
      if (frente < 0.45 || nota <= top || !libre(x, z, 1) || !libre(x - uz * e.w * 0.4, z + ux * e.w * 0.4, 0.3) || !libre(x + uz * e.w * 0.4, z - ux * e.w * 0.4, 0.3)) continue;
      if (P.traffic.vehicles.some((v) => Math.abs(v.pos.x - x) < 8 && Math.abs(v.pos.z - z) < 8)) continue;
      top = nota; mejor = { x, z, ux, uz, w: e.w, calle: e.name || '' };
    }
    return mejor;
  }

  arma(s) {
    this.quita(); this.sitio = s; this.avance = 0; this.avisado = false;
    const n = Math.max(3, Math.min(this.police.lowSpec ? 6 : 10, Math.floor((s.w - 0.4) / SEPARA) + 1)), paso = Math.min(1.7, (s.w - 0.8) / (n - 1)), a = Math.atan2(s.uz, s.ux);
    for (let i = 0; i < n; i++) {
      const v = (i - (n - 1) / 2) * paso, x = s.x - s.uz * v, z = s.z + s.ux * v;
      if (this.police.world.blocked(x, z, 0.35)) continue; // ahí hay un contenedor o un poste
      const mesh = new Umo3D(x, heightAt(x, z), z, a, { pose: 'guardia' });
      regPerson(mesh, 1 / LOW); mesh.rotation.order = 'YXZ'; // del mismo tamaño que el resto de la gente en cada vista
      this.police.scene.add(mesh);
      this.officers.push({ mesh, x, z, v, heading: a, cur: a, down: 0, agil: 0.35 + ((i * 0.618) % 1) * 0.75 });
    }
    if (this.officers.length < 3) this.quita();
  }
  quita() { for (const o of this.officers) this.police.scene.remove(o.mesh); this.officers.length = 0; this.sitio = null; this.espera = 10; }

  update(dt, player) {
    const P = this.police, px = player.pos.x, pz = player.pos.z, pv = player.vehicle, off = adminPrefs.isOff(UMO.toggle);
    if (!this.sitio) {
      if (off || P.level < DESDE || (this.espera -= dt) > 0 || (P.elev && (P.elev.inTunnel || P.elev.near(px, pz)))) return;
      this.espera = 1.5;
      const v = pv && pv.absSpeed > 3 ? Math.atan2(pv.vel.z, pv.vel.x) : pv ? pv.heading : player.heading || 0, s = this.busca(px, pz, Math.cos(v), Math.sin(v));
      if (s) this.arma(s);
      return;
    }
    const s = this.sitio, dist = Math.hypot(px - s.x, pz - s.z);
    if (off || dist > 210 || (dist > 110 && P.level < DESDE - 1)) { this.quita(); return; }
    if (!this.avisado && dist < 110 && P.level > 0) { this.avisado = true; P.toast(`<b>Cordón de la UMO</b>Cerraron ${s.calle || 'la calle'} más adelante.`, 4); }
    // a pie y buscado, la fila avanza hacia el jugador, hasta quince metros
    const u0 = (px - s.x) * s.ux + (pz - s.z) * s.uz, quiere = !pv && P.level > 0 && u0 > 0 && dist < 45 ? Math.min(15, Math.max(0, u0 - 2)) : 0;
    this.avance += Math.max(-1.1 * dt, Math.min(1.1 * dt, quiere - this.avance));
    const cerca = P.traffic.vehicles.filter((v) => Math.abs(v.pos.x - s.x) < 45 && Math.abs(v.pos.z - s.z) < 45);
    // los carros de la calle paran antes de la fila
    for (const v of cerca) {
      if (v.driver !== 'ai' || !v.ai) continue;
      const u = (v.pos.x - s.x) * s.ux + (v.pos.z - s.z) * s.uz - this.avance, l = -(v.pos.x - s.x) * s.uz + (v.pos.z - s.z) * s.ux, va = (Math.cos(v.heading) * s.ux + Math.sin(v.heading) * s.uz) * -Math.sign(u);
      if (Math.abs(l) < s.w / 2 + 1 && Math.abs(u) < 20 && va > 0.5) v.ai.speed = Math.min(v.ai.speed, Math.max(0, (Math.abs(u) - 5 - v.t.L / 2) * 0.8));
    }
    for (const o of this.officers) {
      const m = o.mesh;
      if (o.down > 0) {
        o.down = Math.max(0, o.down - dt); const cae = o.down > 0;
        m.pose = cae ? 'caido' : 'guardia'; m.anda = 0; m.rotation.set(0, -o.cur, cae ? Math.PI / 2 : 0); // de espaldas
        m.position.set(o.x, pisoEn(o.x, o.z) + (cae ? 0.17 * m.scale.y : 0), o.z);
        continue;
      }
      // su puesto en la fila, o a un lado si un carro se le viene encima
      let tx = s.x + s.ux * this.avance - s.uz * o.v, tz = s.z + s.uz * this.avance + s.ux * o.v, rap = 1.3;
      for (const v of cerca) {
        const sp = v.absSpeed; if (sp < 3.5 || Math.abs(v.lift || 0) > 1.5) continue;
        const fx = Math.cos(v.heading), fz = Math.sin(v.heading), a = (o.x - v.pos.x) * fx + (o.z - v.pos.z) * fz, l = -(o.x - v.pos.x) * fz + (o.z - v.pos.z) * fx, hw = v.t.W / 2;
        if (v === pv && Math.abs(a) < v.t.L / 2 + 0.4 && Math.abs(l) < hw + 0.4 && sp > 4) {
          o.down = 5; o.x += (v.vel.x / sp) * 2.2; o.z += (v.vel.z / sp) * 2.2; P.crime(2, 'Golpeaste a un policía', px, pz, true); break;
        }
        if (a > 0 && a < v.t.L / 2 + 2 + sp * o.agil && Math.abs(l) < hw + 0.9) { const q = (l < 0 ? -1 : 1) * (hw + 1.4) - l; tx = o.x - fz * q; tz = o.z + fx * q; rap = 3.6; }
      }
      if (o.down > 0) continue;
      const dx = tx - o.x, dz = tz - o.z, d = Math.hypot(dx, dz), da = Math.min(d, rap * dt); let anda = 0;
      if (d > 0.06) { const x = o.x + (dx / d) * da, z = o.z + (dz / d) * da; if (!P.world.blocked(x, z, 0.25)) { o.x = x; o.z = z; anda = 1; m.fase += (da * PASO) / m.scale.y; } }
      m.anda += (anda - m.anda) * Math.min(1, dt * 7);
      const dj = Math.hypot(px - o.x, pz - o.z), mira = rap > 3 && anda ? Math.atan2(dz, dx) : P.level > 0 && dj < 40 ? Math.atan2(pz - o.z, px - o.x) : o.heading;
      o.cur += vuelta(o.cur, mira) * Math.min(1, dt * (rap > 3 ? 9 : 3));
      m.pose = P.level === 0 ? (m.anda > 0.1 ? 'guardia' : 'descanso') : dj < 45 ? 'alerta' : 'guardia';
      m.rotation.set(0, -o.cur, 0); m.position.set(o.x, dj < 80 ? pisoEn(o.x, o.z) : heightAt(o.x, o.z), o.z);
    }
  }
}
