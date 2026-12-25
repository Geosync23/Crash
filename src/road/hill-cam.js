/* What the camera crew has to know about the hill (cam-host.js asks here on that map). The lens never goes into the hillside; the best places
   are out over the valley, at the height of the road, looking back at the slope. H is the RoadHost. */
import { along, across, spot, dirAt, height, EDGE, END } from './lay.js';
import { rise, wide, drop } from './hill.js';
const { abs, max, min, hypot, floor, cos, sin } = Math, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
/* a step to each side as well: beside a rock face the ground under the lens is not the problem, the face is */
export const ground = (x, z) => max(height(x, z), height(x + .9, z) - .5, height(x - .9, z) - .5, height(x, z + .9) - .5, height(x, z - .9) - .5);
export function level(x, z, q) { const g = ground(x, z); return q ? max(g, min(height(q.x, q.z), q.y) - 1) : g; }
export function axis(x, z) { const t = dirAt(along(x, z)); return [cos(t), sin(t)]; }
export const stand = (x, z) => { const s = along(x, z), d = across(x, z); return abs(d) > wide(s, d < 0 ? -1 : 1) + .5; };
export const far = p => abs(p[0]) > 640 || p[2] > 520 || p[2] < -470 || abs(along(p[0], p[2])) > END - 6 && abs(across(p[0], p[2])) < 30;
export function buried(a, x, y, z) { const l = hypot(x, z), n = clamp(floor(l / 6), 6, 22); for (let k = 1; k <= n; k++) { const t = k / (n + 1); if (height(a[0] + x * t, a[2] + z * t) > a[1] + y * t) return true; } return false; }
/* over the valley, level with the road or a little above; on foot at the rail; on top of the rock face */
export function spots(x, z, rings) {
  const L = [], s0 = along(x, z), d0 = across(x, z), low = rings[0] < 34; if (abs(d0) > 40) return L; for (const r of rings) for (const k of [-.8, -.4, 0, .4, .8]) { const s = clamp(s0 + r * k, 30 - END, END - 30); for (const q of [1, -1]) { const fall = drop(s, q) > 3, a = max(low ? 9 : 16, r * (1.02 - abs(k) * .5)), p = spot(s, q * (EDGE + a)), g = ground(p[0], p[2]); if (low) { const e = spot(s, q * (wide(s, q) + 1)); L.push([e[0], ground(e[0], e[2]) + 1.7, e[2]]); } if (fall && !low) L.push([p[0], max(g + 3, rise(s) + 2 + r * .13), p[2]]); else if (!fall) L.push([p[0], g + (low ? 1.7 : 3.4), p[2]]); } }
  return L;
}
export function all(H) { const { S } = H.get(), L = [], q = H.at(H.star()); for (let i = 0; i < S.NV; i++) { if (!S.mode[i] || !S.spec[i] || !(S.dr[i] || S.inv[i])) continue; const e = q ? hypot(S.P[i * 3] - q.x, S.P[i * 3 + 2] - q.z) : 0; if (e < 140) L.push([i, e - (S.inv[i] ? 200 : 0) - min(30, hypot(S.V[i * 3], S.V[i * 3 + 2])) * 2]); } return L.sort((a, b) => a[1] - b[1]).slice(0, 24).map(q => q[0]); }
export function about(H, S, hero, L) { const p = H.mid !== undefined ? [H.mid, 0, H.midz] : hero >= 0 ? [S.P[hero * 3], 0, S.P[hero * 3 + 2]] : spot(S.scene?.x ?? 0, 0); for (let i = 0; i < S.N; i++) if (S.mode[i] && abs(S.P[i * 3] - p[0]) < 150 + S.rad[i] && abs(S.P[i * 3 + 2] - p[2]) < 150 + S.rad[i] && S.kind[i] !== 'rail' && S.kind[i] !== 'tree') L.push(i); return L; }
/* one long flight along the queue, bend after bend. this: the studio */
export function line(c, q) {
  const s = this.s, sc = this.host.get().S.scene, x = along(q.x, q.z), a = clamp(sc?.n ? sc.x0 : x - 110, 40 - END, END - 130), b = clamp(sc?.n ? sc.x1 : x + 110, a, END - 40), w = max(90, b - a); if (!this.shot.name) { this.newShot('line'); this.shot.name = 'line'; s.x = clamp(x, a, b); s.d = { x: 1 }; s.to = 1; s.side = drop(s.x, 1) > drop(s.x, -1) ? 1 : -1; }
  if (s.x > a + w) s.to = -1; if (s.x < a) s.to = 1; const e = s.d; e.x += clamp(s.to - e.x, -c.rt * .35, c.rt * .35); s.x += e.x * c.rt * 11 * (c.speed < .3 ? .5 : 1); s.sd = (s.sd ?? s.side) + ((drop(clamp(s.x, 20 - END, END - 20), 1) > drop(clamp(s.x, 20 - END, END - 20), -1) ? 1 : -1) - (s.sd ?? s.side)) * min(1, c.rt * .5);
  const P = spot(s.x, s.sd * (9 + 3 * sin(c.real * .13))), L = spot(s.x + e.x * 27, 0); return { pos: [P[0], P[1] + 12 + 2 * sin(c.real * .2), P[2]], look: L, fov: 58, stiff: 3, turn: 40, quick: 3, loose: true };
}
