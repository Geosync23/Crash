/* The bullet train, "Premature Express": welded aluminium, long nose, small pressure windows. Figures only; its looks are in bullet-look.js.
   Inspired by several real high speed trains and a copy of none. Cars of 24 m, 3.0 m wide, 40 to 44 t, bogies 17 m apart.
   The body has no riveted rings: its panels are long extrusions welded side by side, so tears run along the car and leave strips.
     cars(): TRAIN.consist(n), SPEC[kind] for body.js, LAY: where doors, panes and seats are */
import { buildBody, K, MAT } from './body.js';

/* outline from the roof centre clockwise seen from behind: [z, y] */
const HALF = [[0, 3.74], [.52, 3.71], [.98, 3.57], [1.29, 3.28], [1.44, 2.88], [1.50, 2.42], [1.50, 1.94], [1.47, 1.48], [1.36, 1.05], [.72, 1.0], [0, 1.0]];
export const PROF = [...HALF, ...HALF.slice(1, -1).reverse().map(([z, y]) => [-z, y])];
const NA = PROF.length;

export const LAY = { L: 24.2, floor: 1.08, end: 12.1, tip: 13.25, door: 10.9, doorW: .95, wall: 9.7, cabDoor: 3.65, nose: 4.1, seat: 6.55, coupler: 12.3, pitch: .97 };
const tail = [-10.4, -11.4, -12.1], even = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
export const XS = {
  mid: [12.1, 11.4, 10.4, ...even(9.7, -9.7, 24), ...tail],
  cab: [13.25, 12.92, 12.4, 11.8, 11.1, 10.3, 9.5, 8.6, 7.7, 6.8, 5.9, 5.0, 4.1, ...even(3.2, -9.7, 16), ...tail],
};

/* ---- the nose: heights and widths along it, 0 where it begins and 1 at the tip ---- */
const line = (T, s) => {
  let i = 1; while (i < T.length - 1 && T[i][0] < s) i++;
  const [a, p] = T[i - 1], [b, q] = T[i], u = Math.min(1, Math.max(0, (s - a) / (b - a))), before = T[i - 2] || T[i - 1], after = T[i + 1] || T[i];
  const m0 = (q - before[1]) / (b - before[0] || 1) * (b - a), m1 = (after[1] - p) / (after[0] - a || 1) * (b - a), u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * p + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * q + (u3 - u2) * m1;
};
const TOP = [[0, 3.74], [.2, 3.63], [.32, 3.32], [.45, 2.74], [.6, 2.16], [.75, 1.76], [.88, 1.45], [1, 1.06]];
const LOW = [[0, 1.0], [.45, 1.0], [.7, .80], [.9, .62], [1, .66]];
const WIDE = [[0, 1], [.3, 1], [.5, .97], [.7, .87], [.85, .70], [.95, .47], [1, .27]];
const SLIM = [[0, 1], [.2, .93], [.35, .78], [.5, .63], [.7, .50], [.85, .40], [1, .24]];
const ease = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
export function nose(x, z, y) {
  const s = (x - LAY.nose) / (LAY.tip - LAY.nose); if (s <= 0) return [x, y, z];
  const h = (y - 1) / 2.74, t = line(TOP, s), b = line(LOW, s), w = line(WIDE, s) + (line(SLIM, s) - line(WIDE, s)) * ease(.3, .85, h);
  return [x, b + (t - b) * h, z * w];
}

/* aluminium: a little softer than steel, and the welds between the extrusions give first. str weakens a line of points along the car */
const seam = new Set([3, 5, 7, NA - 3, NA - 5, NA - 7]);
const mat = {
  [K.SKIN]: { ...MAT[K.SKIN], k: 1.9e7, fy: 6.2e4, fb: 1.0e5, bend: 8e5 },
  [K.ROOF]: { ...MAT[K.ROOF], k: 1.6e7, fy: 5.4e4, fb: 8.8e4, bend: 6e5 },
  [K.SIDE]: { ...MAT[K.SIDE], fy: 4.6e4, fb: 7.4e4 },
};
const doorAt = (X, i, D) => { const x = (X[i] + X[i + 1]) / 2; return D.some(d => Math.abs(x - d) < .5); };
const base = (X, D) => ({
  id: 'bullet', len: LAY.L, xs: X, prof: PROF, floor: [8, 12], eaves: 3.24, floorY: 1.0, dado: 1.75, tone: 1, frames: 1.05,
  bogies: { x: [8.6, -8.6], base: 2.5, r: .43, mass: 5400 }, coup: { y: .95, front: LAY.coupler, rear: -LAY.coupler },
  mat, tough: 1.25, bomb: 1.7, law: { zip: .9, run: .95, e: 1.42, wear: 2.8e-4 },
  /* production joints run along the car; rings are only whole extrusions, so nothing unzips round it */
  joint: (i, a) => seam.has(a),
  weak: (i, a) => (seam.has(a) ? .8 : 1.06) * ((doorAt(X, i, D) || (i && doorAt(X, i - 1, D))) && (a >= 4 && a <= 8 || a >= 12 && a <= 16) ? .8 : 1),
  kind: (i, a) => { const y = (PROF[a][1] + PROF[(a + 1) % NA][1]) / 2; return y > 3.24 ? K.ROOF : i < X.length - 1 && doorAt(X, i, D) && y < 3.05 ? K.SIDE : K.SKIN; },
});
const endWall = i => ({ i, kind: K.END, face: 2, inner: .55 }), glassWall = i => ({ i, kind: K.WALL, face: 4, inner: .55 });
const at = (X, x) => X.findIndex(q => Math.abs(q - x) < .02);
const middle = (name, mass) => ({
  ...base(XS.mid, [LAY.door, -LAY.door]), name, mass, seat: view,
  walls: [endWall(0), endWall(XS.mid.length - 1), glassWall(at(XS.mid, LAY.wall)), glassWall(at(XS.mid, -LAY.wall))],
});

/* places for the cameras that ride inside: [eye, look, angle]; key names the camera and its view (cams.js) */
function view(E, key) {
  if (/cab1|cab\d*$/.test(key) && !/cab0/.test(key)) return [[5.5, 2.75, .32], [14, 1.55, -.05], 74];
  if (/cab/.test(key)) return [[6.75, 2.62, 0], [15, 1.35, 0], 72];
  if (/inside/.test(key)) return [[-9.0, 2.72, .02], [2, 1.72, 0], 74];
  if (/window/.test(key)) { const s = E[0][2] < 0 ? -1 : 1; return [[1.6 * s, 2.32, .60 * s], [-1.4 * s, 2.1, 3.2 * s], 72]; }
  if (/bogie/.test(key) && Math.abs(E[0][2]) < .5) return [[5.0, .55, .1], [9.4, .4, 0], 84];
  if (/bogie/.test(key)) { const s = E[0][0] < 0 ? -1 : 1; return [[5.6 * s, .72, 1.95 * s], [10.4 * s, .55, 1.1 * s], 74]; }
  return E;
}

export const SPEC = {
  cab: {
    ...base(XS.cab, [LAY.cabDoor, -LAY.door]), name: 'Driving car', mass: 43000, cab: true, warp: nose, seat: view,
    coup: { y: .85, front: 13.3, rear: -LAY.coupler },
    walls: [{ i: 0, kind: K.END, face: 1, bulge: .12, inner: .55 }, endWall(XS.cab.length - 1), { i: at(XS.cab, 5.0), kind: K.WALL, face: 3, inner: .55 }, glassWall(at(XS.cab, -LAY.wall))],
  },
  std: middle('Standard class', 40000),
  /* the counter and its shelf fill the right side, so both window seats are on the left */
  bar: { ...middle('Bistro car', 42000), seat: (E, key) => /window/.test(key) ? [[E[0][2] < 0 ? -3.0 : 3.0, 2.45, -.25], [E[0][2] < 0 ? .4 : -.4, 2.0, -2.6], 74] : view(E, key) },
  first: middle('First class', 41000),
};
const ORDER = { 4: ['cab', 'bar', 'first', 'cab'], 5: ['cab', 'std', 'bar', 'first', 'cab'], 6: ['cab', 'std', 'bar', 'first', 'std', 'cab'], 7: ['cab', 'std', 'std', 'bar', 'first', 'std', 'cab'], 8: ['cab', 'std', 'std', 'bar', 'first', 'first', 'std', 'cab'] };
/* lead: seconds before the first event at which a run begins. The straight in the field is 1.6 km long; any earlier and it starts in a curve */
export const TRAIN = {
  id: 'bullet', name: 'Bullet', top: 84, notch: [0, .25, .5, 1, 1.12], lead: 14, price: 4.6e6, power: 1.2, brake: 1.25, cars: 6, few: 4,
  consist(n) { const L = ORDER[Math.max(4, Math.min(8, n))]; return L.map((k, i) => [k, i === L.length - 1 ? -1 : 1]); },
};
export const make = kind => { const J = buildBody(SPEC[kind]); J.kind = kind; return J; };
