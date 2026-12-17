# Resumen de la noche · rama `mejoras-noche`

Todo el trabajo está en la rama `mejoras-noche`, sacada de `main`: no se ha tocado `main` ni se ha fusionado nada. No he publicado nada ni he tocado servidores o bases de datos. El formato de guardado no cambia: los campos nuevos son opcionales y los guardados viejos cargan igual.

Documentos de seguimiento:
- **PROGRESO.md**: cada tarea con su estado.
- **DECISIONES.md**: 46 decisiones tomadas sin preguntar, con su motivo.
- **PENDIENTES.md**: lo que no se pudo hacer, el motivo y cómo hacerlo.
- **AUDITORIA-FINAL.md**: hallazgos de la auditoría por impacto.
- **docs/SISTEMA-DE-DISENO.md**, **docs/TELEMETRIA.md**, **docs/VALIDACION-RECORDS.md** y **docs/SERVIDOR-COMUNIDAD.md**: documentación nueva.

Cada tarea pasó por estas comprobaciones antes de su commit:
- construir y `node herramientas/comprobar.js`;
- `node herramientas/pruebas/determinismo.js`: carrera, diario, comunidad, robots y piloto automático, comparados bit a bit con la referencia de `main`;
- `node herramientas/pruebas/humo.js`: escritorio 1280×720 y móvil 390×844 sin errores de consola;
- desde la Parte B, lo mismo con la versión Vite.

---

## Qué se ha hecho, bloque a bloque

### Bloque 1 · Interfaz (13/13)
- Menú de 5 entradas:
  - botón principal Jugar, que lleva al siguiente hoyo pendiente;
  - tarjetas de Multijugador (con la pestaña Social), Reto diario y Crear;
  - regalo con contador que abre Recompensas, Ruleta y Misiones en pestañas;
  - Personalizar al tocar la bola o el avatar;
  - Ayuda y versión dentro de Ajustes;
  - aviso de Instalar tras el primer campo.
- Primer arranque directo al hoyo 1, sin modales, y como mucho un modal por sesión.
- Iconos SVG propios. Fuentes Lilita One y Nunito 700/800 en woff2, autoalojadas con preload.
- Leyenda de teclado solo con ratón.
- Diorama del siguiente hoyo en el menú.
- Carrusel de mundos.
- Barra inferior de pestañas en móvil y barra lateral en escritorio.
- HUD en píldora, con gestos táctiles y un único botón de cámara.
- Cámara vertical con el FOV horizontal fijo.
- Muros tramados entre la cámara y la bola.
- Paneles opacos al 92 % y View Transitions.
- Accesibilidad.
- Pantalla de resultado nueva.

### Bloque 2 · Rendimiento y arquitectura (9 de 11; 2 en parte o descartados)
- Un solo contexto WebGL: las miniaturas salen del renderer principal y se guardan en IndexedDB.
- Menú a 30 FPS y sin dibujar cuando no hace falta.
- `compileAsync` durante el vuelo de presentación.
- Vegetación con instancias.
- Calidad adaptativa por pasos.
- Pools de objetos: ninguna malla nueva durante la partida.
- Panel de depuración oculto (`?depurar=1`).
- **Parte B fusionada**: Vite 8 y Three 0.187, archivos con hash y caché inmutable, service worker con precaché y aviso de versión nueva.
- En parte: la carga bajo demanda (2.9) y el worker de los robots (2.4) necesitan sacar el estado compartido del IIFE. KTX2 (2.11) no tenía texturas que convertir.

### Bloque 3 · Gráficos, física y audio (14 tareas; 9 hechas, 5 en parte)
- **Física 3 detrás de `PHYS_VERSION`**: fase de deslizamiento, rebote por material con rozamiento tangencial y captura de Holmes con salida por el borde. `stepV1` queda intacto para el diario, la comunidad, el multijugador y los récords antiguos.
- Galones en las pendientes.
- Franjas de cortacésped.
- Copa con geometría real.
- Posprocesado en una pasada: MSAA, bloom solo en Neón y Espacio, ACES, gradación por mundo y hora, y viñeta.
- Partículas con pools.
- Vegetación que se mece.
- Hora del día por campo.
- Mapas de normales y rugosidad generados por código.
- Audio con rodadura física, PannerNode y reverb por bioma.
- En parte (descargas bloqueadas): las texturas CC0 y las muestras de audio son provisionales y se generan por código. Las tablas de par se recalcularon sin solver.

### Bloque 4 · Editor (6/6)
- Deshacer y rehacer, también con dos dedos.
- Diseño móvil con menú ⋯ y hoja inferior de 4 columnas.
- Rectángulo, línea, selección (copiar, pegar, girar, reflejar), pincel de altura y piezas prefabricadas.
- Par y tasa de éxito calculados con el robot.
- Trayectoria simulada mientras se edita.
- Errores marcados en la casilla.
- Comunidad v2: la parte de servidor está escrita y documentada, sin aplicar.

### Bloque 5 · Saltos de calidad (9/10)
1. Hoyo en uno cinematográfico, con previsión, cámara lenta a 0,25×, cámara a la copa y confeti.
2. Repeticiones exactas por tiro y fantasma del mejor tiempo en el diario.
3. AO horneada por hoyo.
4. Cielo físico según la hora y reflejo planar del agua en calidad alta.
5. Física 4 con trigonometría determinista propia en la carrera, más la validación de récords documentada.
6. Música adaptativa por capas, con remates al compás. Público y comentarista en torneos.
7. Sistema de diseño documentado y soporte de mando con vibración.
8. Telemetría de rendimiento, desactivada por defecto.
9. Kit modular de muros por código (recto, esquina, T y rampa) con biseles, AO en vértices e instancias.
10. **WebGPU no aplicado**: el entorno no tiene WebGPU para probarlo y hay 21 shaders GLSL que portar a TSL. El plan está en PENDIENTES.

### Fase final · Auditoría y segunda ronda
- **AUDITORIA-FINAL.md** recoge los hallazgos de 8 áreas.
- Arreglados en esta ronda:
  - **putter hecho por código, con retroceso según la fuerza, golpe y acompañamiento** (el hallazgo de más impacto en la sensación de golpeo);
  - emoji cambiados por iconos SVG en todas las pantallas;
  - avisos por encima de las ventanas;
  - textos de al menos 14 px y objetivos táctiles de 44 px;
  - la pista ya no tapa la leyenda de teclado, que se oculta sola tras 5 hoyos;
  - cáusticas del agua sin moiré a lo lejos;
  - más contraste en el HUD;
  - el aviso de PMREM, quitado.

---

## Medidas antes y después

Medidas con Chromium sin interfaz, que dibuja por software (SwiftShader). **Los FPS de esta tabla no representan un móvil ni un PC reales**: solo sirven para comparar entre sí. No he tenido un móvil de gama media donde medir.

| | Antes (`main`) | Después: HTML único | Después: versión Vite |
|---|---|---|---|
| Peso total | 1.356.984 B | 1.726.455 B | 1.430.844 B |
| JS + CSS de arranque comprimidos | — (todo en el HTML) | — | 406 KB gzip (juego 208 KB + Three 185 KB + CSS 13 KB) |
| Hoyo en escritorio: llamadas de dibujo / triángulos | 17 / 5,6 k | 62 / 34,7 k | 64 / 34,7 k |
| Hoyo en móvil: llamadas / triángulos | 37 / 7,7 k | 63 / 33,6 k | 69 / 35,5 k |
| Menú en escritorio: llamadas / triángulos | 6 / 4,1 k (bola) | 44 / 25,9 k (diorama) | 42 / 25,9 k |
| Dibujos por segundo en el menú | ≈ 55–60 (sin tope) | ≈ 12–32 (tope de 30, 0 si nada se mueve) | ≈ 11–30 |
| FPS en hoyo, SwiftShader (escritorio / móvil) | 6,3 / 14,0 | 5,2 / 13,4 | 4,8 / 15,5 |
| Errores de consola | 0 | 0 | 0 |
| Avisos de consola | r160 UMD, PMREM | r160 UMD | ninguno propio |

- Todo queda muy por debajo del presupuesto de 150 llamadas, 200.000 triángulos y una pasada de sombra.
- El aumento de llamadas y triángulos viene de lo añadido: kit de muros, decoración instanciada, copa real, putter y diorama.
- En hardware real, la calidad adaptativa baja primero los efectos, luego la sombra a 1024 y después la resolución si el fotograma pasa de 16,7 ms.
- Para medir en un móvil de verdad:
  - `?depurar=1` muestra FPS, p95 y GPU;
  - `?telemetria=1` guarda los percentiles en `localStorage` (`hoyo2000-telemetria`).

---

## Decisiones tomadas sin preguntar

Están todas en **DECISIONES.md**, una por línea y con su motivo. Las más importantes:

- Física nueva solo en la carrera (`PHYS_VERSION` 3 y luego 4). El diario, la comunidad, el multijugador y los récords siguen con la 1 para que los resultados no cambien.
- Posprocesado con una pasada propia en vez de la librería `postprocessing`, para tener un solo camino de render en el HTML único y en Vite. La AO horneada sustituye a N8AO porque no cuesta nada por fotograma.
- Audio y texturas generados por código mientras no haya muestras y texturas CC0 descargables. El código ya está preparado para cargar Opus/AAC y KTX2.
- Kit de muros activado por defecto (`?kit=0` vuelve a los muros anteriores).
- WebGPU no aplicado: sin forma de probarlo, el resultado habría sido peor que el actual.
- Comentarista con la voz del sistema; se puede apagar en Ajustes.
- Telemetría desactivada por defecto y sin destino (`TELEMETRIA_URL = null`).

## Pendiente y por qué

Detalle y recetas en **PENDIENTES.md** y **AUDITORIA-FINAL.md**:

| Pendiente | Por qué |
|---|---|
| Texturas PBR CC0 en KTX2 (3.1, 2.11) | La red de esta máquina bloquea ambientCG y Poly Haven |
| Muestras de audio grabadas en Opus/AAC (3.12, 3.14) | Freesound y Sonniss bloqueados |
| Solver para los pares con la física nueva (3.11) | El repositorio no incluye el solver que generó `HOLE_MIN` |
| Carga bajo demanda (2.9) y worker de robots (2.4) | Hay que sacar el estado compartido del IIFE a módulos: demasiado riesgo sin poder jugar cada pantalla a fondo |
| WebGPURenderer (5.10) | Sin WebGPU en el entorno y con 21 shaders GLSL por portar a TSL (2–3 días) |
| Comunidad v2 y validación de récords en el servidor | Prohibido tocar servidores en vivo: está escrito y documentado |
| Faldón de la isla en vez de muros hasta la base (auditoría V4) | Cambia la silueta de todos los mundos; mejor con arte nuevo |

---

## Pasos para revisar y publicar

1. **Bajar la rama y construir:**

   ```bash
   git fetch origin mejoras-noche
   ```

   ```bash
   git checkout mejoras-noche
   ```

   ```bash
   python3 herramientas/construir.py
   ```

   Después, abre `salida/hoyo2000.html` (o usa `PROBAR.bat`).

2. **Pasar las pruebas** (necesitan Node y Playwright):

   ```bash
   node herramientas/comprobar.js
   ```

   ```bash
   node herramientas/pruebas/determinismo.js
   ```

   ```bash
   node herramientas/pruebas/humo.js revision
   ```

   Deben responder «Todo bien.», «Determinismo: todo igual.» y «✔ Sin errores de consola». Las capturas quedan en `salida/capturas/`.

3. **Jugar a mano** en un PC y en un móvil real:
   - primer arranque (sin modales, directo al hoyo 1);
   - un campo entero de la carrera;
   - el reto diario y su fantasma;
   - el editor en el móvil (deshacer con dos dedos, hoja de piezas);
   - un hoyo de la comunidad;
   - el multijugador entre dos dispositivos;
   - el mando, si tienes uno.

   Para medir: `?depurar=1`.

4. **Versión Vite** (recomendada para publicar: Three actual, caché inmutable y sin avisos):

   ```bash
   cd vite && npm install && npm run build && npm run preview
   ```

   Probarla en http://localhost:4173.

   ```bash
   HOYO_DIR=vite/dist HOYO_PAG=index.html node herramientas/pruebas/humo.js vite
   ```

5. **Publicar** (lo haces tú, cuando quieras): abre un pull request de `mejoras-noche` a `main`, revísalo y fusiónalo. En Cloudflare Pages, el directorio de salida de producción pasa a ser `vite/dist`. Copia o enlaza `web/functions/` como hasta ahora; `vite/dist/_headers` ya trae la caché. Si prefieres no cambiar nada en Pages, `python3 herramientas/construir.py --web` sigue generando `web/public/` como antes.

6. **Antes de activar la parte de servidor**, sigue `docs/SERVIDOR-COMUNIDAD.md` y `docs/VALIDACION-RECORDS.md` en un entorno de pruebas (`wrangler deploy --env staging`).
