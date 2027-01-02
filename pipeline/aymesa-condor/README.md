# Aymesa Cóndor de 1980

Sale de una lámina de cuatro vistas de Oswaldo pasada por Tripo H3.1. La lámina, las vistas recortadas y el original de Tripo no están en el
repositorio: quedan en la carpeta del proyecto (`referencias/aymesa-condor/`).

id `m_aymesa_condor` · 4,127 × 1,58 × 1,34 m (sin los espejos) · 2,395 m entre ejes · llanta de 57 cm

```
export PYTHONPATH=../f600-chiva W=<trabajo>            # usa comun.py y ras.py de pipeline/f600-chiva
python3 partes.py <aligera> <trabajo>/p.npz            # el original de Tripo (base.py), a la medida, con sus piezas separadas y aligeradas
python3 condor.py <salida>                             # el dibujo, la pintura con máscara y lo hecho a mano
python3 mira.py <salida> x.jpg body 35,14,0,1,0,190    # verlo antes de empacar (giro, alza, x, y, z, puntos por metro)
node pipeline/f600-chiva/empaca.mjs <salida> public/carros3d pipeline/jj/codec.mjs
```

- `base.py`: lleva el modelo de Tripo a la medida del Opel Kadett C cupé, de donde sale su carrocería, y lo acomoda a los puntos medidos en la lámina.
- Faros, direccionales, luces de atrás, rejillas del poste, manijas, espejos, plumas, llantas y escape están hechos a mano, a la medida de la
  lámina: Tripo los da borrosos. Los parachoques son los suyos, con el cromado pintado por geometría.
- El lado derecho es el espejo del izquierdo, como en la lámina. El escape sale por la derecha.
- No lleva emblemas, letras ni placas.

Manejo: la ficha real está en `src/fichas.js` y `pipeline/fichas-fuentes.json`, con lo que es estimado. `pipeline/smoke-condor.mjs` comprueba medidas, colores y manejo.

Sonido: usa la grabación del cuatro cilindros con carburador (`c4v`), con su propia escala de vueltas (`c4r` en `src/motormuestras.js`), porque da su
potencia a 5800.
