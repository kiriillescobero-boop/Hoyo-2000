# Progresión v2 (20 mundos)

| Archivo | Qué es |
| --- | --- |
| `progression.js` | Vuelve a exportar `juego/js/00b-progresion.js` (la progresión que va dentro del juego). |
| `progression-runtime.js` | Original del zip, como referencia. En el juego se usa su adaptación `juego/js/11b-fisica-mundos.js`. |
| `generator.js` | Vuelve a exportar `juego/js/00-generacion-hoyos.js` (el generador de hoyos) para Node. |
| `build-progression.js` | Genera las tablas de la progresión en `prog-out/tables.js`; ese archivo se copia a `juego/js/00c-progresion-tablas.js`. |

Para regenerar las tablas:

```
node herramientas/progresion/build-progression.js --gen herramientas/progresion/generator.js --out prog-out
```
