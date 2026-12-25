/* A railway car as one tearable shell (src/jet/shell.js): a welded or riveted tube of sheets on a heavy floor, end walls, two bogies and two
   coupler heads, all in one body. x forward, y up from the rail head, z to the right; no three.js, so it runs headless.
     buildBody(spec) -> J
   spec: { len, xs: ring positions front to back, prof: closed outline [[z, y]...] from the roof centre round by the right side, warp(x, z, y) -> [x, y, z]
           floor: [a0, a1] outline numbers that are floor, mass, bogies: { x: [front, rear], base, r, mass }, coup: { x, y, front, rear },
           walls: [{ i: ring number, kind }], weak(i, a) -> strength, mat: overrides, scale: of all strengths (a road car is no railway car), tough: how much more its sheets stand before they part, bending as easily as ever, half: half width, tall: height, bogies and coup may be left out, load(J): extra masses, open(i, a): no sheet there }
   J:    { S, spec, ring, N(i, a), uv, NA, bog: [{ x, w: [4 wheel nodes], t: [4 frame nodes], pin, all, mounts }], coup: [front node, rear node], base, m, com, I } */
import { Shell, FRAME } from '../jet/shell.js';
export const K = { SKIN: 0, FLOOR: 1, ROOF: 2, END: 3, WALL: 4, BED: 5, SIDE: 6 }, HT = 1 / 500;
export const MAT = { /* one edge of sheet: stiffness N/m, yield N, breaking N, bending stiffness */
  [K.SKIN]: { k: 2.2e7, fy: 6.76e+04, fb: 1.08e+05, bend: 9e5 }, [K.ROOF]: { k: 1.7e7, fy: 5.22e+04, fb: 8.28e+04, bend: 6e5 }, [K.FLOOR]: { k: 4.5e7, fy: 3.04e+05, fb: 4.64e+05, bend: 2.2e6 },
  [K.END]: { k: 2.2e7, fy: 7.8e+04, fb: 1.22e+05, bend: 1.2e6 }, [K.WALL]: { k: 9e6, fy: 3.77e+04, fb: 5.8e+04, bend: 2.5e5 }, [K.BED]: { k: 6e7, fy: 4.93e+05, fb: 7.54e+05, bend: 3e6 }, [K.SIDE]: { k: 1.6e7, fy: 4.35e+04, fb: 6.96e+04, bend: 5e5 } };
export function buildBody(spec) {
  const { xs, prof, floor, coup } = spec, bogies = spec.bogies || { x: [], mass: 0 }, NA = prof.length, NR = xs.length, rows = NR * NA + 200, S = new Shell(Math.ceil(rows * 2.5), rows * 14, rows * 3, { h: HT, gap: .3, foot: .5, sole: .32, rivets: 5 });
  const J = { S, spec, uv: [], ring: [], NA, NR, XS: xs, sets: {}, bog: [], coup: [] }, warp = spec.warp || ((x, z, y) => [x, y, z]), mat = { ...MAT, ...spec.mat };
  const isFloor = a => a >= floor[0] && a < floor[1], N = J.N = (i, a) => J.ring[i][(a + NA * 4) % NA];
  /* outline length, for the paint */
  const per = [0]; for (let a = 0; a < NA; a++) { const p = prof[a], q = prof[(a + 1) % NA]; per.push(per[a] + Math.hypot(q[0] - p[0], q[1] - p[1])); } J.per = per; J.round = per[NA];
  xs.forEach((x, i) => { const R = []; for (let a = 0; a < NA; a++) { const [z, y] = prof[a], [X, Y, Z] = warp(x, z, y, i), n = S.node(X, Y, Z, 10); S.str[n] = spec.weak ? spec.weak(i, a) : 1; if (spec.joint ? spec.joint(i, a) : i % 4 === 1) S.joint[n] = 1; R.push(n); } J.ring.push(R); });
  const tri = (a, b, c, k, cl, u) => { const i = S.tri(a, b, c, k, cl); J.uv[i] = u || null; return i; };
  const kindOf = (i, a) => isFloor(a) ? K.FLOOR : spec.kind ? spec.kind(i, a) : prof[a][1] > spec.eaves && prof[(a + 1) % NA][1] > spec.eaves - .5 ? K.ROOF : K.SKIN;
  for (let i = 0; i < NR - 1; i++) for (let a = 0; a < NA; a++) {
    if (spec.open && spec.open(i, a)) continue; const A = N(i, a), B = N(i, a + 1), C = N(i + 1, a + 1), D = N(i + 1, a), k = kindOf(i, a), u = [[xs[i], per[a]], [xs[i], per[a + 1]], [xs[i + 1], per[a + 1]], [xs[i + 1], per[a]]], cl = k === K.FLOOR ? .2 : .3;
    if ((i + a) % 2) { tri(A, D, B, k, cl, [u[0], u[3], u[1]]); tri(B, D, C, k, cl, [u[1], u[3], u[2]]); } else { tri(A, C, B, k, cl, [u[0], u[2], u[1]]); tri(A, D, C, k, cl, [u[0], u[3], u[2]]); }
  }
  /* walls across the car: the outline, a smaller one inside it, and a middle point; u, v there are z and y, marked by a third number */
  J.walls = []; for (const w of spec.walls) {
    const R = J.ring[w.i], x0 = S.x0, half = [], out = w.i === 0 ? 1 : -1; let cy = 0, cx = 0; for (const n of R) { cy += x0[n * 3 + 1] / NA; cx += x0[n * 3] / NA; } const bulge = w.bulge || 0;
    for (let a = 0; a < NA; a += 2) { const n = R[a] * 3, q = w.inner || .5, m = S.node(x0[n] * q + cx * (1 - q) + bulge * .8, cy + (x0[n + 1] - cy) * q, x0[n + 2] * q, 12); half.push(m); } const mid = S.node(cx + bulge, cy, 0, 14), U = n => [x0[n * 3 + 2], x0[n * 3 + 1], w.face || 0], k = w.kind, H = half.length, put = (a, b, c) => out < 0 ? tri(a, c, b, k, k === K.END ? .8 : 0, [U(a), U(c), U(b)]) : tri(a, b, c, k, k === K.END ? .8 : 0, [U(a), U(b), U(c)]), T = [];
    for (let h = 0; h < H; h++) { const a = half[h], b = half[(h + 1) % H], p = R[h * 2], q = R[h * 2 + 1], r = R[(h * 2 + 2) % NA]; T.push(put(a, p, q), put(a, q, b), put(b, q, r), put(mid, a, b)); } J.walls.push({ i: w.i, half, mid, T, kind: k });
  }
  /* hidden frames: rings kept round, stringers over three bays, and a deep floor */
  const fr = (a, b, k, fy, fb, z) => S.beam(a, b, FRAME, k, fy, fb, z), F = (spec.frames || 1) * 1.5;
  for (let i = 0; i < NR; i++) {
    for (let a = 0; a < NA; a++) fr(N(i, a), N(i, a + 3), 1.2e7 * F, 3e4 * F, 6e4 * F); for (let a = 0; a < NA / 2; a++) fr(N(i, a), N(i, a + NA / 2), 6e6 * F, 1.8e4 * F, 3.4e4 * F);
    if (i + 3 < NR) for (let a = 0; a < NA; a++) { const f = isFloor(a) || a === floor[1]; fr(N(i, a), N(i + 3, a), f ? 4e7 : 1.6e7, f ? 3.4e5 : 1e5, f ? 5.2e5 : 1.6e5); }
    if (i + 1 < NR) for (let a = floor[0]; a <= floor[1]; a++) { const up = floor[0] - 2 - (a - floor[0]) * 0; if (a === floor[0]) fr(N(i, a), N(i + 1, up), 1.4e7 * F, 5e4 * F, 8e4 * F); if (a === floor[1]) fr(N(i, a), N(i + 1, floor[1] + 2), 1.4e7 * F, 5e4 * F, 8e4 * F); }
  }
  for (const w of J.walls) if (w.kind === K.END) for (const n of w.half) { const o = n * 3; let b = -1, m = 1e9; const j = w.i === 0 ? 2 : NR - 3; for (const q of J.ring[j]) { const d = Math.hypot(S.x0[q * 3 + 1] - S.x0[o + 1], S.x0[q * 3 + 2] - S.x0[o + 2]); if (d < m) { m = d; b = q; } } fr(n, b, 1.5e7, 6e4, 1.1e5); }
  /* sheet masses: floor and what hangs under it weigh most */
  { const body = spec.mass - bogies.x.length * bogies.mass - (coup ? 240 : 0), wt = new Float64Array(S.nn); let t = 0; for (let i = 0; i < S.nn; i++) { const y = S.x0[i * 3 + 1]; t += wt[i] = y < spec.floorY + .3 ? spec.low || 3.4 : 1; } for (let i = 0; i < S.nn; i++) S.w[i] = t / (wt[i] * body); }
  /* bogies: a box of eight heavy points with a pin under the floor. The lower four are where the wheels touch the rail */
  for (const xb of bogies.x) {
    const b2 = bogies.base / 2, w = [], t = [], m = bogies.mass, top = bogies.top || .7; for (const e of [1, -1]) for (const s of [-1, 1]) { w.push(S.node(xb + e * b2, 0, s * .75, m * .13)); } for (const e of [1, -1]) for (const s of [-1, 1]) t.push(S.node(xb + e * b2, top, s * .98, m * .09)); const pin = S.node(xb, top + .08, 0, m * .12), all = [...w, ...t, pin], mounts = [];
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) fr(all[i], all[j], 7e7, 7e5, 1.1e6, .4);
    const X = S.x0, near = J.ring.flatMap((R, i) => { const L = []; for (let a = floor[0]; a <= floor[1]; a++) L.push(N(i, a)); return L; }).map(n => [n, X[n * 3] - xb, X[n * 3 + 2]]);
    const link = (n, L, k, fy, fb) => { for (const q of L) mounts.push(fr(n, q[0], k, fy, fb, .5)); }, by = (x, z) => near.map(q => [q[0], Math.hypot(q[1] - x, q[2] - z)]).sort((p, q) => p[1] - q[1]);
    link(pin, by(0, 0).slice(0, 8), 2.6e7, 1.5e5, 2.4e5); t.forEach((n, i) => link(n, by(X[n * 3] - xb, X[n * 3 + 2]).slice(0, 3), 1.6e7, 1.1e5, 1.8e5)); J.bog.push({ x: xb, w, t, pin, all, mounts });
  }
  /* coupler heads on a short beam to the floor */
  for (const [e, x] of coup ? [[0, coup.front], [1, coup.rear]] : []) { const n = S.node(x, coup.y, 0, 120), i = e ? NR - 1 : 0, j = e ? NR - 3 : 2; const L = []; for (let a = floor[0]; a <= floor[1]; a++) L.push(N(i, a), N(j, a)); for (const q of L) fr(n, q, 3e7, 3.4e5, 5.5e5, .5); J.coup.push(n); }
  if (spec.load) spec.load(J);
  S.sew(k => mat[k]); for (let b = 0; b < S.nb; b++) if (S.bt[b] === 0 && !S.riv[b]) { S.fb[b] *= 1.25; S.fy[b] *= 1.12; } if (spec.tough) for (let b = 0; b < S.nb; b++) if (S.bt[b] === 0) S.fb[b] *= spec.tough; if (spec.scale) for (let b = 0; b < S.nb; b++) { S.k[b] *= spec.scale; S.fy[b] *= spec.scale; S.fb[b] *= spec.scale; } S.finish(); J.base = { nn: S.nn, nt: S.nt, nb: S.nb, t: S.t.slice(0, S.nt * 3) };
  /* what it weighs and how that is spread, about the centre of mass */
  let m = 0; const c = [0, 0, 0], X = S.x0, I = [0, 0, 0]; for (let i = 0; i < S.nn; i++) { const q = 1 / S.w[i]; m += q; for (let k = 0; k < 3; k++) c[k] += X[i * 3 + k] * q; } for (let k = 0; k < 3; k++) c[k] /= m; c[2] = 0; for (let i = 0; i < S.nn; i++) { const q = 1 / S.w[i], x = X[i * 3] - c[0], y = X[i * 3 + 1] - c[1], z = X[i * 3 + 2]; I[0] += q * (y * y + z * z); I[1] += q * (x * x + z * z); I[2] += q * (x * x + y * y); } J.m = m; J.com = c; J.I = I; return J;
}
