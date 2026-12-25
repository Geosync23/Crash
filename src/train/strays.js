/* Loads that have left their wagon meet each other and other people's wagons: logs of one wagon knock crates of the next about, a coil that
   rolls away bumps into the coach beside it. Inside its own load every thing already looks after itself (freight-loads.js); here are only
   the encounters across wagons, and only of what is large enough to notice and near enough to touch.
     new Strays()   .step(loads, dt)   once a picture, after the loads have moved; loads: everything made by load.js on the scene
                    .pairs, .hits, .n  how much there was to do the last time
   A thing counts as a rod with round ends: its longest side is the axis. A wagon, and a container on it, counts as a tube of boxes between its rings. */
const { hypot, min, max, abs, sqrt } = Math, HEAVY = 60, LARGE = .42, NR = 16 /* numbers kept for each ring */;

/* what a thing is for a collision: worked out once */
function rod(c) {
  const h = c.h, k = h[0] >= h[1] && h[0] >= h[2] ? 0 : h[1] >= h[2] ? 1 : 2, a = h[(k + 1) % 3], b = h[(k + 2) % 3], round = !!(c.round || c.lump), rad = round ? c.rad : (min(a, b) * 1.5 + max(a, b) * .5) / 2, axis = c.round === 'x' ? 0 : c.round ? 2 : k;
  const kg = c.kg || max(4, 8 * h[0] * h[1] * h[2] * 170), r2 = .36 * (c.r || hypot(...h) * .6) ** 2;
  return { rad, axis, half: c.lump ? 0 : c.round ? max(0, c.half - rad * .35) : max(0, h[k] - rad), kg, ia: c.round ? c.ia : 1 / max(.004, r2), ip: c.round ? c.ip : 1 / max(.004, r2), reach: 0 };
}
const along = (q, k, o) => { const [x, y, z, w] = q; if (k === 0) { o[0] = 1 - 2 * (y * y + z * z); o[1] = 2 * (x * y + z * w); o[2] = 2 * (x * z - y * w); } else if (k === 1) { o[0] = 2 * (x * y - z * w); o[1] = 1 - 2 * (x * x + z * z); o[2] = 2 * (y * z + x * w); } else { o[0] = 2 * (x * z + y * w); o[1] = 2 * (y * z - x * w); o[2] = 1 - 2 * (x * x + y * y); } return o; };

export class Strays {
  constructor() { this.L = []; this.n = this.pairs = this.hits = 0; this.tubes = new WeakMap(); }

  step(loads, dt) {
    const L = this.L; L.length = 0; this.pairs = this.hits = 0; let live = false, turn = this.beat = (this.beat || 0) + 1; if (!(dt > 0)) return;
    loads.forEach((l, i) => { if (!l.loose) return; l.big ||= l.items.filter(c => !c.person && !c.up && ((c.kg || 0) >= HEAVY || c.r >= LARGE || c.lump)); for (const c of l.big) { if (!c.on || c.in) continue; if (c.lump && (turn++ & 1)) continue; /* coal takes turns */ if (c.asleep && c.perch) this.fallen(c); const s = c.rod_ ||= Object.assign(rod(c), { c, ax: [1, 0, 0] }); s.i = i; s.reach = s.rad + s.half; along(c.q, s.axis, s.ax); if (!c.asleep) { live = true; c.perch = null; } L.push(s); } });
    this.n = L.length; if (!L.length) return; const rolling = live || loads.some(l => l.car && !l.car.still); if (!rolling) return;
    if (live) this.meet(L, dt, loads); this.bump(L, loads, dt);
    for (const s of L) { const c = s.c; if (c.asleep) continue; if (s.touch) { s.touch = false; if (hypot(...c.v) < .3 && hypot(...c.w) < .9) { s.calm = (s.calm || 0) + dt; if (s.calm > .5) { c.asleep = true; c.still = 0; c.v.fill(0); c.w.fill(0); c.perch = s.on; s.calm = 0; const g = loads[s.i].g; c.gy = g.height(c.p[0], c.p[2]); } } else s.calm = 0; } else s.calm = 0; s.on = null; }
  }
  /* what a sleeping thing lies on has gone: it falls */
  fallen(c) { const q = c.perch, P = q.at; if (q.car ? !q.car.still : !q.thing.on || !q.thing.asleep && hypot(q.thing.p[0] - P[0], q.thing.p[1] - P[1], q.thing.p[2] - P[2]) > .12) { c.perch = null; c.asleep = false; c.still = 0; } }

  /* thing against thing of another wagon: sorted along x, then the nearest points of the two axes */
  meet(L, dt, loads) {
    for (const s of L) s.x = s.c.p[0] - s.reach; L.sort((a, b) => a.x - b.x);
    for (let i = 0; i < L.length; i++) { const a = L[i], p = a.c.p, end = p[0] + a.reach; for (let j = i + 1; j < L.length; j++) { const b = L[j], q = b.c.p; if (b.x > end) break; if (a.i === b.i && !loads[a.i].own || a.c.asleep && b.c.asleep || a.c.lump && b.c.lump) continue; /* coal of two wagons may mix */ const r = a.reach + b.reach; if (abs(p[2] - q[2]) > r || abs(p[1] - q[1]) > r) continue; this.pairs++; this.knock(a, b, dt); } }
  }
  knock(a, b, dt) {
    const p = a.c.p, q = b.c.p, x = p[0] - q[0], y = p[1] - q[1], z = p[2] - q[2], u = a.ax, w = b.ax, la = a.half, lb = b.half; let s = 0, t = 0;
    if (la || lb) { const e = u[0] * w[0] + u[1] * w[1] + u[2] * w[2], d = u[0] * x + u[1] * y + u[2] * z, f = w[0] * x + w[1] * y + w[2] * z, k = 1 - e * e; if (la && lb) { if (k > .02) s = (e * f - d) / k; else s = (max(-la, -d - lb) + min(la, -d + lb)) / 2; } else s = -d; s = max(-la, min(la, s)); t = max(-lb, min(lb, f + s * e)); s = max(-la, min(la, t * e - d)); }
    const ax = u[0] * s, ay = u[1] * s, az = u[2] * s, bx = w[0] * t, by = w[1] * t, bz = w[2] * t, dx = x + ax - bx, dy = y + ay - by, dz = z + az - bz, l = sqrt(dx * dx + dy * dy + dz * dz), r = a.rad + b.rad; if (l > r || l < 1e-4) return;
    const n = [dx / l, dy / l, dz / l], oa = [ax - n[0] * a.rad, ay - n[1] * a.rad, az - n[2] * a.rad], ob = [bx + n[0] * b.rad, by + n[1] * b.rad, bz + n[2] * b.rad], V = this.speed(a, oa), W = this.speed(b, ob), U = [V[0] - W[0], V[1] - W[1], V[2] - W[2]], vn = U[0] * n[0] + U[1] * n[1] + U[2] * n[2];
    if (vn < -.6) for (const k of [a, b]) if (k.c.asleep) { k.c.asleep = false; k.c.still = 0; k.c.perch = null; }
    const ka = a.c.asleep ? 0 : this.give(a, oa, n), kb = b.c.asleep ? 0 : this.give(b, ob, n), want = min((r - l) * 8, .9); this.lie(a, n[1], { thing: b.c, at: b.c.p }); this.lie(b, -n[1], { thing: a.c, at: a.c.p }); if (vn >= want || !(ka + kb)) return; const j = (want - vn) / (ka + kb) * .85, J = this.rub(U, vn, n, j, ka + kb, .35); this.hits++;
    if (!a.c.asleep) this.kick(a, oa, J, 1); if (!b.c.asleep) this.kick(b, ob, J, -1); void dt;
  }
  lie(a, up, on) { a.touch = true; if (up > .35) a.on = { ...on, at: on.at && on.at.slice() }; }
  speed(a, o) { if (a.c.asleep) return [0, 0, 0]; const { v, w } = a.c; return [v[0] + w[1] * o[2] - w[2] * o[1], v[1] + w[2] * o[0] - w[0] * o[2], v[2] + w[0] * o[1] - w[1] * o[0]]; }
  /* how easily the thing gives way at a point, along n */
  give(a, o, n) { const p = o[1] * n[2] - o[2] * n[1], q = o[2] * n[0] - o[0] * n[2], r = o[0] * n[1] - o[1] * n[0], e = p * a.ax[0] + q * a.ax[1] + r * a.ax[2]; return (1 + a.ip * (p * p + q * q + r * r - e * e) + a.ia * e * e) / a.kg; }
  rub(U, vn, n, j, k, mu) { const t = [U[0] - vn * n[0], U[1] - vn * n[1], U[2] - vn * n[2]], l = hypot(...t) + 1e-6, f = min(mu * j, l / k * .4) / l; return [n[0] * j - t[0] * f, n[1] * j - t[1] * f, n[2] * j - t[2] * f]; }
  kick(a, o, J, s) { const { v, w } = a.c, x = J[0] * s / a.kg, y = J[1] * s / a.kg, z = J[2] * s / a.kg, p = o[1] * z - o[2] * y, q = o[2] * x - o[0] * z, r = o[0] * y - o[1] * x, e = (p * a.ax[0] + q * a.ax[1] + r * a.ax[2]) * (a.ia - a.ip); v[0] += x; v[1] += y; v[2] += z; w[0] += p * a.ip + a.ax[0] * e; w[1] += q * a.ip + a.ax[1] * e; w[2] += r * a.ip + a.ax[2] * e; const m = hypot(...w); if (m > 30) for (let k = 0; k < 3; k++) w[k] *= 30 / m; }

  /* thing against wagon */
  bump(L, loads, dt) {
    for (let i = 0; i < loads.length; i++) {
      const { car, bay } = loads[i]; if (!car) continue; const still = car.still; let near = null; const R = car.J.spec.len * .75 + 6;
      for (const s of L) { if (s.i === i || s.c.asleep && still) continue; const p = s.c.p; if (abs(p[0] - car.c[0]) > R + s.reach || abs(p[2] - car.c[2]) > R + s.reach) continue; near ||= this.tube(car, bay); for (const t of near) this.touch(s, t, car, dt); }
    }
  }
  /* a wagon and its containers as rings: middle, up, half height, right, half width, speed. Kept while the wagon lies still */
  tube(car, bay) {
    let T = this.tubes.get(car); if (!T) { const J = car.J, set = [{ R: J.ring, bay }]; for (const b of J.boxes || []) set.push({ R: b.R }); T = set.map(q => { const n = q.R.length, N = q.R[0].length, X = J.S.x0, d = (a, b) => hypot(X[a * 3] - X[b * 3], X[a * 3 + 1] - X[b * 3 + 1], X[a * 3 + 2] - X[b * 3 + 2]) / 2; return { ...q, n, pick: q.R.map(r => [r[0], r[N >> 1], r[N >> 2], r[N - (N >> 2)]]), F: new Float64Array(n * NR), hu: q.R.map(r => d(r[0], r[N >> 1])), hr: q.R.map(r => d(r[N >> 2], r[N - (N >> 2)])), gap: q.R.map((r, i) => i ? 2 * d(r[0], q.R[i - 1][0]) : 1), box: [0, 0, 0, 0, 0, 0] }; }); this.tubes.set(car, T); }
    if (car.still && T.kept === car.ref && T.soft === car.soft) return T; T.kept = car.still ? car.ref : null; T.soft = car.soft; const { S } = car, P = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], v = S.v, W = [0, 0, 0];
    for (const t of T) {
      const b = t.box; b[0] = b[1] = b[2] = 1e9; b[3] = b[4] = b[5] = -1e9; const F = t.F; for (let i = 0; i < t.n; i++) {
        const q = t.pick[i], o = i * NR; for (let k = 0; k < 4; k++) car.node(q[k], P[k]); let l;
        for (let k = 0; k < 3; k++) { F[o + k] = (P[0][k] + P[1][k] + P[2][k] + P[3][k]) / 4; F[o + 3 + k] = (P[0][k] - P[1][k]) / 2; F[o + 7 + k] = (P[2][k] - P[3][k]) / 2; }
        l = hypot(F[o + 3], F[o + 4], F[o + 5]) + 1e-6; F[o + 6] = l; F[o + 3] /= l; F[o + 4] /= l; F[o + 5] /= l; const e = F[o + 3] * F[o + 7] + F[o + 4] * F[o + 8] + F[o + 5] * F[o + 9]; for (let k = 0; k < 3; k++) F[o + 7 + k] -= F[o + 3 + k] * e; l = hypot(F[o + 7], F[o + 8], F[o + 9]) + 1e-6; F[o + 10] = l; F[o + 7] /= l; F[o + 8] /= l; F[o + 9] /= l;
        if (car.still) F[o + 11] = F[o + 12] = F[o + 13] = 0; else if (car.soft) for (let k = 0; k < 3; k++) F[o + 11 + k] = (v[q[0] * 3 + k] + v[q[1] * 3 + k] + v[q[2] * 3 + k] + v[q[3] * 3 + k]) / 4; else { car.velAt([F[o], F[o + 1], F[o + 2]], W); F[o + 11] = W[0]; F[o + 12] = W[1]; F[o + 13] = W[2]; }
        /* a ring that has been torn apart or flattened is no box any more */ F[o + 14] = F[o + 6] < t.hu[i] * 1.35 + .1 && F[o + 10] < t.hr[i] * 1.35 && F[o + 10] > t.hr[i] * .3 ? 1 : 0;
        const r = F[o + 6] + F[o + 10]; for (let k = 0; k < 3; k++) { b[k] = min(b[k], F[o + k] - r); b[k + 3] = max(b[k + 3], F[o + k] + r); }
      }
    } return T;
  }
  touch(s, t, car, dt) {
    const c = s.c, p = c.p, b = t.box, g = s.reach; if (p[0] < b[0] - g || p[0] > b[3] + g || p[1] < b[1] - g || p[1] > b[4] + g || p[2] < b[2] - g || p[2] > b[5] + g) return; const F = t.F, m = s.half > .05 ? min(3, Math.ceil(s.half / .8)) : 0, torn = car.S.torn; this.pairs++;
    let best = 0, N = null, at = 0, seg = 0, w = 0; const free = L => { let n = 0; for (const x of L) if (torn[x] & 7) n++; return n > L.length * .6; };
    for (let e = -m; e <= m; e++) {
      const d = m ? s.half * e / m : 0, x = p[0] + s.ax[0] * d, y = p[1] + s.ax[1] * d, z = p[2] + s.ax[2] * d;
      for (let i = 0; i < t.n - 1; i++) {
        const A = i * NR, B = A + NR; if (!F[A + 14] || !F[B + 14]) continue; { const a = x - F[A], b = y - F[A + 1], d = z - F[A + 2], q = t.gap[i + 1] * 1.7 + t.hr[i] + t.hu[i] + s.rad; if (a * a + b * b + d * d > q * q) continue; } const lx = F[B] - F[A], ly = F[B + 1] - F[A + 1], lz = F[B + 2] - F[A + 2], ll = lx * lx + ly * ly + lz * lz, len = sqrt(ll); if (len > t.gap[i + 1] * 1.7 || len < .1) continue;
        let u = ((x - F[A]) * lx + (y - F[A + 1]) * ly + (z - F[A + 2]) * lz) / ll; const first = i === 0, last = i === t.n - 2; let past = 0; if (u < 0) { if (!first || -u * len > s.rad) continue; past = -u * len; } else if (u > 1) { if (!last || (u - 1) * len > s.rad) continue; past = (u - 1) * len; } const side = u < 0 ? -1 : u > 1 ? 1 : 0; u = max(0, min(1, u)); const k = 1 - u, f = q => F[A + q] * k + F[B + q] * u;
        const X = x - f(0), Y = y - f(1), Z = z - f(2), ux = f(3), uy = f(4), uz = f(5), rx = f(7), ry = f(8), rz = f(9), hu = f(6), hr = f(10), a = X * ux + Y * uy + Z * uz, h = X * rx + Y * ry + Z * rz, pu = hu + s.rad - abs(a), pr = hr + s.rad - abs(h); if (pu <= 0 || pr <= 0) continue;
        let pen, n; if (side) { if (abs(a) > hu || abs(h) > hr) { /* past the corner of the end */ } pen = s.rad - past; n = [lx / len * side, ly / len * side, lz / len * side]; } else if (pr < pu) { pen = pr; const q = h > 0 ? 1 : -1; n = [rx * q, ry * q, rz * q]; if (t.bay?.[i] && free(q > 0 ? t.bay[i].r : t.bay[i].l)) continue; } else { pen = pu; const q = a > 0 ? 1 : -1; n = [ux * q, uy * q, uz * q]; }
        const vx = f(11), vy = f(12), vz = f(13), into = -((c.v[0] - vx) * n[0] + (c.v[1] - vy) * n[1] + (c.v[2] - vz) * n[2]); if (pen > s.rad + .25 + max(0, into) * dt * 1.5) continue; /* it is inside, through a hole */ if (pen > best) { best = pen; N = n; at = d; seg = i; w = u; }
      }
    }
    if (!N) return; this.deep = best; const i = seg * NR, B = i + NR, k = 1 - w, o = [s.ax[0] * at - N[0] * s.rad, s.ax[1] * at - N[1] * s.rad, s.ax[2] * at - N[2] * s.rad], V = this.speed(s, o); for (let q = 0; q < 3; q++) V[q] -= F[i + 11 + q] * k + F[B + 11 + q] * w; const vn = V[0] * N[0] + V[1] * N[1] + V[2] * N[2], want = min(best * 6, .9); this.lie(s, N[1], { car, at: null }); if (vn >= want) return;
    if (c.asleep) { if (vn > -.4) return; c.asleep = false; c.still = 0; c.perch = null; } this.hits++;
    /* only sheet metal gives way; a wagon in one piece is far heavier than what hits it */ const S = car.S, soft = car.soft && (!car.still || s.kg * vn * vn > 5e4), Q = soft ? [...t.pick[seg], ...t.pick[seg + 1]] : null; let kg = 1e9; if (soft) { kg = 0; for (const q of Q) kg += 1 / S.w[q]; if (car.still) { car.still = false; S.slp.fill(0); S.asleep = 0; S.v.fill(0); } }
    const K = this.give(s, o, N) + 1 / kg, j = (want - vn) / K * .8, J = this.rub(V, vn, N, j, K, .35); this.kick(s, o, J, 1); if (best > .06) for (let q = 0; q < 3; q++) c.p[q] += N[q] * min(.05, (best - .06) * .25); if (soft) { const f = min(1, 3 / (hypot(...J) / kg + 1e-6)) / kg; for (const q of Q) { for (let e = 0; e < 3; e++) S.v[q * 3 + e] -= J[e] * f; S.slp[q] = 0; } }
  }
}
