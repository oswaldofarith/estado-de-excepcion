# Cuerpo del protagonista

La malla del protagonista sale de la malla base de MakeHuman (hm08), que es CC0
(dominio público). La ropa, el pelo, la barba y la textura de la cara se hacen
con estos scripts; no se usan prendas ni pelo de MakeHuman.

Para regenerar `src/herobody-data.js`:

1. Bajar el código de MakeHuman (makehuman-master) y dejarlo en una carpeta, por ejemplo `/tmp/mh`.
2. `python3 export.py` (necesita numpy, scipy, pillow y fast_simplification).

Las dos hojas del protagonista (cuerpo y rostro) no van en el repositorio: `proyecta.py` y `rostro.py` las leen de
`referencias/fuera-del-repositorio/human/ref/` en la carpeta del proyecto (`../fuera.py`; con `REFERENCIAS=<carpeta>` si está en otro lado).

Piezas:

- `mh.py`, `shape.py`: carga la malla base y aplica los rasgos (complexión, cara).
- `rig.py`: esqueleto de 25 huesos y pesos.
- `garments.py`, `jacket.py`, `assemble.py`: camisa, chaqueta, jean, correa y botas.
- `headtex.py`, `build.py`: pelo, barba, cejas y textura de la cabeza.
- `export.py`: escala a 1,95 m, comprime y escribe el módulo del juego.
- `render.py`, `prev.py`, `compare*.py`: vistas previas y comparación con las hojas de referencia.
