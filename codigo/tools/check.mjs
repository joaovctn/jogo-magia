// Verificação rápida: nomes indefinidos e erros de sintaxe em todos os módulos.
import { execSync } from 'child_process';
try { execSync('node tools/fiximports.mjs', { stdio: 'inherit' }); } catch { process.exit(1); }
