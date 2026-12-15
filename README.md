# Guayaquil Abierto

Mundo abierto en 3D sencillo del centro de Guayaquil, para jugar en el navegador de la computadora o del celular. Por ahora es solo para recorrer: no hay misiones ni historia.

Caminas por las calles reales del centro, subes a cualquier carro y manejas entre el tráfico. Hay peatones, iguanas en el Parque Seminario y modelos hechos a mano de la Torre Morisca, La Rotonda, La Perla, el faro del Cerro Santa Ana, la Aerovía y otros lugares.

## Controles

| | Computadora | Celular |
|---|---|---|
| Moverse / manejar | WASD o flechas | Joystick (mitad izquierda de la pantalla) |
| Correr / freno de mano | Shift / Espacio | Botón «Correr» / «Freno» |
| Subir o bajar del carro | E | Botón «Subir» / «Bajar» |
| Acercar o alejar la cámara | C | Botón «Zoom» |

Para empezar en otro lugar, agrega `?en=faro`, `?en=perla`, `?en=morisca`, `?en=seminario` o `?en=x,z` a la dirección.

## Cómo correrlo

```
npm install
npm run dev
```

`npm run build` deja la versión para publicar en `dist/`.

## De dónde salen los datos

Todo el mapa viene de [OpenStreetMap](https://www.openstreetmap.org/copyright). No se usan datos de Google Maps.

1. `pipeline/fetch-osm.mjs` descarga el centro desde Overpass (la zona está en `pipeline/config.mjs`). Lo corre la acción **OSM fetch** de GitHub y guarda `pipeline/raw/osm.json.gz`.
2. `npm run data:build` convierte esos datos en `public/data/`: el mapa partido en cuadros de 200 m (`chunks/`), el agua, los lugares y la Aerovía. El juego carga solo los cuadros cercanos al jugador.

Donde OpenStreetMap no tiene edificios dibujados, el pipeline rellena las manzanas con edificios generados al azar (marcados con `g: 1`), para que la ciudad no se vea vacía. Esos edificios no son reales.

## Licencia de los datos

Mapa © colaboradores de OpenStreetMap, disponible bajo la [Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/). Los archivos de `public/data/` y `pipeline/raw/` son una base de datos derivada y se comparten bajo la misma licencia. El juego muestra esta atribución en pantalla.

Los modelos, colores y el código son originales de este proyecto.

## Publicar en GitHub Pages

La acción **Pages** construye y publica el juego. En el plan gratuito de GitHub, Pages solo funciona con repositorios públicos: hay que hacer público el repositorio, activar Pages con la fuente «GitHub Actions» y correr la acción.
