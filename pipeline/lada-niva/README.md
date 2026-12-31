# Lada Niva 1600 4x4 (VAZ-2121, años 80)

Sale de una lámina de cuatro vistas de Oswaldo pasada por Tripo H3.1. La lámina, las vistas recortadas y el original de Tripo no están en
el repositorio: quedan en la carpeta del proyecto (`referencias/lada-niva/`).

id `m_lada_niva` · 3,72 × 1,68 × 1,64 m · 2,20 m entre ejes · llanta de 69 cm (175/80 R16)

```
W=<dir> python3 -I carga.py …              # el original de Tripo a m.npz y tex0.png, en <dir>
W=<dir> python3 partes.py <aligera> p.npz  # separa puertas y llantas, quita lo que no se ve y aligera
W=<dir> python3 atlas.py p.npz <salida>    # dibujo nuevo, pintura con máscara, luces, a la medida final
python3 mira.py <salida> x.jpg body 35,14,0,.75,0,230   # verlo (giro, alza, x, y, z, puntos por metro)
node empaca.mjs <salida> public/carros3d pipeline/jj/codec.mjs m_lada_niva
```

- `medidas.py`: todo lo medido en el modelo (juntas, vidrios, faros, ejes, llanta) y el paso a la medida de fábrica.
- `pintura.py`: el modelo se pidió en azul fuerte, así que la pintura se reconoce por el color; los colores de fábrica se ponen en el juego.
- La llanta está torneada con el perfil medido en el modelo, con sus cinco pernos y doce huecos dibujados: la de Tripo salía con picos.
- Las barras de la parrilla también están dibujadas, según la lámina, porque Tripo las deforma. No lleva logos.
- `aligera` es el de `pipeline/policia-3d`.
