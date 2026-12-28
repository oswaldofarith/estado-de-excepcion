# Cafiva Sweet en 3D

De la hoja de personaje de Oswaldo al juego. El modelo salió de Tripo H3.1 (Higgsfield) con las vistas de la hoja; aquí se
aligera, se corrige y se le pone el esqueleto de 14 huesos del juego. Mismo método que `pipeline/cafiva-baby/`.

En una carpeta aparte, con el GLB como `original.glb`, `three` y `meshoptimizer` instalados, y Python con numpy, scipy y Pillow:

1. `python 0-texturas.py original.glb` saca las texturas.
2. `node 1-cartas.mjs original.glb` pone la cara y el cuello en dos cuadros planos.
3. `python 2-pinta.py` pinta ojos, sonrisa y collares; marca las lentejuelas y le da a las sandalias su color champán.
4. `python 3-atlas.py` arma la textura única (`cafiva-sweet.webp`).
5. `node 4-malla.mjs original.glb 11000` cambia los aretes deformes por gotas de plata, aligera y pone el esqueleto (`cafiva-sweet.json`).

Los dos archivos van en `public/personajes3d/`. El brillo que se mueve con la cámara está en `src/cafivasweet.js`.
Pruebas: `node pipeline/smoke-cafivasweet.mjs` y `pipeline/shots-cafivasweet.mjs`.
