// Six more countries. Each entry of LANDS says how its land is shaped, what grows and stands on it and where flights begin;
// LIGHT has its sun and sky, GROUND (lands-shade.js) its colours. maps.js adds them to the list, world.js builds the chosen one.
//
// As everywhere the land repeats every 4096 m. The tile round the origin (`home`) also has the things there is only one of:
// the town, the harbour, the chain of islands. height(u, v, x, z, pn, home) must agree with itself on both at the edges;
// world.js blends the two between 1840 and 2030 m from the origin.
//   rivers      centre lines as sums of sines, so that shader and processor draw the same one
//   fields      parcels of land and what is grown on them (world.js _fields)
//   cover       forest density 0..1 at a spot;  tree(r, h, n) -> [kind 0..3, metres] for one tree of it
//   settle      everything built: [{ parts, x, z, a, home, y? }], roads: [[half width, [x, z], [x, z], ...], ...]
import * as H from './homes.js';
const T = 4096, { sin, cos, abs, min, max, hypot, floor, round, sqrt, PI, atan2 } = Math, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); }, wrap = d => d - T * round(d / T), mix = (a, b, t) => a + (b - a) * t;
const D = PI / 180, dir = (el, az) => [cos(el * D) * cos(az * D), sin(el * D), cos(el * D) * sin(az * D)];
export const RNG = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const h2 = (i, j, s) => { let n = Math.imul(i * 73856093 ^ j * 19349663 ^ s * 83492791, 1274126177); n ^= n >>> 15; n = Math.imul(n, 2246822519); n ^= n >>> 13; return (n >>> 0) / 4294967296; };

// ---------- running water: c0 + sum of a * sin(2 pi k x / T + f)
const river = (c0, L) => ({ c0, L, at(x) { let z = c0, s = 0, q = 0; for (const [a, k, f] of L) { const w = 2 * PI * k / T, e = w * x + f; z += a * sin(e); s += a * w * cos(e); q -= a * w * w * sin(e); } return [z, s, q]; },
  d(x, z) { const [c, s] = this.at(x); return wrap(z - c) / sqrt(1 + s * s); } });
export const riverGL = (name, r) => `float ${name}(float x,float z){ float w=6.2831853/4096., c=${r.c0.toFixed(1)}, s=0., e; ${r.L.map(([a, k, f]) => `e=x*w*${k}.+${f.toFixed(3)}; c+=${a.toFixed(1)}*sin(e); s+=${a.toFixed(1)}*w*${k}.*cos(e);`).join(' ')} float d=z-c; d-=4096.*floor(d/4096.+.5); return d/sqrt(1.+s*s); }`;
export const RIVERS = {
  jungle: river(60, [[330, 1, .6], [125, 3, 2.1], [42, 7, .4]]), creek: river(1050, [[210, 1, 1.4], [80, 4, .3], [26, 9, 2]]),
  rice: river(330, [[250, 1, 3.6], [95, 3, .9], [24, 8, 1.7]]), dry: river(-120, [[360, 1, 2.5], [130, 3, .2], [40, 7, 3]])
};
// ---------- scattered hills: one per cell of a jittered grid, so that they tile. f(cell random numbers) -> [radius, height] or null
let made = {}; const stacks = (x, z, n, seed, f, lump = 1) => { const c = T / n, i = floor(x / c), j = floor(z / c), G = made.seed === seed ? made.G : (made = { seed, G: [] }).G; let h = 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const I = ((i + a) % n + n) % n, J = ((j + b) % n + n) % n, o = J * n + I; let g = G[o]; if (g === undefined) { const r = k => h2(I, J, seed + k), X = (I + .5 + (r(1) - .5) * .7) * c, Z = (J + .5 + (r(2) - .5) * .7) * c, q = f(X, wrap(Z), r); g = G[o] = q ? [X, Z, q] : null; } if (!g) continue; const [X, Z, q] = g; const d = hypot(wrap(x - X), wrap(z - Z)) / q[0] * lump; if (d < 1.5) h = max(h, q[1](d)); } return h; };

// ---------- light
const sky = (o, L) => ({ ...o, ...L });
export const LIGHT = {
  jungle: { sun: dir(38, 64), sunC: [1, .90, .70], power: 5.6, land: 2.15, sky: [.34, .42, .48], bounce: [.10, .13, .05], fog: [.66, .72, .72], haze: [1 / 3800, 1 / 190, 5200, 7600], pal: [[.060, .16, .36], [.085, .19, .39], [.19, .33, .49], [.36, .45, .52], [.52, .62, .66], [.92, .90, .76], [.80, .72, .50]],
    cloud: [[1.10, 1.02, .86], [.27, .32, .38], [.38, .46, .58], [.12, .15, .09], [.88, .90, .88]], clear: -.035, off: [31900, 52100], disc: [1, .92, .76], core: [1, .96, .86], wisp: [.95, .95, .90], low: [92, 58], under: [.10, .16, .06], dirt: [.170, .088, .045], vol: [[3.3, 2.9, 2.3], [.70, .82, .92]] },
  isles: { sun: dir(43, 118), sunC: [1, .95, .84], power: 6.4, land: 1.6, sky: [.30, .41, .56], bounce: [.17, .18, .14], fog: [.68, .80, .87], haze: [1 / 15000, 1 / 600, 6400, 7900], pal: [[.016, .10, .36], [.024, .125, .40], [.065, .27, .60], [.12, .36, .64], [.36, .60, .78], [.70, .82, .86], [.80, .72, .58]],
    cloud: [[1.28, 1.20, 1.06], [.30, .38, .48], [.40, .54, .76], [.12, .17, .19], [.96, .98, 1]], clear: .035, off: [12700, 88200], disc: [1, .95, .85], core: [1, .98, .93], wisp: [1, .98, .94], low: [480, 14], under: [.02, .10, .13], dirt: [.40, .315, .200], vol: [[3.9, 3.6, 3.1], [.76, .92, 1.1]] },
  terraces: { sun: dir(21, 128), sunC: [1, .80, .56], power: 6.0, land: 2.45, sky: [.33, .40, .53], bounce: [.13, .14, .07], fog: [.68, .65, .58], haze: [1 / 4600, 1 / 260, 5600, 7700], pal: [[.055, .13, .32], [.080, .165, .35], [.18, .29, .45], [.38, .41, .44], [.50, .54, .56], [1.05, .82, .55], [.95, .68, .40]],
    cloud: [[1.08, .84, .58], [.24, .27, .34], [.34, .41, .56], [.13, .13, .08], [.86, .78, .68]], clear: .01, off: [71800, 24300], disc: [1, .80, .55], core: [1, .90, .74], wisp: [1, .86, .68], low: [150, 34], under: [.12, .16, .08], dirt: [.150, .095, .050], vol: [[3.6, 2.9, 2.1], [.64, .74, .90]] },
  vines: { sun: dir(24, 50), sunC: [1, .82, .58], power: 6.4, land: 2.05, sky: [.30, .40, .57], bounce: [.19, .15, .085], fog: [.68, .62, .54], haze: [1 / 8200, 1 / 600, 6000, 7900], pal: [[.030, .11, .36], [.050, .145, .39], [.095, .25, .54], [.24, .36, .52], [.42, .50, .60], [1.06, .82, .56], [.95, .68, .40]],
    cloud: [[1.14, .92, .66], [.24, .28, .36], [.33, .44, .66], [.16, .13, .085], [.90, .82, .72]], clear: .06, off: [104300, 9800], disc: [1, .82, .58], core: [1, .91, .76], wisp: [1, .86, .68], low: [330, 14], under: [.24, .20, .11], dirt: [.215, .140, .078], vol: [[3.7, 3.0, 2.2], [.66, .78, .98]] },
  outback: { sun: dir(19, 120), sunC: [1, .72, .44], power: 6.6, land: 2.6, sky: [.29, .36, .54], bounce: [.24, .115, .055], fog: [.70, .52, .40], haze: [1 / 11000, 1 / 420, 6200, 7900], pal: [[.024, .085, .32], [.040, .12, .35], [.085, .22, .50], [.25, .34, .47], [.50, .44, .43], [1.14, .72, .42], [1, .60, .30]],
    cloud: [[1.14, .78, .48], [.23, .24, .33], [.32, .40, .62], [.20, .10, .06], [.95, .74, .58]], clear: .115, off: [47600, 70100], disc: [1, .72, .44], core: [1, .84, .62], wisp: [1, .78, .56], low: [520, 5], under: [.30, .14, .07], dirt: [.300, .112, .048], vol: [[3.7, 2.6, 1.7], [.62, .72, .94]] },
  moor: { sun: dir(17, 116), sunC: [1, .86, .70], power: 4.6, land: 2.0, sky: [.36, .43, .52], bounce: [.10, .11, .08], fog: [.60, .65, .69], haze: [1 / 5400, 1 / 380, 5800, 7700], pal: [[.085, .15, .28], [.11, .18, .31], [.21, .29, .40], [.36, .42, .49], [.47, .54, .60], [.94, .84, .70], [.80, .66, .48]],
    cloud: [[.98, .88, .74], [.25, .28, .33], [.34, .40, .49], [.09, .11, .10], [.76, .78, .80]], clear: -.075, off: [88800, 41200], disc: [1, .88, .72], core: [1, .94, .84], wisp: [.94, .94, .94], low: [235, 46], under: [.10, .12, .10], dirt: [.080, .055, .036], vol: [[2.9, 2.6, 2.2], [.70, .80, .92]] }
};

// ---------- the string of islands: x, z, half length, half width, turn, top, how steep the top (0 flat); home, then what is scattered everywhere else
const CHAIN = [[-1560, -150, 330, 210, .5, 52, 1], [-560, 95, 520, 170, .06, 4.6, 0], [360, -330, 380, 270, -.35, 128, 1], [1000, 215, 330, 215, .3, 13, .4], [1680, -210, 260, 190, 1.1, 66, 1], [-1010, 560, 120, 70, .8, 5, 0], [130, 470, 95, 46, -.4, 3.6, 0], [660, 700, 150, 62, .2, 4.4, 0], [1500, 640, 170, 95, -.6, 9, .3], [-180, -640, 110, 70, .3, 6, .2], [-1240, -760, 190, 120, -.2, 24, .8], [1150, -820, 150, 100, .4, 17, .7], [-420, 900, 80, 34, 1.2, 3, 0], [1780, 1050, 210, 130, .7, 33, .8]];
const OUTER = [[600, 500, 260, 170, .4, 44, .9], [1500, -300, 180, 90, -.5, 9, .3], [-900, -500, 340, 200, .9, 86, 1], [-300, 1100, 150, 80, .1, 6, .2], [-1500, 700, 130, 60, 1.3, 4.5, 0], [900, -1300, 240, 150, 0, 38, .9], [-200, -300, 90, 40, .6, 3.4, 0], [1700, 1300, 120, 90, 0, 12, .5], [-1700, -1500, 200, 130, .7, 27, .8]];
const isle = (L, x, z, w, lo) => { let h = -46, e0 = 9; for (const [a, b, l, m, t, top, st] of L) { const dx = wrap(x - a), dz = wrap(z - b); if (abs(dx) > l * 2.6 + 300 || abs(dz) > l * 2.6 + 300) continue; const c = cos(t), s = sin(t), u = (dx * c + dz * s) / l, v = (dz * c - dx * s) / m, e = hypot(u, v) + (w * 42 + lo * 85) / m, k = 1 - e; e0 = min(e0, (e - 1) * m); let y = e < 1 ? 1.2 + min(2.6, k * m * .045) + (top - 3.8) * (st ? ss(.10, .86, k) ** .8 * mix(1, .75 + .5 * ss(.3, 1, k), st) : ss(0, .25, k) * .5) : 1.2 - 2.6 * ss(0, 26, (e - 1) * m) - 42 * ss(90, 330, (e - 1) * m); if (y > h) h = y; } return [h, e0]; };

export const LANDS = {
  // ---------------------------------------------------------------- 4: hills under closed canopy, a brown river with sandbanks
  jungle: { n: 4, treeTop: 42, water: { murk: 1.5, col: [.175, .105, .047], sky: .85, wave: .35, foam: .15, bank: .85, abs: [.5, .8, 1.2] }, texts: ['Raising the hills', 'Planting too many trees', 'Letting it all grow'],
    flora: ['canopy', 'palm', 'giant', 'fern'], spc: [[.056, .092, .024], [.115, .150, .040], [.070, .098, .030], [.070, .118, .026]], grid: [10.5, 14], start: { z: [-120, 150] },
    height(u, v, x, z, pn, home) {
      const n = pn(u * 5, v * 5, 5, 201) + .55 * pn(u * 11, v * 11, 11, 202) + .25 * pn(u * 23, v * 23, 23, 203), R = RIVERS.jungle, [c, s, q] = R.at(x), d = wrap(z - c) / sqrt(1 + s * s), e = RIVERS.creek.d(z, x), fine = 1.1 * pn(u * 41, v * 41, 41, 204) + .5 * pn(u * 97, v * 97, 97, 205);
      const flat = ss(40, 330, abs(d) + 110 * n) * ss(20, 240, abs(e) + 90 * n), g = 1 - abs(pn(u * 15, v * 15, 15, 206)) * 1.9; let h = 4.4 + fine + flat * (26 + 96 * ss(-.35, .75, n) + 17 * g) + 150 * ss(.42, .85, n + .10 * g) * flat * ss(260, 620, abs(z)); h = mix(4.4 + fine + (h - 4.4 - fine) * .48, h, ss(180, 480, abs(z)));
      if (home) { const m = hypot(wrap(x - 1560) / 1.5, wrap(z + 800)) + 130 * n + 34 * g + 70 * pn(u * 9, v * 9, 9, 208), n2 = pn(u * 13, v * 13, 13, 209); h += 95 * (1 - ss(150, 520, m)); h = max(h, mix(h, 235 + 60 * n2 + 10 * fine, 1 - ss(150, 212, m)) ); h = max(h, mix(h, 320 + 14 * fine, 1 - ss(62, 118, m + 90 * n2))); }
      const W = 40 + 9 * pn(u * 9, .5, 9, 207), side = d * (q > 0 ? 1 : -1), k = clamp(abs(q) * 620); const bank = ss(W + 26, W + 4, side) * ss(W - 32, W - 12, side) * k; // sand on the inside of the bends
      let r = mix(-3.4, h, ss(W - 7, W + 11, abs(d))); if (bank > 0) r = mix(r, .55 + .5 * fine * .4 + 1.3 * ss(W - 16, W + 24, side), bank); h = min(r, h); h = min(h, mix(-1.9, h, ss(9, 21, abs(e)))); return h;
    },
    cover(u, v, x, z, h, sl, pn, w) { return h < 2.4 ? 0 : ss(2.4, 4, h) * (1 - ss(1.5, 2.2, sl)) * (1 - w.open(x, z, 9)); },
    tree(r, q, h, n, near) { return near < 26 ? r < .5 ? [1, 8 + q * 7] : r < .8 ? [3, 2 + q * 1.6] : [0, 11 + q * 8] : r < .055 ? [2, 31 + q * 9] : r < .15 ? [1, 9 + q * 7] : r < .27 ? [3, 2.4 + q * 1.8] : [0, 16 + q * 11 + 3 * n]; }, riverside: true,
    settle(w, add) { const R = RIVERS.jungle, x0 = 640, [z0, s] = R.at(x0), a = atan2(s, 1), at = (u, d) => { const x = x0 + u, [z, k] = R.at(x), l = sqrt(1 + k * k); return [x - k / l * d, z + d / l, atan2(k, 1)]; }; [[-84, 78, 1], [-58, 81, 0], [-30, 76, 2], [-6, 82, 0], [22, 77, 1], [50, 80, 0], [-70, 112, 0], [-36, 116, 1], [4, 114, 3], [44, 113, 0]].forEach(([u, d, k]) => { const [x, z, b] = at(u, d); add(H.stilt(k), x, z, b + (k === 3 ? 0 : .06 * (u % 5))); }); for (const u of [-44, 12]) { const [x, z, b] = at(u, 45); add(H.jetty(16, 0), x, z, b + PI / 2, .1); } for (const [u, d] of [[-34, 38], [-2, 36], [22, 40]]) { const [x, z, b] = at(u, d); add(H.boat(4 + (u & 1)), x, z, b, 0); } const P = [-104, -70, -36, 0, 36, 74].map(u => at(u, 97).slice(0, 2)); return { roads: [[3.4, ...P], [2, at(-44, 97), at(-44, 52)], [2, at(12, 97), at(12, 52)]], open: [[...at(-16, 96), 92, 46, 0], [...at(330, 150), 120, 60, 0]], shade: [[...at(-16, 96), 92, 46, 0, 26, [1, 11], [3, 2.6]]] }; } },
  // ---------------------------------------------------------------- 5: palms, lagoon, sandbars
  isles: { n: 5, water: { murk: .055, col: [.012, .115, .165], sky: 1, wave: .55, foam: .32, abs: [.55, .10, .055] }, texts: ['Filling the lagoon', 'Planting palms', 'Raking the beach'], home: true,
    flora: ['broad', 'palm', 'giant', 'scrub'], spc: [[.075, .115, .030], [.120, .150, .042], [.062, .100, .028], [.125, .150, .050]], grid: [8.5, 11], start: { z: [-120, 120] },
    height(u, v, x, z, pn, home) {
      const w = pn(u * 23, v * 23, 23, 211) + .5 * pn(u * 51, v * 51, 51, 212), f = pn(u * 101, v * 101, 101, 213), g = 1 - abs(pn(u * 27, v * 27, 27, 214)) * 1.8; let [h, e] = isle(home ? CHAIN : OUTER, x, z, w, pn(u * 9, v * 9, 9, 210)); if (h > 9) h = 9 + (h - 9) * max(.25, .62 + .62 * g + .5 * pn(u * 15, v * 15, 15, 218)); h += f * (h > 0 ? .35 : .5);
      if (home) { const m = hypot((x - 330) / 1500, (z - 170) / 800) + .10 * w + .05 * f, L = 1 - ss(.86, .99, m), bar = ss(.24, .52, pn(u * 13, v * 31, 0 | 62, 215) + .35 * w) * ss(.55, .3, abs(m - .55)); // lagoon, sandbars, and the reef along its edge
        const bed = mix(-3.6 + 1.4 * w + 1.1 * ss(140, 20, e), .75 + .3 * f, bar * ss(60, 120, e)); h = max(h, mix(h, bed, L)); const reef = ss(.10, 0, abs(m - .93)) * ss(-.42, .1, pn(u * 17, v * 17, 17, 216) + .2); h = max(h, -4.4 + 3.75 * reef - 60 * ss(.12, .3, abs(m - .93))); }
      return max(h, -46);
    },
    cover(u, v, x, z, h, sl, pn, w) { const n = pn(u * 21, v * 21, 21, 31) + .5 * pn(u * 47, v * 47, 47, 32); return ss(2.1, 3.0, h) * ss(-.55, -.12, n + ss(7, 30, h) * .7) * (1 - ss(1.1, 1.5, sl)) * (1 - w.open(x, z, 8)); },
    tree(r, q, h) { return h < 7 ? r < .70 ? [1, 8 + q * 7] : r < .88 ? [3, 1.8 + q * 1.4] : [0, 6 + q * 4] : r < .3 ? [1, 9 + q * 6] : r < .36 ? [2, 14 + q * 5] : [0, 8 + q * 6]; },
    settle(w, add) {
      const X = 1000, Z = 215, t = .3, c = cos(t), s = sin(t), at = (u, v) => [X + u * c - v * s, Z + u * s + v * c], out = v => { for (let k = 0; k < 340; k += 4) if (w.at(w.H, ...at(v, k)) < .5) return k; return 200; }; // the village looks at the lagoon side of its island
      let i = 0; for (const u of [-150, -122, -95, -66, -38, -8, 22, 50, 80, 108]) { const d = out(u); if (d < 60) continue; add(H.cottage(i), ...at(u, d - 34 - (i % 3) * 3), t + (i % 2 ? .08 : -.06)); if (i % 4 !== 2) add(H.cottage(i + 3), ...at(u + 6, d - 66 - (i % 2) * 6), t + PI + .05); i++; } add(H.hall(0), ...at(-20, out(-20) - 98), t); const J = []; for (const u of [-108, -24, 62]) { const d = out(u); add(H.jetty(30, 1), ...at(u, d + 13), t + PI / 2, .15); J.push([2, at(u, d - 50), at(u, d - 3)]); [[6, 20, 0], [-6, 12, 1], [7, 6, 2]].forEach(([a, b, k]) => { if ((u + k & 3) !== 3) add(H.boat(k + (u < 0 ? 0 : 1)), ...at(u + a, d + b + 6), t + PI / 2 + .1 * (k - 1), 0); }); }
      const main = [-165, -120, -75, -30, 15, 60, 120].map(u => at(u, out(u) - 50)); add(H.shed(0), -830, 58, .06); add(H.shed(1), -812, 40, .06);
      return { roads: [[2.6, ...main], ...J, [15, [-930, 84], [-190, 128]], [2, [-818, 60], [-812, 82]]], strips: [[-560, 106, cos(.0594), sin(.0594), 370, 20]], open: [[...at(-20, 120), 185, 70, t]], shade: [[...at(-20, 105), 190, 80, t, 95, [1, 10], [1, 12], [3, 2.2]]] };
    } },
  // ---------------------------------------------------------------- 6: stepped paddies, limestone towers
  terraces: { n: 6, stretches: 12, water: { murk: .8, col: [.060, .085, .055], sky: 1, wave: .3, foam: .1, bank: .4, abs: [.7, .45, .6] }, texts: ['Raising the towers', 'Planting rice', 'Filling the paddies'],
    flora: ['broad', 'bamboo', 'pine', 'scrub'], spc: [[.066, .098, .030], [.120, .150, .046], [.044, .078, .034], [.078, .108, .034]], grid: [8.5, 10.5], start: { z: [-120, 120] }, same: true,
    height(u, v, x, z, pn, home) {
      const n = pn(u * 4, v * 4, 4, 221) + .5 * pn(u * 9, v * 9, 9, 222) + .14 * pn(u * 21, v * 21, 21, 223), d = abs(RIVERS.rice.d(x, z)), S = 2.5; let h = S + 82 * ss(-.02, .72, n + .06) * ss(30, 260, d) + 95 * ss(.55, 1, n); const T0 = h, wild = ss(66, 92, h);
      { const t = h / S, k = floor(t), f = t - k, st = S * (k + ss(.68, 1, f)); h = mix(st, h + 2 * pn(u * 41, v * 41, 41, 224), wild); }
      const lump = 1 + .30 * pn(u * 37, v * 37, 37, 229) + .16 * pn(u * 83, v * 83, 83, 230), K = stacks(x, z, 14, 5, (X, Z, r) => { if (abs(Z) < 330 || pn(X / T * 5, Z / T * 5, 5, 226) < -.02 + .2 * r(9) || abs(RIVERS.rice.d(X, Z)) < 130) return null; const R = 44 + 52 * r(3), A = 95 + 170 * r(4) * r(5) + 60 * r(6); return [R, q => A * (1 - ss(.56, 1.05, q)) * (1 - .30 * q * q)]; }, lump); if (K > 0) { const w = 1 + .22 * pn(u * 47, v * 47, 47, 227) + .12 * pn(u * 97, v * 97, 97, 228); h = max(h, T0 + K * w - 2); }
      return mix(-2.6, h, ss(15, 27, d + 4 * pn(u * 19, v * 19, 19, 225)));
    },
    fields: { area: (cz, r) => 14000 + r() * 24000, col: [[.110, .140, .040], [.120, .155, .042], [.110, .160, .038], [.40, .30, .10], [.135, .092, .055], [.10, .15, .04], [.09, .12, .035], [.110, .150, .040]], ht: [.4, .3, .5, .3, 0, .3, .5, .45],
      road: (d, u) => d < 3 ? u < .5 ? 2 : 0 : u < .12 ? 2 : 0, type(p, s, r) { return s.slope > .34 || s.lo < 1.5 || s.hi > 72 ? 0 : 7; } },
    cover(u, v, x, z, h, sl, pn, w) { const n = pn(u * 13, v * 13, 13, 231) + .5 * pn(u * 31, v * 31, 31, 232); return max(ss(74, 96, h + 10 * n), ss(.62, .9, sl) * ss(9, 16, h) * ss(-.5, .1, n + .25) * (1 - .45 * ss(2, 4, sl))) * (1 - w.open(x, z, 6)); },
    tree(r, q, h, n) { return h > 60 && r < .3 ? [2, 8 + q * 7] : r < .60 ? [0, 7 + q * 6] : r < .84 ? [1, 7 + q * 4] : [3, 2 + q * 1.5]; },
    groves(w, r, put) { for (let i = 0; i < 420; i++) { const x = r() * T, z = (r() - .5) * T, h = w.at(w.HA, x, z); if (h < 2 || h > 70 || abs(RIVERS.rice.d(x, z)) < 32) continue; const n = r() < .35 ? 7 : 2, k = r() < .6 ? 1 : 0; for (let j = 0; j < n; j++) put(x + (r() - .5) * 24, z + (r() - .5) * 16, k, k ? 8 + r() * 4 : 7 + r() * 5); } /* whatever finds a crack in the towers */ for (let i = 0; i < 260000; i++) { const x = r() * T, z = (r() - .5) * T; if (abs(z) < 230) continue; const h = w.at(w.HA, x, z); if (h > 9 && hypot(w.at(w.HA, x + 4, z) - h, w.at(w.HA, x, z + 4) - h) > 4.6) put(x, z, r() < .62 ? 3 : 0, 3 + r() * 4); } },
    settle(w, add) {
      const R = []; const V = (x, z, a, n, home, seed, len) => { const r = RNG(seed), c = cos(a), s = sin(a), at = (u, v) => [x + u * c - v * s, z + u * s + v * c]; const L = len / 2; for (let i = 0; i < n; i++) { const row = i % 3, u = -L + (floor(i / 3) + .5 + (r() - .5) * .25) * len * 3 / n, v = [-13, 13, i % 2 ? 31 : -31][row] + (r() - .5) * 2; add(H.farm6(i * 7 + seed), ...at(u, v), a + (row === 1 ? PI : 0) + (r() - .5) * .12, undefined, home); } R.push([2.4, at(-L - 60, 0), at(L + 60, 0)]); return [x, z, L + 26, 46, a]; };
      return { roads: R, open: [V(560, 165, .22, 21, true, 3, 190), V(1430, -330, -.5, 9, true, 8, 86), V(-700, -210, .1, 6, false, 5, 60), V(-1500, 420, .7, 6, false, 6, 60), V(150, -930, 1.2, 6, false, 7, 60), V(1850, 900, -.3, 6, false, 9, 60)], shade: [[560, 165, 120, 48, .22, 34, [0, 8], [1, 9], [3, 2.4]], [1430, -330, 62, 40, -.5, 14, [0, 8], [1, 9]]] };
    } },
  // ---------------------------------------------------------------- 7: vineyards, olives, cypress lanes, a town on its hill
  vines: { n: 7, stretches: 16, texts: ['Raising the hills', 'Planting vines', 'Ageing the stone'],
    flora: ['broad', 'olive', 'cypress', 'vine'], spc: [[.078, .092, .032], [.150, .160, .098], [.036, .056, .026], [.110, .140, .036]], grid: [10, 13], start: { z: [-130, 130] },
    height(u, v, x, z, pn, home) {
      const n = pn(u * 3, v * 3, 3, 241); const near = mix(.5, 1, ss(220, 760, abs(z))); let h = 54 + near * (76 * pn(u * 5, v * 5, 5, 242) + 46 * pn(u * 9, v * 9, 9, 243) + 13 * pn(u * 19, v * 19, 19, 244)) + 2 * pn(u * 43, v * 43, 43, 245) + 190 * ss(.12, .62, n + .12 * pn(u * 13, v * 13, 13, 246)) * ss(260, 760, abs(z));
      if (home) { const d = hypot((x - 860) / 1.25, z - 330) + 26 * pn(u * 29, v * 29, 29, 247), a = 1 - ss(88, 330, d), b = 1 - ss(150, 620, d); h = mix(h, 58, b * .8); h = mix(h, 112, a); } return max(h, 6);
    },
    fields: { area: (cz, r) => 9000 + r() * 27000, col: [[.165, .155, .062], [.140, .160, .048], [.130, .155, .045], [.40, .285, .115], [.200, .120, .066], [.190, .130, .074], [.205, .170, .085], [.2, .2, .1]], ht: [.42, .24, .55, .14, 0, .3, .22, .3],
      road: (d, u) => d < 3 ? u < .55 ? 3 : 2 : u < .34 ? 1 : u < .55 ? 2 : 0, type(p, s, r) { const u = r(); return s.slope > .30 || s.hi > 190 ? u < .35 ? 6 : 0 : u < .36 ? 5 : u < .52 ? 6 : u < .67 ? 3 : u < .75 ? 4 : u < .87 ? 1 : 0; } },
    cover(u, v, x, z, h, sl, pn, w) { const n = pn(u * 11, v * 11, 11, 251) + .5 * pn(u * 27, v * 27, 27, 252) + .3 * pn(u * 63, v * 63, 63, 253), p = w.fieldAt(x, z); return max(ss(105, 165, h + 60 * n) * ss(-.45, .05, n), p.type === 0 ? ss(.0, .25, n) * .9 : 0) * (1 - ss(.7, .95, sl)) * (1 - w.open(x, z, 8)); },
    tree(r, q, h) { return r < .8 ? [0, 5 + q * 5] : r < .9 ? [2, 8 + q * 5] : [1, 4 + q * 2]; }, vines: true,
    settle(w, add) {
      const X = 860, Z = 330, at = (a, r) => [X + cos(a) * r * 1.25, Z + sin(a) * r], roads = []; let i = 0; for (const [r, n, o] of [[35, 11, .3], [59, 19, .1], [84, 26, .25]]) for (let k = 0; k < n; k++) { const a = o + k / n * 2 * PI, gap = abs(wrapA(a - 2.5)); if (gap < 9 / r || r === 35 && (k === 2 || k === 3 || k === 7) || (k * 7 + r) % 9 === 4) { i++; continue; } const [x, z] = at(a, r), b = atan2(cos(a), -1.25 * sin(a)); add(H.stone(i++), x, z, b + PI * (i & 1)); }
      add(H.church(0), X - 2, Z - 2, .35); for (const r of [47, 72]) roads.push([2.3, ...Array.from({ length: 33 }, (_, k) => at(k / 32 * 2 * PI, r))]); roads.push([2.8, at(2.5, 20), at(2.5, 80), at(2.56, 108), at(2.75, 150), at(3.0, 200), at(3.05, 260), at(2.95, 330)]); roads.push([10, at(.95, 21), at(1.6, 21)]);
      const F = [[-1250, -330], [-420, 260], [280, -240], [-900, 620], [1500, -420], [100, 860], [-1700, 250], [900, -900], [-300, -900], [1650, 980], [-1300, 1300], [400, 1500], [-600, -1550], [1300, -1600]]; F.forEach(([x, z], k) => { const y = w.spot(x, z, 150, 16); if (y) add(H.casa(k), y[0], y[1], k * 1.7, undefined, false); }); return { roads, yards: [[90, [X - 24, Z], [X + 24, Z]]], open: [[X, Z, 150, 118, 0]], shade: [[X, Z, 122, 96, 0, 46, [2, 10], [0, 6], [1, 4.5]]], lanes: true };
    } },
  // ---------------------------------------------------------------- 8: red earth and very little else
  outback: { n: 8, stretches: 12, texts: ['Flattening the plains', 'Planting eleven trees', 'Letting it dry'],
    flora: ['acacia', 'gum', 'snag', 'tuft'], spc: [[.110, .120, .044], [.120, .135, .070], [.10, .10, .05], [.270, .235, .095]], grid: [12, 15], start: { z: [-130, 130] },
    height(u, v, x, z, pn, home) {
      const f = .9 * pn(u * 31, v * 31, 31, 261) + .3 * pn(u * 83, v * 83, 83, 262), g = pn(u * 17, v * 17, 17, 263); let h = 15 + 9 * pn(u * 3, v * 3, 3, 264) + 5 * pn(u * 7, v * 7, 7, 265) + f; const far = ss(250, 520, abs(z));
      let m = pn(u * 5, v * 5, 5, 266) + .16 * g + .05 * pn(u * 53, v * 53, 53, 268), t = 58 + 16 * pn(u * 4, v * 4, 4, 267); m -= .35 * (1 - far); h += (t * ss(.335, .375, m) + 26 * ss(.20, .335, m) + 30 * ss(.47, .50, m)); // tables with a skirt of scree
      h += 9 * ss(.40, .60, pn(u * 29, v * 29, 29, 269)) * ss(0, .25, g + .1) * ss(120, 200, abs(z)) * (1 + .9 * pn(u * 97, v * 97, 97, 270)); // heaps of boulders
      if (home) for (const [a, b, l, k, q, t2] of [[980, -640, 330, 170, .35, 142], [1390, -540, 120, 95, 0, 74], [1240, 720, 120, 100, 0, 58], [1390, 800, 90, 80, 0, 82], [1330, 640, 60, 55, 0, 36], [-500, 830, 140, 90, .8, 44]]) { const c = cos(q), s = sin(q), X = x - a, Z = z - b, e = max(0, hypot((X * c + Z * s) / l, (Z * c - X * s) / k) + .07 * g + .02 * pn(u * 61, v * 61, 61, 271)); if (e < 1.1) h = max(h, h + t2 * sqrt(max(0, 1 - e ** 3.2)) * (1 + .05 * pn(u * 71, v * 29, 71 * 0 + 71, 272))); }
      const d = abs(RIVERS.dry.d(x, z)) + 5 * g; return h - 3.6 * (1 - ss(12, 32, d));
    },
    cover() { return 0; },
    groves(w, r, put) {
      for (let x = 0; x < T; x += 13) for (const s of [-1, 1]) if (r() < .52) { const [c, k] = RIVERS.dry.at(x), d = s * (30 + r() * 16), l = sqrt(1 + k * k); put(x - k / l * d + r() * 8, c + d / l + r() * 6, r() < .85 ? 1 : 0, 8 + r() * 7); }
      for (let i = 0; i < 2100; i++) { const x = r() * T, z = (r() - .5) * T, n = w.pn(x / T * 6, z / T * 6, 6, 281); if (r() < .22 + n * .9 && abs(w.at(w.H, x + 8, z) - w.at(w.H, x - 8, z)) + abs(w.at(w.H, x, z + 8) - w.at(w.H, x, z - 8)) < 4 && w.at(w.H, x, z) < 55) put(x, z, r() < .93 ? 0 : 2, 4 + r() * 4); } for (let i = 0; i < 9500; i++) { const x = r() * T, z = (r() - .5) * T, n = w.pn(x / T * 9, z / T * 9, 9, 282); if (r() < .30 + n * 1.3) put(x, z, 3, .75 + r() * .7); }
    },
    settle(w, add) { const X = 620, Z = 205; add(H.homestead(0), X, Z, .1); add(H.woolshed(0), X + 74, Z + 34, .16); add(H.shed(2), X - 46, Z + 38, 1.4); add(H.tank(0), X + 18, Z - 19, 0); add(H.tank(1), X + 27, Z - 21, 0); add(H.pump(0), X - 38, Z - 24, .5); add(H.pump(0), -900, -260, 1.1, undefined, false); add(H.tank(1), -893, -254, 0, undefined, false); return { roads: [[3.2, [-2048, 60], [-1300, 88], [-500, 72], [100, 118], [560, 178], [660, 186], [1200, 130], [2048, 60]], [2.4, [600, 181], [612, 192]], [2.4, [690, 183], [700, 226]], [14, [60, -92], [980, -46]], [2.2, [560, 178], [540, -66]]], all: true, strips: [[520, -69, cos(.05), sin(.05), 455, 22]], open: [[X + 10, Z + 8, 80, 60, .1]], shade: [[X, Z + 6, 62, 40, .1, 13, [1, 11], [0, 6]]] }; } },
  // ---------------------------------------------------------------- 9: moor, cliffs, stone walls, a harbour the size of a car park
  moor: { n: 9, stretches: 10, water: { murk: .32, col: [.022, .058, .066], sky: .9, wave: 1.25, foam: 1.3, abs: [.8, .35, .3] }, texts: ['Breaking off the cliffs', 'Stacking the walls', 'Lowering the cloud'], home: true,
    flora: ['thorn', 'gorse', 'fir', 'wall'], spc: [[.082, .096, .036], [.120, .128, .032], [.040, .066, .034], [.20, .195, .18]], grid: [9, 12], start: { z: [-120, 120] },
    height(u, v, x, z, pn, home) {
      const f = pn(u * 13, v * 13, 13, 291) * .22 + pn(u * 31, v * 31, 31, 292) * .10 + pn(u * 71, v * 71, 71, 293) * .035; let n = pn(u * 3, v * 3, 3, 294) + .45 * pn(u * 6, v * 6, 6, 295) + .02, cl = ss(-.18, .28, pn(u * 5, v * 5, 5, 296)), low = 0;
      if (home) { const G = (a, b, r, k) => k * Math.exp(-((x - a) ** 2 + (z - b) ** 2) / r / r); n = n * .35 + .30 * Math.tanh((330 - z - 240 * sin(x / 520 + .6)) / 480) + G(820, 260, 230, -.52) + G(560, 420, 170, .42) + G(1130, 470, 190, .46) + G(-420, 330, 260, -.30) + G(1650, 80, 260, -.35); cl = mix(cl, .06, Math.exp(-((x - 800) ** 2 + (z - 60) ** 2) / 300 ** 2)); cl = mix(cl, .95, Math.exp(-((x - 200) ** 2 + (z - 300) ** 2) / 380 ** 2)); }
      if (home) low = Math.exp(-((x - 820) ** 2 + (z + 20) ** 2) / 210 ** 2); n += f * (1 - .6 * low); const top = mix(5 + 52 * cl, 3, low), lie = n * 105 + 9 * pn(u * 9, v * 9, 9, 297) + 230 * ss(.38, .9, n + .15 * pn(u * 8, v * 8, 8, 298)) * (.75 + .5 * (1 - abs(pn(u * 11, v * 11, 11, 299)) * 2)); let h = n > 0 ? mix(-2, top, ss(0, .012 + .03 * (1 - cl), n)) + max(0, lie) * ss(0, .16, n) * (home ? mix(.34, 1, ss(150, 700, abs(z + 60))) * (1 - .78 * low) : .8) + .8 * pn(u * 53, v * 53, 53, 300) : -2 - 26 * ss(0, .16, -n);
      { const s = stacks(x, z, 34, 41, (X, Z, r) => r(3) < .09 ? [11 + 12 * r(4), q => (24 + 22 * r(5)) * (1 - ss(.7, 1.05, q)) - 8] : null); if (n < -.012 && n > -.16 && s > 0) h = max(h, s); } return h;
    },
    fields: { area: (cz, r) => 9000 + r() * 17000, col: [[.130, .115, .052], [.115, .160, .045], [.135, .170, .055], [.165, .175, .070], [.11, .08, .05], [.1, .15, .04], [.1, .15, .04], [.1, .1, .05]], ht: [.42, .16, .3, .22, 0, .2, .2, .2],
      road: (d, u) => d < 3 ? 2 : 1, type(p, s, r) { const u = r(); return s.slope > .24 || s.hi > 92 || s.lo < 3 || s.n < -.10 ? 0 : u < .5 ? 1 : u < .72 ? 2 : u < .93 ? 3 : 0; } },
    cover(u, v, x, z, h, sl, pn, w) { const p = w.fieldAt(x, z); return p.wood ? .95 * ss(4, 9, h) * (1 - ss(.4, .6, sl)) : 0; },
    tree(r, q) { return [2, 7 + q * 6]; }, walls: true,
    groves(w, r, put) { for (let i = 0; i < 2600; i++) { const x = r() * T, z = (r() - .5) * T, n = w.pn(x / T * 15, z / T * 15, 15, 311); if (n > .08 && r() < n * 2) put(x, z, 1, 1 + r() * .8); } },
    settle(w, add) {
      const at = (x, z) => w.at(w.H, x, z), roads = [], shore = (x, z0) => { for (let z = z0; z < z0 + 420; z += 3) if (at(x, z) < .6) return z; return null; }; let i = 0, P = []; // houses along the head of the bay
      for (let x = 690; x <= 960; x += 21) { const z = shore(x, -150); if (z === null) continue; P.push([x, z - 17]); } P = P.map((p, k) => [p[0], P.slice(max(0, k - 2), k + 3).reduce((a, q) => a + q[1], 0) / P.slice(max(0, k - 2), k + 3).length]); P.forEach(([x, z], k) => { const q = P[min(P.length - 1, k + 1)], o = P[max(0, k - 1)], a = atan2(q[1] - o[1], q[0] - o[0]), s = sin(a), c = cos(a); add(H.harbour(i++), x + s * 13, z - c * 13, a); if (k % 2) add(H.harbour(i++), x + s * 36, z - c * 36, a + .06); }); if (P.length > 2) { roads.push([2.8, ...P]); const [x, z] = P[P.length >> 1]; roads.push([2.4, [x, z], [x + 10, z - 70], [x - 40, z - 180], [x - 160, z - 330]]); }
      for (const [x, L] of [[770, 42], [880, 34]]) { const z = shore(x, -150); if (z === null) continue; add(H.pier(L), x, z + L / 2 - 4, PI / 2, .1); [[7, .3, 0], [-7, .55, 1], [7, .75, 2]].forEach(([d, u, k]) => add(H.boat(k + 6), x + d, z + L * u, PI / 2 + .08 * k, 0)); }
      let best = null; for (let x = -260; x < 440; x += 12) { const z = at(x, -130) > 3 ? shore(x, -130) : null; if (z !== null && (!best || z > best[1])) best = [x, z - 24]; } if (best) add(H.light(0), ...best, 0); [[-1300, -420], [-700, -250], [-150, -200], [300, -420], [1300, -330], [600, -700], [-1000, -900], [1450, 250]].forEach(([x, z], k) => { const y = w.spot(x, z, 130, 13, true); if (y) { add(H.croft(k), y[0], y[1], k * 1.3); roads.push([1.8, [y[0] + 14, y[1] + 9], [y[0] + 60, y[1] + 40]]); } }); return { roads, yards: P.length > 2 ? [[17, ...P]] : [], sheep: true };
    } }
};
const wrapA = a => atan2(sin(a), cos(a));
export const NAMES = [
  { id: 'jungle', name: 'Green Basin', blurb: 'Jungle to the horizon, one brown river, nowhere to park.' },
  { id: 'isles', name: 'Palm Islands', blurb: 'A lagoon, a fishing village and a very short grass strip.' },
  { id: 'terraces', name: 'Rice terraces', blurb: 'Every field is flat. None of them for long.' },
  { id: 'vines', name: 'Vineyard hills', blurb: 'Old stone, olive groves, and a town in the way.' },
  { id: 'outback', name: 'Red plains', blurb: 'Nothing for miles. You will find something to hit.' },
  { id: 'moor', name: 'Cold coast', blurb: 'Sheep, stone walls, low cloud, high cliffs.' }];
