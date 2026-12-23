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
