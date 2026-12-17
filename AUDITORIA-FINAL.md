# Auditoría final · Hoyo 2000 (rama `mejoras-noche`)

Revisión del juego tal como queda tras los bloques 1–5, jugando en Chromium sin interfaz en escritorio (1280×720) y en móvil (390×844, táctil). He recorrido el menú, la carrera (hoyos 1, 7, 28, 300, 560, 1520, 2296 y 2350), el reto diario, el editor, la comunidad, las misiones, la pausa, la tienda y el torneo, con capturas de cada pantalla y medidas de `renderer.info`.

**Límite de la prueba:** el navegador sin interfaz dibuja por software (SwiftShader), así que los FPS medidos aquí (5–13) no dicen nada del rendimiento real. Las llamadas de dibujo, los triángulos y el peso sí son fiables.

Leyenda de estado: **✔ arreglado** en esta ronda · **◐ en parte** · **✘ pendiente** (con el motivo).

Orden: de mayor a menor impacto en lo que nota el jugador.

---

## 1 · Realismo visual e iluminación

| # | Impacto | Qué es | Dónde | Cómo arreglarlo | Estado |
|---|---|---|---|---|---|
| V1 | Alto | **No había palo.** La bola salía disparada sola: el golpe no tenía causa visible y se sentía de juguete. | `12-golpes-y-eventos.js` (`shoot`) | Putter hecho por código (cabeza biselada con línea de puntería, cuello, vara y puño) que se coloca detrás de la bola, retrocede con la fuerza y hace el golpe y el acompañamiento. Solo visual: no toca la física. | ✔ `13g-palo.js` |
| V2 | Alto | **Texturas procedurales** en vez de PBR fotográficas. De cerca el césped y la piedra se ven planos aunque tengan mapas de normales y rugosidad generados. | `07-graficos.js` (`mapasPBR`, `conPBR`) | Bajar los 1K CC0 de ambientCG o Poly Haven, convertirlos a KTX2 y cargarlos en la versión Vite (receta en PENDIENTES 3.1/2.11). | ✘ red bloqueada |
| V3 | Medio | Las cáusticas del agua se volvían un moiré de líneas finas a lo lejos. | `07-graficos.js` (`makeWaterMat`) | Ancho mínimo de línea con `fwidth` (con la energía compensada) y desvanecimiento entre 14 y 55 m. | ✔ |
| V4 | Medio | **Los muros bajan hasta la base de la isla** como zócalos altos: desde lejos el campo parece una caja maciza. | `10-estado-de-juego.js` (bloque de muros) y `09d-kit-muros.js` | Cortar los muros a 15–20 cm bajo el suelo y añadir un faldón de tierra o roca con su propio material para la isla. | ✘ cambia la silueta de todos los mundos; mejor con el artista |
| V5 | Medio | Aviso de PMREM (`sigmaRadians … too large`) al regenerar el entorno. | `09-decoracion.js:132` | Bajar el sigma de 0,05 a 0,04. | ✔ |
| V6 | Bajo | La cabeza del putter puede atravesar un muro si la bola está pegada a él y el retroceso es largo. | `13g-palo.js` | Recortar el retroceso con un rayo contra `ocluyentes` (solo cuando cambia la dirección o la bola). | ✔ |
| V7 | Bajo | Sin modelos de personaje ni público visible en el torneo (el público solo suena). | `06c-musica.js` | Gradas instanciadas con siluetas (InstancedMesh + balanceo en el vertex shader) en el hoyo del torneo. | ✘ |

## 2 · Física y sensación de golpeo

| # | Impacto | Qué es | Dónde | Cómo arreglarlo | Estado |
|---|---|---|---|---|---|
| F1 | Alto | Golpe sin anticipación (ver V1): ahora el palo retrocede con la fuerza y la animación del golpe coincide con el sonido, la vibración y las briznas. | `13g-palo.js` | — | ✔ |
| F2 | Medio | **Los pares vienen del predictor, no de un solver** con la física 3/4. El piloto gasta ~11 % más golpes con la física nueva: la carrera es algo más dura de lo previsto. | `00c-progresion-tablas.js`, `herramientas/progresion/` | Escribir `solver.js` (rejilla ángulo × potencia con `simulateShot`, `pv: 4`) y regenerar las tablas (PENDIENTES 3.11). | ✘ falta el solver original |
| F3 | Bajo | La física 4 (trigonometría propia) solo está en la carrera; diario, comunidad y multijugador siguen con la 1 para no invalidar récords. | `11-fisica.js` (`integrate`) | Pasar el diario a `pv: 4` en un día nuevo (la versión va guardada en cada reto) y validar en servidor (`docs/VALIDACION-RECORDS.md`). | ◐ preparado |

## 3 · Interfaz y experiencia de usuario

| # | Impacto | Qué es | Dónde | Cómo arreglarlo | Estado |
|---|---|---|---|---|---|
| U1 | Alto | **Quedaban emoji** en pantallas secundarias (misiones, tienda, torneo, editor, comunidad, avisos): rompían el estilo de iconos SVG. | Textos de 16–24 | `iconizarEmoji()` con un `MutationObserver` cambia cada emoji por el icono SVG equivalente al aparecer. | ✔ `16b-interfaz-v2.js` |
| U2 | Alto | Los avisos (toast) salían **debajo** de las ventanas abiertas. | `interfaz-v2.css` | `z-index` del aviso por encima de la ventana, y bajado bajo la cabecera cuando hay una abierta. | ✔ |
| U3 | Medio | La pista de la carrera tapaba la leyenda de teclado en escritorio. | `interfaz-v2.css` (`#hint`) | Pista por encima de la leyenda; la leyenda se oculta sola tras 5 hoyos (`body.veterano`). | ✔ |
| U4 | Medio | El subtítulo del HUD (campo, mundo) se perdía sobre fondos claros (arena, nieve, cielo). | `.hudsub` | Color más claro y sombra de texto más fuerte. | ✔ |
| U5 | Medio | El % de potencia se solapaba con la barra en algunas fuerzas. | `#powerPct` | Trazo alrededor del texto. | ✔ |
| U6 | Medio | La X de cerrar tapaba la última pestaña de algunas ventanas. | `.modal .closeX`, `.mtabs2` | Margen a la derecha de las pestañas cuando hay X. | ✔ |
| U7 | Bajo | El comentarista del torneo usa la voz del sistema (`speechSynthesis`): suena distinta en cada dispositivo y en algunos no hay voz en español. | `06c-musica.js` (`comentar`) | Grabar 20–30 frases y cargarlas como muestras (mismo sistema que PENDIENTES 3.12). Se puede apagar en Ajustes. | ✘ |

## 4 · Diseño de niveles y progresión

| # | Impacto | Qué es | Dónde | Cómo arreglarlo | Estado |
|---|---|---|---|---|---|
| N1 | Medio | Pares sin recalcular con la física nueva (ver F2). | — | — | ✘ |
| N2 | Bajo | Los hoyos generados repiten mucho la silueta «pasillo con giros» en los primeros mundos. | `08-generador*.js` | Añadir plantillas (isla central, doble ruta, embudo) al generador **con una semilla nueva por versión**, para no cambiar los 2.700 hoyos actuales. | ✘ cambiaría hoyos publicados |

## 5 · Audio

| # | Impacto | Qué es | Dónde | Cómo arreglarlo | Estado |
|---|---|---|---|---|---|
| A1 | Alto | **Todo el audio es sintetizado** (putter, rodadura, choques, ambientes, música). Funciona y reacciona bien, pero no suena «grabado». | `06b-audio-v2.js`, `06c-musica.js` | Muestras CC0/Sonniss en Opus + AAC con `Snd.cargarMuestra` (ya preparado, PENDIENTES 3.12). Para la música, 3 pistas por bioma compuestas a 90–120 BPM que sustituyan a las capas. | ✘ descargas bloqueadas |
| A2 | Bajo | El comentarista depende del TTS del sistema (ver U7). | — | — | ✘ |

## 6 · Rendimiento

Medidas (Chromium sin interfaz; FPS no representativos):

| Medida | Antes (main) | Ahora (un solo archivo) | Ahora (Vite) |
|---|---|---|---|
| Peso de la página | 1.356.984 B | 1.725.824 B | 1.430.537 B en total (JS de arranque ≈ 390 KB gzip) |
| Hoyo, escritorio | 17 llamadas · 5,6 k triángulos | 73 · 36,2 k | 64 · 34,7 k |
| Hoyo, móvil | 37 · 7,7 k | 62 · 33,6 k | 60 · 34,0 k |
| Menú, escritorio | 6 · 4,1 k | 44 · 25,9 k (diorama) | 42 · 25,9 k |

Todo sigue muy por debajo del presupuesto (150 llamadas, 200 k triángulos).

| # | Impacto | Qué es | Dónde | Cómo arreglarlo | Estado |
|---|---|---|---|---|---|
| R1 | Medio | **La versión de un solo archivo usa el `three.min.js` r160 UMD**, que la consola marca como obsoleto, y pesa ~300 KB más que la Vite. | `herramientas/construir.py` | Publicar la versión Vite (`vite/dist`); el HTML único solo como respaldo sin conexión. | ◐ las dos funcionan |
| R2 | Medio | Sin carga bajo demanda: editor, multijugador, tienda y ruleta van en el arranque (~110 KB). | PENDIENTES 2.9 | Sacar el estado compartido a un módulo y `import()` por pantalla. | ✘ |
| R3 | Bajo | El planificador de robots sigue en el hilo principal (pausa de 50–150 ms al saltar el turno de un robot). | PENDIENTES 2.4 | Worker con los módulos de la versión Vite. | ✘ |
| R4 | Bajo | Aviso «GPU stall due to ReadPixels» una vez en la primera carga (miniaturas en caché vacía). | `16-menu.js` (miniaturas) | Pasa solo la primera vez; luego salen de IndexedDB. Se podría aplazar el primer lote a `requestIdleCallback`. | ◐ |
| R5 | Bajo | El putter añade ~5 llamadas de dibujo por pasada de sombra. | `13g-palo.js` | Si hace falta, fundir las piezas en una geometría (`mergeGeometries`). | ✘ dentro del presupuesto |

## 7 · Accesibilidad

| # | Impacto | Qué es | Dónde | Cómo arreglarlo | Estado |
|---|---|---|---|---|---|
| X1 | Alto | Textos de 12–13 px en precios, insignias, barra de misiones y subtítulos. | `interfaz-v2.css` | Mínimo 14 px en todo. | ✔ |
| X2 | Medio | Objetivos táctiles de 32–40 px (editar nombre, flechas del campo, X de cerrar, botones de fila). | `interfaz-v2.css` | Mínimo 44×44 px. | ✔ (en móvil algunas ventanas escaladas miden 40–42 px reales) |
| X3 | Medio | Emoji leídos por los lectores de pantalla con su nombre en inglés. | — | Iconos SVG con `aria-hidden` (ver U1). | ✔ |
| X4 | Bajo | Mando: navegación por foco espacial y vibración; falta un indicador de qué botón hace qué en las ventanas. | `14b-mando.js` | Leyenda de botones (A, B) en el pie de las ventanas cuando `body.mando`. | ✘ |

## 8 · Errores y bugs

| # | Impacto | Qué es | Dónde | Cómo arreglarlo | Estado |
|---|---|---|---|---|---|
| B1 | Medio | Rayos de los muros con rampa: la caja envolvente del tramo entero hacía que la pared se fundiera sin estar delante. | `09d-kit-muros.js` | Rampas troceadas cada 25 cm en el rayo. | ✔ (durante 5.9) |
| B2 | Bajo | Avisos de consola que quedan: `KHR_parallel_shader_compile` (solo el navegador de pruebas) y el aviso de r160 UMD en el HTML único (ver R1). | — | — | ◐ |

Sin errores de consola en escritorio ni en móvil en ninguna de las dos versiones; determinismo idéntico a la referencia (carrera, diario, comunidad, robots, piloto, física 3 y 4).

---

## Qué falta para «calidad comercial», en orden

1. **Sonido grabado** (A1): es lo que más delata que es un prototipo.
2. **Texturas fotográficas PBR** (V2) y **faldón de la isla** (V4).
3. **Pares recalculados con un solver** (F2) antes de publicar la física 4 a todos.
4. **Publicar la versión Vite** con carga bajo demanda (R1, R2).
5. Gráficos secundarios: público visible en torneos (V7) y más variedad de plantillas de hoyo con versión nueva del generador (N2).
