// Flooding and buoyancy physics. No rendering, no three.js: runs headless.
//
// Ship coordinates: x forward, y up from the keel, z to starboard. World: y up, still water at y = 0.
// pose = { p: [x,y,z] world position of the ship origin, m: Float64Array(9) row-major rotation ship -> world }
// sea  = (x, z) => world height of the wave surface
//
//   const F = new Flood();
//   const a = F.compartment({ name, box: [x0,y0,z0, x1,y1,z1], perm: .95, fill: 0, vent: { area: .05, at: [x,y,z] } });
//        // or { poly: [[x,z],...] convex plan, y0, y1 }, or { bottom: [[x,z]..], top: [[x,z]..], y0, y1 } for flared sides
//   const h = F.breach(a, x, y, z, area, { h, n:[nx,ny,nz] });      // hole to the sea; calls close to an existing hole enlarge it
//   const o = F.opening({ a, b, at: [x,y,z], area, h, n });         // b (or a) = SEA (-1) for sea/open air; h = vertical extent
//        // doors: { door: true, open: 0..1, burst: Pa, leak: m2 }  F.setDoor(o, 0|1)   F.grow(o, area)
//        // bulkhead top, stairwell, hatch: an opening at that height. Hatches to the open deck flood once the sea reaches them.
//   F.step(dt, pose, sea)                      // any dt; substeps itself at 1/60 s
//   F.comps[i]: V (m3 of water), mass (kg), com [x,y,z] ship coords, n + d: surface plane n.x = d (ship coords), P air (Pa abs),
//               level 0..1, area of free surface
//   F.water: { mass, com }                      // all of it, for a rigid ship: apply mass * g at com
//   F.pressureAt(i, x, y, z)                    // gauge pressure inside, for net load on plating: (outside - inside) * area
//   F.flows: [{ o, a, b, Q, v, at, n, wet }]    // live jets for the particle emitter, ship coords, Q signed a -> b, m3/s
//   F.ev: [{ t, type: 'burst'|'half'|'full'|'awash', comp|open }]   // drain it yourself
//   F.surface(i)                                // polygon of the free surface, ship coords, [[x,y,z],...]
//   F.snapshot() / F.restore(s)
//
//   hydro(o)      force of the real wave surface on moving sheets of a soft body or a rigid hull (see below)
//   RigidShip     simple 6-dof hull used for tests and as a stand-in
export const RHO = 1025, G = 9.81, PATM = 101325, SEA = -1;
const { sqrt, abs, min, max } = Math, clamp = (x, a, b) => x < a ? a : x > b ? b : x;

function prism(c) { // vertices and outward faces
  let B, T; if (c.box) { const [a, , b, d, , e] = c.box; B = T = [[a, b], [d, b], [d, e], [a, e]]; c.y0 = c.box[1]; c.y1 = c.box[4]; } else { B = c.bottom || c.poly; T = c.top || c.poly; }
  const n = B.length; let A = 0; for (let i = 0; i < n; i++) { const p = T[i], q = T[(i + 1) % n]; A += p[0] * q[1] - q[0] * p[1]; } if (A < 0) { B = [...B].reverse(); T = [...T].reverse(); }
  const v = []; for (const p of B) v.push(p[0], c.y0, p[1]); for (const p of T) v.push(p[0], c.y1, p[1]); // seen from above (x right, z down) positive area runs clockwise in x,z = outward down for the floor
  const f = [[...Array(n).keys()], [...Array(n).keys()].map(i => 2 * n - 1 - i)]; for (let i = 0; i < n; i++) { const j = (i + 1) % n; f.push([j, i, n + i, n + j]); } return { v: new Float64Array(v), f };
}
const _s = new Float64Array(64), _c = new Float64Array(96);
// volume, centroid and cut area of a convex solid below the plane n.x = d. The apex of the cone sum sits on the plane, so the cut face needs no work.
function below(S, n, d, out) {
  const v = S.v, nv = v.length / 3; let any = false, all = true; for (let i = 0; i < nv; i++) { const s = _s[i] = n[0] * v[i * 3] + n[1] * v[i * 3 + 1] + n[2] * v[i * 3 + 2] - d; if (s < 0) any = true; else all = false; }
  if (!any) { out.V = out.A = 0; out.x = out.y = out.z = 0; return out; } const ox = n[0] * d, oy = n[1] * d, oz = n[2] * d; let V = 0, X = 0, Y = 0, Z = 0, sx = 0, sy = 0, sz = 0;
  for (const f of S.f) {
    let m = 0; const k = f.length; for (let i = 0; i < k; i++) { const a = f[i], b = f[(i + 1) % k], p = _s[a], q = _s[b]; if (p < 0) { _c[m++] = v[a * 3]; _c[m++] = v[a * 3 + 1]; _c[m++] = v[a * 3 + 2]; } if (p < 0 !== q < 0) { const t = p / (p - q); for (let e = 0; e < 3; e++) _c[m++] = v[a * 3 + e] + (v[b * 3 + e] - v[a * 3 + e]) * t; } }
    if (m < 9) continue; const ax = _c[0] - ox, ay = _c[1] - oy, az = _c[2] - oz;
    for (let i = 3; i + 3 < m; i += 3) { const bx = _c[i] - ox, by = _c[i + 1] - oy, bz = _c[i + 2] - oz, cx = _c[i + 3] - ox, cy = _c[i + 4] - oy, cz = _c[i + 5] - oz;
      const ux = bx - ax, uy = by - ay, uz = bz - az, wx = cx - ax, wy = cy - ay, wz = cz - az, nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; sx += nx; sy += ny; sz += nz;
      const t = ax * nx + ay * ny + az * nz; V += t; X += t * (ax + bx + cx); Y += t * (ay + by + cy); Z += t * (az + bz + cz); }
  }
  if (abs(V) < 1e-12) { out.V = 0; out.A = 0; out.x = out.y = out.z = 0; return out; }
  out.x = ox + X / V / 4; out.y = oy + Y / V / 4; out.z = oz + Z / V / 4; out.V = V / 6; out.A = all ? 0 : max(0, -(n[0] * sx + n[1] * sy + n[2] * sz) / 2); return out;
}
const O = { V: 0, A: 0, x: 0, y: 0, z: 0 };

export class Flood {
  constructor(o = {}) { this.rho = o.rho || RHO; this.g = o.g || G; this.comps = []; this.opens = []; this.flows = []; this.ev = []; this.time = 0; this.water = { mass: 0, com: [0, 0, 0] }; this.sub = o.sub || 1 / 60; this.up = [0, 1, 0]; this.last = null; }
  compartment(c) {
    const S = prism(c), n = [0, 1, 0]; below(S, n, 1e6, O); const cap = O.V * (c.perm ?? .95); let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < S.v.length; i++) { const k = i % 3; lo[k] = min(lo[k], S.v[i]); hi[k] = max(hi[k], S.v[i]); }
    const V = cap * clamp(c.fill || 0, 0, .995), k = { i: this.comps.length, name: c.name || 'space ' + this.comps.length, S, lo, hi, gross: O.V, perm: c.perm ?? .95, cap, V, air: PATM * (cap - V), P: PATM, n, nv: [0, 0, 0], d: c.y0, area: 0, level: 0, mass: 0, com: [(lo[0] + hi[0]) / 2, c.y0, (lo[2] + hi[2]) / 2], pump: c.pump || 0, mark: 0, dry: c.y0 };
    this.comps.push(k); this.settle(k); if (c.vent) for (const v of [].concat(c.vent)) this.opening({ a: k.i, b: SEA, at: v.at || [k.com[0], hi[1] + .8, k.com[2]], area: v.area || .04, h: v.h || .1, vent: true, reach: v.reach ?? 1 }); return k.i;
  }
  opening(o) { const k = { i: this.opens.length, a: o.a, b: o.b ?? SEA, at: o.at.slice(), area: o.area, full: o.area, h: max(.02, o.h ?? sqrt(o.area)), n: o.n ? o.n.slice() : null, door: !!o.door, open: o.open ?? 1, burst: o.burst || 0, leak: o.leak || 0, vent: !!o.vent, cd: o.cd || .6, Q: 0, hole: !!o.hole }; this.opens.push(k); return k.i; }
  breach(a, x, y, z, area, o = {}) { // damage arrives as many small calls: gather those within `join` metres into one hole
    const J = o.join ?? 1.5; for (const k of this.opens) if (k.hole && k.a === a && k.b === (o.b ?? SEA)) { const dx = k.at[0] - x, dy = k.at[1] - y, dz = k.at[2] - z; if (dx * dx + dy * dy + dz * dz < J * J) { const s = k.area + area, f = area / s; k.at[0] -= dx * f; k.at[1] -= dy * f; k.at[2] -= dz * f; k.h = min(max(k.h, abs(dy) + sqrt(area) * .5, o.h || 0), J * 2); k.area = s; return k.i; } }
    return this.opening({ a, b: o.b ?? SEA, at: [x, y, z], area, h: o.h, n: o.n, hole: true });
  }
  grow(i, area, h) { const k = this.opens[i]; k.area = area; if (h) k.h = h; }
  setDoor(i, open) { this.opens[i].open = clamp(+open, 0, 1); }
  settle(c) { // find the surface plane that holds exactly this much water, starting from the last answer
    const S = c.S, n = c.n, v = S.v; let lo = 1e9, hi = -1e9; for (let i = 0; i < v.length; i += 3) { const s = n[0] * v[i] + n[1] * v[i + 1] + n[2] * v[i + 2]; if (s < lo) lo = s; if (s > hi) hi = s; }
    const V = c.V / c.perm; c.level = c.V / c.cap; c.mass = c.V * this.rho; c.dmin = lo; c.dmax = hi; if (V < 1e-4) { c.d = lo; c.area = 0; return; } let a = lo, b = hi, d = clamp(c.d, lo + (hi - lo) * 1e-3, hi - (hi - lo) * 1e-3);
    for (let q = 0; q < 24; q++) { below(S, n, d, O); const e = O.V - V; if (abs(e) < V * 1e-5 + 1e-5) break; if (e > 0) b = d; else a = d; let x = O.A > 1e-3 ? d - e / O.A : (a + b) / 2; if (!(x > a && x < b)) x = (a + b) / 2; d = x; }
    c.d = d; c.area = O.A; c.com[0] = O.x; c.com[1] = O.y; c.com[2] = O.z;
  }
  slosh(c, dt, ux, uy, uz) { // the surface normal swings after the true vertical like a damped pendulum, at the tank's own sloshing period
    const L = max(1.5, c.hi[2] - c.lo[2]), k = Math.PI / L, dep = max(.05, c.V / max(4, c.area || c.gross / 3)), w2 = this.g * k * Math.tanh(k * dep), z = 2 * .16 * sqrt(w2), { n, nv } = c;
    const f = (i, u) => { nv[i] = (nv[i] + (u - n[i]) * w2 * dt) / (1 + z * dt); n[i] += nv[i] * dt; }; f(0, ux); f(1, uy); f(2, uz); const l = 1 / Math.hypot(n[0], n[1], n[2]); n[0] *= l; n[1] *= l; n[2] *= l;
  }
  step(dt, pose, sea, acc) {
    const N = max(1, Math.ceil(dt / this.sub - 1e-6)), h = dt / N, m = pose.m, g = this.g; let gx = 0, gy = g, gz = 0; if (acc) { gx += acc[0]; gy += acc[1]; gz += acc[2]; } const gl = max(1, Math.hypot(gx, gy, gz)); gx /= gl; gy /= gl; gz /= gl;
    const U = this.up; U[0] = m[0] * gx + m[3] * gy + m[6] * gz; U[1] = m[1] * gx + m[4] * gy + m[7] * gz; U[2] = m[2] * gx + m[5] * gy + m[8] * gz; this.gl = gl;
    for (const o of this.opens) { o.Qs = 0; o.wet = false; if (o.a < 0 || o.b < 0) { const [x, y, z] = o.at, wx = pose.p[0] + m[0] * x + m[1] * y + m[2] * z, wz = pose.p[2] + m[6] * x + m[7] * y + m[8] * z; o.wy = pose.p[1] + m[3] * x + m[4] * y + m[5] * z; o.sea = sea ? sea(wx, wz) : 0; o.dy = m[4]; } }
    for (let q = 0; q < N; q++) {
      for (const c of this.comps) { if (c.V > 1e-3) this.slosh(c, h, U[0], U[1], U[2]); else { c.n[0] = U[0]; c.n[1] = U[1]; c.n[2] = U[2]; c.nv.fill(0); } this.settle(c); c.P = c.air / max(c.cap - c.V, c.cap * .002); if (c.pump && c.V > .01) c.V = max(0, c.V - c.pump * h); }
      for (const o of this.opens) this.pass(o, h, N);
    }
    this.time += dt; let M = 0, X = 0, Y = 0, Z = 0; for (const c of this.comps) { this.settle(c); c.P = c.air / max(c.cap - c.V, c.cap * .002); M += c.mass; X += c.mass * c.com[0]; Y += c.mass * c.com[1]; Z += c.mass * c.com[2]; const mk = c.level > .97 ? 3 : c.level > .5 ? 2 : c.level > .03 ? 1 : 0; if (mk > c.mark) { c.mark = mk; this.ev.push({ t: this.time, type: ['', 'awash', 'half', 'full'][mk], comp: c.i }); } }
    const W = this.water; W.mass = M; if (M > 1) { W.com[0] = X / M; W.com[1] = Y / M; W.com[2] = Z / M; }
    const F = this.flows; F.length = 0; for (const o of this.opens) { o.Q = o.Qs / N; if (abs(o.Q) > .004) F.push({ o: o.i, a: o.a, b: o.b, Q: o.Q, v: o.v, at: o.at, n: o.n, h: o.h, area: o.now, wet: o.wet }); }
  }
  pass(o, dt, N) {
    const A = o.a < 0 ? null : this.comps[o.a], B = o.b < 0 ? null : this.comps[o.b]; let area = o.area * (o.door ? o.open : 1); const rg = this.rho * this.gl;
    if (o.door && o.open < 1) { area = max(area, o.leak); if (o.burst) { const p = this.head(A, o, 0, rg) - this.head(B, o, 0, rg); if (abs(p) > o.burst) { o.open = 1; area = o.full; this.ev.push({ t: this.time, type: 'burst', open: o.i }); } } } o.now = area; if (area <= 1e-6) return;
    const S = o.h > .25 ? 4 : 1, a = area / S; for (let s = 0; s < S; s++) {
      const e = ((s + .5) / S - .5) * o.h, pa = this.head(A, o, e, rg), wa = this.wetq, pb = this.head(B, o, e, rg), wb = this.wetq, dP = pa - pb, ad = abs(dP); if (ad < .5) continue; const src = dP > 0 ? A : B, dst = dP > 0 ? B : A, wet = dP > 0 ? wa : wb;
      if (wet) { const stiff = c => c ? rg / max(c.area * c.perm, c.cap / 40) + c.P / max(c.cap - c.V, c.cap * .002) : 0; o.v = sqrt(2 * ad / this.rho); let q = o.cd * a * o.v * dt; q = min(q, .5 * ad / (stiff(A) + stiff(B) + 1e-9) / S); if (src) q = min(q, src.V); if (dst) q = min(q, max(0, dst.cap * .999 - dst.V)); if (q <= 0) continue;
        if (src) { src.V -= q; if (src.area > .1) src.d -= q / src.perm / src.area; src.P = src.air / max(src.cap - src.V, src.cap * .002); } if (dst) { dst.V += q; if (dst.area > .1) dst.d += q / dst.perm / dst.area; dst.P = dst.air / max(dst.cap - dst.V, dst.cap * .002); } o.Qs += (dP > 0 ? q : -q) / dt; o.wet = true; }
      else { const P = src ? src.P : PATM, iv = c => c ? 1 / max(c.cap - c.V, c.cap * .002) : 0; let e2 = .7 * a * sqrt(2 * ad / 1.25) * P * dt; e2 = min(e2, .7 * ad / (iv(A) + iv(B)) / S); if (src) { e2 = min(e2, max(0, src.air - PATM * .002 * src.cap)); src.air -= e2; src.P = src.air * iv(src); } if (dst) { dst.air += e2; dst.P = dst.air * iv(dst); } }
    }
  }
  head(c, o, e, rg) { if (!c) { const p = (o.sea - (o.wy + e * o.dy)) * rg; this.wetq = p > 0; return PATM + (p > 0 ? p : 0); } const n = c.n, s = c.V > 1e-3 ? c.d - (n[0] * o.at[0] + n[1] * (o.at[1] + e) + n[2] * o.at[2]) : -1; this.wetq = s > 0; return c.P + (s > 0 ? s * rg : 0); }
  pressureAt(i, x, y, z) { const c = this.comps[i], n = c.n, s = c.V > 1e-3 ? c.d - (n[0] * x + n[1] * y + n[2] * z) : 0; return c.P - PATM + (s > 0 ? s * this.rho * this.g : 0); }
  // which compartment holds this point (ship coords), or -1
  at(x, y, z) { for (const c of this.comps) { const { lo, hi } = c; if (x < lo[0] || y < lo[1] || z < lo[2] || x > hi[0] || y > hi[1] || z > hi[2]) continue; if (!c.pl) c.pl = c.S.f.map(f => { const v = c.S.v, [a, b, e] = f, u = [0, 1, 2].map(k => v[b * 3 + k] - v[a * 3 + k]), w = [0, 1, 2].map(k => v[e * 3 + k] - v[a * 3 + k]), q = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; return [...q, q[0] * v[a * 3] + q[1] * v[a * 3 + 1] + q[2] * v[a * 3 + 2]]; }); if (c.pl.every(q => q[0] * x + q[1] * y + q[2] * z <= q[3] + 1e-6)) return c.i; } return -1; }
  surface(i) { const c = this.comps[i], S = c.S, v = S.v, n = c.n, P = []; if (c.V < 1e-3 || c.level > .998) return P; const seen = new Set(); for (const f of S.f) for (let k = 0; k < f.length; k++) { const a = f[k], b = f[(k + 1) % f.length]; if (a > b) continue; const key = a * 99 + b; if (seen.has(key)) continue; seen.add(key); const p = n[0] * v[a * 3] + n[1] * v[a * 3 + 1] + n[2] * v[a * 3 + 2] - c.d, q = n[0] * v[b * 3] + n[1] * v[b * 3 + 1] + n[2] * v[b * 3 + 2] - c.d; if (p < 0 === q < 0) continue; const t = p / (p - q); P.push([0, 1, 2].map(e => v[a * 3 + e] + (v[b * 3 + e] - v[a * 3 + e]) * t)); }
    if (P.length < 3) return []; const m = [0, 1, 2].map(e => P.reduce((s, p) => s + p[e], 0) / P.length), ux = abs(n[0]) < .9 ? [1, 0, 0] : [0, 0, 1], d = ux[0] * n[0] + ux[2] * n[2], u = [ux[0] - n[0] * d, -n[1] * d, ux[2] - n[2] * d], w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]]; for (const p of P) { const q = [p[0] - m[0], p[1] - m[1], p[2] - m[2]]; p.a = Math.atan2(q[0] * w[0] + q[1] * w[1] + q[2] * w[2], q[0] * u[0] + q[1] * u[1] + q[2] * u[2]); } return P.sort((a, b) => a.a - b.a); }
  snapshot() { const a = new Float32Array(1 + this.comps.length * 10 + this.opens.length * 8); let o = 0; a[o++] = this.time; for (const c of this.comps) { a[o++] = c.V; a[o++] = c.air; for (let k = 0; k < 3; k++) { a[o++] = c.n[k]; a[o++] = c.nv[k]; } a[o++] = c.d; a[o++] = c.mark; } for (const p of this.opens) { a[o++] = p.area; a[o++] = p.open; a[o++] = p.h; a[o++] = p.at[0]; a[o++] = p.at[1]; a[o++] = p.at[2]; a[o++] = p.Q; a[o++] = p.v || 0; } return a; }
  // openings made after the snapshot are kept but shut (area 0) so ids stay valid when playing forward again
  restore(a) { let o = 0; this.time = a[o++]; for (const c of this.comps) { c.V = a[o++]; c.air = a[o++]; for (let k = 0; k < 3; k++) { c.n[k] = a[o++]; c.nv[k] = a[o++]; } c.d = a[o++]; c.mark = a[o++]; this.settle(c); c.P = c.air / max(c.cap - c.V, c.cap * .002); } const F = this.flows; F.length = 0; for (const p of this.opens) { if (o >= a.length) { p.area = 0; p.Q = 0; continue; } p.area = a[o++]; p.open = a[o++]; p.h = a[o++]; p.at[0] = a[o++]; p.at[1] = a[o++]; p.at[2] = a[o++]; p.Q = a[o++]; p.v = a[o++]; if (abs(p.Q) > .004) F.push({ o: p.i, a: p.a, b: p.b, Q: p.Q, v: p.v, at: p.at, n: p.n, h: p.h, area: p.area, wet: true }); } }
}

// Water load on hull sheets, node-lumped. Works on the arrays of a soft body (see jet/shell.js) or of a rigid hull.
//   o.p, o.v   positions and velocities, 3 per node        o.w   inverse masses (soft body) or null (rigid: forces only)
//   o.t        node indices, 3 per sheet                   o.nt  number of sheets
//   o.sgn      optional per-sheet +1/-1/0: +1 when (b-a)x(c-a) points out of the hull into the sea, 0 to skip
//   o.hs       Float32Array(nodes), cached wave height at each node: refresh with seaHeights() every 10 to 20 steps
//   o.inside   optional (sheet) => gauge pressure on the dry side in Pa (from Flood.pressureAt), for true net loads and implosion
//   o.ahead    optional [x,y,z] m/s: steady headway that makes no wave drag (a hull slips along its own length far more easily than it heaves)
//   o.net      optional array, 7 per body: receives the sideways part of the still pressure, [Fx, Fz, moment about the vertical through
//              o.at, -, -, -, and the sum of all outward areas facing up (0 for a closed hull)]. o.at = [x, z] per body, o.grp = body of each sheet
//   o.f        Float64Array(3 * nodes): forces are added here  o.h  step length
// Damping: c1 (m/s) is wave-making and added-mass damping on the motion normal to the plate, c2 the quadratic drag, cf skin friction.
// Every node's damping impulse is capped at what would stop it, so it cannot blow up at any step length.
export const COEF = { c1: 1.1, c2: .9, cf: .0045 };
export function seaHeights(p, n, hs, sea, step = 1, off = 0) { for (let i = off; i < n; i += step) hs[i] = sea(p[i * 3], p[i * 3 + 2]); }
const _0 = [0, 0, 0];
export function hydro(o) {
  const { p, v, w, t, nt, sgn, hs, inside, f, h } = o, [gx, gy, gz] = o.ahead || _0, rg = RHO * G, { c1, c2, cf } = COEF, N = o.net, grp = o.grp, N0 = o.at; let wet = 0; if (N) N.fill(0);
  for (let i = 0; i < nt; i++) {
    const s = sgn ? sgn[i] : 1; if (!s) continue; const a = t[i * 3], b = t[i * 3 + 1], c = t[i * 3 + 2], A = a * 3, B = b * 3, C = c * 3, da = hs[a] - p[A + 1], db = hs[b] - p[B + 1], dc = hs[c] - p[C + 1], pi = inside ? inside(i) : 0; if (da <= 0 && db <= 0 && dc <= 0 && !pi) { if (N) N[(grp ? grp[i] : 0) * 7 + 6] += ((p[B + 2] - p[A + 2]) * (p[C] - p[A]) - (p[B] - p[A]) * (p[C + 2] - p[A + 2])) * .5 * s; continue; }
    const ux = p[B] - p[A], uy = p[B + 1] - p[A + 1], uz = p[B + 2] - p[A + 2], qx = p[C] - p[A], qy = p[C + 1] - p[A + 1], qz = p[C + 2] - p[A + 2]; let nx = (uy * qz - uz * qy) * .5 * s, ny = (uz * qx - ux * qz) * .5 * s, nz = (ux * qy - uy * qx) * .5 * s; const ar = sqrt(nx * nx + ny * ny + nz * nz); if (ar < 1e-9) continue;
    const pa = da > 0 ? da * rg : 0, pb = db > 0 ? db * rg : 0, pc = dc > 0 ? dc * rg : 0, m = pa + pb + pc - 12 * pi / 3, k = 1 / 12; // consistent lumping of a linear pressure
    let fa = -(m + pa) * k, fb = -(m + pb) * k, fc = -(m + pc) * k; const dep = (da > 0) + (db > 0) + (dc > 0);
    if (dep) { wet += ar * dep / 3; const nl = 1 / ar, ex = nx * nl, ey = ny * nl, ez = nz * nl, vx = (v[A] + v[B] + v[C]) / 3, vy = (v[A + 1] + v[B + 1] + v[C + 1]) / 3, vz = (v[A + 2] + v[B + 2] + v[C + 2]) / 3, vn = (vx - gx) * ex + (vy - gy) * ey + (vz - gz) * ez, wf = dep / 3;
      let D = RHO * ar * wf * (c1 + .5 * c2 * (vn > 0 ? vn : -vn * .5)); let T = .5 * RHO * cf * ar * wf * sqrt(vx * vx + vy * vy + vz * vz); if (w) { const lim = .5 / (h * (w[a] + w[b] + w[c]) / 3) * 3; if (D > lim) D = lim; if (T > lim) T = lim; }
      const dn = -D * vn / 3, tx = -T * (vx - ex * vn) / 3, ty = -T * (vy - ey * vn) / 3, tz = -T * (vz - ez * vn) / 3; for (const q of [A, B, C]) { f[q] += ex * dn + tx; f[q + 1] += ey * dn + ty; f[q + 2] += ez * dn + tz; } }
    if (N) { const q = fa + fb + fc, g = (grp ? grp[i] : 0) * 7; N[g] += nx * q; N[g + 1] += nz * q; N[g + 2] += (p[A + 2] - N0[g / 7 * 2 + 1]) * nx * q - (p[A] - N0[g / 7 * 2]) * nz * q; N[g + 6] += ny; }
    f[A] += nx * fa; f[A + 1] += ny * fa; f[A + 2] += nz * fa; f[B] += nx * fb; f[B + 1] += ny * fb; f[B + 2] += nz * fb; f[C] += nx * fc; f[C + 1] += ny * fc; f[C + 2] += nz * fc;
  }
  return wet;
}

// Half-breadth of a plausible expedition-ship hull: x 0..1 stern to bow, y 0..1 keel to deck.
export function halfBreadth(x, y) { const fl = y ** .5, bow = x > .62 ? 1 - ((x - .62) / (.38 + .035 * (y - .6))) ** (1.7 + y * 1.5) : 1, st = x < .22 ? 1 - ((.22 - x) / .22) ** 2 * (1 - min(1, y * 1.55)) * .95 - ((.22 - x) / .22) ** 2 * .14 : 1; return max(0, min(1, bow)) * max(0, st) * (min(1, fl * 1.35) * (1 - .06 * (1 - y))); }
export class RigidShip {
  // o: { L, B, D (depth keel to deck), mass, kg, lcg (centre of gravity above keel / ahead of midships), nx, ny }
  constructor(o = {}) {
    Object.assign(this, { L: 68, B: 12.6, D: 7.6, mass: 2.0e6, kg: 5.0, lcg: -1.35, nx: 40, ny: 8, ...o }); const { L, B, D, nx, ny } = this, X = [], T = []; const at = (i, j, s) => { const x = i / nx, y = j / ny; X.push((x - .5) * L, y * D, s * halfBreadth(x, y) * B / 2); return X.length / 3 - 1; };
    for (const s of [-1, 1]) { const g = []; for (let i = 0; i <= nx; i++) { g.push([]); for (let j = 0; j <= ny; j++) g[i].push(at(i, j, s)); } for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const a = g[i][j], b = g[i + 1][j], c = g[i + 1][j + 1], d = g[i][j + 1]; if (s > 0) T.push(a, c, b, a, d, c); else T.push(a, b, c, a, c, d); } this[s < 0 ? 'gp' : 'gs'] = g; }
    const J = (a, b, c, d) => T.push(a, b, c, a, c, d); for (let i = 0; i < nx; i++) { J(this.gp[i][ny], this.gp[i + 1][ny], this.gs[i + 1][ny], this.gs[i][ny]); J(this.gp[i][0], this.gs[i][0], this.gs[i + 1][0], this.gp[i + 1][0]); } for (let j = 0; j < ny; j++) J(this.gp[0][j], this.gp[0][j + 1], this.gs[0][j + 1], this.gs[0][j]);
    // each quad above is wound one way: flip every sheet that does not face away from the hull centre line
    for (let i = 0; i < T.length; i += 3) { const [a, b, c] = [T[i], T[i + 1], T[i + 2]].map(k => X.slice(k * 3, k * 3 + 3)), u = b.map((q, k) => q - a[k]), w = c.map((q, k) => q - a[k]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], m = [0, 1, 2].map(k => (a[k] + b[k] + c[k]) / 3), r = [m[0] * .08, m[1] - D * .5, m[2] * (abs(m[2]) > .2 ? 1 : 0)]; if (n[0] * r[0] + n[1] * r[1] + n[2] * r[2] < 0) { const q = T[i + 1]; T[i + 1] = T[i + 2]; T[i + 2] = q; } }
    this.X = new Float64Array(X); this.t = new Int32Array(T); this.nt = T.length / 3; this.nn = X.length / 3; this.p = new Float64Array(X.length); this.v = new Float64Array(X.length); this.f = new Float64Array(X.length); this.hs = new Float32Array(this.nn);
    this.m = new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1]); this.q = [0, 0, 0, 1]; this.c = [0, 0, 0]; this.vel = [0, 0, 0]; this.om = [0, 0, 0]; this.pose = { p: [0, 0, 0], m: this.m };
    this.I = [this.mass * (.38 * B) ** 2, this.mass * (.26 * L) ** 2, this.mass * (.26 * L) ** 2]; this.am = [.05, .8, .9]; this.aI = [.25, .5, .9]; this.k = 0; this.c[1] = this.kg - 4.5; this.sync();
  }
  sync() { const [x, y, z, w] = this.q, m = this.m; m[0] = 1 - 2 * (y * y + z * z); m[1] = 2 * (x * y - z * w); m[2] = 2 * (x * z + y * w); m[3] = 2 * (x * y + z * w); m[4] = 1 - 2 * (x * x + z * z); m[5] = 2 * (y * z - x * w); m[6] = 2 * (x * z - y * w); m[7] = 2 * (y * z + x * w); m[8] = 1 - 2 * (x * x + y * y); const c = this.c, k = this.kg, e = this.lcg; this.pose.p[0] = c[0] - m[1] * k - m[0] * e; this.pose.p[1] = c[1] - m[4] * k - m[3] * e; this.pose.p[2] = c[2] - m[7] * k - m[6] * e; }
  place(x, z, yaw = 0, speed = 0) { this.q = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]; this.c[0] = x; this.c[2] = z; this.sync(); this.vel = [this.m[0] * speed, 0, this.m[6] * speed]; this.om = [0, 0, 0]; }
  // F: extra forces [{at:[world], f:[N]}], flood: a Flood whose water rides along as weight at its centre of mass
  step(h, sea, flood, extra) {
    const { X, p, v, f, m, c, vel, om, nn, pose } = this, P = pose.p; for (let i = 0; i < nn; i++) { const o = i * 3, x = X[o], y = X[o + 1], z = X[o + 2]; p[o] = P[0] + m[0] * x + m[1] * y + m[2] * z; p[o + 1] = P[1] + m[3] * x + m[4] * y + m[5] * z; p[o + 2] = P[2] + m[6] * x + m[7] * y + m[8] * z; const rx = p[o] - c[0], ry = p[o + 1] - c[1], rz = p[o + 2] - c[2]; v[o] = vel[0] + om[1] * rz - om[2] * ry; v[o + 1] = vel[1] + om[2] * rx - om[0] * rz; v[o + 2] = vel[2] + om[0] * ry - om[1] * rx; }
    if (this.k++ % 10 === 0) seaHeights(p, nn, this.hs, sea); f.fill(0); this.wet = hydro({ p, v, w: null, t: this.t, nt: this.nt, hs: this.hs, f, h }); let fx = 0, fy = -this.mass * G, fz = 0, tx = 0, ty = 0, tz = 0; const add = (x, y, z, a, b, d) => { fx += a; fy += b; fz += d; const rx = x - c[0], ry = y - c[1], rz = z - c[2]; tx += ry * d - rz * b; ty += rz * a - rx * d; tz += rx * b - ry * a; };
    for (let i = 0; i < nn * 3; i += 3) if (f[i] || f[i + 1] || f[i + 2]) add(p[i], p[i + 1], p[i + 2], f[i], f[i + 1], f[i + 2]);
    let M = this.mass; if (flood) { const W = flood.water, [x, y, z] = W.com; M += W.mass; if (W.mass > 1) add(P[0] + m[0] * x + m[1] * y + m[2] * z, P[1] + m[3] * x + m[4] * y + m[5] * z, P[2] + m[6] * x + m[7] * y + m[8] * z, 0, -W.mass * G, 0); } if (extra) for (const e of extra) add(...e.at, ...e.f);
    // momentum in ship axes, where added mass differs along and across the hull
    const L = (a, b, d, k) => m[k] * a + m[k + 3] * b + m[k + 6] * d, a = [0, 1, 2].map(k => L(fx, fy, fz, k) / (M * (1 + this.am[k]))), r = [0, 1, 2].map(k => L(tx, ty, tz, k) / (this.I[k] * (M / this.mass) * (1 + this.aI[k]))), wb = [0, 1, 2].map(k => L(om[0], om[1], om[2], k)); wb[0] *= 1 - .12 * h;
    for (let k = 0; k < 3; k++) { vel[k] += (m[k * 3] * a[0] + m[k * 3 + 1] * a[1] + m[k * 3 + 2] * a[2]) * h; } for (let k = 0; k < 3; k++) wb[k] += r[k] * h; for (let k = 0; k < 3; k++) { om[k] = m[k * 3] * wb[0] + m[k * 3 + 1] * wb[1] + m[k * 3 + 2] * wb[2]; c[k] += vel[k] * h; }
    const q = this.q, [x, y, z, w] = q, s = h / 2; q[0] += s * (om[0] * w + om[1] * z - om[2] * y); q[1] += s * (om[1] * w + om[2] * x - om[0] * z); q[2] += s * (om[2] * w + om[0] * y - om[1] * x); q[3] -= s * (om[0] * x + om[1] * y + om[2] * z); const l = 1 / Math.hypot(...q); for (let k = 0; k < 4; k++) q[k] *= l; this.sync();
  }
  get heel() { return Math.atan2(-this.m[5], this.m[4]) * 57.2958; } // + = starboard side down
  get trim() { return Math.asin(clamp(this.m[3], -1, 1)) * 57.2958; } // + = bow up
}
// A standard set of compartments for the test ship: 8 holds, engine room, side ballast tanks and a 'tween deck above the bulkheads.
export function testCompartments(ship, o = {}) {
  const F = new Flood(), { L, B, D } = ship, n = o.n || 8, top = o.top ?? 5.7, id = { hold: [], deck: [], port: [], stbd: [], doors: [] };
  const hb = (x, y) => max(.25, halfBreadth(x / L + .5, y / D) * B / 2 * .97), sec = (x0, x1, y0, y1) => { const q = y => [[x0, -hb(x0, y)], [x1, -hb(x1, y)], [x1, hb(x1, y)], [x0, hb(x0, y)]]; return { bottom: q(y0), top: q(y1), y0, y1 }; };
  for (let i = 0; i < n; i++) { const x0 = -L / 2 + 1 + (L - 3) * i / n, x1 = -L / 2 + 1 + (L - 3) * (i + 1) / n, xm = (x0 + x1) / 2; id.hold.push(F.compartment({ name: ['Steering gear', 'Aft hold', 'Engine room', 'Auxiliaries', 'Stores', 'Crew cabins', 'Forward hold', 'Forepeak'][i] || 'Hold ' + i, ...sec(x0, x1, .9, top), perm: .85, vent: { area: .06, at: [xm, D + 1.2, 0] } })); }
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { const x0 = -14 + i * 14; (s < 0 ? id.port : id.stbd).push(F.compartment({ name: (s < 0 ? 'Port' : 'Starboard') + ' ballast ' + (i + 1), box: [x0, .1, s < 0 ? -4 : 0, x0 + 14, .9, s < 0 ? 0 : 4], perm: .97, fill: .5, vent: { area: .01, at: [x0 + 7, D + 1, s * 5] } })); }
  const m = 4; for (let i = 0; i < m; i++) { const x0 = -L / 2 + 1 + (L - 3) * i / m, x1 = -L / 2 + 1 + (L - 3) * (i + 1) / m, xm = (x0 + x1) / 2; id.deck.push(F.compartment({ name: 'Main deck ' + (i + 1), ...sec(x0, x1, top, D), perm: .9, vent: { area: 1.2, at: [xm, D + .25, (i % 2 ? 1 : -1) * 2.5], h: .4 } })); if (i) id.doors.push(F.opening({ a: id.deck[i - 1], b: id.deck[i], at: [x0, top + 1, 0], area: 1.8, h: 1.9, door: true, open: o.doors ?? 1, burst: 3e4, leak: .01 })); }
  for (let i = 0; i < n; i++) F.opening({ a: id.hold[i], b: id.deck[i * m / n | 0], at: [F.comps[id.hold[i]].com[0], top, 0], area: 1.6, h: .1 }); // stairs up to the main deck: this is how water climbs over the bulkheads
  return { F, id };
}
