// M/V Total Loss: a 68 m expedition ship as one continuous riveted steel shell. No rendering, no three.js: runs headless.
//
// Ship axes: x forward (0 amidships), y up from the keel, z to starboard. Metres, kg, N, s. She floats at y = WL.
// build() -> J: { S (Shell), hull/deck/house node lookups, spaces (what floods), rooms (where loose things live), edges (which edge of
// which sheet keeps the water of one space out of another) }
import { Shell, FRAME } from '../jet/shell.js';
const { abs, max, min, hypot } = Math, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const LOA = 68, BEAM = 12.5, WL = 4.5, STEM = 30, STERN = -33, HB = BEAM / 2;
// sheet kinds
export const HULL = 0, HOUSE = 1, DECK = 2, FLOOR = 3, BULK = 4, TANK = 5, FUNNEL = 6, ROOF = 7, WING = 8, PART = 9;
export const XS = [-33, -31.4, -29.7, -28, -26.4, -24.5, -22.7, -20.85, -19, -17.17, -15.33, -13.5, -11.67, -9.83, -8, -6.4, -4.75, -3.1, -1.5, .4, 2.25, 4.1, 6, 7.7, 9.4, 11.1, 12.8, 14.5, 16, 17.5, 19, 20.5, 22, 23.5, 25, 26.3, 27.6, 28.8, 30]; // frame stations
export const NI = XS.length, at = x => XS.reduce((b, q, i) => abs(q - x) < abs(XS[b] - x) ? i : b, 0);
export const BHX = [-26.4, -19, -8, -1.5, 6, 14.5, 20.5, 25], BH = BHX.map(at); // watertight bulkheads
export const Y = { tank: 1.2, low: 3.5, main: 5.9, deck: 8.4, boat: 11, bridge: 13.5, top: 16.1 };
const ROW = [0, .02, .42, 1.2, 2.35, 3.5, 4.7, 5.9, 7.15, 8.4, 9.5], LV = [3, 5, 7, 9]; // heights of the hull strakes; the ones that carry decks
export const T1 = [at(-20.85), at(16)], T2 = [at(-13.5), at(12.8)], T3 = [at(7.7), at(12.8)], BUL = at(17.5);

// ---- the lines plan ----------------------------------------------------------------------------------------------------------
export const sheer = x => Y.deck + 1.7 * max(0, (x - 13) / 17) ** 1.9 + .35 * max(0, (-14 - x) / 19) ** 2;
export const keelY = x => 1.1 * max(0, (x - 24) / 6) ** 1.8 + 2.5 * max(0, (-21 - x) / 12) ** 1.5;
const rakeW = x => max(0, (x - 17) / 13) ** 1.7, rake = y => y < WL ? -1.7 * ((WL - y) / WL) ** 1.6 : 4.4 * ((y - WL) / 5.6) ** 1.25;
export const skewX = (x, y) => x + rakeW(x) * rake(y);
export function rowY(x, j) { const k = keelY(x), d = sheer(x); if (j <= 5) return k + ROW[j] * (1 - k / 3.5); if (j === 6) return ROW[6]; if (j === 7) return Y.main; if (j === 8) return lerp(Y.main, d, .5); return j === 9 ? d : d + 1.05; }
// half breadth at frame x, height y
export function half(x, y) {
  const k = keelY(x), h = max(0, y - k), m = HB * (.70 + .30 * (1 - (1 - min(1, h / 1.8)) ** 2.3) ** (1 / 2.3)); let w = 1;
  if (x > 2) { const u = (x - 2) / 28, f = clamp(y / 9.5), p = 1.75 + 2.3 * f ** 1.7; w = max(0, 1 - u ** p); const v = clamp(u * 1.25 - .1); w *= lerp(1, clamp(.16 + h / 5.6) ** .75, v * (1 - ss(6, 10, y) * .7)); } // fine entrance below, flare above
  if (x < -10) { const u = (-10 - x) / 23, g = .06 + .82 * clamp((y - k) / (4.9 - k)) ** 1.5; w *= 1 - u ** 1.45 * (1 - g); }
  return m * w;
}

const m = (k, y, b, bend) => ({ k, fy: k * y, fb: k * b, bend }); // stiffness, and the stretch in metres at which an edge yields and parts
export const MAT = { [HULL]: m(2.6e8, .011, .030, 1.6e7), [HOUSE]: m(1.1e8, .010, .019, 6e6), [DECK]: m(1.9e8, .011, .028, 1e7), [FLOOR]: m(1.6e8, .011, .027, 8e6), [BULK]: m(1.8e8, .011, .029, 1e7), [TANK]: m(2.2e8, .011, .028, 1.2e7), [FUNNEL]: m(7e7, .010, .018, 5e6), [ROOF]: m(1.1e8, .010, .019, 6e6), [WING]: m(1.8e8, .011, .028, 1e7), [PART]: m(6e7, .010, .018, 4e6) };
const STEEL = { [HULL]: 240, [HOUSE]: 130, [DECK]: 210, [FLOOR]: 190, [BULK]: 130, [TANK]: 190, [FUNNEL]: 110, [ROOF]: 130, [WING]: 120, [PART]: 70 }; // kg per m2 with stiffeners and outfit

export function build() {
  const S = new Shell(7400, 46000, 6200, { h: 1 / 600, gap: .62, foot: 1, sole: 1, rivets: 8 }), J = { S, uv: [] }, X0 = S.x0, node = (x, y, z) => S.node(x, y, z, 40), P = n => [X0[n * 3], X0[n * 3 + 1], X0[n * 3 + 2]];
  // one sheet, wound so its front looks along (ox, oy, oz)
  const T = (a, b, c, kind, ox, oy, oz) => { if (a === b || b === c || a === c) return -1; const A = P(a), B = P(b), C = P(c), u = [0, 1, 2].map(k => B[k] - A[k]), v = [0, 1, 2].map(k => C[k] - A[k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; if (hypot(...n) < 1e-3) return -1; return n[0] * ox + n[1] * oy + n[2] * oz >= 0 ? S.tri(a, b, c, kind, 0) : S.tri(a, c, b, kind, 0); };
  const Q = (a, b, c, d, kind, ox, oy, oz, flip) => { if (flip) { T(a, b, d, kind, ox, oy, oz); T(b, c, d, kind, ox, oy, oz); } else { T(a, b, c, kind, ox, oy, oz); T(a, c, d, kind, ox, oy, oz); } };
  // sheets between two rows of nodes that need not have the same count
  const zip = (A, B, kind, ox, oy, oz) => { const f = L => { let s = 0; const d = [0]; for (let i = 1; i < L.length; i++) { const p = P(L[i]), q = P(L[i - 1]); d.push(s += hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) || 1e-3); } return d.map(q => q / (s || 1)); }, a = f(A), b = f(B); let i = 0, j = 0; while (i < A.length - 1 || j < B.length - 1) { if (j >= B.length - 1 || (i < A.length - 1 && a[i] + a[i + 1] <= b[j] + b[j + 1])) { T(A[i], A[i + 1], B[j], kind, ox, oy, oz); i++; } else { T(A[i], B[j + 1], B[j], kind, ox, oy, oz); j++; } } };
  const frame = (a, b, k = 1.2e8, y = .014, z = .03) => a === b ? -1 : S.beam(a, b, FRAME, k, k * y, k * z);

  // ---- hull: H[i][s][j], s 0 port, 1 starboard; both share the keel and the stem
  const H = J.H = XS.map((x, i) => { const r = [[], []], top = i >= BUL ? 10 : 9; for (let j = 0; j <= top; j++) { const y = rowY(x, j), X = skewX(x, y); let z = i === NI - 1 || j === 0 ? 0 : half(x, y); if (j === 1) z = half(x, y) * .52; if (j && z < (j < 3 ? .32 : .1) && r[0][j - 1] === r[1][j - 1] && y - P(r[0][j - 1])[1] < .6) { r[0][j] = r[1][j] = r[0][j - 1]; continue; } if (z < .1) { const n = node(X, y, 0); r[0][j] = r[1][j] = n; } else { r[0][j] = node(X, y, -z); r[1][j] = node(X, y, z); } } return r; });
  for (let i = 0; i < NI - 1; i++) for (let s = 0; s < 2; s++) { const top = min(H[i][s].length, H[i + 1][s].length) - 1; for (let j = 0; j < top; j++) { const y = j < 2 ? -1 : 0; Q(H[i][s][j], H[i + 1][s][j], H[i + 1][s][j + 1], H[i][s][j + 1], HULL, i > 32 ? .5 : 0, y, s ? 1 : -1, (i + j) & 1); } }
  // ---- decks inside: rows of nodes across the ship at each level
  const ER = [at(-19), at(-8)], CH = [at(6), at(14.5)], open = (i, l) => l === 1 && ((i > ER[0] && i < ER[1]) || (i > CH[0] && i < CH[1])); // engine room and hold are two decks high
  const D = J.D = XS.map((x, i) => LV.map((j, l) => { const a = H[i][0][j], b = H[i][1][j]; if (a === b) return [a]; if (open(i, l)) return null; const w = X0[b * 3 + 2], y = X0[a * 3 + 1], px = X0[a * 3], f = w > 3 ? [-.72, -.36, 0, .36, .72] : w > 1.5 ? [-.5, 0, .5] : [0]; return [a, ...f.map(q => node(px, y + (l === 3 ? .1 * (1 - q * q) : 0), q * w)), b]; }));
  const kindOf = l => l === 0 ? TANK : l === 3 ? DECK : FLOOR;
  for (let l = 0; l < 4; l++) for (let i = 0; i < NI - 1; i++) { if (!D[i][l] || !D[i + 1][l] || (l === 1 && ((i >= ER[0] && i < ER[1]) || (i >= CH[0] && i < CH[1])))) continue; zip(D[i][l], D[i + 1][l], kindOf(l), 0, 1, 0); }
  // ---- transverse bulkheads up to the main deck; the transom goes all the way
  const mid = r => r[r.length >> 1];
  const across = (i, top, kind, dir) => { const h = H[i]; zip([h[0][3], h[0][2], h[0][1], h[0][0], h[1][1], h[1][2], h[1][3]].filter((n, k, a) => n !== a[k - 1]), D[i][0], kind, dir, 0, 0); for (let l = 0; l < top; l++) { const A = D[i][l], B = D[i][l + 1], j = LV[l] + 1, a = h[0][j], b = h[1][j]; if (A.length < 3 || B.length < 3) continue; const A1 = A.slice(1, -1), B1 = B.slice(1, -1); zip(A1, B1, kind, dir, 0, 0); T(A[0], A[1], a, kind, dir, 0, 0); T(a, A[1], B[1], kind, dir, 0, 0); T(a, B[1], B[0], kind, dir, 0, 0); const n = A.length - 1, q = B.length - 1; T(A[n], A[n - 1], b, kind, dir, 0, 0); T(b, A[n - 1], B[q - 1], kind, dir, 0, 0); T(b, B[q - 1], B[q], kind, dir, 0, 0); } };
  for (const i of BH) across(i, 2, BULK, 1); across(0, 3, HULL, -1);
  // ---- wing tanks either side of the machinery and the hold, and the keel girder that parts the double bottom
  J.wingX = [at(-8), at(14.5)]; J.wl = {}; for (let i = J.wingX[0]; i < J.wingX[1]; i++) for (const e of [1, 5]) { const a = D[i][0][e], b = D[i + 1][0][e], up = q => D[q][1] ? D[q][1][e] : J.wl[q + '-' + e] ||= node(XS[q], Y.low, X0[D[q][0][e] * 3 + 2]); Q(a, b, up(i + 1), up(i), WING, 0, 0, e === 1 ? 1 : -1, i & 1); if (!D[i][1] || !D[i + 1][1]) { const s = e === 1 ? 0 : 1; Q(H[i][s][5], H[i + 1][s][5], up(i + 1), up(i), FLOOR, 0, 1, 0, i & 1); } }
  J.dbX = [at(-19), at(20.5)]; for (let i = J.dbX[0]; i < J.dbX[1]; i++) Q(H[i][0][0], H[i + 1][0][0], mid(D[i + 1][0]), mid(D[i][0]), WING, 0, 0, 1, i & 1);
  // ---- superstructure, first tier: flush with the ship's side
  const W1 = J.W1 = [], B1 = J.B1 = []; for (let i = T1[0]; i <= T1[1]; i++) { const x = XS[i], w = X0[H[i][1][9] * 3 + 2], y0 = X0[H[i][1][9] * 3 + 1], fr = i === T1[1] ? -.35 : 0; W1[i] = [-1, 1].map(s => node(x + fr * .5, lerp(y0, Y.boat, .5), s * (w - .03))); B1[i] = [-(w - .06), -4.3, -2.15, 0, 2.15, 4.3, w - .06].map(z => node(x + fr, Y.boat, z)); }
  const side = (i, A, B, C, kind) => { for (const s of [0, 1]) { const o = s ? 1 : -1; Q(A(i)[s], A(i + 1)[s], B(i + 1)[s], B(i)[s], kind, 0, 0, o, i & 1); Q(B(i)[s], B(i + 1)[s], C(i + 1)[s], C(i)[s], kind, 0, 0, o, i + 1 & 1); } }, ends = r => [r[0], r[r.length - 1]];
  for (let i = T1[0]; i < T1[1]; i++) { side(i, q => [H[q][0][9], H[q][1][9]], q => W1[q], q => ends(B1[q]), HOUSE); zip(B1[i], B1[i + 1], i >= T2[0] && i < T2[1] ? FLOOR : ROOF, 0, 1, 0); }
  // cross walls: floor row, side nodes, ceiling row; `gap` leaves the middle open for a stair or an archway
  const cross = (F, M, C, kind, dir, gap) => { const f = F.slice(1, -1), c = C.slice(1, -1); if (gap) { const k = f.length >> 1, g = c.length >> 1; zip(f.slice(0, k), c.slice(0, g), kind, dir, 0, 0); zip(f.slice(k + 1), c.slice(g + 1), kind, dir, 0, 0); } else zip(f, c, kind, dir, 0, 0); for (const e of [0, 1]) { const a = e ? F[F.length - 1] : F[0], b = e ? F[F.length - 2] : F[1], g = e ? C[C.length - 1] : C[0], h = e ? C[C.length - 2] : C[1], n = M[e]; T(a, b, n, kind, dir, 0, 0); T(n, b, h, kind, dir, 0, 0); T(n, h, g, kind, dir, 0, 0); } };
  cross(D[T1[0]][3], W1[T1[0]], B1[T1[0]], HOUSE, -1); cross(D[T1[1]][3], W1[T1[1]], B1[T1[1]], HOUSE, 1); J.walls1 = [-13.5, -8, -1.5, 2.25].map(at); for (const i of J.walls1) cross(D[i][3], W1[i], B1[i], PART, 1, i !== at(-13.5));
  // cabin walls between decks, same idea
  J.walls0 = [-15.33, -11.67, -4.75, 2.25, 9.4, 17.5].map(at); for (const i of J.walls0) cross(D[i][2], [H[i][0][8], H[i][1][8]], D[i][3], PART, 1, 1); for (const i of [at(-19), at(-1.5), at(14.5)]) cross(D[i][2], [H[i][0][8], H[i][1][8]], D[i][3], BULK, 1);
  // ---- second tier, inboard of the boats
  const W2 = J.W2 = [], B2 = J.B2 = []; for (let i = T2[0]; i <= T2[1]; i++) { const fr = i === T2[1] ? -.3 : 0; W2[i] = [-1, 1].map(s => node(XS[i] + fr * .5, 12.25, s * 4.27)); B2[i] = [-4.24, -2.15, 0, 2.15, 4.24].map(z => node(XS[i] + fr, Y.bridge, z)); }
  const in2 = q => B1[q].slice(1, -1); for (let i = T2[0]; i < T2[1]; i++) { side(i, q => ends(in2(q)), q => W2[q], q => ends(B2[q]), HOUSE); zip(B2[i], B2[i + 1], i >= T3[0] ? FLOOR : ROOF, 0, 1, 0); }
  cross(in2(T2[0]), W2[T2[0]], B2[T2[0]], HOUSE, -1); cross(in2(T2[1]), W2[T2[1]], B2[T2[1]], HOUSE, 1); J.walls2 = [-8, -1.5, 4.1].map(at); for (const i of J.walls2) cross(in2(i), W2[i], B2[i], PART, 1, 1);
  // ---- wheelhouse with raked windows, and its wings reaching out over the side
  const W3 = J.W3 = [], B3 = J.B3 = [], G3 = J.G3 = []; for (let i = T3[0]; i <= T3[1]; i++) { const e = i === T3[1], fr = e ? .55 : 0; W3[i] = [-1, 1].map(s => node(XS[i] + (e ? -.05 : 0), 14.55, s * 4.22)); B3[i] = [-4.45, -2.2, 0, 2.2, 4.45].map(z => node(XS[i] + fr + (e ? .35 * (1 - (z / 4.5) ** 2) : 0), Y.top, z)); if (i >= T3[1] - 2) G3[i] = [-1, 1].map(s => [node(XS[i], Y.bridge, s * 6.55), node(XS[i], 14.55, s * 6.55)]); }
  for (let i = T3[0]; i < T3[1]; i++) { side(i, q => ends(B2[q]), q => W3[q], q => ends(B3[q]), HOUSE); zip(B3[i], B3[i + 1], ROOF, 0, 1, 0); if (G3[i] && G3[i + 1]) for (const s of [0, 1]) { const o = s ? 1 : -1, a = ends(B2[i])[s], b = ends(B2[i + 1])[s]; Q(a, b, G3[i + 1][s][0], G3[i][s][0], DECK, 0, 1, 0, i & 1); Q(G3[i][s][0], G3[i + 1][s][0], G3[i + 1][s][1], G3[i][s][1], HOUSE, 0, 0, o, i & 1); } }
  cross(B2[T3[0]], W3[T3[0]], B3[T3[0]], HOUSE, -1); cross(B2[T3[1]], W3[T3[1]], B3[T3[1]], HOUSE, 1); for (const s of [0, 1]) { const g = G3[T3[1]][s], r = G3[T3[1] - 2][s], a = ends(B2[T3[1]])[s], b = ends(B2[T3[1] - 2])[s]; Q(a, g[0], g[1], W3[T3[1]][s], HOUSE, 1, 0, 0); Q(b, r[0], r[1], W3[T3[1] - 2][s], HOUSE, -1, 0, 0); }
  // ---- funnel
  J.fun = [0, 1, 2, 3].map(k => Array.from({ length: 10 }, (_, a) => { const q = a / 10 * Math.PI * 2, t = k / 3, r = lerp(1, .82, t); return node(-5.6 - t * 1.5 + Math.cos(q) * 2.1 * r, Y.bridge + .05 + t * 5.4 + (k === 3 ? Math.cos(q) * .25 : 0), Math.sin(q) * 1.45 * r); })); for (let k = 0; k < 3; k++) for (let a = 0; a < 10; a++) { const b = (a + 1) % 10, q = (a + .5) / 10 * Math.PI * 2; Q(J.fun[k][a], J.fun[k][b], J.fun[k + 1][b], J.fun[k + 1][a], FUNNEL, Math.cos(q), 0, Math.sin(q), a + k & 1); }

  // ---- mass: plating by area, then outfit, engines and whatever trims her to her marks
  for (let t = 0; t < S.nt; t++) { const q = S.area[t] * STEEL[S.kind[t]] / 3; for (let k = 0; k < 3; k++) S.mass(S.t[t * 3 + k], q); }
  const spread = (N, kg) => { for (const n of N) S.mass(n, kg / N.length); }, rows = (l, a, b) => { const o = []; for (let i = at(a); i <= at(b); i++) if (D[i][l]) o.push(...D[i][l]); return o; }, all = r => r.flat().filter(n => n !== undefined);
  spread(rows(0, -18, -9), 165e3); spread(rows(0, -7, -2), 60e3); spread(rows(0, 6, 14), 85e3); spread(rows(1, -8, 6), 45e3); spread(rows(1, 14, 20), 20e3); spread(rows(2, -30, 22), 130e3); spread(rows(3, -20, 16), 95e3); spread(all(B1), 55e3); spread(all(B2), 25e3); spread(rows(3, 22, 27), 14e3);
  // ---- joints: vertical butts every third frame, lap seams along three strakes. These edges hold by rivets
  for (let i = 0; i < NI; i++) for (const s of [0, 1]) for (let j = 1; j < H[i][s].length; j++) if (i % 3 === 1 || j === 3 || j === 5 || j === 7) S.joint[H[i][s][j]] = 1; for (const i of BH) for (const r of D[i]) if (r) for (const n of r.slice(1, -1)) S.joint[n] = 1; for (let i = T1[0]; i <= T1[1]; i++) if (i % 3 === 1) for (const n of [...B1[i], ...W1[i]]) S.joint[n] = 1; for (let i = T2[0]; i <= T2[1]; i++) if (i % 4 === 1) for (const n of B2[i]) S.joint[n] = 1;
  for (let i = 0; i < NI; i++) { S.str[H[i][0][0]] = 1.5; if (i >= NI - 7) for (const s of [0, 1]) for (const n of H[i][s]) S.str[n] = 1 + .16 * (i - NI + 8); }
  // ---- frames: ring frames, deck beams, pillars, stringers
  for (let i = 0; i < NI; i++) for (const s of [0, 1]) { const h = H[i][s], o = H[i][1 - s]; for (let j = 0; j + 2 < h.length; j++) frame(h[j], h[j + 2], 1.5e8, .014, .032); if (i === NI - 1) break; frame(h[1], o[2], 1.5e8); if (BH.includes(i)) frame(h[4], o[4], 8e7); if (i + 2 < NI) for (const j of [1, 3, 4, 5, 6, 7, 9]) if (h[j] !== undefined && H[i + 2][s][j] !== undefined) frame(h[j], H[i + 2][s][j], 1.4e8, .016, .032);
    for (let l = 0; l < 4; l++) { const r = D[i][l]; if (!r || r.length < 5) continue; const e = s ? r.length - 1 : 0, d = s ? -1 : 1, j = LV[l]; frame(r[e], r[e + 2 * d], 1.2e8); if (h[j - 1] !== undefined) frame(h[j - 1], r[e + d], 1.2e8); if (h[j + 1] !== undefined) frame(h[j + 1], r[e + d], 1.0e8); if (l === 0) { frame(h[2], r[e + d], 1.4e8); frame(h[1], r[e + d], 1.4e8); frame(h[1], r[e + 2 * d], 1.4e8); frame(h[1], mid(r), 1.2e8); } } }
  for (let i = 0; i < NI - 1; i++) { if (D[i][0].length > 3) frame(H[i][0][0], mid(D[i][0]), 2e8); for (let l = 0; l < 3; l++) { const a = D[i][l], b = D[i][l + 1] || D[i][l + 2]; if (!a || !b) continue; for (const e of a.length > 5 && b.length > 5 ? [1, 3, 5] : [-1]) frame(e < 0 ? mid(a) : a[e], e < 0 ? mid(b) : b[e], 1.2e8, .018, .04); }
    if (i + 2 < NI) for (let l = 0; l < 4; l++) { const a = D[i][l], b = D[i + 2][l]; if (a && b && a.length === b.length && a.length > 3) for (let e = 1; e < a.length - 1; e++) frame(a[e], b[e], 1.1e8, .016, .034); } }
  for (const n in J.wl) { const [q, e] = n.split('-').map(Number), s = e === 1 ? 0 : 1; frame(J.wl[n], D[q][2][e], 9e7); frame(J.wl[n], H[q][s][4], 9e7); frame(J.wl[n], H[q][s][6], 9e7); if (J.wl[q + 2 + '-' + e] !== undefined) frame(J.wl[n], J.wl[q + 2 + '-' + e], 9e7); frame(J.wl[n], D[q][0][e], 9e7); }
  for (let i = T1[0]; i <= T1[1]; i++) { const d = D[i][3], b = B1[i]; for (const s of [0, 1]) { const w = W1[i][s], h = H[i][s], e = s ? 6 : 0, k = s ? -1 : 1; frame(h[8], w, 9e7); frame(h[9], b[e], 9e7); frame(w, b[e + k], 7e7); frame(w, d[s ? d.length - 2 : 1], 7e7); frame(b[e], b[e + 2 * k], 7e7); if (i + 2 <= T1[1]) { frame(w, W1[i + 2][s], 6e7); frame(b[e], B1[i + 2][e], 7e7); } } if (d.length === 7) for (const p of [2, 4]) frame(d[p], b[p], 7e7, .02, .045); if (i + 2 <= T1[1]) for (const e of [1, 2, 3, 4, 5]) frame(b[e], B1[i + 2][e], 6e7); }
  for (let i = T2[0]; i <= T2[1]; i++) { const b = B1[i], c = B2[i]; for (const s of [0, 1]) { const w = W2[i][s], e = s ? 4 : 0, k = s ? -1 : 1; frame(b[s ? 5 : 1], c[e], 6e7); frame(w, c[e + k], 5e7); frame(w, b[s ? 4 : 2], 5e7); frame(c[e], c[e + 2 * k], 5e7); if (i + 2 <= T2[1]) { frame(w, W2[i + 2][s], 5e7); frame(c[e], B2[i + 2][e], 5e7); } } frame(b[3], c[2], 5e7, .02, .045); if (i + 2 <= T2[1]) for (const e of [1, 2, 3]) frame(c[e], B2[i + 2][e], 5e7); }
  for (let i = T3[0]; i <= T3[1]; i++) { const b = B2[i], c = B3[i]; for (const s of [0, 1]) { const w = W3[i][s], e = s ? 4 : 0, k = s ? -1 : 1; frame(b[e], c[e], 5e7); frame(w, c[e + k], 4e7); frame(w, b[e + k], 4e7); frame(c[e], c[e + 2 * k], 4e7); if (i + 2 <= T3[1]) { frame(w, W3[i + 2][s], 4e7); frame(c[e], B3[i + 2][e], 4e7); } if (G3[i]) { const g = G3[i][s]; frame(g[0], b[e + k], 5e7); frame(g[1], w, 4e7); frame(g[0], W2[i][s], 6e7); frame(g[1], b[e], 5e7); } } if (i === T3[0] || i === T3[1]) frame(b[2], c[2], 4e7, .02, .05); }
  { const near = (n, L, k) => L.map(q => [q, hypot(X0[q * 3] - X0[n * 3], X0[q * 3 + 1] - X0[n * 3 + 1], X0[q * 3 + 2] - X0[n * 3 + 2])]).sort((a, b) => a[1] - b[1]).slice(0, k).map(q => q[0]), dk = all(B2); for (let a = 0; a < 10; a++) { for (const q of near(J.fun[0][a], dk, 3)) frame(J.fun[0][a], q, 4e7, .02, .05); for (const q of near(J.fun[1][a], dk, 2)) frame(J.fun[1][a], q, 3e7, .02, .05); for (let k = 0; k < 4; k++) { if (a < 5) frame(J.fun[k][a], J.fun[k][a + 5], 3e7); frame(J.fun[k][a], J.fun[k][(a + 3) % 10], 3e7); if (k < 2) frame(J.fun[k][a], J.fun[k + 2][a], 4e7); } } }
  S.sew(k => MAT[k]); for (let b = 0; b < S.nb; b++) if (S.riv[b]) { S.fb[b] *= .8; S.fy[b] *= .8; } // riveted laps give first
  trimToMarks(J); S.finish(); J.base = { nn: S.nn, nt: S.nt, nb: S.nb, t: S.t.slice(0, S.nt * 3) };
  seal(J); J.rooms = ROOMS(); return J;
}

// ---- what floods: nine holds under the main deck, wing tanks, double bottom, and four sections between decks that the bulkheads do not divide ----
export const HOLDS = ['Steering gear', 'Stores', 'Engine room', 'Generators', 'Crew cabins', 'Cargo hold', 'Forward cabins', 'Chain locker', 'Forepeak'], ZX = [-33, -19, -1.5, 14.5, 30], DBX = [-19, -8, 6, 20.5], WX = [-8, -1.5, 6, 14.5];
const TWEEN = ['Main deck aft', 'Main deck, galley', 'Main deck, cabins', 'Main deck forward'];
function spaces(J) {
  const L = J.spaces = [], HX = [-33, ...BHX, 30], q = (x0, x1, y0, y1, f = .985) => { const r = y => [[skewX(x0, y), -max(.12, half(x0, y) * f)], [skewX(x1, y), -max(.12, half(x1, y) * f)], [skewX(x1, y), max(.12, half(x1, y) * f)], [skewX(x0, y), max(.12, half(x0, y) * f)]]; return { bottom: r(y0), top: r(y1), y0, y1 }; };
  const inDB = x => x > DBX[0] && x < DBX[3], inW = x => x > WX[0] && x < WX[3];
  for (let i = 0; i < 9; i++) { const a = HX[i], b = HX[i + 1], c = (a + b) / 2, y0 = inDB(c) ? Y.tank : lerp(keelY(a), keelY(b), .5) + .25, sh = q(a, b, y0, Y.main); if (inW(c)) for (const p of sh.bottom) p[1] *= .8; L.push({ id: 'h' + i, name: HOLDS[i], hold: i, x0: a, x1: b, z0: -9, z1: 9, ...sh, perm: [.9, .85, .78, .8, .88, .72, .9, .85, .96][i], pump: 0, vent: { area: .05, at: [c, Y.deck + (c > -20 && c < 16 ? 5.4 : 1), 0] } }); }
  for (let k = 0; k < 3; k++) for (const s of [-1, 1]) { const a = DBX[k], b = DBX[k + 1], r = y => { const f = x => max(.4, half(x, y) * .97 * (y < .3 ? .8 : 1)); return s < 0 ? [[a, -f(a)], [b, -f(b)], [b, 0], [a, 0]] : [[a, 0], [b, 0], [b, f(b)], [a, f(a)]]; }; L.push({ id: 'd' + k + (s < 0 ? 'p' : 's'), name: 'Double bottom, ' + (s < 0 ? 'port ' : 'starboard ') + (k + 1), tank: 1, x0: a, x1: b, y0: .05, y1: Y.tank, z0: s < 0 ? -9 : 0, z1: s < 0 ? 0 : 9, bottom: r(.05), top: r(Y.tank), fill: [.35, .5, .5][k], perm: .96, vent: { area: .004, at: [(a + b) / 2, Y.deck + .8, s * 6] } }); }
  for (let k = 0; k < 3; k++) for (const s of [-1, 1]) { const a = WX[k], b = WX[k + 1], g = x => half(x, Y.tank) * .72, r = y => { const f = x => half(x, y) * .985; return s < 0 ? [[a, -f(a)], [b, -f(b)], [b, -g(b)], [a, -g(a)]] : [[a, g(a)], [b, g(b)], [b, f(b)], [a, f(a)]]; }; L.push({ id: 'w' + k + (s < 0 ? 'p' : 's'), name: (s < 0 ? 'Port' : 'Starboard') + ' ballast ' + (k + 1), tank: 1, x0: a, x1: b, y0: Y.tank, y1: Y.low, z0: s < 0 ? -9 : 0, z1: s < 0 ? 0 : 9, bottom: r(Y.tank), top: r(Y.low), fill: .3, perm: .96, vent: { area: .004, at: [(a + b) / 2, Y.deck + .8, s * 6] } }); }
  for (let k = 0; k < 4; k++) { const a = ZX[k], b = ZX[k + 1]; L.push({ id: 't' + k, name: TWEEN[k], tween: k, x0: a, x1: b, z0: -9, z1: 9, ...q(a, b, Y.main, Y.deck + (k === 3 ? .5 : 0)), perm: .88 }); }
  L.forEach((c, i) => { c.i = i; }); J.space = id => L.findIndex(c => c.id === id);
}
// which space holds a point of the undamaged ship; -1 outside or in the houses above
export function spaceAt(J, x, y, z) {
  if (y > sheer(min(30, x)) + .02) return -1; if (y < Y.main) { if (y < Y.tank && x > DBX[0] && x < DBX[3]) return J.spaces.findIndex(c => c.id[0] === 'd' && x >= c.x0 && x <= c.x1 && z >= c.z0 && z <= c.z1); if (y > Y.tank && y < Y.low && x > WX[0] && x < WX[3] && abs(z) > half(x, Y.tank) * .72) return J.spaces.findIndex(c => c.id[0] === 'w' && x >= c.x0 && x <= c.x1 && (z > 0) === (c.z1 > 0)); }
  const X = x > 17 ? x - rakeW(min(30, x)) * rake(y) : x; return J.spaces.findIndex(c => (y < Y.main ? c.id[0] === 'h' : c.id[0] === 't') && X >= c.x0 - (c.x0 < -32 ? 1 : 0) && X <= c.x1 + (c.x1 > 29 ? 9 : 0));
}
// Every edge of every watertight sheet, with the two spaces it keeps apart: a = inside, b = -1 for the sea. When the sheets on
// either side of an edge no longer share both of its nodes, the quad between them is the hole.
function seal(J) {
  const { S } = J, X = S.x0, E = J.edges = [], cn = t => [0, 1, 2].map(k => (X[S.t[t * 3] * 3 + k] + X[S.t[t * 3 + 1] * 3 + k] + X[S.t[t * 3 + 2] * 3 + k]) / 3), pr = J.pair = [], nm = J.nrm = []; J.sgn = new Int8Array(S.nt);
  for (let t = 0; t < S.nt; t++) { const A = [0, 1, 2].map(k => [0, 1, 2].map(e => X[S.t[t * 3 + k] * 3 + e])), u = A[1].map((q, k) => q - A[0][k]), v = A[2].map((q, k) => q - A[0][k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = hypot(...n); nm[t] = n.map(q => q / l); const c = cn(t), k = S.kind[t]; if (k === HOUSE || k === ROOF || k === FUNNEL || k === PART || c[1] > sheer(min(30, c[0])) + .2) { pr[t] = null; continue; } const f = o => spaceAt(J, c[0] + nm[t][0] * o, c[1] + nm[t][1] * o, c[2] + nm[t][2] * o); let a = f(-.25), b = f(.25); if (k === HULL || k === DECK) { b = -1; if (a < 0) a = f(-.6); if (a < 0) a = f(-.1); J.sgn[t] = 1; } pr[t] = a === b || a < 0 ? null : [a, b]; }
  for (const r of S.E.values()) { if (r.t.length < 2) continue; const w = r.t.filter(t => pr[t]); if (w.length < 2) continue; const same = w.filter(t => pr[t][0] === pr[w[0]][0] && pr[t][1] === pr[w[0]][1]); let a = w[0], b = same[1]; if (b === undefined) { const h = w.filter(t => pr[t][1] < 0); if (h.length < 2) continue; [a, b] = h; } const sl = (t, n) => [0, 1, 2].findIndex(k => S.t[t * 3 + k] === n) + t * 3; E.push({ a1: sl(a, r.a), b1: sl(a, r.b), a2: sl(b, r.a), b2: sl(b, r.b), t1: a, t2: b, id: r.id, sp: pr[a], len: S.L0[r.id], cap: (S.area[a] + S.area[b]) * .35, x: [0, 1, 2].map(k => (X[r.a * 3 + k] + X[r.b * 3 + k]) / 2), dy: abs(X[r.a * 3 + 1] - X[r.b * 3 + 1]), n: nm[a] }); }
}
// exact volume and centroid of the plated hull below y = wl
export function immersed(J, wl = WL) {
  const { S } = J, X = S.x0; let V = 0, mx = 0, my = 0; for (let t = 0; t < S.nt; t++) { const k = S.kind[t]; if (k !== HULL && k !== DECK) continue; const P = [0, 1, 2].map(e => { const n = S.t[t * 3 + e] * 3; return [X[n], X[n + 1] - wl, X[n + 2]]; }), poly = []; for (let e = 0; e < 3; e++) { const a = P[e], b = P[(e + 1) % 3]; if (a[1] < 0) poly.push(a); if (a[1] < 0 !== b[1] < 0) { const u = a[1] / (a[1] - b[1]); poly.push(a.map((q, i) => q + (b[i] - q) * u)); } } for (let e = 1; e + 1 < poly.length; e++) { const [a, b, c] = [poly[0], poly[e], poly[e + 1]], v = (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; V += v; mx += v * (a[0] + b[0] + c[0]) / 4; my += v * (a[1] + b[1] + c[1]) / 4; } } return { V, x: mx / V, y: my / V + wl };
}
// permanent ballast along the tank top, heavier towards wherever it is needed, until she floats level at her marks
function trimToMarks(J) {
  const { S, D } = J, X = S.x0, I = immersed(J), F = { m: 0, x: 0, y: 0 }; spaces(J); for (const c of J.spaces) if (c.fill) { const A = p => abs(p.reduce((s, a, i) => { const b = p[(i + 1) % 4]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2, v = (A(c.bottom) + A(c.top)) / 2 * (c.y1 - c.y0) * c.perm * c.fill * 1025; F.m += v; F.x += v * (c.x0 + c.x1) / 2; F.y += v * (c.y0 + (c.y1 - c.y0) * c.fill / 2); }
  let m = F.m, x = F.x, y = F.y; for (let i = 0; i < S.nn; i++) { const q = 1 / S.w[i]; m += q; x += q * X[i * 3]; y += q * X[i * 3 + 1]; } const want = I.V * 1025, need = want - m, xx = (want * I.x - x) / need;
  const N = []; for (let i = at(-22); i <= at(16); i++) N.push(...D[i][0], J.H[i][0][0], J.H[i][0][1], J.H[i][1][1]); let a = 0, b = 0; for (const n of N) { a += X[n * 3]; b += X[n * 3] ** 2; } a /= N.length; b = b / N.length - a * a; for (const n of N) S.mass(n, max(5, need / N.length * (1 + (X[n * 3] - a) * (xx - a) / b))); y += need * .7;
  J.mass = want; J.dry = want - F.m; J.kg = y / want; J.ballast = need; J.lcb = I.x; J.kb = I.y; J.vol = I.V;
}

// ---- rooms: where furniture and people belong, and the walls they slide into ------------------------------------------------------
function ROOMS() {
  const r = (id, name, x0, x1, y0, y1, w, sp, lamp) => ({ id, name, x0, x1, y0, y1, w, sp, lamp }); // w: half width, or null for the ship's side; sp: the space whose water it shares; lamp: lighting circuit, lower ones fail first
  return [
    r('steer', 'Steering gear', -32.6, -26.5, 3.4, 5.8, null, 'h0', 0), r('stores', 'Stores', -26.3, -19.1, 3.5, 5.8, null, 'h1', 0), r('engine', 'Engine room', -18.9, -8.1, 1.2, 5.8, null, 'h2', 0), r('gen', 'Generator room', -7.9, -1.6, 1.2, 3.4, 4.4, 'h3', 0), r('laundry', 'Laundry', -7.9, -1.6, 3.5, 5.8, null, 'h3', 0), r('pantry', 'Cold stores', -1.4, 5.9, 1.2, 3.4, 4.4, 'h4', 0), r('crew', 'Crew cabins', -1.4, 5.9, 3.5, 5.8, null, 'h4', 0), r('hold', 'Cargo hold', 6.1, 14.4, 1.2, 5.8, 4.4, 'h5', 0), r('fwd', 'Forward cabins', 14.6, 20.4, 3.5, 5.8, null, 'h6', 0), r('fstore', 'Forward stores', 14.6, 20.4, 1.2, 3.4, null, 'h6', 0), r('chain', 'Chain locker', 20.6, 24.9, 1.4, 5.8, null, 'h7', 0),
    r('t0', 'Aft cabins', -32.6, -19.1, 5.9, 8.3, null, 't0', 1), r('t1', 'Galley and cabins', -18.9, -1.6, 5.9, 8.3, null, 't1', 1), r('t2', 'Main deck cabins', -1.4, 14.4, 5.9, 8.3, null, 't2', 1), r('t3', 'Forward main deck', 14.6, 26, 5.9, 8.4, null, 't3', 1),
    r('suites', 'Aft suites', -20.7, -8.1, 8.45, 10.9, 6, null, 2), r('bar', 'Bar', -7.9, -1.6, 8.45, 10.9, 6, null, 2), r('hall', 'Stair hall', -1.4, 2.2, 8.45, 10.9, 6, null, 2), r('saloon', 'Dining saloon', 2.35, 15.7, 8.45, 10.9, 6, null, 2),
    r('upper', 'Library', -13.4, 12.5, 11, 13.4, 4.2, null, 3), r('bridge', 'Bridge', 7.8, 12.8, 13.5, 16, 4.2, null, 3),
    r('aft', 'Aft deck', -32.8, -21, 8.45, 90, null, null, 2), r('fore', 'Foredeck', 16.1, 31, 8.45, 90, null, null, 2), r('boatd', 'Boat deck', -20.7, 15.5, 11, 90, 6.1, null, 3), r('sun', 'Sun deck', -13.4, 7.6, 13.5, 90, 4.2, null, 3), r('roof', 'Monkey island', 7.7, 13.2, 16.1, 90, 4.3, null, 3)];
}
// how far a room reaches to the side at a point: the ship's own shape where it has no wall of its own
export const reach = (r, x, y) => { const s = half(clamp(x, -33, 29.5), clamp(y, 1, 9)) - .12; return r.w === null ? s : min(r.w, s + .1); };
