# Telemetría de rendimiento (bloque 5.8)

**Desactivada por defecto.** Se enciende solo si el jugador marca *Ajustes → Compartir datos de rendimiento
(anónimos)* (`save.set.telemetria = true`) o, para pruebas, con `?telemetria=1` en la dirección.
Código: `juego/js/28b-telemetria.js`.

## Qué se mide

Solo mientras se juega un hoyo (`state === 'play'`) y con la pestaña visible. Un informe cada 60 s de juego y otro
al esconder o cerrar la pestaña.

| Campo | Ejemplo | Significado |
|---|---|---|
| `v` | 1 | Versión del formato |
| `sesion` | `qw28ll1lpr3vm` | Número al azar por sesión (no se guarda, no identifica el dispositivo) |
| `motivo` | `60s` / `oculta` | Por qué se generó |
| `fecha` | `2026-12-17T01:30` | Al minuto, UTC |
| `version` | `Hoyo 2000 · versión 7…` | Versión del juego |
| `fotogramas` | 3480 | Fotogramas medidos |
| `p50`, `p95`, `p99`, `media` | 16.6, 22.1, 33.4, 17.2 | Tiempo de fotograma en ms |
| `fps` | 58 | 1000 / media |
| `lentos` | 3 | Fotogramas de más de 50 ms |
| `gpu` | `ANGLE (Apple, M1…)` | `WEBGL_debug_renderer_info` (o `RENDERER`) |
| `gpuMs` | 4.2 / `null` | Tiempo de GPU de la pasada principal; solo si el panel de depuración está abierto (mide con `EXT_disjoint_timer_query_webgl2`) |
| `calidad`, `sombras` | `alta`, `true` | Ajustes del jugador |
| `paso` | 0–5 | Paso del escalador automático (0 = todo; 1 sin efectos; 2 sombra a 1024; 3–5 resolución 85/70/60 %) |
| `dpr`, `ancho`, `alto` | 2, 390, 844 | Resolución efectiva |
| `llamadas`, `triangulos` | 57, 33830 | `renderer.info.render` del último fotograma |
| `modo`, `mundo` | `career`, 4 | Tipo de partida y mundo |
| `webgl2`, `movil`, `webgpu`, `nucleos`, `memoria` | `true`, `true`, `false`, 8, 4 | Capacidades generales (`webgpu`: el navegador da un adaptador WebGPU) |

No se envía nombre, cuenta, código de amigo, partida guardada, IP (más allá de la conexión), ni el identificador
del dispositivo de la comunidad.

## Adónde va

- `TELEMETRIA_URL = null` (sin servidor): los informes se guardan en `localStorage["hoyo2000-telemetria"]` (los 20
  últimos), una clave aparte de la partida guardada. Se pueden leer desde la consola o con
  `HOYO2000._tele(true)`.
- Con servidor: `navigator.sendBeacon(TELEMETRIA_URL, JSON)`; no espera respuesta ni reintenta.

## Servidor (sin aplicar)

```sql
CREATE TABLE rendimiento (
  dia TEXT, version TEXT, gpu TEXT, movil INTEGER, calidad TEXT, paso INTEGER,
  p50 REAL, p95 REAL, p99 REAL, fps INTEGER, lentos INTEGER, llamadas INTEGER, mundo INTEGER
);
```

`POST /v1/rendimiento`: valida tipos y rangos (p50 < 1000, `fotogramas` ≤ 3600…), descarta `sesion`, guarda solo
el día y limita a 1 informe por minuto e IP. Panel: p50/p95 por GPU y versión, porcentaje de sesiones con `paso` ≥ 3
(el escalador tuvo que bajar resolución) y mundos con más fotogramas lentos.

## Privacidad

Debe aparecer en la política de privacidad como «datos técnicos de rendimiento, anónimos, opcionales». Al
desmarcar la casilla se deja de medir en el acto; los informes locales se pueden borrar con
`localStorage.removeItem('hoyo2000-telemetria')`.
