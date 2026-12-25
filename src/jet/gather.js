/* Where the survivors go (part of evac.js). First they run clear of the wreck, each to a place not far from their own way out. Once everybody who
   uses that way is out, somebody leads them on, a member of the crew if there is one: round the wreck to one place just outside the tape, or
   outside where its line will run, on the side the help comes from. There they stay, close enough to be seen, until they are fetched (rescue-bus.js).
     const H = new Gather(evac);  yield* H.plan()   H.place [x, z]   H.slots [[x, z], ...]
     H.enter(p)    has just set foot on the ground     H.goal(p) -> [x, z]   where they are heading     H.step(dt)
     H.beyond(x, z) -> metres outside the tape line, negative inside */
import { outline, offset } from './rescue-tape.js';
const { hypot, abs, min, max, floor, sqrt, PI } = Math, R = Math.random, LINE = 6.5;
export class Gather {
  constructor(E) { this.E = E; this.groups = []; this.slots = []; this.n = 0; this.t = 0; this.chk = 0; this.place = null; }
  beyond(x, z) { let d = 1e9, v = 0; for (const p of this.line) { const e = (x - p.x) ** 2 + (z - p.z) ** 2; if (e < d) { d = e; v = (x - p.x) * p.nx + (z - p.z) * p.nz < 0 ? -1 : 1; } } return v * sqrt(d); }
  *plan() {
    const { E } = this, M = E.R, { G, w } = E, n = max(4, E.people.length), W = M.wreck || [], H = M.edge ||= yield* outline(W, M.x, M.z, min(64, (M.r || 12) + 34)); yield; this.line = offset(H, LINE, 1.6); const X = E.exits.filter(e => !e.why), rg = sqrt(n) * .6, C = [], from = M.from, cars = (M.cars || []).filter(v => v.end), road = w.kind;
    for (const back of [6.5, 9, 12]) { const L = offset(H, LINE + back + rg * .55, 5); for (const p of L) { if (!G.free(p.x, p.z)) continue; let c = back * .12; for (let b = 0; b < 8; b++) for (const q of [.6, 1.15]) if (!G.free(p.x + Math.cos(b * .785) * rg * q, p.z + Math.sin(b * .785) * rg * q)) c += 1.1; for (const f of E.fires) if (!f.out && hypot(f.x - p.x, f.z - p.z) < 26) c += 5; for (const v of cars) { const d = hypot(v.end[0] - p.x, v.end[1] - p.z); if (d < rg + 5) c += 5; } if (from) c += hypot(from.x - p.x, from.z - p.z) * .07; for (const e of X) c += hypot(e.foot[0] - p.x, e.foot[2] - p.z) * .09 / X.length; let near = 9; for (let q = 3; q < 24; q += 5) for (let b = 0; b < 8; b++) { const k = road?.call(w, p.x + Math.cos(b * .785) * q, p.z + Math.sin(b * .785) * q); if (k === 1 || k === 3) near = min(near, q * .25); } c += near * .5; if (M.grid?.nearest && !M.grid.nearest(p.x, p.z, 16)) c += 8; C.push([c, p.x, p.z]); } yield; }
    C.sort((a, b) => a[0] - b[0]); const F = X.filter((e, i) => i % max(1, floor(X.length / 4)) === 0).slice(0, 4); let bc = 1e9; for (let i = 0, k = 0; i < C.length && k < 9 && bc > 0; i += 1 + k * 2) { k++; let miss = 0; for (const e of F) { const o = e.way || e.out; if (![0, 3, 6].some(q => G.route(e.foot[0] + o[0] * q, e.foot[2] + o[1] * q, C[i][1], C[i][2]))) miss++; yield; } if (miss < bc) { bc = miss; this.place = [C[i][1], C[i][2]]; } }
    if (!this.place) return null; const [x, z] = this.place, S = []; for (let i = -14; i <= 14; i++) for (let j = -14; j <= 14; j++) { const a = x + (i + (j & 1) * .5) * 1.12 + (R() - .5) * .3, b = z + j * .98 + (R() - .5) * .3, d = hypot(a - x, b - z); if (d > 15 || !G.free(a, b)) continue; const o = this.beyond(a, b); if (o < 3.6 || o > 16) continue; S.push([a, b, d + abs(o - 9) * .5, o]); } S.sort((a, b) => a[2] - b[2]); this.slots = S.slice(0, n + 6).sort((a, b) => b[3] - a[3]); return this.place;
  }
  /* those who come out at the same corner wait for one another there; if it is on the way to the place anyway, they walk straight on */
  stop(e) {
    if (e.stop !== undefined) return e.stop; const { E } = this, M = E.R; e.stop = null; const L = [[e.line.at(-1)[0], e.line.at(-1)[2]], ...(e.route || [])]; let len = 0, all = 0; for (let i = 1; i < L.length; i++) all += hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]); if (all < 34) return null;
    for (let i = 1; i < L.length; i++) { const l = hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]); for (let q = 0; q < l; q += 1.5) { const x = L[i - 1][0] + (L[i][0] - L[i - 1][0]) * q / l, z = L[i - 1][1] + (L[i][1] - L[i - 1][1]) * q / l; if (len + q < 9 || (M.gap?.(x, z) ?? 9) < 11 && len + q < 26) continue; if (all - len - q < 16) return null; let g = this.groups.find(g => !g.off && hypot(g.x - x, g.z - z) < 9); if (!g) { this.groups.push(g = { x, z, E: [], S: [], n: 0, t: 0, off: false }); for (let k = 0; k < 160 && g.S.length < 40; k++) { const r = .95 * sqrt(k + .5), a = k * 2.39996, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; if (E.G.free(X, Z)) g.S.push([X, Z]); } } g.E.push(e); e.lead_ = L.slice(1, i); return e.stop = g; } len += l; }
    return null;
  }
  enter(p) { const g = p.e && !p.raft && this.place ? this.stop(p.e) : null; if (!g || g.off || !g.S.length) return; p.grp = g; p.gs = g.S[g.n++ % g.S.length]; p.way = [p.way[0], ...(p.e.lead_ || []), [g.x, g.z]]; p.wi = 0; }
  goal(p) { if (p.grp) return p.gs; p.slot ??= this.n++; return this.slots.length ? this.slots[p.slot % this.slots.length] : this.E.spot; }
  step(dt) {
    this.t += dt; if ((this.chk -= dt) > 0) return; this.chk = .5; const P = this.E.people; for (const g of this.groups) {
      if (g.off) continue; const L = P.filter(p => p.grp === g), here = L.filter(p => p.st === 'there'); if (!here.length) continue; g.t += .5; const more = P.some(p => p.e && g.E.includes(p.e) && !p.e.why && (p.st === 'seat' || p.st === 'in' || p.st === 'duty' || p.st === 'out')); if (more && g.t < 40 || g.t < 4) continue;
      /* the crew first, the others after them in the order in which they stand */ g.off = true; const lead = here.reduce((a, b) => (b.rank || 0) > (a.rank || 0) ? b : a), r = this.E.G.route(g.x, g.z, ...this.place); here.sort((a, b) => a === lead ? -1 : b === lead ? 1 : hypot(a.x - lead.x, a.z - lead.z) - hypot(b.x - lead.x, b.z - lead.z)); here.forEach((p, i) => this.send(p, r, 1 + i * .45)); for (const p of L) if (p.st === 'out') this.send(p, r, 0);
    }
  }
  send(p, r, wait) { p.grp = null; const was = p.st; p.way = [[p.x, p.z], ...(r || [this.place])]; p.wi = 0; p.run = 1.35 + (p.i % 7) * .03; p.vx = p.vz = 0; p.stuck = 0; p.wait = wait; if (was === 'there') { p.st = 'out'; p.back = p.mode; } }
}
