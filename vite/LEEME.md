# Hoyo 2000 · versión con Vite

Empaqueta el mismo código de `juego/` con Vite 8 y Three.js 0.187 como módulo ES.

```
cd vite
npm install
npm run build      # -> vite/dist/
npm run preview    # para probarla en http://localhost:4173
```

Qué genera `vite/dist/`:
- `index.html` (sin caché: `must-revalidate`) con precarga de las fuentes de títulos e interfaz.
- `assets/*.js|css|woff2` con hash en el nombre y caché inmutable de un año (`_headers` de Cloudflare Pages).
- `three-*.js` en un archivo aparte: cambia pocas veces, así que se queda en la caché entre versiones del juego.
- `sw.js`: precarga todo en la instalación, sirve desde la caché (abre al instante y sin conexión) y, cuando hay
  versión nueva, la deja esperando y el juego muestra «Hay una versión nueva · Actualizar».
- Iconos y `manifest.webmanifest` copiados de `web/public/`.

Cómo se junta el código: `vite.config.js` lee `herramientas/orden.txt` y concatena `juego/js/*.js` en el módulo
virtual `virtual:hoyo2000-juego` (con `import * as THREE from 'three'` delante). El HTML de un solo archivo
(`CONSTRUIR.bat` / `construir.py`) sigue funcionando con Three r160 desde el mismo código.

Para publicar (no se hace solo): en Cloudflare Pages, el directorio de salida pasaría a ser `vite/dist` y las
funciones de `web/functions/` se copian o se enlazan igual que ahora. Ver RESUMEN-NOCHE.md.

Pendiente: dividir editor, multijugador, tienda y ruleta en trozos que se carguen bajo demanda (ver PENDIENTES.md).
