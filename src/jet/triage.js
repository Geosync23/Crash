// How everybody aboard has come through it. Follows the jolts each seat (or each loose body) gets while the wreck is still
// moving, and says at the end who gets up, who needs carrying, and who is beyond help. It only looks: nothing here touches
// the simulation, so crashes stay what they were.
//   const T = new Toll({ S, cargo });  T.step(time)  once a picture from the impact on
//   T.verdict(fires) -> [{ c, P, how }]   c: the item in the seat (cargo.items), P: its jointed person or null, how: 'ok' | 'hurt' | 'lost'
const { hypot, min, max, sin, floor } = Math, hash = n => { const x = sin(n * 91.7 + 47.3) * 43758.5453; return x - floor(x); };
export const aboard = c => !c.up && c.who && c.who !== 'Black box' && c.who !== 'A goose';
export class Toll {
  constructor({ S, cargo }) { this.S = S; this.cargo = cargo; this.t = -9; this.seed = floor(S.time * 1000) % 977; this.L = cargo.items.filter(aboard).map((c, i) => ({ c, i, g: 0, dose: 0, H: [], out: false })); }
  step(t) {
    if (t - this.t < .018) return; const dt = min(.1, t - this.t), { v: V } = this.S; this.t = t;
    for (const m of this.L) {
      const { c, H } = m, a = c.a; let x, y, z; if (c.on) [x, y, z] = c.v; else { x = (V[a[0] * 3] + V[a[1] * 3] + V[a[2] * 3]) / 3; y = (V[a[0] * 3 + 1] + V[a[1] * 3 + 1] + V[a[2] * 3 + 1]) / 3; z = (V[a[0] * 3 + 2] + V[a[1] * 3 + 2] + V[a[2] * 3 + 2]) / 3; }
      if (c.on !== m.out) { m.out = c.on; m.v0 = hypot(x, y, z); H.length = 0; } /* coming loose is not a jolt, landing is */
      H.push([t, x, y, z]); while (H.length > 2 && H[1][0] < t - .08) H.shift(); const o = H[0], s = t - o[0]; if (s < .05) continue; const g = hypot(x - o[1], y - o[2], z - o[3]) / s / 9.81; m.g = max(m.g, g); if (g > 12) m.dose += (g - 12) * dt;
    }
  }
  harm(m, fires = []) { const { c } = m, { dmg, edgeN } = this.S; let d = 0; for (const n of c.watch) d += min(1, dmg[n]) + .5 * min(1, edgeN[n]); d /= c.watch.length; const p = c.on ? c.p : [0, 1, 2].map(k => this.S.p[c.a[0] * 3 + k]), hot = fires.some(f => !f.out && f.kg > .5 && hypot(f.x - p[0], f.z - p[2]) < 2.2);
    return max(0, m.g - 16) / 75 + max(0, d - .55) * .36 + (m.out ? .1 + min(.3, (m.v0 || 0) / 260) : 0) + (c.man?.hurt ? .3 : 0) + (hot ? .35 : 0) + (hash(m.i + this.seed) - .5) * .3; }
  verdict(fires) { return this.L.map(m => { const x = this.harm(m, fires); return { c: m.c, P: m.c.person || null, how: x < .36 ? 'ok' : x < .95 ? 'hurt' : 'lost', x, g: m.g }; }); }
}
