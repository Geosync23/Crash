/* The highway as the camera crew sees it (src/cams/studio.js explains the interface).

     const H = new RoadHost(() => ({ S, tape, W, hero, ask, rescue, lag }))      H.clear()  after a new rush hour
   `ask` is true once after somebody has caused something or tapped a vehicle; H.sent() reports it and H.sent(true) takes it.
   In a replay the future is known, so nothing is predicted there. */
import { centre, slope, height, along, spot, EDGE, WALL, END, RAMPS, LAY } from './lay.js';
import * as HC from './hill-cam.js';
import { forecast } from '../cams/predict.js';
const { abs, min, max, hypot, sqrt, floor, cos, sin, atan } = Math, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const LANE = 1, BODY = 2, FIXED = 4, THIN = new Set(['lamp', 'leg']);
/* does a standing piece of the sound barrier lie between two points of the ground? */
export const walled = (S, ax, az, bx, bz) => { if (!S.wallStands || LAY.hill) return false; for (const s of [-1, 1]) { const f = (x, z) => (z - centre(x)) * s - WALL, a = f(ax, az), b = f(bx, bz); if (a * b >= 0) continue; const u = a / (a - b); if (S.wallStands(ax + (bx - ax) * u, s)) return true; } return false; };
export class RoadHost {
  constructor(get) { this.get = get; this.K = 1; this.doc = [125, 95, 70, 50]; this.phone = [24, 18, 34, 44]; this.hill = [48, 62, 80]; this.clear(); }
  clear() { this.fT = -9; this.F = []; this.B = null; this.mid = undefined; this.Lt = NaN; }
  star() { return this.get().hero; }
  watching(q) { if (q && (abs(q.x - (this.mid ?? 1e9)) > 30 || abs(q.z - (this.midz ?? 1e9)) > 30)) { this.mid = q.x; this.midz = q.z; this.Lt = NaN; } }
  sent(take) { const g = this.get(), a = g.ask(take); return a; }
  at(i) {
    const { S, lag } = this.get(); if (!(i >= 0) || i >= S.N || !S.mode[i]) return null; const a = i * 3, m = i * 9, l = S.mode[i] === LANE || S.mode[i] === BODY ? lag : 0, vx = S.V[a], vy = S.V[a + 1], vz = S.V[a + 2]; let hx = S.R[m], hz = S.R[m + 6]; const n = hypot(hx, hz) || 1; hx /= n; hz /= n; const tow = S.tow[i] >= 0 && S.mode[S.tow[i]] ? S.half[S.tow[i] * 3] * 2 : 0;
    return { id: i, x: S.P[a] - vx * l, y: S.P[a + 1] - vy * l, z: S.P[a + 2] - vz * l, vx, vy, vz, hx, hz, len: S.half[a] * 2 + tow * .4, rear: S.half[a] + tow, high: S.half[a + 1] * 2, group: S.group[i] };
  }
  all() { if (LAY.hill) return HC.all(this); const { S } = this.get(), L = [], x = this.at(this.star())?.x ?? 0; for (let i = 0; i < S.NV; i++) if (S.mode[i] && S.spec[i] && (S.dr[i] || S.inv[i]) && abs(S.P[i * 3] - x) < 140) L.push([i, abs(S.P[i * 3] - x) - (S.inv[i] ? 200 : 0) - min(30, hypot(S.V[i * 3], S.V[i * 3 + 2])) * 2]); return L.sort((a, b) => a[1] - b[1]).slice(0, 24).map(q => q[0]); }
  /* ---- what is coming, what has been */
  next(sec) {
    const { S, tape } = this.get(); if (tape.on) { const t = tape.t, L = []; for (const q of tape.bangs) if (q.t > t && q.t < t + sec && q.dv > 4) L.push({ a: q.i, b: q.b ?? -1, t: q.t - t, x: q.x, y: q.y, z: q.z, speed: q.dv * 1.6, mass: q.i >= 0 ? S.mass[q.i] / 2 || 700 : 9000 }); return L.filter(q => q.a >= 0); }
    if (S.time - this.fT > .25 || S.time < this.fT) { /* the simulation's own forecast is right more often, the one here finds more */
      this.fT = S.time; const F = this.F = S.forecast ? S.forecast(4.2).map(q => ({ ...q, sure: min(1, this.sure(q) * 1.5) })) : [], had = new Set(F.map(q => min(q.a, q.b) * 2048 + max(q.a, q.b))); for (const q of this.own(4.2)) if (!had.has(min(q.a, q.b) * 2048 + max(q.a, q.b))) F.push({ ...q, sure: this.sure(q) }); for (const q of F) q.at = S.time + q.t;
    }
    return this.F.filter(q => q.at > S.time && q.at - S.time < sec && q.sure > .1).map(q => ({ ...q, t: q.at - S.time }));
  }
  /* How likely it is. Somebody awake who still has room will brake, and nothing comes of it; a wreck across the lane does not
     get out of the way. The numbers come from docs/tools/forecast.mjs. */
  sure(q) {
    const { S } = this.get(), v = i => hypot(S.V[i * 3], S.V[i * 3 + 2]), need = q.speed / (2 * max(.1, q.t)) * 1.6, two = [q.a, q.b].filter(i => i >= 0); let k = two.some(i => S.inv[i] && v(i) < 2) ? .75 : two.some(i => S.inv[i]) ? .58 : .36; k *= (q.t > 2.3 ? .8 : 1) * (need > 8 ? 1.25 : need > 4 ? 1 : .85);
    for (const [i, j] of [[q.a, q.b], [q.b, q.a]]) { if (!(i >= 0) || S.mode[i] !== LANE || v(i) < 2) continue; const D = S.dr[i], ahead = j >= 0 ? (S.P[j * 3] - S.P[i * 3]) * S.V[i * 3] > 0 : true; if (ahead && D && !D.out && !D.noBrakes) k *= clamp((need - 4) / 5, .05, 1); }
    if (LAY.hill && q.a >= 0 && q.b >= 0 && S.mode[q.a] === LANE && S.mode[q.b] === LANE && S.side[q.a] !== S.side[q.b]) return 0; /* oncoming traffic in a bend only looks like a collision */ return S.hot ? k : k * .1;
  }
  own(sec) {
    const { S } = this.get(), B = this.B ||= Object.fromEntries('id x y z vx vz ax az hx hz mass group'.split(' ').map(k => [k, new Float64Array(S.N)])); let n = 0; const x0 = LAY.hill ? S.scene?.x ?? (this.mid === undefined ? 0 : along(this.mid, this.midz)) : S.scene?.x ?? this.mid ?? 0;
    for (let i = 0; i < S.NV; i++) { const m = S.mode[i]; if (m !== LANE && m !== BODY && !(m && S.spec[i])) continue; const a = i * 3, o = i * 9; if (abs((LAY.hill ? S.sx(i) : S.P[a]) - x0) > 280) continue; const vx = S.V[a], vz = S.V[a + 2], v = hypot(vx, vz), D = S.dr[i]; let br = 0; if (m === LANE) br = S.acc[i]; else if (m === BODY && v > 1) br = S.inv[i] && (!D || D.out) || S.lock[i] ? -6 : clamp(S.acc[i], -8, 2); const k = v > .5 ? br / v : 0, c = abs(S.R[o]), s = abs(S.R[o + 6]);
      B.id[n] = i; B.x[n] = S.P[a]; B.y[n] = S.P[a + 1]; B.z[n] = S.P[a + 2]; B.vx[n] = vx; B.vz[n] = vz; B.ax[n] = vx * k; B.az[n] = vz * k; B.hx[n] = c * S.half[a] + s * S.half[a + 2]; B.hz[n] = s * S.half[a] + c * S.half[a + 2]; B.mass[n] = S.mass[i]; B.group[n] = S.group[i]; n++; }
    B.n = n; return forecast(B, sec);
  }
  past(sec) { const { S, tape } = this.get(), now = tape.on ? tape.t : S.time, L = tape.bangs, out = []; for (let i = L.length - 1; i >= 0; i--) { const q = L[i]; if (q.t > now) continue; if (q.t < now - max(sec, 0) || out.length > 60) break; out.push({ t: q.t, x: q.x, y: q.y, z: q.z, e: min(q.dv, 20), a: q.i, b: q.b ?? -1 }); } return out.reverse(); }
  /* the crews' own director (jet/rescue-view.js), as soon as there is something to direct; until then the vehicles on their way */
  helpShot() { const { rescue: r, S } = this.get(); return r?.active ? r.view(0, S.time) : null; }
  walled(a, b) { return walled(this.get().S, a[0], a[2], b[0], b[2]); }
  help() { const r = this.get().rescue; return r?.active ? r.focus() : null; }
  /* ---- the land */
  ground(x, z) { return LAY.hill ? HC.ground(x, z) : height(x, z); }
  /* from which height a camera's own is counted: over an abyss it hovers at the level of the road */
  level(x, z, q) { return LAY.hill ? HC.level(x, z, q) : height(x, z); }
  axis(x, z) { if (LAY.hill) return HC.axis(x, z); const s = slope(x), l = sqrt(1 + s * s); return [1 / l, s / l]; }
  stand(x, z) { if (LAY.hill) return HC.stand(x, z); const d = abs(z - centre(x)); return d < 5.5 || d > EDGE + .3 && !RAMPS.some(r => { for (let k = 0; k < r.pts.length; k += 5) if (hypot(r.pts[k].x - x, r.pts[k].z - z) < 5) return true; return false; }); }
  /* where there are sound barriers: on the hard shoulder in front of them, or up a ladder behind them, looking over the top */
  spots(x, z, rings) { if (LAY.hill) return HC.spots(x, z, rings); const { S } = this.get(), L = []; if (!S.wallStands) return L; for (const s of [-1, 1]) for (const r of rings) for (const k of [-.9, -.5, .5, .9]) { const X = x + r * k; if (!S.wallStands(X, s)) continue; const a = centre(X) + s * (WALL - .75), b = centre(X) + s * (WALL + .7); L.push([X, height(X, a) + 1.7, a], [X, height(X, b) + 4.1, b]); } return L; }
  far(p) { if (LAY.hill) return HC.far(p); const d = abs(p[2] - centre(p[0])); return abs(p[0]) > END + 30 || d > 67 && p[1] < 36; }
  trees() { /* crowns of the trees along the road, sorted into pieces of 40 m: read once from what has been planted */
    if (this.T) return this.T; if (LAY.hill) return this.T = this.get().W?.hill?.crowns || new Map(); const T = this.T = new Map(), g = this.get().W?.group; let M = null; g?.traverse(o => { if (o.isInstancedMesh && o.material.vertexColors && o.count > 60) M = o; }); if (!M) return T; const e = M.instanceMatrix.array; for (let i = 0; i < M.count; i++) { const o = i * 16, x = e[o + 12], z = e[o + 14], s = hypot(e[o], e[o + 1], e[o + 2]), t = hypot(e[o + 4], e[o + 5], e[o + 6]); if (abs(z - centre(x)) > 90) continue; const k = floor(x / 40); if (!T.has(k)) T.set(k, []); T.get(k).push([x, e[o + 13] + 3.4 * t, z, 2.1 * s, 2.5 * t]); } return T;
  }
  /* only what is anywhere near the action is looked at: numbers of those bodies, renewed whenever the world has moved */
  about() {
    const { S, tape, hero } = this.get(), now = tape.on ? tape.t : S.time; if (this.L && this.Lt === now && this.Lh === hero && this.LS === S) return this.L; const L = this.L ||= []; L.length = 0; this.Lt = now; this.Lh = hero; this.LS = S; if (LAY.hill) return HC.about(this, S, hero, L); const x = this.mid ?? (hero >= 0 ? S.P[hero * 3] : S.scene?.x ?? 0);
    for (let i = 0; i < S.N; i++) if (S.mode[i] && abs(S.P[i * 3] - x) < 190 + S.rad[i]) L.push(i); return L;
  }
  inside(p, pad = .5, ahead = 0, group = -1) {
    const { S } = this.get(), [x, y, z] = p; if (y < this.ground(x, z) + .2) return true;
    for (const i of this.about()) { if (group >= 0 && S.group[i] === group) continue; const a = i * 3, r = S.rad[i] + pad, dx = x - S.P[a] - S.V[a] * ahead, dz = z - S.P[a + 2] - S.V[a + 2] * ahead, dy = y - S.P[a + 1]; if (dx > r || dx < -r || dz > r || dz < -r || dy > r || dy < -r) continue; const m = i * 9, R = S.R; let ok = true; for (let k = 0; k < 3 && ok; k++) { const q = R[m + k] * dx + R[m + 3 + k] * dy + R[m + 6 + k] * dz; if (q < S.lo[a + k] - pad || q > S.hi[a + k] + pad) ok = false; } if (ok) return true; }
    const k = floor(x / 40), T = this.trees(); for (let j = k - 1; j <= k + 1; j++) for (const [a, b, c, r, h] of T.get(j) || []) if ((a - x) ** 2 + (c - z) ** 2 < (r + pad) ** 2 && abs(y - b) < h + pad) return true; return false;
  }
  /* one line over the land and three past whatever stands on it, to the foot, the middle and the roof of what is to be seen */
  ray(a, b, group, ahead = 0) { let n = 0; const x = b[0] - a[0], y = b[1] + .4 - a[1], z = b[2] - a[2]; if (LAY.hill) { if (HC.buried(a, x, y, z)) return 1; } else for (const t of [.06, .16, .3, .46, .62, .78, .92]) if (height(a[0] + x * t, a[2] + z * t) > a[1] + y * t) return 1; for (const u of [-.3, .5, 1.1]) if (this.line1(a, b[0], b[1] + u, b[2], group, ahead)) n++; return n / 3; }
  line1(a, bx, by, bz, group, ahead) {
    const { S } = this.get(), [ax, ay, az] = a, dx = bx - ax, dy = by - ay, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    for (const i of this.about()) {
      if (S.group[i] === group || S.mode[i] === FIXED && THIN.has(S.kind[i])) continue; const o = i * 3, r = S.rad[i], px = ax - S.P[o] - S.V[o] * ahead, pz = az - S.P[o + 2] - S.V[o + 2] * ahead; const u = clamp(-(px * dx + pz * dz) / l2), ex = px + dx * u, ez = pz + dz * u; if (ex * ex + ez * ez > r * r) continue;
      const py = ay - S.P[o + 1], m = i * 9, R = S.R; let t0 = 0, t1 = .97, ok = true; for (let k = 0; k < 3; k++) { const q = R[m + k] * px + R[m + 3 + k] * py + R[m + 6 + k] * pz, v = R[m + k] * dx + R[m + 3 + k] * dy + R[m + 6 + k] * dz; let A = (S.lo[o + k] - q) / v, B = (S.hi[o + k] - q) / v; if (A > B) { const t = A; A = B; B = t; } if (A > t0) t0 = A; if (B < t1) t1 = B; if (t0 > t1) { ok = false; break; } } if (ok) return true;
    }
    const T = this.trees(), k0 = floor((min(ax, bx) - 4) / 40), k1 = floor((max(ax, bx) + 4) / 40); for (let k = k0; k <= k1; k++) for (const [x, y, z, r, h] of T.get(k) || []) { const u = clamp(((x - ax) * dx + (z - az) * dz) / l2); if (hypot(ax + dx * u - x, az + dz * u - z) < r && abs(ay + dy * u - y) < h) return true; } return false;
  }
  /* ---- on board */
  frameOf(i) { const { S, lag } = this.get(); if (!S.mode[i]) return null; const o = S.frameOf(i, lag, this.fr ||= new Float64Array(12)), c = S.cg, a = i * 3, x = [o[0], o[3], o[6]], y = [o[1], o[4], o[7]], z = [o[2], o[5], o[8]]; return { x, y, z, p: [0, 1, 2].map(k => o[9 + k] - x[k] * c[a] - y[k] * c[a + 1] - z[k] * c[a + 2]) }; }
  bolts(i) { const { S } = this.get(); if (!S.spec[i]) return null; const a = i * 3, x0 = S.lo[a] + S.cg[a], x1 = S.hi[a] + S.cg[a], y1 = S.hi[a + 1] + S.cg[a + 1], w = S.hi[a + 2]; return [{ p: [x1 * .15, min(y1 * .62, 1.5), w + .28], look: [1, -.04, -.10], fov: 74 }, { p: [x1 + .12, .62, w * .5], look: [1, .03, 0], fov: 80 }, { p: [x0 * .7, y1 + .32, w * .35], look: [1, -.12, -.05], fov: 72 }, { p: [x1 - .25, y1 * .78 + .15, -w * .8], look: [-1, -.02, .34], fov: 76 }, { p: [x0 - .15, min(y1 * .7, 1.3), -w * .5], look: [-1, -.03, 0], fov: 76 }]; }
  seats(i) {
    const { S } = this.get(); const s = S.spec[i]; if (!s?.seats?.length) return null; const L = s.seats, d = max(0, L.findIndex(q => q.driver)), q = L[d], o = L.findIndex((e, k) => k !== d && abs(e.x - q.x) < .5), r = L.findIndex(e => e.x < q.x - .6), eye = (e, dx, dy, z = e.z) => [e.x + dx, e.y + dy, z];
    const V = [{ name: 'Driver', n: d, p: eye(q, .08, .64), look: [1, -.03, 0], fov: 74 }, { name: 'Dashcam', n: d, p: eye(q, .72, .70, 0), look: [1, -.05, 0], fov: 76 }, { name: 'Passenger', n: o, p: o >= 0 ? eye(L[o], .08, .64) : eye(q, .08, .64, -q.z), look: [1, -.05, q.z > 0 ? .12 : -.12], fov: 76 }]; if (r >= 0) V.push({ name: 'Back seat', n: r, p: eye(L[r], .1, .72, L[r].z * .55), look: [1, -.05, 0], fov: 80 }); return V;
  }
  unharmed(i) { const { S } = this.get(); return S.kj[i] < S.mass[i] * .022 && S.R[i * 9 + 4] > .7; }
  /* ---- one long flight along the queue, there and back */
  line(c, q) {
    if (LAY.hill) return HC.line.call(this, c, q);
    const s = this.s, sc = this.host.get().S.scene, a = sc?.n ? sc.x0 : q.x - 110, b = sc?.n ? sc.x1 : q.x + 110, w = max(90, b - a), side = q.z > centre(q.x) ? 1 : -1; if (!this.shot.name) { this.newShot('line'); this.shot.name = 'line'; s.x = clamp(q.x, a, b); s.d = { x: q.vx > 0 ? -1 : 1, v: 0 }; s.to = s.d.x; } if (s.x > a + w + 12) s.to = -1; if (s.x < a - 12) s.to = 1; const e = s.d; e.x += clamp(s.to - e.x, -c.rt * .35, c.rt * .35); s.x += e.x * c.rt * 11 * (c.speed < .3 ? .5 : 1);
    const P = [s.x, 13 + 2 * sin(c.real * .2), centre(s.x) + side * (8 + 3 * sin(c.real * .13))], X = s.x + e.x * 27; return { pos: P, look: [X, 0, centre(X) + side * (14 + 6 * (1 - abs(e.x)))], fov: 58, stiff: 3, turn: 40, quick: 3, loose: true };
  }
}
