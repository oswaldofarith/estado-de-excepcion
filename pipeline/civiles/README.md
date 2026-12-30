# Versiones de civil de la D-Max de Segura EP, la Z9 y la moto de la Policía

Salen de los mismos modelos que las oficiales, sin emblemas, franjas, letreros ni luces de emergencia. Nada se vuelve a
generar: se recorta la malla, se rehace el dibujo y la pintura queda en gris parejo para que el juego le ponga cualquier color.

    W=<carpeta con m.npz> python3 corta.py <dmax|z9|moto> <salida>
    W=<lo recortado> TEX=1536 KP=225 TB=11000 python3 civil.py dmax <aligera> <salida>        # el aligera de pipeline/segura-ep
    W=<lo recortado> TEX=1536 KP=235 TB=12000 python3 civil.py z9 <aligera> <salida>
    W=<lo recortado> TEX=1536 TB=8500 TD=3400 python3 civil.py moto <aligera> <salida>        # el aligera de pipeline/policia-3d
    node empaca.mjs <id> <carpeta> <public/carros3d> <codec.mjs>

En el juego: `m_chevrolet_d_max` y `m_dongfeng_z9` en `src/carmodels.js`, y `moto_civil` en `src/motocivil.js`.
Pruebas: `pipeline/smoke-civiles.mjs` (Node) y `pipeline/shots-civiles.mjs` (navegador, con `civiles-check.yml`).
