// Flies and crashes one aircraft without any graphics and prints what came of it. The same seed gives the same crash, so the
// checksum at the end tells whether a change has altered the physics.
//
//   node docs/tools/headless.mjs <light|a320|dolphin> <failure|cruise> [seed] [seconds after impact, or of cruise]
//   node docs/tools/headless.mjs light wing 3
//   node docs/tools/headless.mjs a320 cruise 1 20
//
//   RUB=0 node docs/tools/headless.mjs light wing 3        without contact between pieces in the air
//
// Needs node_modules/three (see docs/development.md). The ground is flat, diggable soil.
import { createHash } from 'crypto';
const root = new URL('../../src/jet/', import.meta.url), load = f => import(new URL(f, root));
globalThis.matchMedia = () => ({ matches: false }); // some modules ask whether this is a phone
let q = 1; Math.random = () => { q = q + 0x6D2B79F5 | 0; let t = Math.imul(q ^ q >>> 15, 1 | q); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; // soil and effects use it

const [, , id = 'light', what = 'wing', seed = '7', secs = '6'] = process.argv;
const shell = await load('shell.js'), { Soil } = await load('soil.js'), craft = (await load(`craft/${id}.js`)).default;
if (what !== 'cruise' && !craft.fails[what]) { console.log('failures:', Object.keys(craft.fails).join(' ')); process.exit(1); }
q = +seed; shell.srand(+seed); const J = craft.build(), S = J.S, soil = new Soil(() => 0);
S.ground = { max: 3, soil, height(x, z, n, k) { const h = soil.at(x, z); if (n) { const l = 1 / Math.hypot(soil.gx, soil.gz, 1); n[k] = -soil.gx * l; n[k + 1] = l; n[k + 2] = -soil.gz * l; } return h; } };
if (process.env.RUB === '0') S.rub = null; // without contact between pieces in the air, to compare
const F = new craft.Flight(J, S.ground), height = (craft.alt[0] + craft.alt[1]) / 2;
for (let i = 0; i < S.nn; i++) { S.v[i * 3] = craft.cruise; S.p[i * 3 + 1] += height; }
F.alt = height; F.lane = 0; F.onGone = () => soil.place(F.pos[0] + 285, F.pos[2], 1, 0); // the patch of ground that can be dug
console.log(`${craft.name}: ${S.nn} nodes, ${S.nt} sheets, ${S.nb} beams, ${S.rivets} rivets, step 1/${Math.round(1 / S.h)} s, ${S.fast ? 'WebAssembly' : 'JavaScript'} solver`);

let hit = -1, drawn = 0; const t0 = performance.now(), begin = Math.round(1 / S.h), end = what === 'cruise' ? +secs : 60; let steps = 0;
while (S.time < end) {
  if (steps === begin && what !== 'cruise') F.fail(what);
  if (steps % 8 === 0) F.step(8 * S.h); S.step(); steps++;
  if (S.time - drawn > 1 / 60) { drawn = S.time; soil.tick(S.time); S.ev.length = 0; }
  if (F.gone && hit < 0) { hit = S.time; console.log(`on the ground after ${hit.toFixed(2)} s at ${F.spd.toFixed(0)} m/s, sinking ${(-F.vel[1]).toFixed(0)} m/s`); }
  if (hit >= 0 && S.time > hit + +secs) break;
}
const piece = S.pieces(), area = new Map(); let all = 0, bad = 0; for (let i = 0; i < S.nt; i++) { const r = piece[S.t[i * 3]]; area.set(r, (area.get(r) || 0) + S.area[i]); all += S.area[i]; }
for (let i = 0; i < S.nn * 3; i++) if (!Number.isFinite(S.p[i])) bad++;
console.log(`pieces ${area.size}, largest ${[...area.values()].sort((a, b) => b - a).slice(0, 5).map(a => Math.round(a / all * 100) + '%').join(' ')} of the sheet area`);
console.log(`rivets popped ${S.popped}, tears ${S.tears}, nodes ${S.nn}/${S.maxN}, beams ${S.nb}/${S.maxB}, broken numbers ${bad}, ${((performance.now() - t0) / steps).toFixed(3)} ms a step`);
console.log('checksum', createHash('sha1').update(Buffer.from(S.p.slice(0, S.nn * 3).buffer)).digest('hex').slice(0, 12));
