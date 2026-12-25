/* The aircraft as the shared camera crew sees them (src/cams/studio.js explains the interface). Used by the directors Impact, Impact, drone
   and Blame, by Place and by Overhead; every other camera of the aircraft is as before, in cams.js and main.js.

     const H = new JetHost(() => ({ S, F, G, craft, other, tape, world, sight, focus, rescue, ask }))      H.clear()  with every new flight
   Subjects: 0 is the aircraft (after a crash: its largest piece), 1 the other aircraft in a collision, 10 + n the loose piece that node n
   belongs to. The next collision is with the ground, a building, the other aircraft or a missile. */
const { abs, min, max, hypot, sqrt } = Math, TILE = 4096;
export class JetHost {
  constructor(get) { this.get = get; this.quiet = ['fly', 'crane']; this.room = 1.7; this.clear(); }
  clear() { this.hits = []; this.P = []; this.pt = -9; this.nt = undefined; this.seen = {}; }
  get K() { return this.get().craft.len / 14; }
  star() { return 0; }
  sent(take) { return this.get().ask(take); }
  at(i) {
    const { S, F, G, craft, other, focus } = this.get(); if (i === 0) { const f = F.f3, l = hypot(f[0], f[2]); if (l > .3) this.nose = [f[0] / l, f[2] / l]; const n = this.nose || [1, 0]; return { id: 0, x: focus.x, y: focus.y, z: focus.z, vx: F.vel[0], vy: F.vel[1], vz: F.vel[2], hx: n[0], hz: n[1], len: craft.len, high: craft.len * .24, group: 0 }; }
    if (i === 1) { const O = other?.S; if (!O) return null; const n = other.J.ring[8][0] * 3, v = other.hit ? [O.v[n], O.v[n + 1], O.v[n + 2]] : other.v || [O.v[n], O.v[n + 1], O.v[n + 2]], l = hypot(v[0], v[2]) || 1; return { id: 1, x: O.p[n], y: O.p[n + 1], z: O.p[n + 2], vx: v[0], vy: v[1], vz: v[2], hx: v[0] / l, hz: v[2] / l, len: other.craft?.len || 15, high: 3.5, group: 1 }; }
    const n = (i - 10) * 3; if (!(n >= 0) || n >= S.nn * 3) return null; const vx = S.v[n], vz = S.v[n + 2], l = hypot(vx, vz) || 1; return { id: i, x: S.p[n], y: S.p[n + 1], z: S.p[n + 2], vx, vy: S.v[n + 1], vz, hx: vx / l, hz: vz / l, len: craft.len * .3, high: 1.5, group: i };
  }
  /* large pieces that have come off and still move, sorted out twice a second */
  all() {
    const { S, other, focus, craft, G } = this.get(), now = G.real; if (now - this.pt > .5 || now < this.pt) { this.pt = now; this.P = []; if (S.tears > 20) { const u = S.pieces(), A = new Map(); let all = 0; for (let t = 0; t < S.nt; t++) { const r = u[S.t[t * 3]]; A.set(r, (A.get(r) || 0) + S.area[t]); all += S.area[t]; } for (const [r, a] of [...A].sort((a, b) => b[1] - a[1]).slice(1, 14)) if (a > all * .006 && hypot(S.p[r * 3] - focus.x, S.p[r * 3 + 2] - focus.z) < craft.len * 5) this.P.push(10 + r); } }
    return [0, ...other ? [1] : [], ...this.P];
  }
  /* ---- what is coming: the ground, a wall, the other one */
  next(sec) {
    const { S, F, G, tape, world, other, craft, focus } = this.get(), t = S.time, L = [], v = F.vel, sp = hypot(...v); this.note();
    if (tape.on) { for (const q of this.known()) if (q.t > t && q.t < t + sec) L.push({ a: 0, b: q.b, t: q.t - t, x: q.x, y: q.y, z: q.z, speed: max(12, q.e), mass: 4000 }); return L; }
    if (other && !other.hit && other.tgo > 0 && other.tgo < sec) { const k = other.tgo; L.push({ a: 0, b: 1, t: k, x: focus.x + v[0] * k, y: focus.y + v[1] * k, z: focus.z + v[2] * k, speed: 60, mass: 4000 }); }
    const T = F.threat; if (T && G.first < 0) { const d = hypot(T[0] - focus.x, T[1] - focus.y, T[2] - focus.z), k = d / 260; if (k < sec) L.push({ a: 0, b: -1, t: k, x: focus.x + v[0] * k, y: focus.y + v[1] * k, z: focus.z + v[2] * k, speed: 40, mass: 2000 }); }
    if (G.first < 0 && sp > 8 && (F.agl < 420 || v[1] < -40)) { let [x, y, z] = [focus.x, focus.y - craft.len * .06, focus.z], w = v[1]; const g = v[1] < -6 && F.agl > 30 ? 3 : 0; for (let k = 0; k < sec; k += .1) { x += v[0] * .1; z += v[2] * .1; w -= g * .1; y += w * .1; const h = world.height(x, z), wall = world.solids?.any?.(x, y, z); if (y > h + .3 && !wall) continue; const hard = wall || w < -5 || G.last && w < -2.5; if (hard) L.push({ a: 0, b: -1, t: k + .1, x, y: max(y, h), z, speed: wall ? sp : max(-w * 2, 9), mass: 4000, sure: wall ? .9 : 1 }); break; } }
    return L.sort((a, b) => a.t - b.t);
  }
  /* remembers where things happened; a replay of the same flight then knows them all */
  note() { const { S, G, focus, F, tape } = this.get(); if (tape.on) return; for (const [k, t, b] of [['smash', G.smash, G.site ? -1 : 1], ['boom', G.boomAt, -1], ['first', G.first >= 0 ? G.first : undefined, -1]]) if (t !== undefined && this.seen[k] !== t && S.time >= t) { this.seen[k] = t; const p = k === 'first' && G.hitP ? G.hitP : [focus.x, focus.y, focus.z]; this.hits.push({ t, x: p[0], y: p[1], z: p[2], e: k === 'first' ? min(20, hypot(...F.vel) * .4 + 6) : 18, a: 0, b }); } }
  known() { const { G } = this.get(); if (!this.hits.length && G.first >= 0 && G.hitP) this.hits.push({ t: G.first, x: G.hitP[0], y: G.hitP[1], z: G.hitP[2], e: 16, a: 0, b: -1 }); return this.hits; }
  past(sec) { this.note(); const t = this.get().S.time; return this.known().filter(q => q.t <= t && q.t > t - sec); }
  help() { const r = this.get().rescue; return r?.active ? r.focus() : null; }
  /* ---- land, trees, buildings: the same eyes as all other cameras of the aircraft (sight.js) */
  /* right at the metal, inside or out: nothing the picture may be moved into by hand */
  metal(p) { const { S, craft } = this.get(), P = S.p, r = craft.len * .055, e = r * r; for (let i = 0, n = S.nn * 3; i < n; i += 3) { const x = P[i] - p[0], y = P[i + 1] - p[1], z = P[i + 2] - p[2]; if (x * x + y * y + z * z < e) return true; } return false; }
  ground(x, z) { return this.get().world.height(x, z); }
  watching(q) { const { sight, G } = this.get(); if (q.y - this.ground(q.x, q.z) > 900) { this.high = true; return; } this.high = false; sight.props(G.real, q.x, q.z); sight.near(q.x, q.z, G.real); }
  inside(p, pad = .5, ahead = 0, group = -1) { const { sight, focus, F, craft, world } = this.get(), [x, y, z] = p; if (y < world.height(x, z) + .3) return true; if (group !== 0 && hypot(focus.x + F.vel[0] * ahead - x, focus.y + F.vel[1] * ahead - y, focus.z + F.vel[2] * ahead - z) < craft.len * .52 + pad) return true; return !this.high && y - world.height(x, z) < 90 && sight.lens({ x, y, z }); }
  ray(a, b) { const { sight } = this.get(); return this.high ? 0 : sight.cut({ x: a[0], y: a[1], z: a[2] }, { x: b[0], y: b[1] + .6, z: b[2] }) ? 1 : 0; }
  wrap(p, q) { const w = (a, b) => a + TILE * Math.round((b - a) / TILE); return q ? [w(p[0], q.x), p[1], w(p[2], q.z)] : p; }
  frameOf(i) { const { F, G } = this.get(); return i === 0 ? { p: (G.at || F.pos).slice(), x: F.f3, y: F.u3, z: F.r3 } : null; }
}
