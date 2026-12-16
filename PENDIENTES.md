# Pendientes

Lo que no se ha podido hacer (o solo en parte), con el motivo.

## 2.4 · Planificador de los robots en un Web Worker
- **Estado:** no hecho en la Parte A.
- **Motivo:** el juego es un único IIFE concatenado en el que la física (`integrate`, `simulateShot`), el generador de rutas (`pathPoints`, `lineClear`) y los datos del hoyo comparten ámbito con el DOM y con Three.js. Un worker necesita esas funciones como código independiente; sacarlas sin módulos supone duplicar ~1.000 líneas o cargar el juego entero dentro del worker, con riesgo alto de romper el determinismo.
- **Cómo hacerlo:** con los módulos ES de la Parte B (`fisica.js` y `robots.js` sin dependencias del DOM) el worker es `new Worker(new URL('./robots-worker.js', import.meta.url), { type: 'module' })`, que recibe `{ hoyo, habilidad, desde, golpes, simTime, semilla }` y devuelve los golpes. `Math.random` del robot debe pasar a un generador con semilla para que el resultado sea idéntico en el hilo principal y en el worker.
- **Impacto hoy:** solo `botSkip` (saltar el turno de un robot) llama a `botPlay` en el hilo principal; se nota como una pausa de ~50–150 ms en móviles lentos.
