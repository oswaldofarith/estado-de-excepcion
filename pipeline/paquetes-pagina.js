// Solo para la página de Claude: pack-claude.mjs lo mete en su index.html, antes del juego. GitHub Pages no lo usa.
// Allí los dibujos de cada modelo (<id>.webp, <id>-m.webp…) viajan dentro de su propio <id>.json, en "$img", para gastar un
// solo archivo por modelo. El juego sigue pidiendo cada archivo por su nombre de siempre: aquí se baja el paquete una vez y
// se le entrega a cada quien lo suyo, tal como era. Si la red falla se reintenta, y lo que falle es solo ese modelo.
(function (PAQ) {
  const raiz = new URL('./', document.baseURI).href, dueño = {}, bajando = new Map(), ESPERAS = [600, 2500];
  for (const j in PAQ) for (const s of PAQ[j]) dueño[j.slice(0, -5) + s] = j;
  const nombre = (u) => { try { const h = new URL(u, document.baseURI).href.split(/[?#]/)[0]; return h.startsWith(raiz) ? h.slice(raiz.length) : ''; } catch { return ''; } };
  const pideRed = window.fetch.bind(window);
  async function baja(j) {
    for (let i = 0; ; i++) {
      try {
        const r = await pideRed(raiz + j);
        if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { status: r.status });
        const t = await r.text(), ini = '{"$img":', fin = t.indexOf('}') + 1; // los dibujos van primero y en base64: la primera llave que cierra es la suya
        if (!t.startsWith(ini) || !fin) throw new Error('paquete incompleto');
        return { img: JSON.parse(t.slice(ini.length, fin)), json: '{' + t.slice(fin + 1) };
      } catch (e) {
        if (i >= ESPERAS.length || (e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429)) throw e;
        await new Promise((s) => setTimeout(s, ESPERAS[i]));
      }
    }
  }
  // el mismo paquete sirve para todo lo que se pide de un modelo a la vez; al rato se suelta la memoria
  function paquete(j) {
    let p = bajando.get(j);
    if (!p) {
      bajando.set(j, p = baja(j));
      const suelta = () => { if (bajando.get(j) === p) bajando.delete(j); };
      p.then(() => setTimeout(suelta, 15000), suelta);
    }
    return p;
  }
  window.fetch = function (u, o) {
    const j = typeof u === 'string' && !o ? nombre(u) : '';
    if (!Object.hasOwn(PAQ, j)) return pideRed(u, o);
    return paquete(j).then((p) => new Response(p.json, { headers: { 'content-type': 'application/json' } }),
      (e) => { if (e.status) return new Response('', { status: e.status }); throw e; });
  };
  const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
  Object.defineProperty(HTMLImageElement.prototype, 'src', {
    ...src,
    set(u) {
      const n = nombre(u), j = Object.hasOwn(dueño, n) ? dueño[n] : null;
      if (!j) return src.set.call(this, u);
      paquete(j).then((p) => { this.removeAttribute('crossorigin'); src.set.call(this, 'data:image/webp;base64,' + p.img[n.slice(j.length - 5)]); },
        () => src.set.call(this, u)); // no llegó: el archivo suelto no existe, así que el juego recibe su error de siempre
    },
  });
})
