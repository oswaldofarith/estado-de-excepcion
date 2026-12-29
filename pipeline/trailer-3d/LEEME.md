# El tráiler en 3D, con y sin contenedor

De la lámina a tres modelos de Tripo H3.1 (cabezal, chasis y contenedor por separado) y de ahí a dos juegos de archivos
en `public/carros3d`: `trailer_cabezal` (cuerpo, ruedas, liviano, luces y puerta) y `trailer_remolque` (chasis, ruedas,
livianos, contenedor y luces). El cabezal y el chasis son los mismos con y sin contenedor. Sin marcas ni emblemas.

Las medidas las repite `src/trailer3d.js` (RIG3D): si cambian aquí, se cambian allá; `smoke-trailer3d.mjs` lo revisa.

    corta.py cabezal · chasis.py · contenedor.py   separa las ruedas y limpia cada pieza
    arma.py · hornea.py · exporta.py <juego>       junta, pasa el dibujo a una sola textura y escribe
    puerta.py                                      la hoja de la puerta del chofer, para abrirla
    pule.py <carpeta> <nombre> <color.png>         parachoques sin arrugas y tapones de rueda sin rojo
    node empaca.mjs <carpeta> public/carros3d pipeline/jj/codec.mjs <id>

Los modelos de origen y las vistas están en la carpeta del proyecto, en `referencias/trailer`.
