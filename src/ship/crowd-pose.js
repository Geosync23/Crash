// How a figure on its feet holds itself: joint angles for standing, walking, running, stumbling, shoving, reaching, crouching, lying,
// getting up and climbing, worked out from what the person is doing and how fast they really move. Nothing is played back.
//
// The feet come first: while a foot is on the deck it moves backwards under the hip exactly as fast as the hip moves forwards, in
// whatever direction the person is being pushed, and the knee follows from hip and foot. So nobody skates. All angles then run through a
// spring per joint (P.j), which is what blends one doing into the next.
//
//   upright(P, U, dt)      somebody on deck: P.r feet, P.f facing, P.gx, P.gz speed, P.ev, P.act ... U: which way is up for them
//   afloat(P, dt)          a cheap swimmer: P.r chest, P.v speed
//   figure(P, x, y, z, F, U, lean)      writes the ten parts for chest place, facing and up. J: angles relative to the chest
//   J, arm(), leg()        for other poses (boats: lifeboats.js uses seated() in crowd.js)
const { abs, max, min, sqrt, hypot, sin, cos, PI, atan2, acos, exp, floor } = Math, HPI = PI / 2, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t;
export const J = new Float64Array(24); /* bend, spread of: (0: head turn), head, arm R, thigh R, forearm R, shin R, arm L, thigh L, forearm L, shin L; then lean, hip height, roll */
const LEAN = 20, HIP = 21, ROLL = 22, FA = [4, 8], UA = [2, 6], TH = [3, 7], SH = [5, 9];
export const qmulTo = (a, b, o) => { const a0 = a[0], a1 = a[1], a2 = a[2], a3 = a[3], b0 = b[0], b1 = b[1], b2 = b[2], b3 = b[3]; o[0] = a3 * b0 + a0 * b3 + a1 * b2 - a2 * b1; o[1] = a3 * b1 - a0 * b2 + a1 * b3 + a2 * b0; o[2] = a3 * b2 + a0 * b1 - a1 * b0 + a2 * b3; o[3] = a3 * b3 - a0 * b0 - a1 * b1 - a2 * b2; return o; };
export const rotTo = (q, x, y, z, o) => { const a = q[0], b = q[1], c = q[2], w = q[3], i = 2 * (b * z - c * y), j = 2 * (c * x - a * z), k = 2 * (a * y - b * x); o[0] = x + w * i + b * k - c * j; o[1] = y + w * j + c * i - a * k; o[2] = z + w * k + a * j - b * i; return o; };
export const unrotTo = (q, x, y, z, o) => { const a = -q[0], b = -q[1], c = -q[2], w = q[3], i = 2 * (b * z - c * y), j = 2 * (c * x - a * z), k = 2 * (a * y - b * x); o[0] = x + w * i + b * k - c * j; o[1] = y + w * j + c * i - a * k; o[2] = z + w * k + a * j - b * i; return o; };
function axes(X, Y1, Z, q) { const t = X[0] + Y1[1] + Z[2]; if (t > 0) { const s = .5 / sqrt(t + 1); q[3] = .25 / s; q[0] = (Y1[2] - Z[1]) * s; q[1] = (Z[0] - X[2]) * s; q[2] = (X[1] - Y1[0]) * s; } else if (X[0] > Y1[1] && X[0] > Z[2]) { const s = 2 * sqrt(1 + X[0] - Y1[1] - Z[2]); q[3] = (Y1[2] - Z[1]) / s; q[0] = .25 * s; q[1] = (Y1[0] + X[1]) / s; q[2] = (Z[0] + X[2]) / s; } else if (Y1[1] > Z[2]) { const s = 2 * sqrt(1 + Y1[1] - X[0] - Z[2]); q[3] = (Z[0] - X[2]) / s; q[0] = (Y1[0] + X[1]) / s; q[1] = .25 * s; q[2] = (Z[1] + Y1[2]) / s; } else { const s = 2 * sqrt(1 + Z[2] - X[0] - Y1[1]); q[3] = (X[1] - Y1[0]) / s; q[0] = (Z[0] + X[2]) / s; q[1] = (Z[1] + Y1[2]) / s; q[2] = .25 * s; } return q; }
const A0 = [0, 0, 0], A1 = [0, 0, 0], S3 = [0, 0, 0], Tq = [0, 0, 0, 1], Tr = [0, 0, 0, 1], F = [1, 0, 0], V3 = [0, 1, 0];
export function figure(P, x, y, z, F, U, lean, roll = 0, A = J) {
  const L = P.parts, b = L[0]; const c = cos(lean), s = sin(lean), d = F[0] * U[0] + F[1] * U[1] + F[2] * U[2]; let fx = F[0] - d * U[0], fy = F[1] - d * U[1], fz = F[2] - d * U[2]; const l = 1 / (sqrt(fx * fx + fy * fy + fz * fz) + 1e-9); fx *= l; fy *= l; fz *= l;
  A0[0] = fx * c - U[0] * s; A0[1] = fy * c - U[1] * s; A0[2] = fz * c - U[2] * s; A1[0] = U[0] * c + fx * s; A1[1] = U[1] * c + fy * s; A1[2] = U[2] * c + fz * s; S3[0] = A0[1] * A1[2] - A0[2] * A1[1]; S3[1] = A0[2] * A1[0] - A0[0] * A1[2]; S3[2] = A0[0] * A1[1] - A0[1] * A1[0]; if (roll) { const cr = cos(roll), sr = sin(roll); for (let e = 0; e < 3; e++) { const a = A1[e], q = S3[e]; A1[e] = a * cr + q * sr; S3[e] = q * cr - a * sr; } } axes(A0, A1, S3, b.q); b.p[0] = x; b.p[1] = y; b.p[2] = z;
  for (let i = 1; i < 10; i++) { const c = L[i], u = c.up, a = A[i * 2] / 2, e = A[i * 2 + 1] / 2, sx = sin(e), cx = cos(e), sz = sin(a), cz = cos(a); Tq[0] = sx * cz; Tq[1] = -sx * sz; Tq[2] = cx * sz; Tq[3] = cx * cz; if (i === 1 && A[0]) { const h = A[0] / 2; V3[0] = 0; Tr[0] = 0; Tr[1] = sin(h); Tr[2] = 0; Tr[3] = cos(h); qmulTo(Tr, Tq, c.q); Tq[0] = c.q[0]; Tq[1] = c.q[1]; Tq[2] = c.q[2]; Tq[3] = c.q[3]; } qmulTo(u.q, Tq, c.q); rotTo(u.q, c.ja[0], c.ja[1], c.ja[2], A0); rotTo(c.q, c.jb[0], c.jb[1], c.jb[2], A1); c.p[0] = u.p[0] + A0[0] - A1[0]; c.p[1] = u.p[1] + A0[1] - A1[1]; c.p[2] = u.p[2] + A0[2] - A1[2]; }
}
export const arm = (i, up, out, bend) => { const s = i ? -1 : 1, k = UA[i] * 2; J[k] = up; J[k + 1] = -s * out; J[FA[i] * 2] = bend; };
/* a leg by its angles from straight down: thigh, shin; lean: how far the chest is bent forward */
export const leg = (i, al, be, out = 0, lean = 0) => { const s = i ? -1 : 1, k = TH[i] * 2; J[k] = al - HPI + lean; J[k + 1] = -s * out; J[SH[i] * 2] = be + HPI - al; };
/* a leg by where the sole is: x ahead of the hip, z outward, y above the deck */
const foot = (i, x, y, z, hip, lean) => { const h = max(.12, hip - y), D = min(.893, sqrt(x * x + h * h)), a = atan2(x, h), k = acos(D / .9); leg(i, a + k, a - k, atan2(z, h), lean); };
/* length and rhythm of a step at this speed: period of a full cycle, and the share of it a foot spends on the deck */
export const period = v => clamp(1.12 - .175 * v, .46, 1.05), duty = v => clamp(.66 - .08 * v, .33, .62);
function gait(P, v, c, s, lean, low) { // v: true speed, (c, s): its direction seen from the chest
  const T = period(v), d = duty(v), S = v * T * d, run = clamp((v - 1.9) / 1.2), w = clamp(v / .3); let hip = min(.875, sqrt(.805 - S * S * .25) + .012) - .02 * run - low; hip += run * .035 * abs(sin(P.th * 2 * PI));
  for (let i = 0; i < 2; i++) { let f = P.th + i * .5; f -= floor(f); let x, y; if (f < d) { x = S * (.5 - f / d); y = 0; } else { const u = (f - d) / (1 - d); x = S * (-.5 + u); y = sin(PI * u) * (.05 + .06 * v) * w; } const q = i ? -1 : 1; foot(i, x * c, y, .07 + low * .25 + x * s * q, hip, lean); }
  return hip;
}
export function upright(P, U, dt) {
  const t = P.now, i = P.i, a = P.act, f = P.fear, cs = P.f[0], sn = P.f[1], vf = P.gx * cs + P.gz * sn, vs = -P.gx * sn + P.gz * cs, v = sqrt(vf * vf + vs * vs), inv = v > .02 ? 1 / v : 0, tl = P.tl || 0; for (let k = 0; k < 24; k++) J[k] = 0; let lean = 0, hip = .88, roll = 0, rate = 16;
  if (P.ev === 'walk' && P.ek === 'l' && P.from >= 0 && P.node >= 0) { const q = P.th * 2 * PI; for (let s = 0; s < 2; s++) { const k = sin(q + s * PI); arm(s, 2.1 + .5 * k, 0, -.5 - .35 * k); leg(s, .75 - .5 * k, -.1 - .15 * k, .08); } J[2] = .2; hip = .89; lean = .02; rate = 30; }
  else if (P.ev === 'down') { const g = P.dt - P.gett, back = P.fd < 0 ? -1 : 1; if (g < 0) { /* on the floor, face down or on the back, and not lying still if it slides */ lean = back * 1.48; hip = .15; roll = P.fr_ || 0; const k = v > .5 ? 1 : .35; for (let s = 0; s < 2; s++) { const w = sin(t * (5 + s) + i) * k; leg(s, -lean + .25 * w + .3 * (s ? P.lat : .4), -lean - .5 * abs(w) - .2, .18, lean); arm(s, back > 0 ? 2.2 + .5 * w : .9 + .7 * w, .6, back > 0 ? .2 : -.6); } J[2] = back * -.35; rate = 10; } else { const u = clamp(g / .85); /* hands and a knee first, then one foot, then up */ if (u < .45) { hip = .44; lean = .95; foot(0, .22, 0, .1, hip, lean); leg(1, -.25, -1.35, .08, lean); arm(0, .75, .1, -1.25); arm(1, .75, .1, -1.25); J[2] = -.5; } else { hip = lerp(.55, .87, (u - .45) / .55); lean = lerp(.75, .1, (u - .45) / .55); foot(0, .2, 0, .1, hip, lean); foot(1, -.22, 0, .1, hip, lean); arm(0, .7, .2, -.5); arm(1, .2, .3, -1); } rate = 11; } }
  else if (P.surf > 0) { lean = 1.25; hip = .62; const q = t * 9; for (let s = 0; s < 2; s++) { const k = sin(q + s * PI); arm(s, 1.6 + .7 * k, .15, -.7 - .4 * k); leg(s, .15 + .55 * k, -1.05 + .35 * k, .15, lean); } J[2] = -.7; }
  else {
    const run = clamp((v - 1.7) / 1.3), low = a === 'startle' ? .2 : a === 'brace' ? .26 : a === 'grab' ? .5 : P.held ? .10 : f > .5 ? .03 : 0; lean = clamp(.03 + vf * .045 + P.ac * .05, -.25, .42) + (P.wd > .3 ? .12 : 0); hip = gait(P, v, v > .02 ? vf * inv : 1, v > .02 ? vs * inv : 0, lean, low); rate = v > .3 ? 45 : 14; if (P.mixT > 0) rate = lerp(rate, 9, clamp(P.mixT / .35));
    const amp = .22 + .19 * v, q = P.th * 2 * PI, wob = sin(t * .5 + i) * .03; for (let s = 0; s < 2; s++) arm(s, -sin(q + s * PI + 1.2) * amp * (vf < 0 ? -1 : 1) + .05 + .25 * run, .08 + .1 * run, lerp(-1.15, .05, run) + .15 * sin(q));
    const idle = 1 - clamp(v / .5); if (idle > 0 && !a) { const cold = i % 4; if (f < .35) { if (cold === 0) { J[4] += .5 * idle; J[12] += .5 * idle; J[8] += 1.6 * idle; J[16] += 1.6 * idle; J[5] += .15 * idle; J[13] -= .15 * idle; } else if (cold === 1) { J[12] += .9 * idle; J[16] += 1 * idle; } } J[0] = .5 * sin(t * (.3 + f) + i) * idle; J[2] = .05 + .05 * sin(t * .4 + i); lean += wob * idle; }
    if (f > .55 && !a) { /* each has their own way of losing their head */ const k = clamp((f - .55) / .3), w = t * 7 + i; switch (i % 6) { case 1: for (let s = 0; s < 2; s++) { J[UA[s] * 2] = lerp(J[UA[s] * 2], 2.5 + .45 * sin(w + s * 2), k); J[FA[s] * 2] = lerp(J[FA[s] * 2], -.9 + .5 * sin(w * 1.3 + s), k); } break; case 2: J[4] = lerp(J[4], 2.2, k); J[5] = lerp(J[5], -.35, k); J[8] = lerp(J[8], 1.0, k); break; case 3: for (let s = 0; s < 2; s++) { J[UA[s] * 2] = lerp(J[UA[s] * 2], 1.25 + .2 * sin(w + s * 3), k * .8); J[FA[s] * 2] = lerp(J[FA[s] * 2], -.75, k * .8); } break; case 4: if (idle > .3) { arm(0, 2.15, -.35, 1.15); arm(1, 2.15, -.35, 1.15); } break; } J[0] = lerp(J[0], .8 * sin(t * 1.7 + i * 2), .6 * k); }
    if (P.pk > .5 && !a) { /* squeezed: hands up between oneself and the others */ const k = clamp((P.pk - .5) * 2); for (let s = 0; s < 2; s++) { J[UA[s] * 2] = lerp(J[UA[s] * 2], 1.05 + .2 * sin(t * 3 + s * 2 + i), k); J[FA[s] * 2] = lerp(J[FA[s] * 2], .25, k); } }
    const u = P.actT; switch (a) {
      case 'startle': for (let s = 0; s < 2; s++) arm(s, 1.1 + .3 * sin(t * 6 + s), .5, .2); lean -= .12; J[0] = 1.1 * sin(t * 4 + i); J[2] = .1; break;
      case 'shove': { const k = u < .16 ? u / .16 * .3 : clamp((u - .16) / .1) * (u > .36 ? clamp((.55 - u) / .19) : 1); for (let s = 0; s < 2; s++) arm(s, 1.35, .05, lerp(.7, -1.35, k)); lean += .1 + .3 * k; J[2] = -.1; rate = 34; break; }
      case 'reach': { for (let s = 0; s < 2; s++) { const k = sin(t * (3.2 + s * .6) + i + s * 2); arm(s, 2.45 + .35 * k, .15, -1.05 + .3 * k); } J[2] = .35; lean -= .02; if (i % 3 === 0) arm(0, .9, .3, -.5); break; }
      case 'wave': arm(0, 2.75, .25 + .45 * sin(t * 6.5 + i), -1.2); J[0] = .3 * sin(t + i); break;
      case 'point': arm(i & 1, 1.5, .5, -1.35); J[0] = .4 * sin(t * 1.2); break;
      case 'brace': for (let s = 0; s < 2; s++) arm(s, .75 + .2 * sin(t * 5 + s * 2), .8, -.9); lean += .12; break;
      case 'grab': lean += .55; arm(0, 1.0, 0, -1.3); arm(1, .8, 0, -1.2); break;
      case 'stumble': { const k = sin(t * 13 + i); for (let s = 0; s < 2; s++) arm(s, 1.2 + .9 * sin(t * 11 + s * 2.6 + i), .9, -.8); lean += .3 * (P.fd || 1) + .14 * k; roll = .22 * sin(t * 9 + i); hip -= .07; rate = 26; break; }
      case 'work': lean = .28; for (let s = 0; s < 2; s++) { foot(s, s ? .24 : -.16, 0, .12, .82, lean); arm(s, .95 + .38 * sin(t * 5.5 + s * .3), .02, -.75 + .35 * cos(t * 5.5 + s * .3)); } hip = .82; J[2] = .15; break;
    }
    if (P.held && !a) { lean -= .06; arm(i & 1, 1.5 + .3 * (i % 3), .5, -.95); if (P.trait === 1) { arm(1 - (i & 1), 1.3, .5, -.7); hip -= .12; } }
    if (P.bag && a !== 'grab') { J[UA[1] * 2] = .05 + .15 * sin(q); J[UA[1] * 2 + 1] = .18; J[FA[1] * 2] = -1.3; }
  }
  J[LEAN] = lean; J[HIP] = hip; J[ROLL] = roll; const j = P.j, k = dt >= 9 ? 1 : 1 - exp(-dt * rate), kl = v > .25 && P.mixT <= 0 && !a ? 1 : k; for (let e = 0; e < 23; e++) j[e] += (J[e] - j[e]) * (e === 6 || e === 7 || e === 14 || e === 15 || e === 10 || e === 18 || e > 19 ? kl : k); /* legs in step are exact, the rest swings after */ F[0] = cs; F[1] = 0; F[2] = sn; const p = P.r, L = j[LEAN], h = j[HIP], c = cos(L) * .23, s = sin(L) * .23, y = P.lift || 0;
  figure(P, p[0] + U[0] * (h + c) + cs * s, p[1] + U[1] * (h + c) + y, p[2] + U[2] * (h + c) + sn * s, F, U, L, j[ROLL], j);
}
const UPW = [0, 1, 0];
export function afloat(P, dt) { // enough of a swimmer to be seen from further off
  const t = P.now * (P.v > .25 ? 5.2 : 3) + P.i * 1.7; for (let k = 0; k < 24; k++) J[k] = 0; let lean; if (P.v > .25) { lean = 1.3; for (let s = 0; s < 2; s++) { const q = t + s * PI; arm(s, PI - (q % (2 * PI)), .12, sin(q) > 0 ? -1.15 : -.35); const k = .25 * sin(q * 2.4); leg(s, -lean + k, -lean + k - .15, .05, lean); } J[2] = .75; J[0] = .5 * sin(t); } else { lean = .22; for (let s = 0; s < 2; s++) { const q = t + s * 1.6; arm(s, 1.1 + .35 * sin(q * 1.4), .75 + .4 * sin(q), -.7); leg(s, .45 + .4 * sin(q + s * PI), -.4 + .35 * cos(q), .25, lean); } J[2] = .1; if (P.i % 5 === 0) arm(0, 2.7, .2 + .4 * sin(t * 1.6), -1.1); }
  J[LEAN] = lean; const j = P.j, k = dt >= 9 ? 1 : 1 - exp(-dt * 10); for (let e = 0; e < 23; e++) j[e] += (J[e] - j[e]) * k; F[0] = P.f[0]; F[1] = 0; F[2] = P.f[1]; const u = clamp(j[LEAN] / 1.3); figure(P, P.r[0], P.r[1] - lerp(.22, -.02, u), P.r[2], F, UPW, j[LEAN], P.v > .25 ? .3 * sin(t) : 0, j);
}
