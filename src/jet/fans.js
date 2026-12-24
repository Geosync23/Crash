/* The big fans at the front of the engines: they turn as fast as the engine runs, run down when it stops, and stop dead with a
   goose in them. Angles are kept ten times a second so that a replay turns them the same way.
     const N = new Fans()   N.step(J, F, dt, now)   N.turn -> { L, R } for Cargo.sync   N.track for tape.track */
const TOP = 46, clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export class Fans {
  constructor() { this.track = { save: () => this.log.length ? { log: Float32Array.from(this.log.flat()) } : null, load: d => { if (d && d.log instanceof Float32Array && d.log.length % 3 === 0 && d.log.length < 3e5) { this.log = []; for (let i = 0; i < d.log.length; i += 3) this.log.push([d.log[i], d.log[i + 1], d.log[i + 2]]); } }, reset: () => this.reset(), enter: () => { this.live = { ...this.turn }; }, exit: () => { if (this.live) this.turn = this.live; this.live = null; }, pose: t => this.pose(t) }; this.reset(); }
  reset() { this.turn = { L: 0, R: 0 }; this.rpm = { L: .8, R: .8 }; this.log = []; this.live = null; }
  step(J, F, dt, now) {
    if (!J.eng?.L?.rs || !(dt > 0)) return; for (const e of 'LR') { const E = J.eng[e], on = E.on && !F.gone, T = F.crew_?.trouble, want = on ? clamp(.45 + .5 * (T ? T.pw[e] : 1), .3, 1) : 0, k = on ? .8 : E.jam ? 3 : F.gone ? 1.6 : .42; this.rpm[e] += (want - this.rpm[e]) * Math.min(1, dt * k); if (!on && this.rpm[e] < .012) this.rpm[e] = 0; this.turn[e] += this.rpm[e] * TOP * dt; }
    const l = this.log[this.log.length - 1]; if (!l || now - l[0] > .1) this.log.push([now, this.turn.L, this.turn.R]);
  }
  pose(t) { const G = this.log; if (!G.length) return; let a = 0, b = G.length - 1; while (b - a > 1) { const m = a + b >> 1; G[m][0] <= t ? a = m : b = m; } const p = G[a], q = G[b], u = clamp((t - p[0]) / (q[0] - p[0] || 1), 0, 1); this.turn.L = p[1] + (q[1] - p[1]) * u; this.turn.R = p[2] + (q[2] - p[2]) * u; }
}
