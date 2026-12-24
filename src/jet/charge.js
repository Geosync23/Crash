// Cargo charges: small ones, each in a real piece of luggage. A hold is divided into places along the hull; every place is
// good for one charge, at a different spot each time, for as long as there is luggage left aboard there. The charge cuts a
// patch of skin along its rivets and pushes it out; what the hole then does to the aircraft is up to the aircraft.
//   const H = new Hold(cargo, craft)   H.left   H.take() -> { p, a, ... } a bag and where it is, or null   blow({ S, J, craft }, p, size) -> { r, at, nodes }
import { rnd } from './shell.js';
import { K } from './airframe.js';
const { hypot, sqrt, min, max, cos, sin } = Math, rr = (a, b) => a + (b - a) * rnd(), bag = c => /^case|^uld|hamper|golf|brief/.test(c.type);
export class Hold {
  constructor(cargo, craft) {
    this.cargo = cargo; this.S = cargo.S; const L = cargo.items.filter(c => bag(c) && (c.how === 'bay' || c.how === 'hold')).sort((a, b) => b.x[0] - a.x[0]), gap = craft.len > 25 ? 1.1 : craft.id === 'dolphin' ? .2 : .38; this.places = []; let q = null;
    for (const c of L) { if (!q || q.x - c.x[0] > gap) this.places.push(q = { x: c.x[0], bags: [] }); q.bags.push(c); } this.spent = []; this.apart = gap * 3; }
  get left() { return this.places.length; }
  // where that part of the hold is now: the middle of the nearest frame that still has metal on the main body
  spot(x) {
    const { S, cargo: { J } } = this, u = S.pieces(), X = S.x0, p = S.p, m = new Map(), R = J.ring.map((r, i) => [i, Math.abs(X[r[0] * 3] - x)]).sort((a, b) => a[1] - b[1]); for (const r of J.ring) for (const n of r) m.set(u[n], (m.get(u[n]) || 0) + 1); const main = [...m].reduce((a, b) => b[1] > a[1] ? b : a)[0];
    for (const [i] of R) { const L = J.ring[i].filter(n => u[n] === main); if (L.length < J.ring[i].length * .4) continue; const o = [0, 0, 0]; for (const n of L) for (let k = 0; k < 3; k++) o[k] += p[n * 3 + k] / L.length; return { p: o, a: L }; } return { p: [0, 1, 2].map(k => p[J.ring[8][0] * 3 + k]), a: J.ring[8] };
  }
  // a bag that is still in there; if they have all moved on, the spot itself. Mostly where the hull is whole; next to an old hole it may well part
  take() {
    let L = this.places; if (!L.length) return null; const F = L.filter(q => this.spent.every(x => Math.abs(x - q.x) > this.apart)); if (F.length && rnd() < .85) L = F; const q = L[rnd() * L.length | 0]; this.places.splice(this.places.indexOf(q), 1); this.spent.push(q.x);
    const at = this.spot(q.x), lim = this.S.gap > .4 ? 2.4 : 1.1, B = q.bags.filter(c => { if (!c.on) this.cargo.ride(c); return hypot(c.p[0] - at.p[0], c.p[1] - at.p[1], c.p[2] - at.p[2]) < lim; }); const c = B.length ? { ...B[rnd() * B.length | 0], a: at.a } : { x: q.bags[0].x, ...at }; c.size = this.S.gap > .4 ? 1 : max(.45, 1.2 - this.spent.length * .2 - (this.cargo.J.blades ? .2 * this.spent.length - .2 : 0)); return c; /* a small hull runs out of metal sooner */
  }
}
export function blow({ S, J, craft }, p, size = 1) {
  const { p: P, v: V, fb, fy, bt, w } = S, big = craft.len > 25, rim = big ? .25 : craft.id === 'dolphin' ? .85 : .6, /* what is left of the metal around the hole: a small hull has little to spare */ k = big ? 1 : craft.id === 'dolphin' ? .36 : .54, R = rr(1.75, 2.35) * k * size, n = S.nn; if (!S.skinN) { S.skinN = new Uint8Array(S.maxN); for (let i = 0; i < S.nt; i++) if (S.kind[i] === K.SKIN) for (let e = 0; e < 3; e++) S.skinN[S.src[S.t[i * 3 + e]]] = 1; }
  // the way out: the nearest skin, or not quite the nearest
  const near = []; let ax = 0, ay = 0, az = 0, m = 0; for (let i = 0; i < n; i++) { const o = i * 3, d = hypot(P[o] - p[0], P[o + 1] - p[1], P[o + 2] - p[2]); if (d < R * 3.2) { near.push([i, d]); if (S.skinN[S.src[i]]) { ax += P[o]; ay += P[o + 1]; az += P[o + 2]; m++; } } }
  if (!m) return { r: R, at: p, nodes: [] }; const skin = near.filter(q => S.skinN[S.src[q[0]]]) /* sheets that are already torn have less to say */ .map(q => [q[0], q[1] + S.edgeN[q[0]] * R * .6]).sort((a, b) => a[1] - b[1]), c = skin[min(skin.length - 1, rnd() * min(9, skin.length) | 0)][0] * 3, at = [P[c], P[c + 1], P[c + 2]], mid = [ax / m, ay / m, az / m], dist = i => hypot(P[i * 3] - at[0], P[i * 3 + 1] - at[1], P[i * 3 + 2] - at[2]);
  // skin inside the patch leaves in two or three sheets: weak all round the rim and along a few lines across it
  const spin = rr(0, 3), side = i => { const x = P[i * 3] - at[0], y = P[i * 3 + 1] - at[1], z = P[i * 3 + 2] - at[2]; return (x * cos(spin) + (y + z) * .7 * sin(spin) > 0 ? 1 : 0) + (x * sin(spin) - (y - z) * .7 * cos(spin) > .3 * R ? 2 : 0); }, seen = new Set(), nodes = [];
  for (const [i, d] of near) { const q = dist(i), isSkin = S.skinN[S.src[i]], inn = isSkin && q < R; if (inn) nodes.push(i); S.slp[i] = 0;
    for (const b of S.adjB[i]) { if (seen.has(b)) continue; const j = S.ba[b] === i ? S.bb[b] : S.ba[b], qj = dist(j), skins = isSkin && S.skinN[S.src[j]]; let u = 1; if (min(q, qj) < R) { if (bt[b] === 2) u = .02; else if (!skins) u = d < R * 1.1 ? .1 : .5; else if (q < R !== qj < R) u = .02; else u = side(i) !== side(j) ? .04 : .5; } else { const e = min(q, qj) / R; u = bt[b] === 2 ? min(1, rim + (e - 1) * .75) : min(1, rim + .05 + (e - 1) * .9); } if (u < 1) { seen.add(b); fb[b] *= u; fy[b] *= u; } }
    const q2 = max(0, 1 - q / R / 2.2); S.soot[i] = min(1, S.soot[i] + q2 * rr(.6, 1.2)); S.dmg[i] = min(1, S.dmg[i] + q2 * .5); }
  // gas pushes outwards on the skin, hardest in the middle of the patch; the floor above gets its share
  for (const [i, d] of near) { const o = i * 3, q = dist(i), inn = S.skinN[S.src[i]] && q < R, x = P[o] - p[0] + (inn ? (P[o] - mid[0]) * .6 : 0), y = P[o + 1] - p[1] + (inn ? (P[o + 1] - mid[1]) * .6 : 0), z = P[o + 2] - p[2] + (inn ? (P[o + 2] - mid[2]) * .6 : 0), l = hypot(x, y, z) + .15 * k, u = (inn ? rr(48, 66) * (1 - q / R * .3) : max(0, 1 - q / R / 2.4) * rr(9, 15) * (big ? 1 : .5) * min(1, w[i] * 40)) / l; V[o] += x * u; V[o + 1] += y * u; V[o + 2] += z * u; }
  return { r: R, at, nodes };
}
// loose things and whatever they were fastened to near the burst; the walls decide what becomes of them
export function toss(cargo, p, r, r01, except) {
  let n = 0; for (const c of cargo.items) { if (c.up) continue; if (!c.on) cargo.ride(c); const a = [0, 1, 2].map(j => c.p[j] - p[j]), l = hypot(...a); if (l > r * (c.on ? 1.5 : 1.05)) continue; if (!c.on) cargo.free(c); c.asleep = false; const u = (9 + 13 * r01()) / (l + .3); for (let j = 0; j < 3; j++) c.v[j] += a[j] * u; n++; if (c.person) { c.person.asleep = false; for (const q of c.person.parts) if (q.up) { q.asleep = false; for (let j = 0; j < 3; j++) q.v[j] += a[j] * u * .7; } } } return n;
}
