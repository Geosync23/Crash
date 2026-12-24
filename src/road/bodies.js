/* The modular part of the car pack: body types with their ranges, ages with their shapes and habits, and the function
   that rolls one body from them. No three.js. Output of body(type, R): the plain description `look` that shape.js,
   fleet.js and body-parts.js read. All lengths in metres; [a, b] is a range. */
import { lerp, clamp } from './shape.js';

export const rng = seed => { // small repeatable random numbers
  let a = seed >>> 0;
  const f = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  f.in = (a, b) => a + (b - a) * f();
  f.of = L => L[f() * L.length | 0];
  f.yes = p => f() < p;
  f.pick = (T, w) => { let s = 0; for (const t of T) s += w(t); let q = f() * s; for (const t of T) { q -= w(t); if (q <= 0) return t; } return T[T.length - 1]; };
  return f;
};

// outward offset of the skin by height: [height fraction, flank, nose, tail]
const PROF = {
  slab: [[0, -.05, -.05, -.05], [.12, -.004, -.01, -.02], [.5, .004, 0, 0], [.66, .008, .004, .004], [.7, -.006, 0, 0], [.95, -.014, -.012, -.01], [1, -.034, -.03, -.03]],
  edge: [[0, -.05, -.08, -.07], [.1, -.012, -.03, -.03], [.38, .004, 0, 0], [.6, .012, -.02, -.006], [.64, -.004, -.03, -.016], [.92, -.026, -.09, -.03], [1, -.055, -.15, -.07]],
  blob: [[0, -.085, -.12, -.12], [.12, -.03, -.05, -.05], [.3, -.002, -.004, -.006], [.5, .012, 0, 0], [.7, .002, -.03, -.02], [.88, -.034, -.1, -.06], [1, -.095, -.19, -.13]],
  crease: [[0, -.055, -.1, -.1], [.08, -.012, -.035, -.05], [.26, .002, 0, 0], [.48, -.012, -.012, -.004], [.7, .0, -.035, -.012], [.74, .015, -.05, -.02], [.9, -.012, -.085, -.03], [.97, -.034, -.12, -.05], [1, -.075, -.17, -.09]],
  hip: [[0, -.06, -.12, -.1], [.1, -.02, -.04, -.04], [.24, .012, 0, 0], [.42, -.018, -.006, 0], [.68, .008, -.05, -.01], [.82, .016, -.1, -.03], [.95, -.026, -.16, -.06], [1, -.08, -.22, -.1]],
  flat: [[0, -.03, -.05, -.04], [.08, 0, -.012, -.01], [.4, .004, 0, 0], [.75, .004, -.012, 0], [1, -.012, -.05, -.02]],
};

/* age: which profiles, corners, chrome and lamps belong together */
export const ERA = {
  s70: { prof: ['slab', 'slab', 'edge'], n: [4.6, 6.5], nose: [.35, .55], chrome: .85, lamps: ['round', 'round', 'twin', 'square', 'stack'], grille: ['bars', 'egg', 'wide', 'slats'], tails: ['block', 'round', 'fin', 'wide'], bow: .09, crown: .04, flare: [0, .012], rim: ['steel', 'cap', 'cap', 'spoke5', 'wire'], rake: .82, wheel: .95, bumper: 'chrome', wear: [.15, .9] },
  s80: { prof: ['edge', 'slab', 'edge'], n: [4.2, 5.6], nose: [.4, .6], chrome: .25, lamps: ['square', 'square', 'slab', 'popup', 'twin'], grille: ['slats', 'bars', 'none', 'wide'], tails: ['wide', 'block', 'bar'], bow: .08, crown: .032, flare: [0, .03], rim: ['steel', 'mesh', 'dish', 'spoke4', 'cap'], rake: .95, wheel: .95, bumper: 'plastic', wear: [.1, .8], box: .5 },
  s90: { prof: ['blob', 'blob', 'edge'], n: [2.7, 3.4], nose: [.75, .95], chrome: .15, lamps: ['oval', 'oval', 'slab', 'round'], grille: ['mouth', 'oval', 'slats', 'bars'], tails: ['oval', 'block', 'wide'], bow: .12, crown: .055, flare: [.01, .03], rim: ['spoke5', 'spoke7', 'dish', 'steel'], rake: 1.08, wheel: .97, bumper: 'body', wear: [.05, .6] },
  s00: { prof: ['crease', 'blob', 'crease'], n: [2.9, 3.6], nose: [.7, .9], chrome: .2, lamps: ['slant', 'oval', 'slab', 'slant'], grille: ['shield', 'bars', 'kidney', 'mouth'], tails: ['slant', 'block', 'tall'], bow: .11, crown: .05, flare: [.015, .035], rim: ['spoke5', 'spoke7', 'spoke10', 'twin5'], rake: 1.08, wheel: 1.03, bumper: 'body', wear: [0, .45] },
  s10: { prof: ['crease', 'hip', 'crease'], n: [2.6, 3.4], nose: [.75, 1], chrome: .2, lamps: ['slant', 'blade', 'slant', 'split'], grille: ['shield', 'mouth', 'mesh', 'kidney', 'big'], tails: ['slant', 'tall', 'bar', 'bar'], bow: .12, crown: .05, flare: [.02, .045], rim: ['spoke10', 'twin5', 'spoke5', 'turbine', 'mesh'], rake: 1.12, wheel: 1.08, bumper: 'body', wear: [0, .3] },
  s30: { prof: ['hip', 'blob', 'flat'], n: [2.5, 3.6], nose: [.7, .95], chrome: .05, lamps: ['bar', 'blade', 'dots', 'bar'], grille: ['none', 'none', 'thin'], tails: ['bar', 'bar', 'blade'], bow: .14, crown: .05, flare: [.02, .04], rim: ['aero', 'turbine', 'aero'], rake: 1.2, wheel: 1.12, bumper: 'body', wear: [0, .12] },
};
const ALL = ['s70', 's80', 's90', 's00', 's10', 's30'], OLD = ['s70', 's80'], NEW = ['s00', 's10', 's30'], MID = ['s80', 's90', 's00'];

/* hood = height of the bonnet edge at the nose, cowl = belt height at the windscreen, tail = belt height at the back,
   bon = length of the bonnet, rf = how far the windscreen leans back, boot = length behind the rear glass, rr = lean of
   the rear glass, rows = seat rows, k = mass factor, rear = what the back of the body is */
const T = (sub, kind, w, make, L, W, H, r, sill, hood, cowl, tail, bon, rf, boot, rr, doors, rows, rear, kg, price, era, x = {}) =>
  ({ sub, kind, w, make, L, W, H, r, sill, hood, cowl, tail, bon, rf, boot, rr, doors, rows, rear, kg, price, era, ...x });
export const TYPES = [
  T('city', 'hatch', 6, 'budget', [2.75, 3.4], [1.48, 1.62], [1.44, 1.55], .275, .2, .7, .93, .96, [.62, .82], .62, [.05, .12], .22, 2, 2, 'hatch', [720, 940], [4200, 12800], ALL),
  T('super', 'hatch', 9, 'budget', [3.6, 4.05], [1.64, 1.76], [1.41, 1.5], .305, .21, .72, .94, 1.0, [.98, 1.15], .72, [.08, .2], .4, 4, 2, 'hatch', [930, 1190], [6500, 19500], ALL),
  T('hot', 'hatch', 3, 'sport', [3.8, 4.2], [1.72, 1.82], [1.36, 1.44], .325, .16, .68, .92, .99, [1.0, 1.16], .76, [.08, .2], .42, 2, 2, 'hatch', [1050, 1380], [18500, 44000], ['s80', 's90', 's00', 's10'], { wing: .8, stripe: .5, box: .5, seats: 2 }),
  T('bubble', 'hatch', 3, 'budget', [2.5, 2.95], [1.36, 1.46], [1.32, 1.42], .25, .22, .58, .82, .78, [.5, .66], .42, [.12, .3], .62, 2, 2, 'hatch', [560, 720], [7800, 21000], ['s70'], { n: [2.2, 2.6], prof: 'blob', lamps: 'round', grille: 'none', two: .7, crown: .1, bulge: .07, chrome: .9 }),
  T('kei', 'hatch', 4, 'budget', [3.25, 3.42], [1.42, 1.5], [1.72, 1.92], .265, .21, .84, 1.0, 1.02, [.5, .62], .42, [.03, .07], .1, 4, 2, 'hatch', [790, 960], [8800, 17500], ['s90', 's00', 's10', 's30'], { n: [4, 5.5], prof: 'flat', two: .4 }),
  T('compact', 'sedan', 6, 'family', [4.1, 4.5], [1.66, 1.76], [1.38, 1.45], .305, .2, .7, .92, .97, [1.15, 1.35], .72, [.6, .78], .58, 4, 2, 'deck', [1020, 1320], [8900, 24000], ALL),
  T('saloon', 'sedan', 9, 'family', [4.55, 4.95], [1.76, 1.87], [1.39, 1.46], .33, .19, .7, .945, 1.02, [1.3, 1.5], .8, [.55, .8], .75, 4, 2, 'deck', [1320, 1680], [14500, 42000], ALL, { taxi: .12 }),
  T('barge', 'sedan', 5, 'posh', [5.35, 5.85], [1.94, 2.04], [1.34, 1.42], .35, .23, .82, .92, .9, [1.7, 1.95], .6, [1.15, 1.4], .5, 4, 2, 'deck', [1780, 2150], [9000, 38000], ['s70', 's70', 's80'], { chrome: 1, two: .45, bench: 1, fin: .3 }),
  T('lux', 'sedan', 4, 'posh', [5.0, 5.35], [1.88, 1.98], [1.44, 1.5], .36, .18, .76, .98, 1.06, [1.45, 1.65], .82, [.62, .85], .8, 4, 2, 'deck', [1890, 2380], [72000, 210000], NEW),
  T('limo', 'sedan', 1.4, 'posh', [6.9, 8.1], [1.84, 1.98], [1.42, 1.5], .345, .19, .76, .96, 1.0, [1.4, 1.6], .72, [.8, 1.0], .6, 4, 4, 'deck', [2350, 2900], [68000, 240000], ['s80', 's90', 's00', 's10'], { limo: 1 }),
  T('estate', 'wagon', 8, 'family', [4.55, 4.95], [1.74, 1.86], [1.42, 1.5], .325, .19, .7, .94, 1.0, [1.28, 1.45], .76, [.06, .16], .32, 4, 2, 'hatch', [1380, 1740], [9800, 46000], ALL, { rails: .6, roofbox: .25 }),
  T('woodie', 'wagon', 2.5, 'family', [5.1, 5.6], [1.92, 2.02], [1.44, 1.54], .345, .24, .82, .95, .98, [1.55, 1.75], .6, [.08, .16], .25, 4, 3, 'hatch', [1750, 2080], [8400, 26000], OLD, { wood: 1, rails: .9, chrome: 1 }),
  T('shooting', 'wagon', 2, 'sport', [4.5, 4.8], [1.84, 1.93], [1.28, 1.35], .345, .16, .62, .86, .94, [1.45, 1.6], .82, [.1, .2], .5, 2, 2, 'hatch', [1420, 1690], [58000, 138000], ['s70', 's00', 's10', 's30']),
  T('hearse', 'wagon', 1.2, 'posh', [5.7, 6.2], [1.88, 1.98], [1.56, 1.66], .345, .21, .76, .97, 1.0, [1.42, 1.6], .7, [.06, .1], .1, 2, 1, 'hatch', [2150, 2480], [64000, 118000], ['s80', 's90', 's00', 's10'], { hearse: 1 }),
  T('gt', 'coupe', 4, 'sport', [4.35, 4.7], [1.84, 1.95], [1.2, 1.3], .345, .15, .58, .82, .9, [1.45, 1.7], .86, [.45, .65], .95, 2, 2, 'deck', [1320, 1680], [48000, 165000], ALL, { wing: .3, stripe: .25 }),
  T('muscle', 'coupe', 4, 'sport', [4.7, 5.05], [1.88, 1.98], [1.28, 1.36], .35, .19, .76, .89, .92, [1.75, 1.95], .56, [.7, .95], .85, 2, 2, 'deck', [1520, 1790], [28000, 98000], ['s70', 's70', 's10'], { stripe: .8, power: .035, wing: .4, chrome: .7 }),
  T('wedge', 'coupe', 3, 'sport', [4.2, 4.6], [1.92, 2.04], [1.06, 1.16], .335, .14, .44, .72, .86, [1.0, 1.25], .95, [.7, 1.0], .55, 2, 1, 'deck', [1180, 1480], [98000, 390000], ['s80', 's80', 's10', 's30'], { wing: .6, prof: 'edge', nl: [.9, 1.2] }),
  T('roadster', 'coupe', 4, 'sport', [3.85, 4.3], [1.66, 1.8], [1.18, 1.26], .31, .17, .62, .82, .88, [1.25, 1.5], .5, [1.0, 1.2], .3, 2, 1, 'deck', [920, 1280], [16500, 72000], ALL, { open: 1 }),
  T('fast', 'coupe', 2.5, 'family', [4.2, 4.6], [1.68, 1.8], [1.28, 1.36], .32, .18, .66, .88, .94, [1.3, 1.5], .8, [.2, .35], 1.2, 2, 2, 'deck', [1080, 1390], [14000, 39000], ALL),
  T('cross', 'suv', 8, 'family', [4.15, 4.55], [1.78, 1.88], [1.56, 1.66], .35, .27, .88, 1.06, 1.14, [1.05, 1.25], .72, [.07, .15], .36, 4, 2, 'hatch', [1380, 1690], [21000, 48000], NEW, { rails: .6, clad: .8, two: .25, roofbox: .15 }),
  T('boxer', 'suv', 5, 'work', [3.9, 4.6], [1.76, 1.92], [1.8, 1.96], .395, .4, 1.04, 1.16, 1.16, [1.1, 1.3], .22, [.04, .07], .05, 4, 2, 'hatch', [1690, 2280], [19000, 88000], ['s70', 's80', 's90', 's10'], { n: [6, 8], prof: 'slab', spare: .8, rack: .5, clad: .7, box: 1, lamps: 'round' }),
  T('threerow', 'suv', 6, 'posh', [4.85, 5.25], [1.95, 2.05], [1.74, 1.84], .395, .3, 1.02, 1.16, 1.2, [1.2, 1.38], .62, [.07, .14], .22, 4, 3, 'hatch', [2150, 2680], [48000, 126000], ['s90', 's00', 's10', 's30'], { rails: .7, clad: .4 }),
  T('jacked', 'suv', 2, 'work', [4.2, 4.6], [1.94, 2.06], [2.0, 2.16], .47, .56, 1.22, 1.36, 1.36, [1.15, 1.3], .3, [.04, .08], .1, 2, 2, 'hatch', [1950, 2350], [23000, 64000], OLD, { n: [6, 8], prof: 'slab', spare: .8, rack: .8, clad: 1, box: 1, wide: 1 }),
  T('sutility', 'pickup', 5, 'work', [4.7, 5.0], [1.7, 1.84], [1.62, 1.74], .345, .33, .9, 1.06, 1.05, [1.15, 1.3], .5, [2.0, 2.3], .06, 2, 1, 'bed', [1290, 1580], [7500, 26000], ALL, { clad: .4 }),
  T('crew', 'pickup', 7, 'work', [5.4, 5.9], [1.95, 2.06], [1.84, 1.96], .405, .4, 1.1, 1.24, 1.2, [1.3, 1.5], .55, [1.7, 1.95], .1, 4, 2, 'bed', [2150, 2680], [32000, 86000], ['s90', 's00', 's10', 's30'], { clad: .5, stack: .1 }),
  T('longbed', 'pickup', 5, 'work', [5.3, 5.8], [1.96, 2.05], [1.76, 1.88], .385, .4, 1.06, 1.16, 1.12, [1.4, 1.6], .42, [2.35, 2.6], .06, 2, 1, 'bed', [1780, 2150], [6800, 34000], ['s70', 's70', 's80', 's90'], { two: .7, chrome: .8 }),
  T('panel', 'van', 6, 'work', [4.8, 5.5], [1.9, 2.04], [1.95, 2.25], .345, .27, 1.0, 1.18, 1.2, [.72, .95], .62, [.05, .08], .05, 2, 1, 'cargo', [1690, 2150], [13500, 42000], MID.concat(['s10', 's30']), { n: [4, 6], prof: 'flat', livery: .85, rack: .3 }),
  T('high', 'van', 4, 'work', [5.6, 6.6], [1.98, 2.08], [2.5, 2.75], .355, .3, 1.02, 1.24, 1.28, [.72, .9], .7, [.05, .08], .04, 2, 1, 'cargo', [2050, 2600], [21000, 58000], ['s90', 's00', 's10', 's30'], { n: [4.5, 6], prof: 'flat', livery: .85 }),
  T('mpv', 'van', 6, 'family', [4.6, 5.15], [1.82, 1.98], [1.7, 1.84], .335, .22, .84, 1.06, 1.1, [.92, 1.1], .86, [.06, .12], .24, 4, 3, 'hatch', [1620, 2050], [9800, 44000], MID.concat(['s10', 's30']), { roofbox: .3, taxi: .12 }),
  T('microbus', 'van', 4, 'family', [4.2, 4.6], [1.7, 1.8], [1.9, 2.02], .325, .26, .98, 1.12, 1.12, [.12, .2], .26, [.05, .08], .12, 2, 3, 'hatch', [1080, 1380], [14000, 62000], ['s70'], { n: [3, 3.6], prof: 'blob', two: 1, lamps: 'round', grille: 'none', chrome: 1, crown: .1, rack: .5, nl: [.35, .45], windows: 4 }),
  T('ice', 'van', 1.6, 'work', [4.7, 5.2], [1.88, 2.0], [2.35, 2.55], .335, .28, .96, 1.12, 1.12, [.7, .9], .5, [.05, .08], .04, 2, 1, 'cargo', [1980, 2350], [22000, 46000], ['s70', 's80', 's90'], { n: [4, 5], prof: 'flat', ice: 1 }),
  T('step', 'van', 2.5, 'work', [6.0, 6.8], [2.1, 2.24], [2.75, 2.95], .385, .46, 1.12, 1.3, 1.3, [.42, .55], .14, [.04, .06], .03, 2, 1, 'cargo', [2700, 3300], [18000, 47000], ['s70', 's80', 's90', 's10'], { n: [7, 9], prof: 'flat', livery: 1 }),
  T('shuttle', 'minibus', 4, 'work', [5.6, 6.6], [1.98, 2.08], [2.45, 2.7], .355, .3, 1.02, 1.26, 1.28, [.72, .9], .66, [.05, .08], .05, 2, 5, 'hatch', [2400, 2900], [28000, 72000], ['s80', 's90', 's00', 's10', 's30'], { n: [4.5, 6], prof: 'flat', windows: 5, stripe: .5 }),
  T('citybus', 'bus', 3, 'heavy', [10.6, 12.2], [2.5, 2.55], [2.95, 3.15], .48, .34, 1.02, 1.12, 1.16, [.1, .16], .12, [.06, .1], .06, 2, 9, 'bus', [9800, 11800], [180000, 390000], ALL, { n: [7, 10], prof: 'flat', windows: 7, nl: [.4, .6], livery: 'bus' }),
  T('coach', 'bus', 2.5, 'heavy', [11.6, 12.8], [2.5, 2.55], [3.45, 3.75], .5, .36, 1.2, 1.5, 1.52, [.16, .3], .42, [.06, .1], .12, 2, 11, 'bus', [12500, 14800], [260000, 520000], ['s80', 's90', 's00', 's10', 's30'], { n: [5, 7], prof: 'flat', windows: 7, nl: [.5, .8], livery: 'coach' }),
  T('school', 'bus', 2, 'heavy', [9.6, 10.8], [2.38, 2.44], [2.95, 3.1], .48, .62, 1.38, 1.5, 1.5, [1.35, 1.6], .2, [.05, .08], .05, 2, 9, 'bus', [7600, 8900], [88000, 150000], ['s70', 's80', 's90'], { n: [6, 8], prof: 'flat', windows: 9, livery: 'school' }),
  T('decker', 'bus', 1.6, 'heavy', [9.6, 10.8], [2.5, 2.55], [4.2, 4.4], .48, .34, 1.02, 1.2, 1.22, [.1, .16], .1, [.05, .08], .05, 2, 8, 'bus', [11200, 12600], [240000, 460000], ['s70', 's90', 's10'], { n: [6, 9], prof: 'flat', windows: 6, nl: [.4, .6], livery: 'bus', decks: 2 }),
];

const PAINT = {
  s70: ['#c9772b', '#7b8a3c', '#d8b45a', '#5b3a22', '#a83222', '#e8dcc0', '#2f6d6a', '#94a8a0', '#d95f2b', '#42572e', '#6f1d1b', '#b9a27a', '#f0ead8', '#3f6e9a', '#e2b91f', '#8a9ea8'],
  s80: ['#b01f1f', '#e9e7e0', '#9a9da0', '#25364f', '#6d6a5b', '#1d1e20', '#7b1c2c', '#c7b28a', '#3a4a40', '#e8e337', '#4d6f8f', '#83443a', '#d8d8d2'],
  s90: ['#0f5a55', '#5a2a5e', '#9b1b2e', '#c5c9cb', '#1f4f3a', '#2b3f7a', '#d7cfb4', '#e8e9e6', '#7a8f8a', '#3f8f92', '#a5562a', '#18191b', '#6a86b8'],
  s00: ['#b9bdc0', '#8e9397', '#1b1c1e', '#e9eae8', '#2a4a7c', '#8f1420', '#50585e', '#c9b89a', '#3c5a48', '#e2701d', '#6b8aa6', '#4a2a35'],
  s10: ['#eeefec', '#17181a', '#6e757b', '#a3121c', '#1f3f8a', '#c9571a', '#4f5f4a', '#8fa3ad', '#3b2f45', '#d0b13a', '#25524f', '#b7b2a6'],
  s30: ['#e9ede9', '#a9c7c2', '#d9c7b0', '#2b2f36', '#7fa0c9', '#e8b9a6', '#c4d95a', '#5b4f8a', '#dfe3ea', '#1d5c63', '#f0705a'],
};
const LOUD = ['#ff5a14', '#ffd400', '#d3121a', '#19b56b', '#ff3f7a', '#2368ff', '#7ae01f', '#f1f1ee', '#141416', '#7a2bd0', '#12a5b8'];
const INSIDE = ['#2a2b2d', '#3a3633', '#6b4a33', '#8a7a62', '#4a2224', '#26313d', '#b7a68a', '#57605c'];
const NAMES = { '#': '' };
export function colorName(hex) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (d < .07) return l > .85 ? 'White' : l > .62 ? 'Silver' : l > .25 ? 'Grey' : 'Black';
  let h = mx === r ? (g - b) / d % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360;
  const s = d / (1 - Math.abs(2 * l - 1));
  if (l < .12) return 'Midnight';
  if (s < .28) return l > .6 ? 'Sand' : l > .3 ? 'Slate' : 'Gunmetal';
  return h < 14 || h > 345 ? (l < .3 ? 'Oxblood' : 'Red') : h < 34 ? (l < .3 ? 'Brown' : 'Orange') : h < 52 ? (l < .45 ? 'Mustard' : 'Cream') : h < 70 ? 'Yellow' : h < 165 ? (l < .3 ? 'Bottle Green' : 'Green') : h < 198 ? 'Teal' : h < 250 ? (l < .3 ? 'Navy' : 'Blue') : h < 292 ? 'Purple' : 'Pink';
}

/* rolls one body: every number that shapes it, and every fitting it wears */
export function body(t, R) {
  const era = R.of(t.era), E = ERA[era], f = v => (Array.isArray(v) ? R.in(v[0], v[1]) : v), j = (v, k = .04) => v * R.in(1 - k, 1 + k);
  const L = f(t.L), W = f(t.W), H = f(t.H), heavy = t.kind === 'bus', hl = L / 2;
  const r = t.r * (heavy ? 1 : R.in(.96, 1.05) * (t.kind === 'van' || t.kind === 'minibus' ? 1 : E.wheel)), sill = t.sill * R.in(.92, 1.08) + (r - t.r);
  const bon = f(t.bon), boot = f(t.boot), hood = j(t.hood) + (H - (t.H[0] + t.H[1]) / 2) * .3, cowl = j(t.cowl, .025) + (H - (t.H[0] + t.H[1]) / 2) * .4, tail = j(t.tail, .035);
  const rake = t.rf < .3 ? 1 : E.rake * R.in(.92, 1.08), crown = t.crown || E.crown * (heavy ? .8 : 1) * R.in(.8, 1.2);
  const n = f(t.n || E.n), noseLen = Math.min(f(t.nl || E.nose), Math.max(.3, bon * .95, t.nl ? 9 : 0)), prof = PROF[t.prof || R.of(E.prof)];
  const xA = hl - bon, xRF = xA - t.rf * rake, xC = -hl + boot, xRR = Math.min(xRF - .35, xC + t.rr * R.in(.88, 1.12));
  const overF = heavy ? (t.sub === 'school' ? .95 : R.in(2.3, 2.65)) : t.sub === 'microbus' ? .72 : Math.min(r + .5, Math.max(r + .33, L * R.in(.17, .195))), overR = heavy ? R.in(2.6, 3.2) : t.rear === 'bed' ? L * R.in(.2, .22) : Math.max(r + .24, L * R.in(.17, .205));
  const xF = hl - overF, xR = -hl + overR, yR = H - crown - .015, two = R.yes(t.two || 0), pal = t.kind === 'coupe' && R.yes(.55) || t.sub === 'hot' ? LOUD : PAINT[era];
  let lamp = t.lamps || R.of(E.lamps); if (lamp === 'popup' && !(t.kind === 'coupe' || t.sub === 'hot')) lamp = 'square'; const belt = R.in(-.02, .03);
  const d = { L, W, n, noseLen, tailLen: heavy ? .35 : Math.min(R.in(.35, .62), Math.max(.3, noseLen)), sill, chin: sill - (t.clad || heavy ? 0 : .02), skirt: sill + (t.kind === 'coupe' ? .06 : .03), r, archR: r * (heavy ? 1.14 : 1.14) + .025, xF, xR,
    prof, crown, bow: heavy ? .05 : E.bow * R.in(.8, 1.2), bulge: t.bulge || (t.prof === 'flat' ? .012 : R.in(.022, .045)), waist: t.prof === 'flat' || heavy ? .008 : R.in(.02, .05),
    H: [[hl, hood], [hl - bon * .3, lerp(hood, cowl, .42)], [hl - bon * .72, lerp(hood, cowl, .84)], [xA, cowl], [lerp(xA, xC, .5), lerp(cowl, tail, .45) + belt], [xC, tail], [-hl, tail - (t.rear === 'deck' ? R.in(-.02, .06) : 0)]],
    xA, xRF, xC, xRR, yRF: yR - R.in(0, .02), yRR: yR - (t.rear === 'deck' || t.sub === 'fast' ? R.in(.0, .05) : R.in(-.01, .02)), roofUp: t.prof === 'flat' || heavy ? .01 : R.in(.02, .06), zR: W / 2 * (t.prof === 'flat' || heavy ? .955 : t.kind === 'suv' || t.kind === 'pickup' ? R.in(.76, .84) : R.in(.68, .76)), roofTaper: t.prof === 'flat' || heavy ? .01 : R.in(.04, .1),
    flare: heavy ? 0 : f(E.flare) + (t.wide ? .07 : 0), flareBox: !!(t.wide || R.yes(t.box ?? E.box ?? 0) && !heavy), power: R.yes(.7) ? t.power || 0 : 0 };
  if (t.sub === 'fast' || t.sub === 'gt') d.xRR = Math.min(xRF - .75, xC + t.rr * R.in(.9, 1.2));
  // the wings must cover the wheels: lift the bonnet and belt line where an arch would cut through
  for (const x of [xF, xR]) for (let k = 0; k < 6; k++) {
    const need = r + d.archR + (heavy ? .1 : .055), rows = d.H; let i = 0; while (i < rows.length - 2 && rows[i + 1][0] > x) i++;
    const a = rows[i], b = rows[i + 1], t = clamp((a[0] - x) / (a[0] - b[0])), lack = need - lerp(a[1], b[1], t); if (lack <= .002) break; a[1] += lack * (1.05 - t * .5); b[1] += lack * (.55 + t * .5);
  }
  // openings in the cabin side, as fractions from windscreen to rear glass
  const cab = xA - xC, S = x => clamp((xA - x) / cab), front = xF - d.archR - .06, door0 = heavy && t.sub !== 'school' ? xA - .03 : Math.min(xA + .02, front), n2 = t.doors;
  let xB = heavy ? xA - 1.2 : t.sub === 'limo' ? xA - 1.25 : n2 === 4 ? lerp(Math.max(xRF, xRR), Math.min(xRF, xRR), t.rows > 2 ? .24 : .34) : Math.max(xA - 1.35, xC + .12);
  if (n2 === 4) xB = Math.min(xB, door0 - .85);
  let xD2 = n2 === 4 ? Math.max(xB - (t.limo ? 1 : 1.02), xC + .08, xR + (t.rows > 2 ? .1 : -.06)) : null;
  if (t.sub === 'limo') { xD2 = xR + .28; }
  const dents = R.in(E.wear[0], E.wear[1]);
  return { sub: t.sub, kind: t.kind, era, rear: t.rear, doors: n2, rows: t.rows, decks: t.decks || 1, body: d, door0, xB, xD2, xD1: t.sub === 'limo' ? xD2 + 1.05 : xB, S0: S(door0),
    paint: R.of(pal), paint2: R.of(two ? ['#f1ede0', '#e9e4d4', '#1b1c1e', R.of(PAINT[era])] : ['#1b1c1e']), two: two ? (t.sub === 'longbed' ? 'band' : t.sub === 'microbus' ? 'lower' : R.of(['roof', 'roof', 'lower'])) : '',
    flake: R.yes(.5) ? R.in(.1, .6) : 0, gloss: clamp(1 - dents * .6), chrome: R.yes(t.chrome ?? E.chrome), lamp, grille: t.grille || R.of(E.grille), tails: R.of(E.tails), bumper: E.bumper === 'chrome' && !R.yes(t.chrome ?? .85) ? 'plastic' : E.bumper,
    rim: heavy ? 'truck' : t.kind === 'van' && R.yes(.6) ? R.of(['steel', 'cap']) : t.sub === 'jacked' || t.sub === 'boxer' ? R.of(['steel', 'spoke5', 'dish']) : R.of(E.rim), rimColor: R.of(['#c9ccd0', '#c9ccd0', '#9a9da0', '#2c2e31', '#b59a5a', '#e8e8e4']), aspect: era === 's70' || era === 's80' ? R.in(.56, .64) : era === 's90' ? R.in(.6, .68) : R.in(.68, .78),
    wing: R.yes(t.wing || 0) ? R.of(t.sub === 'hot' ? ['lip', 'roof'] : ['lip', 'duck', 'tall']) : '', stripe: R.yes(t.stripe || 0) ? R.of(t.kind === 'minibus' ? ['side'] : ['twin', 'side', 'single', 'side']) : '', stripeColor: R.of(['#f1f1ee', '#17181a', '#d3121a', '#ffd400', '#2368ff']),
    rails: R.yes(t.rails || 0), rack: R.yes(t.rack || 0), roofbox: R.yes(t.roofbox || 0), clad: R.yes(t.clad || 0), wood: t.wood && R.yes(.85) || false, spare: R.yes(t.spare || 0), open: !!t.open, roll: R.yes(.4), taxi: R.yes(t.taxi || 0), hearse: !!t.hearse, ice: !!t.ice, limo: !!t.limo, fin: t.fin && R.yes(t.fin) ? .1 : 0, wide: !!t.wide,
    windows: t.windows || 0, cargo: t.rear === 'cargo', antenna: R.yes(.5), exhaust: R.of([1, 1, 2, 2, 4]), slope: R.in(-.35, .35), mirror: R.of([0, 1]), tint: t.limo ? .75 : R.yes(.18) ? .6 : R.in(.12, .3), dirt: R.yes(.4) ? R.in(.3, 1) : R.in(0, .25), dents, rust: era === 's70' || era === 's80' ? Math.max(0, R.in(-.5, .9)) : 0, odd: R() < dents * .35 ? R.of(['doorFR', 'doorFL', 'bonnet', 'wingFR', 'boot']) : '', oddColor: R.of(['#8a8d90', '#3a3d40', R.of(PAINT.s80), R.of(PAINT.s90)]),
    inside: R.of(INSIDE), seatStyle: R.of([0, 1, 2]), bench: !!t.bench, sticker: R.yes(.35), hot: R() };
}
