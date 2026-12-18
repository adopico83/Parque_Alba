# Assets del juego (fuentes y licencias)

Todo lo que hay en `public/assets/` es de licencia abierta. En total pesa unos **8,3 MB**, para que cargue rápido en el móvil.

## Cielos HDRI (`public/assets/hdri/`)

Son fotos panorámicas reales en alto rango dinámico (HDR). Dan la luz ambiental y los reflejos de toda la escena, y también se ven como cielo.

| Archivo | Uso | Autor / fuente | Licencia |
|---|---|---|---|
| `quarry_01_1k.hdr` | Mediodía | Poly Haven ([quarry_01](https://polyhaven.com/a/quarry_01)) | CC0 |
| `venice_sunset_1k.hdr` | Atardecer | Poly Haven ([venice_sunset](https://polyhaven.com/a/venice_sunset)) | CC0 |
| `moonless_golf_1k.hdr` | Anochecer | Poly Haven ([moonless_golf](https://polyhaven.com/a/moonless_golf)) | CC0 |

Las tres son la versión de 1K (unos 1,5 MB cada una). Como polyhaven.com no era accesible desde el entorno de trabajo, se descargaron de la copia que mantiene el repositorio de three.js en GitHub, en `examples/textures/equirectangular/` de la versión r170.

## Texturas PBR (`public/assets/textures/`)

Cada material tiene tres mapas en WebP:
- **color** (albedo);
- **normal** (relieve: juntas, granulado, vetas);
- **rugosidad** (`_rough`: qué partes brillan y cuáles son mates).

Hay estos materiales:
- losas de la plaza (`plaza_*`);
- caucho granulado (`rubber_*`): sirve para los tres tonos pastel;
- césped artificial (`turf_*`);
- tierra con hierba de las jardineras (`soil_*`);
- madera (`wood_*`);
- metal pintado (`metal_*`);
- hormigón (`concrete_*`);
- asfalto (`asphalt_*`);
- teja (`roof_*`);
- fachada de revoque con ventana (`facade_*`, más `window_emissive`);
- ladrillo para Lekuona (`brick_*`);
- corteza (`bark_*`);
- hojas con transparencia (`leaves_*`);
- tela de punto (`fabric_*`);
- pelo (`hair_*`);
- agua (`water_normal`).

- **Autor:** creación propia para este proyecto, con `scripts/gen_textures.py` (ruido procedural, numpy + Pillow).
- **Licencia:** CC0 (dominio público).
- **Por qué no se descargaron:** Poly Haven, AmbientCG, Kenney y Quaternius estaban bloqueados por la red del entorno de trabajo. Si se pueden descargar texturas de esas webs, basta con sustituir los archivos manteniendo los mismos nombres.

## Modelos 3D `.glb` (`public/assets/models/`)

| Modelos | Uso |
|---|---|
| `tree_a`, `tree_b` | Árboles frondosos: tronco y ramas que se estrechan, y una copa hecha de «tarjetas» de hojas con transparencia |
| `shrub` | Arbusto de las jardineras |
| `bench` | Banco de listones de madera con patas de metal |
| `planter` | Jardinera de hormigón |
| `bin` | Papelera |
| `streetlamp`, `mast` | Farola y mástil de focos de 12 m |
| `swingset_3`, `swingset_2`, `swing_seat` | Columpios en A de 3 y de 2 plazas, y asiento con cadenas de eslabones |
| `slide` | Tobogán |
| `spring_chick`, `spring_fish` | Muelles con forma de pollito y de pez |
| `scooter` | Patinete; el juego le pone el color de cada niño |
| `car` | Coche del aparcamiento |
| `goal` | Portería con canasta |
| `fountain` | Fuente |
| `chess_table` | Mesa de ajedrez |

- **Autor:** creación propia, con `scripts/gen_models.mjs` (three.js y GLTFExporter en Node).
- **Licencia:** CC0.
- **Cómo funcionan los materiales:** dentro del `.glb` cada material solo lleva un nombre (`wood`, `metal`, `bark`…) y un color. Al cargar, el juego le pone las texturas PBR compartidas, así cada textura se descarga una sola vez.

Los niños no son un `.glb`. Se construyen en código (`src/kids/kid.js`) con geometría suave y articulada (cadera, rodillas, hombros, codos, columna, cuello y cabeza), porque no había modelos infantiles CC0 accesibles con esqueleto animado.

## Regenerar los assets

```bash
npm run assets
```

Hace falta Python 3 con `numpy` y `Pillow`.
