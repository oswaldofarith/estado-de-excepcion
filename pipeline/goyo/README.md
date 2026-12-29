# Goyo en 3D (antes, Kléber)

De la lámina de Oswaldo a `public/personajes3d/goyo.json` + `.webp` (unos 11 850 triángulos, 273 KB en total, una sola llamada de dibujo).

1. Las cuatro vistas de cuerpo entero de la lámina van a Tripo H3.1 (Higgsfield, varias vistas): `original.glb`.
2. En una carpeta de trabajo, con la textura del GLB guardada como `col.ppm`:
   - `node 1-mapas.mjs original.glb`: la cara, el reloj y el estampado de la camiseta, cada uno en su cuadro plano con más detalle, y la mancha de las axilas.
   - `python3 2-pinta.py <lámina, 2688×1512>`: ojos cafés, la esfera del reloj, las letras y el corazón tomados de la lámina (Tripo los dejó dobles), y todo en una textura de 1024×1536.
   - `node 3-malla.mjs original.glb 12000`: el esqueleto de 14 huesos y la malla aligerada (usa `cargar`, `ras` y `codec` de `pipeline/jj`).
   - `node pose.mjs`: lo mira en reposo, caminando, sentado y con gestos, sin abrir el juego.
3. `python3 retrato.py <lámina> public/personajes/jj.webp public/personajes`: su retrato de los diálogos y su foto del teléfono.

En el juego: `src/goyo.js` (usa la receta de `src/jj.js`). Pruebas: `pipeline/smoke-goyo.mjs` y `pipeline/shots-goyo.mjs`.

Por dentro su clave sigue siendo `kleber` (en `story.js`, las partidas guardadas y el panel de Admin).
