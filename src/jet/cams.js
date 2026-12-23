// Camera styles. "Director" lives in main.js and is untouched; these are other people with cameras.
//   shot(style, c) -> { pos, look, fov, up, cut, tag } or { seat } (an interior camera of the craft)
// c is filled in by main.js every frame: { rt, real, now, speed, pos, vel, f, u, r, agl, focus, first, q, hitP, hitDir, since, side,
// len, aspect, height(x, z), plants(x, z, r), blocked(L, x, z, tx, tz), solid(x, y, z), S, J, cargo, other, smash, cut }.
// The subject moves at 90 m/s and frames are never equally long, so nothing here chases it: a camera is either fixed to the
// ground, or fixed to the subject plus an offset, and only offsets are eased. That is what keeps the picture steady.
export const STYLES = [
  { id: 'doc', name: 'Long lens', hint: 'A patient documentary crew, a very long way off.' }, { id: 'phone', name: 'Bystander', hint: 'Somebody with a phone and no training.' },
  { id: 'news', name: 'News chopper', hint: 'Circling. Always circling.' }, { id: 'action', name: 'Action film', hint: 'Low, close, tilted and in a hurry.' },
  { id: 'cctv', name: 'Security', hint: 'Bolted to a pole. Does not care.' }, { id: 'wreck', name: 'Wreck cam', hint: 'Bolted to a part. The part may leave.' },
  { id: 'seat', name: 'Passengers', hint: 'From seat to seat, then out with the luggage.' }, { id: 'top', name: 'Investigator', hint: 'Straight down, north up, no opinion.' },
  { id: 'take', name: 'One take', hint: 'A single shot from cruise to claim.' }];
const { sin, cos, tan, atan, atan2, hypot, abs, min, max, exp, PI, floor, sqrt } = Math, D = PI / 180, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t, soft = t => { t = clamp(t); return t * t * (3 - 2 * t); }, near = a => atan2(sin(a), cos(a));
const wob = (t, k) => (sin(t * 1.31 + k) + .6 * sin(t * 2.17 + k * 2.3) + .4 * sin(t * 3.73 + k * 4.1)) / 2;
let s = {}; const out = { pos: [0, 0, 0], look: [0, 0, 0], up: [0, 1, 0], fov: 45, cut: false, tag: '', seat: undefined };
export const forget = () => { s = {}; };
export function shot(style, c) {
  if (s.id !== style || c.cut || !s.v || abs(c.now - s.now) > 1.2) s = { id: style, t: 0, at: 0, n: 0, v: {}, key: '', seed: Math.random() * 99 }; const go = c.speed > 0 ? c.rt : 0; s.t += go; s.go = go; s.now = c.now; if (!s.lens) s.lens = 1;
  c.hit = c.first >= 0 && c.now >= c.first; c.K = c.len / 15; c.sp = hypot(c.vel[0], c.vel[2]); if (c.sp > 6 || s.head === undefined) { const h = atan2(c.vel[2], c.vel[0]); s.head = s.head === undefined ? h : s.head + near(h - s.head) * (1 - exp(-c.rt * 2)); } c.eta = c.vel[1] < -4 ? c.agl / -c.vel[1] : 99;
  out.cut = false; out.tag = ''; out.seat = undefined; out.up = [0, 1, 0]; (RUN[style] || RUN.doc)(c); if (s.fresh) { out.cut = true; s.fresh = false; } s.prev = out.pos.slice(); return out;
}
// start a new shot; the same key again just carries on
const cutTo = key => { if (s.key === key) return false; s.key = key; s.at = s.t; s.n++; s.v = {}; s.fresh = true; return true; }, age = () => s.t - s.at;
const ease = (k, x, rate, dt = s.go) => { const v = s.v[k]; return s.v[k] = v === undefined || !Number.isFinite(v) ? x : v + (x - v) * (1 - exp(-dt * rate)); };
const fit = (c, d, part) => clamp(2 * atan(c.len / (2 * part * max(d, 1) * clamp(c.aspect, .5, 1.8))) / D, 1.2, 75); // lens that makes the aircraft fill `part` of the frame
const dist = (a, b) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), face = (c, pos, dx = 0, dy = 0, dz = 0) => { out.pos = pos; out.look = [c.focus[0] + dx, c.focus[1] + dy, c.focus[2] + dz]; };
const tilt = a => { const [x, y, z] = [0, 1, 2].map(k => out.look[k] - out.pos[k]), l = hypot(x, z) || 1; out.up = [-z / l * sin(a), cos(a), x / l * sin(a)]; }; // roll about the line of sight
const sees = (c, a, b, n = 12) => { let w = 0; for (let i = 1; i < n; i++) { const t = i / n, y = mix(a[1], b[1], t) - c.height(mix(a[0], b[0], t), mix(a[2], b[2], t)); if (y < .5) w += 1; } return w; };
// trees standing in the lens or in the line to (tx, tz); r is a crown radius, a tree is about three of those high
const cover = (c, L, P, at) => { let w = 0; const ux = at[0] - P[0], uz = at[2] - P[2], l2 = ux * ux + uz * uz || 1, l = sqrt(l2); for (const [a, b, r] of L) { const d = hypot(a - P[0], b - P[2]); if (d < r + 2.5) w += 70; const t = ((a - P[0]) * ux + (b - P[2]) * uz) / l2; if (t < 0 || t * l > l - r - 3) continue; const e = hypot(P[0] + ux * t - a, P[2] + uz * t - b); if (e > r + 1.5) continue; const y = mix(P[1], at[1], t) - c.height(a, b); if (y < r * 3.2 + .5) w += 9; } return w; };
// a place to stand: tries bearings and distances around (x, z), wants a clear line to `at`, no trees in the lens, nothing solid
function stand(c, x, z, at, { r, az, eye = 2, spread = 2.4, trees = 90 }) {
  const L = c.plants(x, z, min(trees, 140)); let best = null, bs = 1e9; for (const k of [1, .8, 1.25]) for (let i = 0; i < 11; i++) { const o = (i % 2 ? 1 : -1) * Math.ceil(i / 2) / 5 * spread, a = az + o, X = x + cos(a) * r * k, Z = z + sin(a) * r * k, h = c.height(X, Z), P = [X, h + eye, Z], own = r * k > 100 ? L.concat(c.plants(X, Z, 45), c.plants((X + x) / 2, (Z + z) / 2, 45)) : L; let w = abs(o) * 2.2 + abs(k - 1) * 5 + min(130, cover(c, own, P, at)) + sees(c, P, at) * 9 + (h < -.5 ? 40 : 0); if (c.solid(X, h + eye, Z)) w += 90; if (w < bs) { bs = w; best = P; } } return best;
}
function landing(c) { // where it will touch, or did; a replay knows already
  if (c.first >= 0 && c.hitP) { const l = min(26 * c.K, 40); return [c.hitP[0] + cos(c.hitDir) * l * .5, 0, c.hitP[2] + sin(c.hitDir) * l * .5].map((v, i, a) => i === 1 ? c.height(a[0], a[2]) : v); } let t = 0, y = c.agl, v = c.vel[1]; while (y > 0 && t < 7) { t += .05; v -= .15; y += v * .05; } const x = c.pos[0] + c.vel[0] * t, z = c.pos[2] + c.vel[2] * t; return [x, c.height(x, z), z];
}
// keep a moving camera out of the ground, the trees and the buildings; the lift is eased so it never jumps
function air(c, P, floor0 = 1.2) {
  let up = 0; const g = c.height(P[0], P[2]); if (P[1] - g < 26 && c.agl < 90) { if (!s.L || hypot(P[0] - s.Lx, P[2] - s.Lz) > 14) { s.L = c.plants(P[0], P[2], 40); s.Lx = P[0]; s.Lz = P[2]; } for (const [x, z, r] of s.L) { const d = hypot(x - P[0], z - P[2]) - r; if (d < 6) up = max(up, (6 - d) / 6 * min(r * 2.6, 13)); } if (c.solid(P[0], P[1], P[2])) up = max(up, 9); } P[1] = max(P[1], g + floor0 + ease('lift', up, 2.2, c.rt)); return P;
}
const rel = (c, h, a, y, b, wide = 1) => { const C = cos(h), Q = sin(h), w = wide * max(1, 1.3 / c.aspect); return [c.focus[0] + (C * a - Q * b) * w, c.focus[1] + y, c.focus[2] + (Q * a + C * b) * w]; };
const body = (c, a, h, b) => [0, 1, 2].map(k => c.pos[k] + c.f[k] * a + c.u[k] * h + c.r[k] * b);
const big = (S, u) => { const A = new Map(); for (let i = 0; i < S.nt; i++) { const r = u[S.t[i * 3]]; A.set(r, (A.get(r) || 0) + S.area[i]); } return A; };

const RUN = {
  // ---- a tripod on a hill, 300 m away
  doc(c) {
    const K = c.K, far = 300 * sqrt(K); if (c.hit || c.eta < 3.2) { const n = c.q < 13 ? 0 : 1 + floor((c.q - 13) / 11) % 3; if (n ? cutTo('d' + n) : cutTo('hit')) { const at = n ? c.focus : landing(c); s.p = stand(c, at[0], at[2], [at[0], at[1] + 2, at[2]], { r: [far * .62, far * .4, far * .75, far * .3][n], az: (c.hit ? c.hitDir : s.head) + [1.25, 2.4, -1.1, -2.5][n] * (c.side || 1), eye: [15, 19, 12, 16][n], trees: 120 }); } }
    else if (!s.p || s.key !== 'far' + s.leg || dist(s.p, c.focus) > far * 2.1) { s.leg = (s.leg || 0) + 1; cutTo('far' + s.leg); const sd = s.leg % 2 ? 1 : -1, a = max(far * .9, c.sp * 4), x = c.pos[0] + cos(s.head) * a, z = c.pos[2] + sin(s.head) * a; s.p = stand(c, x, z, c.focus, { r: far * .7, az: s.head + sd * 1.35, eye: 4, spread: 1.2 }); }
    const d = dist(s.p, c.focus), t = s.t, part = c.hit ? (c.q < 13 ? .42 : .34 + .02 * age()) : .5, w = d * .0035; face(c, s.p.slice(), wob(t * .7, 1) * w, wob(t * .8, 5) * w, wob(t * .6, 9) * w); out.fov = ease('z', fit(c, d, min(part, .7)), c.hit ? .8 : 1.6, c.rt);
  },
  // ---- a phone at eye height: late, shaky, zoomed too far, then running towards it
  phone(c) {
    const K = c.K, t = s.t, slow = clamp(c.speed * 2.5, .15, 1); s.hand = (s.hand || 0) + s.go * slow; const h = s.hand;
    if (c.hit || c.eta < 3.4) { if (!s.key.startsWith('hit') && cutTo('hit')) { const at = landing(c); s.p = stand(c, at[0], at[2], [at[0], at[1] + 2, at[2]], { r: 52 * sqrt(K), az: (c.hit ? c.hitDir : s.head) + .95 * (c.side || 1), eye: 1.68 }); s.o = [0, 0]; } }
    else if (!s.p || !s.key.startsWith('w') || dist(s.p, c.focus) > 420) { cutTo('w' + (s.leg = (s.leg || 0) + 1)); const a = max(150, c.sp * 2.3), x = c.pos[0] + cos(s.head) * a, z = c.pos[2] + sin(s.head) * a; s.p = stand(c, x, z, c.focus, { r: 60, az: s.head + (s.leg % 2 ? 1.5 : -1.5), eye: 1.68, spread: 1.4 }); }
    if (c.hit && c.q > 3 && s.t > (s.peer || 0)) { s.peer = s.t + 1.6; const far = hypot(c.focus[0] - s.p[0], c.focus[2] - s.p[2]); if (cover(c, c.plants((s.p[0] + c.focus[0]) / 2, (s.p[2] + c.focus[2]) / 2, min(90, far / 2 + 10)), s.p, c.focus) > 8 && cutTo('hit' + s.n)) s.p = stand(c, c.focus[0], c.focus[2], c.focus, { r: 34 * sqrt(K), az: atan2(s.p[2] - c.focus[2], s.p[0] - c.focus[0]), eye: 1.68 }); } // a hedge got in the way: find a gap
    if (c.hit && c.q > 4.5) { const d = hypot(c.focus[0] - s.p[0], c.focus[2] - s.p[2]), stop = 19 * K + 4, v = ease('run', d > stop ? 3.1 : 0, 1.2) * (c.speed > .3 ? 1 : c.speed); if (d > 1) { s.p[0] += (c.focus[0] - s.p[0]) / d * v * s.go; s.p[2] += (c.focus[2] - s.p[2]) / d * v * s.go; } s.step = (s.step || 0) + v * s.go * 2.6; }
    const run = (s.v.run || 0) / 3.1, P = [s.p[0] + wob(h * 1.1, 2) * .05, 0, s.p[2] + wob(h, 4) * .05]; P[1] = c.height(P[0], P[2]) + 1.68 + abs(sin(s.step || 0)) * .075 * run + wob(h * 1.4, 7) * .02; const d = dist(P, c.focus), jolt = c.hit ? exp(-max(0, c.q - .15) * 1.3) : 0, miss = c.hit ? .35 * jolt : clamp(c.sp / max(d, 30), 0, 1.4) * .16;
    const calm = clamp((s.v.z ? 1 / s.v.z : 1) * 1.2, .3, 1), ax = calm * (wob(h * 1.7, 11) * (.03 + miss * .7) + wob(h * 4, 3) * (.004 + .03 * jolt + .006 * run)), ay = calm * (wob(h * 1.5, 17) * (.026 + miss * .5) + wob(h * 4.4, 8) * (.004 + .03 * jolt + .008 * run)), hx = (c.focus[0] - P[0]) / d, hz = (c.focus[2] - P[2]) / d; face(c, P, -hz * ax * d, ay * d, hx * ax * d);
    const Z = [1, 2, 3, 5], want = clamp(62 / fit(c, d, .4), 1, 5), step = Z.reduce((a, b) => abs(b - want) < abs(a - want) ? b : a); if (step !== s.zoom && s.t - (s.zt ?? -9) > 1.6) { s.zoom = step; s.zt = s.t; } out.fov = 62 / ease('z', s.zoom || 1, 7, c.rt); tilt(wob(h * .9, 21) * .05 + .03 * run * sin((s.step || 0) / 2));
  },
  // ---- a gyro mount 170 m out, circling
  news(c) {
    const K = c.K, turn = c.hit ? .055 : .03; cutTo('n'); s.a = (s.a ?? (s.head + 2.2 * (c.side || 1))) + s.go * turn * (c.speed < .3 ? .5 : 1); const R = ease('r', (c.hit ? 125 : 105) * sqrt(K), .25), H = ease('h', c.hit ? 58 : c.agl < 70 ? 40 : 16, .3); const w = max(1, 1.2 / c.aspect), P = [c.focus[0] + cos(s.a) * R * w, c.focus[1] + H, c.focus[2] + sin(s.a) * R * w], g = c.height(P[0], P[2]); P[1] += ease('g', max(0, g + 34 - P[1]), 1, c.rt);
    const d = dist(P, c.focus), b = sin(s.t * 31) * .0004 * d, beat = c.hit ? [.34, .5, .24, .62][floor(c.q / 8) % 4] : [.4, .55][floor(s.t / 9) % 2]; face(c, P, wob(s.t * .5, 3) * .01 * d, b + wob(s.t * .4, 8) * .006 * d, wob(s.t * .45, 6) * .01 * d); out.fov = ease('z', fit(c, d, beat), .7, c.rt); tilt(.035 * sin(s.t * .21)); out.tag = 'LIVE';
  },
  // ---- never more than three seconds, never level
  action(c) {
    const K = c.K, L = c.len; if (c.hit || c.eta < .95) {
      const n = c.q < 4.2 ? 0 : 1 + floor((c.q - 4.2) / 3.1); if (cutTo('a' + n)) { if (!n) { const at = landing(c), h = c.first >= 0 ? c.hitDir : s.head; s.p = stand(c, at[0], at[2], [at[0], at[1] + 2, at[2]], { r: 21 * K, az: h + .62 * (c.side || 1), eye: 1.1, spread: 1.1 }); } else { s.a = s.seed + n * 2.4; const X = [], S = c.S; for (let i = 0; i < 40; i++) X.push(floor(Math.random() * S.nn) * 3); const k = X.filter(i => hypot(S.p[i] - c.focus[0], S.p[i + 2] - c.focus[2]) < 30 * K); const i = k[0] ?? 0; s.o = k.length ? [S.p[i] - c.focus[0], S.p[i + 2] - c.focus[2]].map(v => v * .55) : [0, 0]; } }
      const t = age(); if (!n) { face(c, s.p.slice(), 0, .4, 0); const d = dist(s.p, c.focus); out.fov = ease('z', clamp(fit(c, d, .95), 24, 72), 5, c.rt); tilt(.13 * (c.side || 1)); return; }
      const lo = n % 3 === 0, r = (lo ? 15 : 9.5) * K + 3 - t * 1.5, a = s.a + t * (n % 2 ? .1 : -.1), F = [c.focus[0] + s.o[0], 0, c.focus[2] + s.o[1]]; F[1] = c.height(F[0], F[2]) + 1.1 * K; const P = air(c, [F[0] + cos(a) * r, c.height(F[0] + cos(a) * r, F[2] + sin(a) * r) + (lo ? 4.5 : .75) + t * (lo ? -.5 : .12), F[2] + sin(a) * r], .5); out.pos = P; out.look = F; out.fov = lo ? 40 : 58; tilt((n % 2 ? .16 : -.12) + t * .01); return;
    }
    const failing = c.since < 1e8, n = floor(s.t / (failing ? 2.3 : 3.2)); if (cutTo('f' + n)) s.k = (s.k ?? floor(s.seed)) + 1; const t = age(), sd = c.side || 1, k = s.k % 6, h = s.head, shake = failing ? .05 : .02, q = [wob(s.t * 5, 1), wob(s.t * 5.6, 6), wob(s.t * 4.7, 12)].map(v => v * shake * K);
    let P, ax = [0, 0, 0], roll = 0; if (k === 0) { P = rel(c, h, L * (.95 - t * .12), -L * .14, L * .3 * sd); roll = .16; out.fov = 62; } else if (k === 1) { P = body(c, L * .3, L * .16, L * .13 * sd); ax = c.f.map(v => -v * L * .35); out.fov = 74; roll = -.1; } else if (k === 2) { P = rel(c, h, -L * (.9 - t * .1), -L * .05, -L * .28 * sd); roll = -.14; out.fov = 56; }
    else if (k === 3) { P = rel(c, h, L * .1 + t * 2, L * .05, L * (.95 - t * .06) * sd); roll = .1; out.fov = 44; } else if (k === 4) { P = rel(c, h, L * (1.7 - t * .42), L * .03, L * .07 * sd); roll = .06; out.fov = 40; } else { P = rel(c, h, -L * .35, L * .5 - t * .8, L * .22 * sd); roll = -.2; out.fov = 66; }
    P = air(c, P, 1); face(c, P.map((v, i) => v + q[i]), ...ax); tilt(roll * (k % 2 ? 1 : sd));
  },
  // ---- a box on a pole. It pans in steps if it pans at all
  cctv(c) {
    const K = c.K; if (c.hit || c.eta < 3.6) { const n = c.q < 11 ? 0 : 1 + floor((c.q - 11) / 9) % 3; if (cutTo('c' + n)) { const at = n ? c.focus : landing(c); s.p = stand(c, at[0], at[2], [at[0], at[1] + 1, at[2]], { r: [38, 26, 44, 20][n] * sqrt(K) + 6 * K, az: (c.hit ? c.hitDir : s.head) + [-.8, 1.9, .5, -2.2][n] * (c.side || 1), eye: [7, 5, 9, 4][n] }); s.look = [at[0], at[1] + (n ? 1 : 3), at[2]]; s.cam = 1 + (s.n * 3 + 1) % 7; } out.fov = 68; }
    else { const see = s.p && s.look ? (() => { const a = [0, 1, 2].map(k => s.look[k] - s.p[k]), b = [0, 1, 2].map(k => c.focus[k] - s.p[k]), d = hypot(...b); return (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / hypot(...a) / d > .62 && d < 560; })() : false; if (!s.key.startsWith('p') || !see && age() > .8) { cutTo('p' + s.n); const go = max(70, c.sp * 1.5), x = c.pos[0] + cos(s.head) * go, z = c.pos[2] + sin(s.head) * go, y = max(c.focus[1] + c.vel[1] * 1.5, c.height(x, z) + 4); s.p = stand(c, x, z, [x, y, z], { r: clamp(c.agl * .55, 26 * K, 120), az: s.head + (s.n % 2 ? 1.2 : -1.2), eye: 7, spread: 1 }); s.look = [x, y, z]; s.cam = 1 + (s.n * 3 + 1) % 7; } out.fov = 74; }
    out.pos = s.p.slice(); out.look = s.look.slice(); tilt(.02); out.tag = 'CAM ' + s.cam;
  },
  // ---- three corners of one sheet carry the camera; when that piece has nothing more to show, another one does
  wreck(c) {
    const S = c.S, { p, x0 } = S, gone = c.since < 1e8 || c.hit, late = age() > (c.hit ? 7 : 9); let bad = false; if (s.tri) { const [a, b, d] = s.tri.map(n => n * 3); const e = hypot(p[a] - p[b], p[a + 1] - p[b + 1], p[a + 2] - p[b + 2]), g = hypot(p[a] - p[d], p[a + 1] - p[d + 1], p[a + 2] - p[d + 2]); bad = s.tri.some(n => n >= S.nn) || !(e > .1 && g > .1 && e < 6 * c.K && g < 6 * c.K); }
    if (!s.tri || bad && age() > .6 || late && gone) { // pick: the fin while whole, afterwards large torn-off pieces that are still moving
      const u = S.pieces().slice(0, S.nn), A = big(S, u), all = [...A.values()].reduce((a, b) => a + b, 0), L = [...A].sort((a, b) => b[1] - a[1]), home = L[0][0], free = L.filter(([r, a], i) => i && a > all * .006).slice(0, 7); s.used ||= new Set(); let root = home, bs = -1; if (gone) for (const [r, a] of free) { const v = hypot(S.v[r * 3], S.v[r * 3 + 1], S.v[r * 3 + 2]), far = hypot(S.p[r * 3] - c.focus[0], S.p[r * 3 + 2] - c.focus[2]); if (c.hit && far > 55 * sqrt(c.K)) continue; const w = sqrt(a / all) * 6 + min(v, 40) * .12 - (s.used.has(S.src[r]) ? 5 : 0) + Math.random(); if (w > bs) { bs = w; root = r; } } s.used.add(S.src[root]);
      let best = -1, bw = -1e9; for (let i = 0; i < S.nt; i += 1) { if (u[S.t[i * 3]] !== root || S.area[i] < .02 || S.kind[i] > 4 && S.kind[i] !== 8) continue; const a = S.t[i * 3] * 3; const w = root === home ? (gone && c.hit ? Math.random() * 5 : x0[a + 1] * 1.6 - x0[a] * .35 + (S.kind[i] === 2 ? 2 : 0)) + Math.random() * .5 : Math.random() + S.area[i]; if (w > bw) { bw = w; best = i; } }
      if (best < 0) best = 0; s.tri = [0, 1, 2].map(e => S.t[best * 3 + e]); s.root = root; cutTo('w' + s.n); s.q = null;
    }
    const [a, b, d] = s.tri.map(n => [p[n * 3], p[n * 3 + 1], p[n * 3 + 2]]), sub = (x, y) => x.map((v, k) => v - y[k]), cross = (x, y) => [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], unit = x => { const l = hypot(...x) || 1; return x.map(v => v / l); }, dot = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2], X = unit(sub(b, a)), N = unit(cross(X, sub(d, a))), Y = cross(N, X), o = [0, 1, 2].map(k => (a[k] + b[k] + d[k]) / 3);
    if (!s.q) { // point it at the subject, or along the hull when it sits on the hull, and tighten the bolts
      const mid = c.focus, out0 = dot(sub(o, mid), N) < 0 ? -1 : 1, up = .55 * sqrt(c.K); s.off = [0, 0, out0 * up]; const P = o.map((v, k) => v + N[k] * out0 * up); let to = unit(sub(mid, P)); if (dist(P, mid) < c.len * .9) to = unit(to.map((v, k) => v * .35 + (c.hit ? 0 : c.f[k]) * .9 + N[k] * out0 * .12)); const upw = abs(to[1]) > .93 ? [1, 0, 0] : [0, 1, 0], loc = v => [dot(v, X), dot(v, Y), dot(v, N)]; s.q = { to: loc(to), up: loc(upw) };
    }
    const back = l => [0, 1, 2].map(k => X[k] * l[0] + Y[k] * l[1] + N[k] * l[2]), z = 1 - exp(-c.rt * 16), T = back(s.q.to), U = back(s.q.up), O = back(s.off); for (const [k, v] of [['T', T], ['U', U], ['O', O]]) s.v[k] = s.v[k] ? s.v[k].map((w, i) => w + (v[i] - w) * z) : v; const P = o.map((v, k) => v + s.v.O[k]), g = c.height(P[0], P[2]) + .35; if (P[1] < g) P[1] = g; out.pos = P; out.look = P.map((v, k) => v + s.v.T[k] * 10); out.up = s.v.U; out.fov = 78;
  },
  // ---- the interior cameras in turn, then whoever has just left the aircraft
  seat(c) {
    const P = c.cargo.items.filter(i => i.person && !i.up && i.on); if (c.hit && c.q > 5 && P.length || !c.hit && P.length > 2 && c.since > 6 && floor(s.t / 5) % 3 === 2) {
      const n = floor(s.t / 5.5); if (cutTo('p' + n)) { s.who = P[(floor(s.seed) + n) % P.length]; s.a = s.seed + n * 1.9; } const w = s.who, b = w.p, r = 3.1 + age() * .12, a = s.a + age() * .06, Q = [b[0] + cos(a) * r, b[1] + 1 + .2 * sin(age()), b[2] + sin(a) * r], g = c.height(Q[0], Q[2]) + .5; if (Q[1] < g) Q[1] = g; out.pos = Q; out.look = [b[0], b[1] + .2, b[2]]; out.fov = 52; return; }
    const beat = c.hit ? 0 : c.eta < 2.4 ? 3 : 1 + floor(s.t / 5.2) % 4, i = [0, 0, 1, 2, 1][beat]; cutTo('s' + i); out.seat = i;
  },
  // ---- plan view for the file
  top(c) {
    cutTo('t'); if (s.north === undefined) s.north = c.hit ? c.hitDir : s.head; const K = c.K, H = c.hit ? mix(34, 95, soft((c.q - 5) / 16)) * sqrt(K) : ease('h', c.agl < 60 ? 46 * K : 40 * K, .5), w = max(1, 1.5 / c.aspect), g = c.height(c.focus[0], c.focus[2]), h = ease('H', H, 1.2); const along = c.hit ? sin(max(0, c.q - 21) * .12) * 22 * K : 0, x = c.focus[0] + cos(c.hitDir || 0) * along, z = c.focus[2] + sin(c.hitDir || 0) * along;
    out.pos = [x, max(c.focus[1], g) + h * w, z]; out.look = [x, c.focus[1] - 1, z]; out.up = [cos(s.north), 0, sin(s.north)]; out.fov = 44; out.tag = 'Exhibit A';
  },
  // ---- one camera on a very long wire: distance, bearing and height glide, nothing ever cuts
  take(c) {
    if (s.key !== 't') { cutTo('t'); s.a = s.head + 2.6; } const K = c.K, sd = c.side || 1, q = c.q; let r, y, v = .07, look = 0, fov = 46, want = null;
    if (c.hit) { if (q < 6) { r = mix(17, 13, q / 6); y = 2.6; v = .09; } else if (q < 16) { r = mix(13, 9, (q - 6) / 10); y = mix(2.6, 1.7, (q - 6) / 10); v = .12; } else { const k = soft((q - 16) / 14); r = mix(9, 30, k); y = mix(1.7, 19, k); v = .1; look = 1; } y = y * sqrt(K) + c.height(c.focus[0], c.focus[2]) - c.focus[1]; }
    else if (c.eta < 3) { r = 16; y = mix(-1.2, 1.5, clamp(c.eta / 3)); want = s.head + .75 * sd; fov = 52; } else if (c.since < 7) { r = mix(13, 10, c.since / 7); y = 1.8; want = s.head + 2.3 * sd; } else { r = 19 + 4 * sin(s.t * .13); y = 3.6 + 2.6 * sin(s.t * .19); }
    s.w = (s.w || 0) + ((want === null ? v : clamp(near(want - s.a) * .7, -.55, .55)) - (s.w || 0)) * (1 - exp(-s.go * 1.1)); s.a += s.w * s.go; const R = ease('r', r * K, .75) * max(1, 1.3 / c.aspect), Y = ease('y', y, 1.1), P = air(c, [c.focus[0] + cos(s.a) * R, c.focus[1] + Y, c.focus[2] + sin(s.a) * R], 1); face(c, P, 0, ease('ly', look ? -.5 : .5, .6), 0); out.fov = ease('z', fov, .6, c.rt); tilt(-s.w * .12);
  },
};
