# Cafiva Baby en 3D

De `cafiva-baby-tripo-original.glb` (Tripo H3.1, 49.904 triángulos, 4,9 MB; no está en el repositorio, vive con las
referencias del proyecto) a `public/personajes3d/cafiva-baby.json` + `.webp` (unos 11.000 triángulos y 240 KB):

| paso | qué hace |
| --- | --- |
| `0-texturas.py` | saca las texturas del GLB |
| `1-cartas.mjs` | separa la cara y el cuello en dos cuadros planos, vistos de frente |
| `2-pinta.py` | ojos cafés, cejas y collares nítidos sobre esos cuadros |
| `3-atlas.py` | junta todo en una textura |
| `4-malla.mjs` | aligera la malla por zonas, le pone los pesos de los 14 huesos (`src/hero.js`) y la comprime |

Se corre en una carpeta de trabajo aparte, que también tiene las herramientas (`npm i three@0.187 meshoptimizer`,
`pip install numpy scipy pillow`):

    P=<repo>/pipeline/cafiva-baby   # copiar aquí los .mjs, para que encuentren meshoptimizer
    cp $P/*.mjs . && python3 $P/0-texturas.py original.glb && node 1-cartas.mjs original.glb
    python3 $P/2-pinta.py && python3 $P/3-atlas.py && node 4-malla.mjs original.glb

Las posturas y el esqueleto se arman en el juego: `src/cafivababy.js`. `ras.mjs` dibuja la malla sin navegador.
