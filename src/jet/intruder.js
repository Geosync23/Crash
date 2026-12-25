// The other aircraft in a mid-air collision: a second complete airframe with its own skin, cabin and people. It flies in on
// rails, homing on the target, and becomes fully physical just before the hulls touch; from then on nodes of the two
// shells push and drag on each other, and both tear.
import { retire } from './spare.js';
import * as THREE from 'three';
import { Skin } from './skin.js';
import { Cargo } from './debris.js';
const TAU = Math.PI * 2, span = S => { let z = 0; for (let i = 0; i < S.nn; i++) z = Math.max(z, Math.abs(S.x0[i * 3 + 2])); return z; };
/* ways to meet: heading relative to the target (degrees), climb, speed over cruise, where on the target it aims (lengths ahead, metres up, metres to the side) */
export const MEET = {
  side: { name: 'From the side' }, head: { name: 'Head-on' }, tail: { name: 'Up the tail' }, above: { name: 'Drops on top' }, below: { name: 'Climbs into it' }, clip: { name: 'Wingtip clip' }, drift: { name: 'Drifts together' },
};
function meet(how, { side, rr, len, wide, sp }) {
  switch (how) {
    case 'head': return { ang: side * rr(170, 180), climb: rr(-.04, .04), k: rr(.95, 1.1), aim: [rr(.1, .4), rr(-.5, .6), rr(-.12, .12) * len], tgo: rr(2.8, 3.2) };
    case 'tail': return { ang: rr(-7, 7), climb: rr(-.05, .05), k: rr(1.5, 1.8), aim: [rr(-.45, -.3), rr(-.3, 1), 0], tgo: rr(2.8, 3.4) };
    case 'above': return { ang: rr(-30, 30), climb: rr(-.34, -.22), k: rr(1.02, 1.12), aim: [rr(-.2, .25), rr(.6, 1.4), 0], tgo: rr(2.8, 3.4) };
    case 'below': return { ang: rr(-30, 30), climb: rr(.2, .32), k: rr(1.02, 1.12), aim: [rr(-.2, .25), rr(-1.4, -.6), 0], tgo: rr(2.8, 3.4) };
    case 'clip': return { ang: 180, climb: 0, k: 1, aim: [0, 0, side * (wide - rr(1, 2.6))], tgo: 3, bank: 0 };
    case 'drift': { const c = rr(9, 14); return { ang: -side * Math.atan2(c, sp) * 180 / Math.PI, climb: 0, k: 1, aim: [rr(-.1, .1), rr(-.2, .3), side * (wide - rr(3, 5))], tgo: rr(3.4, 4.2), bank: 0, slow: true }; }
    default: return { ang: side * rr(52, 128), climb: rr(-.1, .1), k: rr(.95, 1.25), aim: [rr(-.32, .34), rr(-.35, .5), 0], tgo: rr(2.7, 3.3) };
  }
}
export class Intruder {
  constructor({ craft, scene, world, ground, maps, main, F, len, rr, how = 'side', reach = 1, plan = null }) {
    this.craft = craft; this.main = main; this.F = F; this.world = world; this.scene = scene; const J = this.J = craft.build(), S = this.S = J.S; S.h = main.h; S.ground = ground; S.time = main.time; S.tick = main.tick; this.len = len;
    // meet at a random part of the target, from the side, never head-on or straight up the tail
    const head = Math.atan2(F.vel[2], F.vel[0]), side = this.side = Math.random() < .5 ? 1 : -1, own = Math.hypot(...F.vel), M = meet(how, { side, rr, len, sp: own, wide: span(S) + span(main) * reach }), yaw = this.yaw = head + M.ang * Math.PI / 180, bank = M.bank ?? rr(-.5, .5), sp = this.speed = (how === 'side' || how === 'head' ? craft.cruise : own) * M.k, climb = M.climb + (how === 'side' ? 0 : F.vel[1] / own * Math.cos(M.ang * Math.PI / 180)); this.how = how; this.tgo = M.tgo;
    this.aim = [M.aim[0] * len, M.aim[1], M.aim[2]]; const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(bank, -yaw, climb, 'YZX')), v = new THREE.Vector3(1, 0, 0).applyQuaternion(q).multiplyScalar(sp); this.v = [v.x, v.y, v.z];
    const at = this.where(this.tgo), o = [0, 1, 2].map(k => at[k] - this.v[k] * this.tgo), P = new THREE.Vector3(); for (let i = 0; i < S.nn; i++) { P.fromArray(S.x0, i * 3).applyQuaternion(q); S.p[i * 3] = P.x + o[0]; S.p[i * 3 + 1] = P.y + o[1]; S.p[i * 3 + 2] = P.z + o[2]; for (let k = 0; k < 3; k++) S.v[i * 3 + k] = this.v[k]; } this.c = o;
    if (this.begin) this.begin({ F, world, ground, craft, plan, main }); this.skin = new Skin(J, scene, world, 0, craft, maps); this.cargo = new Cargo(J, scene, world, world, craft); this.live ||= false; this.hit = false; this.pairs = new Int32Array(40000); this.pn = 0; this.head = new Int32Array(8192); this.next = new Int32Array(main.maxN); this.gap = Math.max(S.gap, main.gap) * 1.3; this.touched = [0, 0, 0]; this.n = 0; this.T = []; this.A = []; this.topos = []; this.topoDirty = true; this.k = -1; this.save = new Float64Array(S.maxN * 3); this.born = main.time; if (this.on) this.where = null;
  }
  where(t) { const F = this.F, a = this.aim; return [0, 1, 2].map(k => F.pos[k] + F.vel[k] * t + F.f3[k] * a[0] + F.u3[k] * a[1] + F.r3[k] * a[2]); }
  step() { // one physics step, in time with the main shell
    const { S, main: M } = this, h = S.h; if (!this.live) { this.tgo -= h; if (S.tick % 8 === 0 && this.tgo > .2) { const at = this.where(this.tgo); for (let k = 0; k < 3; k++) { const w = (at[k] - this.c[k]) / this.tgo; this.v[k] += Math.max(-1.5, Math.min(1.5, w - this.v[k])); } } const [a, b, c] = this.v; for (let i = 0, n = S.nn * 3; i < n; i += 3) { S.p[i] += a * h; S.p[i + 1] += b * h; S.p[i + 2] += c * h; S.v[i] = a; S.v[i + 1] = b; S.v[i + 2] = c; } for (let k = 0; k < 3; k++) this.c[k] += this.v[k] * h; S.time += h; S.tick++; if (this.tgo < .16) this.live = true; return; }
    S.step(); if (S.time - this.born < 40 && !(this.hit && this.apart)) { if (S.tick % 3 === 0) this.near(); if (this.pn) this.push(); }
  }
  near() { // which nodes of one hull are close to which of the other
    const { main: M, S, head, next, pairs } = this, C = 1 / (this.gap * 1.9), r2 = (this.gap * 1.85) ** 2, key = (x, y, z) => ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) & 8191; let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < S.nn; i++) for (let k = 0; k < 3; k++) { const v = S.p[i * 3 + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
    head.fill(-1); const p = M.p, q = S.p; let any = 0; for (let i = 0; i < M.nn; i++) { const a = i * 3, x = p[a], y = p[a + 1], z = p[a + 2]; if (x < lo[0] - 1 || x > hi[0] + 1 || y < lo[1] - 1 || y > hi[1] + 1 || z < lo[2] - 1 || z > hi[2] + 1) continue; any++; const k = key(Math.floor(x * C), Math.floor(y * C), Math.floor(z * C)); next[i] = head[k]; head[k] = i; }
    let n = 0; if (any) for (let j = 0; j < S.nn && n < 39990; j++) { const b = j * 3, X = Math.floor(q[b] * C), Y = Math.floor(q[b + 1] * C), Z = Math.floor(q[b + 2] * C); for (let dx = -1; dx < 2; dx++) for (let dy = -1; dy < 2; dy++) for (let dz = -1; dz < 2; dz++) for (let i = head[key(X + dx, Y + dy, Z + dz)]; i >= 0; i = next[i]) { const a = i * 3, x = q[b] - p[a], y = q[b + 1] - p[a + 1], z = q[b + 2] - p[a + 2]; if (x * x + y * y + z * z < r2 && n < 39990) { pairs[n++] = i; pairs[n++] = j; } } } this.pn = n; this.apart = this.hit && !any && S.time > this.hitAt + 3;
  }
  push() {
    const { main: M, S, pairs, pn, gap } = this, p = M.p, v = M.v, w = M.w, P = S.p, V = S.v, W = S.w; let e = 0, cx = 0, cy = 0, cz = 0, m = 0; for (let q = 0; q < pn; q += 2) { const i = pairs[q], j = pairs[q + 1], a = i * 3, b = j * 3, x = P[b] - p[a], y = P[b + 1] - p[a + 1], z = P[b + 2] - p[a + 2], d = Math.sqrt(x * x + y * y + z * z); if (d > gap || d < 1e-5) continue; const nx = x / d, ny = y / d, nz = z / d, rx = V[b] - v[a], ry = V[b + 1] - v[a + 1], rz = V[b + 2] - v[a + 2], vn = rx * nx + ry * ny + rz * nz, tgt = Math.min((gap - d) * 10, 2); if (vn >= tgt) continue;
      const K = w[i] + W[j], jn = (tgt - vn) / K * .75, tx = rx - vn * nx, ty = ry - vn * ny, tz = rz - vn * nz, t = Math.sqrt(tx * tx + ty * ty + tz * tz) + 1e-6, jt = Math.min(.35 * jn, t / K * .5) / t, ix = nx * jn - tx * jt, iy = ny * jn - ty * jt, iz = nz * jn - tz * jt; v[a] -= ix * w[i]; v[a + 1] -= iy * w[i]; v[a + 2] -= iz * w[i]; V[b] += ix * W[j]; V[b + 1] += iy * W[j]; V[b + 2] += iz * W[j]; M.slp[i] = S.slp[j] = 0; if (vn < -8) { M.dmg[i] += .02; S.dmg[j] += .02; e -= vn; } cx += p[a]; cy += p[a + 1]; cz += p[a + 2]; m++; }
    if (m) { this.touched = [cx / m, cy / m, cz / m]; this.force = e; if (!this.hit) { this.hit = true; this.hitAt = S.time; this.onHit?.(this.touched); } if (e > 60 && M.ev.length < 500) for (let k = 0; k < 2; k++) { const q = (Math.random() * pn / 2 | 0) * 2, i = pairs[q] * 3; M.ev.push([0, p[i], p[i + 1], p[i + 2], v[i], v[i + 1], v[i + 2]]); } }
  }
  get still() { return this.live && this.S.asleep > this.S.nn * .985; }
  draw(ox, oy, oz, lag) { const { S, skin, cargo } = this, n = S.nn * 3; if (lag > 0) { this.save.set(S.p.subarray(0, n)); for (let i = 0; i < n; i++) S.p[i] -= S.v[i] * lag; } skin.mesh.position.set(ox, oy, oz); skin.U.uLamp.value = this.hit ? 0 : 1; skin.update(ox, oy, oz); this.extra?.update(this.F2, this.ts ?? 1, ox, oy, oz); cargo.sync(lag); if (lag > 0) S.p.set(this.save.subarray(0, n)); }
  show(on) { this.skin.mesh.visible = this.cargo.m.visible = on;  if (this.extra) for (const q of this.extra.m || this.extra.mesh ? [this.extra] : this.extra.list || []) { const o = q.m || q.mesh; if (o) o.visible = on; } }
  dispose() { this.S.release?.(); this.cargo.swift?.release(); this.extra?.dispose(); const { skin: k, cargo: c } = this; for (const m of [k.mesh, c.m]) { m.removeFromParent(); m.geometry.dispose(); retire(m.customDepthMaterial, m.material); } k.tN.dispose(); k.tT.dispose(); c.tex.dispose(); }
}

/* An aircraft with a crew of its own, sharing the airport. It is held at its start until the two will arrive together,
   then flies by itself; small pushes along its track keep the appointment. */
export class Traffic extends Intruder {
  constructor(c) { super({ ...c, how: 'side' }); }
  begin({ F, world, ground, craft, plan, main }) {
    const J = this.J, S = this.S; this.plan = plan; S.h = main.h; S.ground = ground; this.F2 = new craft.Flight(J, world, plan.opts); S.time = main.time; S.tick = main.tick; this.F2.place(); this.extra = craft.extras?.(J, this.scene, world) || null; /* its gear is drawn too */ this.live = true; this.tgo = 99; this.held = plan.how === 'cross' || plan.how === 'block'; this.on = true; this.F2.onGone = () => { }; if (plan.how === 'swerve') { const q = this.F2.crew_, w = F.crew_; if (!F.power && q?.P && w?.P?.vapp) q.P = { ...q.P, vapp: w.P.vapp }; this.F2.state(); F.state(); const d = F.f3, B = this.F2, h = Math.hypot(d[0], d[2]), c = d[0] / h, s = d[2] / h, l = (F.pos[0] - B.pos[0]) * c + (F.pos[2] - B.pos[2]) * s, y = F.pos[1] - B.pos[1] + 1; /* side by side from the start */ for (let i = 0; i < S.nn * 3; i += 3) { S.p[i] += c * l; S.p[i + 1] += y; S.p[i + 2] += s * l; } this.F2.state(); } for (const k of [0, 1, 2]) this.v[k] = 0;
  }
  eta(F, at, d) { const t = F.eta && F.goal && F.goal.mode !== 'taxi' ? F.eta(at.x, at.z) : NaN; if (Number.isFinite(t)) return t; const v = Math.hypot(F.vel[0], F.vel[2]); return d / Math.max(v, 1); }
  guide(dt) {
    const { F, F2: B, plan, S } = this, dx = F.pos[0] - B.pos[0], dy = F.pos[1] - B.pos[1], dz = F.pos[2] - B.pos[2], rx = F.vel[0] - B.vel[0], ry = F.vel[1] - B.vel[1], rz = F.vel[2] - B.vel[2], D = Math.hypot(dx, dy, dz), cl = -(dx * rx + dy * ry + dz * rz) / (D || 1), touch = (this.len + this.craft.len) * .32; this.gapD = D; this.tgo = cl > 3 ? Math.max(0, D - touch) / cl : 99; if (D > 220) this.born = S.time;
    if (this.hit && !(plan.how === 'swerve' && S.time < this.hitAt + 1.2) || this.missed || !F.crew && F.gone) return; let a = 0, up = 0, side = 0; const hd = Math.atan2(B.f3[2], B.f3[0]), c = Math.cos(hd), s = Math.sin(hd), P = plan.at;
    if (P) { const da = Math.hypot(P.x - F.pos[0], P.z - F.pos[2]), db = Math.hypot(P.x - B.pos[0], P.z - B.pos[2]), ta = this.F.power ? (da < 14 ? .5 + (this.held ? 0 : Math.max(0, db - 20) / 40) : da / Math.max(this.spd(F) * .55, 3)) : da < 260 ? da / Math.max(this.spd(F), 4) : this.eta(F, P, da), tb = plan.how === 'block' ? db / 8 : db < 160 && !this.held ? db / Math.max(this.spd(B), 4) : this.eta(B, P, db); this.ta = ta; this.tb = tb; const way = (P.x - B.pos[0]) * c + (P.z - B.pos[2]) * s, u = B.vel[0] * c + B.vel[2] * s; /* roll so that what is left of the way takes exactly the time that is left */
      if (this.held) { if (ta <= (plan.how === 'block' ? way / 8 : Math.sqrt(way / 2))) { this.held = false; this.vp = u; } return; } if (way > 0 && ta > .15) { this.vp = Math.max(0, this.vp + Math.max(-6, Math.min(6, 2 * (way - this.vp * ta) / (ta * ta))) * dt); a = Math.max(-9, Math.min(9, (this.vp - u) * 6)); } const ahead = way; if (ahead < -30) this.missed = true; }
    else if (plan.how === 'swerve') { const thr = plan.to, near = Math.hypot(thr.x - F.pos[0], thr.z - F.pos[2]); if (!this.turned && near < (this.len > 25 ? 3300 : 2000)) { this.turned = true; B.goal.runway = thr; } if (this.turned) { const lim = (x, m) => Math.max(-m, Math.min(m, x)), l = dx * c + dz * s, o = -dx * s + dz * c, vl = -(rx * c + rz * s), vo = -(-rx * s + rz * c), vy = -ry, near2 = Math.abs(o) < 40; /* close the gap at a chosen speed on each axis */
      a = lim((lim(l * .25, 7) - vl) * 2, 5); side = lim(((near2 ? Math.sign(o) * 9 : lim(o * .13, 14)) - vo) * 2, 7); up = lim((lim((dy + 1) * .3, near2 ? 4 : 1.6) - vy) * 2, 5); } }
    if (a || up || side) { const X = (a * c - side * s) * dt, Y = up * dt, Z = (a * s + side * c) * dt, v = S.v; for (let i = 0, n = S.nn * 3; i < n; i += 3) { v[i] += X; v[i + 1] += Y; v[i + 2] += Z; } }
  }
  spd(F) { return Math.hypot(F.vel[0], F.vel[2]); }
  step() {
    if (!this.on) return super.step(); const { S } = this, h = S.h; if (S.tick % 8 === 0) { this.F2.state(); this.guide(8 * h); if (!this.held) this.F2.step(8 * h); } if (this.held) { S.time += h; S.tick++; return; }
    S.step(); if (this.gapD < 90 && !(this.hit && this.apart)) { if (S.tick % 3 === 0) this.near(); if (this.pn) this.push(); } if (S.tick % 40 === 0) { const V = this.F2.vel; this.v = [V[0], V[1], V[2]]; }
  }
}
