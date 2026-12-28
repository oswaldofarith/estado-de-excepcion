# Cafiva Diva en 3D

De la hoja de Oswaldo al modelo del juego. Mismo camino que `pipeline/cafiva-baby` (usa su `cargar.mjs`, su `ras.mjs` y
su `0-texturas.py`). El modelo de partida es el .glb de Tripo H3.1, que no se guarda en el repositorio.

En una carpeta aparte con `three` y `meshoptimizer`, los tres archivos de arriba y los de esta carpeta:

1. `0-texturas.py original.glb`: saca las texturas (`col.ppm`).
2. `node 0-limpia.mjs original.glb`: borra las manchas de la piel (`manchas.json`), entibia el tono y enciende las lentejuelas.
3. `node 1-cartas.mjs original.glb`: cara y cuello a su propio pedazo de textura, con más detalle.
4. `python3 2-pinta.py`: ojos cafés, cejas, labios, cadena con dije y la muestra de los aretes.
5. `python3 3-atlas.py`: la textura final de 1024 x 1536.
6. `node 4-malla.mjs original.glb`: alisa el relieve del collar viejo, cambia los aretes, aligera y pone el esqueleto.

`cafiva-diva.json` y `cafiva-diva.webp` van en `public/personajes3d/`. Pruebas: `smoke-cafivadiva.mjs` y `shots-cafivadiva.mjs`.
El brillo de las lentejuelas que cambia con la luz y la cámara está en `src/cafivas3d.js`.
