# JJ en 3D

De `jj-tripo-original.glb` (Tripo H3.1, 49.218 triángulos; no está en el repositorio, vive con las referencias del
proyecto) y su hoja de personaje a `public/personajes3d/jj.json` + `.webp` (unos 12.000 triángulos y 230 KB):

| paso | qué hace |
| --- | --- |
| `0-texturas.py` | saca las texturas del GLB |
| `1-mapas.mjs` | separa la cara en un cuadro plano visto de frente y ubica cada punto de la textura en el cuerpo |
| `2-pinta.py` | pasa la cara de la hoja a ese cuadro (ojos cafés, cejas, barba), arregla la raya del pelo y el tono de piel, y hornea el relieve de la tela |
| `3-atlas.py` | junta cuerpo, cara y reloj en una textura |
| `4-malla.mjs` | hace el reloj, reparte los pesos de los 14 huesos (`src/hero.js`), aligera la malla cuidando cara y manos, y la comprime |

`4-malla.mjs` no instala nada: aligera con su propio colapso de aristas (error cuádrico con normales y textura) y comprime
con `codec.mjs`, que escribe el formato de meshoptimizer que ya lee el juego. Para Python: `numpy` y `pillow`.

    P=<repo>/pipeline/jj; mkdir trabajo && cd trabajo
    python3 $P/0-texturas.py original.glb && python3 -c "from PIL import Image; Image.open('img0.jpeg').save('col.ppm')"
    node $P/1-mapas.mjs original.glb && python3 $P/2-pinta.py hoja.jpg
    python3 -c "from PIL import Image; [Image.open(f+'.png').save(f+'.ppm') for f in ('cuerpo','cara')]"
    python3 $P/3-atlas.py 88 && node $P/4-malla.mjs original.glb 12000

Las posturas y el esqueleto se arman en el juego: `src/jj.js`. `ver.mjs` dibuja la malla sin navegador.
