// Sonido 100 % procedural con Web Audio: no usa grabaciones, así que no hay licencias de por medio.
// Motor de carro moderno (suave, con seis cambios), ruido de llantas y viento, chirrido de llantas, golpes, pito, rumor de ciudad, olas del río,
// pájaros de día y grillos de noche. Arranca con el toque de "Jugar" (iOS lo exige).

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class CityAudio {
  constructor() {
    this.ctx = null;
    try { this.muted = localStorage.getItem('gye-sound') === 'off'; } catch { this.muted = false; } // sin almacenamiento
    this.hornOn = false;
    this.birdT = 2; this.cricketT = 1; this.farHornT = 8; this.hitCool = 0;
  }

  // llamar dentro de un toque o clic
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    // un compresor suave evita picos cuando suenan varias cosas a la vez
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 4;
    this.master.connect(comp).connect(ctx.destination);

    // ruidos base (un segundo y medio en bucle)
    this.white = this.noiseBuffer('white');
    this.brown = this.noiseBuffer('brown');

    // motor de un carro moderno: un ronroneo grave y redondo (pocos armónicos, que bajan rápido),
    // el pulso del cigüeñal media octava abajo y un pasabajos sin resonancia; la admisión suena
    // solo cuando se pisa a fondo. Así no suena a moto ni a cortadora de césped.
    const smooth = this.smoothWave();
    this.eng = ctx.createGain(); this.eng.gain.value = 0;
    this.engF = ctx.createBiquadFilter(); this.engF.type = 'lowpass'; this.engF.Q.value = 0.7;
    this.o1 = ctx.createOscillator(); this.o1.setPeriodicWave(smooth);
    this.o2 = ctx.createOscillator(); this.o2.type = 'sine';
    const g2 = ctx.createGain(); g2.gain.value = 0.45;
    this.o1.connect(this.engF); this.o2.connect(g2).connect(this.engF);
    this.engF.connect(this.eng).connect(this.master);
    this.o1.start(); this.o2.start();
    this.intake = this.loop(this.brown, 'bandpass', 420, 1.4, 0);
    // ruido de las llantas en el asfalto y del viento: lo que más se oye adentro de un carro andando
    this.road = this.loop(this.brown, 'lowpass', 420, 0.6, 0);
    this.wind = this.loop(this.white, 'lowpass', 1100, 0.5, 0);

    // eléctricos: un zumbido agudo y suave que sube con la velocidad (casi no se oye)
    this.whine = ctx.createGain(); this.whine.gain.value = 0;
    const wf = ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.Q.value = 6; wf.frequency.value = 900;
    this.w1 = ctx.createOscillator(); this.w1.type = 'sine';
    this.w2 = ctx.createOscillator(); this.w2.type = 'triangle';
    const wg = ctx.createGain(); wg.gain.value = 0.35;
    this.w1.connect(wf); this.w2.connect(wg).connect(wf);
    wf.connect(this.whine).connect(this.master);
    this.w1.start(); this.w2.start();
    // aspereza del diésel: ruido que late al ritmo del motor
    this.rough = this.loop(this.brown, 'lowpass', 260, 1.2, 0);
    // los carros que pasan cerca: otro motor más bajito, y su zumbido si son eléctricos
    this.pass = ctx.createGain(); this.pass.gain.value = 0;
    this.passF = ctx.createBiquadFilter(); this.passF.type = 'lowpass'; this.passF.Q.value = 2; this.passF.frequency.value = 500;
    this.p1 = ctx.createOscillator(); this.p1.setPeriodicWave(smooth);
    this.p1.connect(this.passF).connect(this.pass).connect(this.master); this.p1.start();
    this.passTire = this.loop(this.brown, 'bandpass', 520, 0.8, 0);
    this.passWhine = ctx.createGain(); this.passWhine.gain.value = 0;
    this.pw = ctx.createOscillator(); this.pw.type = 'sine';
    this.pw.connect(this.passWhine).connect(this.master); this.pw.start();

    // llantas
    this.skid = this.loop(this.white, 'bandpass', 1900, 9, 0);
    // rumor de ciudad
    this.city = this.loop(this.brown, 'lowpass', 380, 0.7, 0);
    // río: ruido que sube y baja como olas
    this.river = this.loop(this.white, 'lowpass', 700, 0.5, 0);
    this.wavePhase = 0;

    // pito: dos cuadradas desafinadas
    this.horn = ctx.createGain(); this.horn.gain.value = 0;
    const hf = ctx.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 1800;
    for (const f of [392, 494]) { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f; o.connect(hf); o.start(); }
    hf.connect(this.horn).connect(this.master);

    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend(); else this.ctx.resume();
    });
  }

  // onda con armónicos que caen rápido (casi senoidal, con algo de cuerpo)
  smoothWave() {
    const n = 9, re = new Float32Array(n), im = new Float32Array(n);
    const amp = [0, 1, 0.55, 0.22, 0.12, 0.05, 0.03, 0.015, 0.008];
    for (let i = 1; i < n; i++) im[i] = amp[i];
    return this.ctx.createPeriodicWave(re, im);
  }

  noiseBuffer(kind) {
    const ctx = this.ctx, n = Math.floor(ctx.sampleRate * 1.5);
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
    }
    return buf;
  }

  loop(buf, type, freq, q, vol) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.value = vol;
    src.connect(f).connect(g).connect(this.master);
    src.start(0, Math.random() * 1.4);
    return { g, f };
  }

  setMuted(m) {
    this.muted = m;
    try { localStorage.setItem('gye-sound', m ? 'off' : 'on'); } catch { /* sin almacenamiento */ }
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.05);
  }

  // un sonido corto con envolvente
  blip({ type = 'sine', f0, f1, dur, vol, at = 0, filter }) {
    const ctx = this.ctx, t = ctx.currentTime + at;
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.02, dur / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = o.connect(g);
    if (filter) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = filter; node = g.connect(fl); }
    node.connect(this.master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  thud(strength) {
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.brown;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260 + strength * 30;
    const g = ctx.createGain();
    const v = clamp(strength / 14, 0.15, 1) * 1.4;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random()); src.stop(t + 0.4);
    this.blip({ type: 'triangle', f0: 120, f1: 45, dur: 0.25, vol: v * 0.5 });
  }

  // un carro que explota: estruendo grave y ruido que se apaga (más bajo de lejos)
  boom(dist) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const ctx = this.ctx, t = ctx.currentTime;
    const k = clamp(1 - dist / 260, 0.05, 1);
    const src = ctx.createBufferSource(); src.buffer = this.brown;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.setValueAtTime(1800 * k + 200, t); f.frequency.exponentialRampToValueAtTime(90, t + 1.6);
    const g = ctx.createGain();
    g.gain.setValueAtTime(2.6 * k, t); g.gain.exponentialRampToValueAtTime(0.001, t + 2.2);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random()); src.stop(t + 2.3);
    this.blip({ type: 'sine', f0: 95, f1: 28, dur: 1.1, vol: 0.9 * k });
    this.blip({ type: 'triangle', f0: 60, f1: 22, dur: 1.6, vol: 0.5 * k, at: 0.05 });
  }

  // motor que no arranca: el arranque gira, tose y se apaga; un eléctrico solo pita su aviso
  crank(ev) {
    if (ev) {
      this.blip({ type: 'sine', f0: 880, f1: 880, dur: 0.16, vol: 0.05 });
      this.blip({ type: 'sine', f0: 660, f1: 660, dur: 0.22, vol: 0.05, at: 0.22 });
      return;
    }
    for (let i = 0; i < 5; i++) this.blip({ type: 'sawtooth', f0: 72 + Math.random() * 8, f1: 48, dur: 0.12, vol: 0.09, at: i * 0.14, filter: 520 });
    this.blip({ type: 'square', f0: 110, f1: 40, dur: 0.18, vol: 0.06, at: 0.75, filter: 400 });
    this.blip({ type: 'triangle', f0: 900, f1: 700, dur: 0.05, vol: 0.03, at: 0.95 }); // tintineo de algo suelto
  }

  // h: 0 a 24; nearRiver en metros
  update(dt, { vehicle, night, nearRiver, near, burn }) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime, S = (p, v, k = 0.08) => p.setTargetAtTime(v, t, k);

    // ---- motor ----
    if (vehicle) {
      const sp = vehicle.absSpeed, max = vehicle.t.max;
      // seis cambios: con el pie suave pasa de cambio temprano (motor tranquilo, como un carro
      // moderno); pisando a fondo estira cada cambio
      const r = clamp(sp / max, 0, 1) * 6;
      const gear = Math.min(5, Math.floor(r));
      const inGear = r - gear;
      const load = clamp(Math.abs(vehicle.throttle || 0), 0, 1);
      const rpm = clamp(0.14 + (gear === 0 ? inGear * 0.3 : 0.1 + inGear * (0.3 + load * 0.45)) + load * 0.05, 0.14, 1);
      const snd = vehicle.t.snd || { p: vehicle.type === 'bus' || vehicle.type === 'pickup' ? 0.7 : 1, rough: vehicle.type === 'bus' ? 0.6 : 0 };
      const f = (26 + rpm * 150) * snd.p;
      // eléctrico: sin motor, solo el zumbido; híbrido: en silencio cuando va despacio y sin pisar fuerte
      const electric = snd.ev || (snd.hybrid && sp < 7 && load < 0.7);
      S(this.o1.frequency, f, 0.06);
      S(this.o2.frequency, f / 2, 0.06);
      S(this.engF.frequency, (170 + rpm * 520 + load * 380) * (snd.v8 ? 0.8 : 1), 0.1);
      // destrozado: el motor está apagado; al pisar, el arranque gira y no prende
      const dead = !!vehicle.dead, dmg = vehicle.damage || 0;
      const sput = !dead && dmg > 0.72 && vehicle.mis ? 0.25 : 1; // falla: el motor se corta a ratos
      this.crankT = (this.crankT || 0) - dt;
      if (dead && (vehicle.wantThrottle || 0) > 0.2 && this.crankT <= 0) { this.crank(snd.ev); this.crankT = snd.ev ? 1.6 : 1.4; }
      // golpeteo y ruido metálico de un motor muy golpeado
      this.knockT = (this.knockT || 0) - dt;
      if (!dead && !electric && dmg > 0.72 && this.knockT <= 0) {
        this.knockT = 0.08 + (1 - load) * 0.25 + Math.random() * 0.12;
        this.blip({ type: 'square', f0: 140 + rpm * 120, f1: 70, dur: 0.05, vol: 0.018 + load * 0.02, filter: 900 });
      }
      S(this.eng.gain, electric || dead ? 0 : (0.03 + load * 0.045 + rpm * 0.02) * (snd.v8 ? 1.35 : snd.rough ? 1.1 : 1) * sput, electric ? 0.25 : 0.05);
      S(this.intake.g.gain, electric || dead ? 0 : load * rpm * 0.03 * sput, 0.12);
      S(this.intake.f.frequency, 260 + rpm * 700, 0.1);
      const v = clamp(sp / 30, 0, 1.3);
      S(this.road.g.gain, v * 0.045, 0.2);
      S(this.road.f.frequency, 260 + v * 260, 0.2);
      S(this.wind.g.gain, v * v * 0.018, 0.2);
      const wv = electric ? clamp(sp / 30, 0, 1) * 0.035 + (dead ? 0 : load * 0.012) : 0;
      S(this.whine.gain, wv, 0.12);
      S(this.w1.frequency, (260 + sp * 34) * (snd.p || 1), 0.05);
      S(this.w2.frequency, (520 + sp * 68) * (snd.p || 1), 0.05);
      S(this.rough.g.gain, electric || dead ? 0 : ((snd.rough || 0) + clamp((dmg - 0.55) * 3, 0, 1) * 0.9) * (0.022 + load * 0.035), 0.1);
      S(this.rough.f.frequency, 120 + rpm * 260, 0.08);
      // llantas
      const slip = vehicle.slip || 0;
      const screech = sp > 4 ? clamp((slip - 2.2) / 6, 0, 1) + (vehicle.braking && sp > 9 ? 0.5 : 0) : 0;
      S(this.skid.g.gain, clamp(screech, 0, 1) * 0.22, 0.05);
      S(this.skid.f.frequency, 1600 + Math.sin(t * 13) * 180 + slip * 30, 0.05);
      // golpes
      this.hitCool -= dt;
      if (vehicle.impact > 4 && this.hitCool <= 0) { this.thud(vehicle.impact); this.hitCool = 0.3; }
    } else {
      S(this.eng.gain, 0, 0.15);
      S(this.intake.g.gain, 0, 0.15);
      S(this.road.g.gain, 0, 0.2);
      S(this.wind.g.gain, 0, 0.2);
      S(this.whine.gain, 0, 0.15);
      S(this.rough.g.gain, 0, 0.15);
      S(this.skid.g.gain, 0, 0.05);
    }
    // el carro de la calle más cercano: se oye pasar (los eléctricos, apenas las llantas)
    if (near && near.sp > 1) {
      const k = clamp(1 - near.d / 45, 0, 1) ** 2 * clamp(near.sp / 10, 0.3, 1) * (vehicle ? 0.5 : 1);
      const ns = near.snd || { p: near.big ? 0.6 : 1 };
      const ev = !!ns.ev || (ns.hybrid && near.sp < 7);
      S(this.pass.gain, ev ? 0 : k * 0.032 * (ns.v8 || near.big ? 1.5 : 1), 0.15);
      S(this.p1.frequency, (38 + near.sp * 3) * (ns.p || 1), 0.1);
      S(this.passF.frequency, 220 + near.sp * 14, 0.1);
      S(this.passTire.g.gain, k * clamp(near.sp / 14, 0, 1) * 0.06, 0.15);
      S(this.passWhine.gain, ev ? k * 0.012 : 0, 0.15);
      S(this.pw.frequency, 300 + near.sp * 36, 0.1);
    } else {
      S(this.pass.gain, 0, 0.3); S(this.passTire.g.gain, 0, 0.3); S(this.passWhine.gain, 0, 0.3);
    }
    S(this.horn.gain, this.hornOn ? 0.12 : 0, 0.015);

    // un carro ardiendo cerca: crepitar del fuego, más seguido cuanto más arde
    if (burn && burn.d < 70) {
      this.crackT = (this.crackT || 0) - dt;
      if (this.crackT <= 0) {
        const k = clamp(1 - burn.d / 70, 0, 1) * (0.3 + burn.i);
        this.crackT = 0.04 + Math.random() * (0.3 - burn.i * 0.22);
        this.blip({ type: 'square', f0: 1400 + Math.random() * 2400, f1: 500, dur: 0.02 + Math.random() * 0.03, vol: 0.03 * k, filter: 3500 });
        if (Math.random() < 0.15) this.blip({ type: 'triangle', f0: 120, f1: 60, dur: 0.25, vol: 0.05 * k });
      }
    }

    // ---- ambiente ----
    S(this.city.g.gain, 0.16 - night * 0.08, 0.5);
    this.wavePhase += dt;
    const w = 0.55 + 0.45 * Math.sin(this.wavePhase * 0.9) * Math.sin(this.wavePhase * 0.37 + 1);
    const riverVol = clamp(1 - (nearRiver - 15) / 110, 0, 1);
    S(this.river.g.gain, riverVol * (0.05 + w * 0.09), 0.3);
    S(this.river.f.frequency, 500 + w * 500, 0.3);

    // pájaros de día, grillos de noche
    if (night < 0.5) {
      this.birdT -= dt;
      if (this.birdT <= 0) {
        this.birdT = 2 + Math.random() * 6;
        const base = 2600 + Math.random() * 1800, n = 2 + Math.floor(Math.random() * 4);
        for (let i = 0; i < n; i++) this.blip({ f0: base * (1 + Math.random() * 0.3), f1: base * (0.7 + Math.random() * 0.6), dur: 0.07 + Math.random() * 0.06, vol: 0.025 * (1 - night * 2), at: i * 0.11 });
      }
    } else {
      this.cricketT -= dt;
      if (this.cricketT <= 0) {
        this.cricketT = 0.6 + Math.random() * 1.6;
        const f = 4300 + Math.random() * 500;
        for (let i = 0; i < 3; i++) this.blip({ type: 'triangle', f0: f, f1: f * 0.98, dur: 0.035, vol: 0.02 * night, at: i * 0.06 });
      }
    }
    // pitos lejanos de vez en cuando
    this.farHornT -= dt;
    if (this.farHornT <= 0) {
      this.farHornT = (night > 0.5 ? 18 : 7) + Math.random() * 14;
      const f = 330 + Math.random() * 160, n = Math.random() < 0.4 ? 2 : 1;
      for (let i = 0; i < n; i++) this.blip({ type: 'square', f0: f, f1: f, dur: 0.22, vol: 0.02, at: i * 0.3, filter: 900 });
    }
  }
}
