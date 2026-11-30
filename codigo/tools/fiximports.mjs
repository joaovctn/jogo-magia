// Gera os imports automaticamente:
// 1) analisa cada módulo (AST com acorn) e descobre o que ele exporta;
// 2) roda o ESLint (regra no-undef) para achar nomes usados e não declarados;
// 3) escreve o bloco de imports apontando para o módulo que exporta cada nome.
import fs from 'fs'; import path from 'path';
import * as acorn from 'acorn'; import { Linter } from 'eslint'; import globals from 'globals';
const ROOT = path.resolve('src'), files = [];
(function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (p.endsWith('.js')) files.push(p); } })(ROOT);
const parse = code => acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'module' });
// passo 1: arquivos marcados com @auto-export ganham "export" nas declarações do topo
for (const f of files) {
  let code = fs.readFileSync(f, 'utf8');
  if (!code.includes('@auto-export')) continue;
  const ast = parse(code), ins = [];
  for (const n of ast.body) if (['VariableDeclaration', 'FunctionDeclaration', 'ClassDeclaration'].includes(n.type)) ins.push(n.start);
  for (const p of ins.reverse()) code = code.slice(0, p) + 'export ' + code.slice(p);
  fs.writeFileSync(f, code.replace('@auto-export', '@exported'));
}
// passo 2: mapa nome -> arquivo
const exportsOf = new Map();
function collect(f, seen = new Set()) {
  if (seen.has(f)) return []; seen.add(f);
  const ast = parse(fs.readFileSync(f, 'utf8')), names = [];
  for (const n of ast.body) {
    if (n.type === 'ExportNamedDeclaration' && n.declaration) {
      const d = n.declaration;
      if (d.id) names.push(d.id.name);
      if (d.declarations) for (const v of d.declarations) if (v.id.type === 'Identifier') names.push(v.id.name);
    }
    if (n.type === 'ExportNamedDeclaration' && n.specifiers) for (const s of n.specifiers) names.push(s.exported.name);
    if (n.type === 'ExportAllDeclaration') names.push(...collect(path.resolve(path.dirname(f), n.source.value), seen));
  }
  return names;
}
for (const f of files) exportsOf.set(f, collect(f));
const EXTERNAL = { mergeGeometries: 'three/addons/utils/BufferGeometryUtils.js' };
const PRIORITY = ['core/util.js', 'core/math.js', 'state.js', 'config.js'];
const linter = new Linter();
const cfg = [{ languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...globals.browser, ...globals.worker, __WORKER_SRC__: 'readonly' } }, rules: { 'no-undef': 'error' } }];
let unresolved = 0;
for (const f of files) {
  let code = fs.readFileSync(f, 'utf8');
  const begin = code.indexOf('// @imports-begin'), end = code.indexOf('// @imports-end');
  const want = new Map(); // arquivo -> Set(nomes)
  if (begin >= 0) { // mantém os imports gerados antes
    const block = code.slice(begin, end);
    for (const m of block.matchAll(/import \{ ([^}]+) \} from '([^']+)'/g)) { const p = m[2].startsWith('three/') ? m[2] : path.resolve(path.dirname(f), m[2]); want.set(p, new Set(m[1].split(',').map(s => s.trim()))); }
    code = code.slice(0, begin) + code.slice(end + '// @imports-end'.length + 1);
  }
  const msgs = linter.verify(code, cfg, { filename: f }).filter(m => m.ruleId === 'no-undef' || m.fatal);
  let three = /THREE\./.test(code) && !/import \* as THREE/.test(code);
  for (const m of msgs) {
    if (m.fatal) { console.log('ERRO DE SINTAXE', path.relative(ROOT, f), m.line, m.message); unresolved++; continue; }
    const name = m.message.match(/'(.+)' is not defined/)[1];
    if (name === 'THREE') { three = true; continue; }
    if (EXTERNAL[name]) { const p = EXTERNAL[name]; if (!want.has(p)) want.set(p, new Set()); want.get(p).add(name); continue; }
    const prov = [...exportsOf].filter(([p, ns]) => p !== f && ns.includes(name)).map(([p]) => p);
    if (!prov.length) { console.log('NÃO RESOLVIDO', path.relative(ROOT, f), name, 'linha', m.line); unresolved++; continue; }
    prov.sort((a, b) => (PRIORITY.findIndex(s => b.endsWith(s)) - PRIORITY.findIndex(s => a.endsWith(s))));
    const p = prov[0]; if (!want.has(p)) want.set(p, new Set()); want.get(p).add(name);
  }
  if (!want.size && !three) { if (begin >= 0) fs.writeFileSync(f, code); continue; }
  let block = '// @imports-begin\n';
  if (three) block += "import * as THREE from 'three';\n";
  for (const [p, ns] of want) { let rel = p.startsWith('three/') ? p : path.relative(path.dirname(f), p).replace(/\\/g, '/'); if (!rel.startsWith('.') && !rel.startsWith('three/')) rel = './' + rel; block += `import { ${[...ns].sort().join(', ')} } from '${rel}';\n`; }
  block += '// @imports-end\n';
  const at = code.startsWith('//') && !code.startsWith('// @') ? code.indexOf('\n') + 1 : 0; // depois do comentário de cabeçalho
  fs.writeFileSync(f, code.slice(0, at) + block + code.slice(at));
}
console.log(unresolved ? `${unresolved} problema(s)` : 'imports ok');
process.exitCode = unresolved ? 1 : 0;
