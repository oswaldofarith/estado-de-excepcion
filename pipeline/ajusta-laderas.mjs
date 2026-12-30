// Quita las casas de ladera (b.lad) que quedaron mal paradas después de mover el terreno: en una pendiente o con un
// desnivel que build-laderas no habría aceptado, o ya fuera del cerro. No toca ninguna otra casa ni inventa nuevas
// (build-laderas las vuelve a repartir todas, también en los cerros que no cambiaron).
// Uso: node pipeline/ajusta-laderas.mjs  (después de build-terrain.mjs)
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { loadTerrain } from './terrain-node.mjs';

const OUT = new URL('../public/data/', import.meta.url), T = loadTerrain(OUT);
const manifest = JSON.parse(readFileSync(new URL('manifest.json', OUT), 'utf8'));
let quitadas = 0;
for (const f of readdirSync(new URL('regions/', OUT))) {
  const url = new URL('regions/' + f, OUT), d = JSON.parse(readFileSync(url, 'utf8'));
  let n = 0;
  for (const [k, c] of Object.entries(d)) {
    const antes = c.buildings.length;
    c.buildings = c.buildings.filter((b) => {
      if (!b.lad) return true;
      let x = 0, z = 0, lo = Infinity, hi = -Infinity;
      for (let i = 0; i < 8; i += 2) { const h = T.heightAt(b.p[i], b.p[i + 1]); lo = Math.min(lo, h); hi = Math.max(hi, h); x += b.p[i] / 4; z += b.p[i + 1] / 4; }
      return hi - lo <= 4.7 && T.slopeAt(x, z).s <= 0.56 && T.heightAt(x, z) >= 2.4;
    });
    if (c.buildings.length !== antes) { n += antes - c.buildings.length; manifest.chunks[k][0] = c.buildings.length; }
  }
  if (n) { writeFileSync(url, JSON.stringify(d)); quitadas += n; }
}
writeFileSync(new URL('manifest.json', OUT), JSON.stringify(manifest));
console.log('casas de ladera quitadas:', quitadas);
