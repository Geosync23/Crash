// Airliner systems: autopilot, engines, hydraulics, and nine ways to lose them. Everything acts through nodes, sheets and
// linkages. Heavier hands than the light jet: slower surfaces, slower engines, more momentum.
import { EXTRA } from '../failures.js';
import { rnd } from '../shell.js';
import { Flight as Base } from '../flight.js';
import { equip } from '../pilot.js';
import { W0, NA, JOINTS, near, at } from './a320-airframe.js';
const clamp = (x, a = -1, b = 1) => x < a ? a : x > b ? b : x;
export const CRUISE = 110; const SETTLE = 12, DICE = ['bank', 'rud', 'rate', 'grip', 'late', 'steep', 'where', 'mix', 'sink', 'roll', 'yaw', 'cut', 'size', 'pop', 'pinL', 'pinR', 'crack'];
export class Flight extends Base {
  constructor(J, ground, opts) {
    super({ ...J, N: J.N, ring: J.ring }, ground); this.J = J; const N = J.N; this.crown(W0 - 3, W0 + 8); this.ref = [W0 - 3, W0 - 2, W0 - 1].flatMap(i => J.ring[i]); this.aft = [W0 + 6, W0 + 7, W0 + 8].flatMap(i => J.ring[i]);
    this.trim = -.03; this.thr = 60000; this.alt = 210; this.R = Object.fromEntries(DICE.map(k => [k, rnd()])); this.state(); if (opts) equip(this, opts, 'a320');
  }
  get kindOf() { return 'a320'; }
  crown(a, b) { const N = this.J.N; this.top = []; this.bot = []; for (let i = a; i < b; i++) { this.top.push(N(i, 0), N(i, 1), N(i, NA - 1)); this.bot.push(N(i, NA / 2), N(i, NA / 2 - 1), N(i, NA / 2 + 1)); } }
  state() { super.state(); this.pr *= 1.8 / 4.3; } // roll rate over this hull's depth
  settle(dt) { // flexing dies away relative to the rigid motion; anything failing or loose is left alone
    const { S, J, f } = this, { p, v, w } = S; if (f.mid || (f.blow && S.time - this.t0.blow < 1.5)) return;
    if (!this.grp || (S.tears !== this.grpT && S.tick % 240 === 0)) { this.grpT = S.tears; const u = Int32Array.from({ length: S.nn }, (_, i) => i), r = i => { while (u[i] !== i) i = u[i] = u[u[i]]; return i; }; for (let t = 0; t < S.nt; t++) { u[r(S.t[t * 3])] = r(S.t[t * 3 + 1]); u[r(S.t[t * 3 + 1])] = r(S.t[t * 3 + 2]); } const m = r(this.ref[0]); this.all = []; for (let i = 0; i < S.nn; i++) if (r(i) === m) this.all.push(i); this.grp = null; }
    const key = (f.wing || '') + (f.fire || '') + (f.tail ? 't' : '') + (f.blow || ''); if (!this.grp || this.grpK !== key) { this.grpK = key; const no = new Set(); if (f.wing) for (const n of J.outer[f.wing]) no.add(n); if (f.fire) for (const n of [...J.eng[f.fire].rs.flat(), ...J.eng[f.fire].inn, ...J.eng[f.fire].P.flat()]) no.add(n); if (f.tail) for (const n of this.lostT) no.add(n); if (f.blow) for (let i = this.blowAt + 1; i < J.ring.length; i++) for (const n of J.ring[i]) no.add(n); this.grp = this.all.filter(i => !no.has(S.src[i])); }
    const G = this.grp; if (G.length < 24) return; /* only a scrap is left where the aircraft is measured: nothing to steady */ let Q = 0, x = 0, y = 0, z = 0, a = 0, b = 0, c = 0; for (const i of G) { const m = 1 / w[i], o = i * 3; Q += m; x += p[o] * m; y += p[o + 1] * m; z += p[o + 2] * m; a += v[o] * m; b += v[o + 1] * m; c += v[o + 2] * m; } if (!Q) return; x /= Q; y /= Q; z /= Q; a /= Q; b /= Q; c /= Q;
    let xx = 0, yy = 0, zz = 0, xy = 0, xz = 0, yz = 0, lx = 0, ly = 0, lz = 0; for (const i of G) { const m = 1 / w[i], o = i * 3, X = p[o] - x, Y = p[o + 1] - y, Z = p[o + 2] - z, A = v[o] - a, B = v[o + 1] - b, C = v[o + 2] - c; xx += m * (Y * Y + Z * Z); yy += m * (X * X + Z * Z); zz += m * (X * X + Y * Y); xy -= m * X * Y; xz -= m * X * Z; yz -= m * Y * Z; lx += m * (Y * C - Z * B); ly += m * (Z * A - X * C); lz += m * (X * B - Y * A); }
    const c0 = yy * zz - yz * yz, c1 = xz * yz - xy * zz, c2 = xy * yz - xz * yy, d = 1 / (xx * c0 + xy * c1 + xz * c2), wx = d * (c0 * lx + c1 * ly + c2 * lz), wy = d * (c1 * lx + (xx * zz - xz * xz) * ly + (xy * xz - xx * yz) * lz), wz = d * (c2 * lx + (xy * xz - xx * yz) * ly + (xx * yy - xy * xy) * lz), k = 1 - Math.exp(-dt * (S.time < 2 ? 60 : SETTLE));
    for (const i of G) { const o = i * 3, X = p[o] - x, Y = p[o + 1] - y, Z = p[o + 2] - z; v[o] += (a + wy * Z - wz * Y - v[o]) * k; v[o + 1] += (b + wz * X - wx * Z - v[o + 1]) * k; v[o + 2] += (c + wx * Y - wy * X - v[o + 2]) * k; }
  }
  // called every 8 physics steps
  step(dt) {
    this.flock?.step(dt);
    if (this.o && this.crew_.run(dt)) return; const { S, J, f, c, R: V } = this; this.state(); if (!this.gone && this.agl < 3.6 + Math.abs(this.r3[1]) * 15 + Math.abs(this.f3[1]) * 17.5 && S.crashed && this.agl < 22) { this.gone = true; this.goneAt = S.time; this.onGone?.(); this.hitV = this.spd; }
    if (!this.gone) this.settle(dt);
    const t = S.time, since = k => t - this.t0[k], hyd = this.hyd ?? 1; let el, ail, rud;
    // guidance
    let climb = clamp((this.alt - this.agl) * .08, -3, 3), bank = clamp(-(this.across - this.lane) * .002 - this.slide * .014 - this.swing * .5, -.3, .3);
    if (f.fuel) { const d = since('fuel'), a = this.agl, sink = 17 + V.steep * 10, flare = 88 + V.late * 20; climb = a > flare ? -Math.min(sink, 3 + d * 6) : -Math.max(V.steep < .45 ? 1.6 : 2 + V.steep * 5, (a - 5) * .24); bank = clamp(-this.swing * .4, -.12, .12) + (a < 60 ? (V.bank - .5) * .5 * Math.min(1, (60 - a) / 40) : 0); }
    if (f.fuel && this.agl < 120 && !this.gone && this.spd > 72) { const u = 1 - dt * (.02 + V.grip * .035); for (let i = 0; i < S.nn; i++) { S.v[i * 3] *= u; S.v[i * 3 + 2] *= u; } } // slats, flaps and spoilers
    if (f.fire && hyd < 1) climb = -15 - V.steep * 10;
    const th = clamp(.075 + (climb - this.vel[1]) * .014 + climb / this.spd, -.32, .23), e = th - this.pitch; if (!this.gone && hyd > .5) this.trim = clamp(this.trim - e * dt * .2, -.25, .25);
    el = clamp(this.trim - e * 2 + this.q * 1.1, -.4, .4); ail = clamp((bank - this.roll) * .9 - this.pr * .5, -.4, .4); rud = clamp(this.r * 1.2 + (this.vel[2] * this.f3[0] - this.vel[0] * this.f3[2]) / this.spd * -.6, -.32, .32);
    if (f.ctl) { this.hyd = clamp(1 - (since('ctl') - 1.5) / 3.5, .05 + V.grip * .5, 1); if (V.mix < .5) rud = (V.rud - .5) * .8 * Math.min(1, since('ctl') / 2); }
    if (f.blow) this.hyd = Math.min(this.hyd ?? 1, clamp(1 - (since('blow') - .4) / 2.5, .05 + V.grip * .4, 1));
    if (f.mid) this.hyd = 0;
    if (f.tail) this.hyd = Math.min(this.hyd ?? 1, .3);
    if (hyd < 1) { el = el * hyd + (1 - hyd) * (V.steep - .3) * .2; ail = ail * hyd * hyd + (1 - hyd) * (V.roll - .5) * .3; }
    const T = Math.max(0, ...Object.keys(this.t0).map(since)); const T0 = f.stall ? 99 : f.blow || f.fire || f.tail ? 3.5 : 5; if (T > T0 && !f.fuel) { el += Math.min(.34, (T - T0) * .075); if (f.ctl) ail += (V.bank - .5) * .3; } // nothing limps on for ever: the nose drops as systems bleed away
    if (T > 7 && !f.fuel && !this.gone && this.vel[1] > -14) { const u = 1 - dt * .3; for (let i = 0; i < J.base.nt; i++) if (S.kind[i] === 1) S.cl[i] *= u; for (const k of 'LR') J.eng[k].on = false; } // spoilers creep out, engines run down
    // jammed surfaces win over whatever the autopilot wants
    if (f.dive) { const d = since('dive'); el = Math.min(.36, d * .16) * (.7 + V.steep * .6); ail = (V.bank - .5) * (V.mix < .4 ? .1 : .5) * Math.min(1, d * .7); rud = 0; }
    if (f.stall) { const d = since('stall'), late = d > 1.9 + V.late * 1.2; el = !late ? -.42 : V.mix > .5 ? .34 : .2; rud = d > 1.8 ? (V.rud < .5 ? -1 : 1) * (.1 + V.yaw * .25) : 0; ail = d > 2.4 ? (V.roll - .5) * .4 : 0; }
    const put = (k, d) => { const q = c[k]; if (q.dead) return; if (q.jam !== undefined) d = q.jam; q.d += clamp(d - q.d, -dt * .9, dt * .9); q.set(q.d); };
    if (!this.gone) { put('elevL', el); put('elevR', el); put('ailR', -ail); put('ailL', ail); put('rud', rud); const fl = f.fuel && this.agl < 130 ? .13 : 0; for (const k of ['flapiR', 'flapiL', 'flapoR', 'flapoL']) put(k, fl); }
    // engines
    this.thr = f.stall ? Math.max(0, this.thr - dt * 60000) : clamp(this.thr + ((this.vc ?? CRUISE) - this.spd) * 5000 * dt, 12000, 150000);
    for (const k of ['L', 'R']) { const E = J.eng[k], want = E.on && !this.gone ? this.thr / 2 : 0; E.thrust += (want - E.thrust) * Math.min(1, dt * (want ? 1.2 : .9)); E.rpm = (E.rpm ?? 1) + ((E.on ? 1 : .12) - (E.rpm ?? 1)) * dt * .5; if (E.thrust < 200) continue; const l = E.rs[2], a = this.avg(E.rs[0], S.p), b = this.avg(E.rs[4], S.p), m = Math.hypot(...[0, 1, 2].map(i => a[i] - b[i])) || 1, j = E.thrust * dt / l.length / m; for (const n of l) for (let i = 0; i < 3; i++) S.v[n * 3 + i] += (a[i] - b[i]) * j * S.w[n]; }
    if (this.gone && t - this.goneAt < 2.5) { const u = 1 - dt * 1.6; for (let i = 0; i < J.base.nt; i++) if (S.kind[i] === 1) S.cl[i] *= u; } // ground spoilers: the weight goes onto the belly
    // one or two production joints were always going to be the first to go
    if (this.gone && f.fuel && !this.split && t - this.goneAt > .15 + V.pop * 1.1) { this.split = true; const ks = V.crack < .25 ? [1, 3] : V.crack < .5 ? [4] : V.crack < .75 ? [2] : V.crack < .88 ? [3] : []; for (const k of ks) { const r = JOINTS[k], done = new Set(); for (let i = r - 2; i <= r + 2; i++) for (const n of [...J.ring[i], ...(J.fl[i] || [])]) for (const b of S.adjB[n]) { if (done.has(b)) continue; const A = S.x0[S.ba[b] * 3], B = S.x0[S.bb[b] * 3], x = S.x0[J.ring[r][0] * 3]; if ((A - x) * (B - x) > 1e-3 || Math.abs(A - B) < .01) continue; done.add(b); const u = S.bt[b] === 1 ? 1 : .04 + V.size * .22; S.fb[b] *= u; S.fy[b] *= u; }
        const aft = k > 2, x = S.x0[J.ring[r][0] * 3], side = (V.yaw < .5 ? -1 : 1) * (3 + V.size * 6), drag = 3 + V.cut * 5, wing = new Set([...J.outer.R, ...J.outer.L]); for (let n = 0; n < S.nn; n++) if ((aft ? S.x0[n * 3] < x : S.x0[n * 3] > x) && !wing.has(S.src[n])) for (let q = 0; q < 3; q++) S.v[n * 3 + q] += this.r3[q] * side - this.f3[q] * (aft ? drag : -1) - (q === 1 ? 2 * V.pop : 0); } } // the end that catches the ground goes its own way
    // engine mounts have fuse pins: a cowl that digs in shears off instead of taking the wing with it
    if (this.gone && t - this.goneAt < 9) for (const k of 'LR') { const E = J.eng[k]; if (E.pin === undefined) { let on = 0; for (const r of E.rs) for (const n of r) if (S.gh[n] > -1e8 && S.p[n * 3 + 1] < S.gh[n] + .1) on++; if (on > 3) E.pin = t + .05 + V['pin' + k] ** 2 * 1.4; } else if (t > E.pin && t < E.pin + .8 && this.spd > 8) { const u = Math.exp(-dt * 9); for (const b of E.py) { S.fb[b] *= u; S.fy[b] *= u; } for (const i of J.sets['pyl' + k]) for (let q = 0; q < 3; q++) for (const b of S.adjB[S.t[i * 3 + q]]) if (S.bt[b] === 0) { S.fb[b] *= 1 - dt * 2.4; S.fy[b] *= 1 - dt * 2.4; } } }
    this.progress(dt, since);
  }
  progress(dt, since = k => this.S.time - this.t0[k]) { // failures in progress
    const { S, J, f, R: V } = this;
    if (f.fire) { const d = since('fire'), E = J.eng[f.fire], r = .5 + V.rate * .5; if (d < 9) { for (const b of E.py) { S.fb[b] *= 1 - dt * r; S.fy[b] *= 1 - dt * r; } for (const i of J.sets['pyl' + f.fire]) for (let k = 0; k < 3; k++) { const n = S.t[i * 3 + k]; for (const b of S.adjB[n]) if (S.bt[b] === 0) { const u = 1 - dt * r * .5; S.fy[b] *= u; S.fb[b] *= u; } S.dmg[n] += dt * .06; } } this.hyd = Math.min(f.ctl || f.blow || f.tail ? this.hyd ?? 1 : 1, clamp(1 - (d - 2 - V.late * 3) / 2.5, V.grip * .4, 1)); }
    if (f.wing && since('wing') < 2.5) this.weaken(J.wing[f.wing], dt, this.at0);
    if (f.tail && since('tail') < 2.6) for (const n of this.cutT) for (const b of S.adjB[n]) { const u = 1 - dt * (S.bt[b] === 2 ? 2.4 : 1.8); S.fy[b] *= u; S.fb[b] *= u; }
  }
  weaken(w, dt, a = 1) { const S = this.S; for (let s = a; s < a + 3; s++) for (const n of w.loops[s]) for (const b of S.adjB[n]) { const u = 1 - dt * (S.bt[b] === 2 ? 2.4 : 1.6); S.fy[b] *= u; S.fb[b] *= u; } }
  // ---- the buttons
  fail(kind) {
    if (this.o) { const own = this.crew_.fail(kind); if (own) return own === 'no' ? null : this.f[kind]; } else if (EXTRA.has(kind)) return null; const { S, J, f, c, R: V } = this, other = k => f[k] === 'L' ? 'R' : 'L'; if (this.gone || f[kind]) return null; let s = null; const pick = () => rnd() < .5 ? 'L' : 'R';
    const cut = (nodes, u, uf, p = 1) => { const done = new Set(); for (const n of nodes) for (const b of S.adjB[n]) if (!done.has(b)) { done.add(b); if (rnd() < p) { const q = S.bt[b] === 2 ? uf : u; S.fb[b] *= q; S.fy[b] *= q; } } };
    if (kind === 'fire') { s = f.wing ? other('wing') : pick(); f.fire = s; J.eng[s].on = false; }
    else if (kind === 'fuel') { f.fuel = s = 'both'; J.eng.L.on = J.eng.R.on = false; }
    else if (kind === 'ctl') { // one aileron flaps free; on the other side a flap runs away and stays there
      f.ctl = s = pick(); const O = s === 'R' ? 'L' : 'R', q0 = c['ail' + s]; q0.dead = true; for (const [b, u] of q0.b) if (q0.hinge.some(h => h[1] === u)) S.on[b] = 0; else { S.fb[b] *= .45; S.fy[b] *= .45; }
      for (const k of V.where < .5 ? ['flapo'] : V.where < .75 ? ['flapi'] : ['flapo', 'flapi']) { const q = c[k + O]; q.jam = .3 + V.steep * .4; for (const [b] of q.b) { S.fb[b] *= 1.6; S.fy[b] *= 1.6; } } c['ail' + O].jam = (V.bank - .3) * .6; }
    else if (kind === 'wing') { s = f.ctl ? other('ctl') : f.fire && rnd() < .5 ? f.fire : pick(); f.wing = s; this.at0 = V.where < .45 ? 1 : V.where < .75 ? 4 : 7; cut([0, 1].flatMap(k => J.wing[s].loops[this.at0 + k]), 1, .25, .5); }
    else if (kind === 'tail') { // the fin, the whole tail cone, or one tailplane
      f.tail = s = pick(); const q = V.where; if (q < .4) { this.cutT = [...J.fin[1], ...J.fin[2]]; this.lostT = J.fin.slice(1).flat(); } else if (q < .75) { const i = at(29.2 + V.cut * 1.4); this.cutT = J.ring.slice(i, i + 2).flat(); this.lostT = [...J.ring.slice(i).flat(), ...J.fin.flat(), ...J.stab.flat()]; } else { this.cutT = J.stabs[s].slice(1, 3).flat(); this.lostT = J.stabs[s].slice(1).flat(); } cut(this.cutT, .4, .4, .5); }
    else if (kind === 'blow') { // a doorway's worth of cabin air leaving through one side
      f.blow = s = pick(); const m = this.blowAt = V.where < .5 ? near(12 - V.where * 13) : near(-3.4 - (V.where - .5) * 17), sd = s === 'R' ? 1 : -1, wrap = .3 + V.size * .65, hi = 1 + V.cut * .5, wide = V.size > .7 ? 2 : 1; for (let i = m - wide; i <= m + wide; i++) for (let a = 0; a < NA; a++) { const n = J.ring[i][a], o = n * 3, g = a / NA * 6.2832, out = Math.max(0, Math.cos(g - sd * hi)); for (const b of S.adjB[n]) { const u = out > .6 ? .05 : rnd() < wrap ? .34 : .7; S.fb[b] *= u; S.fy[b] *= u; } if (out > .4) { const j = (32 + V.steep * 26) * out; for (let k = 0; k < 3; k++) S.v[o + k] += (this.r3[k] * Math.sin(g) + this.u3[k] * Math.cos(g)) * j; S.dmg[n] += .5; } } }
    else if (kind === 'mid') { // dead centre: the hull goes all the way round at the wing box and both wing roots are cut with it
      f.mid = s = pick(); const m = this.blowAt = W0 + 3; this.ref = [m + 4, m + 5, m + 6].flatMap(i => J.ring[i]); this.aft = [m + 11, m + 12, m + 13].flatMap(i => J.ring[i]); this.crown(m + 3, m + 14); this.state(); // from here on "the aircraft" is the aft half
      const done = new Set(), soft = (n, u, uf) => { for (const b of S.adjB[n]) if (!done.has(b)) { done.add(b); const q = S.bt[b] === 2 ? uf : u; S.fb[b] *= q; S.fy[b] *= q; } };
      for (let i = m - 3; i <= m + 3; i++) for (let a = 0; a < NA; a++) { const n = J.ring[i][a], o = n * 3, g = a / NA * 6.2832, core = 1 - Math.abs(i - m) / 4, j = (34 + V.steep * 16) * core * (.7 + rnd() * .6); soft(n, i === m ? .03 : .14 + rnd() * .3, i === m ? .02 : .1); for (let k = 0; k < 3; k++) S.v[o + k] += (this.r3[k] * Math.sin(g) + this.u3[k] * Math.cos(g)) * j + this.f3[k] * (m - i) * 3; S.dmg[n] += .5 * core; S.soot[n] = Math.max(S.soot[n], core * .5); }
      for (const n of J.boxM) soft(n, .05, .02); for (const w of [J.wing.L, J.wing.R]) for (const l of w.loops.slice(1, 3)) for (const n of l) soft(n, .12, .03); }
    else if (kind === 'stall' || kind === 'dive') f[kind] = s = pick();
    this.t0[kind] = S.time; return s;
  }
}
