// What a person can bump into, and the way round it. No rendering.
//
//   const N = new Nav(cargo)
//   N.boxes(room)            solid boxes of a room in the ship's axes, found once: furniture, inner walls, the bulkhead beside each door, the
//                            deck round each hatch, window posts. { x,y,z, c,s (yaw), hx,hy,hz, R, it: the item it belongs to or null, leaf }
//   N.live(b)                still there? (furniture that has floated off is loose cargo, an open cabin door is no obstacle)
//   N.steer(room, key, seeds, p, y, out)   next point on the way to the seeds [[x, z], ...] for somebody at p whose body is at height y;
//                            false when there is no way. Fields are kept per goal and height and refreshed every few seconds
//   N.shell(x, y, z, out)    how deep a point outside any room is inside the hull or the deckhouses, and the shortest way out: out.nx, ny, nz
import { half, sheer, reach, Y, WL } from './ship.js';
import { LINKS, HX, HZ } from './ways.js';
const { abs, min, max, floor, ceil, hypot, cos, sin } = Math, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const SKIP = new Set(['setting', 'decant', 'paint', 'pots', 'pipes', 'chand', 'coaming', 'ladderA', 'ladderB', 'grating', 'lampd', 'navR', 'navG', 'stairs', 'shaft', 'prop', 'rudder', 'anchor', 'lampf', 'scanner', 'pipe', 'rail', 'lifering']);
const CELL = .25, INNER = { t0: [], t1: [-15.33, -11.67, -4.75], t2: [2.25, 9.4], t3: [17.5], upper: [-8, -1.5, 4.1], suites: [-13.5] };
const rec = (x, y, z, yaw, hx, hy, hz, it = null, leaf = false) => ({ x, y, z, c: cos(yaw), s: sin(yaw), hx, hy, hz, R: hypot(hx, hy, hz), it, leaf });
export class Nav {
  constructor(cargo) { this.K = cargo; this.T = cargo.sim; this.B = {}; this.F = new Map(); this.G = {}; }
  live(b) { const c = b.it; return !c || (b.leaf ? !c.on && !(c.tOpen >= 0) : !c.on); }
  boxes(r) {
    if (this.B[r.id]) return this.B[r.id]; const L = this.B[r.id] = []; for (const c of this.K.items) { if (c.up || c.person || c.room !== r || SKIP.has(c.type) || c.how === 'ceil') continue; const [x, y, z] = c.x, [a, b, d] = c.h, C = cos(c.yaw), S = sin(c.yaw), put = (ox, oy, hx, hy, hz) => L.push(rec(x + ox * C, y + oy, z - ox * S, c.yaw, hx, hy, hz, c)); if (c.type === 'panelD') { put(-.7, 0, .25, b, .03); put(.7, 0, .25, b, .03); put(0, 1.05, .45, .12, .03); } else if (c.type === 'leaf') L.push(rec(x, y, z, c.yaw, a, b, d, c, true)); else if (c.type === 'stair2') for (let i = 0; i < 4; i++) { const t = (i + 1) * .32; put(-1.05 + i * .7, -b + t, .35, t, .95); } else if (c.type === 'rtable' || c.type === 'ltable' || c.type === 'plant') put(0, 0, a * .8, b, d * .8); else put(0, 0, a, b, d); }
    const h = (r.y1 - r.y0) / 2 + .1, my = (r.y0 + r.y1) / 2; if (r.y1 > 50) return L; for (const x of INNER[r.id] || []) { const w = reach(r, x, my) + .3, g = r.id === 'suites' ? 0 : r.id === 'upper' ? 2.12 : half(x, Y.main) * .36, m = (w - g) / 2; for (const s of [-1, 1]) L.push(rec(x, my, s * (g + m), 0, .04, h, m)); }
    for (const l of LINKS) { if (l.a !== r.id && l.b !== r.id) continue; const [x, y, z] = l.c; if (l.ax === 'x') { const o = l.h[2], top = y + l.h[1], u = (r.y1 + .1 - top) / 2; for (const s of [-1, 1]) L.push(rec(x, my, z + s * (o + .6), 0, .05, h, .6)); if (u > .02) L.push(rec(x, top + u, z, 0, .05, u, o)); } else { for (const s of [-1, 1]) { L.push(rec(x, y, z + s * (HZ + .5), 0, HX + 1, .05, .5)); L.push(rec(x + s * (HX + .5), y, z, 0, .5, .05, HZ)); } } }
    return L;
  }
  // ---- ways round: distance over a grid of the room's floor plan, spreading from the goal
  field(r, key, seeds, y) {
    const lv = Math.round(y / .4), id = r.id + '|' + key + '|' + lv, now = this.T.time, old = this.F.get(id); if (old && now - old.t < 4 && now >= old.t) return old; const nx = ceil((r.x1 - r.x0) / CELL), wz = 6.25, nz = ceil(2 * wz / CELL), n = nx * nz, f = old || { x0: r.x0, z0: -wz, nx, nz, d: new Uint16Array(n), b: new Uint8Array(n) }; f.t = now; f.b.fill(0); f.d.fill(65535); this.F.set(id, f);
    for (let i = 0; i < nx; i++) { const w = reach(r, r.x0 + (i + .5) * CELL, y) - .2; for (let k = 0; k < nz; k++) if (abs(-wz + (k + .5) * CELL) > w) f.b[k * nx + i] = 1; }
    for (const b of this.boxes(r)) { if (!this.live(b) || b.leaf || b.y + b.hy < y - .4 || b.y - b.hy > y + .25) continue; const g = .19, R = hypot(b.hx, b.hz) + g, i0 = max(0, floor((b.x - R - r.x0) / CELL)), i1 = min(nx - 1, floor((b.x + R - r.x0) / CELL)), k0 = max(0, floor((b.z - R + wz) / CELL)), k1 = min(nz - 1, floor((b.z + R + wz) / CELL)); for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) { const dx = r.x0 + (i + .5) * CELL - b.x, dz = -wz + (k + .5) * CELL - b.z; if (abs(dx * b.c - dz * b.s) < b.hx + g && abs(dx * b.s + dz * b.c) < b.hz + g) f.b[k * nx + i] = 1; } }
    const Q = this.Q ||= new Int32Array(8192); let h = 0, t = 0; const M = Q.length - 1; for (const [x, z] of seeds) { const i = clamp(floor((x - r.x0) / CELL), 0, nx - 1), k = clamp(floor((z + wz) / CELL), 0, nz - 1); for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) { const I = i + a, K = k + c; if (I < 0 || K < 0 || I >= nx || K >= nz) continue; const q = K * nx + I; if (f.d[q]) { f.d[q] = 0; Q[t++ & M] = q; } } }
    while (h !== t && t - h < M) { const q = Q[h++ & M], i = q % nx, k = q / nx | 0, d = f.d[q]; for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) { if (!a && !c) continue; const I = i + a, K = k + c; if (I < 0 || K < 0 || I >= nx || K >= nz) continue; const u = K * nx + I, e = d + (a && c ? 7 : 5); if (f.b[u] || e >= f.d[u] || (a && c && (f.b[k * nx + I] || f.b[K * nx + i]))) continue; f.d[u] = e; Q[t++ & M] = u; } } return f;
  }
  steer(r, key, seeds, p, y, out) {
    const f = this.field(r, key, seeds, y), { nx, nz, d } = f; let i = clamp(floor((p[0] - f.x0) / CELL), 0, nx - 1), k = clamp(floor((p[2] - f.z0) / CELL), 0, nz - 1), q = k * nx + i; if (d[q] === 65535) { let b = 65535, n = -1; for (let e = 1; e < 6 && n < 0; e++) for (let c = -e; c <= e; c++) for (let a = -e; a <= e; a++) { if (max(abs(a), abs(c)) !== e) continue; const I = i + a, K = k + c; if (I < 0 || K < 0 || I >= nx || K >= nz) continue; const u = K * nx + I; if (d[u] < b) { b = d[u]; n = u; } } if (n < 0) return false; q = n; out[0] = f.x0 + (n % nx + .5) * CELL; out[1] = f.z0 + ((n / nx | 0) + .5) * CELL; out[2] = b / 5 * CELL; return true; }
    out[2] = d[q] / 5 * CELL; for (let s = 0; s < 3 && d[q]; s++) { i = q % nx; k = q / nx | 0; let b = d[q], n = q; for (let c = -1; c < 2; c++) for (let a = -1; a < 2; a++) { const I = i + a, K = k + c; if (I < 0 || K < 0 || I >= nx || K >= nz) continue; const u = K * nx + I; if (d[u] < b) { b = d[u]; n = u; } } if (n === q) break; q = n; } out[0] = f.x0 + (q % nx + .5) * CELL; out[1] = f.z0 + ((q / nx | 0) + .5) * CELL; return true;
  }
  // ---- from outside: hull and deckhouses as closed bodies
  shell(x, y, z, o) {
    if (x < -33.2 || x > 34 || abs(z) > 7 || y > 16.2 || y < -.2) return 0; const s = z < 0 ? -1 : 1, X = clamp(x, -33, 29.9), dk = sheer(X); let w = 0, x0 = -33, x1 = 30, top = 0; if (y < dk) { w = half(X, max(.3, y)); top = dk - y; x1 = 30 + (y > WL ? 4.4 * ((y - WL) / 5.6) ** 1.25 : 0); if (x > 24) w = half(clamp(x - (x1 - 30) * clamp((x - 17) / 13), -33, 29.9), max(.3, y)); if (x > -20.85 && x < 16) top = 9; } else if (y < Y.boat) { x0 = -20.85; x1 = 16; w = min(6.2, half(X, 9) - .03); top = x > -13.5 && x < 12.8 && abs(z) < 4 ? 9 : Y.boat - y; } else if (y < Y.bridge) { x0 = -13.5; x1 = 12.6; w = 4.27; top = x > 7.7 && abs(z) < 4 ? 9 : Y.bridge - y; } else { x0 = 7.7; x1 = 13; w = 4.3; top = Y.top - y; }
    let d = w - abs(z); if (d <= 0 || x < x0 || x > x1) return 0; o.nx = 0; o.ny = 0; o.nz = s; if (x1 - x < d) { d = x1 - x; o.nx = 1; o.nz = 0; } if (x - x0 < d) { d = x - x0; o.nx = -1; o.nz = 0; } if (top < d && top < 1) { d = top; o.nx = 0; o.nz = 0; o.ny = 1; } return d;
  }
}
