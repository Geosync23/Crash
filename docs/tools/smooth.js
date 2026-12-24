/* How evenly does the picture move? Runs inside the page (shot.mjs), without drawing, with uneven frame times like those of a phone:

     node docs/tools/shot.mjs jet /tmp/x "import('/docs/tools/smooth.js').then(m => m.suite([['orbit'], ['news'], ['cabin', 1]]))"

   suite(cams, { before(X), warm, sec, ts }) -> one line each:
     subj   how far the subject strays from an even path across the picture, in pixels of a picture 1000 high (middle, 95 %)
     turn   the same for the direction the camera looks in
     dist   the same for its distance to the subject, in centimetres
   A stray is the difference between one picture and the straight line, in time, between the one before and the one after. A smooth
   sweep gives almost nothing however fast it is; anything above a pixel or so can be seen as a tremble. Cuts are left out. */
const { hypot, abs, max, min, tan, PI, acos } = Math, q = (L, f) => L.length ? L.slice().sort((a, b) => a - b)[min(L.length - 1, L.length * f | 0)] : 0;
/* the ship as drawn: the middle of her plates */
const shipAt = X => { const { p, nn } = X.S; let a = 0, b = 0, c = 0, n = 0; for (let i = 0; i < nn; i += 40) { a += p[i * 3]; b += p[i * 3 + 1]; c += p[i * 3 + 2]; n++; } return [a / n, b / n, c / n]; };
/* the car of a train that the camera follows, as drawn */
const carAt = X => { const c = X.cams.hero(), l = c.still || c.soft ? 0 : X.cams.lag || 0; return [0, 1, 2].map(k => c.c[k] - c.V[k] * l); };
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
export function run(X, id, view, { sec = 5, ts, skip = .6 } = {}) {
  const C = X.camera || X.stage.camera, P = X.shown || (() => X.F ? X.F.pos : X.M ? shipAt(X) : X.T ? carAt(X) : X.cams.shown()), L = []; X.setCam(id, view); if (ts) X.setTs(ts); seed = 7; X.G.noDraw = true; let t = 0;
  const draw = X.stage?.render; if (draw) X.stage.render = () => { };
  while (t < sec + skip) { const dt = .012 + .028 * rnd() ** 2; X.tick(dt); t += dt; if (t < skip) continue; C.updateMatrixWorld(); const p = P(), v = C.position.clone().set(p[0], p[1], p[2]), d = v.distanceTo(C.position), k = 500 / tan(C.fov * PI / 360); v.applyMatrix4(C.matrixWorldInverse); L.push({ t, x: v.x / -v.z * k, y: v.y / -v.z * k, d, q: C.quaternion.clone(), k, p: C.position.clone(), front: v.z < 0 }); }
  X.G.noDraw = false; if (draw) X.stage.render = draw; const A = [], B = [], D = []; let cuts = 0;
  for (let i = 1; i + 1 < L.length; i++) { const [a, b, c] = [L[i - 1], L[i], L[i + 1]], u = (b.t - a.t) / (c.t - a.t), m = (x, y) => x + (y - x) * u; const w = 2 * acos(min(1, abs(a.q.dot(b.q)))), w2 = 2 * acos(min(1, abs(b.q.dot(c.q)))); if (max(w / (b.t - a.t), w2 / (c.t - b.t)) > 5 || abs(a.d - b.d) > 4 + a.d * .1 || abs(c.d - b.d) > 4 + b.d * .1) { cuts++; continue; } if (a.front && b.front && c.front) A.push(hypot(b.x - m(a.x, c.x), b.y - m(a.y, c.y))); B.push(2 * acos(min(1, abs(b.q.dot(a.q.clone().slerp(c.q, u))))) * b.k); D.push(abs(b.d - m(a.d, c.d)) * 100); }
  const f = L => [+q(L, .5).toFixed(2), +q(L, .95).toFixed(2)]; return { cam: id + ':' + view, subj: f(A), turn: f(B), dist: f(D), cuts };
}
export function suite(cams, { before, warm = 1, sec = 5, ts } = {}) { const X = window.__jet || window.__ship || window.__road || window.__train || window.__tl, out = []; before?.(X); X.G.noDraw = true; for (let t = 0; t < warm; t += 1 / 30) X.tick(1 / 30); for (const [id, v = 0] of cams) out.push(run(X, id, v, { sec, ts })); return out; }
