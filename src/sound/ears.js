/* What all modes listen for in the same way.
     hooked(S, ear)      from now on ear.ev also gets the blasts of this shell or simulation (once per object)
     sirens(E, R, t)     the emergency services of rescue R on their way, at simulated time t
     within(cam, c, m, len, wide)   0..1: is the camera inside a body with centre c, axes m (3 x 3, row by row, x along it)                     */
const DONE = new WeakSet(), { abs, sqrt, max, min, sin } = Math, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export function hooked(S, ear) { if (DONE.has(S)) return; DONE.add(S); const b = S.blast; if (!b) return; S.blast = function (x, y, z, r, pw, ...a) { if (ear.ev.length < 40) ear.ev.push([ear.now(), 'blast', x, y, z, r, pw]); return b.call(this, x, y, z, r, pw, ...a); }; }
export function sirens(E, R, t) { const up = R && R.active, a = up && R.cars?.[0], s = up ? t - R.t0 : -1, t1 = a ? a.path ? a.path.t1 : a.t1 ?? 12 : 0, near = s > 0 ? clamp(s / max(4, t1 * .8)) ** 1.5 * clamp((t1 + 7 - s) / 6) : 0; E.bed('siren0', .16 * near, .97 + .03 * sin(s * .4), -.5); E.bed('siren1', .10 * near * clamp((s - 4) / 6), 1.02, .5); }
export function within(cam, c, m, len, wide) { const x = cam[0] - c[0], y = cam[1] - c[1], z = cam[2] - c[2], a = x * m[0] + y * m[3] + z * m[6], w = sqrt(max(0, x * x + y * y + z * z - a * a)); return abs(a) < len / 2 ? clamp((wide - w) / .25) : 0; }
