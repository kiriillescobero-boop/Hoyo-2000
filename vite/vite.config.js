// Hoyo 2000 · configuración de Vite.
//   cd vite && npm install && npm run build   ->  vite/dist/ (lista para Cloudflare Pages; NO se publica sola)
// El código del juego sigue en juego/js/ y juego/html/: este archivo los junta igual que herramientas/construir.py.
import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const RAIZ = path.resolve(import.meta.dirname, '..');
const leer = (r) => fs.readFileSync(path.join(RAIZ, r), 'utf8');
const orden = () => leer('herramientas/orden.txt').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
const VIRTUAL = 'virtual:hoyo2000-juego';

function hoyo2000() {
  let base = '';
  return {
    name: 'hoyo2000',
    // index.html: cabecera + pantallas + final del juego, con la entrada de módulos en vez de los <script> en línea
    config() {
      const html = leer('juego/html/01-cabecera.html') + leer('juego/html/02-pantallas.html').trimEnd() +
        '\n<script type="module" src="/src/main.js"></script>\n' + leer('juego/html/03-final.html');
      fs.writeFileSync(path.join(import.meta.dirname, 'index.html'), '<!-- generado por vite.config.js: no editar -->\n' + html);
    },
    configResolved(c) { base = c.base; },
    resolveId(id) { return id === VIRTUAL ? '\0' + VIRTUAL : null; },
    load(id) {
      if (id !== '\0' + VIRTUAL) return null;
      const js = orden().filter((r) => r.startsWith('juego/js/'));
      js.forEach((r) => this.addWatchFile(path.join(RAIZ, r)));
      // el generador y la progresión también se usan en Node (module.exports): aquí se quita esa rama para que
      // el empaquetador no los trate como CommonJS
      const codigo = js.map((r) => `// ---- ${r}\n` + leer(r)).join('\n')
        .replace(/typeof module !== 'undefined'/g, 'false').replace(/typeof module === 'object' && module\.exports/g, 'false');
      return "import * as THREE from 'three';\n" + codigo;
    },
    // precarga de las fuentes (los nombres llevan hash, así que se ponen después de empaquetar)
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!ctx.bundle) return html;
        const f = Object.keys(ctx.bundle).filter((n) => /nunito-latin-800|lilita/.test(n) && n.endsWith('.woff2'));
        return html.replace('</title>', '</title>\n' + f.map((n) => `<link rel="preload" href="${base}${n}" as="font" type="font/woff2" crossorigin>`).join('\n'));
      }
    },
    // service worker con la lista de precarga, iconos y manifiesto, y _headers de Cloudflare Pages
    generateBundle(_, bundle) {
      const pub = path.join(RAIZ, 'web/public');
      for (const f of ['manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'])
        if (fs.existsSync(path.join(pub, f))) this.emitFile({ type: 'asset', fileName: f, source: fs.readFileSync(path.join(pub, f)) });
      const archivos = Object.keys(bundle).filter((n) => !n.endsWith('.map'));
      const lista = ['./', ...archivos.filter((n) => n !== 'index.html'), 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
      const version = crypto.createHash('sha256').update(archivos.sort().join('|')).digest('hex').slice(0, 12);
      const sw = fs.readFileSync(path.join(import.meta.dirname, 'src/sw-plantilla.js'), 'utf8')
        .replace('__VERSION__', version).replace('__PRECACHE__', JSON.stringify(lista));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: sw });
      this.emitFile({ type: 'asset', fileName: '_headers', source:
        '/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n/\n  Cache-Control: public, max-age=0, must-revalidate\n/index.html\n  Cache-Control: public, max-age=0, must-revalidate\n/sw.js\n  Cache-Control: public, max-age=0, must-revalidate\n/manifest.webmanifest\n  Content-Type: application/manifest+json\n' });
    }
  };
}

export default defineConfig({
  root: import.meta.dirname,
  base: './',
  publicDir: false,
  plugins: [hoyo2000()],
  server: { fs: { allow: [RAIZ] } },
  build: {
    outDir: 'dist', emptyOutDir: true, target: 'es2020', assetsInlineLimit: 0, sourcemap: false,
    rollupOptions: { output: { manualChunks: (id) => (id.includes('node_modules/three') ? 'three' : undefined) } }
  }
});
