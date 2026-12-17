# Decisiones tomadas sin preguntar

Una línea por decisión, con el motivo.

- Banco de pruebas en `herramientas/pruebas/` con Playwright y SwiftShader: es lo único que hay sin GPU en la máquina de trabajo; los FPS medidos solo sirven para comparar antes/después.
- La referencia de determinismo congela `simTime` (2,5 s) y `Math.random` para los robots: en el juego los robots dependen del reloj y del azar, así que sin congelarlos ninguna comparación sería posible.
- Los hoyos de comunidad de la prueba son 4 hoyos de ejemplo hechos a mano con todas las piezas del editor (`hoyos-comunidad.json`), porque el servidor real no se toca.
- Fuentes incrustadas en base64 dentro de `00-fuentes.css` (no `<link rel=preload>`): el juego se distribuye como un único HTML y el cortafuegos del colegio solo deja el propio dominio; `font-display: swap` y subconjunto latino sí se mantienen.
- Iconos: Phosphor «fill» (MIT) convertidos a un mapa de rutas SVG en `01b-iconos.js`, generado por `herramientas/generar-recursos.js`; se suben los generados para que el .bat de Windows no necesite Node.
- Cronómetro visible solo en reto diario y en línea (los modos que lo puntúan); en carrera no aporta y distrae.
- El aviso de regalos y el cofre de estrellas se muestran como filas dentro de la pantalla de resultado, no como ventanas: así se cumple «como mucho un modal por sesión y siempre tras un hoyo» sin perder la información.
- Miniaturas del carrusel de mundos en canvas 2D (paleta del mundo) en vez de render 3D: cuestan ~0 ms y no crean otro contexto WebGL; el bloque 2.1 se ocupa de las miniaturas 3D de hoyos.
- Colores de potencia azul → amarillo → naranja (en vez de verde → rojo): cambian en luminosidad y en el eje azul-amarillo, legibles con los tres tipos de daltonismo.
- Personalizar abre la tienda existente; Perfil abre una ventana nueva con nivel, estrellas, récords y nombre, para que la barra de 5 pestañas tenga destino propio en cada botón.
- Panel de depuración propio (28-depuracion.js) en lugar de stats-gl: stats-gl es un módulo ES de npm y el juego, de un solo archivo y sin dominios externos, no puede cargarlo; el panel mide lo mismo (FPS, p95, GPU con EXT_disjoint_timer_query_webgl2, renderer.info).
- Vite: el código sigue en `juego/js/` y se junta en un módulo virtual desde `orden.txt`, en vez de reescribirlo en módulos; así el HTML de un solo archivo (para el cortafuegos del colegio) y la versión web salen del mismo código y no se duplica nada.
- Three 0.187 solo en la versión de Vite; el HTML de un solo archivo sigue con r160 (el código funciona con las dos: se comprobó el determinismo con ambas).
- Service worker «caché primero» con aviso de versión nueva (la nueva espera hasta que el jugador pulsa «Actualizar» o vuelve a abrir el juego), para no cambiar el código a mitad de partida.
- Fusionada `mejoras-noche-vite` en `mejoras-noche`: determinismo idéntico, sin errores de consola, 13 % menos peso sin comprimir y Three en caché aparte.
- Física 3 solo en la carrera: `loadHole` hace una copia del hoyo con `pv: 3`; `careerHole()` sigue devolviendo la física 1 porque el multijugador, los robots de las partidas y las herramientas lo usan con la física de siempre.
- Récords: se añade `pv` a `save.holes[n]` cuando se mejora una marca (sin `pv` = física 1). No hace falta migración: el campo es nuevo y opcional, y las marcas antiguas siguen valiendo.
- Captura de Holmes con v_c = 3 casillas/s: es la velocidad que ya entraba de frente con la física 1 (medido), para no cambiar la dificultad de los putts rectos; los golpes descentrados entran mejor que antes a poca velocidad y salen con desvío si van rápidos.
- Deslizamiento con μ = 0,25 (y nunca por debajo de 1,1× la rodadura de la superficie, para que en arena o barro no recorra más que antes); la rodadura se recalcula para que la distancia total en llano sea la misma (comprobado: idéntica en llano).
- Rebote de muros por material del mundo (madera 0,65, piedra 0,55, metal/neón 0,82, hielo 0,7). Con piedra el piloto automático necesita ~11 % más golpes (87 → 97 en 20 hoyos de muestra): es el cambio de sensación pedido; los pares no se tocan porque las tablas se hicieron con el predictor geométrico (ver PENDIENTES 3.11).
- `?fisica=1` en la dirección juega la carrera con la física 1, para comparar.
- 3.3: el hoyo de verdad solo se recorta si la casilla de la copa es llana y la copa cabe entera en ella; si no, se mantiene la calcomanía (no cambia la física). La bola cae al fondo a tamaño real en vez de encogerse.
- 3.5: las partículas usan su propio generador de azar (xorshift) y no Math.random, para no alterar la secuencia de los robots; las esquirlas se enganchan a Snd.wall en vez de tocar la física; con calidad reducida (paso ≥1) se quitan briznas, polvo y esquirlas, y el confeti y los fuegos se reducen con prefers-reduced-motion.
- 3.2: las franjas van a lo largo de cada segmento y alternan con la posición lateral (como un cortacésped real); los hoyos sin dirección de segmento (editor, comunidad) conservan el damero.
- 3.6: la hora del día va por campo de 9 hoyos en ciclo mañana → mediodía → tarde → atardecer (solo carrera y su diorama); los mundos de noche (estrellas) y los demás modos mantienen la luz de siempre. Las sombras de la vegetación no se mecen (el material de profundidad no lleva el balanceo): es sutil y ahorra un shader.
- 3.4: posprocesado propio en una pasada final en vez de la librería postprocessing (el juego es un HTML sin empaquetador); MSAA ×4 sustituye a SMAA, la gradación por mundo sustituye a las LUT .cube, y la AO se hornea (5.3) en vez de N8AO por coste en móvil. Solo en calidad alta y con el escalador automático en el paso 0.
- 3.12–3.14: sin poder descargar muestras, el banco se sintetiza (síntesis modal y ruido filtrado) y se usa como muestras; el ambiente y la reverb van por tipo de bioma (mar, campo, bosque, viento, hielo, ciudad, volcán, pantano, cueva, neón, espacio), los emisores con posición se limitan a 8 por hoyo (uno por zona de 4×4 casillas) y el audio se suspende con la pestaña oculta.
