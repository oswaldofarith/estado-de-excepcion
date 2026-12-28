# El protagonista desde el modelo de Tripo H3.1

El modelo 3D lo hizo Tripo H3.1 (Higgsfield) a partir de la hoja de personaje. Está en
`/mnt/project-files/referencias/protagonista-tripo/protagonista-tripo-original.glb` (no se vuelve a generar: ya está
pagado). Estos pasos lo convierten en `src/herobody-data.js`, que usa `src/hero.js`. Usan las herramientas de
`pipeline/jj/` (lector de glb y un dibujante por software para revisar).

Todo corre en una carpeta de trabajo, por ejemplo `t/` con el glb copiado como `original.glb`:

1. `python3 0-prepara.py t/original.glb t` — posiciones en unidades del juego (alto 1.926, pies en y = 0, mira
   hacia +x), normales, uv, índices, las tres texturas del glb (`img0` color, `img1` ORM, `img2` normales) y `col.ppm`.
2. `cd t && node ../1-mapas.mjs original.glb` — qué punto del cuerpo pinta cada texel (`pos.bin`) y la carta frontal
   de la cara (`carta.ppm`, `mask.pgm`, `carta.json`, `chart.bin`: la cara se vuelve a mapear de frente para que tenga
   más resolución).
3. `cd t && python3 ../2-retoca.py` — ojos color miel en la carta de la cara (Tripo los dejó gris verdoso), sin la trama
   cuadriculada del frente de los muslos del jean, y el relieve de la tela horneado desde el mapa de normales (el juego
   usa luz simple) → `cara.png`, `cuerpo.png`.
4. `cd t && python3 ../3-atlas.py 88` — atlas 1024×1536 (cuerpo arriba, cara abajo a la izquierda) → `protagonista.webp`.
5. `node 4-malla.mjs t t/protagonista.webp 18000` — orejas un 15 % más chicas, esqueleto de 27 huesos con las
   articulaciones medidas en el modelo, pesos, brazos rectos y un poco abiertos (10°) y piernas rectas (2°) para que
   las capturas de movimiento le queden como al anterior, aligerado a 18.000 triángulos (cara y manos con más detalle)
   → `herobody-data.js` (copiarlo a `src/`). Deja la malla final en `vista/` para revisarla.

Para revisar: `node vista.mjs <carpeta> salida.ppm "ojo;mira;ancho;w;h" ...` dibuja la malla con su textura
(`tex.ppm` en la carpeta; copiar `t/atlas.ppm` a `vista/tex.ppm`), y `node posa.mjs vista salida.ppm a "cámara" ...`
la dibuja con una pose de prueba (puño, codo, rodilla, cabeza).

`legk` (en los datos) es el largo de las piernas comparado con el del modelo anterior: `hero.js` lo usa para que el
paso y la altura de la cadera de las capturas le queden a escala.
