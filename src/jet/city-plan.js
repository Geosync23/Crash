// Downtown, as plain data: streets, plots, building specs, trees, lamps, parked cars. No graphics, no three.js, so tests and
// physics can use it too.
//
//   const C = plan();   C.x, C.z, C.elev                       centre of town; u = x - C.x, v = z - C.z
//   C.specs = [{ id, name, x, z, heading, base, w, d, floors, storey, bays: [nx, nz], style, seed, roof, sign, shop }]
//       x, z      centre of the footprint; w runs along `heading` (radians, 0 = +x), d across it; base = height of the pavement
//       storey    floor to floor in metres; the ground floor is `ground` metres high (shops and lobbies are taller)
//       bays      structural bays along w and along d, 5 to 7 m each: columns stand at the corners of the bays
//       style     'glass' curtain-wall office | 'brick' walk-up | 'stone' older masonry front | 'concrete' flats with balconies | 'shop' low and wide | 'carpark' open decks
//       roof      'units' plant | 'tank' water tank | 'garden' | 'sign' roof letters using `sign` | 'plain'
//       shop      name over the ground floor, or null.   side: street front, 'n' | 's' (which long side has the entrance)
//   C.road(x, z)  metres to the edge of the carriageway, negative on it      C.paved(x, z)  the same for anything paved
//   C.streets     [{ u0, v0, u1, v1, w }] centre lines, carriageway width     C.loops  closed traffic circuits, block on the right
const T = 4096, { min, max, abs, hypot, floor } = Math, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, wrap = d => d - T * Math.round(d / T);
export const RNG = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const CMAP = { u0: -512, v0: -320, nx: 1024, nz: 640, cell: 1, r: 8 };
// centre lines: [position, corridor width, pavement width each side]
export const US = [[-228, 20, 4], [-118, 20, 4], [0, 26, 5], [112, 20, 4], [228, 20, 4]], VS = [[-140, 20, 4], [-52, 20, 4], [44, 34, 6], [140, 20, 4]];
const edge = (A, i, s) => A[i][0] + s * A[i][1] / 2;
export const BLOCKS = []; for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) BLOCKS.push({ i, j, u0: edge(US, i, 1), u1: edge(US, i + 1, -1), v0: edge(VS, j, 1), v1: edge(VS, j + 1, -1), use: i === 0 && j === 1 ? 'park' : i === 2 && j === 1 ? 'square' : 'plots' });
// plot: block column, row, west edge from the block's west side, which side it fronts, w, d, floors, style, name, extras
const PLOTS = [
  [0, 0, 1, 's', 36, 36, 6, 'brick', 'The Deductible Arms', { shop: 'EXCESS BAGELS', roof: 'tank' }], [0, 0, 47, 'n', 42, 30, 9, 'concrete', 'Premium Heights', { roof: 'units' }],
  [1, 0, 1, 's', 42, 42, 12, 'glass', 'Actuary House', { shop: 'PROBABLY COFFEE', roof: 'units' }], [1, 0, 52, 's', 42, 36, 7, 'stone', 'The Old Clause', { shop: 'SECOND OPINION BOOKS', roof: 'plain' }],
  [2, 0, 1, 's', 36, 36, 8, 'brick', 'Subsidence Lofts', { shop: 'STRUCTURAL PIZZA', roof: 'tank' }], [2, 0, 46, 's', 36, 42, 14, 'stone', 'Force Majeure Building', { shop: 'ACT OF CLOD FLORIST', roof: 'sign', sign: 'FORCE MAJEURE' }],
  [3, 0, 1, 's', 42, 36, 5, 'carpark', 'Park at Own Risk', { roof: 'plain', sign: 'PARK AT OWN RISK' }], [3, 0, 53, 'n', 36, 36, 6, 'brick', 'Small Print Works', { shop: 'READ IT & WEEP', roof: 'tank' }],
  [1, 1, 1, 's', 42, 36, 10, 'stone', 'Hotel Contingency', { shop: 'HOTEL CONTINGENCY', roof: 'sign', sign: 'HOTEL CONTINGENCY' }], [1, 1, 51, 's', 42, 42, 16, 'glass', 'Liability Tower', { shop: 'NO WIN NO FLEECE', roof: 'units' }],
  [3, 1, 1, 's', 42, 36, 11, 'concrete', 'Act of God Apartments', { roof: 'garden' }], [3, 1, 51, 's', 42, 48, 4, 'shop', 'Wear & Tear', { shop: 'WEAR & TEAR DEPARTMENT STORE', roof: 'units' }],
  [0, 2, 1, 'n', 36, 36, 5, 'brick', 'The Loss Adjuster', { shop: 'THE LOSS ADJUSTER  PUB', roof: 'plain' }], [0, 2, 46, 'n', 42, 36, 8, 'stone', 'Indemnity Chambers', { shop: 'CLAIMS & CROISSANTS', roof: 'units' }],
  [1, 2, 1, 'n', 42, 36, 7, 'concrete', 'Nominal Court', { shop: 'PAY LATER PHARMACY', roof: 'garden' }], [1, 2, 52, 'n', 36, 42, 10, 'glass', 'Underwriters Point', { shop: 'THIRD PARTY SUPPLIES', roof: 'units' }],
  [2, 2, 1, 'n', 36, 36, 9, 'brick', 'Rising Damp Mansions', { shop: 'LEAKY TAP ROOM', roof: 'tank' }], [2, 2, 47, 'n', 36, 42, 12, 'glass', 'Total Loss Tower', { shop: 'TOTAL LOSS AIR  TICKETS', roof: 'sign', sign: 'TOTAL LOSS' }],
  [3, 2, 1, 'n', 48, 36, 3, 'shop', 'Fair Value', { shop: 'FAIR VALUE SUPERMARKET', roof: 'units' }], [3, 2, 58, 's', 36, 36, 6, 'brick', 'Pending House', { shop: 'PENDING DRY CLEANERS', roof: 'tank' }]];
const STOREY = { glass: 3.9, stone: 3.6, brick: 3.3, concrete: 3.0, shop: 4.5, carpark: 3.0 };

export function plan({ x = 450, z = 40, elev = 4 } = {}) {
  const C = { x, z, elev, blocks: BLOCKS, half: [238, 150] }, r = RNG(606);
  C.specs = PLOTS.map(([i, j, off, side, w, d, floors, style, name, o], n) => { const b = BLOCKS[j * 4 + i], u = b.u0 + off + w / 2, v = side === 's' ? b.v1 - 1 - d / 2 : b.v0 + 1 + d / 2, ground = style === 'carpark' ? 3 : style === 'shop' ? 4.8 : 4.6; return { id: 'b' + n, name, x: x + u, z: z + v, heading: 0, base: elev, w, d, floors, storey: STOREY[style], ground, bays: [Math.round(w / 6), Math.round(d / 6)], style, side, seed: 101 + n * 37, roof: 'plain', shop: null, sign: null, ...o, height: ground + (floors - 1) * STOREY[style] }; });
  C.streets = [...US.map(([u, w, s]) => ({ u0: u, v0: -225, u1: u, v1: 300, w: w - 2 * s, core: true })), ...VS.map(([v, w, s]) => ({ u0: -420, v0: v, u1: 420, v1: v, w: w - 2 * s, core: true })), ...[-330, -420, 330, 420].map(u => ({ u0: u, v0: -225, u1: u, v1: 300, w: 8 })), ...[-225, 220, 300].map(v => ({ u0: -420, v0: v, u1: 420, v1: v, w: 8 }))];
  // distance field of the streets; pavements only downtown
  const { u0, v0, nx, nz, cell, r: R } = CMAP, seg = (u, v, s) => { const p = s.u1 - s.u0, q = s.v1 - s.v0, t = clamp(((u - s.u0) * p + (v - s.v0) * q) / (p * p + q * q)); return hypot(u - s.u0 - p * t, v - s.v0 - q * t); }, rect = (u, v, a, b, p, q) => { const i = abs(u - a) - p, j = abs(v - b) - q; return hypot(max(i, 0), max(j, 0)) + min(max(i, j), 0); }, smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * .25; };
  // lamps: both sides of every downtown street, staggered; a few in the park and the square
  C.lamps = []; const lamp = (u, v, a) => C.lamps.push({ x: x + u, z: z + v, a }); for (const [u, w, s] of US) for (let v = -132, k = 0; v < 140; v += 15, k++) if (VS.every(q => abs(v - q[0]) > q[1] / 2 - 1)) { const m = k & 1 ? 1 : -1; lamp(u + m * (w / 2 - s + .7), v, m > 0 ? Math.PI : 0); } for (const [v, w, s] of VS) for (let u = -214, k = 0; u < 226; u += 15, k++) if (US.every(q => abs(u - q[0]) > q[1] / 2 - 1)) { const m = k & 1 ? 1 : -1; lamp(u, v + m * (w / 2 - s + .7), -m * Math.PI / 2); }
  for (const [u, v] of [[-195, -22], [-173, 4], [-150, -24], [36, -26], [78, -26], [36, 12], [78, 12]]) lamp(u, v, 0);
  const G = [0, 1, 2].map(k => new Float32Array(nx * nz).fill(k === 2 ? 0 : 99)); for (let j = 0, o = 0; j < nz; j++) for (let i = 0; i < nx; i++, o++) { const u = u0 + (i + .5) * cell, v = v0 + (j + .5) * cell; let d = 99; for (const s of C.streets) { if (s.u0 === s.u1 ? abs(u - s.u0) > 30 : abs(v - s.v0) > 30) continue; d = smin(d, seg(u, v, s) - s.w / 2, 7); } G[0][o] = d; let p = rect(u, v, 0, 0, C.half[0] - 0, C.half[1]); const b = BLOCKS[4]; p = max(p, -rect(u, v, (b.u0 + b.u1) / 2, (b.v0 + b.v1) / 2, (b.u1 - b.u0) / 2 - 2.5, (b.v1 - b.v0) / 2 - 2.5)); // the park is not paved, except its paths
    if (p > -3) for (const [a, c, e, f] of [[-216, -40, -130, 25], [-216, 25, -130, -40]]) p = min(p, seg(u, v, { u0: a, v0: c, u1: e, v1: f }) - 1.6); p = min(p, max(abs(hypot(u + 173, v + 7.5) - 11) - 1.6, -9)); G[1][o] = min(p, d); }
  for (const l of C.lamps) { const a = l.x - x, b = l.z - z; for (let j = max(0, floor(b - v0 - 16)); j < min(nz, b - v0 + 16); j++) for (let i = max(0, floor(a - u0 - 16)); i < min(nx, a - u0 + 16); i++) { const e = hypot(u0 + i + .5 - a - Math.cos(l.a) * 1.6, v0 + j + .5 - b - Math.sin(l.a) * 1.6); G[2][j * nx + i] += max(0, 1 - e / 15) ** 2.4; } }
  const M = C.map = new Uint8Array(nx * nz * 4); for (let o = 0; o < nx * nz; o++) { M[o * 4] = clamp(G[0][o] / (2 * R) + .5) * 255 + .5; M[o * 4 + 1] = clamp(G[1][o] / (2 * R) + .5) * 255 + .5; M[o * 4 + 2] = clamp(G[2][o] * .8) * 255; M[o * 4 + 3] = 255; }
  const look = k => (X, Z) => { const a = wrap(X - x) - u0 - .5, b = wrap(Z - z) - v0 - .5; if (!(a >= 0 && b >= 0 && a < nx - 1 && b < nz - 1)) return 99; const i = a | 0, j = b | 0, p = a - i, q = b - j, o = (j * nx + i) * 4 + k, w = nx * 4; return (((M[o] * (1 - p) + M[o + 4] * p) * (1 - q) + (M[o + w] * (1 - p) + M[o + w + 4] * p) * q) / 255 - .5) * 2 * R; }; C.road = look(0); C.paved = look(1);
  // metres outside the levelled ground
  C.away = (X, Z) => rect(wrap(X - x), wrap(Z - z), 0, 0, 500, 310);
  // cars circulate round each block, always turning right, so the circuits never cross
  C.loops = BLOCKS.map(b => ({ u0: b.u0 - 4 - 1.9 - .4, u1: b.u1 + 4 + 1.9 + .4, v0: b.v0 - (b.j === 2 ? 6 : 4) - 2.3, v1: b.v1 + (b.j === 1 ? 6 : 4) + 2.3 }));
  C.loops.forEach((l, k) => { const b = BLOCKS[k]; if (b.i === 2) l.u0 -= 1; if (b.i === 1) l.u1 += 1; l.n = 3 + (k * 7 % 3); });
  // parked cars: along the avenue and the side streets, and in the yards behind the buildings
  const free = (u, v, e) => C.specs.every(s => abs(u + x - s.x) > s.w / 2 + e || abs(v + z - s.z) > s.d / 2 + e); C.parked = []; const park = (u, v, a, t) => C.parked.push({ x: x + u, z: z + v, a, c: floor(r() * 8), t: t || (r() < .12 ? 1 : 0) });
  for (const m of [-1, 1]) for (let u = -210; u < 214; u += 6.2) if (US.every(q => abs(u - q[0]) > q[1] / 2 + 6) && r() < .6) park(u, 44 + m * 5.6 + (m > 0 ? .2 : -.2), m > 0 ? 0 : Math.PI);
  for (const b of BLOCKS) if (b.use === 'plots') for (let u = b.u0 + 6; u < b.u1 - 5; u += 3) for (const v of b.j === 0 ? [b.v0 + 8, b.v0 + 22] : b.j === 2 ? [b.v1 - 8, b.v1 - 22] : [b.v0 + 8]) if (free(u, v, 4.5) && r() < .5) park(u, v, Math.PI / 2 * (r() < .5 ? 1 : -1));
  // trees: [x, z, height, kind] kind 0 broad, 1 slim
  C.trees = []; const tree = (u, v, h, k) => { if (C.lamps.some(l => hypot(l.x - x - u, l.z - z - v) < 2.5)) return; C.trees.push([x + u, z + v, h, k]); }; for (let u = -205; u < 214; u += 13) if (US.every(q => abs(u - q[0]) > q[1] / 2 + 3)) for (const m of [-1, 1]) tree(u, 44 + m * 13.4, 6.5 + r() * 2, 1); for (let k = 0; k < 90 && C.trees.length < 90; k++) { const u = -214 + r() * 82, v = -38 + r() * 60; if (C.paved(x + u, z + v) > 2.2 && C.trees.every(t => hypot(t[0] - x - u, t[1] - z - v) > 6)) tree(u, v, 8 + r() * 6, r() < .7 ? 0 : 1); } for (const v of [-30, -20, 4, 14]) for (const u of [21, 94]) tree(u, v, 6.5 + r(), 1);
  // suburbs: a house, a drive and a tree or two on every plot along the outer roads
  C.houses = []; for (const s of C.streets) { const ew = s.v0 === s.v1, a = ew ? s.u0 : s.v0, b = ew ? s.u1 : s.v1; for (let q = a + 14; q < b - 10; q += 21) for (const m of [-1, 1]) { const o = s.w / 2 + 11 + r() * 3, u = ew ? q + r() * 4 : s.u0 + m * o, v = ew ? s.v0 + m * o : q + r() * 4; if (rect(u, v, 0, 0, C.half[0] + 14, C.half[1] + 14) < 0 || abs(u) > 480 || abs(v) > 312 || C.road(x + u, z + v) < 7.5 || C.houses.some(h => hypot(h.x - x - u, h.z - z - v) < 17) || r() < .12) continue; C.houses.push({ x: x + u, z: z + v, a: ew ? (m > 0 ? -Math.PI / 2 : Math.PI / 2) : m > 0 ? Math.PI : 0, k: floor(r() * 5) }); if (r() < .8) { const e = r() * 6.28, U = u + Math.cos(e) * 10, W = v + Math.sin(e) * 10; if (C.road(x + U, z + W) > 2) C.trees.push([x + U, z + W, 6 + r() * 6, r() < .6 ? 0 : 1]); } } }
  // the elevated shuttle over the middle street
  C.rail = { x, z0: z - 152, z1: z + 152, y: elev + 6.4, stop: [z - 140, z - 8, z + 132] };
  C.skyline = []; for (let k = 0; k < 24; k++) { const a = k * 1.13, h = 55 + r() * 60 + 70 * Math.exp(-(((k - 12) / 6) ** 2)); C.skyline.push({ x: x - 120 + (k % 8) * 74 + r() * 30, z: z + 640 + floor(k / 8) * 80 + r() * 34, w: 26 + r() * 20, d: 24 + r() * 18, h, s: floor(r() * 3), seed: k, a: 0 * a }); } return C;
}
