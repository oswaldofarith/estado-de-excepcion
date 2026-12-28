# Amigo de Pelado Sambo en 3D

De `amigo-pelado-sambo-tripo-original.glb` (Tripo H3.1; no está en el repositorio, vive con las referencias del proyecto) y
su hoja de personaje a `public/personajes3d/amigo-pelado.json` + `.webp` (12.000 triángulos y unos 240 KB):

| paso | qué hace |
| --- | --- |
| `../pelado/0-texturas.py` | saca las texturas del GLB |
| `1-mapas.mjs` | separa la cara en un cuadro plano visto de frente y ubica cada punto de la textura en el cuerpo |
| `2-pinta.py` | pasa la cara de la hoja a ese cuadro (ojos cafés, cejas, bigote y barba de pocos días) y limpia las manchas de piel que traían los rizos |
| `3-atlas.py` | junta cuerpo y cara en una textura |
| `4-malla.mjs` | reparte los pesos de los 14 huesos (`src/hero.js`), aligera la malla cuidando cara y manos, y la comprime |

Nada se instala: usa Node, `numpy` y `pillow`. Es la misma línea de `pipeline/pelado/`, y usa sus ayudantes.

    P=<repo>/pipeline; mkdir trabajo && cd trabajo
    python3 $P/pelado/0-texturas.py original.glb && python3 -c "from PIL import Image; Image.open('img0.jpeg').save('col.ppm')"
    node $P/amigo/1-mapas.mjs original.glb && python3 $P/amigo/2-pinta.py hoja.jpg
    python3 $P/amigo/3-atlas.py 88 && node $P/amigo/4-malla.mjs original.glb 12000

En el juego es el cuerpo de una persona de la multitud, igual que Pelado: `src/amigo.js` dice cómo son sus manos y sus pies, y
`src/pelado.js` y `src/peladopose.js` hacen el resto.
