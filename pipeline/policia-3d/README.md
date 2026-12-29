# Camioneta de la Policía Nacional

El modelo salió de la lámina de Oswaldo con Tripo H3.1 (cuatro vistas) y aquí se prepara para el juego:
`public/carros3d/m_policia_z9.json` (las piezas), `m_policia_z9.webp` (el dibujo) y `m_policia_z9-m.webp` (la máscara, sin
pintura cambiable). En el juego es el tipo `pol_z9`; la barra de luces está en `src/policia3d.js` y cuándo patrulla, en `src/police.js`.

## Pasos

La lámina y el original de Tripo no van en el repositorio. Con numpy, scipy, numba y Pillow, desde una carpeta de trabajo:

1. `base.py` pasa el modelo a metros (x adelante, y arriba, z a la derecha), lo centra y lo apoya en el piso.
2. `gcc -O3 aligera.c -o aligera -lm` y `W=<trabajo> python3 partes.py ./aligera <p.npz>` separa llantas y puertas y lo aligera.
3. `KP=335 W=<trabajo> python3 atlas.py <p.npz> <salida>` reparte todo en un solo dibujo: `pintura.py` empareja la pintura,
   `franjas.py` tiene las franjas azules y `letreros.py` los letreros y las placas.
4. `node empaca.mjs <salida> public/carros3d pipeline/jj/codec.mjs` arma los archivos finales.

`mira.py` dibuja el resultado sin abrir el juego. Pruebas: `pipeline/smoke-policia3d.mjs` y `pipeline/shots-policia3d.mjs`.
