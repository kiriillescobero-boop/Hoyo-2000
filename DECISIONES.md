# Decisiones tomadas sin preguntar

Una línea por decisión, con el motivo.

- Banco de pruebas en `herramientas/pruebas/` con Playwright y SwiftShader: es lo único que hay sin GPU en la máquina de trabajo; los FPS medidos solo sirven para comparar antes/después.
- La referencia de determinismo congela `simTime` (2,5 s) y `Math.random` para los robots: en el juego los robots dependen del reloj y del azar, así que sin congelarlos ninguna comparación sería posible.
- Los hoyos de comunidad de la prueba son 4 hoyos de ejemplo hechos a mano con todas las piezas del editor (`hoyos-comunidad.json`), porque el servidor real no se toca.
