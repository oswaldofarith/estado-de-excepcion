// HUD: nombre de la calle, velocidad, avisos de lugares y minimapa.
import { edgesNear, nearestEdge } from './graph.js';
import { adminPrefs } from './adminprefs.js';
import { metros } from './ruta.js';
import { camiseta } from './camiseta.js';

// lo que se abre con E junto a un carro que lo trae (player.js panelNear)
const PANEL_NAME = { rr: 'la puerta de atrás', rl: 'la puerta de atrás', hood: 'el capó', gate: 'la compuerta', baúl: 'el baúl', motor: 'la tapa del motor' };
// en el teléfono el aviso va arriba, junto a los botones redondos: tiene que ser corto para no taparlos
const PANEL_SHORT = { rr: 'puerta de atrás', rl: 'puerta de atrás', hood: 'capó', gate: 'compuerta', baúl: 'baúl', motor: 'motor' };
export class HUD {
  constructor(world, landmarks, sectors) {
    this.world = world; this.landmarks = landmarks; this.sectors = sectors;
    this.el = (id) => document.getElementById(id);
    this.street = this.el('street'); this.zone = this.el('zone'); this.spot = this.el('spot');
    this.lastZone = ''; this.lastSpot = '';
    this.speedBox = this.el('speed'); this.kmh = this.el('kmh');
    this.toastEl = this.el('toast'); this.hintEl = this.el('hint');
    // el aviso de un lugar muestra solo el nombre; la descripción se abre al tocar o hacer clic en el nombre.
    // El aviso va después de los controles táctiles, para que el joystick no tape el nombre en el celular.
    const hudEl = this.el('hud');
    if (hudEl && hudEl.parentNode) hudEl.parentNode.appendChild(this.toastEl);
    this.toastEl.addEventListener('click', (e) => {
      const b = e.target.closest('.lugar.con-desc');
      if (!b || !this.toastEl.classList.contains('show')) return;
      e.stopPropagation();
      const open = this.toastEl.classList.toggle('abierto');
      b.setAttribute('aria-expanded', open ? 'true' : 'false');
      const d = this.toastEl.querySelector('.lugar-desc');
      // abierto: tiempo para leer la descripción; cerrado: se va al ratito
      this.toastTimer = open ? Math.max(this.toastTimer, 5 + (d ? d.textContent.length : 0) / 15) : Math.min(Math.max(this.toastTimer, 1.5), 3);
      this.placeAviso();
    });
    // en el celular el aviso sale arriba a la izquierda, bajo el dinero (donde iba la emisora de la radio)
    this.slotEl = this.el('aviso-slot'); this.avisoOn = false;
    this.mm = this.el('minimap');
    this.ctx = this.mm.getContext('2d');
    this.t = 0; this.lastInfo = null; this.toastTimer = 0; this.mmTimer = 0;
    this.lastStreet = '';
    this.enterBtn = this.el('btn-enter');
    this.bBtn = this.el('btn-b');
    this.hornBtn = this.el('btn-horn');
    this.viewBtn = this.el('btn-view');
    this.atrasBtn = this.el('btn-atras');
    this.fightBtns = ['btn-punch', 'btn-kick', 'btn-guard'].map((id) => this.el(id)).filter(Boolean);
    this.radioBtn = this.el('btn-radio');
    this.timeEl = this.el('time'); this.sunEl = this.el('sunmoon');
    this.lastLabel = '';
    this.dest = null; // destino marcado en el mapa grande: {x, z, name}
    this.flashText = ''; this.flashT = 0;
    // ayuda de teclas en pantalla (computadora): cambia a pie o manejando; K la oculta o la muestra
    this.keysEl = this.el('keys'); this.keysState = '';
    try { this.keysHidden = localStorage.getItem('gye-teclas') === 'no'; } catch { this.keysHidden = false; }
  }
  // aviso corto en la pista de abajo, p. ej. «Frena para bajarte»
  flash(text, secs = 1.8) { this.flashText = text; this.flashT = secs; }
  toggleKeys() {
    this.keysHidden = !this.keysHidden;
    try { localStorage.setItem('gye-teclas', this.keysHidden ? 'no' : 'si'); } catch { /* sin almacenamiento */ }
    this.keysState = '';
    this.flash(this.keysHidden ? 'Teclas ocultas · K las vuelve a mostrar' : 'K oculta las teclas', 2.5);
  }
  paintKeys(player, run, muted, foco) {
    if (!this.keysEl) return;
    const state = this.keysHidden ? 'off' : (document.body.classList.contains('probando') ? 'P' : '') + (player.vehicle ? (player.vehicle.fire || player.vehicle.amb ? 'fire' : 'car') : 'foot') + (run ? 'R' : '') + (player.nearRopa ? 'V' : player.nearPuerta ? 'Q' + player.nearPuerta.tecla : '') + (player.near ? 'N' : '') + (player.nearPanel ? 'P' + player.nearPanelName + (player.nearPanelOpen ? 'o' : '') : '') + (player.camYaw != null || player.vistaCarro ? 'L' : '') + (foco ? 'F' : '') + (muted ? 'M' : '') + (this.jobState || '');
    if (state === this.keysState) return;
    this.keysState = state;
    const row = (k, t, on) => `<div${on ? ' class="on"' : ''}><span>${k}</span>${t}</div>`;
    // K la oculta del todo (#keys:empty no se dibuja); la pantalla de F1 recuerda que K la vuelve a mostrar
    if (this.keysHidden) { this.keysEl.innerHTML = ''; return; }
    this.keysEl.classList.remove('mini');
    const common = row('<kbd>C</kbd>', 'zoom') + row('<kbd>T</kbd>', 'adelantar una hora') + row('<kbd>M</kbd>', 'mapa') +
      row('<kbd>N</kbd>', muted ? 'activar el sonido' : 'silenciar') + row('<kbd>P</kbd>', 'teléfono: mensajes y misiones') + row('<kbd>Tab</kbd>', 'historial de misiones') + row('<kbd>O</kbd>', 'opciones') + row('<kbd>K</kbd>', 'ocultar esta ayuda') + row('<kbd>F1</kbd>', 'todos los controles y atajos');
    this.keysEl.innerHTML = player.vehicle
      ? row('<kbd>W</kbd><kbd>S</kbd>', 'acelerar · reversa') + row('<kbd>A</kbd><kbd>D</kbd>', 'girar') +
        row('<kbd>Espacio</kbd>', 'freno de mano') + row('<kbd>E</kbd>', 'bajarte (o Espacio con el carro parado)') +
        row('<kbd>V</kbd>', player.vistaCarro ? 'vista desde arriba (arrastra el ratón para mirar)' : 'vista detrás del vehículo') +
        (player.vistaCarro ? row('<kbd>X</kbd>', 'mirar atrás, mientras la aprietas') : '') +
        row('<kbd>H</kbd>', 'pito') + (document.body.classList.contains('probando') ? '' : row('<kbd>R</kbd><kbd>Q</kbd>', 'cambiar emisora')) + (player.vehicle.fire || player.vehicle.amb ? row('<kbd>L</kbd>', 'sirena y luces') : '') +
        (this.jobState ? row('<kbd>J</kbd>', this.jobState === 'on' ? 'dejar el trabajo' : 'trabajar (pagan por cada uno)', this.jobState === 'on') : '') +
        row('<kbd>G</kbd>', 'gasolinera: cargar, arreglar, pintar') + common
      : foco
        // con un oponente delante, solo lo de la pelea
        ? row('<kbd>A</kbd><kbd>D</kbd>', 'moverte de lado, mirándolo') + row('<kbd>W</kbd><kbd>S</kbd>', 'acercarte · alejarte') +
          row('<kbd>U</kbd><kbd>I</kbd>', 'puñete · patada (tres seguidos: combo)') + row('<kbd>Y</kbd>', 'cubrirte, mientras la aprietas') +
          row('<kbd>A</kbd> o <kbd>D</kbd> ×2', 'esquivar · con <kbd>U</kbd> gancho lateral') + row('<kbd>S</kbd> ×2', 'salir de su alcance') +
          row('<kbd>W</kbd> ×2', 'acercarte rápido · con <kbd>U</kbd> o <kbd>I</kbd> golpe volador') + row('<kbd>K</kbd>', 'ocultar esta ayuda') + row('<kbd>F1</kbd>', 'todos los controles y atajos')
      : (player.camYaw != null ? row('<kbd>W</kbd>', 'avanzar') + row('<kbd>A</kbd><kbd>D</kbd>', 'girar · <kbd>S</kbd> darte la vuelta') : row('<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>', 'caminar')) +
        row('<kbd>V</kbd>', player.camYaw != null ? 'vista desde arriba (arrastra el ratón para mirar)' : 'vista baja, detrás del hombro') +
        row('<kbd>Shift</kbd>', run ? 'corriendo · cambiar a caminar' : 'caminando · cambiar a correr', run) +
        (player.nearRopa ? row('<kbd>E</kbd>', 'cambiarte de ropa', true) + row('<kbd>Espacio</kbd>', player.near ? 'subir al carro' : 'saltar')
          : player.nearPuerta ? row('<kbd>E</kbd>', player.nearPuerta.tecla, true) + row('<kbd>Espacio</kbd>', player.near ? 'subir al carro' : 'saltar')
          : player.nearPanel ? row('<kbd>E</kbd>', (player.nearPanelOpen ? 'cerrar ' : 'abrir ') + PANEL_NAME[player.nearPanelName], true) + row('<kbd>Espacio</kbd>', 'subir al carro')
          : player.near ? row('<kbd>E</kbd><kbd>Espacio</kbd>', 'subir al carro', true) : row('<kbd>Espacio</kbd>', 'saltar')) +
        row('<kbd>U</kbd><kbd>I</kbd>', 'puñete · patada (tres seguidos: combo)') + row('<kbd>Y</kbd>', 'cubrirte, mientras la aprietas') +
        (this.jobState === 'on' ? row('<kbd>J</kbd>', 'dejar el trabajo', true) : '') + row('<kbd>G</kbd>', 'marcar la gasolinera más cercana') +
        row('<kbd>B</kbd>', this.metroAt ? (this.metroAt === 'aero' ? 'Aerovía: escoger dónde bajarte' : 'Metrovía: escoger a dónde ir') : 'marcar la estación de Metrovía más cercana', !!this.metroAt) + common;
  }
  setDest(d) { this.dest = d; this.mmTimer = 0; if (this.ruta) this.ruta.setDest(d); }
  // sky: '☁' nublado o '☂' lloviendo (lluvia.js); si no, sol o luna
  setClock(label, isDay, sky = null) {
    const key = label + (sky || '');
    if (key === this.lastLabel) return;
    this.lastLabel = key;
    this.timeEl.textContent = label;
    this.sunEl.textContent = sky || (isDay ? '☀' : '☾');
  }
  show() { this.el('hud').classList.remove('hidden'); }

  toast(html, secs = 5) {
    this.toastEl.classList.remove('abierto');
    this.toastEl.innerHTML = html;
    this.toastEl.classList.add('show');
    this.toastTimer = secs;
    this.placeAviso();
  }

  // celular: pone el aviso en su sitio (el hueco bajo el dinero, que sube o baja con el nombre de la calle, el
  // combustible y la alerta) y les dice al panel del trabajo o la misión y a la pista dónde termina, para que bajen
  placeAviso() {
    if (!this.slotEl || !document.body.classList.contains('touch')) return;
    const st = document.body.style;
    if (!st || !st.setProperty || !this.slotEl.getBoundingClientRect) return;
    if (!this.toastEl.classList.contains('show')) {
      if (this.avisoOn) { this.avisoOn = false; st.removeProperty('--aviso-fin'); }
      return;
    }
    const r = this.slotEl.getBoundingClientRect();
    if (!r.width && !r.top) return; // HUD escondido: se queda donde estaba
    st.setProperty('--aviso-top', `${Math.round(r.top)}px`);
    st.setProperty('--aviso-left', `${Math.round(r.left)}px`);
    st.setProperty('--aviso-fin', `${Math.round(r.top + this.toastEl.offsetHeight + 8)}px`);
    this.avisoOn = true;
  }

  // aviso de un lugar: el nombre, y la descripción escondida hasta que se toque el nombre
  placeToast(i, note = '') {
    // la descripción cambiada en el panel de administración (texto simple) o la del juego
    const own = i.key ? adminPrefs.text('desc:' + i.key) : null;
    const desc = own ? escapeHTML(own) : (i.desc || '').trim();
    // la flechita va pegada a la última palabra del nombre, para que no quede sola en otro renglón
    const m = /^(.*\s)?([^\s<>&]+)$/.exec(i.name);
    const mas = '<span class="lugar-mas" aria-hidden="true"></span>';
    const nm = m ? `${m[1] || ''}<span class="lugar-fin">${m[2]}${mas}</span>` : i.name + mas;
    const name = desc
      ? `<b class="lugar con-desc" role="button" aria-expanded="false" title="Ver la descripción">${nm}</b><span class="lugar-desc">${desc}</span>`
      : `<b class="lugar">${i.name}</b>`;
    this.toast(name + (note ? `<span class="lugar-nota">${escapeHTML(note)}</span>` : ''), 6);
  }

  update(dt, player) {
    this.t += dt;
    const x = player.pos.x, z = player.pos.z;
    if (this.toastTimer > 0) { this.toastTimer -= dt; if (this.toastTimer <= 0) { this.toastEl.classList.remove('show'); this.placeAviso(); } }
    // calle actual (cada 0.3 s)
    if (this.t > 0.3) {
      this.t = 0;
      if (this.avisoOn || this.toastEl.classList.contains('show')) this.placeAviso();
      const e = nearestEdge(x, z, 25, (e) => !!e.name && e.drive) || nearestEdge(x, z, 12, (e) => !!e.name);
      const name = e ? e.name : '';
      if (name !== this.lastStreet) { this.lastStreet = name; this.street.textContent = name || 'Guayaquil'; }
      // lugar cercano
      let best = null, bd = Infinity;
      for (const i of this.landmarks.info) {
        const d = Math.hypot(i.x - x, i.z - z);
        if (d < i.r && d < bd) { bd = d; best = i; }
      }
      // sobre una escalinata: el número de escalón, como las placas pintadas de Las Peñas
      const st = !player.vehicle && this.landmarks.stairAt ? this.landmarks.stairAt(x, z) : null;
      const tunnel = this.world.elev && this.world.elev.inTunnel;
      // debajo de la calle, siempre el sector; más abajo, el túnel, el escalón o el lugar cercano
      const zone = zoneName(x, z, this.world, this.sectors);
      const spot = tunnel || (st ? `Escalón ${st.step} de ${st.steps}` : best ? best.name : '');
      if (zone !== this.lastZone) { this.lastZone = zone; this.zone.textContent = zone; }
      if (spot !== this.lastSpot) { this.lastSpot = spot; this.spot.textContent = spot; }
      if (st && st.step === st.steps && !this.topToast) { this.topToast = true; this.toast(`<b>¡Llegaste a la cima!</b>Subiste los ${st.steps} escalones del Cerro Santa Ana.`, 5); }
      if (st && st.step < 20) this.topToast = false;
      if (best && best !== this.lastInfo && !(best.kind === 'metro' && player.vehicle)) {
        // al llegar con «Ir ahí» (main.js), el aviso del lugar dice también dónde quedó el carro
        this.placeToast(best, this.arriveNote);
        this.arriveNote = '';
      }
      this.lastInfo = best;
    }
    // velocidad
    if (player.vehicle) {
      this.speedBox.classList.remove('hidden');
      this.kmh.textContent = Math.round(player.vehicle.absSpeed * 3.6);
    } else this.speedBox.classList.add('hidden');
    // pista de subir/bajar
    const stopped = player.vehicle && (player.stoppedT || 0) > 0.35;
    // junto a una puerta de atrás, el capó o la compuerta de un carro que los trae (car3d.js), E los abre y los cierra
    const pn = !player.vehicle && player.nearPanel ? PANEL_NAME[player.nearPanelName] : '', pv = player.nearPanelOpen ? 'cerrar' : 'abrir';
    const rp = !player.vehicle && player.nearRopa, pu = !player.vehicle && !rp && player.nearPuerta; // pu: la puerta de una casa (entradas.js)
    const hint = player.vehicle ? (stopped ? 'E o Espacio para bajarte' : '') : rp ? `E para cambiarte de ropa${player.near ? ' · Espacio para subir al carro' : ''}` : pu ? pu.aviso : pn ? `E para ${pv} ${pn} · Espacio para subir al carro` : player.near ? 'E o Espacio para subir al carro' : '';
    const touchHint = player.vehicle ? '' : rp ? 'Toca «Ropa» para cambiarte' : pu ? pu.aviso : pn ? `Toca «${pv === 'abrir' ? 'Abrir' : 'Cerrar'}»: ${PANEL_SHORT[player.nearPanelName]}` : player.near ? 'Toca «Subir» para manejar' : '';
    if (this.flashT > 0) this.flashT -= dt;
    const h = this.flashT > 0 ? this.flashText : document.body.classList.contains('touch') ? touchHint : hint;
    this.hintEl.textContent = h;
    this.hintEl.classList.toggle('show', !!h);
    if (this.enterBtn) {
      this.enterBtn.textContent = player.vehicle ? 'Bajar' : rp ? 'Ropa' : pu ? 'Abrir' : pn ? (player.nearPanelOpen ? 'Cerrar' : 'Abrir') : player.near || player.entering ? 'Subir' : 'Saltar';
      this.enterBtn.classList.toggle('dim', !!player.entering);
      this.bBtn.textContent = player.vehicle ? 'Freno' : player.running ? 'Caminar' : 'Correr';
      this.bBtn.classList.toggle('on', !player.vehicle && !!player.running);
      if (this.hornBtn) this.hornBtn.classList.toggle('hidden', !player.vehicle);
      if (this.viewBtn) this.viewBtn.classList.toggle('carro', !!player.vehicle);
      if (this.atrasBtn) { this.atrasBtn.classList.toggle('hidden', !player.vehicle || !player.vistaCarro); this.atrasBtn.classList.toggle('on', !!player.mirandoAtras); }
      for (const b of this.fightBtns) b.classList.toggle('hidden', !!player.vehicle || !!player.entering);
    }
    if (this.radioBtn) this.radioBtn.classList.toggle('hidden', !player.vehicle);
    // destino del mapa grande: al llegar, se avisa y se quita
    // (los destinos de los trabajos los maneja jobs.js)
    if (this.dest && !this.dest.job && Math.hypot(this.dest.x - x, this.dest.z - z) < (player.vehicle ? 30 : 18)) {
      this.toast(`<b>Llegaste a tu destino</b>${escapeHTML(this.dest.name)}`, 5);
      this.dest = null;
    }
    // la ruta por las calles hasta el destino (ruta.js): avanza contigo y se calcula otra vez si te desvías
    if (this.ruta) this.ruta.update(dt, player, this.dest);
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
    // agua (solo los polígonos que caen en el minimapa)
    c.fillStyle = '#5c93bd';
    for (const w of this.world.waterBoxes) {
      if (w.x1 < x - R || w.x0 > x + R || w.z1 < z - R || w.z0 > z + R) continue;
      const p = w.p;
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
    // la ruta al destino, calle por calle, del color del destino (ruta.js); del último punto de calle al
    // destino, una línea punteada
    const ruta = this.dest && this.ruta && this.ruta.r ? this.ruta : null;
    if (ruta) {
      const look = this.dest.look, col = look === 'pick' ? '#e09b00' : look === 'drop' ? '#1f9d55' : '#7b2cbf';
      c.save();
      c.lineJoin = 'round';
      c.beginPath();
      ruta.trace((rx, rz) => c.moveTo((rx - x) * S, (rz - z) * S), (rx, rz) => c.lineTo((rx - x) * S, (rz - z) * S), x, z, R * 1.1);
      c.strokeStyle = '#ffffff'; c.lineWidth = 6.5; c.stroke();
      c.strokeStyle = col; c.lineWidth = 3.6; c.stroke();
      const e = ruta.end;
      if (Math.hypot(this.dest.x - e[0], this.dest.z - e[1]) > 12) {
        c.setLineDash([3, 5]); c.lineWidth = 2;
        c.beginPath(); c.moveTo((e[0] - x) * S, (e[1] - z) * S); c.lineTo((this.dest.x - x) * S, (this.dest.z - z) * S); c.stroke();
      }
      c.restore();
    }
    // lugares: punto rojo si está a la vista; si está lejos, una flechita en el borde para los grandes
    c.font = 'bold 9px system-ui'; c.textAlign = 'center';
    for (const i of this.landmarks.info) {
      const px = (i.x - x) * S, pz = (i.z - z) * S;
      const d = Math.hypot(px, pz);
      if (d > W / 2 - 6) {
        if (!i.big || d / S > 2500) continue;
        const ex = (px / d) * (W / 2 - 7), ez = (pz / d) * (W / 2 - 7);
        c.fillStyle = 'rgba(230,57,70,0.85)';
        c.beginPath(); c.arc(ex, ez, 3, 0, Math.PI * 2); c.fill();
        continue;
      }
      if (i.kind === 'metro') {
        // estación de la Metrovía: cuadradito azul con una M
        c.fillStyle = '#1f6f8b'; c.fillRect(px - 5, pz - 5, 10, 10);
        c.fillStyle = '#ffffff'; c.fillText('M', px, pz + 3.5);
        continue;
      }
      if (i.kind === 'hosp') {
        // hospital (hospitals.js): cuadradito azul con una H, como las señales de tránsito
        c.fillStyle = '#1f5fa8'; c.fillRect(px - 5, pz - 5, 10, 10);
        c.fillStyle = '#ffffff'; c.fillText('H', px, pz + 3.5);
        continue;
      }
      if (i.kind === 'fuel' || i.kind === 'ev') {
        // gasolinera (fuel.js): cuadradito naranja con una G; electrolinera: verde con un rayo
        c.fillStyle = i.kind === 'ev' ? '#2b8a4a' : '#d9480f'; c.fillRect(px - 5, pz - 5, 10, 10);
        c.fillStyle = '#ffffff'; c.fillText(i.kind === 'ev' ? '⚡' : 'G', px, pz + 3.5);
        continue;
      }
      if (i.kind === 'ropa') {
        // el ropero (vestuario.js): cuadradito celeste con una camiseta
        c.fillStyle = '#1479b8'; c.fillRect(px - 6, pz - 6, 12, 12); camiseta(c, px, pz, 4.4);
        continue;
      }
      if (i.kind === 'fire') {
        // estación de bomberos (fire.js): cuadradito rojo con una B
        c.fillStyle = '#c8161d'; c.fillRect(px - 5, pz - 5, 10, 10);
        c.fillStyle = '#ffffff'; c.fillText('B', px, pz + 3.5);
        continue;
      }
      c.fillStyle = '#e63946';
      c.beginPath(); c.arc(px, pz, 4, 0, Math.PI * 2); c.fill();
      if (i.short) { c.fillStyle = '#1d3557'; c.fillText(i.short, px, pz - 7); }
    }
    if (this.extra) this.extra(c, x, z, S, R); // puestos y patrulleros (police.js)
    // destino marcado en el mapa grande: alfiler morado, o una flecha en el borde si está lejos
    if (this.dest) {
      const px = (this.dest.x - x) * S, pz = (this.dest.z - z) * S, d = Math.hypot(px, pz);
      // los trabajos: amarillo donde espera la persona, verde donde se la deja (jobs.js), con un anillo que late
      const look = this.dest.look;
      c.fillStyle = look === 'pick' ? '#f2a900' : look === 'drop' ? '#1f9d55' : '#7b2cbf'; c.strokeStyle = '#fff'; c.lineWidth = 1.5;
      if (d < W / 2 - 10) {
        if (look) {
          const k = (performance.now() / 900) % 1;
          c.save(); c.globalAlpha = 1 - k; c.strokeStyle = c.fillStyle; c.lineWidth = 2.5;
          c.beginPath(); c.arc(px, pz, 6 + k * 14, 0, Math.PI * 2); c.stroke(); c.restore();
        }
        c.beginPath(); c.arc(px, pz - 7, look ? 7 : 5.5, 0, Math.PI * 2); c.moveTo(px - 4, pz - 4); c.lineTo(px, pz); c.lineTo(px + 4, pz - 4); c.fill(); c.stroke();
        if (look) { c.save(); c.font = '9px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(look === 'pick' ? '🙋' : '🏁', px, pz - 7); c.restore(); }
      } else {
        const a = Math.atan2(pz, px), rr = W / 2 - 10;
        c.save(); c.translate(Math.cos(a) * rr, Math.sin(a) * rr); c.rotate(a);
        c.beginPath(); c.moveTo(7, 0); c.lineTo(-5, 6); c.lineTo(-5, -6); c.closePath(); c.fill(); c.stroke();
        c.restore();
      }
    }
    // jugador
    const hd = player.vehicle ? player.vehicle.heading : player.heading;
    c.rotate(hd);
    c.fillStyle = '#1d3557';
    c.beginPath(); c.moveTo(8, 0); c.lineTo(-6, 5); c.lineTo(-3, 0); c.lineTo(-6, -5); c.closePath(); c.fill();
    c.restore();
    c.fillStyle = '#1d3557'; c.font = 'bold 12px system-ui'; c.textAlign = 'center';
    c.fillText('N', W / 2, 13);
    if (this.dest) {
      // lo que falta por la calle; sin ruta todavía (o sin camino), en línea recta
      const left = this.ruta ? this.ruta.left : -1;
      const m = left >= 0 ? left : Math.hypot(this.dest.x - x, this.dest.z - z);
      const t = left >= 0 ? metros(m) : m < 1000 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(1).replace('.', ',') + ' km';
      c.font = 'bold 11px system-ui'; c.lineWidth = 3; c.strokeStyle = '#ffffffdd'; c.fillStyle = '#5a189a';
      c.strokeText(t, W / 2, H - 12); c.fillText(t, W / 2, H - 12);
    }
  }
}

export function riverDist(x, z, world) {
  return world.riverDist(x, z);
}
// barrios y ciudadelas (centro aproximado y radio en metros)
const ZONES = [
  ['Cerro del Carmen', -2.1817, -79.8838, 300], ['Puerto Santa Ana', -2.1771, -79.8769, 280],
  ['Atarazana', -2.1738, -79.8885, 420], ['Ciudadela La FAE', -2.1681, -79.8849, 480],
  ['Aeropuerto', -2.1560, -79.8815, 650], ['La Garzota', -2.1421, -79.8857, 420],
  ['Terminal Terrestre', -2.1432, -79.8790, 300], ['Kennedy Norte', -2.1545, -79.8935, 520],
  ['Kennedy', -2.1650, -79.8985, 520], ['Nueva Kennedy', -2.1712, -79.8995, 380], ['Base Aérea Simón Bolívar', -2.1639, -79.8891, 380], ['Urdesa', -2.1644, -79.9070, 620],
  ['Miraflores', -2.1647, -79.9184, 420], ['Ciudad Colón', -2.1534, -79.9062, 350],
  ['Bosques del Salado', -2.1524, -79.9041, 300], ['Ciudadela Modelo', -2.1761, -79.8944, 300],
  ['Ciudadela Bolivariana', -2.1819, -79.8948, 330], ['Ciudadela Universitaria', -2.1811, -79.8990, 330],
  ['Barrio Orellana', -2.1848, -79.8934, 380], ['Barrio Garay', -2.1896, -79.8978, 420],
  ['Ciudadela Ferroviaria', -2.1870, -79.9028, 300], ['Ciudadela Bellavista', -2.1826, -79.9110, 600],
  ['El Paraíso', -2.1689, -79.9233, 450], ['Barrio Puerto Lisa', -2.2049, -79.9131, 600],
  ['Alborada', -2.1365, -79.9010, 720], ['Sauces', -2.1235, -79.8955, 640],
  ['Brisas del Río', -2.1295, -79.8845, 240], ['Acuarela del Río', -2.1335, -79.8835, 240],
  ['La Puntilla (Samborondón)', -2.1525, -79.8615, 520], 
  // la Isla Mocolí, en el río Babahoyo frente a La Puntilla
  ['Isla Mocolí', -2.1060, -79.8600, 900],
  // Durán, al otro lado del río (pipeline/duran.mjs): la entrada del puente, la estación, La Ferroviaria, el centro,
  // Primavera II, la 2 de Mayo, Abel Gilbert y el malecón de la Aerovía
  ['Durán (entrada del puente)', -2.1630, -79.8463, 250], ['Durán (estación del tren)', -2.1661, -79.8469, 170],
  ['La Ferroviaria (Durán)', -2.1695, -79.8457, 420], ['Centro de Durán', -2.1702, -79.8519, 380],
  ['Primavera II (Durán)', -2.1772, -79.8434, 450], ['Cdla. 2 de Mayo (Durán)', -2.1819, -79.8462, 260],
  ['Abel Gilbert (Durán)', -2.1838, -79.8545, 520], ['Malecón de la Aerovía (Durán)', -2.1878, -79.8556, 230],
  // el norte de Durán (pipeline/duranorte.mjs): los barrios hasta el Peñón del Río, el Club El Pedregal y el cerro
  ['Primavera 1 (Durán)', -2.1640, -79.8415, 330], ['Abel Gilbert 1 (Durán)', -2.1605, -79.8375, 380],
  ['Divino Niño (Durán)', -2.1683, -79.8345, 260], ['La Unión (Durán)', -2.1678, -79.8302, 280],
  ['Héctor Cobos (Durán)', -2.1476, -79.8333, 600], ['San Gabriel (Durán)', -2.1565, -79.8236, 380],
  ['Club El Pedregal (Durán)', -2.1494, -79.8400, 200], ['Peñón del Río (Durán)', -2.1260, -79.8360, 650],
  // el resto de Durán (pipeline/recreo.mjs): las etapas de El Recreo y la vía a Yaguachi hasta el Redondel La Toma
  ['El Recreo 1ra etapa (Durán)', -2.1826, -79.8167, 330], ['El Recreo 2da etapa (Durán)', -2.1752, -79.8079, 380],
  ['El Recreo 5ta etapa (Durán)', -2.1685, -79.8021, 380], ['El Recreo 4ta etapa (Durán)', -2.1649, -79.7929, 380],
  ['El Recreo (Durán)', -2.1695, -79.8035, 900], ['Ciudad Doral (Durán)', -2.1790, -79.8197, 300],
  ['Cerro Grande (Durán)', -2.1752, -79.7890, 380], ['Vía a Yaguachi (Durán)', -2.1640, -79.7880, 700],
  ['Redondel La Toma (Durán)', -2.1520, -79.7755, 160],
  ['Gran Colonia (Durán)', -2.1681, -79.7756, 380], ['Villa Hermosa (Durán)', -2.1724, -79.7750, 340],
  ['Villas de Santay (Durán)', -2.1802, -79.7739, 170], ['CasaBlanca (Durán)', -2.1464, -79.7822, 190],
  // el sur de Durán (pipeline/santay.mjs): las ciudadelas tienen contorno en OSM; aquí lo que no lo tiene
  ['Hospital Ortega Moreira (Durán)', -2.1841, -79.8296, 130], ['Club Deportivo Difare (Durán)', -2.1801, -79.8267, 160],
  ['UMO Zona 8 (Durán)', -2.1837, -79.8150, 130], ['Vía Durán–Tambo (zona industrial)', -2.1960, -79.8050, 900],
  // norte nuevo: Sanabria no figura en OpenStreetMap; su lugar es aproximado, entre Guayacanes y Samanes
  ['Parque Samanes', -2.1025, -79.9000, 560], ['Parque Samanes', -2.1010, -79.8870, 520],
  ['Samanes', -2.1115, -79.9045, 520], ['Guayacanes', -2.1180, -79.8870, 430], ['Sanabria', -2.1150, -79.8920, 240],
  ['Los Vergeles', -2.0915, -79.9060, 560], ['Las Orquídeas', -2.0865, -79.9140, 480],
  // La Aurora (Daule): entre las etapas, donde OSM no tiene contorno
  ['Villa Italia (La Aurora)', -2.0597, -79.9322, 450], ['La Rioja (La Aurora)', -2.0515, -79.9333, 450],
  // La Joya y Villa del Rey, y el cerro que las separa de La Rioja
  ['Cerro entre La Rioja y La Joya', -2.0490, -79.9235, 350], ['La Joya', -2.0360, -79.9160, 650], ['Villa del Rey', -2.0230, -79.9190, 450],
  // la vía a Samborondón: El Batán, Ciudad Celeste e Isla Celeste
  ['Vía a Samborondón', -2.0980, -79.8730, 520], ['El Batán', -2.0745, -79.8710, 420],
  ['Ciudad Celeste', -2.0745, -79.8520, 650], ['Isla Celeste', -2.0795, -79.8370, 400],
  // el norte de Samborondón hasta los límites del mapa (pipeline/sambonorte.mjs)
  ['Vía a Salitre', -2.0400, -79.8680, 900], ['Málaga (vía a Salitre)', -2.0250, -79.8685, 380],
  ['Vía a Samborondón km 13', -2.0395, -79.8520, 600], ['Barranca', -2.0520, -79.8380, 520],
  ['Redondel de Samborondón', -2.0368, -79.8315, 260], ['Vía al PAN', -2.0420, -79.8180, 600],
  ['Puente Alterno Norte', -2.0446, -79.8044, 330],
  // Nuevo Samborondón al este de Ciudad Celeste (pipeline/nuevosamb.mjs)
  ['La Costa', -2.0750, -79.8315, 260], ['Guayaquil Country Club', -2.0675, -79.8130, 620],
  ['Santiago del Nuevo Samborondón', -2.0905, -79.8135, 420], ['Nuevo Samborondón', -2.0790, -79.8200, 900],
  // la Perimetral norte y la vía a Daule, donde OSM no tiene contorno del barrio
  ['La Prosperina', -2.1391, -79.9395, 450], ['La Florida', -2.1265, -79.9330, 420], ['Pancho Jácome', -2.1309, -79.9455, 420],
  ['El Fortín', -2.1146, -79.9528, 480], ['Entrada de la 8', -2.1198, -79.9497, 220], ['Montebello', -2.0866, -79.9425, 420],
  ['Bastión Popular', -2.0933, -79.9257, 520], ['Zona industrial vía a Daule', -2.1050, -79.9380, 520],
  ['Zona industrial de Pascuales', -2.0620, -79.9440, 520], ['Pascuales', -2.0695, -79.9340, 520],
  // la vía a Daule del km 17 a El Pantanal
  ['Vía a Daule km 17', -2.0420, -79.9460, 520], ['Ciudad Santiago', -2.0222, -79.9394, 480], ['Los Lojas', -2.0136, -79.9414, 280],
  ['Vía a Daule km 22', -2.0125, -79.9580, 520], ['Lago de Capeira', -2.0065, -79.9689, 380], ['El Pantanal', -2.0024, -79.9646, 300],
  // el noroeste por la Av. Casuarina, donde OSM no tiene contorno del barrio (pipeline/noroeste.mjs)
  ['Flor de Bastión', -2.1040, -79.9680, 900], ['Socio Vivienda', -2.1350, -79.9680, 600], ['Sergio Toral', -2.1100, -79.9870, 800],
  ['Monte Sinaí', -2.1215, -80.0080, 900],
];
let zonesXZ = null;
// lugares grandes que para la gente son «el sector» aunque estén dentro de otro (el Parque Samanes)
// el norte de Durán: los puntos sueltos de OSM (la Liga Cantonal, el Max Cortez) alcanzan más de 1 km y taparían los barrios
const OVER = new Set(['Parque Samanes', 'Primavera 1 (Durán)', 'Abel Gilbert 1 (Durán)', 'Divino Niño (Durán)', 'La Unión (Durán)',
  'Héctor Cobos (Durán)', 'San Gabriel (Durán)', 'Club El Pedregal (Durán)', 'Peñón del Río (Durán)',
  'El Recreo 1ra etapa (Durán)', 'El Recreo 2da etapa (Durán)', 'El Recreo 5ta etapa (Durán)', 'El Recreo 4ta etapa (Durán)',
  'Cerro Grande (Durán)', 'Redondel La Toma (Durán)', 'Gran Colonia (Durán)', 'Villa Hermosa (Durán)', 'Villas de Santay (Durán)',
  'CasaBlanca (Durán)']);
// la Isla Santay: su contorno de OpenStreetMap simplificado (lat, lon), para nombrarla aunque no sea un barrio
const SANTAY = [-2.2534, -79.8429, -2.2533, -79.8404, -2.2491, -79.8391, -2.2334, -79.8393, -2.2152, -79.8336, -2.2073, -79.8340, -2.2020, -79.8370, -2.1957, -79.8437, -2.1937, -79.8616, -2.2078, -79.8740, -2.2139, -79.8772, -2.2204, -79.8776, -2.2307, -79.8676, -2.2418, -79.8603, -2.2431, -79.8571, -2.2441, -79.8584, -2.2468, -79.8560, -2.2515, -79.8504];
let santayXZ = null;
function zoneName(x, z, world, sectors) {
  if (!zonesXZ) {
    const o = world.manifest.origin;
    const KX = 111320 * Math.cos((o.lat * Math.PI) / 180), KZ = 110574;
    zonesXZ = ZONES.map(([n, lat, lon, r]) => ({ n, x: (lon - o.lon) * KX, z: (o.lat - lat) * KZ, r }));
    santayXZ = [];
    for (let i = 0; i < SANTAY.length; i += 2) santayXZ.push((SANTAY[i + 1] - o.lon) * KX, (o.lat - SANTAY[i]) * KZ);
  }
  // agua
  if (world.inWater(x, z)) {
    // al norte de Samanes (Metrópolis, el puente a La Joya) el agua es el Daule
    // (en Ciudad Celeste, el canal y el río del este son del Babahoyo)
    if (z < -12500) return x > 2300 ? 'Río Babahoyo' : 'Río Daule';
    // al sur: el puerto está sobre el Estero Salado; La Playita y el canal del este dan al Guayas
    if (z > 7000) return x > -900 ? 'Río Guayas' : 'Estero Salado';
    if (x < -1200) return 'Estero Salado';
    // el brazo entre La Puntilla y la Isla Mocolí también es del Babahoyo
    if (z < -3500 && x > -1200) return x > 2300 || (x > 1200 && z < -7800 && z > -11600) ? 'Río Babahoyo' : 'Río Daule';
    if (x > 0) return 'Río Guayas';
  }
  // la Isla Santay (y sus orillas de manglar)
  {
    const p = santayXZ;
    let c = false;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      const zi = p[i + 1], zj = p[j + 1];
      if (zi > z !== zj > z && x < ((p[j] - p[i]) * (z - zi)) / (zj - zi) + p[i]) c = !c;
    }
    if (c) return 'Isla Santay';
  }
  // el Malecón: la franja junto al río en el centro
  if (z > -800 && z < 1300 && x > 150 && x < 2300 && riverDist(x, z, world) < 110) return 'Malecón 2000';
  for (const zn of zonesXZ) if (OVER.has(zn.n) && Math.hypot(x - zn.x, z - zn.z) < zn.r * 0.8) return zn.n;
  // contornos de OpenStreetMap (barrio, ciudadela o etapa)
  const s = sectors && sectors.at(x, z);
  if (s) return s;
  // donde OSM no tiene contorno: el barrio más cercano de la lista (si está razonablemente cerca)
  let best = null, bd = 1.7;
  for (const zn of zonesXZ) {
    const d = Math.hypot(x - zn.x, z - zn.z) / zn.r;
    if (d < bd) { bd = d; best = zn.n; }
  }
  return best || (z > -1700 && x > -900 ? 'Centro' : 'Guayaquil');
}

function escapeHTML(s) {
  return String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
}
