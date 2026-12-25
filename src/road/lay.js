/* The lie of the land for the highway: plain numbers, no graphics, so the simulation, the tests and the drawing all agree.
   There are two maps. This file is the flat one and hands out whichever is in use: setMap('flat' | 'hill') exchanges everything
   exported below that differs, and is only called between two simulations. The other one is hill.js.

     PLACES  all stretches to choose from, of both maps: { key, name, x, map }; x is the place along the road
     along(x, z) -> place along the road, across(x, z) -> metres to the right of the centre line, looking that way
     spot(s, d, out) -> x, z of such a place in out[0], out[2]; dirAt(s) -> which way the road points there
     On the flat map along is x itself. Whoever works with the road and not with the land uses these four, never x.

   The flat map: the road runs along x and bends gently. A place is given as (x, d): d is metres to the right of the centre line, looking
   along +x. Traffic towards +x keeps to d > 0, traffic towards -x to d < 0. Nothing but a grassy ditch lies between them.

     centre(x) -> z of the centre line          slope(x) -> its direction, dz/dx
     height(x, z) -> ground level               normal(x, z, out) -> height, and the normal in out[0..2]
     laneD(i) -> |d| of lane i, 0 next to the ditch, 3 at the shoulder
     grip(x, z) -> friction of the bare surface, soft(x, z) -> true on grass
     RAMPS  four slip roads, each { kind:'exit'|'entry', dir, pts:[{x,y,z,h}], len } sampled every metre from start to end
     COND  the weather's leftovers: 'dry' | 'wet' | 'plowed' | 'snow'; setCond(name) changes the land under everyone's feet
     ZONES  stretches of road, each { key, name, x, a, b, wall, bowl }: with or without sound barriers, and with a shallow ditch or
            one shaped like a half pipe, whose banks throw a car across into the oncoming lanes
     STATICS  piers, lamp posts, signs and gantries, as boxes: { kind, x, z, y, h:[..], yaw, hold, mass }                */
import * as HILL from './hill.js';
export const LANE = 3.66, XO = 250, DEEP = 1.65, DECK = 6.5;
export let LANES = 4, END = 640, DITCH = 8, INNER = 10.2, OUTER = INNER + LANE * LANES, EDGE = OUTER + 3.4;
export const CROSS = [-440, -240, 420];
/* grip of the road and of the land beside it, what rolling costs, how much slower and further apart people drive */
export const CONDS = {
  dry: { name: 'Dry', road: .88, land: .52, drag: 1, pace: 1, room: 1, snow: 0, wet: 0 },
  wet: { name: 'Wet', road: .60, land: .40, drag: 1.2, pace: .95, room: 1.05, snow: 0, wet: 1 },
  plowed: { name: 'Snow, plowed', road: .46, land: .34, drag: 1.5, pace: .82, room: 1.12, snow: 1, wet: .5 },
  snow: { name: 'Snow, unplowed', road: .29, land: .26, drag: 5, pace: .64, room: 1.2, snow: 2, wet: 0 } };
export const LAY = { cond: 'dry', c: CONDS.dry, map: 'flat', hill: false };
export function setCond(k) { const was = LAY.cond; LAY.cond = CONDS[k] ? k : 'dry'; LAY.c = CONDS[LAY.cond]; if ((was === 'plowed') !== (LAY.cond === 'plowed')) HILL.forget(); }
export const ZONES = [
  { key: 'pipe', name: 'Walls and half pipe', x: -520, a: -700, b: -442, wall: true, bowl: true },
  { key: 'bowl', name: 'Half pipe', x: -340, a: -442, b: -242, wall: false, bowl: true },
  { key: 'wall', name: 'Sound barriers', x: -135, a: -232, b: -42, wall: true, bowl: false },
  { key: 'open', name: 'Open', x: 10, a: -42, b: 72, wall: false, bowl: false },
  { key: 'exit', name: 'Interchange', x: 185, a: 72, b: 428, wall: false, bowl: false },
  { key: 'far', name: 'Far walls', x: 520, a: 436, b: 700, wall: true, bowl: false }];
export const PLACES = [...ZONES.map(z => ({ key: z.key, name: z.name, x: z.x, map: 'flat' })),
  { key: 'hill', name: 'Hill road', x: -60, map: 'hill', say: 'Two lanes up, two down, seven percent. The view is on the other side of the rail.' }, { key: 'hairpin', name: 'Hairpin', x: -250, map: 'hill', say: 'The same hill, where the road changes its mind.' }, { key: 'ramp', name: 'Runaway ramp', x: 610, map: 'hill', say: 'The same hill, further up. A gravel bed for trucks with regrets.' }];
export const mapOf = key => PLACES.find(p => p.key === key)?.map || 'flat';
export let WALL = EDGE + 1.15;
const { abs, max, min, sin, cos, atan2, hypot, floor, PI } = Math;
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

const BEND = 24, WAVE = 250;
export let centre = x => BEND * sin(x / WAVE);
export let slope = x => BEND / WAVE * cos(x / WAVE);
export const laneD = i => INNER + (i + .5) * LANE;
export const laneAt = d => clamp(floor((abs(d) - INNER) / LANE), 0, LANES - 1);

/* slip roads, measured along u from the highway (0) to the top (1) */
const R0 = 178, R1 = 17;
const rampD = u => OUTER - LANE / 2 + 21 * smooth(.08, .82, u) + LANE * smooth(0, .2, u) * .9;
const rampY = u => DECK * smooth(.22, .97, u);
const street = a => DECK - 2.3 * smooth(62, 150, a);

export let height = flatHeight;
function flatHeight(x, z) {
  const d = z - centre(x), a = abs(d);
  const plow = LAY.cond === 'plowed';
  if (a >= DITCH && a <= OUTER) return plow && a < 9.5 ? .42 * smooth(9.5, 8.7, a) : 0;
  let h = 0;
  if (a < DITCH) {
    const w = smooth(-222, -262, x); /* the half pipe: a parabola, steepest where it meets the road */
    h = -DEEP * (1 - smooth(1.1, 7.8, a)) * (1 - w) - 2.05 * (1 - a * a / 64) * w;
    for (let i = 0; i < CROSS.length; i++) {
      const q = abs(x - CROSS[i]);
      if (q < 13) h *= smooth(4, 13, q);
    }
    return plow ? h + .42 * smooth(7.0, 8, a) : h;
  }
  if (a > EDGE) h = -.55 * smooth(EDGE, 33, a) + 4.75 * smooth(37, 72, a);
  const q = abs(x - XO);
  if (plow && q > R0 + 6 && a > OUTER + 2.6 && a < EDGE + 2.6) h += .8 * smooth(OUTER + 2.6, EDGE + .5, a) * smooth(EDGE + 2.6, EDGE + 1, a);
  if (q < R0) {
    if (q > R1 - 6) {
      const u = (R0 - q) / (R0 - R1), rd = rampD(u), y = rampY(u);
      if (y > .01) h = max(h, y - max(0, abs(a - rd) - 3.6) / 1.7);
    }
    if (a > 29) h = max(h, street(a) - max(0, q - 7) / 1.7 - max(0, 36 - a) * .95);
  }
  return h;
}
export let normal = flatNormal;
function flatNormal(x, z, o) {
  const a = abs(z - centre(x));
  if (a > (LAY.cond === 'plowed' ? 9.6 : DITCH + .3) && a < OUTER - .3) { o[0] = o[2] = 0; o[1] = 1; return 0; }
  const e = .25, h = flatHeight(x, z), nx = -(flatHeight(x + e, z) - h) / e, nz = -(flatHeight(x, z + e) - h) / e;
  const l = 1 / Math.sqrt(nx * nx + 1 + nz * nz);
  o[0] = nx * l; o[1] = l; o[2] = nz * l;
  return h;
}
const onRamp = (x, a) => {
  const q = abs(x - XO);
  if (q >= R0 || q < R1 - 6) return q < 7 && a > 31;
  return abs(a - rampD((R0 - q) / (R0 - R1))) < 3.7;
};
/* the half pipe is a drain lined with smooth concrete, always damp: whatever slides in keeps its speed and leaves by the other bank */
export let pipe = (x, z) => x < -244 && abs(z - centre(x)) < DITCH - .1;
export let soft = (x, z) => { const a = abs(z - centre(x)); return (a < DITCH && !(x < -244 && a < DITCH - .1)) || (a > EDGE && !onRamp(x, a)); };
export let grip = (x, z) => pipe(x, z) ? .09 : soft(x, z) ? LAY.c.land : LAY.c.road;

/* ---- slip roads as paths ------------------------------------------------------------------------------------------- */
function ramp(kind, dir) {
  const raw = [], side = dir, sx = kind === 'exit' ? -dir : dir;
  /* from the highway up to the street, then away from the highway along it */
  for (let q = R0; q >= R1; q -= 2) {
    const x = XO + sx * q, u = (R0 - q) / (R0 - R1);
    raw.push([x, side * rampD(u)]);
  }
  const top = rampD(1), r = R1 - 2.2;
  for (let k = 1; k <= 8; k++) {
    const a = k / 8 * PI / 2;
    raw.push([XO + sx * (R1 - sin(a) * r), side * (top + (1 - cos(a)) * r)]);
  }
  for (let a = top + r + 2; a < 215; a += 2) raw.push([XO + sx * 2.2, side * a]);
  if (kind === 'entry') raw.reverse();
  const W = raw.map(([x, d]) => [x, centre(x) + d]), pts = [];
  let left = 0;
  for (let i = 0; i + 1 < W.length; i++) {
    const [ax, az] = W[i], [bx, bz] = W[i + 1], n = hypot(bx - ax, bz - az), h = atan2(bz - az, bx - ax);
    for (; left < n; left++) {
      const x = ax + (bx - ax) * left / n, z = az + (bz - az) * left / n;
      pts.push({ x, z, y: height(x, z), h });
    }
    left -= n;
  }
  for (let k = 0; k < 4; k++) for (let i = 1; i + 1 < pts.length; i++) {
    const a = pts[i - 1].h, b = pts[i + 1].h;
    pts[i].h = a + atan2(sin(b - a), cos(b - a)) / 2;
  }
  return { kind, dir, pts, len: pts.length - 1, x: XO + sx * R0 };
}
export let RAMPS = [ramp('exit', 1), ramp('entry', 1), ramp('exit', -1), ramp('entry', -1)];

/* ---- what stands beside the road --------------------------------------------------------------------------------------- */
export let GANTRY = [
  { x: -170, dir: 1, text: ['Lesser Hartley', 'Deductible Heights', 'Airport'], exit: '14' },
  { x: 40, dir: 1, text: ['Exit 15 Premium Street', 'Lesser Hartley', 'Airport'], exit: '15' },
  { x: 470, dir: -1, text: ['Exit 15 Premium Street', 'Port Indemnity', 'Mount Excess'], exit: '15' },
  { x: -80, dir: -1, text: ['Port Indemnity', 'Mount Excess', 'Clause Valley'], exit: '14' }];
export let STATICS = [];
const put = (kind, x, d, y, h, o = {}) => STATICS.push({ kind, x, z: centre(x) + d, y, h, yaw: -Math.atan(slope(x)), hold: Infinity, mass: 0, ...o });
for (const s of [-1, 1]) put('pier', XO + 3.6 * s, 0, 2, [.55, 4.2, .55]);
for (const e of [-1, 1]) for (const s of [-1, 1]) put('pier', XO + 3.6 * s, e * 30.4, 2.5, [.5, 3.6, .5]);
put('deck', XO, 0, DECK - .65, [7.2, .55, 37]);
for (let x = -END - 80; x <= END + 80; x += 50) {
  if (abs(x - XO) < 24 || CROSS.some(c => abs(c - x) < 14)) continue;
  put('lamp', x, 0, 4.6, [.11, 6.2, .11], { hold: 9000, mass: 210 });
}
for (const g of GANTRY) {
  const m = g.dir * (5.6 + EDGE + 1.2) / 2, w = (EDGE + 1.2 - 5.6) / 2;
  put('gantry', g.x, m, 6.35, [.45, .95, w], { hold: Infinity, mass: 2600, gantry: g });
  for (const d of [5.6, EDGE + 1.2]) put('leg', g.x, g.dir * d, 2.9, [.2, 3.6, .2], { hold: 26000, mass: 480, gantry: g });
}
for (const [x, dir, text] of [[-430, 1, 'SPEED LIMIT 65'], [-250, 1, 'KEEP RIGHT'], [-20, 1, 'EXIT 15 1/4 MILE'], [-110, 1, 'ADOPT THIS ROAD'],
  [520, -1, 'SPEED LIMIT 65'], [0, -1, 'KEEP RIGHT'], [-200, -1, 'NO STOPPING'], [-400, -1, 'THANK YOU, DRIVE ON']]) {
  put('sign', x, dir * (EDGE + (ZONES.some(Z => Z.wall && x > Z.a && x < Z.b) ? .35 : 1)), 1.6, [.05, 1.6, .7], { hold: 1500, mass: 38, text, dir });
}
/* sound barriers: one panel of four metres after the other, each on its own two posts */
for (const Z of ZONES) if (Z.wall) for (let x = Z.a + 2; x < Z.b - 1; x += 4) for (const s of [-1, 1]) {
  const z = centre(x) + s * WALL;
  put('wall', x, s * WALL, height(x, z) + 1.55, [1.97, 1.62, .1], { hold: 15000, mass: 1050 });
}

/* ---- one map or the other ------------------------------------------------------------------------------------------------ */
export let along = x => x, across = (x, z) => z - centre(x), dirAt = s => Math.atan(slope(s)), spot = (s, d, o = [0, 0, 0]) => { o[0] = s; o[2] = centre(s) + d; o[1] = height(s, o[2]); return o; };
const FLAT = { LANES, END, DITCH, INNER, OUTER, EDGE, WALL, centre, slope, height, normal, pipe, soft, grip, RAMPS, GANTRY, STATICS, along, across, dirAt, spot }, nowhere = () => NaN;
export function setMap(k) {
  if (k !== 'hill') k = 'flat'; if (LAY.map === k) return; LAY.map = k; LAY.hill = k === 'hill'; const M = LAY.hill ? { ...HILL, DITCH: 0, WALL: 1e9, RAMPS: [], STATICS: HILL.statics(), centre: nowhere, slope: nowhere } : FLAT;
  ({ LANES, END, DITCH, INNER, OUTER, EDGE, WALL, centre, slope, height, normal, pipe, soft, grip, RAMPS, GANTRY, STATICS, along, across, dirAt, spot } = M);
}
/* how many things stand beside the road of a map, for whoever has to check a file made there */
export const standing = k => k === 'hill' ? HILL.statics().length : FLAT.STATICS.length;
