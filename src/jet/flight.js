// Systems: autopilot, engines, hydraulics, and the ways they fail. Everything acts through nodes, sheets and linkages.
import { H, rnd } from './shell.js';
const clamp = (x, a = -1, b = 1) => x < a ? a : x > b ? b : x, D = Math.PI / 180;
export const CRUISE = 90; const SETTLE = 14;
export class Flight {
  constructor(J, ground) { this.J = J; this.S = J.S; this.g = ground; const N = J.N; this.ref = [3, 4, 5].map(i => i + 5).flatMap(i => J.ring[i]); this.aft = [18, 19, 20].flatMap(i => J.ring[i]); this.top = []; this.bot = []; for (let i = 8; i < 20; i++) { this.top.push(N(i, 0), N(i, 1), N(i, 17)); this.bot.push(N(i, 9), N(i, 8), N(i, 10)); } this.trim = -.02; this.thr = 5200; this.c = Object.fromEntries(J.ctl.map(c => [c.name, c])); this.f = {}; this.t0 = {}; this.alt = 170; this.vis = {}; this.log = []; this.state(); }
  avg(l, A) { let x = 0, y = 0, z = 0; for (const i of l) { x += A[i * 3]; y += A[i * 3 + 1]; z += A[i * 3 + 2]; } const n = l.length; return [x / n, y / n, z / n]; }
  state() {
    const { p, v } = this.S, a = this.avg(this.ref, p), b = this.avg(this.aft, p), t = this.avg(this.top, p), u = this.avg(this.bot, p), n = q => { const l = Math.hypot(...q) || 1; return q.map(x => x / l); }, f = n([0, 1, 2].map(k => a[k] - b[k])), up0 = n([0, 1, 2].map(k => t[k] - u[k])), r = n([f[1] * up0[2] - f[2] * up0[1], f[2] * up0[0] - f[0] * up0[2], f[0] * up0[1] - f[1] * up0[0]]), up = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]], va = this.avg(this.ref, v), vb = this.avg(this.aft, v), vt = this.avg(this.top, v), vu = this.avg(this.bot, v);
    this.f3 = f; this.u3 = up; this.r3 = r; this.pos = [0, 1, 2].map(k => (a[k] + b[k]) / 2); this.vel = [0, 1, 2].map(k => (va[k] + vb[k]) / 2); this.pitch = Math.asin(clamp(f[1])); this.roll = Math.atan2(-r[1], up[1]); this.yaw = Math.atan2(f[2], f[0]); const L = Math.hypot(...[0, 1, 2].map(k => a[k] - b[k])) || 1, dv = [0, 1, 2].map(k => (va[k] - vb[k]) / L); this.q = dv[0] * up[0] + dv[1] * up[1] + dv[2] * up[2]; this.r = dv[0] * r[0] + dv[1] * r[1] + dv[2] * r[2]; const h = [0, 1, 2].map(k => (vt[k] - vu[k]) / 1.8); this.pr = h[0] * r[0] + h[1] * r[1] + h[2] * r[2]; this.spd = Math.hypot(...this.vel); this.agl = this.pos[1] - (this.g ? this.g.height(this.pos[0], this.pos[2]) : 0);
  }
  // Structural damping: flexing relative to the airframe's own rigid motion dies away. Momentum is untouched, and whatever
  // is failing or already torn loose is left alone.
  settle(dt) {
    const { S, J, f } = this, { p, v, w } = S; if (!this.grp || S.tears !== this.grpT && S.tick % 240 === 0) { this.grpT = S.tears; const u = Int32Array.from({ length: S.nn }, (_, i) => i), r = i => { while (u[i] !== i) i = u[i] = u[u[i]]; return i; }; for (let t = 0; t < S.nt; t++) { u[r(S.t[t * 3])] = r(S.t[t * 3 + 1]); u[r(S.t[t * 3 + 1])] = r(S.t[t * 3 + 2]); } const m = r(this.ref[0]); this.all = []; for (let i = 0; i < S.nn; i++) if (r(i) === m) this.all.push(i); this.grp = null; }
    const key = (f.wing || '') + (f.fire || ''); if (!this.grp || this.grpK !== key) { this.grpK = key; const out = f.wing ? J.outer[f.wing] : null, en = f.fire ? new Set(J.eng[f.fire].rs.flat()) : null; this.grp = this.all.filter(i => !(out && out.has(S.src[i])) && !(en && en.has(S.src[i]))); }
    const G = this.grp; let M = 0, x = 0, y = 0, z = 0, a = 0, b = 0, c = 0; for (const i of G) { const m = 1 / w[i], o = i * 3; M += m; x += p[o] * m; y += p[o + 1] * m; z += p[o + 2] * m; a += v[o] * m; b += v[o + 1] * m; c += v[o + 2] * m; } x /= M; y /= M; z /= M; a /= M; b /= M; c /= M;
    let xx = 0, yy = 0, zz = 0, xy = 0, xz = 0, yz = 0, lx = 0, ly = 0, lz = 0; for (const i of G) { const m = 1 / w[i], o = i * 3, X = p[o] - x, Y = p[o + 1] - y, Z = p[o + 2] - z, A = v[o] - a, B = v[o + 1] - b, C = v[o + 2] - c; xx += m * (Y * Y + Z * Z); yy += m * (X * X + Z * Z); zz += m * (X * X + Y * Y); xy -= m * X * Y; xz -= m * X * Z; yz -= m * Y * Z; lx += m * (Y * C - Z * B); ly += m * (Z * A - X * C); lz += m * (X * B - Y * A); }
    const c0 = yy * zz - yz * yz, c1 = xz * yz - xy * zz, c2 = xy * yz - xz * yy, d = 1 / (xx * c0 + xy * c1 + xz * c2), wx = d * (c0 * lx + c1 * ly + c2 * lz), wy = d * (c1 * lx + (xx * zz - xz * xz) * ly + (xy * xz - xx * yz) * lz), wz = d * (c2 * lx + (xy * xz - xx * yz) * ly + (xx * yy - xy * xy) * lz), k = 1 - Math.exp(-dt * (S.time < 2 ? 70 : SETTLE));
    for (const i of G) { const o = i * 3, X = p[o] - x, Y = p[o + 1] - y, Z = p[o + 2] - z; v[o] += (a + wy * Z - wz * Y - v[o]) * k; v[o + 1] += (b + wz * X - wx * Z - v[o + 1]) * k; v[o + 2] += (c + wx * Y - wy * X - v[o + 2]) * k; }
  }
  // called every 8 physics steps
  step(dt) {
    const { S, J, f, c } = this; this.state(); if (!this.gone && this.agl < 1.7 + Math.abs(this.r3[1]) * 6.5 + Math.abs(this.f3[1]) * 6.5 && S.crashed && this.agl < 9) { this.gone = true; this.goneAt = S.time; this.onGone?.(); this.hitV = this.spd; }
    if (!this.gone) this.settle(dt);
    const t = S.time, since = k => t - this.t0[k]; let el, ail, rud, tgt = this.alt; const hyd = this.hyd ?? 1;
    // guidance
    let climb = clamp((tgt - this.agl) * .12, -4, 5), bank = clamp(-(this.pos[2]) * .004 - this.vel[2] * .02 - this.yaw * .6, -.35, .35);
    if (f.fuel) { const d = since('fuel'), a = this.agl; climb = a > 26 ? -Math.min(10, 3 + d * 2.6) : -Math.max(4.5, a * .33); bank = clamp(-this.yaw * .5, -.15, .15); }
    if (f.fire && hyd < 1) climb = -6;
    const th = clamp(.085 + (climb - this.vel[1]) * .016 + climb / this.spd, -.35, .24), e = th - this.pitch; if (!this.gone && hyd > .5) this.trim = clamp(this.trim - e * dt * .25, -.22, .22); el = clamp(this.trim - e * 1.5 + this.q * .55, -.4, .4); ail = clamp((bank - this.roll) * 1.1 - this.pr * .3, -.42, .42); rud = clamp(this.r * .9 + (this.vel[2] * this.f3[0] - this.vel[0] * this.f3[2]) / this.spd * -.6, -.35, .35);
    if (f.ctl) { this.hyd = clamp(1 - (since('ctl') - 1.5) / 3, .12, 1); rud = 0; }
    if (hyd < 1) { el = el * hyd + (1 - hyd) * .05; ail *= hyd * hyd; }
    const put = (k, d) => { const q = c[k]; if (q.dead) return; if (q.jam !== undefined) d = q.jam; q.d += clamp(d - q.d, -dt * 1.6, dt * 1.6); q.set(q.d); };
    if (!this.gone) { put('elevL', el); put('elevR', el); put('ailR', -ail); put('ailL', ail); put('rud', rud); put('flapR', this.flap || 0); put('flapL', this.flap || 0); }
    // engines
    this.thr = clamp(this.thr + (CRUISE - this.spd) * 900 * dt, 1500, 11000); for (const k of ['L', 'R']) { const E = J.eng[k], want = E.on && !this.gone ? this.thr / 2 : 0; E.thrust += (want - E.thrust) * Math.min(1, dt * (want ? 2 : 1.1)); E.rpm = (E.rpm ?? 1) + ((E.on ? 1 : .12) - (E.rpm ?? 1)) * dt * .7; if (E.thrust < 20) continue; const l = E.rs[2], a = this.avg(E.rs[0], S.p), b = this.avg(E.rs[4], S.p), m = Math.hypot(...[0, 1, 2].map(i => a[i] - b[i])) || 1, j = E.thrust * dt / l.length / m; for (const n of l) for (let i = 0; i < 3; i++) S.v[n * 3 + i] += (a[i] - b[i]) * j * S.w[n]; }
    // failures in progress
    if (f.fire) { const d = since('fire'), E = J.eng[f.fire]; if (d < 9) { for (const b of E.py) { S.fb[b] *= 1 - dt * .42; S.fy[b] *= 1 - dt * .42; } for (const i of J.sets['pyl' + f.fire]) for (let k = 0; k < 3; k++) { const n = S.t[i * 3 + k]; for (const b of S.adjB[n]) if (S.bt[b] === 0) { const u = 1 - dt * .4; S.fy[b] *= u; S.fb[b] *= u; } S.dmg[n] += dt * .06; } } this.hyd = clamp(1 - (d - 3) / 2.5, 0, 1); }
    if (f.wing) { const w = J.wing[f.wing], d = since('wing'); if (d < 2.5) this.weaken(w, dt); }
  }
  weaken(w, dt) { const S = this.S; for (let s = 1; s < 4; s++) for (const n of w.loops[s]) for (const b of S.adjB[n]) { const u = 1 - dt * (S.bt[b] === 2 ? 2.4 : 1.5); S.fy[b] *= u; S.fb[b] *= u; } }
  // ---- the buttons
  fail(kind) {
    const { S, J, f, c } = this, side = k => f[k] === 'L' ? 'R' : 'L'; if (this.gone) return null; let s = null;
    if (kind === 'fire') { if (f.fire) return null; s = f.wing === 'L' ? 'R' : 'L'; f.fire = s; J.eng[s].on = false; }
    else if (kind === 'fuel') { if (f.fuel) return null; f.fuel = s = 'both'; J.eng.L.on = J.eng.R.on = false; }
    else if (kind === 'ctl') { if (f.ctl) return null; f.ctl = s = 'R'; const dead = n => { const q = c[n]; q.dead = true; for (const [b, u] of q.b) if (q.hinge.some(h => h[1] === u)) S.on[b] = 0; else { S.fb[b] *= .45; S.fy[b] *= .45; } }; dead('ailR'); const q = c.flapL; q.jam = .62; for (const [b] of q.b) { S.fb[b] *= 1.6; S.fy[b] *= 1.6; } c.ailL.jam = .4; }
    else if (kind === 'wing') { if (f.wing) return null; s = f.ctl ? 'L' : 'R'; f.wing = s; const w = J.wing[s]; for (let k = 1; k < 3; k++) for (const n of w.loops[k]) for (const b of S.adjB[n]) if (S.bt[b] === 2 && rnd() < .5) { S.fb[b] *= .25; S.fy[b] *= .25; } }
    this.t0[kind] = S.time; return s;
  }
}
