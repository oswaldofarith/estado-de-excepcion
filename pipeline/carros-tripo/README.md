# Carros con textura: Deepal S05, Chevrolet Tahoe y Great Wall Ora 5

De los GLB generados con Tripo (una sola malla: 48 mil triángulos los dos primeros, 94 mil el Ora 5, hecho con Tripo H3.1) a lo que usa el juego
en `public/carros3d/`: `<id>.json` (malla), `<id>.webp` (color) y `<id>-m.webp` (máscara: rojo = pintura, verde = brillo).

    python3 -I 1-partes.py <modelo.glb> <s05|tahoe|ora5> <carpeta> 1536
    node 2-malla.mjs s05 <carpeta> ../../public/carros3d/m_deepal_s05.json
    node 2-malla.mjs tahoe <carpeta> ../../public/carros3d/m_chevrolet_tahoe.json
    node 2-malla.mjs ora5 <carpeta> ../../public/carros3d/m_great_wall_ora_5.json

- **1-partes.py** (Python con numpy y PIL) lo pone a escala, separa la rueda, las dos puertas de adelante con su bisagra, los
  faros y las luces de atrás, limpia la textura y deja la pintura en gris claro (222) para teñirla en el juego.
- **2-malla.mjs** (Node solo, sin instalar nada) aligera cada parte y escribe la malla comprimida.
- En el juego: `texturedCarMat` en `src/carpaint.js` y `src/car3d.js`. La puerta del conductor es `doorL` (lado -1).
- Pruebas: `pipeline/shots-tripo.mjs` (`tripo-check.yml`) y, para el Ora 5, `pipeline/shots-ora5.mjs` (`ora5-check.yml`).
