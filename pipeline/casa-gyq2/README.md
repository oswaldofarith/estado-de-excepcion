# Casa de Guayas y Quil 2

Pasos con los que salieron `public/casas3d/casa_gyq2*.{json,webp}` (se corren en una carpeta de trabajo aparte, con
estos guiones copiados ahí; ni el original de Tripo ni la imagen de referencia van en el repositorio):

1. `lee.py`: saca la malla y la textura del GLB de Tripo H3.1 (`glb/casa.glb`).
2. `prep.py 0.4225`: la pasa a metros (8 de frente, 19,6 de fondo, 12,5 hasta la cumbrera) y quita lo que no se ve.
3. `luz.py 20000 10000`: la aligera (de cerca y de lejos o teléfono), cuidando más la fachada.
4. `frente.py`: acomoda la vista limpia del frente (`frente.png`) sobre la malla.
5. `hornea.py <malla.npz> <textura> <salida>`: hornea el dibujo nuevo, con la reja del portón y los dos tragaluces.
6. `node pipeline/casa-gyq2/empaca.mjs <salida> public/casas3d <id>`: la empaca; el `.png` se guarda aparte como webp.
