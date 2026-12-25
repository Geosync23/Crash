/* What is different for the simulation (sim.js, drivers.js) when the road winds up a hill. sim.js asks here wherever LAY.hill is true;
   S is always the simulation. On the flat map nothing in this file runs.

     pace(S, i)      how much slower: bends, and trucks that crawl up and hold back coming down       gain(S, i, m)  metres driven -> metres along the centre line
     lanePose, tilt  a vehicle of the lane model on a slope and in a bend                             seen(S, e, i)  a wreck or a thing as other drivers see it, or false
     foot(...)       holding the hill with the pedals: whoever has no brakes, or is out, does not     runaway(S, i, D)  no brakes, downhill
     lean(S, i)      the steering a bend needs                 flee(S, i, side, m)  where a panicking hand aims
     walls(S)        rails, trees and boulders, looked up by place, so that they cost nothing until something comes near
     torn(S, i)      a rail that tears out pulls at the next ones                                     overEdge(...)  forecast: who is about to leave the road
     gone(S, i)      driven off the end of the map (and into a tunnel)                                                                                */
import { across, along, dirAt, height, normal, spot, laneD, LANES, INNER, OUTER, EDGE, END, LAY } from './lay.js';
import { bendAt, gradeAt, bankAt, rise, wide, VMAX, MID, N, RAMP, rampU, rampD, inRamp } from './hill.js';
export { mire, top } from './hill.js';
const { abs, max, min, sin, cos, atan, atan2, sqrt, floor, PI } = Math, G = 9.81, LANE = 1, BODY = 2, SLEEP = 3, FIXED = 4;
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, n3 = new Float64Array(3), p3 = [0, 0, 0];
const load = (S, i) => S.mass[i] + (S.tow[i] >= 0 ? S.mass[S.tow[i]] : 0);

export function pace(S, i) {
  const D = S.dr[i], up = S.dir[i] > 0, s = S.mx[i], base = S.limit * (D?.fast ?? 1) * S.kindFast[i] * S.cond.pace, k = clamp(Math.round(s + MID), 0, N); let v = VMAX[up ? 0 : 1][k] * (.86 + .14 * (D?.fast ?? 1)) * sqrt(S.cond.road / .88);
  if (S.mass[i] > 6000 || S.tow[i] >= 0) { const m = load(S, i), g = gradeAt(s); v = up ? min(v * .95, clamp(3.6e5 / (m * G * (g + .012)), 10, 40)) : min(v * .93, m > 9000 ? 18.5 : 40); }
  return base > v ? v / base : 1;
}
export const gain = (S, i, m) => m / max(.3, 1 - bendAt(S.mx[i]) * S.side[i] * S.lat[i]);
export function lanePose(S, i, p) {
  const a = i * 3, m = i * 9, u = S.dir[i], v = S.spd[i], s = S.mx[i], d = S.side[i] * S.lat[i], o = spot(s, d, p3), { R, P, V, cg } = S, h = dirAt(s) + (u < 0 ? PI : 0) + atan2(S.vlat[i] * S.side[i] * u, max(3, v)), b = bankAt(s);
  p += atan(gradeAt(s) / max(.3, 1 - bendAt(s) * d)) * u; S.head_ = h; S.place(i, o[0], o[1], o[2], -h, p, -atan(b) * u); const cx = cg[a], cy = cg[a + 1], cz = cg[a + 2];
  P[a] = o[0] + R[m] * cx + R[m + 1] * cy + R[m + 2] * cz; P[a + 1] = o[1] + R[m + 3] * cx + R[m + 4] * cy + R[m + 5] * cz; P[a + 2] = o[2] + R[m + 6] * cx + R[m + 7] * cy + R[m + 8] * cz; V[a] = R[m] * v; V[a + 1] = R[m + 3] * v; V[a + 2] = R[m + 6] * v; S.pose(i, false);
}
export const tilt = (S, i) => -atan(bankAt(S.mx[i])) * S.dir[i];
export function seen(S, e, i) {
  const a = i * 3, r = i * 9, { P, R, V, half } = S, s = along(P[a], P[a + 2]), d = across(P[a], P[a + 2]), t = dirAt(s), c = cos(t), n = sin(t); if (abs(d) > wide(s, d < 0 ? -1 : 1) + 2.5 || abs(P[a + 1] - rise(s)) > 5 || abs(s) > END + 60) return false;
  e.x = s; e.hx = abs(R[r] * c + R[r + 6] * n) * half[a] + abs(R[r + 1] * c + R[r + 7] * n) * half[a + 1] + abs(R[r + 2] * c + R[r + 8] * n) * half[a + 2]; e.hz = abs(R[r + 6] * c - R[r] * n) * half[a] + abs(R[r + 7] * c - R[r + 1] * n) * half[a + 1] + abs(R[r + 8] * c - R[r + 2] * n) * half[a + 2]; e.d = abs(d); e.v = V[a] * c + V[a + 2] * n; e.s = d < 0 ? -1 : 1;
  /* across the middle: the other side sees it too */
  if (abs(d) < e.hz) { const q = (S.twin ||= [])[i] ||= {}; q.i = i; q.ghost = 0; q.x = s; q.hx = e.hx; q.hz = e.hz; q.d = -abs(d); q.v = e.v; q.s = -e.s; q.d0 = -abs(d) - e.hz; q.d1 = e.hz - abs(d); S.lists[q.s > 0 ? 0 : 1].push(q); if (S.hot && S.mode[i] !== LANE) S.heat(q.s); }
  return true;
}
export function foot(S, i, T, acc) {
  const j = T >= 0 ? T : i, D = S.dr[j], up = G * S.R[i * 9 + 3]; if (!D || D.out || D.noBrakes || S.inv[i] && D.touches && S.time > D.till + 8) return acc;
  if (T >= 0) return min(0, acc + min(0, up)); if (acc < -6) return acc; const t = S.tow[i]; return acc + up * (up > 0 && t >= 0 ? 1 + S.mass[t] / S.mass[i] : 1);
}
export function runaway(S, i, D) {
  if (S.dir[i] > 0) return false; const s = S.mx[i], v = S.spd[i], t = S.time, u = rampU(s), g = S.lead.gap[i], close = v - S.lead.v[i], heavy = load(S, i) > 3000, body = S.mode[i] !== LANE;
  /* the hill pulls, and the foot has found the other pedal; once off the road only the hill is left */
  const push = v < 27 && abs(S.sd(i)) < EDGE + 2 ? 1.15 : 0; S.acc[i] = body ? push : G * gradeAt(s) * .92 - v * v * 3e-4 + push;
  if (D.ramp === undefined && u > -.6 && u < 0) { D.ramp = S.side[i] === RAMP.side && S.r() < (heavy ? .4 : .3); if (D.ramp && S.lat[i] < laneD(LANES - 1) - 1 && S.room(i, laneD(LANES - 1), 2, 2)) S.aim[i] = laneD(LANES - 1); }
  if (D.ramp && u > -.02 && u < 1) { S.promote(i, 'ramp'); S.aim[i] = rampD(min(1, u + .05)) + min(3.5, u * 30); D.act = ''; D.till = 0; return true; }
  if (!body && v * v * abs(bendAt(s)) > .5 * G * S.cond.road) S.promote(i, 'bend');
  /* past whoever is in the way while there is room, now and then against the traffic; otherwise straight on */
  if (t > D.till && close > 1 && g < 60 && g / close < 3) { const l = S.lat[i] > laneD(0) + 1.8 ? 0 : LANES - 1, d = laneD(l); D.till = t + 1.4; D.act = ''; if (S.room(i, d, 4, 1)) S.aim[i] = d; else if (l === LANES - 1 && S.r() < .3) { S.aim[i] = -laneD(0) + (S.r() - .5); D.till = t + 2.4; S.promote(i, 'swerve'); } else if (S.aim[i] < 0) S.aim[i] = laneD(0); }
  else if (t > D.till && S.aim[i] < 0) S.aim[i] = laneD(0);
  return true;
}
/* what the front wheels have to do for the bend itself; the rest of steer() only corrects */
export function lean(S, i) { const v = max(1.5, S.along[i]), k = bendAt(S.mx[i] + S.dir[i] * min(12, v * .18)) * S.dir[i]; return k * (S.half[i * 3] * 1.25 + .10 * v + .0022 * v * v); }
export const flee = (S, i, s, m) => clamp(S.side[i] * S.sd(i) + s * m, -5.5, OUTER + 3.2);
export function inSlick(q, x, z, more = 0) { const a = q.a ??= dirAt(along(q.x, q.z)), dx = x - q.x, dz = z - q.z, u = dx * cos(a) + dz * sin(a), v = dz * cos(a) - dx * sin(a); return u * u / (q.rx * q.rx) + v * v / ((q.rz + more) * (q.rz + more)) < 1; }
export function slick(S, x, z) { let g = 1; for (const q of S.slicks) if (inSlick(q, x, z)) g = min(g, q.g); return g; }
export function level(S, i) { const a = i * 3, m = i * 9, R = S.R; normal(S.P[a], S.P[a + 2], n3); return R[m + 1] * n3[0] + R[m + 4] * n3[1] + R[m + 7] * n3[2] > .996; }
export function gone(S, i) { const a = i * 3, x = S.P[a], z = S.P[a + 2]; if (abs(x) > 960 || abs(z) > 960) return true; const s = along(x, z); return abs(s) > END + 60 && abs(across(x, z)) < EDGE + 4 && abs(S.P[a + 1] - rise(s)) < 9; }

/* ---- what stands beside the road */
const CELL = 8, key = (a, b) => (a + 512) * 1024 + b + 512;
export function walls(S) {
  const T = S.wallAt ||= (() => { const m = new Map(); for (let i = S.fixed0; i < S.fixed1; i++) if (S.give[i]) for (let a = floor(S.wlo[i * 3] / CELL); a <= floor(S.whi[i * 3] / CELL); a++) for (let b = floor(S.wlo[i * 3 + 2] / CELL); b <= floor(S.whi[i * 3 + 2] / CELL); b++) { const k = key(a, b); m.has(k) ? m.get(k).push(i) : m.set(k, [i]); } return m; })(), { wlo, whi, mode } = S, done = S.met ||= new Int32Array(S.N).fill(-1); let close = 0;
  for (const i of S.order) { if (mode[i] !== BODY) continue; const a = i * 3; for (let p = floor(wlo[a] / CELL); p <= floor(whi[a] / CELL); p++) for (let q = floor(wlo[a + 2] / CELL); q <= floor(whi[a + 2] / CELL); q++) { const L = T.get(key(p, q)); if (!L) continue; for (const j of L) { if (mode[j] !== FIXED || done[j] === i) continue; const b = j * 3; if (wlo[a] > whi[b] || whi[a] < wlo[b] || wlo[a + 2] > whi[b + 2] || whi[a + 2] < wlo[b + 2] || wlo[a + 1] > whi[b + 1] || whi[a + 1] < wlo[b + 1]) continue; done[j] = i; close = max(close, S.pair(i, j)); } } for (let p = floor(wlo[a] / CELL); p <= floor(whi[a] / CELL); p++) for (let q = floor(wlo[a + 2] / CELL); q <= floor(whi[a + 2] / CELL); q++) for (const j of T.get(key(p, q)) || []) done[j] = -1; }
  return close;
}
export function torn(S, i) { const s = S.info[i]; if (s.kind !== 'rail') return; for (const j of [i - 1, i + 1]) if (S.kind[j] === 'rail' && S.mode[j] === FIXED && S.info[j].side === s.side && abs(S.info[j].s - s.s) < 5) S.strain[j] += S.hold[j] * .45; }
/* nobody drives through the rail unannounced: where a straight line from here leaves the road */
export function overEdge(S, a, sec, out) {
  const A = a * 3, { P, V, half, mass } = S, s = along(P[A], P[A + 2]), d = across(P[A], P[A + 2]), t0 = dirAt(s), c = cos(t0), n = sin(t0), vs = V[A] * c + V[A + 2] * n, vd = V[A + 2] * c - V[A] * n, k = bendAt(s); if (abs(d) > EDGE || abs(P[A + 1] - rise(s)) > 5) return;
  for (let t = .3; t < sec; t += .15) { const e = d + vd * t - vs * vs * k * t * t / 2, w = vd - vs * vs * k * t; if (abs(e) + half[A + 2] < EDGE) continue; if (abs(w) < 2.5) return; const x = P[A] + V[A] * t, z = P[A + 2] + V[A + 2] * t; out.push({ a, b: -1, t, x, y: rise(s + vs * t) + 1, z, speed: abs(w), mass: mass[a], w: mass[a] * w * w * .6 / (.6 + t) }); return; }
}
