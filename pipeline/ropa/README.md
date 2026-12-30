# La ropa del protagonista

Cuatro conjuntos (fútbol, casual, terno y ejercicio) que se ponen en el ropero de Sauces 9 (`src/vestuario.js`). Cada uno es
un modelo de Tripo H3.1 (Higgsfield) hecho desde cuatro vistas de su lámina. Las láminas, las vistas y los glb están en
`/mnt/project-files/referencias/ropa-protagonista/` y no van en el repo (los glb no se vuelven a generar: ya están pagados).

Aquí el cuerpo del glb se ajusta al esqueleto y a la pose de reposo de siempre, se le pone la cabeza de siempre y se aligera
a los mismos 17 850 triángulos. Sale un solo archivo por conjunto, `public/ropa/<conjunto>.json` (con su textura adentro), que solo se baja al ponérselo.

Todo corre en una carpeta de trabajo con `w/<conjunto>/` (Python con numpy, scipy, Pillow y opencv):

1. `python3 pipeline/protagonista/0-prepara.py <conjunto>.glb w/<conjunto>` — posiciones, normales, uv, índices y `img0.jpeg`.
2. `python3 pipeline/ropa/ajusta.py <conjunto>` — mide codos, rodillas y tobillos, reparte los pesos de los 27 huesos y lleva
   cada parte a donde el juego la espera → `w/<conjunto>/aj.npz`.
3. `python3 pipeline/ropa/arma.py <conjunto>` — corta los dos cuerpos por el mismo plano del cuello y los hace calzar, iguala el
   tono de piel, aclara las sombras negras de los pliegues del casual, sube y desazula el gris del terno y del de ejercicio (la luz del juego los volvía azul casi negro), pinta el escudo inventado y MARMOTA 15 en la camiseta (`estampas.py`) y arma el atlas 1024×1536 →
   `w/<conjunto>/ar/` (`atlas.webp` va dentro del `.json`).
4. `node pipeline/ropa/aligera.mjs w/<conjunto>/ar public/ropa/<conjunto>.json` — aligera el cuerpo y le suma la cabeza.

`public/ropa/mini.webp` son las cinco fotos del ropero en una tira, en el orden de `ROPA` (162×288 cada una, el modelo a tres cuartos
sobre gris claro).
Pruebas: `pipeline/smoke-ropa.mjs` en Node y `pipeline/shots-ropa.mjs` en el navegador (`ropa-check.yml`).
