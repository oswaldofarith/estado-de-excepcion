# Datsun 1200 de balde largo, en tres versiones

Salen de tres láminas de Oswaldo: la restaurada, la del chatarrero y la de coco helado. Las tres comparten la misma camioneta, así que hubo una sola
generación en Tripo H3.1, con vistas limpias sacadas de las láminas; las cargas, el óxido y la pintura son de aquí. Las láminas, las vistas y el original
de Tripo no están en el repositorio: quedan en la carpeta del proyecto (`referencias/datsun-1200/`).

| id | carga | mide |
|---|---|---|
| `m_datsun_1200` | balde vacío | 4,14 × 1,50 × 1,40 m, 2,55 m entre ejes |
| `m_datsun_1200_chatarrera` | refrigeradora, televisor de tubo, lavadora, tanques, tubos y zinc | igual, con la carga a 1,60 m |
| `m_datsun_1200_cocos` | cocos verdes y dos sacos de desperdicios | igual, con la carga a 1,44 m |

```
export PYTHONPATH=../f600-chiva W=<trabajo> LAMINAS=<láminas>   # usa comun.py y ras.py de pipeline/f600-chiva
python3 partes.py <aligera> <trabajo>/p.npz          # el original de Tripo (base.py), a la medida, con sus piezas separadas y aligeradas
python3 datsun.py <restaurada|chatarrera|cocos> <salida>
python3 mira.py <salida> x.jpg body 35,14,0,.66,0,190   # verla antes de empacar (giro, alza, x, y, z, puntos por metro)
node pipeline/f600-chiva/empaca.mjs <salida> public/carros3d pipeline/jj/codec.mjs
```

- `partes.py`: puertas, llantas, vidrios, cabina y balde; `telas.py`: el dibujo (pintura con máscara, óxido, parrilla, luces); `cargas.py`: lo que va en el balde.
- Las llantas, los faros, la parrilla y el fondo del balde están hechos según la lámina: Tripo los da borrosos.
- No llevan emblemas ni letras, y el televisor va sin marca.
- La restaurada se pinta de cualquiera de sus colores; las otras dos van siempre con la pintura gastada de su lámina.

Manejo: la ficha real está en `src/fichas.js` y `pipeline/fichas-fuentes.json`. `pipeline/smoke-datsun.mjs` comprueba que la restaurada sea la más viva, que
las cargadas frenen más largo y se ladeen más, y que ninguna se vuelque por doblar.
