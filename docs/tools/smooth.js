/* How evenly does the picture move? Runs inside the page (shot.mjs), without drawing, with uneven frame times like those of a phone:

     node docs/tools/shot.mjs jet /tmp/x "import('/docs/tools/smooth.js').then(m => m.suite([['orbit'], ['news'], ['cabin', 1]]))"

   suite(cams, { before(X), warm, sec, ts, phone }) -> one line each:
     phone: { draw: 16, step: 1.6 }   with the real pacer (src/pace.js) on an imitated phone: a picture takes that many ms to draw, a step of the physics
                                      that many, both with noise, the screen shows them 60 times a second. k: share of the speed wanted that is reached
     subj   how far the subject strays from an even path across the picture, in pixels of a picture 1000 high (middle, 95 %)
     turn   the same for the direction the camera looks in
     dist   the same for its distance to the subject, in centimetres
   A stray is the difference between one picture and the straight line, in time, between the one before and the one after. A smooth
   sweep gives almost nothing however fast it is; anything above a pixel or so can be seen as a tremble. Cuts are left out. */
import { Clock } from '../../src/cams/steady.js';
import { LONG, ASKED } from '../../src/pace.js';
const { hypot, abs, max, min, tan, PI, acos } = Math, q = (L, f) => L.length ? L.slice().sort((a, b) => a - b)[min(L.length - 1, L.length * f | 0)] : 0;
/* the aircraft as drawn: its middle, set back by the part of a step that is not over yet */
const jetAt = X => { const { S } = X.J, l = X.tape.on || X.G.calm >= 1.5 ? 0 : X.G.lag || 0, L = X.__core ||= X.craft.core(X.J), c = [0, 0, 0]; for (const n of L) for (let k = 0; k < 3; k++) c[k] += (S.p[n * 3 + k] - S.v[n * 3 + k] * l) / L.length; return c; };
/* a car as drawn; */
const driveAt = X => { const q = X.G.cars[0], c = q.centre(), v = q.vel(), l = X.G.lag || 0; return c.map((x, k) => x - v[k] * l); };
/* the ship as drawn: the middle of her plates */
const shipAt = X => { const { p, nn } = X.S; let a = 0, b = 0, c = 0, n = 0; for (let i = 0; i < nn; i += 40) { a += p[i * 3]; b += p[i * 3 + 1]; c += p[i * 3 + 2]; n++; } return [a / n, b / n, c / n]; };
/* the car of a train that the camera follows, as drawn */
const carAt = X => { const c = X.cams.hero(), l = c.still || c.soft ? 0 : X.cams.lag || 0; return [0, 1, 2].map(k => c.c[k] - c.V[k] * l); };
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
export function run(X, id, view, { sec = 5, ts, skip = .6, phone } = {}) {
  const C = X.camera || X.stage.camera, P = X.shown || (() => X.F ? jetAt(X) : X.M ? shipAt(X) : X.T ? carAt(X) : X.cams?.shown ? X.cams.shown() : driveAt(X)), L = []; X.setCam(id, view); if (ts) X.setTs(ts); seed = 7; X.G.noDraw = true; let t = 0;
  const draw = X.stage?.render; if (draw) X.stage.render = () => { };
  /* an imitated phone: the clock of the page stands still except for what drawing and stepping cost */
  const T = X.S || X.M || X.T, st = X.J && X.F ? X.J.S : X.T || X.M || X.S || X.W, name = st?.step ? 'step' : 'once', G = X.G, real = performance.now, was = [G.locked, G.paced]; let vt = real.call(performance), last = vt, sim = 0, wall = 0, one = null, undo = null; void T;
  if (phone) { const clock = new Clock(), noise = () => Math.exp((rnd() + rnd() + rnd() - 1.5) * .7) * (rnd() < .02 ? 2.2 : 1), f = st[name], own = Object.hasOwn(st, name); st[name] = function (...a) { vt += phone.step * noise(); return f.apply(this, a); }; performance.now = () => vt; G.locked = false; G.paced = true; const most = G.tsUser === 'auto' ? LONG : ASKED;
    one = () => { const start = vt, d = min(most, (start - last) / 1000 || .016); last = start; const dt = clock.even(d, most), s0 = st.time; X.tick(dt); sim += (st.time ?? 0) - (s0 ?? 0); wall += dt; vt += phone.draw * (.85 + .3 * rnd()); vt = Math.ceil(vt / 16.667) * 16.667; return dt; }; undo = () => { delete performance.now; if (own) st[name] = f; else delete st[name]; [G.locked, G.paced] = was; }; }
  while (t < sec + skip) { let dt; if (one) dt = one(); else { dt = .012 + .028 * rnd() ** 2; X.tick(dt); } t += dt; if (t < skip) continue; C.updateMatrixWorld(); const p = P(), v = C.position.clone().set(p[0], p[1], p[2]), d = v.distanceTo(C.position), k = 500 / tan(C.fov * PI / 360); v.applyMatrix4(C.matrixWorldInverse); L.push({ t, x: v.x / -v.z * k, y: v.y / -v.z * k, d, q: C.quaternion.clone(), k, p: C.position.clone(), front: v.z < 0 }); }
  undo?.(); X.G.noDraw = false; if (draw) X.stage.render = draw; const A = [], B = [], D = []; let cuts = 0;
  for (let i = 1; i + 1 < L.length; i++) { const [a, b, c] = [L[i - 1], L[i], L[i + 1]], u = (b.t - a.t) / (c.t - a.t), m = (x, y) => x + (y - x) * u; const w = 2 * acos(min(1, abs(a.q.dot(b.q)))), w2 = 2 * acos(min(1, abs(b.q.dot(c.q)))); if (max(w / (b.t - a.t), w2 / (c.t - b.t)) > 5 || abs(a.d - b.d) > 4 + a.d * .1 || abs(c.d - b.d) > 4 + b.d * .1) { cuts++; continue; } if (a.front && b.front && c.front) A.push(hypot(b.x - m(a.x, c.x), b.y - m(a.y, c.y))); B.push(2 * acos(min(1, abs(b.q.dot(a.q.clone().slerp(c.q, u))))) * b.k); D.push(abs(b.d - m(a.d, c.d)) * 100); }
  const f = L => [+q(L, .5).toFixed(2), +q(L, .95).toFixed(2)]; return { cam: id + ':' + view, subj: f(A), turn: f(B), dist: f(D), cuts, ...(phone ? { k: +(sim / wall).toFixed(2), fps: +(L.length / sec).toFixed(0) } : {}) };
}
export function suite(cams, { before, warm = 1, sec = 5, ts, phone } = {}) { const X = window.__jet || window.__ship || window.__road || window.__train || window.__tl, out = []; before?.(X); X.G.noDraw = true; for (let t = 0; t < warm; t += 1 / 30) X.tick(1 / 30); for (const [id, v = 0] of cams) out.push(run(X, id, v, { sec, ts, phone })); return out; }
