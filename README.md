# El parque de Alba

Juego 3D para niños pequeños (3 años) hecho con Three.js, en un solo archivo `index.html`.
El escenario reproduce la plaza Gernikako Arbola (Gernika plaza), en Ugarritza/Olibet, Errenteria (Gipuzkoa):
pista deportiva, parque infantil con columpios, tobogán y muelles, bancos, jardineras y los edificios de alrededor.

## Cómo jugar
- **Ordenador:** flechas o WASD para moverse, **barra espaciadora** para subir o bajar del patinete, **C** o **Enter** para el columpio.
- **Móvil o tablet (en horizontal):** cruceta grande a la izquierda; botones de patinete y columpio a la derecha.
- Al pulsar el columpio, Alba va sola al columpio libre más cercano. Al tocar una estrella suena música y sale confeti.
- Botón de **sol/luna** (arriba a la derecha, o tecla **N**): cambia entre mediodía, atardecer y anochecer (con ventanas encendidas, farolas y luciérnagas).
- No se puede perder ni hacerse daño.

## Estilo visual
Aspecto pintado a mano tipo anime: sombreado «toon» (por escalones suaves), contornos azul oscuro, texturas pintadas con Canvas (sin imágenes externas), hierba y flores que se mueven con el viento, nubes grandes y un brillo suave («bloom»).
Si el aparato va lento, el juego baja la calidad solo. Se puede forzar con `?q=0`, `?q=1` o `?q=2` al final de la dirección, y empezar al atardecer o de noche con `?t=1` o `?t=2`.

## Cómo abrirlo
- **Ordenador:** doble clic en `index.html` (necesita internet la primera vez para descargar Three.js del CDN).
- **Móvil:** publícalo con GitHub Pages (Settings → Pages → rama principal, carpeta raíz) y abre la dirección que te da GitHub.

Sin fotos, sin datos personales y sin conectarse a ningún servidor salvo el CDN de Three.js.
