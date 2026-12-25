// The automatic resolution and the limit of pictures a second (src/screen.js) on imitated devices, without graphics.
//   node docs/tools/screen.mjs
// For each device: seconds until the resolution settles, how often it changed in five minutes, where it ended; for each limit: pictures shown a second and how even they were.
globalThis.matchMedia = () => ({ matches: true }); globalThis.location = { search: '' }; globalThis.localStorage = { getItem: () => null, setItem() { } }; globalThis.devicePixelRatio = 3;
const { Screen } = await import('../../src/screen.js'), { gfx } = await import('../../src/gfx.js');
const make = () => { const v = Object.create(Screen.prototype); Object.assign(v, { k: 1, coarse: .0245, fine: .0245, share: 1, slow: 0, easy: 0, wait: 15, gaps: [], next: 0, count: 0, since: 0, hz: 0, live: () => true, changes: [] }); v.size = () => { v.changes.push(v.share); }; return v; };
let q = 5; const R = () => { q = q * 16807 % 2147483647; return q / 2147483647; }, up = (ms, hz) => Math.ceil(ms / (1000 / hz) - .02) * 1000 / hz;
/* rest and per: ms a picture takes by itself, and at full resolution on top; crash: seconds in which everything takes twice as long; js: of that, the script */
let bad = 0; for (const [name, rest, per, js, crash] of [['strong phone', 4, 9, 5, 0], ['a little too weak', 6, 22, 6, 0], ['weak phone', 8, 45, 8, 0], ['only the script is slow', 34, 4, 32, 0], ['weak during the crash', 5, 10, 5, 20]]) {
  const v = make(); let t = 0, settled = 0; while (t < 300) { const k = crash && t > 60 && t < 60 + crash ? 3 : 1, ms = up((rest + per * v.share ** 2) * k * (.95 + R() * .1), 60), n = v.changes.length; v.keepUp(Math.min(.05, ms / 1000), js / 1000); t += ms / 1000; if (v.changes.length !== n) settled = t; }
  console.log(`${name.padEnd(26)} ${v.changes.length} changes, last after ${settled.toFixed(0)} s, ends at ${(v.share * 100).toFixed(0)} %   ${v.changes.slice(0, 12).map(x => (x * 100).toFixed(0)).join(' ')}`); if (v.changes.length > 14 || name.includes('script') && v.changes.length || name.includes('during') && v.share < .95) { bad++; console.log('   not good'); }
}
for (const [hz, fps] of [[60, 0], [60, 30], [120, 60], [120, 40], [90, 45], [120, 30], [60, 45]]) { gfx.v.fps = fps; const v = make(); let n = 0, last = 0; const G = []; for (let i = 0; i < hz * 10; i++) { const now = i * 1000 / hz + (R() - .5) * 1.5; if (v.due(now)) { n++; G.push(now - last); last = now; } } const s = G.slice(2).sort((a, b) => a - b); console.log(`${hz} Hz, limit ${fps || 'none'}: ${(n / 10).toFixed(1)} a second, ${s[0].toFixed(0)} to ${s.at(-1).toFixed(0)} ms, offered: ${v.rates().map(x => x[1]).join(', ')}`); if (fps && hz % fps === 0 && Math.abs(n / 10 - fps) > 1) bad++; }
process.exit(bad ? 1 : 0);
