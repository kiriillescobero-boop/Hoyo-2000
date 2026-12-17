# Sistema de diseño de Hoyo 2000

Referencia para que cualquier pantalla nueva se vea y se comporte como el resto. Los tokens viven en
`juego/css/interfaz-v2.css` (`:root`); los componentes base, en `juego/css/estilos.css` y `interfaz-v2.css`; los
iconos, en `juego/js/01b-iconos.js`.

## 1. Principios

1. **Un toque, una acción clara.** Cada pantalla tiene una acción principal (botón amarillo `.gbtn.y` o
   `.bigplay`) y como mucho dos secundarias.
2. **Juego primero.** En partida solo hay una píldora arriba a la izquierda y la pausa arriba a la derecha; nada
   tapa la bola. Los gestos (pellizco, dos dedos) sustituyen a botones.
3. **Legible a un brazo de distancia.** Texto ≥ 14 px, contraste ≥ 4,5:1 sobre los paneles, objetivos táctiles
   ≥ 44 × 44 px.
4. **Igual con dedo, ratón, teclado o mando.** Todo se puede enfocar (`:focus-visible`), las pistas de teclado
   solo aparecen con ratón (`@media (hover:hover) and (pointer:fine)`) y el mando mueve el foco (`body.mando`).
5. **Movimiento con sentido.** Las animaciones explican (estrellas que caen, transición entre pantallas) y
   desaparecen con `prefers-reduced-motion: reduce`.

## 2. Tokens

### Color

| Token | Valor | Uso |
|---|---|---|
| `--c-fondo` | `#0d2252` | Fondo de la aplicación |
| `--c-panel` / `--c-panel-2` | `rgba(24,62,136,.92)` / `rgba(14,40,95,.92)` | Degradado de paneles y modales (opacos al 92 %, sin `backdrop-filter`) |
| `--c-borde` | `#0a1f4a` | Borde inferior «3D» de botones y tarjetas |
| `--c-pri` / `--c-pri-2` | `#2f86ff` / `#1b5fd0` | Acción secundaria, pestañas activas, enlaces |
| `--c-acento` | `#ffc928` | Acción principal (Jugar, Siguiente hoyo) |
| `--c-ok` | `#46d64a` | Éxito, confirmar, «bajo par» |
| `--c-mal` | `#ff6b6b` | Error, borrar, «sobre par» |
| `--c-txt` | `#fff` | Texto principal |
| `--c-mut` | `#c8d9ff` | Texto secundario (contraste 9,6:1 sobre el panel) |
| `--c-oro` | `#ffd54f` | Estrellas, monedas, récords |
| `--c-foco` | `#ffe27a` | Anillo de foco (3 px, separación 3 px) |

Colores de tarjeta del menú: Multijugador `#a367ff → #6d3ad6`, Reto diario `#ff8a5b → #e0532b`,
Crear `#33c7a8 → #14957c`. Puntería apta para daltonismo: azul (flojo) → amarillo → naranja (fuerte),
nunca rojo/verde como única pista; la fuerza también se lee por la longitud de la flecha y el número.

### Tipografía

| Token | Valor | Uso |
|---|---|---|
| `--f-tit` | Lilita One (woff2 autoalojada, subconjunto latino) | Títulos, logotipo, botón Jugar, cifras grandes |
| `--f-ui` | Nunito 700/800 (woff2 autoalojada) | Toda la interfaz |

Escala: 14 (mínimo, notas) · 16 (texto) · 18 (botón) · 22 (botón grande, subtítulo) · 30–40 (títulos con
`clamp()`) · 38–76 (logotipo con `clamp(…, cqmin, …)`). `font-display: swap` y `preload` de las dos más usadas.

### Espaciado

`--e-1` 4 · `--e-2` 8 · `--e-3` 12 · `--e-4` 16 · `--e-5` 24 · `--e-6` 32 px. Dentro de un componente 8–12; entre
componentes 16–24; márgenes de pantalla 16 + `env(safe-area-inset-*)` (`--sT`, `--sB`, `--sL`, `--sR`).

### Radios

`--r-1` 8 (chips, entradas) · `--r-2` 12 (botones) · `--r-3` 18 (tarjetas, hojas) · `--r-4` 24 (modales) ·
`--r-pill` 999 (píldora del HUD, etiquetas de dificultad).

### Sombras y profundidad

`--sombra-1` (`0 3px 0 var(--c-borde)`): botones y tarjetas «que se pueden pulsar»; al pulsar bajan 2 px.
`--sombra-2` (`0 10px 30px rgba(0,0,0,.35)`): modales y hojas que flotan sobre el juego.

### Disposición

`--navW` 88 px (barra lateral en escritorio) · `--navH` 64 px (barra inferior en móvil vertical). Las pantallas
son contenedores (`container-type: inline-size`) y se adaptan con `@container` y `clamp()`, no con el ancho de la
ventana.

## 3. Componentes

| Componente | Clase | Notas |
|---|---|---|
| Botón | `.gbtn` + `.y` (principal) / `.g` (confirmar) / `.r` (peligro) / `.dark` (neutro) | Icono SVG + texto; mínimo 44 px de alto; `.siguiente` ocupa la fila entera |
| Botón de icono | `.iconbtn` | 48 × 48, siempre con `aria-label`; `.badge` para contadores (regalo) |
| Jugar | `.bigplay` | Uno por pantalla, el elemento con más peso visual |
| Tarjeta | `.card` + `.c-mp` / `.c-daily` / `.c-make` | Icono 32 px, título 18 px, subtítulo 14 px; `.dot` para avisos |
| Tarjeta de mundo | `.wcard` | Carrusel con `scroll-snap`; miniatura, estrellas y candado |
| Pestañas | `.mtabs2` | Dentro de modales (Regalo: Recompensas, Ruleta, Misiones; Social: Torneo, Amigos) |
| Segmentado | `.seg` | Filtros de 2–4 opciones |
| Panel / modal | `.panel`, `.modal` | Opaco al 92 %, título en `--f-tit`; `.closeX` arriba a la derecha; Esc o B del mando cierran |
| Píldora del HUD | `.hudpill` | «Hoyo · Par · Golpes»; `.hudsub` para el cronómetro (solo en modos con tiempo) |
| Navegación | `#nav` | Barra lateral (escritorio) o inferior (móvil): Inicio, Jugar, Social, Personalizar, Perfil |
| Aviso breve | `#toast` | 1,5–2,5 s; no bloquea; nunca para errores que exigen acción |
| Resultado | `.res`, `#resStars`, `.res-best` | Estrellas que caen una a una con sonido; golpes contra par; mejor marca |
| Hoja inferior (editor móvil) | `#edLeft` en `#editor.movil` | Asa (`#edAsa`), cuadrícula de 4 columnas |
| Dificultad | `.dif` | Píldora con `--c` según la tasa real de finalización |

## 4. Iconos

SVG propios de 256 × 256 rellenos (`ico(nombre)`), heredan `currentColor`, `aria-hidden="true"`. El botón que los
lleva solo con icono necesita `aria-label`. Tamaños: 18 (en línea), 24 (botón), 32 (tarjeta), 48 (vacío/ilustración).
No se usan emoji en controles.

## 5. Movimiento

- Duraciones: 120 ms (pulsar), 200 ms (aparecer), 300–400 ms (cambio de pantalla con View Transitions).
- Curva: `cubic-bezier(.2,.8,.2,1)` para entrar, `ease-in` para salir.
- `prefers-reduced-motion: reduce`: sin transiciones de pantalla, sin cámara lenta del hoyo en uno, sin sacudidas.

## 6. Entrada

| Acción | Táctil | Ratón / teclado | Mando |
|---|---|---|---|
| Apuntar | arrastrar | arrastrar · ← → | stick izq. · cruceta ← → |
| Fuerza | arrastrar | ↑ ↓ | stick izq. · cruceta ↑ ↓ |
| Golpear | soltar | soltar · Espacio | A |
| Cámara | dos dedos (órbita), pellizco (zoom), botón cámara | arrastrar con botón derecho · rueda · C | stick der. · LT/RT · Y |
| Repetir hoyo | menú de pausa | R | X |
| Pausa / volver | botón pausa | Esc | Start / B |

Con mando conectado se añade `body.mando`: el foco siempre se dibuja y se ocultan las pistas de ratón. La
vibración usa `navigator.vibrate` en móviles y `vibrationActuator` (dual-rumble) en mandos.

## 7. Comprobación antes de dar por buena una pantalla

- [ ] Se ve bien a 390 × 844 y a 1280 × 720, con muescas (`safe-area`).
- [ ] Ningún texto por debajo de 14 px; contraste ≥ 4,5:1.
- [ ] Todo se puede usar con Tab/Enter y con el mando; el foco se ve.
- [ ] Botones de icono con `aria-label`.
- [ ] Sin `backdrop-filter`; paneles al 92 %.
- [ ] Sin animaciones con `prefers-reduced-motion`.
