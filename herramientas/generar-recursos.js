// Genera los recursos que van DENTRO del HTML (para que CONSTRUIR.bat siga funcionando sin instalar nada):
//   juego/css/00-fuentes.css  -> Lilita One (títulos) y Nunito 700/800 (interfaz), woff2 latín en base64, font-display: swap
//   juego/js/01b-iconos.js    -> iconos SVG rellenos (Phosphor, licencia MIT) y la función ico(nombre)
// Los archivos generados se suben al repositorio; esto solo hace falta volver a ejecutarlo para añadir iconos o cambiar fuentes:
//   npm i @fontsource/lilita-one @fontsource/nunito @phosphor-icons/core   (en cualquier carpeta)
//   node herramientas/generar-recursos.js <carpeta con node_modules>
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..'), NM = path.join(process.argv[2] || '.', 'node_modules');
const F = [
  ['Lilita One', 400, '@fontsource/lilita-one/files/lilita-one-latin-400-normal.woff2', 'lilita-one-latin-400.woff2'],
  ['Nunito', 700, '@fontsource/nunito/files/nunito-latin-700-normal.woff2', 'nunito-latin-700.woff2'],
  ['Nunito', 800, '@fontsource/nunito/files/nunito-latin-800-normal.woff2', 'nunito-latin-800.woff2']
];
const RANGO = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
let css = '  /* Generado por herramientas/generar-recursos.js: fuentes autoalojadas (SIL OFL 1.1, ver juego/fuentes/OFL.txt) */\n';
for (const [fam, w, src, dst] of F) {
  const buf = fs.readFileSync(path.join(NM, src)); fs.writeFileSync(path.join(R, 'juego/fuentes', dst), buf);
  css += `  @font-face{font-family:"${fam}";font-style:normal;font-weight:${w};font-display:swap;src:url(data:font/woff2;base64,${buf.toString('base64')}) format("woff2");unicode-range:${RANGO}}\n`;
}
fs.writeFileSync(path.join(R, 'juego/css/00-fuentes.css'), css);
try { fs.copyFileSync(path.join(NM, '@fontsource/nunito/LICENSE'), path.join(R, 'juego/fuentes/OFL.txt')); } catch (e) { }
// iconos: nombre en el juego -> nombre en Phosphor (variante rellena)
const I = {
  jugar: 'play', multi: 'users-three', diario: 'calendar-star', crear: 'hammer', regalo: 'gift', ajustes: 'gear', ayuda: 'question',
  inicio: 'house', perfil: 'user-circle', trofeo: 'trophy', diana: 'target', ruleta: 'spinner-ball', corona: 'crown', estrella: 'star',
  candado: 'lock-simple', pausa: 'pause', camara: 'camera', atras: 'arrow-left', cerrar: 'x', monedas: 'coins', exportar: 'upload-simple',
  importar: 'download-simple', guardar: 'floppy-disk', borrar: 'trash', mas_menu: 'dots-three-outline', deshacer: 'arrow-u-up-left',
  rehacer: 'arrow-u-up-right', bandera: 'flag-pennant', mundo: 'globe-hemisphere-west', robot: 'robot', movil: 'device-mobile',
  pincel: 'paint-brush-broad', zoom: 'magnifying-glass-plus', reloj: 'timer', lista: 'list', tienda: 'storefront', corazon: 'heart',
  compartir: 'share-network', ok: 'check', izq: 'caret-left', der: 'caret-right', brillo: 'sparkle', social: 'users', chat: 'chat-circle',
  sonido: 'speaker-high', mudo: 'speaker-x', musica: 'music-notes', vibrar: 'vibrate', info: 'info', lapiz: 'pencil-simple', llave: 'key',
  usuario: 'user', golf: 'golf', meta: 'flag-checkered', mapa: 'map-trifold', regla: 'pencil-ruler', carpeta: 'folder-open', mas: 'plus',
  menos: 'minus', seleccion: 'selection', copiar: 'copy', pegar: 'clipboard', girar: 'arrows-clockwise', reflejar: 'flip-horizontal',
  rectangulo: 'rectangle', linea: 'line-segment', montana: 'mountains', capas: 'stack', aviso: 'warning', salir: 'sign-out',
  confeti: 'confetti', fuego: 'fire', rayo: 'lightning', ojo: 'eye', reiniciar: 'arrow-counter-clockwise', toque: 'hand-tap',
  goma: 'eraser', cubo: 'cube', instalar: 'download-simple', cuadro: 'square', circulo: 'circle', tendencia: 'trend-up', escudo: 'shield-check',
  gorra: 'baseball-cap', cara: 'smiley', gafas: 'sunglasses', paleta: 'palette', estela: 'wave-sine', equipado: 'check-circle'
};
let js = '  // ================================================================ iconos SVG (generado por herramientas/generar-recursos.js)\n';
js += '  // Phosphor Icons (MIT, https://phosphoricons.com), variante rellena. ico(nombre, clase) devuelve el SVG como texto.\n  const ICONS = {\n';
for (const [k, v] of Object.entries(I)) {
  const svg = fs.readFileSync(path.join(NM, '@phosphor-icons/core/assets/fill', v + '-fill.svg'), 'utf8');
  const inner = svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/'/g, '"');
  js += `    ${k}: '${inner}',\n`;
}
js += '  };\n  function ico(n, cls) { return `<svg class="ico${cls ? \' \' + cls : \'\'}" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true" focusable="false">${ICONS[n] || \'\'}</svg>`; }\n';
fs.writeFileSync(path.join(R, 'juego/js/01b-iconos.js'), js);
console.log('Hecho: juego/css/00-fuentes.css, juego/js/01b-iconos.js y juego/fuentes/');
