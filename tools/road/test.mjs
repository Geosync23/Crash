/* node tools/road/test.mjs [count] [seeds]: builds many vehicles without a page and checks every one of them. */
import { makeFleet, checkSpec } from '../../src/road/fleet.js';
import { SEMI, TRUCK, TOWED, BIKE } from '../../src/road/trailers.js';
const N = +process.argv[2] || 600, seeds = +process.argv[3] || 3, E = [], kinds = {}; let n = 0, ms = 0, pts = 0;
const one = v => { n++; pts += v.cage.m.length; kinds[v.kind] = (kinds[v.kind] || 0) + 1; if (v.tows) kinds['+' + v.tows.look.type] = (kinds['+' + v.tows.look.type] || 0) + 1; checkSpec(v, E); };
for (let s = 1; s <= seeds; s++) {
  const F = makeFleet(s), t = performance.now(); for (let i = 0; i < N; i++) one(F.spec(i)); ms += performance.now() - t;
  for (const t of F.types) for (let i = 0; i < 8; i++) one(F.sub(t, i));
  for (let i = 0; i < 6; i++) { for (const t of SEMI) one(F.trailer(t, i)); for (const t of TRUCK) one(F.truck(t, i)); for (const t of BIKE) one(F.bike(t, i)); for (const t of TOWED) checkSpec(F.towed(t, i), E); }
  const G = makeFleet(s); for (const i of [0, 7, 99]) if (JSON.stringify(F.spec(i)) !== JSON.stringify(G.spec(i))) E.push(`spec ${i} differs between two fleets with seed ${s}`);
}
const seen = new Map(); for (const [k, c] of E.map(e => [e.replace(/-?\d+(\.\d+)?/g, '#').replace(/^(towed by )?# \S+ .*?\(/, '('), e])) { const o = seen.get(k) || [0, c]; o[0]++; seen.set(k, o); }
console.log(`${n} vehicles, ${(ms / seeds / N).toFixed(2)} ms each, ${(pts / n).toFixed(1)} cage points on average`); console.log(Object.entries(kinds).map(e => e.join(' ')).join(', '));
for (const [k, [c, e]] of [...seen].slice(0, 40)) console.log(c + 'x  ' + e);
console.log(E.length ? E.length + ' faults' : 'all sound'); process.exit(E.length ? 1 : 0);
