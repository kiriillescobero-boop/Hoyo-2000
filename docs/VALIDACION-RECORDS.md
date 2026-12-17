# Validación de récords en el servidor (bloque 5.5, solo documentada)

> **Estado: NO aplicada.** Este documento describe cómo el servidor podría comprobar los récords. No se ha tocado
> ningún servidor ni base de datos en vivo.

## Por qué ahora es posible

Desde la física 4 (`PHYS_VERSION = 4`, carrera) el paso de física no usa `Math.sin`, `Math.cos`, `Math.hypot` ni
`Math.atan2`, cuyo resultado puede variar en el último bit entre motores (V8, SpiderMonkey, JavaScriptCore) y entre
procesadores. Usa `MT_DET` (`juego/js/11-fisica.js`): seno y coseno con reducción a [−π, π] y serie de Taylor
hasta el grado 19–20, arco tangente con dos medios ángulos y serie, e hipotenusa con `Math.sqrt`. Solo emplea
`+ − × ÷`, `Math.round`, `Math.floor` y `Math.sqrt`, que IEEE 754 y ECMAScript obligan a redondear de forma exacta.
Error máximo medido frente a `Math.*`: 7·10⁻¹⁵ en seno y coseno, 9·10⁻¹⁶ en `atan2`.

- La física 1 (reto diario, comunidad, multijugador, robots) y la 3 siguen con `MT_NAT` = funciones del navegador,
  bit a bit igual que antes. `stepV1` no ha cambiado.
- Cada récord guarda `pv` (`save.holes[n].pv`) y cada repetición guarda `pv` y los tiros (`13f-repeticiones.js`).

## Qué envía el cliente

```json
{ "hoyo": 47, "pv": 4, "golpes": 3, "tiempo": 21.4,
  "tiros": [ { "a": 1.234, "p": 0.71, "t": 3.125, "dx": 0, "dz": 0, "x": 2.5, "y": 0.06, "z": 1.5 } ] }
```

`a` ángulo, `p` potencia 0–1, `t` instante de simulación del golpe (múltiplo de 1/120 s), `x,y,z` posición de la bola
al golpear (solo para comprobar; el servidor la recalcula).

## Qué hace el servidor

1. Rechaza `pv < 4` para la tabla verificada (los récords antiguos se muestran como «sin verificar», no se borran).
2. Regenera el hoyo con la semilla (`careerHole(n)`) y fija `course.pv = 4`.
3. Para cada tiro: coloca la bola donde terminó el anterior (o en la salida), comprueba que `|x,y,z − calculada| < 1e-9`,
   aplica `vx = sin(a)·v`, `vz = cos(a)·v` con `v = MIN_SPEED + p·(MAX_SPEED − MIN_SPEED)` (con `MT_DET`), fija
   `ball.tBase = t` y simula a paso fijo 1/120 s hasta que la bola se pare, caiga al agua o entre.
4. Acepta si el último tiro termina dentro y el número de tiros coincide con `golpes`.
5. Límite: 40 tiros y 120 s de simulación por hoyo; como mucho 1 validación por segundo y jugador.

El código de física se puede cargar en Node con el mismo archivo concatenado (`salida/hoyo2000.html` → extraer el
`<script>`, o el módulo `fisica` del build de Vite) y un `document`/`THREE` mínimos, igual que hace
`herramientas/pruebas/determinismo.js` con Chromium.

## Comprobaciones hechas

- `node herramientas/pruebas/determinismo.js`: claves `carrera_v3` (sin cambios) y `carrera_v4` (nueva referencia).
- Repeticiones de carrera (física 4) reproducen la partida con diferencia < 1e-6 (`/tmp/.../rep.js`).

## Pendiente para aplicarla

- Ejecutar el mismo paso en Node, Firefox y Safari y comparar los hashes de `carrera_v4` (aquí solo hay Chromium).
- Endpoint `POST /api/records/validar` en el servidor de comunidad (ver `docs/SERVIDOR-COMUNIDAD.md`).
