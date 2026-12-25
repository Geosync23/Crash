// What the physics of an aircraft costs, part by part: milliseconds of this machine for one simulated second, in cruise, in the first
// second and a half after the impact, and while the wreck settles. Same accident as headless.mjs, without graphics, cargo and effects.
//
//   node docs/tools/cost.mjs <light|a320|dolphin> [failure] [seed]
//   node docs/tools/cost.mjs a320 wing 3
//
// Every method of the shell is timed with everything it calls, so 'step' is the whole and the rest are its parts.
const root = new URL('../../src/jet/', import.meta.url), load = f => import(new URL(f, root)); globalThis.matchMedia = () => ({ matches: false });
let q = 1; Math.random = () => { q = q + 0x6D2B79F5 | 0; let t = Math.imul(q ^ q >>> 15, 1 | q); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const [, , id = 'light', what = 'wing', seed = '3'] = process.argv, shell = await load('shell.js'), { Soil } = await load('soil.js'), craft = (await load(`craft/${id}.js`)).default;
q = +seed; shell.srand(+seed); const J = craft.build(), S = J.S, soil = new Soil(() => 0);
S.ground = { max: 3, soil, height(x, z, n, k) { const h = soil.at(x, z); if (n) { const l = 1 / Math.hypot(soil.gx, soil.gz, 1); n[k] = -soil.gx * l; n[k + 1] = l; n[k + 2] = -soil.gz * l; } return h; } };
const F = new craft.Flight(J, S.ground), height = (craft.alt[0] + craft.alt[1]) / 2; for (let i = 0; i < S.nn; i++) { S.v[i * 3] = craft.cruise; S.p[i * 3 + 1] += height; } F.alt = height; F.lane = 0; F.onGone = () => soil.place(F.pos[0] + 285, F.pos[2], 1, 0);
let T = {}; const parts = ['solve', 'run', 'aero', 'probe', 'contact', 'near', 'repel', 'doze', 'tear', 'sever', 'hand', 'guard'];
const wrap = (o, k, name = k) => { const f = o[k]; if (typeof f !== 'function') return; o[k] = function (...a) { const t = performance.now(), r = f.apply(this, a); T[name] = (T[name] || 0) + performance.now() - t; return r; }; };
if (process.env.PARTS !== '0') { for (const k of parts) wrap(S, k); if (S.rub) wrap(S.rub, 'step', 'rub'); }
const tick = (n, fail) => { for (let i = 0; i < n; i++) { if (S.tick % 8 === 0) { const t = performance.now(); F.step(8 * S.h); T.flight = (T.flight || 0) + performance.now() - t; } S.step(); if (S.tick % 14 === 0) { const t = performance.now(); soil.tick(S.time); T.soil = (T.soil || 0) + performance.now() - t; S.ev.length = 0; } if (fail?.()) return; } };
const show = (name, secs) => { T = {}; const t0 = performance.now(), s0 = S.time; tick(Math.round(secs / S.h)); const all = performance.now() - t0, k = 1 / (S.time - s0); console.log(`${name.padEnd(9)} ${(all * k).toFixed(0).padStart(4)} ms a second | ` + Object.entries(T).sort((a, b) => b[1] - a[1]).filter(([, v]) => v * k > .3).map(([n, v]) => `${n} ${(v * k).toFixed(1)}`).join(', ')); };
console.log(`${craft.name}: ${S.nn} nodes, ${S.nt} sheets, ${S.nb} beams, ${Math.round(1 / S.h)} steps a second`);
tick(1200); show('cruise', 3); F.fail(what); tick(80 / S.h, () => F.gone); show('impact', 1.5); show('settling', 3); show('later', 4); console.log(`asleep ${S.asleep} of ${S.nn}`);
