# Toyota Land Cruiser FJ40 (años 70)

Sale de una lámina de cuatro vistas de Oswaldo pasada por Tripo H3.1. La lámina, las vistas recortadas y el original de Tripo no están en
el repositorio: quedan en la carpeta del proyecto (`referencias/land-cruiser-fj40/`).

id `m_toyota_land_cruiser_fj40` · 4,01 (con la llanta de repuesto) × 1,69 × 1,94 m · 2,285 m entre ejes · llanta de 75,7 cm

```
W=<dir> python3 -I carga.py …              # el original de Tripo a m.npz y tex0.png, en <dir>
W=<dir> python3 partes.py <aligera> p.npz  # separa puertas y llantas, quita lo que no se ve y aligera
W=<dir> KP=330 python3 atlas.py p.npz <salida>   # dibujo nuevo, pintura con máscara, luces, a la medida final
python3 mira.py <salida> x.jpg body 35,14,0,1,0,230   # verlo (giro, alza, x, y, z, puntos por metro)
node empaca.mjs <salida> public/carros3d pipeline/jj/codec.mjs m_toyota_land_cruiser_fj40
```

- `medidas.py`: todo lo medido en el modelo (juntas, vidrios, faros, ejes, llanta) y el paso a la medida de fábrica.
- `pintura.py`: la pintura se reconoce por el color; los colores de fábrica se ponen en el juego. El techo, el marco de los faros y los
  aros van en blanco hueso en todos, como en la lámina.
- Las llantas están torneadas, con el centro de adelante y el de atrás distintos. Los espejos, las plumas, el escape y los ganchos están
  hechos a mano.
- No lleva el emblema ni las letras.
- `aligera` es el de `pipeline/policia-3d`.
