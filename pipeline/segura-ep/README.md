# Camioneta de Segura EP (Chevrolet LUV D-Max doble cabina, negra)

El modelo salió de las dos láminas de Oswaldo con Tripo H3.1 (cuatro vistas: frente, izquierda, atrás y derecha) y aquí se
prepara para el juego: `public/carros3d/m_segura_ep.json` (las piezas), `m_segura_ep.webp` (el dibujo) y `m_segura_ep-m.webp`
(la máscara, en cero: siempre es negra). En el juego es el tipo `muni_dmax`; los militares y las luces están en
`src/seguraep.js` y cuándo patrulla en `src/police.js`.

## Pasos

El original de Tripo no va en el repositorio. Con numpy, Pillow y scipy, desde una carpeta de trabajo:

1. `base.py` pasa el modelo a metros (x adelante, y arriba, z a la derecha), lo centra y lo apoya en el piso.
2. `partes.py` separa llantas, puertas, faros, focos de atrás y las micas de la barra, y lo aligera con `aligera.c`
   (colapso de aristas; se compila con `gcc -O3`).
3. `letreros.py` escribe los letreros y `pintura.py` pinta la carrocería por zonas sobre el dibujo de Tripo.
4. `KP=335 W=<trabajo> python3 atlas.py <partes.npz> <salida>` reparte todo en un solo dibujo.
5. `node empaca.mjs <salida> public/carros3d pipeline/jj/codec.mjs` arma los archivos finales.

`ver.py` y `carga.py` son para mirar el modelo sin abrir el juego.

## Letreros

Unos salían deformes en las láminas. Se escribieron de nuevo, al derecho en los dos lados:

- «CSCG · Corporación para la Seguridad Ciudadana de Guayaquil», «Guayaquil Independiente», «ECU 911», «ELITE 029»,
  «SEGURA EP», «LUV D-MAX» y «LS».
- La línea ilegible bajo «ECU 911» dice «Servicio Integrado de Seguridad», el nombre del servicio.
- El móvil dice «029» en todas partes, aunque en un lado de la lámina salía distinto.
- No se inventó nada donde no se podía leer: van sin texto el logo de atrás y la placa, y no van el rayón rojo ni la
  insignia azul deforme de la compuerta.

## El balde

Medidas en `src/seguraep.js` (`PISO`, `BANCA`, `BARANDA`, `PUESTOS`). Para cambiar a los militares por otro modelo solo se
reemplaza lo que arma `escuadra()`: los puestos quedan igual. `pipeline/smoke-segura.mjs` revisa que no floten ni se
metan en la carrocería.
