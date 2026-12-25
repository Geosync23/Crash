/* Bodies of freight wagons and of the diesel that pulls them, as descriptions for buildBody() in body.js. No three.js, runs headless.
     WAGON[type]                 { spec, stand }   spec: see body.js; stand: height of the floor or deck a load stands on
     tankState(car)              for a tank wagon: { what, burns, litres, holes: [[x, y, z]...], rate }  holes in the shell below the liquid,
                                 rate in litres a second; null for any other car. The failures can use it for leaks and fire
     shed(car, kg)               takes the weight of a load that has fallen off out of the wagon again
   Containers and the upper deck of the car carrier are more sheets in the same shell: they are torn, dented and thrown off like the rest. */
import { FRAME } from '../jet/shell.js';
import { K, MAT } from './body.js';

const mirror = H => [...H, ...H.slice(1, -1).reverse().map(([z, y]) => [-z, y])];
const even = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
const strong = (k, only) => Object.fromEntries(Object.entries(MAT).filter(([q]) => !only || only.includes(+q)).map(([q, m]) => [q, { k: m.k * Math.min(2, k), fy: m.fy * k, fb: m.fb * k, bend: m.bend * k }]));
export const BOX = 7;            /* kind of sheet: container wall */
const walls = (X, inner = .55) => [{ i: 0, kind: K.END, face: 1, inner }, { i: X.length - 1, kind: K.END, face: 1, inner }];
const RIDE = { base: 2.1, r: .46, mass: 4600, top: .74 };

/* cameras that ride along: on a wagon they look over the load, in the diesel they sit in the cab */
const riding = o => (E, key) => {
  const s = E[0][2] < 0 || E[0][0] < 0 ? -1 : 1;
  if (/cab0/.test(key) && o.cab) return o.cab[0]; if (/cab/.test(key) && o.cab) return o.cab[1];
  if (/inside/.test(key)) return o.inside; if (/window/.test(key)) return o.window(s);
  if (/bogie/.test(key) && Math.abs(E[0][2]) < .5) return [[1.4, .5, .1], [5.2, .35, 0], 84];
  if (/bogie/.test(key)) return [[1.2 * s, .75, 2.15 * s], [6.4 * s, .55, 1.0 * s], 72];
  return E;
};
const over = (y, back = -6.3) => ({ inside: [[back, y, .1], [3, y - 1.1, 0], 74], window: s => [[-4.6 * s, y - .3, 1.9 * s], [3 * s, y - 1.2, .2 * s], 66] });

/* ---- outlines ---- */
const P = {
  diesel: mirror([[0, 3.95], [.70, 3.90], [1.18, 3.66], [1.40, 3.20], [1.43, 2.50], [1.43, 1.80], [1.40, 1.15], [.70, 1.10], [0, 1.10]]),
  box: mirror([[0, 3.98], [.75, 3.94], [1.30, 3.78], [1.42, 3.30], [1.42, 2.55], [1.42, 1.80], [1.40, 1.12], [.70, 1.08], [0, 1.08]]),
  tank: Array.from({ length: 16 }, (_, a) => [Math.sin(a * Math.PI / 8) * 1.42, 2.52 + Math.cos(a * Math.PI / 8) * 1.42]),
  tub: mirror([[0, 3.20], [.70, 3.20], [1.42, 3.20], [1.45, 2.45], [1.42, 1.70], [.95, 1.12], [0, 1.08]]),
  grain: mirror([[0, 3.92], [.60, 3.87], [1.20, 3.62], [1.42, 3.05], [1.42, 2.15], [.95, 1.20], [0, 1.08]]),
  flat: mirror([[0, 1.24], [.50, 1.24], [1.00, 1.24], [1.36, 1.22], [1.36, .94], [.70, .90], [0, .90]]),
  hut: mirror([[0, 3.62], [.75, 3.56], [1.25, 3.38], [1.38, 3.05], [1.38, 2.45], [1.38, 1.80], [1.36, 1.14], [.70, 1.10], [0, 1.10]]),
};

/* ---- more sheets on top of a wagon ---- */
const nearDeck = (J, x, z, n) => J.ring.flatMap(R => R).map(q => [q, Math.hypot(J.S.x0[q * 3] - x, J.S.x0[q * 3 + 2] - z, (J.S.x0[q * 3 + 1] - 1.23) * 2)]).sort((a, b) => a[1] - b[1]).slice(0, n).map(q => q[0]);
/* a box of thin sheet from x0 to x1, standing on the deck, held by four twist locks. Its side is painted at the place on the sheet that belongs to
   its own length of the wagon: the first 2.7 m round are the side, the next 2.5 m the roof; the ends use face 2 */
export function container(J, x0, x1, kg, o = {}) {
  const { S } = J, y0 = 1.27, y1 = y0 + (o.h || 2.59), w = 1.22, n = Math.max(3, Math.round((x1 - x0) / 1.02)), H = [[0, y1], [w, y1], [w, (y0 + y1) / 2], [w, y0], [0, y0], [-w, y0], [-w, (y0 + y1) / 2], [-w, y1]], M = H.length;
  const R = [], first = S.nn; for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; R.push(H.map(([z, y]) => S.node(x, y, z, 10))); }
  const caps = [S.node(x0, (y0 + y1) / 2, 0, 10), S.node(x1, (y0 + y1) / 2, 0, 10)], count = S.nn - first; for (let q = first; q < S.nn; q++) S.w[q] = count / kg;
  const flip = x => x0 + x1 - x, side = y => .06 + (y1 - y) / (y1 - y0) * 2.54;
  const uv = (a, x, z, y) => a === 0 || a === 7 ? [x, 3.95 + z] : a === 3 || a === 4 ? [x, 2.66] : a === 1 || a === 2 ? [x, side(y)] : [flip(x), side(y)];
  const tri = (a, b, c, u) => { const i = S.tri(a, b, c, BOX, .5); J.uv[i] = u; };
  for (let i = 0; i < n; i++) for (let a = 0; a < M; a++) {
    const b = (a + 1) % M, A = R[i][a], B = R[i][b], C = R[i + 1][b], D = R[i + 1][a], xa = x0 + (x1 - x0) * i / n, xb = x0 + (x1 - x0) * (i + 1) / n, [za, ya] = H[a], [zb, yb] = H[b], u = [uv(a, xa, za, ya), uv(a, xa, zb, yb), uv(a, xb, zb, yb), uv(a, xb, za, ya)];
    if ((i + a) % 2) { tri(A, B, D, [u[0], u[1], u[3]]); tri(B, C, D, [u[1], u[2], u[3]]); } else { tri(A, B, C, [u[0], u[1], u[2]]); tri(A, C, D, [u[0], u[2], u[3]]); }
  }
  for (const [e, m] of [[0, caps[0]], [n, caps[1]]]) for (let a = 0; a < M; a++) { const b = (a + 1) % M, A = R[e][a], B = R[e][b], U = q => [H[q][0] * (e ? 1 : -1), H[q][1], 2], c = [0, (y0 + y1) / 2, 2]; if (e) tri(m, A, B, [c, U(a), U(b)]); else tri(m, B, A, [c, U(b), U(a)]); }
  const fr = (a, b, k, fy, fb, z) => S.beam(a, b, FRAME, k, fy, fb, z);
  for (let i = 0; i <= n; i++) { fr(R[i][0], R[i][4], 6e6, 2.0e4, 4e4); fr(R[i][2], R[i][6], 6e6, 2.0e4, 4e4); fr(R[i][1], R[i][5], 5e6, 1.6e4, 3.2e4); fr(R[i][7], R[i][3], 5e6, 1.6e4, 3.2e4); if (i + 2 <= n) for (const a of [1, 3, 5, 7]) fr(R[i][a], R[i + 2][a], 1.8e7, 9e4, 1.5e5); }
  const locks = []; for (const e of [0, n]) for (const a of [3, 5]) { const q = R[e][a], x = S.x0[q * 3], z = S.x0[q * 3 + 2]; for (const d of nearDeck(J, x, z, 3)) locks.push(fr(q, d, 2e7, 5e4, 9e4, .5)); }
  const mid = n >> 1; for (const a of [3, 5]) { const q = R[mid][a]; for (const d of nearDeck(J, S.x0[q * 3], S.x0[q * 3 + 2], 2)) locks.push(fr(q, d, 9e6, 2.5e4, 4e4, .5)); }
  const C = { x0, x1, y0, y1, w, R, n, caps, locks, at(x) { return Math.max(0, Math.min(n, Math.round((x - x0) / (x1 - x0) * n))); } }; (J.boxes ||= []).push(C); return C;
}
/* the wagon under the containers gives its place on the sheet of paint to them and makes do with a plain patch (face 3) */
const plain = J => { const { S } = J, X = S.x0; for (let i = 0; i < S.nt; i++) if (J.uv[i]?.[0].length === 2) J.uv[i] = [0, 1, 2].map(k => { const o = S.t[i * 3 + k] * 3; return [(X[o] + 60) % 2.4 - 1.2, 2.2 + X[o + 2] * .8, 3]; }); };
/* the upper deck of the car carrier on its posts */
function upperDeck(J, y = 3.04) {
  const { S } = J, X = J.XS, R = X.map(x => [-1.30, 0, 1.30].map(z => S.node(x, y, z, 95))), fr = (a, b, k, fy, fb) => S.beam(a, b, FRAME, k, fy, fb, .4); J.upper = R; J.posts = [];
  const tri = (a, b, c) => { const i = S.tri(a, b, c, K.BED, .4); J.uv[i] = [a, b, c].map(n => [S.x0[n * 3 + 2], 1.6 + (S.x0[n * 3] % 1.4), 2]); };
  for (let i = 0; i < X.length - 1; i++) for (let a = 0; a < 2; a++) { const A = R[i][a], B = R[i][a + 1], C = R[i + 1][a + 1], D = R[i + 1][a]; tri(A, D, B); tri(B, D, C); }
  for (let i = 0; i < X.length; i++) { fr(R[i][0], R[i][2], 2e7, 9e4, 1.6e5); if (i % 3 === 1 || i === 0 || i === X.length - 1) for (const s of [0, 2]) { const q = R[i][s], z = s ? 1 : -1; J.posts.push([X[i], z]); fr(q, J.N(i, z * 3), 3e7, 1.2e5, 2.1e5); for (const e of [-1, 1]) if (X[i + e] !== undefined) fr(q, J.N(i + e, z * 3), 1.6e7, 7e4, 1.3e5); fr(q, J.N(i, -z * 3), 8e6, 3e4, 6e4); } }
}
/* A load on an open deck is heavy points at the height of its middle, tied to the deck. They make a laden wagon as top-heavy as it is in life,
   and keep others from driving through the load. When the load has gone they are let go (shed) */
const stack = (J, kg, y) => { const { S, N } = J, L = J.deck = [], T = J.props = [], rows = []; for (let i = 1; i < J.NR; i += 2) rows.push(i); for (const i of rows) { const n = S.node(J.XS[i], y, 0, kg / rows.length); L.push(n); for (const a of [3, 9, 0]) T.push(S.beam(n, N(i, a), FRAME, 2.4e7, 3.2e5, 5.5e5, .5)); for (const e of [-1, 1]) if (J.XS[i + e] !== undefined) for (const a of [3, 9]) T.push(S.beam(n, N(i + e, a), FRAME, 1.6e7, 2.2e5, 4e5, .5)); } J.laden = kg; };
/* a load inside a wagon weighs on its floor and walls */
const laden = (J, kg, pick) => { const L = J.deck = []; J.ring.forEach(R => R.forEach((n, a) => { if (pick(a)) L.push(n); })); for (const n of L) J.S.mass(n, kg / L.length); J.laden = kg; };
export function shed(car, kg) { const { J, S } = car, L = J.deck; if (!L || !kg) return; S.gone = (S.tick ? S.gone || 0 : 0) + kg; if (J.props && S.gone > J.laden * .4) for (const b of J.props) S.on[b] = 0; if (!car.soft) { /* a car in one piece gets lighter as a whole */ const r = Math.max(.35, 1 - kg / car.M); car.M *= r; car.I = car.I.map(v => v * r); } const q = kg / L.length; for (const n of L) { const m = 1 / S.w[n]; S.w[n] = 1 / Math.max(m * .5, m - q, 12); } }

/* ---- the wagons ---- */
const X14 = even(6.8, -6.8, 14), base = { len: 13.6, coup: { y: .95, front: 7.15, rear: -7.15 }, bogies: { x: [4.55, -4.55], ...RIDE }, tone: 4, joint: i => i % 3 === 1 };
const deckSpec = { ...base, xs: X14, prof: P.flat, floor: [4, 8], eaves: 9, floorY: .90, walls: walls(X14, .4), mat: { ...strong(3), [BOX]: { k: 1.5e7, fy: 3.6e4, fb: 5.6e4, bend: 4e5 } }, frames: 2.2 };
/* the deep sill under a deck, as a lattice between its top and bottom sheets: a flat wagon bends in a wreck, not under its load */
const sill = J => { const { S, NR } = J, f = (a, b) => S.beam(a, b, FRAME, 6e7, 7e5, 1.1e6, .4); for (let i = 0; i < NR; i++) for (const [t, b] of [[0, 6], [3, 4], [9, 8]]) { if (i + 2 < NR) { f(J.N(i, t), J.N(i + 2, b)); f(J.N(i, b), J.N(i + 2, t)); } if (i + 6 < NR) { f(J.N(i, t), J.N(i + 6, t)); f(J.N(i, b), J.N(i + 6, b)); } } };
/* side walls of a tub as girders, so that it carries its load without sagging */
const truss = J => { const { S, NR } = J, f = (a, b) => S.beam(a, b, FRAME, 4e7, 4.5e5, 8e5, .4); for (let i = 0; i < NR; i++) for (const s of [1, -1]) { if (i + 2 < NR) { f(J.N(i, 2 * s), J.N(i + 2, 5 * s)); f(J.N(i, 5 * s), J.N(i + 2, 2 * s)); } if (i + 5 < NR) { f(J.N(i, 2 * s), J.N(i + 5, 2 * s)); f(J.N(i, 5 * s), J.N(i + 5, 5 * s)); } } };
const wide = J => { sill(J); J.S.gap = .42; J.S.cell = .42 * 1.3; };
const doorway = i => X14[i] > -1.3 && X14[i] <= 1.4 && X14[i + 1] >= -1.4;
const noseD = (x, z, y) => { const q = Math.max(0, (x - 5.4) / 3.1), u = Math.min(1, Math.max(0, (y - 2.15) / .55)), up = u * u * (3 - 2 * u); return [x - q * 1.25 * up - q * .30 * (z / 1.43) ** 2 - q * .25 * up * Math.max(0, y - 2.7), y - q * q * .22 * Math.max(0, y - 3.2), z * (1 - .13 * q * q)]; };
const X17 = [8.5, 8.0, 7.35, 6.6, 5.8, 4.9, 4.0, 3.1, 2.2, 1.25, .3, -.65, -1.6, -2.55, -3.5, -4.45, -5.4, -6.35, -7.2, -7.9, -8.5];
const XT = [6.6, 6.35, 5.85, ...even(5.0, -5.0, 10), -5.85, -6.35, -6.6];
const X9 = even(4.5, -4.5, 10);

export const WAGON = {
  loco: { stand: 1.14, spec: { ...base, name: 'Locomotive', len: 17, mass: 112000, xs: X17, prof: P.diesel, floor: [6, 10], eaves: 3.4, floorY: 1.10, dado: 1.9, tone: 0, cab: true, warp: noseD, frames: 2.2, mat: strong(2.3), bogies: { x: [5.3, -5.3], ...RIDE, mass: 13500 }, coup: { y: .95, front: 8.95, rear: -8.85 },
    walls: [{ i: 0, kind: K.END, face: 1, bulge: .08, inner: .55 }, { i: X17.length - 1, kind: K.END, face: 2, inner: .55 }, { i: 6, kind: K.WALL, face: 3, inner: .55 }],
    seat: riding({ cab: [[[5.55, 2.86, -.45], [15, 1.9, -.2], 72], [[4.35, 2.95, .1], [15, 1.7, 0], 74]], inside: [[3.4, 2.8, .1], [-5, 2.0, 0], 76], window: s => [[4.9, 2.9, .5 * s], [2.2, 2.3, 4 * s], 72] }) } },
  box: { stand: 1.12, spec: { ...base, name: 'Box car', mass: 23000, xs: X14, prof: P.box, floor: [6, 10], eaves: 3.5, floorY: 1.08, tone: 3, frames: .8, law: { zip: 1.5, run: .92 }, mat: strong(.72, [K.SKIN, K.ROOF, K.SIDE]), walls: walls(X14), kind: (i, a) => { const y = (P.box[a][1] + P.box[(a + 1) % 16][1]) / 2; return y > 3.5 ? K.ROOF : doorway(i) ? K.SIDE : K.SKIN; },
    seat: riding({ inside: [[-6.2, 2.75, .1], [3, 1.9, 0], 76], window: s => [[-6.6 * s, 2.9, 2.6 * s], [2 * s, 2.0, 1.0 * s], 66] }), load: J => { laden(J, 14000, a => a >= 4 && a <= 12); J.tub = { z: 1.38, top: 9 }; } } },
  tank: { stand: 3.94, spec: { ...base, name: 'Tank wagon', mass: 24000, xs: XT, prof: P.tank, floor: [6, 10], eaves: 9, floorY: 1.10, tone: 4, frames: 1.2, law: { zip: 1.5, run: .92 }, warp: (x, z, y) => { const q = Math.max(0, (Math.abs(x) - 5.0) / 1.6), k = Math.sqrt(1 - .80 * q * q); return [x, 2.52 + (y - 2.52) * k, z * k]; },
    mat: { [K.SKIN]: { ...MAT[K.SKIN], fy: 8.4e4, fb: 1.3e5 } }, walls: [{ i: 0, kind: K.END, face: 1, inner: .55, bulge: .10 }, { i: XT.length - 1, kind: K.END, face: 1, inner: .55, bulge: -.10 }], seat: riding(over(4.9)), load: J => laden(J, 52000, a => a >= 2 && a <= 14) } },
  hopper: { stand: 1.12, spec: { ...base, name: 'Open hopper', mass: 21000, xs: X14, prof: P.tub, floor: [5, 7], eaves: 9, floorY: 1.08, walls: walls(X14), frames: 1.8, mat: strong(1.6), open: (i, a) => a < 2 || a > 9, seat: riding(over(4.5)), load: J => { truss(J); laden(J, 48000, a => a >= 3 && a <= 9); J.tub = { z: 1.40, top: 3.2, slope: [.95, 1.70], fill: 1.2 }; } } },
  grain: { stand: 1.12, spec: { ...base, name: 'Grain hopper', mass: 22000, xs: X14, prof: P.grain, floor: [5, 7], eaves: 3.5, floorY: 1.08, tone: 4, walls: walls(X14), seat: riding(over(4.9)), load: J => { truss(J); laden(J, 44000, a => a >= 3 && a <= 9); J.tub = { z: 1.38, top: 9, slope: [.95, 2.15] }; } } },
  flat: { stand: 1.24, spec: { ...deckSpec, name: 'Flat wagon', mass: 21000, seat: riding(over(3.6)), load: J => { wide(J); stack(J, J.loadKg ?? 30000, 2.15); J.tub = { z: 1.30, top: 0, deck: true }; } } },
  boxes: { stand: 1.27, spec: { ...deckSpec, name: 'Container flat', mass: 20000, seat: riding(over(4.6, -7.2)), load: J => { plain(J); for (const [a, b, kg] of J.plan || [[-6.3, -.24, 9000], [.24, 6.3, 9000]]) container(J, a, b, kg); wide(J); } } },
  carrier: { stand: 1.24, spec: { ...deckSpec, name: 'Car carrier', mass: 23000, seat: riding(over(5.2, -7.6)), load: J => { wide(J); upperDeck(J); laden(J, 9000, a => a <= 3 || a >= 9); } } },
  hut: { stand: 1.14, spec: { ...base, name: 'Caboose', len: 9, mass: 21000, xs: X9, prof: P.hut, floor: [6, 10], eaves: 3.2, floorY: 1.10, dado: 1.95, tone: 5, bogies: { x: [2.75, -2.75], ...RIDE }, coup: { y: .95, front: 5.75, rear: -5.75 }, walls: [{ i: 0, kind: K.END, face: 2, inner: .55 }, { i: 10, kind: K.END, face: 2, inner: .55 }],
    seat: riding({ inside: [[-3.9, 2.75, .1], [2, 1.8, 0], 78], window: s => [[-1.9, 2.5, .3 * s], [1.0, 2.0, 2.6 * s], 74] }) } },
};

/* ---- tank wagons that leak ---- */
export function tankState(car) {
  const T = car.J.tank; if (!T) return null; const { S, J } = car, holes = []; let rate = 0;
  const o3 = [0, 0, 0]; if (car.soft || car.shape) for (let i = 0; i < S.nt; i++) if (S.torn[i] & 7 && S.t[i * 3] !== S.t[i * 3 + 1]) {
    let y = 0, x = 0, z = 0; for (let k = 0; k < 3; k++) { car.node(S.t[i * 3 + k], o3); x += o3[0] / 3; y += o3[1] / 3; z += o3[2] / 3; }
    const head = Math.max(0, car.c[1] + .9 - y); if (head > 0) { rate += 900 * S.area[i] * .12 * Math.sqrt(19.6 * head); if (holes.length < 12) holes.push([x, y, z]); }
  }
  return { ...T, holes, rate: rate / T.thick };
}
