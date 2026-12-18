# El parque de Alba

Juego 3D para niños pequeños (3 años), hecho con **Three.js** (librería para dibujar 3D en el navegador) y **Vite** (herramienta que sirve el proyecto mientras programas y lo empaqueta para publicarlo).

El escenario reproduce la plaza Gernikako Arbola (Gernika plaza), en Ugarritza/Olibet, Errenteria (Gipuzkoa). Tiene:
- la pista deportiva de césped artificial;
- el parque infantil con columpios, tobogán y muelles;
- los bancos, las jardineras y las farolas;
- los edificios de alrededor.

## Cómo jugar
- **Ordenador:**
  - flechas o WASD para moverse;
  - **barra espaciadora** para subir o bajar del patinete;
  - **C** o **Enter** para el columpio.
- **Móvil o tablet** (en horizontal): cruceta grande a la izquierda y botones de patinete y columpio a la derecha.
- Al pulsar el columpio, Alba va sola al columpio libre más cercano.
- Al tocar una estrella suena música y sale confeti.
- Botón de **sol/luna** (arriba a la derecha) o tecla **N**: cambia entre mediodía, atardecer y anochecer. De noche se encienden las ventanas, las farolas y salen luciérnagas.
- No se puede perder ni hacerse daño.

## Ejecutarlo en tu ordenador
Necesitas [Node.js](https://nodejs.org) 18 o superior.

```bash
npm install
```

```bash
npm run dev
```

Abre la dirección que aparece (por ejemplo `http://localhost:5173`). Como `dev` escucha en toda la red, desde un móvil conectado al mismo wifi puedes abrir `http://IP-DEL-ORDENADOR:5173`.

Otros comandos:
- `npm run build`: crea la carpeta `dist/` con la versión final, lista para publicar.
- `npm run preview`: sirve `dist/` para probar esa versión final antes de subirla.
- `npm run assets`: vuelve a generar las texturas y los modelos 3D. Necesita Python 3 con `numpy` y `Pillow`. Normalmente no hace falta, porque ya están en `public/assets/`.

## Publicarlo en Vercel
1. Entra en [vercel.com](https://vercel.com) con tu cuenta de GitHub.
2. Pulsa **Add New → Project** e importa el repositorio `Parque_Alba`.
3. Vercel detecta **Vite** solo. Si no, rellena:
   - Framework: Vite;
   - Build command: `npm run build`;
   - Output directory: `dist`.
4. Pulsa **Deploy**. Cada vez que se fusione algo en `main`, Vercel lo vuelve a publicar.

## Publicarlo en GitHub Pages
Las rutas son relativas (`base: './'` en `vite.config.js`), así que `dist/` funciona en cualquier carpeta.

1. Ejecuta `npm run build`.
2. Sube el contenido de `dist/` a una rama `gh-pages`, o usa una GitHub Action de Pages que publique `dist/`.
3. En **Settings → Pages**, elige esa rama.

## Calidad gráfica
Se usan varias técnicas para que parezca real sin dejar de ser un videojuego:
- **Materiales PBR** (que imitan cómo refleja la luz cada material). Cada superficie lleva tres texturas:
  - color;
  - relieve (*normal map*);
  - rugosidad (si brilla o es mate).
- **Cielos HDRI:** fotos panorámicas reales que iluminan y se reflejan en la escena.
- **Sombras suaves** que siguen a Alba, y sombras de contacto bajo niños, bancos y juegos.
- **Tono cinematográfico** (*ACES tone mapping*), niebla en el horizonte y un brillo suave en las luces (*bloom*).
- **Instancing:** los objetos repetidos, como árboles y bancos, se dibujan de una sola vez para que vaya fluido en el móvil.

Si el aparato va lento, el juego baja la calidad solo. Se puede forzar añadiendo al final de la dirección:
- calidad: `?q=0` (baja), `?q=1` o `?q=2` (alta);
- hora de inicio: `?t=1` (atardecer) o `?t=2` (noche).

## Estructura
```
index.html            pantalla de inicio y botones
src/core/             motor: render, carga de assets, materiales
src/world/            plaza, suelo, parque, mobiliario, edificios, ciclo día/noche
src/kids/             los 6 niños (Alba y sus amigos) y su animación
src/game/             controles, sonido y efectos
public/assets/        cielos HDRI, texturas y modelos .glb
scripts/              generadores de texturas y modelos
```

Las fuentes y licencias de cada archivo están en [ASSETS.md](ASSETS.md).

Sin fotos de personas y sin datos personales. Todo (Three.js incluido) se sirve desde el propio proyecto: el juego no se conecta a ningún servidor externo.
