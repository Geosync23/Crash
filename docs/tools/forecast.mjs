/* How good are the predictions the Impact cameras go by? Runs pileups without graphics and compares them with what happened.
     node docs/tools/forecast.mjs [seconds] [least certainty] [seed ...]
   kept: share of predictions, one to three seconds ahead, after which one of the two really had a collision at that time and place.
   known: share of the hard collisions that had been predicted at least 0.8 s before. */
import { Sim, LANE } from '../../src/road/sim.js';
import { fleetFor } from '../../src/road/vehicles.js';
import { FAILS } from '../../src/road/failures.js';
import { RoadHost } from '../../src/road/cam-host.js';
const [secs = 20, sure = .3, ...seeds] = process.argv.slice(2).map(Number); let P = 0, K = 0, B = 0, F = 0, ms = 0, n = 0;
for (const seed of seeds.length ? seeds : [3, 5, 7, 9]) {
  const S = new Sim({ seed, max: 360, things: 60, fleet: fleetFor(seed) }); S.fill(); for (let k = 0; k < 360; k++) S.once(); const kind = ['jack', 'flip', 'ice', 'blow', 'stop'][seed % 5], X = { x: 0, side: 1, rr: (a, b) => a + (b - a) * S.r(), glare() { }, spill() { }, note() { }, small() { } }; FAILS[kind][2](S, X, -1);
  const H = new RoadHost(() => ({ S, tape: { on: false, bangs: [] }, lag: 0, hero: -1 })), said = [], bangs = []; S.ev.length = 0;
  for (let k = 0; k < secs * 120; k++) {
    S.once(); for (const e of S.ev.splice(0)) if (e.type === 'bang' && e.dv > 4) bangs.push({ t: S.time, i: e.i, b: e.b, dv: e.dv, x: e.x, z: e.z });
    if (k % 30 === 0) { const t = performance.now(), L = H.next(3); ms += performance.now() - t; n++; for (const q of L) if (q.t > 1 && q.sure >= sure && q.speed > 5) said.push({ ...q, at: S.time + q.t, from: S.time }); }
  }
  const g = i => i >= 0 ? S.group[i] : -9, hit = (q, b) => Math.abs(b.t - q.at) < .8 && [g(q.a), g(q.b)].includes(g(b.i)) && Math.hypot(b.x - q.x, b.z - q.z) < 16; const said2 = said.filter(q => q.at < S.time - .8);
  P += said2.length; K += said2.filter(q => bangs.some(b => hit(q, b))).length; const late = bangs.filter(b => b.dv > 6 && b.t > S.time - secs + 2); B += late.length; F += late.filter(b => said.some(q => q.from < b.t - .8 && hit(q, b))).length; const a = said2.length; console.log(kind, seed, 'said', a, 'bangs', bangs.length);
}
console.log(`kept ${(K / P * 100).toFixed(0)} % of ${P}, known ${(F / B * 100).toFixed(0)} % of ${B}, ${(ms / n).toFixed(2)} ms each`);
