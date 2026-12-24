// What keeps loose things inside. Seats, bags and people are swept against the sheets of the shell from where they are to
// where they are going, while the sheet itself moves, so speed does not matter: closed metal stops them, takes the blow and
// dents. They get out where sheets have parted wide enough, or where a large pane has gone.
//   const W = new Walls(S, J)     W.begin(T, items, late) before the cargo moves, after the shell has moved for T seconds
//   W.end(T, items) once the cargo has moved: whatever went through metal on the way is put back and slowed down
// Once a picture is enough, because the whole way is looked at and not only its end.
const INSIDE = /^(cabin|bay|bin|ceil|cock|boom|hold)$/, { abs, min, max, sqrt, floor, hypot } = Math, SLOTS = 4096, MAXC = 220;
const HEAVY = { turb: 1500, bfan: 900, core: 1500, fan: 700, apu: 900, batt: 1500, row3: 60, seat: 90, sofa: 90, wall: 90, cdoor: 120, lav: 70, uld: 130 }; // kg in a cubic metre of its box
export class Walls {
  constructor(S, J) { this.S = S; this.J = J; this.P0 = new Float64Array(S.maxN * 3); this.n0 = 0; this.t0 = -1; this.head = new Int32Array(SLOTS); this.next = new Int32Array(60000); this.tri = new Int32Array(60000); this.stamp = new Int32Array(S.t.length / 3); this.mark = 0; this.box = new Float32Array(this.stamp.length * 6); this.cand = new Int32Array(MAXC); this.D = [0, 0, 0]; this.lo = [0, 0, 0]; this.hi = [0, 0, 0]; this.h = new Float64Array(4); this.E = new Float64Array(24); this.near = []; this.way = { p: null, v: [0, 0, 0] }; this.l = [0, 0, 0]; this.g = [0, 0, 0]; this.cell = S.gap > .4 ? 1.1 : .62; this.hits = 0; }
  static size(c) { const a = c.h, lo = min(...a), hi = max(...a), mid = a[0] + a[1] + a[2] - lo - hi; c.wr = min(.62, max(.035, (lo + mid) * .42)); c.kg = c.mass || max(.3, min(900, 8 * a[0] * a[1] * a[2] * (HEAVY[c.type] || 220))); }
  // where the shell was a moment ago; new nodes were where the node they split from was
  begin(T, items, late) {
    const { S, P0, D, lo, hi } = this, p = S.p, v = S.v, n = S.nn; let any = false; for (const c of items) if (c.on && !c.asleep && !(c.person && !c.person.body.on)) { any = true; break; }
    if (!any || !(T > 0)) { this.n0 = 0; return; }
    if (!this.n0 || S.time - this.t0 > T * 1.5 + 1e-6 || abs(P0[0] - p[0]) > 60) for (let i = 0; i < n * 3; i++) P0[i] = p[i] - v[i] * T; else for (let i = this.n0; i < n; i++) { const a = i * 3, b = S.par[i] * 3; P0[a] = P0[b]; P0[a + 1] = P0[b + 1]; P0[a + 2] = P0[b + 2]; }
    this.n0 = n; for (const c of items) if (c.fresh) { c.fresh = false; if (!c.on || c.thru > S.time) continue; const part = c.t > S.time - T + 1e-7; late(c, part ? P0 : null, part || INSIDE.test(c.how) && c.type !== 'ant' && this.home(c)); } // let go in the middle of this picture: it starts from where its seat was, not a metre further on
    for (const c of items) if (c.on && !c.asleep) { const q = c.p0 ||= [0, 0, 0]; q[0] = c.p[0]; q[1] = c.p[1]; q[2] = c.p[2]; c.began = S.time; }
  }
  end(T, items) {
    const { S, P0, D, lo, hi, n0: n } = this, p = S.p; if (!n) return; D[0] = D[1] = D[2] = 0; let m = 0; for (let i = 0; i < n; i += 7) { const a = i * 3; D[0] += p[a] - P0[a]; D[1] += p[a + 1] - P0[a + 1]; D[2] += p[a + 2] - P0[a + 2]; m++; } for (let k = 0; k < 3; k++) D[k] /= m; this.T = T;
    // only sheets near something loose are of interest
    const L = [1e9, 1e9, 1e9], H = [-1e9, -1e9, -1e9]; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const q = P0[i * 3 + k]; if (q < L[k]) L[k] = q; if (q > H[k]) H[k] = q; } lo.fill(1e9); hi.fill(-1e9); const near = this.near; let m2 = 0;
    for (const c of items) { c.held = 0; if (!c.on || c.asleep || c.began !== S.time || c.thru > S.time || c.person && !c.person.body.on) continue; if (c.wr === undefined) Walls.size(c); const r = c.wr + .05, a = c.p0, b = c.p; let out = false; for (let k = 0; k < 3; k++) { const x = a[k], y = b[k] - D[k]; if (min(x, y) - r > H[k] || max(x, y) + r < L[k]) { out = true; break; } } if (out) continue; near[m2++] = c; for (let k = 0; k < 3; k++) { const x = a[k], y = b[k] - D[k]; lo[k] = min(lo[k], x - r, y - r); hi[k] = max(hi[k], x + r, y + r); } } near.length = m2;
    if (m2 && this.grid()) { const w = this.way; for (const c of near) { const { p: b, p0: a, v } = c; let x = 0, y = 0, z = 0; w.p = a; w.v[0] = x = (b[0] - a[0]) / T; w.v[1] = y = (b[1] - a[1]) / T; w.v[2] = z = (b[2] - a[2]) / T; if (!this.pass(c, w, T)) continue; v[0] += w.v[0] - x; v[1] += w.v[1] - y; v[2] += w.v[2] - z; for (let k = 0; k < 3; k++) b[k] = a[k] + w.v[k] * T; } }
    P0.set(p.subarray(0, S.nn * 3)); this.n0 = S.nn; this.t0 = S.time;
  }
  // a seat bolted to crumpled metal can end up on the far side of the skin; let go, it starts from the near side. False if all is well
  home(c) {
    const { S, P0, J } = this, X = S.x0; if (!J) return false; if (c.wr === undefined) Walls.size(c); if (!c.mid) { let b = J.ring[0], d = 1e9; for (const r of J.ring) { const e = abs(X[r[0] * 3] - c.x[0]); if (e < d) { d = e; b = r; } } c.mid = b; } const R = c.mid, o = [0, 0, 0], n = R.length; for (const i of R) for (let k = 0; k < 3; k++) o[k] += P0[i * 3 + k] / n; let a = 0, b = 0, m = [0, 0, 0]; for (const i of R) for (let k = 0; k < 3; k++) m[k] += X[i * 3 + k] / n; for (const i of R) for (let k = 0; k < 3; k++) { a += (P0[i * 3 + k] - o[k]) ** 2; b += (X[i * 3 + k] - m[k]) ** 2; } if (a > b * 1.7) return false; /* this part of the hull is no tube any more */
    const p = c.p, d = [p[0] - o[0], p[1] - o[1], p[2] - o[2]], l = hypot(...d); if (l < .05) return false; let u = 1, L = [0, 0, 0], H = [0, 0, 0]; for (let k = 0; k < 3; k++) { L[k] = min(o[k], p[k]); H[k] = max(o[k], p[k]); }
    for (let i = 0; i < S.nt; i++) { if (S.kind[i] !== 0 || S.torn[i] & 8 && S.wide?.has(i)) continue; const A = S.t[i * 3] * 3, B = S.t[i * 3 + 1] * 3, D = S.t[i * 3 + 2] * 3; let far = false; for (let k = 0; k < 3; k++) if (min(P0[A + k], P0[B + k], P0[D + k]) > H[k] || max(P0[A + k], P0[B + k], P0[D + k]) < L[k]) { far = true; break; } if (far) continue;
      const e0 = P0[B] - P0[A], e1 = P0[B + 1] - P0[A + 1], e2 = P0[B + 2] - P0[A + 2], g0 = P0[D] - P0[A], g1 = P0[D + 1] - P0[A + 1], g2 = P0[D + 2] - P0[A + 2], h0 = d[1] * g2 - d[2] * g1, h1 = d[2] * g0 - d[0] * g2, h2 = d[0] * g1 - d[1] * g0, det = e0 * h0 + e1 * h1 + e2 * h2; if (abs(det) < 1e-9) continue; const s0 = o[0] - P0[A], s1 = o[1] - P0[A + 1], s2 = o[2] - P0[A + 2], x = (s0 * h0 + s1 * h1 + s2 * h2) / det; if (x < 0 || x > 1) continue; const q0 = s1 * e2 - s2 * e1, q1 = s2 * e0 - s0 * e2, q2 = s0 * e1 - s1 * e0, y = (d[0] * q0 + d[1] * q1 + d[2] * q2) / det; if (y < 0 || x + y > 1) continue; const w = (g0 * q0 + g1 * q1 + g2 * q2) / det; if (w > 0 && w < u) u = w; }
    if (u >= 1) return false; u = max(0, u - (c.wr * .8 + .03) / l); for (let k = 0; k < 3; k++) p[k] = o[k] + d[k] * u; return true;
  }
  grid() { // sheets by place, each with the whole way it goes in this picture, seen from the moving aircraft
    const { S, P0, D, lo, hi, head, next, tri, box } = this, { p, t, torn } = S, C = 1 / this.cell; head.fill(-1); let m = 0;
    for (let i = 0; i < S.nt; i++) { if (torn[i] & 8 && S.wide?.has(i)) continue; const o = i * 3; let ax = 1e9, ay = 1e9, az = 1e9, bx = -1e9, by = -1e9, bz = -1e9; for (let e = 0; e < 3; e++) { const a = t[o + e] * 3; let q = P0[a], r = p[a] - D[0]; ax = min(ax, q, r); bx = max(bx, q, r); q = P0[a + 1]; r = p[a + 1] - D[1]; ay = min(ay, q, r); by = max(by, q, r); q = P0[a + 2]; r = p[a + 2] - D[2]; az = min(az, q, r); bz = max(bz, q, r); }
      if (bx < lo[0] || ax > hi[0] || by < lo[1] || ay > hi[1] || bz < lo[2] || az > hi[2]) continue; const b6 = i * 6; box[b6] = ax - .001; box[b6 + 1] = ay - .001; box[b6 + 2] = az - .001; box[b6 + 3] = bx + .001; box[b6 + 4] = by + .001; box[b6 + 5] = bz + .001; const x0 = floor(ax * C), y0 = floor(ay * C), z0 = floor(az * C), x1 = min(floor(bx * C), x0 + 5), y1 = min(floor(by * C), y0 + 5), z1 = min(floor(bz * C), z0 + 5);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1 && m < 60000; z++) { const k = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & SLOTS - 1; tri[m] = i; next[m] = head[k]; head[k] = m++; } }
    return m > 0;
  }
  find(l, g, out, m) { // sheets whose box touches this one
    const { head, next, tri, stamp, box } = this, C = 1 / this.cell, k = ++this.mark, l0 = l[0], l1 = l[1], l2 = l[2], g0 = g[0], g1 = g[1], g2 = g[2], x0 = floor(l0 * C), y0 = floor(l1 * C), z0 = floor(l2 * C), x1 = min(x0 + 8, floor(g0 * C)), y1 = min(y0 + 8, floor(g1 * C)), z1 = min(z0 + 8, floor(g2 * C));
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let j = head[(Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & SLOTS - 1]; j >= 0; j = next[j]) { const i = tri[j]; if (stamp[i] === k) continue; stamp[i] = k; const o = i * 6; if (box[o] > g0 || box[o + 3] < l0 || box[o + 1] > g1 || box[o + 4] < l1 || box[o + 2] > g2 || box[o + 5] < l2) continue; if (m < out.length) out[m++] = i; } return m;
  }
  // does the point come closer to the sheet than it may: fills h with the normal at the end and the speed that is missing along it
  meet(i, c, T, r) {
    const { S, P0, h, E } = this, { p, t } = S, q = c.p, v = c.v, a = t[i * 3] * 3, b = t[i * 3 + 1] * 3, d = t[i * 3 + 2] * 3; for (let k = 0; k < 3; k++) { const o0 = P0[a + k], o1 = p[a + k]; E[k] = o0; E[3 + k] = P0[b + k] - o0; E[6 + k] = P0[d + k] - o0; E[9 + k] = o1; E[12 + k] = p[b + k] - o1; E[15 + k] = p[d + k] - o1; E[18 + k] = q[k]; E[21 + k] = q[k] + v[k] * T; }
    let nx = E[4] * E[8] - E[5] * E[7], ny = E[5] * E[6] - E[3] * E[8], nz = E[3] * E[7] - E[4] * E[6], l = sqrt(nx * nx + ny * ny + nz * nz); if (l < 1e-7) return false; const s0 = ((E[18] - E[0]) * nx + (E[19] - E[1]) * ny + (E[20] - E[2]) * nz) / l;
    nx = E[13] * E[17] - E[14] * E[16]; ny = E[14] * E[15] - E[12] * E[17]; nz = E[12] * E[16] - E[13] * E[15]; l = sqrt(nx * nx + ny * ny + nz * nz); if (l < 1e-7) return false; nx /= l; ny /= l; nz /= l; const s1 = (E[21] - E[9]) * nx + (E[22] - E[10]) * ny + (E[23] - E[11]) * nz;
    const e = s0 < 0 ? -1 : 1, S0 = s0 * e, S1 = s1 * e, want = min(r, S0); if (S1 >= want - 2e-4) return false; const go = S0 - S1; if (!this.over(max(0, min(1, (S0 - want) / go)), r * .45) && !(S1 < 0 && this.over(S0 / go, r * .45))) return false;
    h[0] = nx * e; h[1] = ny * e; h[2] = nz * e; h[3] = (want - S1) / T; return true;
  }
  over(u, grow) { // is it over the sheet at that moment, give or take part of its own size
    const { E } = this, o0 = E[0] + (E[9] - E[0]) * u, o1 = E[1] + (E[10] - E[1]) * u, o2 = E[2] + (E[11] - E[2]) * u, e0 = E[3] + (E[12] - E[3]) * u, e1 = E[4] + (E[13] - E[4]) * u, e2 = E[5] + (E[14] - E[5]) * u, g0 = E[6] + (E[15] - E[6]) * u, g1 = E[7] + (E[16] - E[7]) * u, g2 = E[8] + (E[17] - E[8]) * u, w0 = E[18] + (E[21] - E[18]) * u - o0, w1 = E[19] + (E[22] - E[19]) * u - o1, w2 = E[20] + (E[23] - E[20]) * u - o2, ee = e0 * e0 + e1 * e1 + e2 * e2, gg = g0 * g0 + g1 * g1 + g2 * g2, eg = e0 * g0 + e1 * g1 + e2 * g2, we = w0 * e0 + w1 * e1 + w2 * e2, wg = w0 * g0 + w1 * g1 + w2 * g2, det = ee * gg - eg * eg + 1e-12, B = (gg * we - eg * wg) / det, G = (ee * wg - eg * we) / det, k = -grow / sqrt(det); this.B = B; this.G = G;
    return B > k * sqrt(gg) && G > k * sqrt(ee) && 1 - B - G > k * sqrt(max(0, ee + gg - 2 * eg));
  }
  pass(c, way, T) { // c is the thing, way where it began and how fast it went on average
    const { S, D, cand, h, l, g } = this, { p: P, v: V, w: W, t } = S, { p, v } = way, w = c.w, r = c.wr, R = r + .02; for (let i = 0; i < 3; i++) { const x = p[i], y = x + v[i] * T - D[i]; l[i] = min(x, y) - R; g[i] = max(x, y) + R; } const m = this.find(l, g, cand, 0); if (!m) return 0;
    let hits = 0, calm = false; const limb = !!c.up; for (let it = 0; it < 6; it++) { let again = false;
      for (let q = 0; q < m; q++) { const i = cand[q]; if (!this.meet(i, way, T, r)) continue; again = true; hits++; const nx = h[0], ny = h[1], nz = h[2], dv = h[3], o = i * 3, g1 = max(0, min(1, this.B)), g2 = max(0, min(1 - g1, this.G)), g0 = 1 - g1 - g2, A = t[o] * 3, B = t[o + 1] * 3, E = t[o + 2] * 3, P0 = this.P0, u0 = ((P[A] - P0[A]) * g0 + (P[B] - P0[B]) * g1 + (P[E] - P0[E]) * g2) / T, u1 = ((P[A + 1] - P0[A + 1]) * g0 + (P[B + 1] - P0[B + 1]) * g1 + (P[E + 1] - P0[E + 1]) * g2) / T, u2 = ((P[A + 2] - P0[A + 2]) * g0 + (P[B + 2] - P0[B + 2]) * g1 + (P[E + 2] - P0[E + 2]) * g2) / T;
        if (it > 3) { v[0] = u0 + nx * .02; v[1] = u1 + ny * .02; v[2] = u2 + nz * .02; continue; } // wedged between sheets that close on it: goes where this one goes
        const came0 = v[0], came1 = v[1], came2 = v[2], back = dv > 2 ? dv * .12 : 0; v[0] += nx * (dv + back); v[1] += ny * (dv + back); v[2] += nz * (dv + back); let x = v[0] - u0, y = v[1] - u1, z = v[2] - u2; const vn = x * nx + y * ny + z * nz; x -= vn * nx; y -= vn * ny; z -= vn * nz; const s = hypot(x, y, z), f = s > 1e-6 ? min(.35 * dv + .03, s * .4) / s : 0; v[0] -= x * f; v[1] -= y * f; v[2] -= z * f;
        if (!limb) { const j = f * .6 / max(.12, c.r); w[0] += (ny * z - nz * y) * -j; w[1] += (nz * x - nx * z) * -j; w[2] += (nx * y - ny * x) * -j; for (let n = 0; n < 3; n++) w[n] *= .97; }
        if (hypot(u0, u1, u2) < .3) calm = true;
        // the sheet takes the blow: it shares the momentum, dents, and lets go if that was too much. What counts is how fast it moves by now: a hundred suitcases on one panel cannot push it faster than they were going
        const hit = dv > .35 ? (V[A] * g0 + V[B] * g1 + V[E] * g2 - came0) * nx + (V[A + 1] * g0 + V[B + 1] * g1 + V[E + 1] * g2 - came1) * ny + (V[A + 2] * g0 + V[B + 2] * g1 + V[E + 2] * g2 - came2) * nz : 0; if (hit > .35) { const na = A / 3, nb = B / 3, ne = E / 3, wa = W[na], wb = W[nb], we = W[ne], K = 1 / c.kg + g0 * g0 * wa + g1 * g1 * wb + g2 * g2 * we, J = hit / K; const push = (n, g, wn) => { if (g < .02) return; const o2 = n * 3, u = min(7, J * g * wn); if (u > .25) S.slp[n] = 0; V[o2] -= nx * u; V[o2 + 1] -= ny * u; V[o2 + 2] -= nz * u; if (u > 3) S.dmg[n] = min(1, S.dmg[n] + u * .006); }; push(na, g0, wa); push(nb, g1, wb); push(ne, g2, we); this.hits++; } }
      if (!again) break; }
    c.held = calm ? hits : 0; return hits;
  }
}
