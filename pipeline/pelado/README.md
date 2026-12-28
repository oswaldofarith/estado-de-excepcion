# Pelado Sambo en 3D

De `pelado-sambo-tripo-original.glb` (Tripo H3.1; no está en el repositorio, vive con las referencias del proyecto) y su
hoja de personaje a `public/personajes3d/pelado-sambo.json` + `.webp` (unos 12.000 triángulos y 240 KB):

| paso | qué hace |
| --- | --- |
| `0-texturas.py` | saca las texturas del GLB |
| `1-mapas.mjs` | separa la cara en un cuadro plano visto de frente y ubica cada punto de la textura en el cuerpo |
| `2-pinta.py` | pasa la cara de la hoja a ese cuadro (ojos cafés, cejas, barba corta), quita la mancha del cuello, y corrige camisa y jean |
| `3-atlas.py` | junta cuerpo, cara y cadena en una textura |
| `4-malla.mjs` | hace la cadena de plata sobre el cuello, reparte los pesos de los 14 huesos (`src/hero.js`), aligera la malla cuidando cara y manos, y la comprime |

Nada se instala: usa Node, `numpy` y `pillow`. Es la misma línea de `pipeline/jj/`.

    P=<repo>/pipeline/pelado; mkdir trabajo && cd trabajo
    python3 $P/0-texturas.py original.glb && python3 -c "from PIL import Image; Image.open('img0.jpeg').save('col.ppm')"
    node $P/1-mapas.mjs original.glb && python3 $P/2-pinta.py hoja.jpg
    python3 -c "from PIL import Image; [Image.open(f+'.png').save(f+'.ppm') for f in ('cuerpo','cara')]"
    python3 $P/3-atlas.py 88 && node $P/4-malla.mjs original.glb 12000

En el juego es el cuerpo de una persona de la multitud (`h.m3` en `src/crowd.js`): hace las mismas posturas y los mismos
golpes que haría la figura. `src/peladopose.js` pasa la pose a su esqueleto y cierra los puños; `src/pelado.js` lo dibuja.
`ver.mjs` dibuja la malla sin navegador.
