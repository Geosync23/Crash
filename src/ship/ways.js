// The ways through the ship: hatches with ladders, doors in the bulkheads, archways, and windows once the sea has reached them.
// No rendering. The plating cuts its openings at the same places (ship-skin.js), fittings.js puts a ladder under each hatch.
//
//   LINKS         { a, b, ax: 'x'|'y', c: [x, y, z], h: [hx, hy, hz], door?: ['doors'|'fire', index] }   a, b: room ids; b lies further along the axis
//   window_(r, x) nearest window of a deckhouse room: { x, y0, y1, z } or null
//   new Ways(sim, rooms).update()   finds, from every room, the next way out that is open now: .next[id] = link | { win: true } | null, .far[id] = steps
import { BHX, Y, half } from './ship.js';
const { abs, floor, max, min } = Math;
export const HATCH = [[-28.7, -.55, 'steer', 't0'], [-21.7, .55, 'stores', 't0'], [-12.5, -.55, 'engine', 't1'], [-3.75, .55, 'laundry', 't1'], [3.25, -.55, 'crew', 't2'], [11.25, .55, 'hold', 't2'], [18.5, -.55, 'fwd', 't3']]; // main deck, y = Y.main
export const SCUTTLE = [[-21.6, 0, 't0', 'aft'], [-4.2, 0, 't1', 'bar'], [.6, 0, 't2', 'hall'], [17.2, 0, 't3', 'fore']]; // weather deck, y = Y.deck
export const HX = .6, HZ = .45, LOWDOOR = k => k & 1 ? .8 : -.8;
export const LINKS = [
  ...HATCH.map(([x, z, a, b]) => ({ a, b, ax: 'y', c: [x, Y.main, z], h: [HX, 0, HZ] })), ...SCUTTLE.map(([x, z, a, b]) => ({ a, b, ax: 'y', c: [x, Y.deck + (x > 13 ? .12 : 0), z], h: [HX, 0, HZ] })),
  ...[['t0', 't1', -19], ['t1', 't2', -1.5], ['t2', 't3', 14.5]].map(([a, b, x], i) => ({ a, b, ax: 'x', c: [x, 6.95, 0], h: [0, 1, .46], door: ['fire', i] })),
  ...[['engine', 'gen'], ['gen', 'pantry'], ['pantry', 'hold'], ['hold', 'fstore']].map(([a, b], i) => ({ a, b, ax: 'x', c: [BHX[i + 2], 2.25, LOWDOOR(i + 2)], h: [0, .98, .46], door: ['doors', i + 1] })),
  ...[['suites', 'bar', -8], ['bar', 'hall', -1.5], ['hall', 'saloon', 2.25]].map(([a, b, x]) => ({ a, b, ax: 'x', c: [x, 9.6, 0], h: [0, 1.2, 1.9] }))];
const PANES = { low: [-20.3, 15.3, 17, 9.12, 10.46, 6], up: [-13.1, 12.2, 14, 11.95, 13.02, 4.2], top: [7.85, 13.2, 5, 14.52, 15.72, 4.2] }, OF = { suites: 'low', bar: 'low', hall: 'low', saloon: 'low', upper: 'up', bridge: 'top' };
export function window_(r, x) { const k = OF[r.id]; if (!k) return null; const [lo, hi, n, y0, y1, z] = PANES[k], p = (hi - lo) / n; let i = floor((min(r.x1 - .8, max(r.x0 + .8, x)) - lo) / p); i = min(n - 1, max(0, i)); let c = lo + (i + .5) * p; if (c < r.x0 + .3) c += p; if (c > r.x1 - .3) c -= p; i = Math.round((c - lo) / p - .5); return { x: c, y0, y1, z: k === 'low' ? min(z, half(c, 9) - .06) : z, w: { low: .81, up: .56, top: .475 }[k], tier: k, i }; }
const OPEN = new Set(['aft', 'fore', 'boatd', 'sun', 'roof']);
export class Ways {
  constructor(sim, rooms) { this.T = sim; this.R = rooms; this.next = {}; this.far = {}; for (const r of rooms) { r.ways = LINKS.filter(l => l.a === r.id || l.b === r.id); r.out_ = OPEN.has(r.id); } }
  open(l) { if (!l.door) return true; const P = this.T.ofPart(l.c[0]), F = P.F, q = F.opens[F.pipe[l.door[0]][l.door[1]]]; return q.open > .6 || q.stuck; }
  update() {
    const { far, next, T } = this; for (const r of this.R) { far[r.id] = r.out_ ? 0 : 99; next[r.id] = null; const w = r.out_ ? null : window_(r, (r.x0 + r.x1) / 2); if (w) for (const s of [-1, 1]) { const o = T.pt(w.x, (w.y0 + w.y1) / 2, s * w.z, this.o ||= [0, 0, 0]); if (T.sea(o[0], o[2]) > o[1]) { far[r.id] = 1; next[r.id] = { win: true }; } } }
    for (let n = 0; n < 7; n++) { let ch = false; for (const l of LINKS) { if (!this.open(l)) continue; for (const [f, t] of [[l.a, l.b], [l.b, l.a]]) if (far[t] + 1 < far[f] && !(l.ax === 'y' && f === l.b)) { far[f] = far[t] + 1; next[f] = l; ch = true; } } if (!ch) break; }
  }
}
