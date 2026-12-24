/* The ship as the shared camera crew sees her (src/cams/studio.js explains the interface). Used by the directors Action, Wide, Impact,
   Impact, drone and Blame, by all styles, Chase, Place and Overhead; the director Classic with its sequence at the hit, the rooms, the
   cutaways and the rescue are as before, in cams.js, looks.js and main.js.

     const H = new ShipHost(() => ({ M, I, G, O, tape, inHull, focus, guard, ask }))      H.clear()  with every new voyage
   Subjects: 0 the ship (her stern half, once she is in two), 1 the iceberg, 2 the bow half. */
const { abs, min, max, hypot, atan2 } = Math, HC = {};
/* corners of the hull that would meet the ice first, in her own axes */
const FEELERS = [[30, 6, 0], [27, 3, 2.4], [27, 3, -2.4], [20, 4, 5.6], [20, 4, -5.6], [8, 4, 7], [8, 4, -7], [-10, 4, 7], [-10, 4, -7]];
export class ShipHost {
  constructor(get) { this.get = get; this.K = 2.2; this.doc = [95, 75, 60]; this.phone = [38, 30, 48]; this.hill = [60, 75]; this.floor = 2; this.clear(); }
  clear() { this.F = []; this.ft = -99; }
  star() { return 0; }
  sent(take) { return this.get().ask(take); }
  at(i) {
    const { M, I, focus, part: d } = this.get(); if (i === 1) { const B = I?.bodies[0]; return B ? { id: 1, x: B.p[0], y: 6, z: B.p[2], vx: 0, vy: 0, vz: 0, hx: 1, hz: 0, len: 60, high: 14, show: 40, group: 1 } : null; }
    const P = i === 0 ? M.parts[0] : i === 2 ? M.parts[1] : null; if (!P) return null; const m = P.pose.m, l = hypot(m[0], m[6]) || 1, two = M.parts.length > 1, w = i === 0 && !two; return { id: i, x: w ? focus.x : P.com[0] + d.x, y: max(-4, w ? focus.y : P.com[1] + 2), z: w ? focus.z : P.com[2] + d.z, vx: P.vel[0], vy: 0, vz: P.vel[2], hx: m[0] / l, hz: m[6] / l, len: two ? 34 : 64, high: 9, show: 44, group: 0 };
  }
  all() { return this.get().M.parts.length > 1 ? [0, 2] : [0]; }
  next(sec) {
    const { M, I, tape } = this.get(), t = M.time; if (tape?.on) return this.known().filter(q => q.t > t && q.t < t + sec).map(q => ({ a: 0, b: 1, t: q.t - t, x: q.x, y: q.y, z: q.z, speed: max(8, q.e), mass: 5000 }));
    if (abs(t - this.ft) > .25) { this.ft = t; this.F = []; const v = M.parts[0].vel; if (I && M.iceAt < 0 && hypot(v[0], v[2]) > 1) { const L = FEELERS.map(p => M.pt(...p)); for (let k = .2; k < 5 && !this.F.length; k += .25) for (const p of L) if (I.contact(p[0] + v[0] * k, max(.5, p[1]), p[2] + v[2] * k, HC)) { this.F.push({ at: t + k, x: p[0] + v[0] * k, y: 3, z: p[2] + v[2] * k, v: hypot(v[0], v[2]) }); break; } } }
    return this.F.filter(q => q.at > t && q.at < t + sec).map(q => ({ a: 0, b: 1, t: q.at - t, x: q.x, y: q.y, z: q.z, speed: max(8, q.v), mass: 5000 }));
  }
  /* where and when: the ice, and whatever else the log says went bang */
  known() { const { M, G, tape } = this.get(), L = []; if (M.iceAt >= 0 && M.hitP) L.push({ t: M.iceAt, x: M.hitP[0], y: M.hitP[1], z: M.hitP[2], e: 14, a: 0, b: 1 }); for (const m of tape?.marks || []) if (m.kind === 'bang') { const h = G.hole ? M.pt(...G.hole) : M.parts[0].com; L.push({ t: m.t, x: h[0], y: max(0, h[1]), z: h[2], e: 12, a: 0, b: -1 }); } return L.sort((a, b) => a.t - b.t); }
  past(sec) { const t = this.get().M.time; return this.known().filter(q => q.t <= t && q.t > t - sec); }
  help() { const g = this.get().guard; return g?.vis ? this.get().M.parts[0].com : null; }
  /* a photographer here has a boat */
  ground(x, z) { return this.get().O.calm(x, z); }
  stand() { return true; }
  hull(x, y, z) { const { inHull } = this.get(); return inHull(x, y, z) >= 0 || y > 8 && y < 18 && inHull(x, 7.5, z) >= 0; }
  inside(p, pad = .5, ahead = 0, group = -1) { const { I, M } = this.get(), v = M.parts[0].vel, [x, y, z] = p, a = x - v[0] * ahead, c = z - v[2] * ahead; if (I && (I.contact(x, y, z, HC) || I.near(x, y, z, pad))) return true; if (group === 0) return false; for (const [u, w] of [[0, 0], [pad, 0], [-pad, 0], [0, pad], [0, -pad]]) if (this.hull(a + u, y, c + w)) return true; return false; }
  ray(a, b) { const { I } = this.get(); if (!I) return 0; for (let k = 1; k < 12; k++) { const t = k / 13; if (I.contact(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] + 3 - a[1]) * t, a[2] + (b[2] - a[2]) * t, HC)) return 1; } return 0; }
  frameOf(i) { const { M, part: d } = this.get(), P = M.parts[i === 2 ? 1 : 0], m = P?.pose.m; return m ? { p: [P.pose.p[0] + d.x, P.pose.p[1], P.pose.p[2] + d.z], x: [m[0], m[3], m[6]], y: [m[1], m[4], m[7]], z: [m[2], m[5], m[8]] } : null; }
  bolts() { return [{ p: [25.5, 13.2, 0], look: [1, -.2, 0], fov: 72 }, { p: [36.5, 5.4, 5.4], look: [-1, .03, -.42], fov: 66 }, { p: [-13.5, 25, 0], look: [1, -.3, 0], fov: 70 }, { p: [-24, 14, 6.4], look: [1, -.02, -.12], fov: 70 }, { p: [4, 9.5, 9.6], look: [1, -.12, -.1], fov: 72 }]; }
}
