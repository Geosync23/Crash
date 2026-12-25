/* The commuter train, "Metro-Wobble 4": a steel multiple unit, two wide doors a side, inspired by ordinary suburban stock. Figures only; its looks are in
   commuter-look.js. Real cars of this sort are about 20 m long, 2.8 m wide, 34 to 40 t, on bogies 14 m apart with a 2.1 to 2.6 m wheelbase.
     cars(): list of car kinds from the front, SPEC[kind] for body.js, LAY: where doors, panes and seats are */
import { buildBody, K } from './body.js';
/* outline from the roof centre clockwise seen from behind: [z, y] */
const HALF = [[0, 3.80], [.55, 3.76], [1.0, 3.62], [1.28, 3.34], [1.385, 2.96], [1.40, 2.42], [1.40, 1.90], [1.39, 1.42], [1.34, 1.04], [.72, 1.02], [0, 1.02]];
export const PROF = [...HALF, ...HALF.slice(1, -1).reverse().map(([z, y]) => [-z, y])]; // 20 points: 0 roof, 10 floor centre
export const LAY = { L: 19.5, floor: 1.12, door: [4.7, -4.7], doorW: 1.3, bay: [[-4.05, 4.05, 4], [5.35, 9.15, 2], [-9.15, -5.35, 2]], cabX: 7.88, coupler: 9.95 };
const xsMid = (() => { const X = []; for (let i = 0; i <= 12; i++) X.push(4.05 - i * .675); const o = [9.75, 9.15, 8.517, 7.883, 7.25, 6.617, 5.983, 5.35, 4.7]; return [...o, ...X, ...o.slice().reverse().map(x => -x)]; })();
export const XS = xsMid;
const door = i => { const x = (XS[i] + XS[i + 1]) / 2; return Math.abs(Math.abs(x) - 4.7) < .65; }; export const isDoor = door;
const base = { len: LAY.L, tough: 1.2, law: { wear: 3.2e-4, e: 1.48, zip: .8 }, xs: XS, prof: PROF, floor: [8, 12], eaves: 3.3, floorY: 1.02, bogies: { x: [7.0, -7.0], base: 2.3, r: .43, mass: 5600 }, coup: { y: .95, front: LAY.coupler, rear: -LAY.coupler },
  weak: (i, a) => (door(i) || (i && door(i - 1))) && (a >= 4 && a <= 8 || a >= 12 && a <= 16) ? .7 : 1, kind: (i, a) => { const y = (PROF[a][1] + PROF[(a + 1) % 20][1]) / 2; return y > 3.3 ? K.ROOF : door(i) && y < 3.1 ? K.SIDE : K.SKIN; } };
/* the driving end leans back a little and is rounded in plan */
const nose = (x, z, y) => { const q = Math.max(0, x - 8.5) / 1.25, up = Math.max(0, y - 1.9) / 1.9; return [x - q * (.42 * up * up + .22 * (z / 1.4) ** 2) + q * .1, y - q * .12 * Math.max(0, y - 3.2), z * (1 - .10 * q * q)]; };
export const SPEC = {
  cab: { ...base, id: 'commuter', name: 'Driving car', mass: 37000, cab: true, warp: nose, walls: [{ i: 0, kind: K.END, face: 1, bulge: .1, inner: .55 }, { i: XS.length - 1, kind: K.END, face: 2, inner: .55 }, { i: 3, kind: K.WALL, face: 3, inner: .55 }] },
  mid: { ...base, id: 'commuter', name: 'Middle car', mass: 34000, walls: [{ i: 0, kind: K.END, face: 2, inner: .55 }, { i: XS.length - 1, kind: K.END, face: 2, inner: .55 }] },
};
export const TRAIN = { id: 'commuter', name: 'Commuter', top: 38, notch: [0, .25, .5, 1, 1.7], price: 2.9e6, power: 1.0, brake: 1.15, consist: n => Array.from({ length: n }, (_, i) => i === 0 ? ['cab', 1] : i === n - 1 ? ['cab', -1] : ['mid', 1]), cars: 5, few: 4 };
export const make = kind => { const J = buildBody(SPEC[kind]); J.kind = kind; return J; };
