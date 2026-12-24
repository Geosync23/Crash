/* checkSpec(spec) returns a list of faults, empty when the vehicle is sound. See tools/road/test.mjs. */
import { bind, carry } from './cage.js';
export function checkSpec(v, E = [], tag = '') {
  const C = v.cage, n = C.m.length, bad = s => E.push(`${tag}${v.id} ${v.kind} ${v.name} (${v.look.sub || v.look.type}): ${s}`), near = (a, b, e) => Math.abs(a - b) <= e;
  const fin = (o, d = 0) => { if (typeof o === 'number') return Number.isFinite(o); if (o && typeof o === 'object' && d < 9) { for (const k in o) if (k !== 'tows' && !fin(o[k], d + 1)) return false; } return true; };
  if (!fin(v)) bad('has a number that is not finite');
  for (const k of ['kind', 'name', 'color', 'price', 'L', 'W', 'H', 'mass', 'inertia', 'cg', 'wheels', 'cage', 'hulls', 'parts', 'panes', 'seats', 'load']) if (v[k] == null) bad('lacks ' + k);
  if (n < 16 || n > 48) bad('cage of ' + n + ' points');
  if (C.p.length !== n * 3 || C.links.length !== C.stiff.length * 2) bad('cage arrays do not match');
  let M = 0; const c = [0, 0, 0]; for (let i = 0; i < n; i++) { if (!(C.m[i] > 0)) bad('cage point without mass'); M += C.m[i]; for (let k = 0; k < 3; k++) c[k] += C.m[i] * C.p[i * 3 + k]; }
  if (!near(M, v.mass, v.mass * 1e-3)) bad(`cage weighs ${M}, spec says ${v.mass}`);
  for (let k = 0; k < 3; k++) if (!near(c[k] / M, v.cg[k], .02)) bad(`centre of mass off by ${(c[k] / M - v.cg[k]).toFixed(3)} on axis ${k}`);
  let pm = 0; for (const p of v.parts) pm += p.m; pm += 75 * v.seats.filter(s => s.who).length; if (pm > v.mass * .96) bad(`parts and people weigh ${pm | 0} of ${v.mass | 0}`);
  const seen = new Set(); for (let i = 0; i < C.links.length; i++) { if (C.links[i] >= n) bad('link to nowhere'); seen.add(C.links[i]); } if (seen.size !== n) bad('loose cage points');
  for (let i = 0; i < C.stiff.length; i++) { const a = C.links[i * 2] * 3, b = C.links[i * 2 + 1] * 3; if (Math.hypot(C.p[a] - C.p[b], C.p[a + 1] - C.p[b + 1], C.p[a + 2] - C.p[b + 2]) < .08) bad(`link ${i} is too short`); }
  const inHull = (x, y, z, e) => v.hulls.some(h => Math.abs(x - h.c[0]) <= h.h[0] + e && Math.abs(y - h.c[1]) <= h.h[1] + e && Math.abs(z - h.c[2]) <= h.h[2] + e);
  if (v.hulls.length < 1 || v.hulls.length > 7) bad(v.hulls.length + ' hulls');
  for (let i = 0; i < n; i++) { const [x, y, z] = C.p.subarray(i * 3, i * 3 + 3); if (Math.abs(x) > v.L / 2 + .02 || Math.abs(z) > v.W / 2 + .02 || y < 0 || y > v.H + .02) bad(`cage point ${i} outside the body (${x.toFixed(2)} ${y.toFixed(2)} ${z.toFixed(2)})`); if (!inHull(x, y, z, .14)) bad(`cage point ${i} outside the hulls (${x.toFixed(2)} ${y.toFixed(2)} ${z.toFixed(2)})`); }
  for (const h of v.hulls) { if (h.cage.length !== 8 || h.cage.some(k => k >= n)) bad('hull corners not bound'); if (h.c[1] - h.h[1] < .02) bad('hull touches the road'); }
  for (const p of v.parts) {
    if (!(p.m > 0) || !(p.hold > 0) || !(p.price >= 0)) bad(p.name + ' without mass, hold or price');
    if (p.cage.length !== 4 || new Set(p.cage).size !== 4 || p.cage.some(k => k >= n)) bad(p.name + ' not bound to four points');
    const d = Math.hypot(...[0, 1, 2].map(k => C.p[p.cage[0] * 3 + k] - p.c[k])); if (d > (v.kind === 'trailer' || v.kind === 'semi' || v.kind === 'bus' ? 3.4 : 2.1)) bad(`${p.name} is ${d.toFixed(2)} m from the cage`);
    if (p.wheel == null && Math.abs(p.c[0]) > v.L / 2 + .5) bad(p.name + ' outside the vehicle');
  }
  for (const p of v.panes) if (p.cage.length !== 4 || !(p.strength > 0) || Math.hypot(...p.u) < .01 || Math.hypot(...p.v) < .01) bad(p.name + ' pane is broken before the crash');
  if (v.kind !== 'trailer' && v.seats.filter(s => s.driver).length !== 1) bad('needs exactly one driver');
  if (!v.wheels.length) bad('no wheels'); for (const w of v.wheels) if (Math.abs(w.x) > v.L / 2 || !(w.r > .1)) bad('odd wheel');
  // binding is exact at rest and rigid
  const o = [0, 0, 0]; for (const p of v.parts) { const b = bind(C, ...p.c); carry(C.p, b, o); if (Math.hypot(o[0] - p.c[0], o[1] - p.c[1], o[2] - p.c[2]) > .004) bad(p.name + ' does not bind exactly'); }
  if (v.parts.length > 118) bad(v.parts.length + ' parts');
  if (v.tows) { if (!v.hitch || !v.tows.hitch) bad('coupling missing'); checkSpec(v.tows, E, tag + 'towed by '); }
  return E;
}
