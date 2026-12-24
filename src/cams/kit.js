/* Small tools every camera uses: springs that never overshoot, a head that never turns too fast, and a few formulas.

     spring(s, x, w, dt)        moves s = { x, v } towards x. w: how quick, 2 is lazy, 6 brisk. Critically damped.
     new Mount()                the thing that really carries the lens; styles only say where they would like to be
       .to(shot, dt, cut)       shot: { pos, look, fov, roll, vel, stiff, turn, up }. Afterwards .p .d .f .r .u are what to use
     noise(t, k)                a slow, smooth wobble for hand-held pictures, -1 .. 1
   Positions are plain arrays [x, y, z], angles radians, fields of view degrees. No graphics library in here. */
export const { sin, cos, tan, atan, atan2, asin, acos, hypot, abs, min, max, exp, PI, floor, sqrt, sign } = Math;
export const D = PI / 180;
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const mix = (a, b, t) => a + (b - a) * t;
export const soft = t => { t = clamp(t); return t * t * (3 - 2 * t); };
export const near = a => atan2(sin(a), cos(a));
export const dist = (a, b) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const flat = (a, b) => hypot(a[0] - b[0], a[2] - b[2]);
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const blend = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export const noise = (t, k) => (sin(t * 1.31 + k) + .6 * sin(t * 2.17 + k * 2.3) + .4 * sin(t * 3.73 + k * 4.1)) / 2;

export function spring(s, x, w, dt, vmax = 1e9) {
  /* exact for any length of step, so a slow phone and a fast one see the same move */
  const e = exp(-w * dt), d = s.x - x, q = (s.v + w * d) * dt, was = s.x;
  s.x = x + (d + q) * e; s.v = (s.v - w * q) * e;
  const lim = vmax * dt;
  if (abs(s.x - was) > lim) { s.x = was + sign(s.x - was) * lim; s.v = sign(s.v || s.x - was) * vmax; }
  return s.x;
}
/* first-order easing, for things nobody watches directly */
export const ease = (a, b, rate, dt) => a + (b - a) * (1 - exp(-rate * dt));

export class Mount {
  constructor() {
    this.p = [0, 0, 0]; this.d = [1, 0, 0]; this.f = 45; this.r = 0; this.u = [0, 1, 0];
    this.x = [{ x: 0, v: 0 }, { x: 0, v: 0 }, { x: 0, v: 0 }]; this.yaw = { x: 0, v: 0 }; this.pit = { x: 0, v: 0 }; this.zoom = { x: 45, v: 0 }; this.lean = { x: 0, v: 0 };
    this.fresh = true;
  }
  to(q, dt, cut) {
    cut ||= this.fresh; this.fresh = false;
    const { x, p } = this, ride = q.vel || [0, 0, 0], w = q.stiff ?? 4;
    if (cut) for (let k = 0; k < 3; k++) { x[k].x = q.pos[k]; x[k].v = 0; }
    else for (let k = 0; k < 3; k++) { x[k].x += ride[k] * dt; spring(x[k], q.pos[k], w, dt); } /* goes along with its subject, eases only the framing */
    for (let k = 0; k < 3; k++) p[k] = x[k].x;
    const dx = q.look[0] - p[0], dy = q.look[1] - p[1], dz = q.look[2] - p[2], flat = hypot(dx, dz);
    const pitch = atan2(dy, flat); let yaw = flat > .02 ? atan2(dz, dx) : this.yaw.x;
    const zoom = clamp(this.zoom.x / 45, .12, 1), quick = q.quick ?? 6, turn = (q.turn ?? 60) * D * max(zoom, .25);
    if (cut) { this.yaw.x = yaw; this.pit.x = pitch; this.yaw.v = this.pit.v = 0; this.zoom.x = q.fov; this.zoom.v = 0; this.lean.x = q.roll || 0; this.lean.v = 0; this.a1 = undefined; }
    else {
      yaw = this.yaw.x + near(yaw - this.yaw.x);
      /* follow what moves evenly without trailing behind it: aim a little ahead by the speed at which the aim itself moves */
      const ry = this.a1 === undefined ? 0 : clamp(near(yaw - this.a1) / max(dt, 1e-3), -turn, turn), rp = this.b1 === undefined ? 0 : clamp((pitch - this.b1) / max(dt, 1e-3), -turn, turn);
      this.ry = ease(this.ry || 0, ry, 5, dt); this.rp = ease(this.rp || 0, rp, 5, dt);
      const k = 2 / quick; spring(this.yaw, yaw + this.ry * k, quick, dt, turn); spring(this.pit, pitch + this.rp * k, quick, dt, turn);
      spring(this.zoom, q.fov, q.zoomer ?? 2.4, dt); spring(this.lean, q.roll || 0, 3, dt);
    }
    if (cut) this.ry = this.rp = 0; this.a1 = cut ? yaw : yaw; this.b1 = pitch;
    this.f = this.zoom.x; this.r = this.lean.x; this.u = q.up || [0, 1, 0];
    const c = cos(this.pit.x); this.d = [cos(this.yaw.x) * c, sin(this.pit.x), sin(this.yaw.x) * c];
  }
  /* carry on from wherever another camera has left the lens */
  from(p, d, f) { for (let k = 0; k < 3; k++) { this.x[k].x = this.p[k] = p[k]; this.x[k].v = 0; } this.yaw.x = atan2(d[2], d[0]); this.pit.x = asin(clamp(d[1], -1, 1)); this.yaw.v = this.pit.v = 0; this.zoom.x = f; this.zoom.v = 0; this.a1 = this.b1 = undefined; this.ry = this.rp = 0; this.fresh = false; }
}
/* the lens that makes something of width w at distance d fill `part` of the narrower side that matters */
export const lens = (w, d, part, aspect) => clamp(2 * atan(w / (2 * part * max(d, .5) * clamp(aspect, .5, 1.8))) / D, 2.2, 78);
