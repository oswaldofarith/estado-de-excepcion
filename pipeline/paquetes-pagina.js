// Solo para la página de Claude: pack-claude.mjs lo mete en su index.html, antes del juego. GitHub Pages no lo usa.
// Allí los dibujos de cada modelo (<id>.webp, <id>-m.webp…) viajan dentro de su propio <id>.json, en "$img", para gastar un
// solo archivo por modelo. El juego sigue pidiendo cada archivo por su nombre de siempre: aquí se baja el paquete una vez y
// se le entrega a cada quien lo suyo, tal como era. Si la red falla se reintenta, y lo que falle es solo ese modelo.
(function (PAQ) {
  const raiz = new URL('./', document.baseURI).href, dueno = new Map(), bajando = new Map(), ESPERAS = [600, 2500];
  for (const j in PAQ) for (const s of PAQ[j]) dueno.set(j.slice(0, -5) + s, j);
  const nombre = (u) => { try { const h = new URL(u, document.baseURI).href.split(/[?#]/)[0]; return h.startsWith(raiz) ? h.slice(raiz.length) : ''; } catch { return ''; } };
  const pideRed = window.fetch.bind(window);
  // Un paquete es {"$img":{".webp":"<base64>",…},<el modelo>}: se lee según va llegando, y cada dibujo se entrega apenas está
  // completo, para que se vaya abriendo mientras baja el resto (si no, tardaría más que con los archivos sueltos).
  async function lee(r, da) {
    const ini = '{"$img":{', d = new TextDecoder(), l = r.body && r.body.getReader ? r.body.getReader() : null, resto = [];
    let t = '', i = ini.length, dentro = true;
    const llega = (x) => {
      if (!dentro) { resto.push(x); return; }
      t += x;
      // el navegador puede tener guardado el modelo de cuando los dibujos iban sueltos: se pide otra vez, sin esperar
      if (t.length >= ini.length && !t.startsWith(ini)) throw Object.assign(new Error('modelo de antes'), { viejo: true });
      for (;;) { // en i empieza el nombre de un dibujo; el base64 no tiene comillas, así que la siguiente lo cierra
        const k = t.indexOf('"', i + 1), v = k < 0 ? -1 : t.indexOf('"', k + 3);
        if (v < 0 || t.length < v + 3) return;
        da(t.slice(i + 1, k), t.slice(k + 3, v));
        i = v + 2;
        if (t[v + 1] === '}') { dentro = false; resto.push('{', t.slice(v + 3)); t = ''; return; }
      }
    };
    if (l) for (let q; !(q = await l.read()).done;) llega(d.decode(q.value, { stream: true }));
    else llega(await r.text());
    const json = resto.join('');
    if (dentro || !/\}\s*$/.test(json.slice(-9))) throw new Error('paquete incompleto');
    return json;
  }
  async function baja(j, da) {
    for (let i = 0; ; i++) {
      try {
        const r = await (i ? pideRed(raiz + j, { cache: 'reload' }) : pideRed(raiz + j, window.__frescos)); // el reintento no se fía de lo guardado en el navegador
        if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { status: r.status });
        return await lee(r, da);
      } catch (e) {
        if (i >= ESPERAS.length || (e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429)) throw e;
        if (!e.viejo) await new Promise((s) => setTimeout(s, ESPERAS[i]));
      }
    }
  }
  // el mismo paquete sirve para todo lo que se pide de un modelo a la vez; al rato se suelta la memoria
  function paquete(j) {
    let p = bajando.get(j);
    if (!p) {
      const da = {}, no = {};
      bajando.set(j, p = { img: {} });
      for (const s of PAQ[j]) (p.img[s] = new Promise((a, b) => { da[s] = a; no[s] = b; })).catch(() => {});
      p.json = baja(j, (s, b) => { if (da[s]) da[s](b); });
      const suelta = () => { if (bajando.get(j) === p) bajando.delete(j); };
      p.json.then(() => setTimeout(suelta, 15000), (e) => { suelta(); for (const s of PAQ[j]) no[s](e); });
    }
    return p;
  }
  window.fetch = function (u, o) {
    const j = typeof u === 'string' && !o ? nombre(u) : '';
    if (!Array.isArray(PAQ[j])) return pideRed(u, o);
    return paquete(j).json.then((t) => {
      const r = new Response(t, { headers: { 'content-type': 'application/json' } });
      r.json = async () => JSON.parse(t); // sin pasar otra vez el texto a bytes y de vuelta
      return r;
    }, (e) => { if (e.status) return new Response('', { status: e.status }); throw e; });
  };
  const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
  Object.defineProperty(HTMLImageElement.prototype, 'src', {
    ...src,
    set(u) {
      const n = nombre(u), j = dueno.get(n);
      if (!j) return src.set.call(this, u);
      paquete(j).img[n.slice(j.length - 5)].then((b) => { this.removeAttribute('crossorigin'); src.set.call(this, 'data:image/webp;base64,' + b); },
        () => src.set.call(this, u)); // no llegó: el archivo suelto no existe, así que el juego recibe su error de siempre
    },
  });
})
