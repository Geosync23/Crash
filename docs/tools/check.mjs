// Reads every script of the game as a module and reports those that do not parse. There is no build step that would do it.
//   node docs/tools/check.mjs
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url'; import { spawnSync } from 'child_process';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), files = fs.readdirSync(path.join(root, 'src'), { recursive: true }).filter(f => f.endsWith('.js')).map(f => path.join('src', f)); let bad = 0;
for (const f of files) { const r = spawnSync(process.execPath, ['--input-type=module', '--check'], { input: fs.readFileSync(path.join(root, f)), encoding: 'utf8' }); if (r.status) { bad++; console.log(f + '\n' + r.stderr.split('\n').slice(0, 5).join('\n')); } }
console.log(`${files.length} files, ${bad} with errors`); process.exitCode = bad ? 1 : 0;
