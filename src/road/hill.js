/* The second map of the highway: a four-lane road that winds up a hillside with two hairpins, rock on one side and a long way down on
   the other. The same functions as lay.js, which hands them out once setMap('hill') has been called. Plain numbers, no graphics.

   The road doubles back on itself, so x says nothing about where on the road one is. A place is (s, d): s metres along the centre
   line, uphill, 0 in the middle; d metres to the right of it, looking uphill. Traffic going up keeps to d > 0, traffic going down to d < 0,
   and nothing but paint lies between them.

     along(x, z) -> s of the nearest point of the road      across(x, z) -> d          both remember the last question, so ask in pairs
     spot(s, d, out) -> x, z, and y on the paved plane       dirAt(s) -> heading       bendAt(s) -> curvature, right turns positive
     rise(s) -> height of the centre line                    gradeAt(s) -> dy/ds       bankAt(s) -> tilt, right side up
     wide(s, side) -> how far the paving reaches on that side: more at the lay-by
     height, normal -> read from squares of 16 m that are worked out when somebody first asks; raw(x, z) is the sum behind them
     natural(x, z) -> the hillside without a road            RAMP the gravel bed for trucks without brakes, LAYBY the viewpoint
     statics() -> rails, trees, boulders, signs              VMAX[0 | 1][i] what the bends allow, going up and coming down          */
import { LAY } from './lay.js';
const { abs, max, min, sin, cos, tan, atan, atan2, hypot, floor, sqrt, round, exp, log, PI } = Math, D = PI / 180;
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
export const LANE = 3.66, LANES = 2, INNER = .3, OUTER = INNER + LANE * LANES, EDGE = OUTER + 2.4, RAIL = EDGE + .42, VERGE = 1.5;

/* ---- the line: straights and bends one after the other. [metres] or [degrees, radius, metres of easing in and out] */
const COURSE = [[104], [-26, 170, 30], [34], [36, 125, 34], [30], [-34, 150, 34], [52], [-160, 56, 34], [40], [-20, 150, 30], [22], [42, 92, 34], [26], [-36, 110, 34], [38], [162, 55, 34], [44], [26, 140, 30], [26], [-34, 125, 34], [44], [18, 170, 30], [150]];
const LINE = (() => {
  const K = []; for (const c of COURSE) { if (c.length === 1) { K.push([c[0], 0, 0]); continue; } const [a, R, e] = c, k = Math.sign(a) / R, l = abs(a) * D * R - e; K.push([e, 0, k], [l, k, k], [e, k, 0]); }
  const L = K.reduce((a, q) => a + q[0], 0), n = floor(L), X = new Float64Array(n + 1), Z = new Float64Array(n + 1), T = new Float64Array(n + 1), C = new Float64Array(n + 1); let q = 0, at = 0, x = 0, z = 0, t = 8 * D; const sub = 8, h = 1 / sub;
  for (let i = 0; i <= n; i++) { X[i] = x; Z[i] = z; T[i] = t; for (let j = 0; j < sub; j++) { const s = i + (j + .5) * h; while (q < K.length - 1 && s > at + K[q][0]) at += K[q++][0]; const k = K[q][1] + (K[q][2] - K[q][1]) * clamp((s - at) / K[q][0]); if (!j) C[i] = k; t += k * h / 2; x += cos(t) * h; z += sin(t) * h; t += k * h / 2; } }
  return { n, X, Z, T, C };
})();
export const N = LINE.n, MID = N / 2, END = floor(MID - 84); /* what lies beyond END is inside a tunnel */
{ let mx = 0, mz = 0; for (let i = 0; i <= N; i++) { mx += LINE.X[i] / (N + 1); mz += LINE.Z[i] / (N + 1); } for (let i = 0; i <= N; i++) { LINE.X[i] -= mx; LINE.Z[i] -= mz; } }
const { X: LX, Z: LZ, T: LT, C: LC } = LINE;
/* heights: about seven per cent, less in the hairpins; the tilt follows the bend */
const LY = new Float64Array(N + 1), LG = new Float64Array(N + 1), LB = new Float64Array(N + 1);
{ const g = new Float64Array(N + 1), blur = (A, w) => { const o = A.slice(), q = new Float64Array(N + 2); for (let i = 0; i <= N; i++) q[i + 1] = q[i] + A[i]; for (let i = 0; i <= N; i++) { const a = max(0, i - w), b = min(N, i + w); o[i] = (q[b + 1] - q[a]) / (b - a + 1); } return o; };
  for (let i = 0; i <= N; i++) g[i] = abs(LC[i]) > .015 ? .045 : .072; const G = blur(blur(g, 22), 22); let y = 17; for (let i = 0; i <= N; i++) { LG[i] = G[i]; LY[i] = y; y += G[i]; } const B = blur(LC, 14); for (let i = 0; i <= N; i++) LB[i] = -clamp(B[i] * 5, -.05, .05); }
const at = (A, s) => { const q = clamp(s + MID, 0, N - 1e-6), i = floor(q), u = q - i; return A[i] + (A[i + 1] - A[i]) * u; };
export const dirAt = s => at(LT, s), bendAt = s => at(LC, s), rise = s => at(LY, s), gradeAt = s => at(LG, s), bankAt = s => at(LB, s);
export function spot(s, d, o = [0, 0, 0]) { const q = clamp(s + MID, 0, N - 1e-6), i = floor(q), u = q - i, t = LT[i] + (LT[i + 1] - LT[i]) * u, e = s + MID - q; o[0] = LX[i] + (LX[i + 1] - LX[i]) * u - sin(t) * d + cos(t) * e; o[2] = LZ[i] + (LZ[i + 1] - LZ[i]) * u + cos(t) * d + sin(t) * e; o[1] = LY[i] + (LY[i + 1] - LY[i]) * u + (LB[i] + (LB[i + 1] - LB[i]) * u) * d; return o; }

/* ---- nearest point of the road: a coarse map says where to begin, a few steps along the line do the rest */
const HC = 8, HN = 256, hint = new Int16Array(HN * HN).fill(-1);
let px = NaN, pz = NaN, ps = 0, pd = 0;
function find(x, z) {
  px = x; pz = z; const a = floor(x / HC) + HN / 2, b = floor(z / HC) + HN / 2, inn = a >= 0 && b >= 0 && a < HN && b < HN; let k = inn ? hint[b * HN + a] : -1;
  if (k < 0) { const cx = inn ? (a - HN / 2 + .5) * HC : x, cz = inn ? (b - HN / 2 + .5) * HC : z; let bd = 1e18; for (let i = 0; i <= N; i += 4) { const q = (LX[i] - cx) ** 2 + (LZ[i] - cz) ** 2; if (q < bd) { bd = q; k = i; } } if (inn) hint[b * HN + a] = k; }
  let d = (LX[k] - x) ** 2 + (LZ[k] - z) ** 2; for (;;) { const e = k < N ? (LX[k + 1] - x) ** 2 + (LZ[k + 1] - z) ** 2 : 1e18, f = k > 0 ? (LX[k - 1] - x) ** 2 + (LZ[k - 1] - z) ** 2 : 1e18; if (e < d && e <= f) { k++; d = e; } else if (f < d) { k--; d = f; } else break; }
  const c = cos(LT[k]), s = sin(LT[k]), ex = x - LX[k], ez = z - LZ[k], t = ex * c + ez * s, n = ez * c - ex * s, q = 1 - LC[k] * n, u = clamp(t / (q > .2 ? q : .2), k ? -.75 : -1e9, k < N ? .75 : 1e9); ps = k - MID + u; const w = clamp(u, -1, 1), off = LC[k] * w * w / 2; pd = n - off - LC[k] * w * (t - u);
}
export const along = (x, z) => { if (x !== px || z !== pz) find(x, z); return ps; };
export const across = (x, z) => { if (x !== px || z !== pz) find(x, z); return pd; };

/* ---- the hillside ------------------------------------------------------------------------------------------------------------ */
const hash = (i, j) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
/* turned by a different angle for each size, or the lattice would show */
export function vnoise(X, Z) { const x = X * .8 - Z * .6 + 31.7, z = X * .6 + Z * .8 - 12.3, i = floor(x), j = floor(z), u = x - i, v = z - j, a = u * u * u * (u * (u * 6 - 15) + 10), b = v * v * v * (v * (v * 6 - 15) + 10), p = hash(i, j), q = hash(i + 1, j), r = hash(i, j + 1), s = hash(i + 1, j + 1); return (p + (q - p) * a) * (1 - b) + (r + (s - r) * a) * b - .5; }
const soften = (x, w) => x > w * 12 ? x : x < -w * 12 ? 0 : w * log(1 + exp(x / w));
/* the lie of the country without the road: a valley along x, our hill to the north of it, others beyond */
const STEEP = .47, FOOT = 172, short = x => 240 * (1 - exp(-x / 240));
export const HP = { lo: 0, hi: 0 }; /* the two hairpins: s of the middle */
{ let a = 0, b = 0; for (let i = 0; i <= N; i++) { if (LC[i] < -.0177) { HP.lo += i; a++; } if (LC[i] > .018) { HP.hi += i; b++; } } HP.lo = HP.lo / a - MID; HP.hi = HP.hi / b - MID; }
const NOSE = [HP.lo, HP.hi].map(s => spot(s, 0));
function country(x, z) {
  let h = STEEP * (FOOT - z) + 34 * vnoise(x / 260 + 7, z / 260);
  /* the hill ends beyond each hairpin: that is where somebody without brakes leaves it */
  const e = x - NOSE[0][0] - 6, w = NOSE[1][0] - 6 - x; h -= .5 * short(soften(e, 14)) * smooth(-280, -150, z) + .46 * short(soften(w, 14)) * smooth(NOSE[1][2] - 150, NOSE[1][2] - 40, z) * (1 - .75 * smooth(60, 150, z));
  h = 232 - soften(232 + 60 * vnoise(x / 420, z / 420 + 3) - h, 16) + 60 * vnoise(x / 420, z / 420 + 3);
  h = soften(h, 9) + 1.6 * vnoise(x / 70, z / 70);
  /* across the valley */
  const f = z - 640 - 160 * vnoise(x / 600 + 2, 5); if (f > -420) h += soften(f * .34 + 40 * vnoise(x / 300, z / 300 + 9), 20) * 1 - soften((f * .34 + 40 * vnoise(x / 300, z / 300 + 9)) - 170 - 160 * vnoise(x / 700, z / 900), 24);
  return h;
}
/* and pulled into place along the road, so that it runs along the slope and not through it */
const PIN = []; for (let i = 0; i <= N; i += 14) { const s = i - MID, t = smooth(END - 34, END + 6, abs(s)); PIN.push(LX[i], LZ[i], LY[i] - 2.3 + 20 * t - country(LX[i], LZ[i])); }
const REACH = 1 / 95 ** 4;
export function natural(x, z) {
  let w = REACH, v = 0, near = 1e18; for (let i = 0; i < PIN.length; i += 3) { const a = PIN[i] - x, b = PIN[i + 1] - z, r = a * a + b * b, e = 1 / ((r + 160) * (r + 160)); w += e; v += e * PIN[i + 2]; if (r < near) near = r; }
  const far = smooth(12, 52, sqrt(near)); return country(x, z) + v / w + (far + .12) * (13 * (.18 - abs(vnoise(x / 74 + 3, z / 96))) + 3.4 * vnoise(x / 23, z / 23 + 11)) + .5 * vnoise(x / 9, z / 9);
}
/* ---- what was built: paving, a shelf blasted out on one side and tipped over the other, a gravel ramp, a place to stop and look */
export const LAYBY = { s: -26, side: -1, len: 92, deep: 8 };
export const RAMP = { side: -1, s0: 0, s1: 0, half: 4.6 }; { const a = HP.hi + 352; RAMP.s0 = a; RAMP.s1 = a - 236; } /* leaves the road coming down, before the upper hairpin */
export const layAt = (s, side) => side === LAYBY.side ? LAYBY.deep * smooth(LAYBY.len / 2, LAYBY.len / 2 - 22, abs(s - LAYBY.s)) : 0;
export const wide = (s, side) => EDGE + layAt(s, side);
/* how far along the ramp a place is, 0 at the road and 1 at the top; its middle is dU metres from the centre line */
export const rampU = s => (RAMP.s0 - s) / (RAMP.s0 - RAMP.s1), rampD = u => 5.8 + 17 * smooth(-.1, 1, u) + 8 * u, rampY = u => 25 * max(0, u - .12) ** 1.5;
export function raw(x, z) {
  let n = natural(x, z); const s = along(x, z), d = across(x, z), a = abs(d), side = d < 0 ? -1 : 1; if (a > 75 || abs(s) > MID - 1) return n;
  const y0 = rise(s), b = bankAt(s), u = rampU(s);
  if (side === RAMP.side && u > 0 && u < 1.06) { const v = min(u, 1), e = max(0, abs(a - rampD(v)) - RAMP.half) + max(0, u - 1) * 60, y = y0 + rampY(v) - b * rampD(v); n = max(y - e * .75, min(n, y + .9 * smooth(0, .9, e) + max(0, e - .9) * 2.2)); }
  const w = wide(s, side), e = a - w; let y = y0 + b * side * min(a, w); const gore = side === RAMP.side && u > 0 && u < 1 ? rampD(u) - RAMP.half - w : 0; if (LAY.cond === 'plowed') y += .5 * smooth(-1.15, -.6, e) * smooth(.9, .2, e); if (e <= 0) return u > .04 && side === RAMP.side && a > OUTER && u < 1 ? max(y, min(n, y0 + rampY(u) - b * a)) : y;
  const down = max(0, e - VERGE), fill = y - .06 * min(e, VERGE) - 1.02 * (down < 3 ? down * down / 6 : down - 1.5), cut = y - .2 * smooth(.1, .7, e) * smooth(1.7, 1.1, e) + (e > 1.5 ? (e - 1.5) * (2.5 + 1.5 * vnoise(s / 7, 4)) : 0);
  const h = max(fill, min(n, cut)); if (gore <= 0) return h; if (e > gore) return n; /* between the road and the ramp: a wedge of level gravel that turns into hillside where there is room */
  return mix(mix(y, y0 + rampY(u) - b * rampD(u), e / gore), h, smooth(7, 15, gore));
}
/* ---- squares of ground, 17 by 17 heights, worked out when first needed */
const TS = 16, TN = 128, tiles = new Array(TN * TN).fill(null), W1 = TS + 1;
export const forget = () => { tiles.fill(null); };
function tile(a, b) { const t = tiles[b * TN + a] = new Float64Array(W1 * W1 + 1), x0 = (a - TN / 2) * TS, z0 = (b - TN / 2) * TS; let m = -1e9; for (let j = 0; j <= TS; j++) for (let i = 0; i <= TS; i++) { const h = t[j * W1 + i] = raw(x0 + i, z0 + j); if (h > m) m = h; } t[W1 * W1] = m; return t; }
export function height(x, z) { const a = floor(x / TS) + TN / 2, b = floor(z / TS) + TN / 2; if (!(a >= 0 && b >= 0 && a < TN && b < TN)) return x === x && z === z ? raw(x, z) : 0; const t = tiles[b * TN + a] || tile(a, b), i = floor(x), j = floor(z), u = x - i, v = z - j, k = (j & 15) * W1 + (i & 15); return (t[k] * (1 - u) + t[k + 1] * u) * (1 - v) + (t[k + W1] * (1 - u) + t[k + W1 + 1] * u) * v; }
export function normal(x, z, o) {
  const a = floor(x / TS) + TN / 2, b = floor(z / TS) + TN / 2; if (!(a >= 0 && b >= 0 && a < TN && b < TN)) { o[0] = o[2] = 0; o[1] = 1; return height(x, z); }
  const t = tiles[b * TN + a] || tile(a, b), i = floor(x), j = floor(z), u = x - i, v = z - j, k = (j & 15) * W1 + (i & 15), p = t[k], q = t[k + 1], r = t[k + W1], w = t[k + W1 + 1], nx = -((q - p) * (1 - v) + (w - r) * v), nz = -((r - p) * (1 - u) + (w - q) * u), l = 1 / sqrt(nx * nx + 1 + nz * nz); o[0] = nx * l; o[1] = l; o[2] = nz * l; return (p * (1 - u) + q * u) * (1 - v) + (r * (1 - u) + w * u) * v;
}
/* the highest ground within reach of a body: nothing above it needs to ask point by point */
export function top(x, z) { const a = floor((x - 9) / TS) + TN / 2, b = floor((z - 9) / TS) + TN / 2, c = floor((x + 9) / TS) + TN / 2, d = floor((z + 9) / TS) + TN / 2; if (!(a >= 0 && b >= 0 && c < TN && d < TN)) return 1e9; let m = -1e9; for (let q = b; q <= d; q++) for (let p = a; p <= c; p++) { const t = tiles[q * TN + p] || tile(p, q); if (t[W1 * W1] > m) m = t[W1 * W1]; } return m; }
export const inRamp = (s, d) => { const u = rampU(s); return d * RAMP.side > OUTER + .6 && u > .05 && u < 1.03 && abs(d * RAMP.side - rampD(min(u, 1))) < RAMP.half + .3; };
export const soft = (x, z) => { const s = along(x, z), d = across(x, z); return abs(d) > wide(s, d < 0 ? -1 : 1) || inRamp(s, d); };
export const pipe = () => false;
/* what rolling costs off the road: loose gravel swallows a truck */
export const mire = (x, z) => { const s = along(x, z), d = across(x, z); return inRamp(s, d) ? .62 : .11; };
export const grip = (x, z) => soft(x, z) ? LAY.c.land : LAY.c.road;

/* ---- how fast the bends can be taken, and braking for them in good time: [going up, coming down], one number for each metre */
export const VMAX = [new Float64Array(N + 1), new Float64Array(N + 1)];
for (let q = 0; q < 2; q++) { const V = VMAX[q]; for (let i = 0; i <= N; i++) V[i] = min(40, sqrt(3.1 / (abs(LC[i]) + 1e-4))); const st = q ? 1 : -1; for (let i = q ? 1 : N - 1; i >= 0 && i <= N; i += st) V[i] = min(V[i], sqrt(V[i - st] ** 2 + 2 * 1.5)); }

/* ---- what stands there ---------------------------------------------------------------------------------------------------------- */
export const SIGNS = [[-650, 1, 'STEEP HILL 1 MILE'], [-470, 1, 'SLOW TRUCKS USE RIGHT LANE'], [-585, -1, 'THANK YOU FOR ARRIVING'], [-150, 1, 'SPEED LIMIT 45'], [-200, -1, 'SHARP CURVE 25'], [60, -1, 'VIEW 200 FT'], [150, 1, 'SHARP CURVE 25'], [110, -1, 'FALLING ROCKS'], [330, -1, 'STOP PRAYING USE BRAKES'], [480, 1, 'NO COVERAGE NEXT 2 MILES'], [RAMP.s0 + 60, -1, 'RUNAWAY TRUCKS 300 FT'], [610, -1, 'TRUCKS USE LOW GEAR'], [-330, 1, 'GUARDRAIL COURTESY OF PANEL & SONS']];
export const GANTRY = [{ x: -545, dir: 1, text: ['Mount Excess', 'Slow trucks', 'Everyone else'], exit: '' }, { x: 560, dir: -1, text: ['Clause Valley 4', 'Seven percent grade', 'Next 2 miles'], exit: '' }];
export const GAPS = [[-452, -432, 1], [58, 74, -1]]; /* where the rail is on order */
const rnd = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
/* does the ground fall away here? */
export const drop = (s, side) => { const w = wide(s, side), p = spot(s, side * (w + 11)), q = rise(s) + bankAt(s) * side * w; return q - raw(p[0], p[2]); };
let made = null;
export function statics() {
  if (made) return made; const S = made = [], put = (kind, s, d, up, h, o = {}) => { const p = spot(s, d), g = o.ground ? raw(p[0], p[2]) : p[1]; S.push({ kind, s, d, x: p[0], z: p[2], y: g + up, h, yaw: -dirAt(s), hold: Infinity, mass: 0, ...o }); return S[S.length - 1]; };
  /* guardrail, four metres a piece: stands where there is something to fall down */
  for (const side of [-1, 1]) for (let s = -END + 6; s < END - 4; s += 4) {
    if (GAPS.some(g => g[2] === side && s > g[0] && s < g[1]) || side === RAMP.side && s < RAMP.s0 + 6 && s > RAMP.s1 - 4 || max(drop(s - 6, side), drop(s, side), drop(s + 6, side)) < 1.7) continue;
    const w = s => wide(s, side) + RAIL - EDGE, a = spot(s - 2, side * w(s - 2)), b = spot(s + 2, side * w(s + 2)), y = (a[1] + b[1]) / 2, l = hypot(b[0] - a[0], b[2] - a[2]); S.push({ kind: 'rail', s, d: side * w(s), side, x: (a[0] + b[0]) / 2, z: (a[2] + b[2]) / 2, y: y + .57, h: [l / 2 + .02, .44, .075], yaw: -atan2(b[2] - a[2], b[0] - a[0]), pitch: atan2(b[1] - a[1], l), hold: 4400, mass: 120, give: 1, box: { wall: true, strong: 1.7e5 } }); }
  for (const g of GANTRY) { const w = EDGE + 1.15; put('gantry', g.x, 0, 6.35, [.45, .95, w], { mass: 2900, gantry: g }); for (const d of [-w, w]) put('leg', g.x, d, 2.9, [.2, 3.6, .2], { hold: 26000, mass: 480, gantry: g }); }
  for (const [s, dir, text] of SIGNS) put('sign', s, dir * (wide(s, dir) + (drop(s, dir) > 1.7 ? 1.05 : .75)), 1.6, [.05, 1.6, .7], { hold: 1500, mass: 38, text, dir });
  /* trees and boulders on the slopes a vehicle can reach; the ones too far off for that are only drawn (hill-view.js) */
  const r = rnd(41), T = []; const room = (x, z, m) => { for (const q of T) if ((q[0] - x) ** 2 + (q[1] - z) ** 2 < (q[2] + m) ** 2) return false; return true; };
  for (let k = 0; k < 9000 && T.length < 250; k++) { const stone = T.length % 4 === 3, s = (r() * 2 - 1) * (END + 40), side = r() < .5 ? -1 : 1, a = 17 + (stone ? 70 : 120) * r() ** 1.3, p = spot(s, side * a), x = p[0], z = p[2]; if (abs(across(x, z)) < a - 3 || drop(clamp(s, -END, END), side) < 2 || abs(across(x, z)) < 15 + layAt(along(x, z), side) || abs(s - LAYBY.s) < 62 && side === LAYBY.side && a < 70 || !room(x, z, stone ? 5 : 4)) continue; if (!stone && vnoise(x / 46 + 5, z / 46) < -.09) continue;
    if (stone) { const q = .5 + 1.1 * r() ** 2; T.push([x, z, q]); S.push({ kind: 'rock', x, z, y: raw(x, z) + q * .25, h: [q, q * .72, q * .85], yaw: r() * 6.28, roll: (r() - .5) * .5, hold: Infinity, mass: 0, size: q, give: 1, box: { strong: 4e6, dent: .01 } }); }
    else { const q = .75 + r() * .75; T.push([x, z, 1]); S.push({ kind: 'tree', x, z, y: raw(x, z) + 2.2 * q, h: [.17 * q, 2.3 * q, .17 * q], yaw: r() * 6.28, hold: 15000 * q * q, mass: 420 * q ** 3, size: q, pine: r() < .62, give: 1, box: { strong: 1.6e5, dent: .02 } }); } }
  return S;
}
