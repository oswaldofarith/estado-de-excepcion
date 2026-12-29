# La señora Chelita en 3D (antes, señora Aracely)

De la lámina de Oswaldo a `public/personajes3d/chelita.json` + `.webp` (unos 11 850 triángulos, 269 KB en total, una sola llamada de dibujo).

1. Las cuatro vistas de cuerpo entero de la lámina, con el reloj solo en la muñeca izquierda, van a Tripo H3.1 (Higgsfield, varias vistas): `original.glb`, 78 198 triángulos y una textura de 4096.
2. En una carpeta de trabajo, con la textura del GLB guardada como `col.ppm`:
   - `node 1-mapas.mjs original.glb`: la cara y el reloj, cada uno en su cuadro plano con más detalle.
   - `python3 2-pinta.py 74`: ojos cafés, nariz limpia, la esfera del reloj, y todo en una textura de 1024×1536.
   - `node 3-malla.mjs original.glb 12000`: el esqueleto de 14 huesos y la malla aligerada (usa `cargar`, `ras` y `codec` de `pipeline/jj`).
   - `node pose.mjs`: la mira en reposo, caminando, sentada y con gestos, sin abrir el juego.
3. `python3 retrato.py <lámina> <retrato anterior> public/personajes`: su retrato de los diálogos y su foto del teléfono.

En el juego: `src/chelita.js` (usa la receta de `src/jj.js`). Pruebas: `pipeline/smoke-chelita.mjs` y `pipeline/shots-chelita.mjs`.

Por dentro su clave sigue siendo `aracely` (en `story.js`, las partidas guardadas y el panel de Admin). Las calles y el restaurante del mapa
que se llaman Aracely son lugares reales y no se tocan.
