/* The people at the wheel. Plain data and decisions, no graphics.

     makeDriver(r, mood) -> a driver; r() is the simulation's own random source, mood one of MOODS in traffic.js
     think(S, i, dt)   one look at the road for vehicle i of the simulation: sets S.acc[i] (m/s2 wanted), S.aim[i] (|d| wanted),
                       and asks S.promote(i, why) for real physics as soon as the manoeuvre gets rough
     touched(S, i, dv) called when vehicle i has been hit: the driver now does something, seldom the right thing
     steer(S, i, h)    hands and feet of a vehicle that runs on real physics: S.steer[i], S.gas[i], S.lock[i]

   What they do is one of ACTS; which one is weighted by the style. On a quiet road everyone looks competent.              */
import { LAY } from './lay.js';
import * as HS from './hill-sim.js';
const { abs, max, min, sqrt, sign, atan2, hypot } = Math;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

/* name, share, reaction s, headway s, speed factor, attention lapses per minute, weights of
   [brake well, lock up, look then swerve, swerve blind, freeze, wrong pedal], steering quality 0..1 */
export const STYLES = [
  ['alert', .14, .55, 1.25, 1.0, .3, [5, 0, 5, 0, 0, 0], .92],
  ['commuter', .30, 1.05, .82, 1.02, 2, [4, 3, 2, 2, 1, .2], .6],
  ['tailgater', .15, .85, .42, 1.13, 1.5, [2, 5, 1, 3, .5, .3], .5],
  ['on the phone', .15, 2.0, .95, .97, 7, [1, 4, 0, 4, 2, .6], .4],
  ['nervous', .12, 1.15, 1.35, .90, 1.5, [0, 6, 0, 3, 3, 1.2], .25],
  ['weaver', .08, .7, .5, 1.2, 1, [2, 2, 3, 5, 0, .2], .55],
  ['drowsy', .06, 2.6, 1.05, .96, 9, [1, 3, 0, 3, 4, .6], .35]];
export function pick(weights, r) {
  let s = 0; for (const w of weights) s += w;
  s *= r(); for (let i = 0; i < weights.length; i++) if ((s -= weights[i]) <= 0) return i;
  return weights.length - 1;
}
export function makeDriver(r, M) {
  let sum = 0; for (let i = 0; i < STYLES.length; i++) sum += STYLES[i][1] * M.share[i];
  let q = r() * sum, k = 0; while (k < STYLES.length - 1 && (q -= STYLES[k][1] * M.share[k]) > 0) k++;
  const [name, , react, T, fast, lapse, acts, skill] = STYLES[k];
  return { name, react: react * (.8 + r() * .5) * M.react, T: T * (.85 + r() * .4) * M.T, fast: fast * (.94 + r() * .12) * M.fast, lapse: lapse * M.lapse, acts: M.well === 1 ? acts : acts.map((w, i) => i === 0 || i === 2 ? w * M.well : w), skill, stop: Infinity,
    abs: r() < .5, belt: r() < .86, asleep: false, noBrakes: false, out: false, look: 0, gap: 1e3, vl: 0, away: 0, act: '', till: 0, side: 0, want: 0,
    kick: 0, touches: 0, calmAt: 0, wheel: 0, lag: .12, gain: 1, wave: r() * 6.28, ice: 0 };
}
const ACTS = ['brake', 'lockup', 'dodge', 'swerve', 'freeze', 'gas'];

export function think(S, i, dt) {
  look(S, i, dt); const D = S.dr[i]; if (S.acc[i] < -D.stop) S.acc[i] = -D.stop; /* eighteen wheels and thirty tons */
}
function look(S, i, dt) {
  const D = S.dr[i], t = S.time, r = S.r, v = S.spd[i], L = S.lead, gap = L.gap[i], vl = L.v[i];
  if (D.parked) { S.acc[i] = 0; S.spd[i] = 0; return; }
  if (D.out) { S.acc[i] = D.foot ?? -.6; return; }
  if (D.after === 'halt' && t > D.till) { D.halt = true; act(S, i, 'lockup', 6); }
  if (D.halt) { S.acc[i] = -9.5; return; }
  if (S.slicks.length && S.mode[i] === 1) { /* something on the road: ice, fuel, a ball pit */
    const x = S.P[i * 3], z = S.P[i * 3 + 2]; for (const q of S.slicks) if (D.slid !== q && (LAY.hill ? HS.inSlick(q, x, z) : abs(x - q.x) < q.rx && abs(z - q.z) < q.rz + .6)) { D.slid = q; if (r() < (q.kind === 'ice' ? .85 : .6)) act(S, i, r() < .4 ? 'lockup' : r() < .6 ? 'swerve' : 'brake'); break; } }
  if (D.touches && t > D.till && S.mode[i] === 2 && !(LAY.hill && D.noBrakes)) { S.acc[i] = -3.6; return; }
  const C = S.cond, v0 = S.limit * D.fast * S.kindFast[i] * C.pace * S.slow(i), hot = S.hotFor(i);
  /* eyes: the road ahead is only sampled now and then; in between the driver carries on with the last picture */
  if (D.asleep) { D.gap = 1e3; D.vl = v; }
  else if (t >= D.look) {
    D.gap = gap; D.vl = vl; const y = hot ? S.wary : 0; let next = D.react * (hot ? .65 + r() * .75 : .5) * (1 - .6 * y);
    if (hot && r() < D.lapse / 60 * next * 3 * (1 - y)) next += 1.2 + r() * 2.4;
    if (S.gawk(i) > .3 && r() < .3) next += .6 + r() * 1.1;
    D.look = t + next;
  } else D.gap += (D.vl - v) * dt;
  let g = D.gap, l = D.vl;
  if (!hot || S.calm(i)) { g = gap; l = vl; } /* nothing has gone wrong yet: nobody is caught out by ordinary traffic */
  /* car following: the intelligent driver model */
  const T = D.T * S.head * C.room, s0 = 2.2, dv = v - l, star = s0 + max(0, v * T + v * dv / 5.2), free = 1 - (v / max(1, v0)) ** 4;
  let a = 1.7 * (free - (g < 900 ? (star / max(g, .4)) ** 2 : 0));
  if (D.asleep) { a = .1; D.want += ((D.sway || 1) * .55 + (r() - .5) * .8) * dt; S.aim[i] = S.lane0[i] + D.want; if (S.mode[i] === 1 && abs(D.want) > 2.6) S.promote(i, 'drift'); S.acc[i] = a; return; }
  if (D.noBrakes) { if (LAY.hill && HS.runaway(S, i, D)) return; S.acc[i] = max(a, -.35); if (a < -3 && t > D.till) act(S, i, r() < .7 ? 'swerve' : 'freeze'); return; }
  const need = dv > 0 ? dv * dv / (2 * max(g - .8, .25)) : 0, ttc = dv > .5 ? g / dv : 99;
  if (t < D.till) { S.acc[i] = ACT[D.act]?.(S, i, D, a, need) ?? a; return; }
  if (hot && v > 5 && (need > 4.2 || (ttc < 1.15 && need > 2.2))) { act(S, i, ACTS[pick(D.acts, r)]); S.acc[i] = ACT[D.act](S, i, D, a, need); return; }
  S.acc[i] = clamp(a, hot ? -8 : -6.5, 2.2);
  if (hot && a < -5.2 && v > 4) S.promote(i, 'brake');
}
/* where a panicking hand sends the car: beside the half pipe it is, more often than not, the half pipe */
const flee = (S, i, s, m) => { if (LAY.hill) return HS.flee(S, i, s, m); const d = S.dist(i), r = S.r; if (S.P[i * 3] < -244 && d < 18 && r() < .5) return -3; return clamp(d + s * m, 2, 31); };
/* what the feet do during an act */
const ACT = {
  brake: (S, i, D, a, need) => -clamp(need * 1.25, 4.5, 8.6), lockup: () => -9.5, dodge: (S, i, D, a, need) => -clamp(need * .6, 1, 5), swerve: () => -4.5,
  freeze: () => 0, gas: () => 3.4, hold: (S, i, D) => D.foot, over: () => -2.5, stop: () => -4, leap: () => 2.8 };
export function act(S, i, name, secs) {
  const D = S.dr[i], r = S.r, t = S.time; D.act = name; D.lag = .14; D.gain = 1; D.kick = 0;
  if (name === 'dodge') { const q = S.escape(i, true); if (q) { S.aim[i] = q; D.till = t + 1.8; } else { D.act = 'brake'; D.till = t + 1.2; } }
  else if (name === 'swerve') { const s = r() < .5 ? -1 : 1; S.aim[i] = flee(S, i, s, 2.6 + r() * 2.6); D.till = t + 1.1 + r() * .9; D.gain = 1.5 + (1 - D.skill) * 1.6; D.lag = .1; }
  else if (name === 'freeze') D.till = t + .5 + r() * 1.1;
  else if (name === 'gas') D.till = t + .7 + r() * .8;
  else if (name === 'lockup') { D.till = t + 1.6 + r(); D.kick = (r() - .5) * .16 * (1.3 - D.skill); }
  else D.till = t + .9;
  if (secs) D.till = t + secs;
  D.lockUp = D.act === 'lockup' && !D.abs;
  S.promote(i, name);
}
/* after a knock */
/* those who see it happen: some brake, some swerve, a few find the wrong pedal */
export function alarm(S, x, side, sev) {
  const r = S.r; for (let i = 0; i < S.NV; i++) { const D = S.dr[i]; if (!D || D.out || D.touches || D.parked || D.asleep || S.ramp[i] >= 0 || S.spd[i] < 7 || S.time < D.till || S.mode[i] === 3) continue; if (S.side[i] !== side) continue; const c = (x - S.sx(i)) * S.dir[i]; if (c < -6 || c > S.mood.see) continue;
    if (r() < sev * S.mood.nerve * (1 - .8 * S.wary) * (1 - max(0, c - 20) / (S.mood.see + 15))) { act(S, i, ACTS[pick(D.acts, r)]); if (r() < .35) D.look = S.time + D.react; } } }
export function touched(S, i, dv) {
  const D = S.dr[i], r = S.r, t = S.time; if (!D || D.out) return; D.touches++; D.asleep = false;
  if (dv > 15 || (dv > 9 && r() < .3) || (!D.belt && dv > 9)) { D.out = true; D.foot = r() < .16 ? 2.5 : r() < .4 ? -5 : -.5; D.wheel = (r() - .5) * .5; return; }
  if (t < D.calmAt) return;
  D.calmAt = t + .5; const s = S.neighbour(i) || (r() < .5 ? -1 : 1), q = r();
  if (q < .34) { D.act = 'over'; D.gain = 2.4 + r() * 1.6; D.lag = .30; S.aim[i] = flee(S, i, s, 1.5 + r() * 3); D.till = t + 1.4 + r() * 1.4; }
  else if (q < .56) { D.act = 'swerve'; D.gain = 2; D.lag = .1; S.aim[i] = flee(S, i, s, 3 + r() * 3); D.till = t + 1 + r(); }
  else if (q < .78) { D.act = 'lockup'; D.lockUp = !D.abs; D.kick = s * r() * .3; D.till = t + 1.5 + r() * 1.5; }
  else if (q < .87) { D.act = 'gas'; D.kick = s * r() * .12; D.till = t + .8 + r(); }
  else { D.act = 'hold'; D.foot = -1; D.kick = s * r() * .35; D.till = t + .8 + r(); }
}
export function steer(S, i, h) {
  const D = S.dr[i]; if (!D) return;
  const v = max(1.5, S.along[i]), t = S.time;
  if (D.out) { S.steerA[i] = D.wheel; S.lock[i] = 0; return; }
  let q; const on = t < D.till;
  if (on && (D.act === 'hold' || D.act === 'lockup' || D.act === 'gas')) q = D.kick;
  else {
    const e = S.off(i), look = max(7, v * (D.touches ? .75 : 1.0)), psi = clamp(e / look, -.38, .38);
    q = clamp((on ? D.gain : 1.1) * (psi - S.yawErr[i]) - .10 * S.yawRate[i], -.55, .55) * clamp(13 / v, .32, 1); if (LAY.hill) q += HS.lean(S, i);
  }
  const lag = on ? D.lag : .12, c = S.steerA[i] + clamp((q - S.steerA[i]) * min(1, h / lag), -h * 2.2, h * 2.2);
  S.steerA[i] = c; S.lock[i] = on && D.lockUp ? 1 : 0;
}
