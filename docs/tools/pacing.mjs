/* What a screen shows when some pictures miss their slot, with and without the even clock (src/cams/steady.js).
   A 60 Hz screen; every picture starts at a refresh and appears at the first refresh after it is done. An aircraft at 90 m/s passes the
   ground: how far is the ground, at the moment it is shown, from where an even motion would have it?     node docs/tools/pacing.mjs */
import { Clock } from '../../src/cams/steady.js';
const V = 1 / 60; for (const [name, cost] of [['always in time', () => .010], ['one in eight late', () => Math.random() < .125 ? .021 : .012], ['on the edge', () => .012 + Math.random() * .010], ['every other one late', (k => () => ++k % 2 ? .021 : .012)(0)]]) {
  const res = [false, true].map(even => { const C = new Clock(); let T = 0, last = -V, x = 0; const L = []; for (let i = 0; i < 4000; i++) { const d = T - last; last = T; x += even ? C.even(d) : d; T += Math.ceil(cost() / V - 1e-9) * V; L.push([T, x]); } const E = []; for (let i = 200; i + 1 < L.length; i++) { const [a, b, c] = [L[i - 1], L[i], L[i + 1]]; E.push(Math.abs(b[1] - a[1] - (c[1] - a[1]) * (b[0] - a[0]) / (c[0] - a[0])) * 9000); } E.sort((a, b) => a - b); return `${(E.reduce((a, b) => a + b, 0) / E.length).toFixed(1)} / ${E[E.length * .95 | 0].toFixed(1)}${even ? `, behind by ${((L.at(-1)[0] - L.at(-1)[1]) * 1000).toFixed(0)} ms` : ''}`; });
  console.log(`${name.padEnd(22)} before ${res[0].padStart(13)} cm   now ${res[1]} (mean / 95 %)`);
}
