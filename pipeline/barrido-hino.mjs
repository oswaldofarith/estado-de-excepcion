// temporal: barrido del peso, el agarre y los resortes
import fs from 'node:fs';
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) }, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }), body: { classList: { contains: () => false } }, getElementById: () => null };
globalThis.addEventListener ||= () => {};
const mod = await import('@dimforge/rapier3d-compat'), R = mod.default || mod; await R.init();
const { CAR_TYPES, handling } = await import('../src/actors.js'), { specDe } = await import('../src/rapierfisica.js'), { fichaDe } = await import('../src/fichas.js');
await import('../src/carmodels.js'); const { mide, vuelca } = await import('./mide-manejo.mjs');
for (const c of ['furgon', 'gas', 'cerdos', 'KOD']) {
  const ID = c === 'KOD' ? 'm_chevrolet_kodiak_tanquero' : 'm_hino_dutro_' + c, T = CAR_TYPES[ID], d = JSON.parse(fs.readFileSync(`public/carros3d/${ID}.json`)), w = d.wheel.pos.map((q) => [q[0], q[2]]), f0 = fichaDe(ID, T), s0 = specDe(T, handling(T), w, f0);
  console.log('dutro', c, 'masa', s0.masa.toFixed(0), 'cg', s0.cg.toFixed(3), 'mu', s0.mu.toFixed(2), 'k', s0.k.toFixed(0), 'barra', s0.barra.toFixed(0), 'vuelca', s0.vuelca.toFixed(2), 'ladea', s0.ladea.toFixed(2), 'L W H', s0.L, s0.W, s0.H, 'ix', s0.ix.toFixed(0));
  for (const kc of [1, 0.85, 0.72]) for (const km of [1, 0.88]) for (const kr of [1, 1.6]) {
    const t2 = { ...T, man: { ...T.man, resorte: (T.man.resorte ?? 1) * kr, barra: (T.man.barra ?? 1) * kr } };
    const s = specDe(t2, handling(t2), w, { ...f0, cg: f0.cg * kc, mu: f0.mu * km }), m = mide(R, T, s);
    console.log('dutro', c, `cg*${kc} mu*${km} res*${kr}`, 'ladea', s.ladea.toFixed(2), 'curva', m.g.toFixed(2), 'lad', m.lad.toFixed(1), 'up', m.up.toFixed(2), 'a60', m.a60.toFixed(1), [30, 45, 55, 65].map((v) => +vuelca(R, s, v)).join(''));
  }
}
