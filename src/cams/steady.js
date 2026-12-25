/* Following something that moves, evenly, whatever the length of the frames.

     trail(x, a, b, rate, dt)   where something that eases after a target is now: it was at x, the target went from a to b in dt.
                                Exact for any dt. The usual x += (b - x) * (1 - exp(-rate * dt)) trails behind by a distance that depends
                                on the length of that one frame, and frames are never equally long: that is what makes a picture tremble.
     new Turn(rate)             the same for a direction in space:  .to(q, dt, cut) -> [x, y, z, w], q the attitude to follow. Two of them
                                in a row, so that neither the place nor the speed of the picture ever jumps.
     glide(s, dt, w)            brings s = { x, v } to nothing: critically damped, starts from rest
     new Clock()                .even(d) -> the time to go on by. Browsers report a long and a short frame in turn where the screen shows
                                them evenly; this hands out the average and pays back the difference a little at a time.            */
const { exp, hypot, sin, cos, atan2, abs, min } = Math;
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
export class Clock {
  constructor() { this.mean = 0; this.owed = 0; }
  even(d, most = .05) { if (!this.mean || d > .045 && this.mean < .03) { this.mean = d; this.owed = 0; return d; } this.mean += (d - this.mean) * .08; const x = this.mean + this.owed * .06; this.owed += d - x; if (abs(this.owed) > .06) { const all = this.owed; this.owed = 0; return min(most, x + all); } return x; }
}
