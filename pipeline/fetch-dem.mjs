// Descarga el modelo de elevación Copernicus GLO-30 (30 m) para el recuadro del juego y lo recorta.
// El modelo es de superficie (incluye edificios y árboles); build-terrain.mjs lo suaviza y se queda solo con los cerros.
// Uso: node pipeline/fetch-dem.mjs [archivo.tif local]  ->  pipeline/raw/dem.bin.gz
// Fuente: Copernicus DEM GLO-30 en AWS (registro abierto). © DLR e.V. 2010-2014 y © Airbus Defence and Space GmbH
// 2014-2018, provisto bajo COPERNICUS por la Unión Europea y la ESA.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { inflateSync, gzipSync } from 'node:zlib';
import { BBOX } from './config.mjs';

// el recuadro del juego con margen (los cerros se ven un poco más allá del borde)
export const DEM_BOX = { south: BBOX.south - 0.012, west: BBOX.west - 0.025, north: Math.min(BBOX.north + 0.008, -2.0), east: BBOX.east + 0.008 };
// (la celda S03 del DEM llega hasta -2,0: el Zoológico El Pantanal queda justo debajo)

const tileName = (lat, lon) => {
  const la = Math.floor(lat), lo = Math.floor(lon);
  const ns = (la < 0 ? 'S' : 'N') + String(Math.abs(la)).padStart(2, '0');
  const ew = (lo < 0 ? 'W' : 'E') + String(Math.abs(lo)).padStart(3, '0');
  return `Copernicus_DSM_COG_10_${ns}_00_${ew}_00_DEM`;
};
// las celdas que cubren el juego: S03 (de -3 a -2) y W080 (de -80 a -79); la Vía a la Costa entra en W081
if (tileName(DEM_BOX.south, DEM_BOX.west).slice(0, 30) !== tileName(DEM_BOX.north - 1e-9, DEM_BOX.west).slice(0, 30)) throw new Error('el recuadro cruza dos filas de celdas del DEM');
const latTop = Math.floor(DEM_BOX.south) + 1, lonLeft = Math.floor(DEM_BOX.west);
const lonCells = [];
for (let lo = lonLeft; lo < DEM_BOX.east; lo++) lonCells.push(lo);

async function readCell(lo, file) {
const name = tileName(DEM_BOX.south, lo + 0.5);
let buf;
if (file) buf = readFileSync(file);
else {
  const url = `https://copernicus-dem-30m.s3.amazonaws.com/${name}/${name}.tif`;
  console.log('Descargando', url);
  const res = await fetch(url);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  buf = Buffer.from(await res.arrayBuffer());
}
// ---- lector mínimo de GeoTIFF por mosaicos (deflate + predictor de coma flotante) ----
const le = buf.toString('latin1', 0, 2) === 'II';
const u16 = (o) => (le ? buf.readUInt16LE(o) : buf.readUInt16BE(o));
const u32 = (o) => (le ? buf.readUInt32LE(o) : buf.readUInt32BE(o));
if (u16(2) !== 42) throw new Error('TIFF no soportado');
const tags = {};
const ifd = u32(4);
const n = u16(ifd);
const SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 16: 8 };
for (let i = 0; i < n; i++) {
  const e = ifd + 2 + i * 12, tag = u16(e), type = u16(e + 2), cnt = u32(e + 4);
  const bytes = SIZE[type] * cnt;
  const off = bytes <= 4 ? e + 8 : u32(e + 8);
  const vals = [];
  for (let k = 0; k < Math.min(cnt, 1 << 20); k++) {
    if (type === 3) vals.push(u16(off + k * 2));
    else if (type === 4) vals.push(u32(off + k * 4));
    else if (type === 16) vals.push(Number(le ? buf.readBigUInt64LE(off + k * 8) : buf.readBigUInt64BE(off + k * 8)));
    else break;
  }
  tags[tag] = vals;
}
const W = tags[256][0], H = tags[257][0], TW = tags[322][0], TH = tags[323][0];
const comp = tags[259][0], pred = (tags[317] || [1])[0], bits = tags[258][0], fmt = (tags[339] || [1])[0];
if (comp !== 8 || bits !== 32 || fmt !== 3) throw new Error(`formato no soportado: comp ${comp}, bits ${bits}, fmt ${fmt}`);
const offs = tags[324], cnts = tags[325], across = Math.ceil(W / TW);
const cache = new Map();
function tile(t) {
  let a = cache.get(t);
  if (a) return a;
  const raw = inflateSync(buf.subarray(offs[t], offs[t] + cnts[t]));
  a = new Float32Array(TW * TH);
  if (pred === 3) {
    // predictor 3: por fila, diferencias de bytes y luego los bytes de cada número separados en planos (MSB primero)
    const row = Buffer.alloc(TW * 4), dv = new DataView(new ArrayBuffer(4));
    for (let y = 0; y < TH; y++) {
      raw.copy(row, 0, y * TW * 4, (y + 1) * TW * 4);
      for (let i = 1; i < row.length; i++) row[i] = (row[i] + row[i - 1]) & 255;
      for (let x = 0; x < TW; x++) {
        for (let b = 0; b < 4; b++) dv.setUint8(b, row[b * TW + x]);
        a[y * TW + x] = dv.getFloat32(0, false);
      }
    }
  } else if (pred === 1) {
    for (let i = 0; i < TW * TH; i++) a[i] = le ? raw.readFloatLE(i * 4) : raw.readFloatBE(i * 4);
  } else throw new Error('predictor no soportado: ' + pred);
  cache.set(t, a);
  return a;
}
return { name, W, H, sample: (r, c) => tile(Math.floor(r / TH) * across + Math.floor(c / TW))[(r % TH) * TW + (c % TW)] };
}

// ---- recorte: filas de norte a sur, columnas de oeste a este, en pasos de 1/W grados ----
const cells = [];
for (const lo of lonCells) cells.push(await readCell(lo, lonCells.length === 1 ? process.argv[2] : null));
const { W, H } = cells[0];
const name = cells.map((c) => c.name).join(' + ');
const r0 = Math.floor((latTop - DEM_BOX.north) * H), r1 = Math.ceil((latTop - DEM_BOX.south) * H);
const c0 = Math.floor((DEM_BOX.west - lonLeft) * W), c1 = Math.ceil((DEM_BOX.east - lonLeft) * W);
const rows = r1 - r0 + 1, cols = c1 - c0 + 1;
const out = new Int16Array(rows * cols); // decímetros
for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
  const cc = c0 + c, k = Math.min(cells.length - 1, Math.floor(cc / W));
  out[r * cols + c] = Math.round(cells[k].sample(r0 + r, cc - k * W) * 10);
}
// cada muestra está en el centro de su píxel
const header = { source: name, north: latTop - (r0 + 0.5) / H, west: lonLeft + (c0 + 0.5) / W, dlat: 1 / H, dlon: 1 / W, rows, cols, unit: 0.1 };
const hb = Buffer.from(JSON.stringify(header));
const lenb = Buffer.alloc(4); lenb.writeUInt32LE(hb.length);
mkdirSync(new URL('./raw/', import.meta.url), { recursive: true });
writeFileSync(new URL('./raw/dem.bin.gz', import.meta.url), gzipSync(Buffer.concat([lenb, hb, Buffer.from(out.buffer)]), { level: 9 }));
let mx = -1e9; for (const v of out) mx = Math.max(mx, v);
console.log('OK:', rows, 'x', cols, 'muestras; máximo', mx / 10, 'm');
