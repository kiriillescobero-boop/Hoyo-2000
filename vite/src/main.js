// Entrada de la versión de Vite. El juego sigue escrito en los mismos archivos de juego/js/ (un solo ámbito, en el
// orden de herramientas/orden.txt): vite.config.js los junta en el módulo virtual «virtual:hoyo2000-juego», que
// importa Three.js como módulo ES. Así el HTML de un solo archivo (CONSTRUIR.bat) y esta versión salen del mismo código.
import './fuentes.css';
import '../../juego/css/estilos.css';
import '../../juego/css/interfaz-v2.css';
import 'virtual:hoyo2000-juego';
import { vigilarVersion } from './version.js';
vigilarVersion();
