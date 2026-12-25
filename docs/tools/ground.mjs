// The compiled ground probe (fast.js) against the JavaScript one (Shell.sound, World.heightN): the same crash on rolling land with diggable soil,
// once with each. The checksums must be equal.      node docs/tools/ground.mjs [light|a320|dolphin] [failure] [seed]
import { createHash } from 'crypto'; const load = f => import(new URL('../../src/jet/' + f, import.meta.url)); globalThis.matchMedia = () => ({ matches: false });
let q = 1; Math.random = () => { q = q + 0x6D2B79F5 | 0; let t = Math.imul(q ^ q >>> 15, 1 | q); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const [, , id = 'light', what = 'wing', seed = '3'] = process.argv, { srand } = await load('shell.js'), { Soil } = await load('soil.js'), { room, take, give } = await load('arena.js'), { World } = await load('world.js'), craft = (await load(`craft/${id}.js`)).default, W = World.prototype, out = [];
const spare = [0, 0, 0]; for (const plain of [true, false]) {
  q = +seed; srand(+seed); const w = Object.create(W, { soil: { writable: true }, hazeUniforms: { value: {} } }); Object.assign(w, { two: false, def: {}, land: null, H: room(Float32Array, 1048576), lid: room(Float32Array, 4096) }); w.HA = w.H; w.soil = new Soil((x, z) => w.base(x, z));
  for (let j = 0; j < 1024; j++) for (let i = 0; i < 1024; i++) w.H[j * 1024 + i] = 6 * Math.sin(i * .0245437) + 4 * Math.cos(j * .036816 + i * .0122718); w.lid.fill(24);
  const J = craft.build(), S = J.S; S.ground = { max: 30, soil: w.soil, get field() { return plain ? null : w.field; }, height: (x, z, n = spare, o = 0) => w.heightN(x, z, n, o), kind: (x, z) => w.kind(x, z), over: (x, y, z) => w.over(x, y, z) };
  const F = new craft.Flight(J, S.ground), h = (craft.alt[0] + craft.alt[1]) / 2; for (let i = 0; i < S.nn; i++) { S.v[i * 3] = craft.cruise; S.p[i * 3 + 1] += h; } F.alt = h; F.lane = 0; F.onGone = () => w.soil.place(F.pos[0] + 285, F.pos[2], .96, .28); let hit = -1, ms = 0;
  while (S.time < 60) { if (S.tick === 1200) F.fail(what); if (S.tick % 8 === 0) F.step(8 * S.h); S.step(); if (S.tick % 14 === 0) { w.soil.tick(S.time); S.ev.length = 0; } if (F.gone && hit < 0) { hit = S.time; const f = S.probe; S.probe = () => { const t = performance.now(); f.call(S); ms += performance.now() - t; }; } if (hit >= 0 && S.time > hit + 3) break; }
  const sum = createHash('sha1').update(Buffer.from(S.p.slice(0, S.nn * 3).buffer)).digest('hex').slice(0, 12); out.push(sum); console.log(plain ? 'JavaScript' : 'compiled  ', sum, `tears ${S.tears}, soil moved ${w.soil.moved.toFixed(1)}, probing ${(ms / 3).toFixed(0)} ms for each second after the impact`);
}
console.log(out[0] === out[1] ? 'The same.' : 'DIFFERENT'); process.exit(out[0] === out[1] ? 0 : 1);
