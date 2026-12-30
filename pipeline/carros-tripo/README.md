# Carros con textura: Deepal S05, Chevrolet Tahoe, Haval H6, Great Wall Ora 5 y Hyundai Sonata

De los dos GLB generados con Tripo (una sola malla de unos 48 mil triángulos y casi 6 MB cada uno) a lo que usa el juego
en `public/carros3d/`: `<id>.json` (malla), `<id>.webp` (color) y `<id>-m.webp` (máscara: rojo = pintura, verde = brillo).

    python3 -I 1-partes.py <modelo.glb> <s05|tahoe> <carpeta> 1536
    node 2-malla.mjs s05 <carpeta> ../../public/carros3d/m_deepal_s05.json
    node 2-malla.mjs tahoe <carpeta> ../../public/carros3d/m_chevrolet_tahoe.json

El Great Wall Ora 5 (Tripo H3.1, 94 mil triángulos) sigue el mismo camino; su prueba es `pipeline/shots-ora5.mjs` (`ora5-check.yml`):

    python3 -I 1-partes.py ora-5-original.glb ora5 <carpeta> 1536
    node 2-malla.mjs ora5 <carpeta> ../../public/carros3d/m_great_wall_ora_5.json

- **1-partes.py** (Python con numpy y PIL) lo pone a escala, separa la rueda, las dos puertas de adelante con su bisagra, los
  faros y las luces de atrás, limpia la textura y deja la pintura en gris claro (222) para teñirla en el juego.
- **2-malla.mjs** (Node solo, sin instalar nada) aligera cada parte y escribe la malla comprimida.
- En el juego: `texturedCarMat` en `src/carpaint.js` y `src/car3d.js`. La puerta del conductor es `doorL` (lado -1).
- Prueba: `pipeline/shots-tripo.mjs` y `.github/workflows/tripo-check.yml`.

Los recortes de las láminas no van en el repositorio: `3-atlas.py` los lee de `referencias/fuera-del-repositorio/carros-tripo/` en la carpeta
del proyecto (`../fuera.py`; con `REFERENCIAS=<carpeta>` si está en otro lado).

## Haval H6

Su original (Tripo H3.1, 381 mil triángulos, 29 MB) tiene el dibujo partido en miles de retazos y al aligerarlo se manchaba:
por eso lleva un paso más, que hace un dibujo nuevo sobre la malla ya liviana (necesita `scipy`).

    python3 -I 1-partes.py haval-h6-original.glb h6 out 1536
    SOLO=liv node 2-malla.mjs h6 out ../../public/carros3d/m_haval_h6.json   # solo aligera, a la carpeta liv
    python3 -I 3-atlas.py out liv atl 1536                                    # dibujo nuevo (color, pintura y brillo)
    LISTO=1 node 2-malla.mjs h6 atl ../../public/carros3d/m_haval_h6.json     # solo comprime
    cp atl/h6.webp ../../public/carros3d/m_haval_h6.webp; cp atl/h6-m.webp ../../public/carros3d/m_haval_h6-m.webp

- La parrilla son miles de huequitos de verdad: se cambia por una lámina curva con ese mismo dibujo (`1-partes.py`).
- `h6-logos.png` (fuera del repositorio): la placa del frente y las letras de atrás, que en el original salían borrosas.
- Prueba: `pipeline/shots-haval.mjs` y `.github/workflows/haval-check.yml`.

## Hyundai Sonata híbrido

Su original (Tripo H3.1, 373 mil triángulos, 27 MB) sigue el mismo camino del H6, con `sonata` en vez de `h6`:

    python3 -I 1-partes.py hyundai-sonata-original.glb sonata out 1536
    mkdir liv; SOLO=liv node 2-malla.mjs sonata out ../../public/carros3d/m_hyundai_sonata.json
    python3 -I 3-atlas.py out liv atl 1536
    LISTO=1 node 2-malla.mjs sonata atl ../../public/carros3d/m_hyundai_sonata.json
    cp atl/sonata.webp ../../public/carros3d/m_hyundai_sonata.webp; cp atl/sonata-m.webp ../../public/carros3d/m_hyundai_sonata-m.webp

- `sonata-parrilla.png` (fuera del repositorio): la parrilla de la vista de frente de su hoja; en el modelo las barras salieron rotas.
- `sonata-logos.png`: «SONATA», «plug-in hybrid» y «blue drive», que salieron deformes. `3-atlas.py` los escribe de nuevo.
- El techo corredizo de la vista de arriba se pinta en `1-partes.py`.
- Prueba: `pipeline/shots-sonata.mjs` y `.github/workflows/sonata-check.yml`.
