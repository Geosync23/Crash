/* The pacer on an imitated phone: drawing time, cost of a step with noise, screen at 60 Hz. Prints for each case the share of real time reached, pictures a second, and
   how unevenly things move: the 95th percentile of the change of speed from one picture to the next, in per cent. "old" is the rule used up to 0.24.
     node docs/tools/pacing-phone.mjs */
import { Pacer, LONG, ASKED } from '../../src/pace.js'; import { Clock } from '../../src/cams/steady.js';
let q = 7; const R = () => { q = q * 16807 % 2147483647; return q / 2147483647; }, noise = () => Math.exp((R() + R() + R() - 1.5) * .7) * (R() < .02 ? 2.2 : 1);
let now = 0; globalThis.performance = { now: () => now };
function run(kind, asked, draw, step, h, T = 20) {
  const P = new Pacer(), C = new Clock(); let last = 0, acc = 0, sim = 0, k = 1, ms = 0, n0 = 0; const v = [], fr = []; let wall = 0, shown = 0;
  while (wall < T) {
    const start = now, d = Math.min(asked && kind === 'new' ? ASKED : LONG, (start - last) / 1000 || .016); last = start; const rt = C.even(d, asked && kind === 'new' ? ASKED : LONG); let n = 0;
    if (kind === 'new') acc += P.next(rt, 1, h, asked); else { const p = ms ? Math.min(1, 13 / Math.max(.01, rt / h * ms)) : 1; k += (p - k) * (p < k ? .35 : .08); acc += rt * k; }
    const t0 = now; while (acc >= h) { acc -= h; now += step * noise(); n++; if ((n & 3) === 0 && (kind === 'new' ? P.over(t0) : now - t0 > 15)) { acc = kind === 'new' ? acc % h : 0; break; } }
    if (kind === 'new') P.done(n, now - t0); else if (n > 1) ms += ((now - t0) / n - ms) * .25; sim += n * h; const s = sim - h + acc;
    now += draw * (.85 + R() * .3); now = Math.ceil(now / 16.667) * 16.667; const f = (now - start) / 1000; wall += f; if (wall > 4) { v.push((s - shown) / rt); fr.push(f); } shown = s;
  }
  const j = v.slice(1).map((x, i) => Math.abs(x - v[i])).sort((a, b) => a - b), a = v.reduce((x, y) => x + y, 0) / v.length, F = fr.reduce((x, y) => x + y, 0); let real = 0; v.forEach((x, i) => real += x * fr[i]); return `${(real / F * 100).toFixed(0).padStart(4)} % of real time, ${(fr.length / F).toFixed(0).padStart(3)} pictures/s, unevenness ${(j[j.length * .95 | 0] / a * 100).toFixed(1).padStart(5)} %`;
}
for (const [name, draw, step, h] of [['train running', 14, .10, 1 / 1000], ['train wrecked', 16, .55, 1 / 1000], ['jet cruise', 12, .25, 1 / 1200], ['A320 cruise', 13, .8, 1 / 800], ['A320 crash', 18, 1.5, 1 / 800]]) for (const asked of [false, true]) { console.log(name.padEnd(14), asked ? '1x  ' : 'Auto', ' old', run('old', asked, draw, step, h)); console.log(' '.repeat(14), '    ', ' new', run('new', asked, draw, step, h)); }
