/* The lie of the land for the highway: plain numbers, no graphics, so the simulation, the tests and the drawing all agree.

   The road runs along x and bends gently. A place is given as (x, d): d is metres to the right of the centre line, looking
   along +x. Traffic towards +x keeps to d > 0, traffic towards -x to d < 0. Nothing but a grassy ditch lies between them.

     centre(x) -> z of the centre line          slope(x) -> its direction, dz/dx
     height(x, z) -> ground level               normal(x, z, out) -> height, and the normal in out[0..2]
     laneD(i) -> |d| of lane i, 0 next to the ditch, 3 at the shoulder
     grip(x, z) -> friction of the bare surface, soft(x, z) -> true on grass
     RAMPS  four slip roads, each { kind:'exit'|'entry', dir, pts:[{x,y,z,h}], len } sampled every metre from start to end
     STATICS  piers, lamp posts, signs and gantries, as boxes: { kind, x, z, y, h:[..], yaw, hold, mass }                */
export const LANE = 3.66, LANES = 4, END = 640, XO = 250;
export const DITCH = 8, INNER = 10.2, OUTER = INNER + LANE * LANES, EDGE = OUTER + 3.4, DEEP = 1.65, DECK = 6.5;
export const CROSS = [-300, -20, 420];
const { abs, max, min, sin, cos, atan2, hypot, floor, PI } = Math;
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

const BEND = 24, WAVE = 250;
export const centre = x => BEND * sin(x / WAVE);
export const slope = x => BEND / WAVE * cos(x / WAVE);
export const laneD = i => INNER + (i + .5) * LANE;
export const laneAt = d => clamp(floor((abs(d) - INNER) / LANE), 0, LANES - 1);

/* slip roads, measured along u from the highway (0) to the top (1) */
const R0 = 178, R1 = 17;
const rampD = u => OUTER - LANE / 2 + 21 * smooth(.08, .82, u) + LANE * smooth(0, .2, u) * .9;
const rampY = u => DECK * smooth(.22, .97, u);
const street = a => DECK - 2.3 * smooth(62, 150, a);

export function height(x, z) {
  const d = z - centre(x), a = abs(d);
  if (a >= DITCH && a <= OUTER) return 0;
  let h = 0;
  if (a < DITCH) {
    h = -DEEP * (1 - smooth(1.1, 7.8, a));
    for (let i = 0; i < CROSS.length; i++) {
      const q = abs(x - CROSS[i]);
      if (q < 13) h *= smooth(4, 13, q);
    }
    return h;
  }
  if (a > EDGE) h = -.55 * smooth(EDGE, 33, a) + 4.75 * smooth(37, 72, a);
  const q = abs(x - XO);
  if (q < R0) {
    if (q > R1 - 6) {
      const u = (R0 - q) / (R0 - R1), rd = rampD(u), y = rampY(u);
      if (y > .01) h = max(h, y - max(0, abs(a - rd) - 3.6) / 1.7);
    }
    if (a > 29) h = max(h, street(a) - max(0, q - 7) / 1.7 - max(0, 36 - a) * .95);
  }
  return h;
}
export function normal(x, z, o) {
  const a = abs(z - centre(x));
  if (a > DITCH + .3 && a < OUTER - .3) { o[0] = o[2] = 0; o[1] = 1; return 0; }
  const e = .25, h = height(x, z), nx = -(height(x + e, z) - h) / e, nz = -(height(x, z + e) - h) / e;
  const l = 1 / Math.sqrt(nx * nx + 1 + nz * nz);
  o[0] = nx * l; o[1] = l; o[2] = nz * l;
  return h;
}
const onRamp = (x, a) => {
  const q = abs(x - XO);
  if (q >= R0 || q < R1 - 6) return q < 7 && a > 31;
  return abs(a - rampD((R0 - q) / (R0 - R1))) < 3.7;
};
export const soft = (x, z) => { const a = abs(z - centre(x)); return a < DITCH || (a > EDGE && !onRamp(x, a)); };
export const grip = (x, z) => soft(x, z) ? .52 : .92;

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
export const RAMPS = [ramp('exit', 1), ramp('entry', 1), ramp('exit', -1), ramp('entry', -1)];

/* ---- what stands beside the road --------------------------------------------------------------------------------------- */
export const GANTRY = [
  { x: -170, dir: 1, text: ['Lesser Hartley', 'Deductible Heights', 'Airport'], exit: '14' },
  { x: 40, dir: 1, text: ['Exit 15 Premium Street', 'Lesser Hartley', 'Airport'], exit: '15' },
  { x: 470, dir: -1, text: ['Exit 15 Premium Street', 'Port Indemnity', 'Mount Excess'], exit: '15' },
  { x: -80, dir: -1, text: ['Port Indemnity', 'Mount Excess', 'Clause Valley'], exit: '14' }];
export const STATICS = [];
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
  put('sign', x, dir * (EDGE + 1), 1.6, [.05, 1.6, .7], { hold: 1500, mass: 38, text, dir });
}
