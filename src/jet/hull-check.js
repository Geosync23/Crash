/* Is there metal between two points? The closed skin of a wreck as it lies, sorted into small boxes, so that nobody on foot goes through it.
   A sheet whose large pane is gone is a way through, as in walls.js; so is every gap where sheets have parted.
     const H = new Hull(S);  for (const _ of H.scan()) ...      a few milliseconds each
     H.count(a, b, skip)    sheets crossed on the straight line from a to b; skip(t): leave sheet t out
     H.first(a, b)          { t, u, n }: the first one, how far along (0 to 1) and its normal, or null
     H.closed(p)            is this place inside something: metal nearly all round it? */
const { hypot, min, max, floor, sin, cos } = Math, C = .7, key = (i, j, k) => (i + 512) * 1048576 + (j + 512) * 1024 + k + 512;
export class Hull {
  constructor(S) { this.S = S; this.cell = new Map(); this.mark = new Int32Array(S.nt); this.run = 0; }
  *scan() { const { S, cell } = this, { t: T, p: P, x0: X } = S; this.o = [P[0], P[1], P[2]]; const o = this.o;
    for (let t = 0; t < S.nt; t++) { if (t % 700 === 699) yield; if (S.kind[t] !== 0 || S.torn[t] & 8 && S.wide?.has(t)) continue; const a = T[t * 3] * 3, b = T[t * 3 + 1] * 3, c = T[t * 3 + 2] * 3; void X; let lo = [0, 0, 0], hi = [0, 0, 0], bad = false; for (let k = 0; k < 3; k++) { const u = min(P[a + k], P[b + k], P[c + k]) - o[k], v = max(P[a + k], P[b + k], P[c + k]) - o[k]; if (!(v - u < 6) || Math.abs(u) > 340) bad = true; lo[k] = floor(u / C); hi[k] = floor(v / C); } if (bad) continue;
      for (let i = lo[0]; i <= hi[0]; i++) for (let j = lo[1]; j <= hi[1]; j++) for (let k = lo[2]; k <= hi[2]; k++) { const q = key(i, j, k), L = cell.get(q); L ? L.push(t) : cell.set(q, [t]); } } }
  /* every sheet hit on the way, as fn(t, u) */
  along(a, b, fn) {
    const { S, o, cell, mark } = this, P = S.p, T = S.t, run = ++this.run, d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = hypot(...d), n = Math.ceil(l / .12) + 1; let last = -1;
    for (let s = 0; s <= n; s++) { const u = s / n, q = key(floor((a[0] + d[0] * u - o[0]) / C), floor((a[1] + d[1] * u - o[1]) / C), floor((a[2] + d[2] * u - o[2]) / C)); if (q === last) continue; last = q; const L = cell.get(q); if (!L) continue;
      for (const t of L) { if (mark[t] === run) continue; mark[t] = run; const A = T[t * 3] * 3, B = T[t * 3 + 1] * 3, D = T[t * 3 + 2] * 3, x = P[B] - P[A], y = P[B + 1] - P[A + 1], z = P[B + 2] - P[A + 2], X = P[D] - P[A], Y = P[D + 1] - P[A + 1], Z = P[D + 2] - P[A + 2], hx = d[1] * Z - d[2] * Y, hy = d[2] * X - d[0] * Z, hz = d[0] * Y - d[1] * X, det = x * hx + y * hy + z * hz; if (det < 1e-9 && det > -1e-9) continue; const f = 1 / det, sx = a[0] - P[A], sy = a[1] - P[A + 1], sz = a[2] - P[A + 2], v = f * (sx * hx + sy * hy + sz * hz); if (v < 0 || v > 1) continue; const qx = sy * z - sz * y, qy = sz * x - sx * z, qz = sx * y - sy * x, w = f * (d[0] * qx + d[1] * qy + d[2] * qz); if (w < 0 || v + w > 1) continue; const at = f * (X * qx + Y * qy + Z * qz); if (at >= 0 && at <= 1) fn(t, at, [y * Z - z * Y, z * X - x * Z, x * Y - y * X]); } }
  }
  count(a, b, skip) { let c = 0; this.along(a, b, t => { if (!skip || !skip(t)) c++; }); return c; }
  first(a, b) { let h = null; this.along(a, b, (t, u, n) => { if (!h || u < h.u) h = { t, u, n }; }); return h; }
  closed(p) { let c = 0; const y = p[1] + .35; for (let i = 0; i < 12; i++) { const a = i * .5236, h = i % 3 ? .35 : .9; if (this.count([p[0], y, p[2]], [p[0] + cos(a) * 5, y + h, p[2] + sin(a) * 5])) c++; } if (this.count([p[0], y, p[2]], [p[0], y + 5, p[2]])) c += 2; return c >= 11; }
}
