// The other aircraft in a mid-air collision: a second complete airframe with its own skin, cabin and people. It flies in on
// rails, homing on the target, and becomes fully physical just before the hulls touch; from then on nodes of the two
// shells push and drag on each other, and both tear.
import * as THREE from 'three';
import { Skin } from './skin.js';
import { Cargo } from './debris.js';
const TAU = Math.PI * 2;
export class Intruder {
  constructor({ craft, scene, world, ground, maps, main, F, len, rr }) {
    this.craft = craft; this.main = main; this.F = F; this.world = world; this.scene = scene; const J = this.J = craft.build(), S = this.S = J.S; S.h = main.h; S.ground = ground; S.time = main.time; S.tick = main.tick; this.len = len;
    // meet at a random part of the target, from the side, never head-on or straight up the tail
    const head = Math.atan2(F.vel[2], F.vel[0]), side = this.side = Math.random() < .5 ? 1 : -1, ang = side * rr(52, 128) * Math.PI / 180, yaw = this.yaw = head + ang, bank = rr(-.5, .5), sp = this.speed = craft.cruise * rr(.95, 1.25), climb = rr(-.1, .1); this.tgo = rr(2.7, 3.3);
    this.aim = [rr(-.32, .34) * len, rr(-.35, .5), 0]; const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(bank, -yaw, climb, 'YZX')), v = new THREE.Vector3(1, 0, 0).applyQuaternion(q).multiplyScalar(sp); this.v = [v.x, v.y, v.z];
    const at = this.where(this.tgo), o = [0, 1, 2].map(k => at[k] - this.v[k] * this.tgo), P = new THREE.Vector3(); for (let i = 0; i < S.nn; i++) { P.fromArray(S.x0, i * 3).applyQuaternion(q); S.p[i * 3] = P.x + o[0]; S.p[i * 3 + 1] = P.y + o[1]; S.p[i * 3 + 2] = P.z + o[2]; for (let k = 0; k < 3; k++) S.v[i * 3 + k] = this.v[k]; } this.c = o;
    this.skin = new Skin(J, scene, world, 0, craft, maps); this.cargo = new Cargo(J, scene, world, world, craft); this.live = false; this.hit = false; this.pairs = new Int32Array(40000); this.pn = 0; this.head = new Int32Array(8192); this.next = new Int32Array(main.maxN); this.gap = Math.max(S.gap, main.gap) * 1.3; this.touched = [0, 0, 0]; this.n = 0; this.T = []; this.A = []; this.topos = []; this.topoDirty = true; this.k = -1; this.save = new Float64Array(S.maxN * 3); this.born = main.time;
  }
  where(t) { const F = this.F, a = this.aim; return [0, 1, 2].map(k => F.pos[k] + F.vel[k] * t + F.f3[k] * a[0] + F.u3[k] * a[1]); }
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
  draw(ox, oy, oz, lag) { const { S, skin, cargo } = this, n = S.nn * 3; if (lag > 0) { this.save.set(S.p.subarray(0, n)); for (let i = 0; i < n; i++) S.p[i] -= S.v[i] * lag; } skin.mesh.position.set(ox, oy, oz); skin.U.uLamp.value = this.hit ? 0 : 1; skin.update(ox, oy, oz); cargo.sync(lag); if (lag > 0) S.p.set(this.save.subarray(0, n)); }
  show(on) { this.skin.mesh.visible = this.cargo.m.visible = on; }
  dispose() { const { skin: k, cargo: c } = this; for (const m of [k.mesh, c.m]) { m.removeFromParent(); m.geometry.dispose(); m.customDepthMaterial.dispose(); m.material.dispose(); } k.tN.dispose(); k.tT.dispose(); c.tex.dispose(); }
}
