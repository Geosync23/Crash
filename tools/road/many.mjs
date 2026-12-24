/* node tools/road/many.mjs [seeds] [count]: the same check over many more seeds, spread over the processor cores. */
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads'; import os from 'node:os'; import { fileURLToPath } from 'node:url';
if (isMainThread) {
  const S = +process.argv[2] || 40, N = +process.argv[3] || 1500, k = Math.min(4, os.cpus().length); let left = k, n = 0, E = [];
  for (let i = 0; i < k; i++) new Worker(fileURLToPath(import.meta.url), { workerData: { i, k, S, N } }).on('message', m => { n += m.n; E = E.concat(m.E); if (!--left) { for (const e of E.slice(0, 20)) console.log(e); console.log(`${n} vehicles, ${E.length} faults`); process.exitCode = E.length ? 1 : 0; } });
} else {
  const { makeFleet, checkSpec } = await import('../../src/road/fleet.js'), { i, k, S, N } = workerData, E = []; let n = 0;
  for (let s = 100 + i; s < 100 + S; s += k) { const F = makeFleet(s); for (let j = 0; j < N; j++) { checkSpec(F.spec(j), E); n++; } } parentPort.postMessage({ n, E });
}
