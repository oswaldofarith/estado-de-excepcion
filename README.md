# Estado de excepción

Juego de mundo abierto en 3D sencillo del centro de Guayaquil, para jugar en el navegador de la computadora o del celular. Por ahora es solo para recorrer: no hay misiones ni historia.

Caminas por las calles reales del centro, subes a cualquier carro y manejas entre el tráfico. Hay peatones, iguanas en el Parque Seminario y modelos hechos a mano de la Catedral, la Torre Morisca, La Rotonda, La Perla, el faro del Cerro Santa Ana, la Aerovía y otros lugares.

Lo que hay:

- **Manejo**: el carro derrapa con el freno de mano, deja marcas en el piso y se puede contravolantear. La cámara mira hacia adelante según la velocidad.
- **Las Peñas**: casas de colores con techos de teja y balcones de madera, y la escalinata de 444 escalones hasta el faro, con pasamanos, faroles y el número de escalón pintado cada 20 escalones. Al subirla, la pantalla muestra en qué escalón vas.
- **Catedral**: fachada neogótica blanca con dos torres, rosetón y portadas ojivales, frente al Parque Seminario (que tiene su verja, la pileta y bancas).
- **Día y noche**: un día dura 12 minutos. De noche se encienden los postes de las calles, las ventanas, los faroles del Malecón y el haz del faro.
- **Sonido**: motor con cambios, llantas, golpes, pito, rumor de ciudad, olas cerca del río, pájaros de día y grillos de noche. Todo se sintetiza en el navegador; no hay grabaciones.

## Controles

| | Computadora | Celular |
|---|---|---|
| Moverse / manejar | WASD o flechas | Joystick (mitad izquierda de la pantalla) |
| Correr / freno de mano | Shift / Espacio | Botón «Correr» / «Freno» |
| Subir o bajar del carro | E | Botón «Subir» / «Bajar» |
| Acercar o alejar la cámara | C | Botón «Zoom» |
| Pito | H | Botón «Pito» (dentro del carro) |
| Adelantar una hora | T | Tocar el reloj |
| Sonido | Botón 🔊 | Botón 🔊 |

Para empezar en otro lugar, agrega `?en=faro`, `?en=perla`, `?en=morisca`, `?en=seminario` o `?en=x,z` a la dirección. Para empezar a otra hora, agrega `?hora=20` (de 0 a 24); se pueden juntar: `?en=faro&hora=20`.

## Cómo correrlo

```
npm install
npm run dev
```

`npm run build` deja la versión para publicar en `dist/`.

## De dónde salen los datos

Todo el mapa viene de [OpenStreetMap](https://www.openstreetmap.org/copyright). No se usan datos de Google Maps.

1. `pipeline/fetch-osm.mjs` descarga el centro desde Overpass (la zona está en `pipeline/config.mjs`). Lo corre la acción **OSM fetch** de GitHub y guarda `pipeline/raw/osm.json.gz`.
2. `npm run data:build` convierte esos datos en `public/data/`: el mapa partido en cuadros de 200 m (`chunks/`), el agua, los lugares, la Aerovía y las escalinatas de Las Peñas (`stairs.json`, con su número de escalones). El juego carga solo los cuadros cercanos al jugador.

Donde OpenStreetMap no tiene edificios dibujados, el pipeline rellena las manzanas con edificios generados al azar (marcados con `g: 1`), para que la ciudad no se vea vacía. Esos edificios no son reales.

## Licencia de los datos

Mapa © colaboradores de OpenStreetMap, disponible bajo la [Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/). Los archivos de `public/data/` y `pipeline/raw/` son una base de datos derivada y se comparten bajo la misma licencia. El juego muestra esta atribución en pantalla.

Los modelos, colores, sonidos y el código son originales de este proyecto.

## Publicar en GitHub Pages

La acción **Pages** construye y publica el juego. En el plan gratuito de GitHub, Pages solo funciona con repositorios públicos: hay que hacer público el repositorio, activar Pages con la fuente «GitHub Actions» y correr la acción.
