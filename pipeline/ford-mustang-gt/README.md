# Ford Mustang GT (séptima generación, 2024)

Sale de una lámina de cuatro vistas de Oswaldo pasada por Tripo H3.1. La lámina, las vistas recortadas y el original de Tripo no están en
el repositorio: quedan en la carpeta del proyecto (`referencias/ford-mustang-gt/`).

id `m_ford_mustang_gt` · 4,81 × 1,92 × 1,40 m · 2,72 m entre ejes · llanta de 69 cm (255/40 y 275/40 R19)

```
W=<dir> python3 -I carga.py …              # el original de Tripo a m.npz y tex0.png, en <dir>
W=<dir> python3 partes.py <aligera> p.npz  # separa puertas y llantas, quita lo que no se ve y aligera
W=<dir> python3 atlas.py p.npz <salida>    # dibujo nuevo, pintura con máscara, luces, a la medida final
python3 mira.py <salida> x.jpg body 35,14,0,.75,0,230   # verlo (giro, alza, x, y, z, puntos por metro)
node empaca.mjs <salida> public/carros3d pipeline/jj/codec.mjs m_ford_mustang_gt
```

- `medidas.py`: todo lo medido en el modelo (juntas, vidrios, faros, luces, panales, ejes, llanta) y el paso a la medida de fábrica.
- `pintura.py`: el modelo se pidió en azul fuerte, así que la pintura se reconoce por el color; los colores de fábrica se ponen en el juego.
- El panal de las parrillas, los faros de tres cuerpos, las tres barras de atrás y el aro están dibujados según la lámina: Tripo los hace
  con miguitas de bulto. La llanta está torneada, con sus diez calados de verdad y el disco de freno detrás.
- Los cuatro escapes también son propios; los de Tripo salían torcidos.
- `aligera` es el de `pipeline/policia-3d`.
- El manejo (`man` en `carmodels.js`, ajuste en `fichas.js`) se probó con `vuelca-manejo.mjs`: con menos recorrido de suspensión, el peso
  más alto o más agarre se volcaba a más de 150 km/h en piso ondulado.
