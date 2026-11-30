// Build: junta os ~25 módulos em um único index.html (fácil de subir no GitHub pelo celular).
// 1) o worker vira um texto embutido; 2) o jogo vira um módulo só; 3) CSS e JS vão inline no HTML.
// O three.js continua vindo da CDN (import map): fica em cache e deixa o arquivo pequeno.
import * as esbuild from 'esbuild'; import fs from 'fs';
const minify = !process.argv.includes('--dev');
const worker = await esbuild.build({ entryPoints: ['src/world/gen.worker.js'], bundle: true, format: 'iife', minify, write: false });
const main = await esbuild.build({
  entryPoints: ['src/main.js'], bundle: true, format: 'esm', minify, write: false, target: 'es2022',
  external: ['three', 'three/addons/*'], define: { __WORKER_SRC__: JSON.stringify(worker.outputFiles[0].text) }, legalComments: 'none'
});
const js = main.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
const css = fs.readFileSync('src/style.css', 'utf8');
let html = fs.readFileSync('src/index.html', 'utf8')
  .replace('<link rel="stylesheet" href="./style.css">', () => `<style>\n${css}</style>`)
  .replace('<script type="module" src="./main.js"></script>', () => `<script type="module">\n${js}</script>`);
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/index.html', html);
console.log(`dist/index.html: ${(html.length / 1024).toFixed(0)} KB`);
// arquivos do PWA vão do jeito que estão (o service worker precisa ser um arquivo próprio)
for (const f of fs.readdirSync('public')) fs.copyFileSync(`public/${f}`, `dist/${f}`);
console.log('public/ copiado:', fs.readdirSync('public').join(', '));
