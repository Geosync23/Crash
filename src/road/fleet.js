/* The Highway car pack: an endless, repeatable supply of vehicles put together from modular pieces.

     const F = makeFleet(seed, { quality })     headless; three.js is only loaded in a page, never in node or a worker
     const v = F.spec(n)                        plain data for vehicle n; same seed and n give the same vehicle
     F.of('semi', n), F.sub('hearse', n)        the same, but of a wanted kind or body type
     const V = F.view(scene, haze, { max })     the drawing part, see fleet-view.js

   A spec (metres, kilograms, x forward, y up, z right, origin on the road under the middle):
     id, kind, name, color, price, L, W, H, mass, inertia, cg
         mass counts everything on board at the start: parts, load and people (75 kg each); without a towed trailer.
     wheels  [{ x, z, r, w, steer, drive, twin }]     axle height is r
     hitch   { x, y, z }   where a towing vehicle is coupled; on a trailer: its own coupling point. tows: spec
     cage    { p, m, links, stiff, cells }   sum of m = mass. stiff is relative: 1 ordinary sheet metal, about .3 in the
             crumple zones, 1.6 round the cabin, up to 4 for lorry frames; scale it by mass. cells: see cage.js
     hulls   [{ c, h, cage:[8] }]   contact boxes; cage[k] is the cage point near corner k (bit 0 = +x, 1 = +y, 2 = +z)
     parts   [{ name, c, h, m, cage:[a,b,c,d], hold, price, wheel?, load?, hinge? }]   hold in N s; wheel = wheel number
     panes   [{ name, c, u, v, cage, strength, part }]   u, v half axes; part = part it is mounted in, or -1
     seats   [{ x, y, z, driver, who }]   hip point; who = 0 empty, else a number that picks the person
     load    [part numbers]   the parts that are cargo
     lamps   [{ kind, c, dir }]
   Useful with it: bind(spec.cage, x, y, z) and carry(points, b) from cage.js follow any point through a crash,
   figure(seat) from figures.js gives the ten jointed body parts of a person. checkSpec(spec) lists faults. */
import { rng, TYPES, body, colorName } from './bodies.js';
import { MAKES, MODELS, VANS, STICKERS, plate } from './words.js';
import { Kit, MAT } from './kit.js';
import { fit, stations, hulls } from './body-kit.js';
import { clamp, lerp } from './shape.js';
import { semi, truck, bike, towed, luggage } from './trailers.js';
import { checkSpec } from './check.js';
export { checkSpec };
export { bind, carry } from './cage.js';

let View = null;
if (typeof window !== 'undefined' && typeof document !== 'undefined') View = (await import('./fleet-view.js')).FleetView;

const ROOF = '#d8d5cc';
export function name(R, make, era) {
  const m = era === 's30' && make !== 'heavy' && make !== 'bike' ? 'future' : make;
  return R.of(MAKES[m]) + ' ' + R.of(MODELS[m]);
}

/* a car, van or bus */
export function car(t, R, o = {}) {
  const look = body(t, R), d = look.body, K = new Kit(), kg = R.in(...t.kg), price = R.in(...t.price) * (look.era === 's70' || look.era === 's80' ? R.in(.4, 1.1) : 1);
  look.price = price; look.plate = plate(R); look.rearEngine = t.sub === 'wedge' || t.sub === 'microbus' || t.sub === 'bubble';
  if (look.taxi) { look.paint = '#f2b90f'; look.two = ''; look.livery = 'tax'; look.stripe = ''; }
  if (look.hearse) { look.paint = R.of(['#121214', '#1a1a20', '#2a2c30', '#e9e8e4']); look.two = ''; look.livery = 'grave'; look.gloss = 1; look.dents = .1; }
  if (look.ice) { look.paint = R.of(['#f7b9cc', '#bfe3df', '#f7ecc9']); look.paint2 = '#ffffff'; look.two = 'roof'; look.livery = 'ice'; }
  if (t.livery === 'bus' || t.livery === 'coach' || t.livery === 'school') { look.livery = t.livery; look.two = t.livery === 'school' ? '' : R.of(['roof', 'lower', '']); if (t.livery === 'school') look.paint = '#f0a81c'; else if (t.livery === 'bus') look.paint = R.of(['#b3201c', '#1f6f5a', '#2457a6', '#e9e7df', '#e08a1e']); else look.paint = R.of(['#f1eee6', '#7a1f3d', '#24405e', '#c9ccd0', '#2f6b5e']); }
  else if (t.livery && R.yes(t.livery)) look.livery = R.of(VANS);
  const S = fit(K, look, R), hl = d.L / 2, V = price / 100, top = Math.max(d.yRF, d.yRR) + d.crown + d.roofUp * .6, i = look.ids;
  for (const [x, steer] of [[d.xF, true], [d.xR, false]]) for (const s of [1, -1]) {
    const w = clamp(d.r * lerp(.56, .72, R() * .3 + (look.kind === 'coupe' ? .7 : 0)), .15, look.kind === 'bus' ? .3 : .36) * (look.wide ? 1.15 : 1), twin = look.kind === 'bus' && !steer;
    K.wheel(x, s * (S.zb(x) * .0 + d.W / 2 - w * (twin ? 1.05 : .56) + (look.wide ? .07 : .0)), d.r, twin ? w * 2.1 : w, { steer, twin, drive: steer ? !['coupe', 'bus'].includes(look.kind) && look.era !== 's70' : ['coupe', 'bus', 'pickup', 'suv'].includes(look.kind) || look.era === 's70' });
  }
  extras(K, look, S, R, { top, V });
  if (look.rear === 'bed' && R.yes(.6)) luggage(K, R, [d.xC - .1, -hl + .15], d.sill + .34, d.W * .36, look);
  const sp = { kind: look.kind, name: name(R, t.make, look.era), color: colorName(look.paint), price, L: d.L, W: d.W, mass: kg, look, stations: stations(look, S), low: S.H(0) - .1, engine: look.rearEngine ? -hl + .7 : d.xF,
    cg: [look.rearEngine ? -.12 * hl : look.kind === 'bus' ? -.1 * hl : look.kind === 'pickup' ? .1 * hl : .06 * hl, look.kind === 'bus' ? 1.15 : look.kind === 'coupe' ? .46 : .3 * (top) + .06, 0], soft: look.kind === 'bus' ? .08 : .2 };
  if (look.ice) K.lamp('beacon', [d.xRF - .35, top + .07, 0], [.05, .05, .18]);
  hulls(K, look, S);
  const tow = o.tow; if (tow) { sp.hitch = { x: -hl - .12, y: .44, z: 0 }; K.cyl([-hl + .1, .4, 0], [-hl - .12, .4, 0], .03, '#2a2c2e', { d: 1, n: 6 }); K.ball([-hl - .12, .45, 0], .032, '#b9bfc3', { d: 2, k: MAT.CHROME }); }
  const v = K.finish(sp); if (tow) v.tows = tow; return v;
}

/* everything bolted on after the factory was done */
function extras(K, look, S, R, { top, V }) {
  const d = look.body, hl = d.L / 2, i = look.ids, x0 = d.xRF - .12, x1 = d.xRR + .1, len = x0 - x1, mid = (x0 + x1) / 2, zr = d.zR * .84, yr = s => S.roof(0, s)[1];
  const black = '#1a1b1d', steel = '#b9bfc3';
  if (look.rails) for (const s of [1, -1]) { K.cyl([x0, top - .03, s * zr], [x1, top - .03, s * zr], .016, R.yes(.5) ? steel : black, { d: 1, n: 6, r: .3, k: MAT.METAL }); for (const f of [.06, .5, .94]) K.box([lerp(x0, x1, f), top - .055, s * zr], [.03, .03, .014], black, { d: 2, b: .004 }); }
  if (look.roofbox) { const p = K.part('Roof box', [mid, top + .2, .12], [.92, .19, .38], 34, 240, 620); K.box([mid, top + .2, .12], [.92, .17, .37], R.of([black, '#3a3d40', '#d9dcdc']), { p, b: .12, tp: .08, r: .3 }); for (const f of [-.5, .5]) K.box([mid + f, top + .015, 0], [.03, .015, zr], black, { p, d: 1, b: .004 }); }
  else if (look.rack) {
    const p = K.part('Roof rack', [mid, top + .06, 0], [len / 2, .08, zr], 22, 260, 310);
    for (let k = 0; k < 5; k++) K.box([lerp(x0, x1, (k + .5) / 5), top + .04, 0], [.018, .012, zr], black, { p, d: 1, b: .003 });
    for (const s of [1, -1]) K.cyl([x0, top + .09, s * zr], [x1, top + .09, s * zr], .015, black, { p, d: 1, n: 5 }); for (const x of [x0, x1]) K.cyl([x, top + .09, -zr], [x, top + .09, zr], .015, black, { p, d: 1, n: 5 });
    if (look.kind === 'van' && R.yes(.7)) for (const z of [-.2, .16]) { const q = K.part('Ladder', [mid, top + .13, z], [len * .48, .03, .13], 14, 120, 90, { load: 1 }); for (const s of [-.12, .12]) K.box([mid, top + .13, z + s], [len * .48, .03, .012], steel, { p: q, b: .003, k: MAT.METAL }); for (let k = 0; k < 7; k++) K.box([lerp(x0, x1, (k + .5) / 7), top + .13, z], [.012, .012, .12], steel, { p: q, d: 1, b: 0, k: MAT.METAL }); }
    else luggage(K, R, [x0 - .05, x1 + .05], top + .06, zr * .9, look, true);
  }
  if (look.taxi) { const p = K.part('Taxi sign', [d.xRF - .22, top + .06, 0], [.08, .08, .24], 1.5, 60, 85); K.box([d.xRF - .22, top + .06, 0], [.07, .075, .24], '#fff3c0', { p, b: .03, tp: .15, k: MAT.NEON }); K.sign('tax', [d.xRF - .148, top + .055, 0], .42, .07, '+x', { p, d: 2 }); }
  if (look.ice) { // the cone that can be seen from space
    const p = K.part('Giant ice cream', [mid + .4, top + .62, 0], [.34, .62, .34], 28, 210, 1450); K.cyl([mid + .4, top - .02, 0], [mid + .4, top + .62, 0], .05, '#d59a52', { p, r1: .27, n: 14 }); K.ball([mid + .4, top + .74, 0], [.3, .26, .3], '#fff6ea', { p, n: 12, r: .35 }); K.ball([mid + .4, top + 1.0, 0], [.2, .19, .2], R.of(['#f59ab5', '#8a5a3a', '#bfe3a8']), { p, n: 12, r: .35 }); K.cyl([mid + .42, top + 1.02, .08], [mid + .5, top + 1.34, .16], .03, '#7a4a2a', { p, d: 1, n: 6 });
    const w = K.part('Serving hatch', [mid - .5, 1.62, d.W / 2 + .2], [.72, .06, .24], 9, 90, 260); K.box([mid - .5, 1.95, d.W / 2 + .2], [.75, .02, .26], '#e5402f', { p: w, roll: .35, b: .005 }); for (let k = 0; k < 4; k++) K.box([mid - 1.06 + k * .38, 1.956, d.W / 2 + .2], [.09, .021, .262], '#fff', { p: w, roll: .35, b: .005, d: 1 });
    K.box([mid - .5, 1.6, d.W / 2 - .02], [.7, .26, .012], '#2a2320', { b: 0, k: MAT.INSIDE }); K.box([mid - .5, 1.32, d.W / 2 + .06], [.72, .015, .1], steel, { p: w, b: .004, k: MAT.METAL, d: 1 });
    for (let k = 0; k < 4; k++) K.cyl([mid - .95 + k * .3, 1.36, d.W / 2 - .06], [mid - .95 + k * .3, 1.5, d.W / 2 - .06], .02, '#d59a52', { d: 2, r1: .05, n: 7 });
  }
  if (look.spare) { const y = S.H(-hl) - .06, z = R.in(-.1, .25), p = K.part('Spare wheel', [-hl - .13, y, z], [.13, d.r * .95, d.r * .95], 24, 420, 190); K.cyl([-hl - .02, y, z], [-hl - .24, y, z], d.r * .94, '#1a1a1b', { p, n: 18, k: MAT.TYRE }); K.cyl([-hl - .1, y, z], [-hl - .25, y, z], d.r * .58, look.hot < .5 ? look.paint : '#c9ccd0', { p, n: 14, r: .35 }); }
  if (look.wing === 'tall') { const x = -hl + .16, y = S.H(-hl) + .24, w = d.W * .43, p = K.part('Rear wing', [x, y, 0], [.17, .16, w], 7, 190, V * 1.2 + 200); K.box([x, y, 0], [.15, .014, w], black, { p, pitch: -.12, b: .01, r: .3 }); for (const s of [1, -1]) { K.box([x + .03, y - .13, s * w * .62], [.05, .13, .012], black, { p, b: .003 }); K.box([x, y, s * w], [.17, .06, .008], look.stripeColor, { p, b: .003 }); } }
  else if (look.wing === 'roof' && !look.open) { const q = S.rear(0, 1), p = K.part('Roof spoiler', [q[0] - .08, q[1] - .01, 0], [.12, .03, d.zR * .8], 3, 120, 260); K.box([q[0] - .08, q[1] - .012, 0], [.13, .018, d.zR * .82], look.paint, { p, k: MAT.PAINT, pitch: .08, b: .012, r: .3 }); }
  else if (look.wing) { const h = S.H(-hl) + d.crown * .3, p = K.part('Boot spoiler', [-hl + .1, h + .04, 0], [.09, .05, d.W * .38], 3, 120, 240); K.box([-hl + .11, h + (look.wing === 'duck' ? .035 : .02), 0], [.085, .028, d.W * .38], look.paint, { p, k: MAT.PAINT, pitch: look.wing === 'duck' ? .42 : .15, b: .014, r: .3 }); }
  if (look.open && look.roll) for (const z of [-.36, .36]) { const x = d.xC + .22, y = S.H(d.xC); K.cyl([x, y - .1, z - .13], [x, y + .24, z - .13], .024, black, { d: 1, n: 6 }); K.cyl([x, y - .1, z + .13], [x, y + .24, z + .13], .024, black, { d: 1, n: 6 }); K.cyl([x, y + .24, z - .15], [x, y + .24, z + .15], .026, black, { d: 1, n: 6 }); }
  if (look.fin) for (const s of [1, -1]) K.hex([[-hl * .5, S.H(-hl * .5) - .02], [-hl + .04, S.H(-hl) - .05], [-hl * .52, S.H(-hl * .5)], [-hl - .04, S.H(-hl) + .13]].flatMap((p, k) => [p]).reduce((a, p, k) => { const z = S.zb(clamp(p[0], -hl + .1, 0)) - .02; a[k] = [p[0], p[1], s * (z - .07)]; a[k + 4] = [p[0], p[1], s * z]; return a; }, []), look.paint, { k: MAT.PAINT, r: .3 });
  if (look.antenna && !look.open) K.cyl([d.xRR + .2, top - .05, d.zR * .3], [d.xRR + .02, top + .2, d.zR * .3], .005, black, { d: 2, n: 4 });
  const n = look.exhaust; for (let k = 0; k < n && look.era !== 's30'; k++) { const z = (n === 1 ? .5 : (k % 2 ? -1 : 1) * (.48 - (k > 1 ? .09 : 0))) * d.W * .62; K.cyl([-hl + .35, d.skirt + .0, z], [-hl - .02, d.skirt + .0, z], .032, steel, { d: 2, n: 8, k: MAT.METAL, open: 1 }); }
  if (look.hearse) { const p = K.part('Coffin', [d.xC + 1.35, d.sill + .62, 0], [1.02, .19, .3], 68, 320, 2400, { load: 1 }), x = d.xC + 1.35, y = d.sill + .62; K.box([x, y, 0], [1.0, .17, .28], '#6b3f22', { p, k: MAT.WOOD, tp: -.06, b: .03, r: .3 }); K.box([x, y + .19, 0], [.98, .03, .25], '#7a4a2a', { p, k: MAT.WOOD, b: .02, r: .3 }); for (const s of [1, -1]) K.cyl([x - .7, y, s * .31], [x + .7, y, s * .31], .014, '#d3ab4a', { p, d: 1, n: 6, k: MAT.CHROME }); K.box([x, d.sill + .4, 0], [1.1, .03, .42], '#3a2417', { k: MAT.WOOD }); for (let k = 0; k < 9; k++) K.ball([x + R.in(-.6, .6), y + .26, R.in(-.16, .16)], R.in(.05, .08), R.of(['#fff', '#f7c3cd', '#e8d96a', '#c93a4a']), { p, d: 1, n: 6 }); }
  if (look.cargo && !look.ice) cargo(K, look, R, [d.xB ?? look.xB - .25, -hl + .3], d.sill + .14, d.W * .36);
  if (look.ice) { K.box([mid - .9, d.sill + .7, -d.W * .28], [.7, .5, .22], '#eef1f0', { d: 1, r: .3 }); K.box([mid + .1, d.sill + .6, -d.W * .28], [.25, .42, .22], '#dfe6e6', { d: 1, r: .3 }); }
}

const CR = ['#b98a56', '#c79a63', '#a87a48'];
function cargo(K, look, R, [xa, xb], y, w) { // what the van was delivering
  const n = 7, L = xa - xb, key = look.livery;
  K.box([(xa + .05), y + .55, 0], [.02, .55, w * 1.15], '#6e7478', { d: 1, b: .004 });
  for (let i = 0; i < n; i++) {
    const h = [R.in(.16, .3), R.in(.14, .28), R.in(.16, .3)], x = xa - .3 - (L - .55) * (i + .5) / n, z = (i % 2 ? 1 : -1) * R.in(.25, w - h[2] * .6), m = 6 + h[0] * h[1] * h[2] * 700;
    if (key === 'cheese' && i % 2) { const p = K.part('Cheese wheel', [x, y + .1, z], [.24, .1, .24], 18, 60, 140, { load: 1 }); K.cyl([x, y, z], [x, y + .2, z], .24, '#e8b23a', { p, n: 14, d: 1 }); continue; }
    if (key === 'toy' && i % 2) { const p = K.part('Teddy bear', [x, y + .3, z], [.2, .3, .24], 3, 40, 35, { load: 1 }); K.ball([x, y + .22, z], [.17, .22, .19], '#a86f3c', { p, d: 1 }); K.ball([x, y + .5, z], .15, '#a86f3c', { p, d: 1 }); for (const s of [1, -1]) K.ball([x, y + .63, z + s * .1], .055, '#8a5528', { p, d: 1, n: 6 }); continue; }
    const p = K.part(key === 'post' ? 'Parcel' : 'Crate', [x, y + h[1], z], h, m, m * 5, R.in(20, 180), { load: 1 });
    K.box([x, y + h[1], z], h, R.of(CR), { p, d: 1, b: .006, r: .85, yaw: R.in(-.2, .2) }); K.box([x, y + h[1] * 2 + .001, z], [h[0] * 1.0, .002, .03], '#e6d9a8', { p, d: 2, b: 0 });
  }
}

/* what is on the road, by share */
const MIX = [['car', 66], ['tow', 7], ['truck', 8], ['semi', 13], ['bike', 13]];
export function makeFleet(seed = 1, { quality = 'high' } = {}) {
  const memo = new Map(), R0 = n => rng((seed * 7919 + n * 104729 ^ n << 13) >>> 0);
  const stamp = (v, n) => { v.id = n; if (v.tows) v.tows.id = n; return v; };
  const roll = (n, want, sub) => {
    let salt = 0; for (const ch of (want || '') + (sub || '')) salt = salt * 31 + ch.charCodeAt(0) | 0;
    const R = R0(n + (salt & 0xffffff)); for (let k = 0; k < 4; k++) R();
    let m = want && !sub ? (want === 'semi' || want === 'trailer' ? 'semi' : want === 'box' ? 'truck' : want === 'bike' ? 'bike' : want === 'tow' ? 'tow' : 'car') : sub ? 'car' : R.pick(MIX, e => e[1])[0];
    if (m === 'semi') return semi(R, sub);
    if (m === 'truck') return truck(R, sub);
    if (m === 'bike') return bike(R, sub);
    let L = TYPES; if (m === 'tow') L = TYPES.filter(t => ['saloon', 'estate', 'cross', 'boxer', 'threerow', 'crew', 'longbed', 'mpv', 'panel'].includes(t.sub));
    else if (sub) L = TYPES.filter(t => t.sub === sub); else if (want) L = TYPES.filter(t => t.kind === want);
    const t = R.pick(L, e => e.w); return car(t, R, m === 'tow' ? { tow: towed(R) } : {});
  };
  const get = (n, want, sub) => {
    const key = n + (want || '') + (sub || ''); let v = memo.get(key);
    if (!v) { if (memo.size > 900) memo.delete(memo.keys().next().value); v = stamp(roll(n, want, sub), n); memo.set(key, v); }
    return v;
  };
  return {
    seed, quality, types: TYPES.map(t => t.sub),
    spec: n => get(n), of: (kind, n = 0) => get(n, kind),
    sub: (sub, n = 0) => (TYPES.some(t => t.sub === sub) ? get(n, 'car', sub) : null),
    trailer: (type, n = 0) => semi(R0(n * 97 + 9e6 + (type || '').length * 1013 + (type || 'a').charCodeAt(0) * 7), type), truck: (type, n = 0) => truck(R0(n * 97 + 8e6 + (type || '').length * 1013 + (type || 'a').charCodeAt(0) * 7), type), bike: (type, n = 0) => bike(R0(n * 97 + 7e6 + (type || '').length * 1013 + (type || 'a').charCodeAt(0) * 7), type), towed: (type, n = 0) => towed(R0(n * 97 + 6e6 + (type || '').length * 1013 + (type || 'a').charCodeAt(0) * 7), type),
    view: (scene, haze, o = {}) => { if (!View) throw new Error('The drawing part needs a page'); return new View(scene, haze, { quality, ...o }); },
  };
}
