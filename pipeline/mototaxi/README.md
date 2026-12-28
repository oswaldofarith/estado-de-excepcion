# Mototaxi

La mototaxi amarilla de los barrios (`src/mototaxi.js`, `public/carros3d/mototaxi*`). Nace de las láminas de Oswaldo
(se siguió la hoja de vistas planas: faros redondos, emblema vacío, dos rejillas atrás), pasadas a 3D con Tripo H3.1.

Dentro de una carpeta de trabajo con `v/` (vistas) y `w1/` (salidas):

1. `recorta.py`: separa las vistas de la lámina (`v/frente|izquierda|atras.png`) sobre blanco, para pedir el modelo.
2. `carga.py modelo.glb w1`, `comp.py`, `seg.py`: abre el modelo, separa las piezas sueltas y encuentra el parabrisas.
3. `malla.py`, `arma.py`: corta ruedas, horquilla y vidrio, limpia el interior, aligera y hace a mano las tres ruedas,
   el manubrio, el vidrio, el respaldo y la malla de lejos; `hornea.py` pinta la textura y la máscara; `exporta.py` deja
   `w1/sale`.
4. `node 4-empaca.mjs w1/sale public/carros3d ../jj/codec.mjs`: comprime y copia al juego.

`mira.py` la dibuja sin el juego. `base.py`, `partes.py` y `ras.py` son comunes.

Pruebas: `node pipeline/smoke-mototaxi.mjs` y las capturas de `pipeline/shots-mototaxi.mjs` (workflow «Mototaxi (prueba)»).
