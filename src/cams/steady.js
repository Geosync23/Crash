/* Following something that moves, evenly, whatever the length of the frames.

     trail(x, a, b, rate, dt)   where something that eases after a target is now: it was at x, the target went from a to b in dt.
                                Exact for any dt. The usual x += (b - x) * (1 - exp(-rate * dt)) trails behind by a distance that depends
                                on the length of that one frame, and frames are never equally long: that is what makes a picture tremble.
     new Turn(rate)             the same for a direction in space:  .to(q, dt, cut) -> [x, y, z, w], q the attitude to follow. Two of them
                                in a row, so that neither the place nor the speed of the picture ever jumps.
     glide(s, dt, w)            brings s = { x, v } to nothing: critically damped, starts from rest
     new Gap()                  .to(x, step, dt, cut): x is the thing followed, [x, y, z], and step how far it should have come since the last picture.
                                Returns x, unless it has leapt (another car, another piece): then the place glides over, starting from rest
     new Clock()                .even(d) -> the time to go on by. Browsers report a long and a short frame in turn where the screen shows
                                them evenly; this hands out the average and pays back the difference a little at a time.            */
const { exp, hypot, sin, cos, atan2, abs, min, max } = Math;
export function trail(x, a, b, rate, dt) { if (!(dt > 1e-6)) return x; const e = exp(-rate * dt), v = (b - a) / dt; return b - ((a - x) * e + v / rate * (1 - e)); }
export function glide(s, dt, w) { const e = exp(-w * dt), q = (s.v + w * s.x) * dt; s.x = (s.x + q) * e; s.v = (s.v - w * q) * e; return s.x; }
const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const inv = q => [-q[0], -q[1], -q[2], q[3]], unit = q => { const l = hypot(...q) || 1; return q.map(v => v / l); };
/* a turn as a vector along its axis, as long as its angle, and back */
const vec = q => { const s = q[3] < 0 ? -1 : 1, l = hypot(q[0], q[1], q[2]), k = l < 1e-9 ? 2 : 2 * atan2(l, abs(q[3])) / l; return [q[0] * k * s, q[1] * k * s, q[2] * k * s]; };
const quat = v => { const a = hypot(...v), k = a < 1e-9 ? .5 : sin(a / 2) / a; return [v[0] * k, v[1] * k, v[2] * k, cos(a / 2)]; };
function step(x, a, b, rate, dt) { const e = exp(-rate * dt), old = vec(mul(a, inv(x))), d = vec(mul(b, inv(a))), k = (1 - e) / (rate * dt); return unit(mul(quat([0, 1, 2].map(i => -(old[i] * e + d[i] * k))), b)); }
export class Turn {
  constructor(rate) { this.rate = rate; }
  to(q, dt, cut) { if (cut || !this.x) { this.t = q.slice(); this.m = q.slice(); return this.x = q.slice(); } if (dt > 1e-6) { const m = step(this.m, this.t, q, this.rate, dt); this.x = step(this.x, this.m, m, this.rate, dt); this.m = m; this.t = q.slice(); } return this.x; }
}
export class Gap {
  constructor(most = 1.2, rate = 3) { this.most = most; this.rate = rate; this.g = [0, 1, 2].map(() => ({ x: 0, v: 0 })); this.was = null; }
  to(x, step, dt, cut) {
    const { g, was } = this; if (cut || !was) for (const q of g) q.x = q.v = 0; else { const d = [0, 1, 2].map(k => x[k] - was[k] - step[k]); /* what speed alone does not explain; braking hard for one picture explains a little */ if (hypot(...d) > this.most + hypot(...step) * .5) for (let k = 0; k < 3; k++) g[k].x -= d[k]; for (const q of g) glide(q, dt, this.rate); }
    this.was = [x[0], x[1], x[2]]; return [0, 1, 2].map(k => x[k] + g[k].x);
  }
}
export class Clock {
  constructor() { this.mean = 0; this.owed = 0; this.b = 0; }
  even(d, most = .05) {
    if (!this.mean) { this.mean = this.b = d; return d; } const { mean: M, b } = this; this.b = d;
    /* one long or short picture is no new pace; two in a row on the same side are */ const up = b > M * 1.35 && d > M * 1.35, down = b < M * .74 && d < M * .74; this.mean += up || down ? ((b + d) / 2 - M) * .5 : (max(M * .4, min(M * 2, d)) - M) * .08;
    let x = this.mean + this.owed * .1; this.owed += d - x;
    /* too far from the real time to be paid back unnoticed: some of it now. Time never stands still or runs backwards: springs would fly apart */ const lim = max(.05, this.mean * 1.5); if (abs(this.owed) > lim) { const y = x + (this.owed - (this.owed > 0 ? lim : -lim)) * .5; this.owed -= y - x; x = y; }
    const y = max(this.mean * .5, min(most, x)); this.owed = max(-.15, min(.15, this.owed + x - y)); return y;
  }
}
