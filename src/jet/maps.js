// The places. Each entry: how the land is shaped, what grows on it, what it is made of, and its light.
// The land repeats every 4096 m in x and z. An airfield (`air`), a town or the ocean's big island stand only in the tile round
// the origin: world.js keeps a second copy of the land without them for everywhere else, and calls height() with air = null for it.
import { layout } from './airport.js';
import { plan } from './city-plan.js';
import { LANDS, LIGHT, NAMES } from './lands.js';
const T = 4096, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); }, wrap = d => d - T * Math.round(d / T);
export const MAPS = [
  { id: 'valley', name: 'Farm valley', blurb: 'Soft soil, hedges, witnesses.' },
  { id: 'airport', name: 'Total Loss International', blurb: 'Three runways, one of them always in use twice.' },
  { id: 'alps', name: 'High Alps', blurb: 'Deep snow, hard rock, thin excuses.' },
  { id: 'ocean', name: 'Open ocean', blurb: 'Water is only soft at low speed.' },
  { id: 'city', name: 'Downtown', blurb: 'Twenty buildings, all of them insured. For now.' }, ...NAMES];
const D = Math.PI / 180, dir = (el, az) => [Math.cos(el * D) * Math.cos(az * D), Math.sin(el * D), Math.cos(el * D) * Math.sin(az * D)];
// sky palette: zenith, middle and horizon, each away from the sun then towards it, and the glow round the sun
export const LOOK = {
  valley: { sun: dir(16.5, 57), sunC: [1, .74, .46], power: 6.4, land: 2.55, sky: [.30, .385, .55], bounce: [.16, .13, .07], fog: [.60, .50, .42], haze: [1 / 7000, 1 / 750, 6000, 7900], pal: [[.040, .115, .33], [.065, .15, .35], [.105, .23, .48], [.30, .34, .42], [.36, .39, .47], [1.10, .73, .40], [1, .62, .30]],
    cloud: [[1.08, .755, .44], [.20, .235, .33], [.30, .40, .62], [.13, .095, .065], [.80, .68, .56]], clear: 0, off: [55433, 8395], disc: [1, .74, .46], core: [1, .86, .66], wisp: [1, .77, .52], low: [255, 26], under: [.20, .17, .085], dirt: [.135, .083, .048], vol: [[3.6, 2.7, 1.75], [.62, .72, .92]] },
  alps: { sun: dir(35, 118), sunC: [1, .925, .81], power: 5.4, land: 1.02, sky: [.27, .385, .62], bounce: [.20, .24, .31], fog: [.62, .70, .82], haze: [1 / 9500, 1 / 420, 6200, 7900], pal: [[.022, .085, .30], [.034, .11, .34], [.085, .22, .50], [.14, .29, .55], [.38, .53, .74], [.66, .76, .88], [.75, .68, .56]],
    cloud: [[1.10, 1.02, .90], [.28, .34, .45], [.36, .48, .72], [.17, .18, .21], [.92, .95, 1]], clear: .055, off: [21400, 61200], disc: [1, .93, .82], core: [1, .97, .92], wisp: [1, .97, .92], low: [240, 20], under: [.42, .47, .55], dirt: [.150, .125, .100], vol: [[3.5, 3.2, 2.8], [.70, .86, 1.15]] },
  ocean: { sun: dir(34, 62), sunC: [1, .93, .80], power: 6.2, land: 2.45, sky: [.33, .46, .64], bounce: [.16, .17, .14], fog: [.66, .78, .86], haze: [1 / 13000, 1 / 600, 6400, 7900], pal: [[.018, .095, .34], [.028, .12, .38], [.070, .25, .56], [.13, .33, .60], [.34, .56, .76], [.70, .80, .84], [.85, .74, .56]],
    cloud: [[1.25, 1.14, .98], [.27, .34, .44], [.36, .50, .74], [.12, .16, .19], [.95, .97, 1]], clear: .02, off: [90210, 33100], disc: [1, .93, .80], core: [1, .97, .90], wisp: [1, .97, .92], low: [560, 12], under: [.02, .085, .12], dirt: [.40, .315, .200], vol: [[3.8, 3.4, 2.9], [.74, .90, 1.1]] },
};
LOOK.airport = LOOK.valley; LOOK.city = { sun: dir(12.5, 152), sunC: [1, .62, .38], power: 5.6, land: 2.45, sky: [.29, .31, .48], bounce: [.17, .12, .10], fog: [.52, .42, .48], haze: [1 / 6500, 1 / 420, 6000, 7900], pal: [[.045, .070, .25], [.075, .10, .27], [.17, .17, .39], [.42, .29, .38], [.56, .39, .49], [1.20, .62, .33], [1, .50, .24]],
  cloud: [[1.15, .62, .38], [.20, .20, .33], [.28, .30, .54], [.17, .10, .09], [.95, .56, .50]], clear: .03, off: [140300, 77100], disc: [1, .60, .34], core: [1, .80, .56], wisp: [1, .62, .46], low: [300, 18], under: [.12, .11, .12], dirt: [.135, .083, .048], vol: [[3.4, 2.2, 1.4], [.60, .62, .86]] };
LOOK.street = LOOK.city; Object.assign(LOOK, LIGHT);
const lane = (x, z) => ss(245, 290, Math.abs(wrap(z))), ISLETS = [[1500, 640, 120, 7], [1660, 760, 70, 5], [-1450, 820, 150, 14], [-700, 1250, 90, 6], [650, 1420, 200, 30], [2000, -900, 110, 9], [1870, 330, 46, 3]];
export const DEF = {
  city: { n: 3, town: () => plan({}), air: () => layout({ id: 'city', x: 0, z: -560, elev: 5, keep: lane }) },
  valley: { n: 0 },
  street: { n: 3, town: () => plan({ x: 0, z: -44, elev: 0 }), air: () => layout({ id: 'city', x: -450, z: -644, elev: 1, keep: lane }) }, /* the same town for the cars, with its main crossing at the origin; not on the flying menu */
  airport: { n: 0, air: () => layout({ id: 'airport', x: 0, z: -560, elev: 5, keep: lane }) },
  alps: { n: 1, air: () => layout({ id: 'alps', x: 0, z: -560, elev: 6, keep: lane }), erode: 130000,
    // one great wall north of the field, lower ranges to the south, both part of the same massif because the tile wraps
    height(u, v, x, z, pn) {
      const m = z > -900 ? z : z + T, w = 150 * pn(u * 4, v * 4, 4, 11) + 60 * pn(u * 11, v * 11, 11, 5), r = 2150 + 170 * pn(u * 3, 0, 3, 8), a = clamp((m - 400 + w) / (r - 400)), b = clamp((2960 - m + w * .7) / (2960 - r)), e = Math.min(1, m < r ? a * a * (1.55 - .55 * a) : Math.pow(b, 1.12)), f = 5 * pn(u * 6, v * 6, 6, 1) + 1.6 * pn(u * 17, v * 17, 17, 2) + .3 * pn(u * 40, v * 40, 40, 3); if (e <= 0) return f;
      const du = u + .04 * pn(u * 5, v * 5, 5, 61), dv = v + .04 * pn(u * 5, v * 5, 5, 77); let A = 1, q = 5, g = 1, s = 0; for (let o = 0; o < 6; o++) { let k = 1 - Math.abs(pn(du * q, dv * q, q, 50 + o)) * 1.8; k = Math.max(k, 0) ** 2 * g; s += k * A; g = clamp(k * 1.7); A *= .5; q = q * 2 + (o & 1); if (q > 200) break; }
      const top = 560 + 520 * pn(u * 7, .3, 7, 33) + 380 * pn(u * 13, .7, 13, 34); return f + e * Math.max(260, top) + Math.sqrt(e) * (s * 760 - 330) * ss(0, .16, e);
    },
    forest(u, v, x, z, h, sl, pn) { const n = pn(u * 11, v * 11, 11, 31) + .5 * pn(u * 27, v * 27, 27, 32); return ss(-.25, .12, n) * ss(9, 24, h + 14 * n) * (1 - ss(330, 520, h + 160 * n)) * (1 - ss(.72, 1.0, sl)); }, tree: () => 2 },
  ocean: { n: 2, sea: true, air: () => layout({ id: 'ocean', x: 0, z: -560, elev: 5 }),
    height(u, v, x, z, pn, air) {
      const d0 = air ? air.away(x, z) : 1e4, k = ss(0, 70, d0), n1 = pn(u * 9, v * 9, 9, 21), n2 = pn(u * 23, v * 23, 23, 22), n3 = pn(u * 61, v * 61, 61, 23), d = d0 + k * (95 * n1 + 45 * n2 + 10 * n3); let h = 5 + k * (n2 * 1.6 + n3 * .8) + (d < 105 ? -5.3 * ss(34, 118, d) : -5.05 - 2.6 * ss(95, 260, d) - 40 * ss(200, 430, d));
      const c = Math.hypot(wrap(x + 430) * .86, wrap(z + 1590)) + 110 * pn(u * 13, v * 13, 13, 41) + 60 * n2, p = ss(560, 0, c); if (air && c < 720) { const g = 1 - Math.abs(pn(u * 21, v * 21, 21, 51)) * 2; h = Math.max(h, -8 + 13 * ss(700, 500, c) + 250 * p * p * (.72 + .28 * g) + 14 * n3 * p - 70 * ss(95, 20, c)); } // the old volcano
      for (const [a, b, r, t] of ISLETS) { const e = Math.hypot(wrap(x - a), wrap(z - b)) + 40 * n2 + 14 * n3; if (e < r * 2.4) h = Math.max(h, t - (t + 5) * ss(r * .35, r, e) - 34 * ss(r, r * 2.4, e)); } return h;
    },
    forest(u, v, x, z, h, sl, pn, air) { const n = pn(u * 21, v * 21, 21, 31) + .5 * pn(u * 47, v * 47, 47, 32); return ss(2.4, 4, h) * ss(-.30, .02, n + ss(12, 40, h) * .5) * (1 - ss(.9, 1.3, sl)) * (air ? ss(10, 26, air.away(x, z)) : 1); }, tree: (r, h) => h < 11 ? 1 : r < .55 ? 0 : 1 },
};
Object.assign(DEF, LANDS);
// Running water, a drop at a time: carves gullies and spreads fans at the foot of the walls
export async function erode(H, N, cell, drops, rnd, breathe, prog) {
  const M = N - 1, G = [0, 0, 0], g = (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = (j & M) * N, b = (j + 1 & M) * N, c = i & M, d = i + 1 & M, A = H[a + c], B = H[a + d], C = H[b + c], E = H[b + d]; G[0] = (B - A) * (1 - v) + (E - C) * v; G[1] = (C - A) * (1 - u) + (E - B) * u; G[2] = A * (1 - u) * (1 - v) + B * u * (1 - v) + C * (1 - u) * v + E * u * v; return G; }, add = (x, z, q) => { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = (j & M) * N, b = (j + 1 & M) * N, c = i & M, d = i + 1 & M; H[a + c] += q * (1 - u) * (1 - v); H[a + d] += q * u * (1 - v); H[b + c] += q * (1 - u) * v; H[b + d] += q * u * v; };
  for (let n = 0; n < drops; n++) {
    let x = rnd() * N, z = rnd() * N, dx = 0, dz = 0, sp = 1, w = 1, s = 0, [gx, gz, h] = g(x, z); if (h < 25) continue;
    for (let k = 0; k < 48; k++) { dx = dx * .25 - gx * .75; dz = dz * .25 - gz * .75; const l = Math.hypot(dx, dz); if (l < 1e-3) break; dx /= l; dz /= l; const X = x + dx, Z = z + dz; g(X, Z); const dh = G[2] - h, cap = Math.max(-dh / cell, .02) * sp * w * 5.5; if (dh > 0 || s > cap) { const q = dh > 0 ? Math.min(dh, s) : (s - cap) * .22; s -= q; add(x, z, q); } else { const q = Math.min((cap - s) * .30, -dh * .8); s += q; add(x, z, -q); } sp = Math.min(7, Math.sqrt(Math.max(.01, sp * sp - dh * .35))); w *= .97; x = X; z = Z; gx = G[0]; gz = G[1]; h = G[2]; if (h < 4) break; }
    if (!(n & 1023)) { await breathe(); if (prog && !(n & 8191)) prog(n / drops); }
  }
}
