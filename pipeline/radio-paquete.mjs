// Pone en el juego, para todos los jugadores, los paquetes que se bajan en Admin → Radio → Llevar al juego:
// suma sus frases, diálogos y canciones a public/radio (radio.json y los audios al lado).
// Uso: node pipeline/radio-paquete.mjs paquete.zip [otra-parte.zip | frases.json …]
//      node pipeline/radio-paquete.mjs --quitar <id de canción>
// Antes de publicar: que las canciones sean propias o con permiso. La página de Claude no abre los .m4a a quien no
// es de la cuenta: pasarlos a .mp3 (ffmpeg -i x.m4a -b:a 160k x.mp3 y cambiar «file» y «type» en radio.json).
import fs from 'node:fs';
import path from 'node:path';
import { clean, STS } from '../src/radioprefs.js';
import { unzip, songFile } from '../src/radiozip.js';

const dir = process.env.RADIO_DIR || path.join(import.meta.dirname, '../public/radio'), out = path.join(dir, 'radio.json');
const args = process.argv.slice(2);
if (!args.length) { console.error('falta el paquete'); process.exit(1); }
fs.mkdirSync(dir, { recursive: true });
const J = clean(fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : {});
if (args[0] === '--quitar') {
  for (const id of args.slice(1)) {
    const s = J.songs.find((q) => q.id === id);
    if (!s) { console.error('no está:', id); process.exitCode = 1; continue; }
    J.songs = J.songs.filter((q) => q !== s);
    if (s.file) fs.rmSync(path.join(dir, s.file), { force: true });
    console.log('fuera:', s.t);
  }
} else {
  for (const p of args) {
    const b = new Uint8Array(fs.readFileSync(p));
    let d, z = null;
    const find = (n) => z && [...z.keys()].find((k) => k === n || k.endsWith('/' + n));
    if (b[0] === 0x50 && b[1] === 0x4b) { z = unzip(b); d = JSON.parse(new TextDecoder().decode(await z.get(find('radio.json'))())); } else d = JSON.parse(new TextDecoder().decode(b));
    const c = clean(d);
    for (const st of STS) {
      const s = c.st[st];
      if (!s) continue;
      const o = J.st[st] || (J.st[st] = {});
      for (const k of ['f', 'd']) {
        const key = (q) => (k === 'f' ? q.v + q.t : JSON.stringify(q.l)), l = o[k] || (o[k] = []);
        for (const q of s[k] || []) {
          const i = l.findIndex((w) => w.id === q.id);
          if (i >= 0) l[i] = q; else if (!l.some((w) => key(w) === key(q))) { l.push(q); console.log(`${st}: ${k === 'f' ? q.t : q.l.map((x) => x[1]).join(' / ')}`); }
        }
      }
      if (s.off) o.off = [...new Set([...(o.off || []), ...s.off])];
      if (s.n) o.n = { ...o.n, ...s.n };
      if (s.m) o.m = s.m;
      if (s.sm) o.sm = s.sm;
    }
    for (const s of c.songs) {
      const f = songFile(s), k = find(f), old = J.songs.find((q) => q.id === s.id);
      if (k) fs.writeFileSync(path.join(dir, f), await z.get(k)());
      else if (!old) { console.log(`${s.st}: «${s.t}» viene sin audio en ${path.basename(p)} (estará en otra parte)`); continue; }
      const n = { ...s, file: k ? f : old.file };
      if (old) J.songs[J.songs.indexOf(old)] = n; else J.songs.push(n);
      if (k) console.log(`${s.st}: «${s.t}»${s.a ? ' · ' + s.a : ''} (${(s.size / 1e6).toFixed(1)} MB)`);
    }
  }
}
fs.writeFileSync(out, JSON.stringify(clean(J), null, 1) + '\n');
const kb = fs.readdirSync(dir).reduce((a, f) => a + fs.statSync(path.join(dir, f)).size, 0) / 1e6;
console.log(`public/radio: ${J.songs.length} canciones, ${kb.toFixed(1)} MB`);
