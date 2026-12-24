// Systems: autopilot, engines, hydraulics, and the ways they fail. Everything acts through nodes, sheets and linkages.
import { EXTRA } from './failures.js';
import { H, rnd } from './shell.js';
import { equip, hire } from './pilot.js';
const clamp = (x, a = -1, b = 1) => x < a ? a : x > b ? b : x, D = Math.PI / 180;
export const CRUISE = 90; const SETTLE = 14;
export class Flight {
  constructor(J, ground, opts) { this.J = J; this.hd = 0; this.hc = 1; this.hs = 0; this.S = J.S; this.g = ground; const N = J.N; this.ref = [3, 4, 5].map(i => i + 5).flatMap(i => J.ring[i]); this.aft = [18, 19, 20].flatMap(i => J.ring[i]); this.top = []; this.bot = []; for (let i = 8; i < 20; i++) { this.top.push(N(i, 0), N(i, 1), N(i, 17)); this.bot.push(N(i, 9), N(i, 8), N(i, 10)); } this.trim = -.02; this.thr = 5200; this.c = Object.fromEntries(J.ctl.map(c => [c.name, c])); this.f = {}; this.t0 = {}; this.alt = 170; this.vis = {}; this.log = []; this.lane = 0; this.R = Object.fromEntries(['bank', 'rud', 'rate', 'grip', 'late', 'steep', 'where', 'mix'].map(k => [k, rnd()])); this.state(); if (opts && new.target === Flight) equip(this, opts, 'light'); }
  hire(opts) { return hire(this, opts, o => equip(this, o, this.kindOf || 'light')); }
  // along the flight's own line whatever its heading: how far to starboard of it, how fast, and how far off its heading
  get across() { return this.pos[2] * this.hc - this.pos[0] * this.hs; } get slide() { return this.vel[2] * this.hc - this.vel[0] * this.hs; } get swing() { const d = this.yaw - this.hd; return this.hd ? Math.atan2(Math.sin(d), Math.cos(d)) : d; }
  avg(l, A) { let x = 0, y = 0, z = 0; for (const i of l) { x += A[i * 3]; y += A[i * 3 + 1]; z += A[i * 3 + 2]; } const n = l.length; return [x / n, y / n, z / n]; }
  state() {
    const { p, v } = this.S, a = this.avg(this.ref, p), b = this.avg(this.aft, p), t = this.avg(this.top, p), u = this.avg(this.bot, p), n = q => { const l = Math.hypot(...q) || 1; return q.map(x => x / l); }, f = n([0, 1, 2].map(k => a[k] - b[k])), up0 = n([0, 1, 2].map(k => t[k] - u[k])), r = n([f[1] * up0[2] - f[2] * up0[1], f[2] * up0[0] - f[0] * up0[2], f[0] * up0[1] - f[1] * up0[0]]), up = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]], va = this.avg(this.ref, v), vb = this.avg(this.aft, v), vt = this.avg(this.top, v), vu = this.avg(this.bot, v);
    this.f3 = f; this.u3 = up; this.r3 = r; this.pos = [0, 1, 2].map(k => (a[k] + b[k]) / 2); this.vel = [0, 1, 2].map(k => (va[k] + vb[k]) / 2); this.pitch = Math.asin(clamp(f[1])); this.roll = Math.atan2(-r[1], up[1]); this.yaw = Math.atan2(f[2], f[0]); const L = Math.hypot(...[0, 1, 2].map(k => a[k] - b[k])) || 1, dv = [0, 1, 2].map(k => (va[k] - vb[k]) / L); this.q = dv[0] * up[0] + dv[1] * up[1] + dv[2] * up[2]; this.r = dv[0] * r[0] + dv[1] * r[1] + dv[2] * r[2]; const h = [0, 1, 2].map(k => (vt[k] - vu[k]) / 1.8); this.pr = h[0] * r[0] + h[1] * r[1] + h[2] * r[2]; this.spd = Math.hypot(...this.vel); this.agl = this.pos[1] - (this.g ? this.g.height(this.pos[0], this.pos[2]) : 0);
  }
  // Structural damping: flexing relative to the airframe's own rigid motion dies away. Momentum is untouched, and whatever
  // is failing or already torn loose is left alone.
  settle(dt) {
    const { S, J, f } = this, { p, v, w } = S; if (f.blow || f.mid) return; if (!this.grp || S.tears !== this.grpT && S.tick % 240 === 0) { this.grpT = S.tears; const u = Int32Array.from({ length: S.nn }, (_, i) => i), r = i => { while (u[i] !== i) i = u[i] = u[u[i]]; return i; }; for (let t = 0; t < S.nt; t++) { u[r(S.t[t * 3])] = r(S.t[t * 3 + 1]); u[r(S.t[t * 3 + 1])] = r(S.t[t * 3 + 2]); } const m = r(this.ref[0]); this.all = []; for (let i = 0; i < S.nn; i++) if (r(i) === m) this.all.push(i); this.grp = null; }
    const key = (f.wing || '') + (f.fire || '') + (f.tail ? 't' : ''); if (!this.grp || this.grpK !== key) { this.grpK = key; const out = f.wing ? J.outer[f.wing] : null, en = f.fire ? new Set(J.eng[f.fire].rs.flat()) : null, tl = f.tail ? new Set([...J.fin.slice(1).flat(), ...J.stab.flat()]) : null; this.grp = this.all.filter(i => !(out && out.has(S.src[i])) && !(en && en.has(S.src[i])) && !(tl && tl.has(S.src[i]))); }
    const G = this.grp; if (G.length < 24) return; /* only a scrap is left where the aircraft is measured: nothing to steady */ let M = 0, x = 0, y = 0, z = 0, a = 0, b = 0, c = 0; for (const i of G) { const m = 1 / w[i], o = i * 3; M += m; x += p[o] * m; y += p[o + 1] * m; z += p[o + 2] * m; a += v[o] * m; b += v[o + 1] * m; c += v[o + 2] * m; } x /= M; y /= M; z /= M; a /= M; b /= M; c /= M;
    let xx = 0, yy = 0, zz = 0, xy = 0, xz = 0, yz = 0, lx = 0, ly = 0, lz = 0; for (const i of G) { const m = 1 / w[i], o = i * 3, X = p[o] - x, Y = p[o + 1] - y, Z = p[o + 2] - z, A = v[o] - a, B = v[o + 1] - b, C = v[o + 2] - c; xx += m * (Y * Y + Z * Z); yy += m * (X * X + Z * Z); zz += m * (X * X + Y * Y); xy -= m * X * Y; xz -= m * X * Z; yz -= m * Y * Z; lx += m * (Y * C - Z * B); ly += m * (Z * A - X * C); lz += m * (X * B - Y * A); }
    const c0 = yy * zz - yz * yz, c1 = xz * yz - xy * zz, c2 = xy * yz - xz * yy, d = 1 / (xx * c0 + xy * c1 + xz * c2), wx = d * (c0 * lx + c1 * ly + c2 * lz), wy = d * (c1 * lx + (xx * zz - xz * xz) * ly + (xy * xz - xx * yz) * lz), wz = d * (c2 * lx + (xy * xz - xx * yz) * ly + (xx * yy - xy * xy) * lz), k = 1 - Math.exp(-dt * (S.time < 2 ? 70 : SETTLE));
    for (const i of G) { const o = i * 3, X = p[o] - x, Y = p[o + 1] - y, Z = p[o + 2] - z; v[o] += (a + wy * Z - wz * Y - v[o]) * k; v[o + 1] += (b + wz * X - wx * Z - v[o + 1]) * k; v[o + 2] += (c + wx * Y - wy * X - v[o + 2]) * k; }
  }
  // called every 8 physics steps
  step(dt) {
    this.flock?.step(dt);
    if (this.o && this.crew_.run(dt)) return; const { S, J, f, c } = this; this.state(); if (!this.gone && this.agl < 1.7 + Math.abs(this.r3[1]) * 6.5 + Math.abs(this.f3[1]) * 6.5 && S.crashed && this.agl < 9) { this.gone = true; this.goneAt = S.time; this.onGone?.(); this.hitV = this.spd; }
    if (!this.gone) this.settle(dt);
    const t = S.time, since = k => t - this.t0[k]; let el, ail, rud, tgt = this.alt; const hyd = this.hyd ?? 1;
    // guidance
    let climb = clamp((tgt - this.agl) * .12, -4, 5), bank = clamp(-(this.across - this.lane) * .004 - this.slide * .02 - this.swing * .6, -.35, .35);
    if (f.fuel) { const d = since('fuel'), a = this.agl; const V = this.R, sink = 15 + V.steep * 9; climb = a > 34 ? -Math.min(sink, 4 + d * 6) : -Math.max(V.steep < .4 ? 1.8 : 3 + V.steep * 5, a * .42); bank = clamp(-this.swing * .5, -.15, .15) + (a < 45 ? (V.bank - .5) * .75 * Math.min(1, (45 - a) / 30) : 0); }
    if (f.fuel && this.agl < 95 && !this.gone && this.spd > 60) { const u = 1 - dt * (.02 + this.R.grip * .035); for (let i = 0; i < S.nn; i++) { S.v[i * 3] *= u; S.v[i * 3 + 2] *= u; } } // full flap and spoiler
    if (f.fire && hyd < 1) climb = -13 - this.R.steep * 8;
    if (f.stall) climb = 0;
    const th = clamp(.085 + (climb - this.vel[1]) * .016 + climb / this.spd, -.35, .24), e = th - this.pitch; if (!this.gone && hyd > .5) this.trim = clamp(this.trim - e * dt * .25, -.22, .22); el = clamp(this.trim - e * 1.5 + this.q * .55, -.4, .4); ail = clamp((bank - this.roll) * 1.1 - this.pr * .3, -.42, .42); rud = clamp(this.r * .9 + (this.vel[2] * this.f3[0] - this.vel[0] * this.f3[2]) / this.spd * -.6, -.35, .35);
    if (f.ctl) { this.hyd = clamp(1 - (since('ctl') - 1.5) / 3, .05 + this.R.grip * .5, 1); rud = this.R.mix < .45 ? (this.R.rud - .5) * .7 : 0; }
    if (f.blow) this.hyd = Math.min(this.hyd ?? 1, clamp(1 - (since('blow') - .4) / 2, .05 + this.R.grip * .45, 1));
    if (f.mid) this.hyd = 0;
    if (f.tail) this.hyd = Math.min(this.hyd ?? 1, .3);
    if (hyd < 1) { el = el * hyd + (1 - hyd) * (this.R.steep - .35) * .22; ail *= hyd * hyd; }
    const T = Math.max(0, ...Object.keys(this.t0).map(since)); if (T > 5 && !f.fuel) { el += Math.min(.3, (T - 5) * .05); if (f.ctl) ail += (this.R.bank - .5) * .3; } // nothing limps on for ever: the nose drops as systems bleed away
    // jammed surfaces win over whatever the autopilot wants
    if (f.dive) { const d = since('dive'); el = Math.min(.36, d * .22) * (.75 + this.R.steep * .5); ail = (this.R.bank - .5) * (this.R.mix < .5 ? .1 : .42) * Math.min(1, d); rud = 0; }
    if (f.stall) { const d = since('stall'), late = d > 2 + this.R.late * 1.2; el = !late ? -.42 : this.R.mix > .5 ? .22 : .05; rud = d > 1.6 ? (this.R.rud < .5 ? -1 : 1) * (.12 + this.R.steep * .25) : 0; ail = 0; }
    const put = (k, d) => { const q = c[k]; if (q.dead) return; if (q.jam !== undefined) d = q.jam; q.d += clamp(d - q.d, -dt * 1.6, dt * 1.6); q.set(q.d); };
    if (!this.gone) { put('elevL', el); put('elevR', el); put('ailR', -ail); put('ailL', ail); put('rud', rud); put('flapR', this.flap || 0); put('flapL', this.flap || 0); }
    // engines
    this.thr = f.stall ? Math.max(0, this.thr - dt * 6000) : clamp(this.thr + ((this.vc ?? CRUISE) - this.spd) * 900 * dt, 1500, 11000); for (const k of ['L', 'R']) { const E = J.eng[k], want = E.on && !this.gone ? this.thr / 2 : 0; E.thrust += (want - E.thrust) * Math.min(1, dt * (want ? 2 : 1.1)); E.rpm = (E.rpm ?? 1) + ((E.on ? 1 : .12) - (E.rpm ?? 1)) * dt * .7; if (E.thrust < 20) continue; const l = E.rs[2], a = this.avg(E.rs[0], S.p), b = this.avg(E.rs[4], S.p), m = Math.hypot(...[0, 1, 2].map(i => a[i] - b[i])) || 1, j = E.thrust * dt / l.length / m; for (const n of l) for (let i = 0; i < 3; i++) S.v[n * 3 + i] += (a[i] - b[i]) * j * S.w[n]; }
    this.progress(dt, since);
  }
  progress(dt, since = k => this.S.time - this.t0[k]) { // failures in progress
    const { S, J, f } = this;
    if (f.fire) { const d = since('fire'), E = J.eng[f.fire]; if (d < 9) { for (const b of E.py) { S.fb[b] *= 1 - dt * .42; S.fy[b] *= 1 - dt * .42; } for (const i of J.sets['pyl' + f.fire]) for (let k = 0; k < 3; k++) { const n = S.t[i * 3 + k]; for (const b of S.adjB[n]) if (S.bt[b] === 0) { const u = 1 - dt * .4; S.fy[b] *= u; S.fb[b] *= u; } S.dmg[n] += dt * .06; } } this.hyd = Math.min(f.ctl || f.blow || f.tail ? this.hyd ?? 1 : 1, clamp(1 - (d - 2 - this.R.late * 3) / 2.5, this.R.grip * .45, 1)); }
    if (f.wing) { const w = J.wing[f.wing], d = since('wing'); if (d < 2.5) this.weaken(w, dt, this.at0); }
    if (f.tail && since('tail') < 2.2) for (const n of this.cutT) for (const b of S.adjB[n]) { const u = 1 - dt * (S.bt[b] === 2 ? 2.6 : 1.9); S.fy[b] *= u; S.fb[b] *= u; }
  }
  weaken(w, dt, at = 1) { const S = this.S; for (let s = at; s < at + 3; s++) for (const n of w.loops[s]) for (const b of S.adjB[n]) { const u = 1 - dt * (S.bt[b] === 2 ? 2.4 : 1.5); S.fy[b] *= u; S.fb[b] *= u; } }
  // ---- the buttons
  fail(kind) {
    if (this.o) { const own = this.crew_.fail(kind); if (own) return own === 'no' ? null : this.f[kind]; } else if (EXTRA.has(kind)) return null; const { S, J, f, c } = this, side = k => f[k] === 'L' ? 'R' : 'L'; if (this.gone) return null; let s = null;
    const pick = () => rnd() < .5 ? 'L' : 'R', V = this.R;
    if (kind === 'fire') { if (f.fire) return null; s = f.wing ? side('wing') : pick(); f.fire = s; J.eng[s].on = false; }
    else if (kind === 'fuel') { if (f.fuel) return null; f.fuel = s = 'both'; J.eng.L.on = J.eng.R.on = false; }
    else if (kind === 'ctl') { if (f.ctl) return null; f.ctl = s = pick(); const O = s === 'R' ? 'L' : 'R', dead = n => { const q = c[n]; q.dead = true; for (const [b, u] of q.b) if (q.hinge.some(h => h[1] === u)) S.on[b] = 0; else { S.fb[b] *= .45; S.fy[b] *= .45; } }; dead('ail' + s); const q = c['flap' + O]; q.jam = .3 + V.steep * .4; for (const [b] of q.b) { S.fb[b] *= 1.6; S.fy[b] *= 1.6; } c['ail' + O].jam = (V.bank - .3) * .6; }
    else if (kind === 'wing') { if (f.wing) return null; s = f.ctl ? side('ctl') : pick(); f.wing = s; this.at0 = V.where < .6 ? 1 : V.where < .85 ? 4 : 6; const w = J.wing[s]; for (let k = this.at0; k < this.at0 + 2; k++) for (const n of w.loops[k]) for (const b of S.adjB[n]) if (S.bt[b] === 2 && rnd() < .5) { S.fb[b] *= .25; S.fy[b] *= .25; } }
    else if (kind === 'tail') { if (f.tail) return null; f.tail = s = pick(); const low = V.where < .5; this.cutT = low ? [...J.fin[1], ...J.fin[2]] : V.where < .75 ? [...J.fin[4], ...J.fin[5], ...J.stab[5]] : J.stab.slice(s === 'L' ? 2 : 6, s === 'L' ? 5 : 9).flat(); for (const n of this.cutT) for (const b of S.adjB[n]) if (rnd() < .5) { S.fb[b] *= .4; S.fy[b] *= .4; } }
    else if (kind === 'blow') { // a pressure bulkhead's worth of cabin air leaving through one side
      if (f.blow) return null; f.blow = s = pick(); const m = 6 + (V.where * 5 | 0) + (V.where > .5 ? 5 : 0), sd = s === 'R' ? 1 : -1, wrap = .35 + V.steep * .65; this.blowAt = m; for (let i = m - 1; i <= m + 1; i++) for (let a = 0; a < 18; a++) { const n = J.ring[i][a], o = n * 3, ang = a / 18 * 6.2832, out = Math.max(0, Math.cos(ang - sd * 1.15)); for (const b of S.adjB[n]) { const u = out > .55 ? .06 : rnd() < wrap ? .34 : .7; S.fb[b] *= u; S.fy[b] *= u; } if (out > .35) { const j = (26 + V.steep * 22) * out; S.v[o + 1] += this.u3[1] * Math.cos(ang) * j; for (let k = 0; k < 3; k++) S.v[o + k] += (this.r3[k] * Math.sin(ang) + (k === 1 ? 0 : this.u3[k] * Math.cos(ang))) * j; S.dmg[n] += .5; } } }
    else if (kind === 'mid') { // dead centre: the hull goes all the way round at the wing box and both wing roots are cut with it
      if (f.mid) return null; f.mid = s = pick(); const X = S.x0, wx = X[J.wing.R.loops[0][2] * 3]; let m = 0; J.ring.forEach((r, i) => { if (Math.abs(X[r[0] * 3] - wx) < Math.abs(X[J.ring[m][0] * 3] - wx)) m = i; }); this.blowAt = m; const N = J.N; this.ref = [m + 3, m + 4, m + 5].flatMap(i => J.ring[i]); this.top = []; this.bot = []; for (let i = m + 3; i < 20; i++) { this.top.push(N(i, 0), N(i, 1), N(i, 17)); this.bot.push(N(i, 9), N(i, 8), N(i, 10)); } this.state(); // from here on "the aircraft" is the half with the engines
      const cut = new Set(), soft = (n, u, uf) => { for (const b of S.adjB[n]) { if (cut.has(b)) continue; cut.add(b); const q = S.bt[b] === 2 ? uf : u; S.fb[b] *= q; S.fy[b] *= q; } };
      for (let i = m - 2; i <= m + 2; i++) for (let a = 0; a < 18; a++) { const n = J.ring[i][a], o = n * 3, ang = a / 18 * 6.2832, core = 1 - Math.abs(i - m) / 3, j = (30 + V.steep * 14) * core * (.7 + rnd() * .6); soft(n, i === m ? .03 : .16 + rnd() * .3, i === m ? .02 : .12); for (let k = 0; k < 3; k++) S.v[o + k] += (this.r3[k] * Math.sin(ang) + this.u3[k] * Math.cos(ang)) * j + this.f3[k] * (m - i) * 3; S.dmg[n] += .5 * core; S.soot[n] = Math.max(S.soot[n], core * .5); }
      for (const w of [J.wing.L, J.wing.R]) for (const l of w.loops.slice(1, 3)) for (const n of l) soft(n, .12, .03); }
    else if (kind === 'stall') { if (f.stall) return null; f.stall = s = pick(); }
    else if (kind === 'dive') { if (f.dive) return null; f.dive = s = pick(); }
    this.t0[kind] = S.time; return s;
  }
}
