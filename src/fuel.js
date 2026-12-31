// Gasolineras de Guayaquil (fuel.json, de OpenStreetMap) y el combustible de los carros.
// Cada gasolinera tiene su isla con surtidores, una marquesina (si OSM no trae la suya) y un letrero
// genérico «GASOLINERA», sin logos. Todas tienen además un cargador para carros eléctricos (supuesto del
// juego) y está la Electrolinera de la Narcisa de Jesús. Detenido junto a los surtidores, G (o el botón
// ⛽) abre el menú: llenar el tanque o cargar la batería, arreglar el carro y pintarlo de otro color.
// Lejos de una gasolinera, G marca la más cercana en el minimapa.
import * as THREE from 'three';
import { Builder, PRIM, M, box } from './geom.js';
import { matActor } from './actors.js';
import { heightAt } from './terrain.js';
import { repaintCar, carColors } from './carmodels.js';
import { nombreColor } from './colores.js';
import { prefs } from './options.js';
import { fuelSpec, fillQuote, repairQuote, canPaint, PRICE, money$, round2 } from './economy.js';

const IL = 7, IW = 1.4, LANE = 3.3; // isla de surtidores y carriles a cada lado (como en build-services.mjs)
const CW = IL + 5, CD = IW + 2 * LANE + 1.6; // marquesina
const AT = 10; // a cuántos metros de la isla se puede cargar
const escapeHTML = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// letreros: texto blanco sobre azul (gasolinera) o verde (electrolinera), sin marcas
function signTexture(title, sub, bg) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 160;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 512, 160);
  g.strokeStyle = '#ffffff'; g.lineWidth = 8; g.strokeRect(10, 10, 492, 140);
  g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '900 62px system-ui, sans-serif'; g.fillText(title, 256, sub ? 66 : 82);
  if (sub) { g.font = '700 30px system-ui, sans-serif'; g.fillText(sub, 256, 120); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export class Fuel {
  constructor(scene, world, landmarks, wallet, damage) {
    this.scene = scene; this.world = world; this.lm = landmarks; this.wallet = wallet; this.damage = damage;
    this.stations = [];
    this.hud = null; this.player = null;
    this.t = 0; this.at = null; this.near = null; this.open = false;
    this.lastV = null; this.lastPos = null;
    this.mats = null;
    this.fuelEl = null; this.shopEl = null; this.btn = null;
    addEventListener('keydown', (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || !this.player) return;
      const map = document.getElementById('map'), start = document.getElementById('start');
      if ((map && !map.classList.contains('hidden')) || (start && !start.classList.contains('hidden'))) return;
      if (e.code === 'KeyG') { e.preventDefault(); this.action(); return; }
      if (!this.open) return;
      if (e.code === 'Escape') { this.close(); return; }
      const n = /^(Digit|Numpad)([1-9])$/.exec(e.code);
      if (n) { e.preventDefault(); this.choose(+n[2]); }
    });
  }

  async load() {
    try {
      const r = await fetch('./data/fuel.json');
      if (!r.ok) return;
      this.stations = (await r.json()).stations.map((s) => ({ ...s, obj: null, f: frame(s) }));
    } catch (e) { console.warn('fuel.json', e); return; }
    const W = this.world;
    for (const s of this.stations) {
      for (const [x, z] of s.hide || []) W.exclusions.push({ x, z, r: 3 });
      W.treeClear.push({ x: s.x, z: s.z, r: 10 });
      // la isla es sólida
      const C = [s.f.P(-IL / 2, -IW / 2), s.f.P(IL / 2, -IW / 2), s.f.P(IL / 2, IW / 2), s.f.P(-IL / 2, IW / 2)];
      for (let i = 0; i < 4; i++) { const a = C[i], b = C[(i + 1) % 4]; W.addSeg(W.waterSegs, a[0], a[1], b[0], b[1]); }
      const name = s.n || 'Gasolinera';
      s.label = name;
      this.lm.info.push({
        key: 'fuel' + this.stations.indexOf(s), name,
        desc: (s.ev ? 'Cargadores rápidos para carros eléctricos' : 'Gasolina, diésel y un cargador para eléctricos') +
          (s.r && s.r.st ? ` en ${s.r.st}` : '') + '. Detente junto a los surtidores y presiona G (o toca ⛽) para cargar, arreglar o pintar el carro.',
        r: 20, x: s.x, z: s.z, short: s.ev ? 'Electrolinera' : s.b || 'Gasolinera', kind: s.ev ? 'ev' : 'fuel',
      });
    }
    // ?en=gasolinera: la primera de la lista cerca de Sauces (o cualquiera); ?en=electrolinera
    const near = (x, z) => this.stations.filter((s) => !s.ev).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
    const g = near(-700, -8800);
    if (g) this.lm.pos.gasolinera = [g.x - 25, g.z - 25];
    const ev = this.stations.find((s) => s.ev);
    if (ev) this.lm.pos.electrolinera = [ev.x - 25, ev.z - 25];
  }

  setHUD(hud) {
    this.hud = hud;
    this.fuelEl = document.getElementById('fuel');
    this.fuelBar = document.getElementById('fuel-bar');
    this.fuelTxt = document.getElementById('fuel-txt');
    this.shopEl = document.getElementById('shop');
    this.btn = document.getElementById('btn-fuel');
    if (this.btn) this.btn.addEventListener('click', () => this.action());
    if (this.shopEl) this.shopEl.addEventListener('click', (e) => {
      const b = e.target.closest('[data-n]');
      if (b && !b.disabled) this.choose(+b.dataset.n);
      else if (e.target.closest('[data-close]') || e.target === this.shopEl) this.close();
    });
  }

  // ---------- G o ⛽ ----------
  action() {
    if (this.open) return this.close();
    const p = this.player;
    if (!p) return;
    if (this.at && p.vehicle) return this.openShop(this.at);
    const v = p.vehicle;
    const gasCar = v && !fuelSpec(v).ev;
    let best = null, bd = Infinity;
    for (const s of this.stations) {
      if (gasCar && s.ev) continue;
      const d = Math.hypot(s.x - p.pos.x, s.z - p.pos.z);
      if (d < bd) { bd = d; best = s; }
    }
    if (!best || !this.hud) return;
    this.hud.setDest({ x: best.x, z: best.z, name: best.label });
    const dist = bd < 1000 ? Math.round(bd / 10) * 10 + ' m' : (bd / 1000).toLocaleString('es-EC', { maximumFractionDigits: 1 }) + ' km';
    this.hud.toast(`<b>${escapeHTML(best.label)}</b>La gasolinera más cercana, a ${dist}. Quedó marcada en el minimapa.`, 5);
  }

  // ---------- menú de la gasolinera ----------
  openShop(s) {
    const v = this.player && this.player.vehicle;
    if (!v || !this.shopEl) return;
    this.open = true; this.shopAt = s;
    this.paintShop();
    this.shopEl.classList.remove('hidden');
  }
  close() {
    this.open = false;
    if (this.shopEl) this.shopEl.classList.add('hidden');
  }
  // las opciones del menú, numeradas como las teclas
  options() {
    const v = this.player.vehicle, s = this.shopAt, money = this.wallet.money;
    const spec = fuelSpec(v), q = fillQuote(v, money);
    const opts = [];
    const what = spec.ev ? 'Cargar la batería' : spec.diesel ? 'Llenar el tanque de diésel' : 'Llenar el tanque';
    if (!spec.ev && s.ev) opts.push({ n: 1, icon: '⛽', label: what, note: 'Aquí solo hay cargadores para eléctricos', off: true });
    else if (q.need <= 0.01) opts.push({ n: 1, icon: spec.ev ? '⚡' : '⛽', label: what, note: spec.ev ? 'La batería está llena' : 'El tanque está lleno', off: true });
    else if (money < 0.01) opts.push({ n: 1, icon: spec.ev ? '⚡' : '⛽', label: what, note: `Cuesta ${money$(q.full)} y no tienes plata`, off: true });
    else opts.push({
      n: 1, icon: spec.ev ? '⚡' : '⛽', label: q.partial ? (spec.ev ? 'Cargar lo que te alcanza' : 'Poner lo que te alcanza') : what,
      price: q.cost,
      note: q.partial ? `${money$(q.cost)} de ${money$(q.full)} · llega a ${Math.round(((v.fuel ?? 1) + q.units / spec.cap) * 100)}%`
        : `${q.need.toFixed(1)} ${spec.ev ? 'kWh' : 'galones'} a ${money$(spec.ev ? PRICE.kwh : spec.diesel ? PRICE.diesel : PRICE.extra)}`,
      act: 'fill',
    });
    const r = repairQuote(v);
    if (!r.ok) opts.push({ n: 2, icon: '🔧', label: 'Arreglar el carro', note: r.why === 'está sano' ? 'No tiene daños' : 'No tiene arreglo: ' + r.why, off: true });
    else opts.push({ n: 2, icon: '🔧', label: 'Arreglar el carro', price: r.cost, note: r.cost > money ? `Te faltan ${money$(r.cost - money)}` : `Queda como nuevo (${Math.round((v.damage || 0) * 100)}% de daño)`, off: r.cost > money, act: 'repair' });
    const paint = canPaint(v);
    const dented = !!(v.mesh && v.mesh.userData.body && v.mesh.userData.body.userData.dentGeo);
    // los colores de fábrica de ese modelo (o los que se le escogieron en el panel); con tecla, los siete primeros
    if (v.t.model) carColors(v.t.model.id).forEach((col, i) => {
      const same = v.paint === col || (!v.paint && v.t.paint === col);
      opts.push({
        n: 3 + i, swatch: col, label: nombreColor(v.t.model.id, col) || 'este color', price: PRICE.paint,
        off: !paint || dented || same || PRICE.paint > money, act: 'paint', col,
        note: !paint ? 'no se pinta' : dented ? 'arréglalo primero' : same ? 'ya es de este color' : '',
      });
    });
    return opts;
  }
  paintShop() {
    const v = this.player.vehicle, s = this.shopAt;
    const spec = fuelSpec(v), opts = this.options();
    const pct = Math.round((v.fuel ?? 1) * 100);
    const touch = document.body.classList.contains('touch');
    const key = (n) => (touch ? '' : `<kbd>${n}</kbd>`);
    const rows = opts.filter((o) => !o.swatch).map((o) => `<button class="shop-row" data-n="${o.n}"${o.off ? ' disabled' : ''}>${key(o.n)}<span class="ico">${o.icon}</span><span class="txt"><b>${escapeHTML(o.label)}</b><small>${escapeHTML(o.note || '')}</small></span>${o.price ? `<span class="price">${money$(o.price)}</span>` : ''}</button>`).join('');
    const sw = opts.filter((o) => o.swatch);
    const paintOk = sw.some((o) => !o.off);
    const sws = sw.map((o) => `<button class="swatch" data-n="${o.n}" title="${escapeHTML(o.label + (o.note ? ' · ' + o.note : ''))}" aria-label="Pintar de ${escapeHTML(o.label)}"${o.off ? ' disabled' : ''}><i style="background:${o.swatch}"></i>${touch || o.n > 9 ? '' : `<kbd>${o.n}</kbd>`}</button>`).join('');
    const paintNote = !canPaint(v) ? 'Este carro no se puede pintar (' + (v.t.sinPintar ? 'va con sus dibujos a mano' : 'taxi, patrullero o emergencia') + ').'
      : v.mesh && v.mesh.userData.body && v.mesh.userData.body.userData.dentGeo ? 'Arréglalo primero para poder pintarlo.'
      : PRICE.paint > this.wallet.money ? `La pintura cuesta ${money$(PRICE.paint)}.` : `Pintura completa: ${money$(PRICE.paint)}.`;
    this.shopEl.innerHTML = `<div class="sheet"><button class="close" data-close aria-label="Cerrar">✕</button>
      <h2>${escapeHTML(s.label)}</h2>
      <div class="sub">Tienes <b>${money$(this.wallet.money)}</b> · ${spec.ev ? 'batería' : 'tanque'} al ${pct}% · daño ${Math.round((v.damage || 0) * 100)}%</div>
      ${rows}
      <div class="paint"><div class="ptitle">🎨 Cambiarle el color <small>${escapeHTML(paintNote)}</small></div><div class="sws${paintOk ? '' : ' off'}">${sws}</div></div>
      <div class="foot">${touch ? 'Toca fuera para cerrar' : '<kbd>Esc</kbd> o <kbd>G</kbd> cierra'}</div></div>`;
  }
  choose(n) {
    const v = this.player && this.player.vehicle;
    if (!this.open || !v) return; // sin carro (por ejemplo, a mitad de un viaje con «Ir ahí») no hay qué cargar
    const o = this.options().find((q) => q.n === n);
    if (!o || o.off) return;
    if (o.act === 'fill') {
      const q = fillQuote(v, this.wallet.money);
      if (q.cost <= 0 || !this.wallet.spend(q.cost)) return;
      v.fuel = Math.min(1, (v.fuel ?? 1) + q.units / q.spec.cap);
      if (q.need - q.units < 0.05) v.fuel = 1;
      this.lowWarned = v.fuel < 0.15;
      this.hud.flash(q.spec.ev ? `Batería al ${Math.round(v.fuel * 100)}%` : `Tanque al ${Math.round(v.fuel * 100)}%`, 2.5);
    } else if (o.act === 'repair') {
      const r = repairQuote(v);
      if (!r.ok || !this.wallet.spend(r.cost)) return;
      this.damage.repair(v);
      this.hud.flash('El carro quedó como nuevo', 2.5);
    } else if (o.act === 'paint') {
      if (!this.wallet.spend(PRICE.paint)) return;
      if (!repaintCar(v, o.col)) { this.wallet.add(PRICE.paint); return; }
      this.hud.flash(`Pintado de ${o.label.toLowerCase()}`, 2.5);
    }
    this.paintShop();
  }

  // ---------- cada cuadro ----------
  update(dt, player) {
    this.player = player;
    const v = player.vehicle;
    // consumo: solo el carro que manejas gasta, según lo recorrido y cuánto aceleras
    // (con el gasto apagado en el menú de opciones, options.js, no gasta nada)
    if (v) {
      if (v.fuel === undefined) v.fuel = v.own ? 0.35 : v.fire || v.amb ? 1 : round2(0.25 + Math.random() * 0.6);
      if (v !== this.lastV) { this.lastV = v; this.lastPos = { x: v.pos.x, z: v.pos.z }; this.lowWarned = v.fuel < 0.15; this.emptyWarned = v.fuel <= 0; }
      const d = Math.hypot(v.pos.x - this.lastPos.x, v.pos.z - this.lastPos.z);
      this.lastPos.x = v.pos.x; this.lastPos.z = v.pos.z;
      if (this.libre) v.fuel = 1; // probando un vehículo desde el panel (prueba.js): no gasta
      else if (d > 0 && d < 8 && v.fuel > 0 && prefs.gasto) {
        const spec = fuelSpec(v);
        const th = Math.abs(v.wantThrottle || 0);
        v.fuel = Math.max(0, v.fuel - ((d / 1000) * spec.perKm * (0.6 + 0.4 * th)) / spec.cap);
        if (v.fuel < 0.15 && !this.lowWarned) {
          this.lowWarned = true;
          this.hud && this.hud.toast(`<b>${spec.ev ? 'Batería baja' : 'Te queda poca gasolina'}</b>${document.body.classList.contains('touch') ? 'Toca ⛽' : 'Presiona G'} para marcar la gasolinera más cercana.`, 5);
        }
        if (v.fuel <= 0 && !this.emptyWarned) {
          this.emptyWarned = true;
          this.hud && this.hud.toast(`<b>${spec.ev ? 'Te quedaste sin batería' : 'Te quedaste sin gasolina'}</b>El carro ya no acelera. Bájate y busca otro, o empújalo hasta una gasolinera.`, 6);
        }
      }
    } else this.lastV = null;
    this.paintGauge(v);
    // gasolineras: se arman cerca y se desarman lejos; ¿estás junto a una isla?
    this.t -= dt;
    if (this.t <= 0) {
      this.t = 0.25;
      const px = player.pos.x, pz = player.pos.z;
      let at = null;
      for (const s of this.stations) {
        const d = Math.hypot(s.x - px, s.z - pz);
        if (!s.obj && d < 420) this.build(s);
        else if (s.obj && d > 620) this.unbuild(s);
        if (v && d < AT && v.absSpeed < 1.5 && !this.libre) at = s;
      }
      if (at && at !== this.at && this.hud) this.hud.flash(document.body.classList.contains('touch') ? 'Toca ⛽ para cargar, arreglar o pintar' : 'G para cargar, arreglar o pintar el carro', 4);
      this.at = at;
      if (this.btn) this.btn.classList.toggle('on', !!at);
    }
    if (this.open && (!v || !this.shopAt || Math.hypot(this.shopAt.x - v.pos.x, this.shopAt.z - v.pos.z) > AT + 4 || v.absSpeed > 3)) this.close();
  }

  paintGauge(v) {
    if (!this.fuelEl) return;
    this.fuelEl.classList.toggle('hidden', !v);
    if (!v) return;
    const pct = Math.max(0, Math.round(v.fuel * 100)), free = !prefs.gasto;
    if (pct === this.lastPct && v === this.gaugeV && free === this.lastFree) return;
    this.lastPct = pct; this.gaugeV = v; this.lastFree = free;
    const ev = fuelSpec(v).ev;
    // con el gasto apagado: el nivel no baja, la barra va en gris y lleva ∞
    this.fuelTxt.textContent = `${ev ? '⚡' : '⛽'} ${pct}%${free ? ' ∞' : ''}`;
    this.fuelBar.style.width = pct + '%';
    this.fuelEl.classList.toggle('low', pct < 15 && !free);
    this.fuelEl.classList.toggle('free', free);
    this.fuelEl.title = free ? 'Sin gasto de combustible ni batería (menú de opciones, O)' : '';
  }

  // ---------- la gasolinera en 3D ----------
  materials() {
    if (this.mats) return this.mats;
    const sm = (t) => new THREE.MeshBasicMaterial({ map: t, fog: true });
    this.mats = {
      gas: sm(signTexture('GASOLINERA', 'Extra · Diésel · ⚡ Carga', '#1d5c8c')),
      ev: sm(signTexture('ELECTROLINERA', '⚡ Carga rápida', '#2b8a4a')),
      roofGas: sm(signTexture('GASOLINERA', '', '#1d5c8c')),
      roofEv: sm(signTexture('ELECTROLINERA', '', '#2b8a4a')),
    };
    this.signGeo = new THREE.PlaneGeometry(1, 1);
    return this.mats;
  }
  build(s) {
    const mats = this.materials();
    const { P, a } = s.f;
    const y = heightAt(s.x, s.z);
    const b = new Builder();
    const ry = -a; // las cajas se giran con la calle
    const bx = (u, v, y0, lu, h, lv, col) => { const [x, z] = P(u, v); box(b, x, y0, z, lu, h, lv, col, ry); };
    const white = '#f1f1ec', blue = s.ev ? '#2b8a4a' : '#1d5c8c', grey = '#8f8b84', dark = '#24282c';
    // piso de concreto, isla con bordillo amarillo
    bx(0, 0, y - 0.6, CW + 2, 0.72, CD + 1.5, '#b8b4aa');
    bx(0, 0, y + 0.12, IL, 0.25, IW, '#d9d4c7');
    bx(0, IW / 2, y + 0.12, IL, 0.26, 0.08, '#e3b72f'); bx(0, -IW / 2, y + 0.12, IL, 0.26, 0.08, '#e3b72f');
    // surtidores (o cargadores en la electrolinera) y un cargador eléctrico en la punta
    for (const u of [-1.8, 1.8]) {
      if (s.ev) {
        bx(u, 0, y + 0.37, 0.6, 1.8, 0.45, '#e9ecef'); bx(u, 0, y + 1.55, 0.62, 0.3, 0.47, blue);
        bx(u, 0.24, y + 1.0, 0.36, 0.3, 0.02, dark);
      } else {
        bx(u, 0, y + 0.37, 0.9, 1.75, 0.6, white); bx(u, 0, y + 1.6, 0.92, 0.35, 0.62, blue);
        for (const sd of [-1, 1]) { bx(u, sd * 0.31, y + 1.1, 0.5, 0.3, 0.02, dark); bx(u + 0.3, sd * 0.33, y + 0.6, 0.1, 0.55, 0.06, '#222'); }
      }
    }
    bx(IL / 2 - 0.55, 0, y + 0.37, 0.45, 1.5, 0.4, '#2b8a4a'); bx(IL / 2 - 0.55, 0, y + 1.85, 0.47, 0.12, 0.42, white);
    // marquesina con columnas sobre la isla (si OSM no trae su propio techo)
    const top = y + 5.2;
    if (!s.roof) {
      for (const u of [-(IL / 2 - 0.6), IL / 2 - 1.5]) bx(u, 0, y + 0.37, 0.4, top - y - 0.37, 0.4, grey);
      bx(0, 0, top, CW, 0.55, CD, white);
      bx(0, CD / 2, top - 0.05, CW + 0.1, 0.7, 0.1, blue); bx(0, -CD / 2, top - 0.05, CW + 0.1, 0.7, 0.1, blue);
      bx(CW / 2, 0, top - 0.05, 0.1, 0.7, CD + 0.1, blue); bx(-CW / 2, 0, top - 0.05, 0.1, 0.7, CD + 0.1, blue);
    }
    // letrero en un poste a la orilla de la calle
    let sx = s.x, sz = s.z;
    if (s.r) {
      const dx = s.x - s.r.x, dz = s.z - s.r.z, l = Math.hypot(dx, dz) || 1;
      const k = Math.min(l - 4, (s.r.w || 10) / 2 + 2);
      if (l > 8) { sx = s.r.x + (dx / l) * k; sz = s.r.z + (dz / l) * k; }
    }
    const sy = heightAt(sx, sz);
    const signOnPole = s.r && Math.hypot(sx - s.x, sz - s.z) > 8;
    if (signOnPole) {
      box(b, sx, sy - 0.3, sz, 0.35, 7.3, 0.35, grey);
      box(b, sx, sy + 6.6, sz, 4.4, 1.7, 0.4, dark);
    }
    const g = new THREE.Group();
    const mesh = new THREE.Mesh(b.build(), matActor);
    mesh.castShadow = true; mesh.receiveShadow = true;
    g.add(mesh);
    // el letrero mira hacia la cámara (que está al sur, arriba) para que se lea desde el juego
    if (signOnPole) {
      const sg = new THREE.Mesh(this.signGeo, s.ev ? mats.ev : mats.gas);
      sg.scale.set(4.2, 1.31, 1);
      sg.position.set(sx, sy + 7.45, sz + 0.22);
      sg.rotation.x = -0.5;
      g.add(sg);
    }
    if (!s.roof) {
      const rg = new THREE.Mesh(this.signGeo, s.ev ? mats.roofEv : mats.roofGas);
      rg.scale.set(7.2, 2.25, 1);
      rg.rotation.x = -Math.PI / 2;
      rg.position.set(s.x, top + 0.57, s.z);
      g.add(rg);
    }
    this.scene.add(g);
    s.obj = g;
  }
  unbuild(s) {
    this.scene.remove(s.obj);
    s.obj.children[0].geometry.dispose();
    s.obj = null;
  }
}

// marco local: u a lo largo de la calle, v a lo ancho
function frame(s) {
  const a = s.a || 0, ux = Math.cos(a), uz = Math.sin(a), nx = -uz, nz = ux;
  return { a, ux, uz, nx, nz, P: (u, v) => [s.x + ux * u + nx * v, s.z + uz * u + nz * v] };
}
