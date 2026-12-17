# Pendientes

Lo que no se ha podido hacer (o solo en parte), con el motivo.

## 2.4 · Planificador de los robots en un Web Worker
- **Estado:** no hecho en la Parte A.
- **Motivo:** el juego es un único IIFE concatenado en el que la física (`integrate`, `simulateShot`), el generador de rutas (`pathPoints`, `lineClear`) y los datos del hoyo comparten ámbito con el DOM y con Three.js. Un worker necesita esas funciones como código independiente; sacarlas sin módulos supone duplicar ~1.000 líneas o cargar el juego entero dentro del worker, con riesgo alto de romper el determinismo.
- **Cómo hacerlo:** con los módulos ES de la Parte B (`fisica.js` y `robots.js` sin dependencias del DOM) el worker es `new Worker(new URL('./robots-worker.js', import.meta.url), { type: 'module' })`, que recibe `{ hoyo, habilidad, desde, golpes, simTime, semilla }` y devuelve los golpes. `Math.random` del robot debe pasar a un generador con semilla para que el resultado sea idéntico en el hilo principal y en el worker.
- **Impacto hoy:** solo `botSkip` (saltar el turno de un robot) llama a `botPlay` en el hilo principal; se nota como una pausa de ~50–150 ms en móviles lentos.

## 2.9 · Carga bajo demanda (editor, multijugador, tienda, ruleta)
- **Estado:** hecho Vite + módulos ES + Three 0.187 + hash e inmutable; **sin** trozos bajo demanda.
- **Motivo:** los 30 archivos de `juego/js/` comparten un único ámbito (un IIFE): el editor, el multijugador, la tienda y la ruleta leen y escriben variables del núcleo (`state`, `mode`, `course`, `ball`, `save`, `renderer`…). Para cargarlos con `import()` hay que convertir ese estado compartido en un objeto exportado y cambiar cientos de referencias; hacerlo de noche sin poder jugar a fondo cada pantalla tenía demasiado riesgo.
- **Cómo hacerlo:** 1) sacar el estado a `nucleo/estado.js` (`export const E = { state, mode, course, … }`); 2) convertir `22-editor.js`, `21-multijugador.js`, `18-personalizar.js` y la ruleta de `16-menu.js` en módulos que importen `E`; 3) en los botones, `const { openEditor } = await import('./editor.js')`. Ahorro estimado: ~110 KB sin comprimir del arranque.

## 2.11 · Texturas KTX2 por mundo
- **Estado:** no hecho.
- **Motivo:** el juego no usa texturas de imagen: todas se dibujan por código en un lienzo (césped, piedra, madera…), así que no hay nada que convertir a KTX2. Las texturas PBR CC0 del bloque 3.1 (ambientCG, Poly Haven) no se pueden descargar desde esta máquina (dominios bloqueados por la red).
- **Cómo hacerlo:** descargar los 1K (albedo, normal, rugosidad) de los materiales elegidos, convertirlos con `toktx --t2 --encode uastc --genmipmap` (o `basisu`), dejarlos en `vite/public/texturas/<mundo>/` y cargarlos con `KTX2Loader` (`three/addons/loaders/KTX2Loader.js`, con el transcodificador de `three/examples/jsm/libs/basis/`) al entrar en cada mundo.

## 3.11 · Recalcular las tablas de la carrera con un solver
- **Estado:** `build-progression.js` vuelto a ejecutar (85 s). Las tablas salen idénticas a las de `00c-progresion-tablas.js` (solo cambia la fecha de la cabecera), así que no se ha tocado el archivo.
- **Motivo:** el repositorio no tiene el solver que generó `HOLE_MIN` (`--solver` es opcional y ningún `solver.js` existe). Sin él, las tablas salen del predictor, que no depende de la física, así que la física v3 no cambia nada.
- **Impacto:** con la física v3 el piloto automático gasta ~11 % más golpes (97 contra 87 en 20 hoyos); los pares siguen siendo los de la v1. Las estrellas usan el par, así que la carrera es algo más exigente.
- **Cómo hacerlo:** escribir `herramientas/progresion/solver.js` que exporte `solve(hoyo)` usando `simulateShot` con `pv: 3` (búsqueda en rejilla de ángulo × potencia, profundidad 3) y ejecutar `node herramientas/progresion/build-progression.js --gen herramientas/progresion/generator.js --solver herramientas/progresion/solver.js --out prog-out`; después copiar `prog-out/tables.js` a `juego/js/00c-progresion-tablas.js` y regenerar la referencia de determinismo de la carrera.

## 3.4 · Posprocesado con la librería postprocessing (pmndrs)
- **Estado:** hecho con una pasada propia (`juego/js/13d-posproceso.js`), no con la librería.
- **Motivo:** la versión principal es un único HTML sin empaquetador; meter `postprocessing` (≈250 KB) solo funcionaría en la versión Vite y habría dos caminos de render distintos. La pasada propia hace lo mismo en una sola pasada final: MSAA ×4 en el destino de coma flotante (en vez de SMAA), bloom con umbral 0,9 solo en Neón y Espacio (a ¼ de resolución), tono ACES, gradación por mundo y hora (saturación, contraste y tinte de sombras y luces: el efecto de una LUT sin textura 3D) y viñeta.
- **N8AO:** no se ha puesto. A media resolución sigue costando 2–4 ms en un móvil de gama media; la oclusión se hornea en el suelo al cargar el hoyo (bloque 5.3), que no cuesta nada por fotograma.
- **Cómo cambiarlo:** en la versión Vite, `npm i postprocessing n8ao`, y en `renderizarEscena()` sustituir el cuerpo por un `EffectComposer` con `RenderPass`, `N8AOPostPass` (halfRes: true) y un `EffectPass` con `SMAAEffect`, `BloomEffect({ luminanceThreshold: 0.9 })`, `VignetteEffect` y `LUT3DEffect` (una .cube por mundo).

## 3.1 · Texturas PBR CC0 a 1K en KTX2
- **Estado:** provisional. Desde esta máquina no se puede descargar de ambientCG ni de Poly Haven (la red las bloquea). En su lugar, `mapasPBR()` (`juego/js/07-graficos.js`) genera al cargar un mapa de normales (Sobel sobre la luminancia, repetible) y uno de rugosidad a partir de cada textura procedural (césped, piedra, madera, hielo y fino), solo en calidad alta.
- **Cómo terminarlo:** bajar a 1K (albedo, normal, rugosidad) `Grass004` o un fieltro (`Fabric` de ambientCG) para el césped, `PavingStones`/`Rock` para la piedra, `Wood` para la madera, `Ground` arena y `Metal` para el metal; convertir con `toktx --t2 --encode uastc --genmipmap`; dejarlos en `vite/public/texturas/<material>/` y cargarlos con `KTX2Loader` (solo en la versión Vite) sustituyendo `conPBR()`. Las texturas de color actuales se tiñen con el color del mundo por vértice: el albedo descargado debe ir en gris para seguir tiñéndose.

## 3.12 / 3.14 · Muestras grabadas (CC0 o Sonniss) en Opus con alternativa AAC
- **Estado:** provisional. `juego/js/06b-audio-v2.js` fabrica el banco por síntesis al arrancar el audio (putter 3 fuerzas × 2 tomas, bucles de rodadura de 2 s para césped, arena, hielo, madera y metal, choques de madera, piedra y metal, copa, agua, fuegos, giro, ventilador, chapoteo y un ambiente de 8 s por tipo de bioma). Lo imprescindible se hace en el primer toque (~60 ms en esta máquina) y el resto en tareas de 1 en 1.
- **Motivo:** freesound, Sonniss y similares no se pueden descargar desde aquí.
- **Cómo terminarlo:** grabar o elegir las muestras, exportarlas a Opus (`ffmpeg -i x.wav -c:a libopus -b:a 64k x.opus`) y a AAC (`-c:a aac -b:a 96k x.m4a`), dejarlas en `vite/public/sonido/` y, en `initV2`, sustituir cada `FABRICAS[k]()` por `await Snd.cargarMuestra('sonido/' + k)` (ya elige `.opus` o `.m4a` con `canPlayType`). Los nombres de las claves del banco son los de `FABRICAS`.

## 4.6 · Comunidad: parte de servidor
Escrita y documentada en `docs/SERVIDOR-COMUNIDAD.md`, sin aplicar (no se tocan servidores en vivo). Para activarla: aplicar la migración y los puntos nuevos en `servidor/src/index.js`, desplegar en pruebas y poner `COMUNIDAD_V2_SERVIDOR = true` en `juego/js/23b-comunidad-v2.js`. Hasta entonces la dificultad es estimada con el robot y los «me gusta» son locales.

## 5.10 · WebGPURenderer con alternativa WebGL 2
- **Estado:** no hecho (el juego sigue en WebGL 2). Solo se añade a la telemetría si el navegador tiene WebGPU (`webgpu`), para decidir con datos.
- **Motivo:** (1) el Chromium sin interfaz de este entorno no expone `navigator.gpu` (ni con `--enable-unsafe-webgpu`), así que no se puede ver ni medir nada con WebGPU; (2) `WebGPURenderer` solo entiende materiales de nodos (TSL): no ejecuta `onBeforeCompile` ni `ShaderMaterial` en GLSL, y el juego depende de 12 parches GLSL (agua y reflejo, franjas del césped, balanceo de la vegetación, tramado de muros, AO horneada, kit de muros, cielo físico) y de 9 `ShaderMaterial`; (3) la librería `postprocessing` (SMAA, N8AO, bloom, LUT) es solo WebGL. Cambiar de renderer sin portar todo eso dejaría los muros del kit en sitios equivocados, el agua plana y sin posprocesado: peor que ahora.
- **Cómo hacerlo (en la versión Vite):** 1) `import * as THREE from 'three/webgpu'` en un módulo aparte cargado con `import()` solo si `await navigator.gpu?.requestAdapter()` responde (si no, el WebGL 2 de ahora); 2) portar cada parche a TSL: kit (`positionNode = mix(iMin, iMax, aAncla) + aOff` con `instancedBufferAttribute`), tramado (`alphaTest` con `bayer` en `outputNode`), AO (`aoNode` con la textura en mundo), franjas y balanceo (`colorNode`/`positionNode`), agua (`MeshStandardNodeMaterial` + `reflector()` de TSL), cielo (`SkyMesh` de `three/addons/objects/SkyMesh.js`); 3) posprocesado con `PostProcessing` de TSL (`smaa`, `ao`, `bloom`, `lut3D`); 4) sombras: `renderer.shadowMap` sigue igual; 5) validar con capturas lado a lado WebGL/WebGPU en Chrome 121+ y Safari 26.
- **Estimación:** 2–3 días de trabajo con un navegador con WebGPU real.
