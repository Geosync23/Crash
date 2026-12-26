/* Which piece is "the aircraft" once it has come apart? The flight model reads its position, attitude and speed from two
   groups of hull rings; when a break runs between them, their average is a point in thin air. follow() moves both groups
   onto the largest piece that still has rings, so cameras, readouts and the crash itself stay with real metal.
   Returns how far the reference point moved, or null if nothing changed. */
export function follow(F, J, S) {
  const u = S.pieces(), n = new Map(); for (let i = 0; i < S.nt; i++) { const r = u[S.t[i * 3]]; n.set(r, (n.get(r) || 0) + 1); }
  const now = u[F.ref[0]], whole = F.ref.every(i => u[i] === now) && F.aft.every(i => u[i] === now); let best = -1, most = 0; for (const [r, c] of n) if (c > most) { most = c; best = r; }
  if (best < 0 || whole && (best === now || (n.get(now) || 0) > most * .55)) return null;
  /* rings of a piece: whole enough to give an axis, front to back */
  const rings = r => J.ring.map((R, i) => [i, R.filter(k => u[k] === r)]).filter(([i, L]) => L.length > J.ring[i].length * .5);
  let L = rings(best); if (L.length < 3) { let m = 0; for (const [r, c] of n) if (c > m && c > most * .3) { const q = rings(r); if (q.length >= 3) { m = c; L = q; best = r; } } }
  if (L.length < 3) { const all = []; for (let i = 0; i < S.nn; i += 3) if (u[i] === best) all.push(i); if (all.length < 4) return null; if (F.loose === best) return null; F.loose = best; const p = F.pos.slice(); F.follow = all; F.state(); return F.pos.map((q, k) => p[k] - q); }
  const k = Math.max(1, Math.min(3, L.length / 3 | 0)), a = L.slice(0, k), b = L.slice(-k), p = F.pos.slice(), top = [], bot = [];
  for (const [i] of L) { const R = J.ring[i], m = R.length, h = m >> 1; for (const d of [m - 1, 0, 1]) { const t = R[d % m], q = R[(h + d) % m]; if (u[t] === best) top.push(t); if (u[q] === best) bot.push(q); } } if (!top.length || !bot.length) return null;
  F.follow = null; F.loose = -1; F.ref = a.flatMap(q => q[1]); F.aft = b.flatMap(q => q[1]); F.top = top; F.bot = bot; F.state(); return F.pos.map((q, j) => p[j] - q);
}
/* a piece without rings has no attitude worth speaking of: take its middle and keep the last axes */
export function tethered(F) {
  const st = F.state; F.state = function (...a) { if (!this.follow) return st.apply(this, a); const L = this.follow, S = this.S, p = this.avg(L, S.p), v = this.avg(L, S.v); this.pos = p; this.vel = v; this.spd = Math.hypot(v[0], v[1], v[2]); this.agl = p[1] - this.g.height(p[0], p[2]); }; return F;
}
/* What the free camera follows, live and in the replay: the piece that carries the cockpit, as long as that is still a real part of the aircraft;
   after that the largest piece left. It only looks at the wreck and never touches the flight model, so nothing here can alter a crash.

     const L = new Lead()
     L.begin(S, F, craft)       a new aircraft           L.look(S, t)    something has torn: is it still the right piece? Live only, after S.pieces()
     L.at(S, t, rt, cut)        -> [x, y, z], one picture. The place to look at; when the piece changes it glides over, unless cut
     L.piece                    number of the piece in use, 0 is the whole aircraft        L.list    every choice with its time      L.track    for the tape
     L.scan(tape, S)            works the choices out from a tape that does not have them (files from before)

   A choice is written down with its time. The replay looks up which one belongs to the time shown, so neither the direction nor the speed of
   playing it can matter. Pieces only ever come apart, so the share of a piece can only shrink: the cockpit is given up once and for good, and
   the piece followed after it only when another one is more than twice as large.
   REAL: the least share of all sheet metal that still counts as a part of the aircraft. The bare cockpit is 7 to 8 percent of a jet, with the
   first rows of the cabin behind it 12.   CARRY: a piece carries the cockpit if it has at least this part of its metal */
import { glide } from '../cams/steady.js';
export const REAL = .12, CARRY = .34, TWICE = .5; const MANY = 90;
export class Lead {
  constructor() { this.list = [{ t: -1, piece: 0, n: [0] }]; this.slip = [0, 1, 2].map(() => ({ x: 0, v: 0 })); this.i = 0; const me = this;
    this.track = { save: () => me.list.map(q => ({ t: q.t, piece: q.piece, n: q.n })), load: d => { me.list = me.known(d) || me.list; me.i = 0; me.given = !!me.known(d); }, reset: () => { const q = me.list[me.list.length - 1]; me.list = [{ ...q, t: -1 }]; me.i = 0; me.given = false; } }; }
  /* a file is something a stranger sent */
  known(d) { return Array.isArray(d) && d.length && d.length < 5000 && d.every(q => q && Number.isFinite(q.t) && Number.isFinite(q.piece) && Array.isArray(q.n) && q.n.length && q.n.length <= 999 && q.n.every(n => Number.isInteger(n) && n >= 0 && n < 65536)) ? d.map(q => ({ t: q.t, piece: q.piece, n: q.n })).sort((a, b) => a.t - b.t) : null; }
  get piece() { return this.list[this.i]?.piece ?? 0; }
  begin(S, F, craft) {
    const X = S.x0, { nt, t, area, kind } = S, nose = craft.cams.cockpit[0].eye[0] - craft.len / 15; this.front = new Uint8Array(nt); this.all = this.cab = 0;
    for (let i = 0; i < nt; i++) { this.all += area[i]; if (kind[i] === 0 && (X[t[i * 3] * 3] + X[t[i * 3 + 1] * 3] + X[t[i * 3 + 2] * 3]) / 3 > nose) { this.front[i] = 1; this.cab += area[i]; } }
    this.first = [...F.ref, ...F.aft]; this.fresh(); this.list = [{ t: -1, piece: 0, n: this.first }]; this.i = 0; for (const q of this.slip) q.x = q.v = 0;
  }
  fresh() { this.mine = null; this.nose = true; this.no = 0; this.last = this.first; }
  /* the rule. u: which piece each corner belongs to. Returns the corners to follow if they are others than before */
  choose(S, u) {
    const { nt, t, area } = S, { front, mine } = this, A = new Map(); let big = -1, most = 0;
    for (let i = 0; i < nt; i++) { const r = u[t[i * 3]]; let q = A.get(r); if (!q) A.set(r, q = { a: 0, cab: 0, own: 0 }); q.a += area[i]; if (front[i]) q.cab += area[i]; if (!mine || mine[i]) q.own += area[i]; }
    for (const [r, q] of A) if (q.a > most) { most = q.a; big = r; } let r = -1, a = 0;
    if (this.nose) { for (const [k, q] of A) if (q.own && q.cab >= this.cab * CARRY && q.a > a) { a = q.a; r = k; } if (a < this.all * REAL) { this.left = a / this.all; this.nose = false; r = big; this.no++; } }
    else { for (const [k, q] of A) if (q.own > a) { a = q.own; r = k; } if (r < 0 || A.get(r).a < most * TWICE) { r = big; this.no++; } }
    const M = this.mine ||= new Uint8Array(nt); for (let i = 0; i < nt; i++) M[i] = u[t[i * 3]] === r ? 1 : 0;
    /* corners that have gone with something else are left out; when too few remain, new ones all over the piece */
    let L = this.last.filter(n => u[n] === r); if (L.length === this.last.length) return null; if (L.length < 24 || L.length < this.last.length * .5 && L.length < MANY * .6) { const all = []; for (let i = 0; i < nt; i++) if (M[i]) all.push(t[i * 3]); const s = Math.max(1, all.length / MANY); L = []; for (let k = 0; k < all.length; k += s) L.push(all[k | 0]); } return this.last = L;
  }
  look(S, t, u = S.pieces()) { const L = this.choose(S, u); if (L) this.list.push({ t, piece: this.no, n: L }); }
  mean(A, L, nn) { let x = 0, y = 0, z = 0, m = 0; for (const n of L) { if (n >= nn) continue; x += A[n * 3]; y += A[n * 3 + 1]; z += A[n * 3 + 2]; m++; } m ||= 1; return [x / m, y / m, z / m]; }
  at(S, t, rt, cut) {
    const { list, slip } = this; let i = Math.min(this.i, list.length - 1); while (i + 1 < list.length && list[i + 1].t <= t) i++; while (i > 0 && list[i].t > t) i--;
    const p = this.mean(S.p, list[i].n, S.nn); if (cut) for (const q of slip) q.x = q.v = 0; else if (i !== this.i) { const o = this.mean(S.p, list[Math.min(this.i, list.length - 1)].n, S.nn); for (let j = 0; j < 3; j++) slip[j].x += o[j] - p[j]; }
    this.i = i; if (!cut) for (const q of slip) glide(q, rt, 2.4); return p.map((x, k) => x + slip[k].x);
  }
  scan(tape, S) {
    if (this.given || !tape.A.length) return; const { A, T, topos } = tape, n = S.maxN, u = new Int32Array(n); this.fresh(); this.list = [{ t: -1, piece: 0, n: this.first }]; this.i = 0; let was = 0, last = -9;
    for (let f = 0; f < A.length; f++) { const k = A[f].k; if (k === was || T[f] - last < .08 && f < A.length - 1) continue; was = k; last = T[f]; const t = topos[k].t, r = i => { while (u[i] !== i) i = u[i] = u[u[i]]; return i; }; for (let i = 0; i < n; i++) u[i] = i; for (let i = 0; i < S.nt * 3; i += 3) { const a = r(t[i]); u[r(t[i + 1])] = a; u[r(t[i + 2])] = a; } for (let i = 0; i < n; i++) u[i] = r(i); this.look({ nt: S.nt, t, area: S.area }, T[f], u); }
    this.given = true;
  }
}
