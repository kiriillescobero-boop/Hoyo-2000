# Progreso de la noche (rama `mejoras-noche`)

Leyenda: `[x]` hecho · `[~]` hecho en parte (ver PENDIENTES.md) · `[ ]` por hacer · `[-]` descartado (ver PENDIENTES.md)

Cada tarea terminada se comprueba con:
- `python3 herramientas/construir.py` y `node herramientas/comprobar.js`
- `node herramientas/pruebas/determinismo.js` (física, robots, diario y comunidad idénticos a la referencia)
- `node herramientas/pruebas/humo.js <etiqueta>` (escritorio 1280×720 y móvil 390×844 sin errores de consola)

## 0 · Preparación
- [x] Rama `mejoras-noche` desde `main`
- [x] Banco de pruebas: `herramientas/pruebas/` (determinismo, humo, servidor estático, hoyos de comunidad de ejemplo)
- [x] Medidas de partida (`salida/medidas-antes.json`, resumidas en RESUMEN-NOCHE.md)

## Bloque 1 · Interfaz y experiencia de usuario
- [x] 1.1 Menú con 5 entradas (Jugar, tarjetas Multijugador/Reto diario/Crear, regalo con contador, Personalizar al tocar la bola/avatar, Ayuda y versión en Ajustes, Instalar tras el primer campo)
- [x] 1.2 Primer arranque sin modales; como mucho un modal por sesión y siempre tras un hoyo
- [x] 1.3 Iconos SVG propios en vez de emoji; fuentes autoalojadas woff2 (Lilita One + Nunito 700/800)
- [x] 1.4 Etiquetas de teclado solo con ratón (hover: hover, pointer: fine)
- [x] 1.5 Diorama del siguiente hoyo en el menú con cámara orbitando
- [x] 1.6 Selector de mundo como carrusel de tarjetas (miniatura, estrellas, candado)
- [x] 1.7 Móvil vertical: barra inferior de pestañas; escritorio: barra lateral; @container, clamp(), safe-area
- [x] 1.8 HUD: píldora «Hoyo · Par · Golpes», pausa arriba a la derecha, cronómetro solo donde se usa; pellizco, órbita con dos dedos y un botón de cámara
- [x] 1.9 Cámara en vertical: FOV horizontal fijo, vFov entre 50° y 75°, más inclinación
- [x] 1.10 Muros entre cámara y bola con tramado (un rayo por fotograma)
- [x] 1.11 Paneles opacos al 92 % sin backdrop-filter; View Transitions
- [x] 1.12 Accesibilidad: aria-label, :focus-visible, prefers-reduced-motion, puntería apta para daltonismo, texto ≥ 14 px
- [x] 1.13 Pantalla de resultado: estrellas una a una con sonido, golpes contra par, mejor marca y «Siguiente hoyo»

## Bloque 2 · Rendimiento y arquitectura
Parte A
- [x] 2.1 Un solo contexto WebGL: miniaturas con el renderer principal en WebGLRenderTarget, por lotes, en IndexedDB
- [x] 2.2 Menú a 30 FPS y sin dibujar si no hay animación o la pestaña está oculta
- [x] 2.3 compileAsync durante el vuelo de presentación
- [-] 2.4 Planificador de los robots en un Web Worker
- [x] 2.5 Vegetación con InstancedMesh por tipo
- [x] 2.6 Escalado de calidad por pasos (efectos → sombra 1024 → resolución)
- [x] 2.7 Pools de partículas, espuma y vectores; ningún `new THREE.Mesh` en partida
- [x] 2.8 Panel de depuración oculto (stats + renderer.info)
Parte B (rama `mejoras-noche-vite`)
- [~] 2.9 Vite + módulos ES + Three actual, carga bajo demanda, hash e inmutable
- [x] 2.10 Service worker con precaché generada y aviso de versión nueva
- [-] 2.11 Texturas KTX2 por mundo

## Bloque 3 · Gráficos, física y audio
- [~] 3.1 Texturas PBR (albedo, normal, rugosidad) por material — mapas de normales y rugosidad generados por código (CC0 + KTX2 bloqueados → PENDIENTES)
- [x] 3.2 Franjas de cortacésped según la vista
- [x] 3.3 Hoyo con geometría real (recorte, cilindro metálico, anillo blanco, fondo oscuro)
- [~] 3.4 Posprocesado en una pasada (SMAA, AO, bloom selectivo, viñeta, LUT por bioma) — pasada propia: MSAA en vez de SMAA, bloom solo Neón/Espacio, gradación por mundo y hora, viñeta; AO horneada (5.3) en vez de N8AO
- [x] 3.5 Partículas con pools de InstancedMesh (briznas, polvo, agua, esquirlas, confeti, fuegos)
- [x] 3.6 Vegetación que se mece en el vertex shader; hora del día por campo
- [x] 3.7 PHYS_VERSION 3: fase de deslizamiento
- [x] 3.8 PHYS 3: rebote por material y fricción tangencial
- [x] 3.9 PHYS 3: captura en el hoyo (Holmes 1991) con giro por el borde
- [x] 3.10 Galones que se desplazan en las pendientes
- [~] 3.11 Recalcular tablas de la carrera con build-progression.js (rehechas con el predictor: idénticas; sin solver → PENDIENTES)
- [~] 3.12 Muestras de audio (putter, rodadura, choques, copa, agua, ambiente) — banco sintetizado al arrancar (descargas bloqueadas → PENDIENTES)
- [x] 3.13 Rodadura con fundido, playbackRate, ganancia y paso bajo según velocidad
- [~] 3.14 PannerNode en molinos/cascadas/ventiladores, reverb por bioma, Opus/AAC — Panner y reverb hechos; Opus/AAC preparado (sin archivos)

## Bloque 4 · Editor de hoyos
- [x] 4.1 Deshacer / rehacer (Ctrl+Z / Ctrl+Y, dos dedos)
- [x] 4.2 Diseño móvil: barra superior con menú ⋯, paleta en hoja inferior de 4 columnas, tablero a pantalla completa, mantener para borrar, instrucciones táctiles/ratón
- [x] 4.3 Rectángulo, línea, selección (copiar, pegar, girar, reflejar), pincel de altura y prefabricados
- [x] 4.4 Par automático y tasa de éxito con el robot; trayectoria simulada mientras se edita
- [x] 4.5 Errores marcados en la casilla con contorno rojo
- [x] 4.6 Comunidad: dificultad real, me gusta, destacados, remezclar, colecciones (servidor solo documentado)

## Bloque 5 · Saltos de calidad
Plan en entregas (una entrega = un commit probado; WebGPU al final):
1. Cinemática del hoyo en uno (13e-cinematica.js): previsión con la misma física, cámara lenta, cámara a la copa, barras.
2. Repeticiones y fantasmas: registro (ángulo, potencia, instante) por tiro; reproducción determinista; fantasma del mejor del diario.
3. AO horneada por nivel: profundidad ortográfica desde arriba + SSAO una vez → aoMap del suelo.
4. Cielo físico (Sky de three/examples, copiado al proyecto) por hora + Reflector solo en agua y calidad alta.
5. Trigonometría propia en stepV3 (sin/cos/hypot deterministas) + validación de récords documentada.
6. Música adaptativa (3 capas por bioma, remates al compás) y público/comentarista en torneos.
7. Docs del sistema de diseño + mando (Gamepad API con vibración).
8. Telemetría de rendimiento opcional y documentada.
9. Kit modular de muros por código (recto, esquina, T, rampa) con biseles y AO en vértices, instanciado.
10. WebGPURenderer con alternativa WebGL 2 (la Parte B está fusionada).
- [x] 5.1 Hoyo en uno cinematográfico
- [x] 5.2 Repeticiones y fantasmas (fantasma del mejor tiempo en el diario)
- [x] 5.3 AO horneada por nivel
- [x] 5.4 Cielo físico (Sky) y reflejo planar del agua en calidad alta
- [x] 5.5 Determinismo entre navegadores (trigonometría propia en la física nueva); validación de récords documentada
- [x] 5.6 Música adaptativa por capas; público y comentarista en torneos
- [x] 5.7 Sistema de diseño documentado; mando (Gamepad API)
- [x] 5.8 Telemetría de rendimiento (desactivada por defecto)
- [x] 5.9 Kit modular de arte por código con instancias
- [-] 5.10 WebGPURenderer (solo si la Parte B se fusionó)

## Fase final
- [x] F.1 Auditoría jugando en escritorio y móvil
- [x] F.2 AUDITORIA-FINAL.md
- [~] F.3 Arreglos de la auditoría (hechos los de código; quedan los que necesitan recursos externos o cambian hoyos publicados, ver AUDITORIA-FINAL.md)
- [x] F.4 RESUMEN-NOCHE.md y push final
