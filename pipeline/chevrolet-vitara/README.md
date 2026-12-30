# Chevrolet Vitara de 3 puertas, de calle y 4x4 extremo

Los dos salen de láminas de Oswaldo pasadas por Tripo H3.1, uno por versión. Las láminas, las vistas recortadas y los originales de Tripo no
están en el repositorio: quedan en la carpeta del proyecto (`referencias/chevrolet-vitara/`).

| | Vitara | Vitara 4x4 |
|---|---|---|
| id | `m_chevrolet_vitara` | `m_chevrolet_vitara_4x4` |
| largo × alto | 3,62 × 1,66 m | 3,90 × 2,06 m |
| llanta | 67 cm | 94 cm (37 pulgadas) |

Los mismos programas sirven para las dos; `V=calle` o `V=extremo` escoge las medidas.

```
V=calle W=<dir> python3 -I carga.py …              # el original de Tripo a m.npz y tex0.png, en <dir>
V=calle W=<dir> python3 partes.py <aligera> p.npz  # separa puertas y llantas, pone vidrios, quita lo que no se ve y aligera
V=calle W=<dir> python3 atlas.py p.npz <salida>    # dibujo nuevo, pintura con máscara, letreros, luces, a la medida final
V=calle python3 mira.py <salida> x.jpg body 35,14,0,.75,0,230   # verlo (giro, alza, x, y, z, puntos por metro)
node empaca.mjs <salida> public/carros3d pipeline/jj/codec.mjs m_chevrolet_vitara
```

- `medidas.py`: todo lo medido en cada modelo (juntas, vidrios, faros, ejes) y el paso a la medida final.
- `pintura.py`: el modelo se pidió en azul fuerte, así que la pintura se reconoce por el color; el verde y los demás se ponen en el juego.
  El lodo del extremo también sale de aquí.
- `letreros.py`: los nombres, el corbatín y el 04 están dibujados aparte (`letreros/`), porque Tripo los deforma.
- El extremo vino con cuatro faros en el techo: el quinto, el del medio, es copia del de al lado. La suspensión se sube 20 cm aquí.
- `aligera` es el de `pipeline/carros-tripo`.
