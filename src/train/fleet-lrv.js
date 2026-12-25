/* The light rail, "Dawdle Line": short articulated sections, low floor, large panes, wide doors. Figures only; its looks are in lrv-look.js.
   Inspired by the usual city trams of three to five sections and a copy of none. Sections of 9 to 10.5 m, 2.65 m wide, 13 to 16 t.
   Each section stands on two short bogies under seat boxes; the joints between sections are close, so the train bends every ten metres.
     TRAIN.consist(n): [kind, direction] from the front; SPEC[kind] for body.js; LAY: where doors, panes and seats are */
import { buildBody, K, MAT } from './body.js';

/* outline from the roof centre clockwise seen from behind: [z, y]; the floor lies only 39 cm above the rail */
const HALF = [[0, 3.42], [.50, 3.40], [.92, 3.32], [1.18, 3.12], [1.29, 2.78], [1.325, 2.30], [1.325, 1.80], [1.325, 1.30], [1.32, .78], [1.26, .40], [.62, .39], [0, .39]];
export const PROF = [...HALF, ...HALF.slice(1, -1).reverse().map(([z, y]) => [-z, y])]; // 22 points: 0 roof, 11 floor centre
const NA = PROF.length;

/* front section: door behind the cab, bogies under the seats. All measures in metres from the middle of the section */
export const LAY = {
  floor: .40, doorW: 1.35, head: { L: 10.4, tip: 5.45, tail: -4.85, door: [.75], cab: 3.55, seat: 4.12 }, mid: { L: 9.2, end: 4.6, door: [0] },
};
export const XS = {
  head: [5.45, 5.22, 4.86, 4.40, 3.98, 3.55, 3.0, 2.45, 1.95, 1.425, .75, .075, -.45, -1.0, -1.55, -2.1, -2.65, -3.2, -3.75, -4.3, -4.85],
  mid: [4.6, 4.05, 3.45, 2.85, 2.25, 1.65, 1.15, .675, 0, -.675, -1.15, -1.65, -2.25, -2.85, -3.45, -4.05, -4.6],
};
/* the face leans back and is rounded in plan like a loaf */
export const nose = (x, z, y) => {
  const q = Math.max(0, (x - 3.7) / 1.75), up = Math.max(0, y - 1.35) / 2.07, w = z / 1.325;
  return [x - q * (.62 * up ** 1.7 + .34 * w * w), y - q * q * .10 * Math.max(0, y - 3.0), z * (1 - .17 * q ** 2.2)];
};
const door = (X, D) => i => { const x = (X[i] + X[i + 1]) / 2; return D.some(d => Math.abs(x - d) < LAY.doorW / 2 - .02); };
const view = (E, key) => {
  if (/cab0/.test(key)) return [[4.05, 1.95, 0], [14, 1.0, 0], 78];
  if (/cab/.test(key)) return [[2.95, 2.05, .55], [14, 1.0, -.6], 78];
  if (/inside/.test(key)) return [[-4.35, 2.12, .05], [3, 1.45, 0], 80];
  if (/window/.test(key)) { const s = E[0][2] < 0 ? -1 : 1; return [[1.1, 1.95, .42 * s], [-1.3, 1.6, 3.2 * s], 78]; }
  if (/bogie/.test(key) && Math.abs(E[0][2]) < .5) return [[.6, .22, .1], [3.6, .2, 0], 86];
  if (/bogie/.test(key)) { const s = E[0][0] < 0 ? -1 : 1; return [[-.6 * s, .5, 1.8 * s], [4.6 * s, .4, 1.15 * s], 72]; }
  return E;
};
const base = (X, D) => {
  const at = door(X, D);
  return {
    id: 'lrv', xs: X, prof: PROF, floor: [9, 13], eaves: 3.0, floorY: .39, dado: 1.02, tone: 2, frames: .9, seat: view,
    mat: { [K.SIDE]: { ...MAT[K.SIDE], fy: 3.9e4, fb: 6.2e4 } }, tough: 1.2, law: { zip: 1.2, run: .92, e: 1.48, wear: 4.2e-4 },
    weak: (i, a) => (at(i) || (i && at(i - 1))) && (a >= 4 && a <= 8 || a >= 14 && a <= 18) ? .68 : 1,
    kind: (i, a) => { const y = (PROF[a][1] + PROF[(a + 1) % NA][1]) / 2; return y > 3.0 ? K.ROOF : i < X.length - 1 && at(i) ? K.SIDE : K.SKIN; },
  };
};
const boxes = (x, base) => ({ x: [x[0], x[1]], base, r: .30, mass: 1900, top: .36 });
export const SPEC = {
  head: {
    ...base(XS.head, LAY.head.door), name: 'Front section', len: LAY.head.L, mass: 15500, cab: true, warp: nose, bogies: boxes([3.35, -2.95], 1.5),
    coup: { y: .55, front: 5.40, rear: -5.05 },
    walls: [{ i: 0, kind: K.END, face: 1, bulge: .10, inner: .6 }, { i: XS.head.length - 1, kind: K.END, face: 2, inner: .62 }, { i: 5, kind: K.WALL, face: 3, inner: .6 }],
  },
  mid: {
    ...base(XS.mid, LAY.mid.door), name: 'Middle section', len: LAY.mid.L, mass: 13500, bogies: boxes([2.75, -2.75], 1.5), coup: { y: .55, front: 4.80, rear: -4.80 },
    walls: [{ i: 0, kind: K.END, face: 2, inner: .62 }, { i: XS.mid.length - 1, kind: K.END, face: 2, inner: .62 }],
  },
};
export const TRAIN = {
  id: 'lrv', name: 'Light rail', top: 22, notch: [0, .25, .5, 1, 1.5], price: 1.3e6, power: 1.3, brake: 1.6, cars: 3, few: 3,
  consist: n => Array.from({ length: Math.max(2, n) }, (_, i, m = Math.max(2, n)) => i === 0 ? ['head', 1] : i === m - 1 ? ['head', -1] : ['mid', 1]),
};
export const make = kind => { const J = buildBody(SPEC[kind]); J.kind = kind; return J; };
