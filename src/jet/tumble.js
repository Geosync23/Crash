/* The motion of everything loose aboard, computed by the compiled module (fast.js): once a picture the numbers are copied into its memory, all steps of
   that picture run there, and the result is copied back. Same rules as Cargo.step() in debris.js and joints() in people.js, which do the work where
   this is not possible: on water, on the railway, without vector instructions.

     const T = tumbler(cargo)            null if it cannot
     T.step(dt, at, of)                  step number at of the picture's of steps; false: do it the old way
     T.release()                         gives the memory back */
import { room, within, give } from './arena.js';
const ROW = 26, { exp } = Math;
class Tumbler {
  constructor(c, X) {
    this.c = c; this.X = X; const L = this.L = [...c.items.filter(q => !q.person), ...c.people.flatMap(P => P.parts)], n = this.n = L.length, np = c.people.length, at = new Map(L.map((q, i) => [q, i]));
    this.T = room(Float64Array, n * ROW); this.flags = room(Uint8Array, n); this.up = room(Int32Array, n); this.folk = room(Int32Array, np * 3 + 1); this.still = room(Float64Array, np + 1); this.all = [this.T, this.flags, this.up, this.folk, this.still]; this.ok = n > 0 && this.all.every(within); this.V = this.T.subarray(3); this.held = new Uint8Array(n);
    L.forEach((q, i) => { const o = i * ROW, T = this.T; for (let k = 0; k < 3; k++) { T[o + 13 + k] = q.h[k]; if (q.up) { T[o + 20 + k] = q.ja[k]; T[o + 23 + k] = q.jb[k]; } } T[o + 16] = q.r; T[o + 19] = q.mass || 1; this.up[i] = q.up ? at.get(q.up) : -1; }); c.people.forEach((P, i) => { this.folk[i * 3] = at.get(P.parts[0]); this.folk[i * 3 + 1] = P.parts.length; });
  }
  load() {
    const { L, T, flags, held, folk, still } = this; for (let i = 0; i < L.length; i++) { const q = L[i], P = q.person; flags[i] = (q.on ? 1 : 0) | (q.asleep ? 2 : 0) | (P ? 4 : 0); if (!(P ? P.live && !P.asleep : q.on && !q.asleep)) continue; this.put(i, q); const o = i * ROW; T[o + 9] = q.q[0]; T[o + 10] = q.q[1]; T[o + 11] = q.q[2]; T[o + 12] = q.q[3]; T[o + 17] = q.still || 0; held[i] = q.held ? 1 : 0; }
    this.c.people.forEach((P, i) => { folk[i * 3 + 2] = P.live && !P.asleep ? 1 : 0; still[i] = P.still || 0; });
  }
  put(i, q) { const T = this.T, o = i * ROW, { p, v, w } = q; T[o] = p[0]; T[o + 1] = p[1]; T[o + 2] = p[2]; T[o + 3] = v[0]; T[o + 4] = v[1]; T[o + 5] = v[2]; T[o + 6] = w[0]; T[o + 7] = w[1]; T[o + 8] = w[2]; }
  store() {
    const { L, T, flags, folk, still, c } = this; for (let i = 0; i < L.length; i++) { const q = L[i]; if (!(flags[i] & 1) || q.asleep) continue; const o = i * ROW, { p, v, w, q: t } = q; for (let k = 0; k < 3; k++) { p[k] = T[o + k]; v[k] = T[o + 3 + k]; w[k] = T[o + 6 + k]; t[k] = T[o + 9 + k]; } t[3] = T[o + 12]; if (!q.person) q.still = T[o + 17]; if (flags[i] & 2) { q.asleep = true; if (!q.person) q.gy = c.g.height(p[0], p[2]); } }
    c.people.forEach((P, i) => { P.still = still[i]; if (P.live && !P.asleep && !folk[i * 3 + 2]) { P.asleep = true; for (const q of P.parts) q.asleep = true; } });
  }
  step(dt, at, of) {
    const { c, X, n, L, T, V, flags, held } = this, { S, g } = c, f = !g.sea && g.field; if (!this.ok || !f || !within(f.H) || !within(f.soil.D)) return false; const soil = f.soil;
    if (at === 0) this.own = c.people.some(P => P.live && (P.held || P.limp)); if (this.own) return false; /* bracing, or hanging in the belt: people.js knows how */ if (at === 0) this.load(); else c.people.forEach((P, i) => { if (P.live && !P.asleep && !P.body.on) this.put(this.folk[i * 3], P.body); }); /* belted in: the seat has moved on */
    for (let i = 0; i < n; i++) { const q = L[i]; if (!q.up || !(flags[i] & 1) || q.person.body.on) continue; const o = i * ROW, k = 1 + dt * .006 * Math.hypot(T[o + 3], T[o + 4], T[o + 5]); T[o + 3] *= k; T[o + 4] *= k; T[o + 5] *= k; } /* there is no headwind on the arms and legs of somebody belted in: what the module is about to take off is put on first */
    X.tumble(T.byteOffset, flags.byteOffset, n, dt, c.grav); const solids = g.solids?.list.length ? g.solids : null, { brick, wood } = g; for (let i = 0; i < n; i++) if ((flags[i] & 3) === 1) { const a = i * ROW, r = T[a + 16]; let hit = held[i]; if (solids && solids.bit(T, V, a, r)) hit = 1; if (brick && g.brick(T, V, a, r * 1.2)) hit = 1; if (wood && wood.bit(T, V, a, r)) hit = 1; T[a + 18] = hit; }
    X.on(f); soil.lend(X); c.awake = X.lands(T.byteOffset, flags.byteOffset, n, dt, S.head && S.crashed && S.pn >= 0 ? 1 : 0, 1 / S.cell); soil.take(X); X.tone(exp(-dt * 2.2), exp(-dt * 7)); X.joints(T.byteOffset, flags.byteOffset, this.up.byteOffset, this.folk.byteOffset, this.still.byteOffset, c.people.length, dt); if (at === of - 1) this.store(); return true;
  }
  release() { for (const a of this.all) if (within(a)) give(a.byteOffset); this.ok = false; }
}
export function tumbler(c) { const X = c.S.compiled; if (!X) return null; const t = new Tumbler(c, X); if (!t.ok) { t.release(); return null; } return t; }
