// The two beam solvers keep their AssemblyScript source in a comment at the end of the file and the compiled module as base64 at
// the top. This compiles the source and compares the two; with --write it also puts the result into the file.
//
//   npm install --no-save assemblyscript@0.28.21
//   node docs/tools/solver.mjs src/jet/solver.js [--write]
//   node docs/tools/solver.mjs src/jet/fast.js [--write]
//   node docs/tools/solver.mjs src/car-solver.js [--write]
//
// After a change to the arithmetic, make the same change in Shell.solve() (shell.js) or World.solveBeams() (physics.js): the
// JavaScript version is what runs where WebAssembly is missing, and both must give the same numbers.
import fs from 'fs'; import os from 'os'; import path from 'path'; import { execFileSync } from 'child_process';
const [, , file, write] = process.argv, text = fs.readFileSync(file, 'utf8'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'solver-')), source = text.slice(text.lastIndexOf('/*\n') + 3, text.lastIndexOf('*/')), old = text.match(/const BYTES = '([^']+)'/)[1];
fs.writeFileSync(path.join(dir, 'solver.ts'), source);
const flags = ['-O3', '--runtime', 'stub', '--importMemory', ...(file.includes('jet') ? ['--initialMemory', '1'] : []), ...(file.endsWith('fast.js') ? ['--enable', 'simd,bulk-memory'] : [])]; // as the shipped modules were built
execFileSync('npx', ['asc', path.join(dir, 'solver.ts'), '-o', path.join(dir, 'solver.wasm'), ...flags], { stdio: 'inherit' });
const bytes = fs.readFileSync(path.join(dir, 'solver.wasm')).toString('base64'); fs.rmSync(dir, { recursive: true });
console.log(bytes === old ? 'The compiled module matches its source.' : 'The compiled module differs from its source.');
if (write === '--write' && bytes !== old) { fs.writeFileSync(file, text.replace(old, bytes)); console.log('Written to ' + file); }
