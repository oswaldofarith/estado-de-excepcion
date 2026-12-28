# Cafiva Queen en 3D

De `cafiva-queen-tripo-original.glb` (Tripo H3.1, 49.548 triángulos; no está en el repositorio, vive con las referencias
del proyecto) a `public/personajes3d/cafiva-queen.json` + `.webp` (unos 11.800 triángulos y 225 KB). Es el mismo camino
de Cafiva Baby, con un paso antes para arreglar lo que Tripo dejó mal:

| paso | qué hace |
| --- | --- |
| `../cafiva-baby/0-texturas.py` | saca las texturas del GLB |
| `1-arregla.mjs` | quita los picos de los aretes, alisa el collar en relieve y repinta lentes, orejas y pelo |
| `2-cartas.mjs` | separa la cara y el cuello en dos cuadros planos, vistos de frente |
| `3-pinta.py` | ojos cafés, cejas, labios y la cadena de oro; junta todo en una textura |
| `4-malla.mjs` | aligera la malla por zonas, pone los aretes de perla y el dije, reparte los pesos de los 14 huesos y comprime |

Se corre en una carpeta de trabajo aparte, que también tiene las herramientas (`npm i three@0.187 meshoptimizer`,
`pip install numpy scipy pillow`):

    P=<repo>/pipeline   # copiar aquí los .mjs, para que encuentren meshoptimizer
    cp $P/cafiva-baby/{cargar,ras}.mjs $P/cafiva-queen/*.mjs . && python3 $P/cafiva-baby/0-texturas.py original.glb
    node 1-arregla.mjs original.glb && node 2-cartas.mjs && python3 $P/cafiva-queen/3-pinta.py && node 4-malla.mjs

Usa el esqueleto y los movimientos de `src/cafivababy.js`; lo propio de ella (paso, gestos) está en `src/cafivaqueen.js`.
