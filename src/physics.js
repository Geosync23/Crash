// Soft-body engine: point masses joined by elastoplastic beams, solved as implicit
// per-beam impulses at 1200 Hz. Contacts are node-vs-triangle and node-vs-convex.
export const H = 1 / 1200;
const G = 9.81;

// beam types
export const SOLID = 0, PUSH = 1, STRUT = 2, ROPE = 3;
// node materials
export const METAL = 0, FLESH = 1, RUBBER = 2, PLASTIC = 3;

let seed = 1;
export const srand = s => { seed = s >>> 0 || 1; };
export const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 4294967296; };
export const rr = (a, b) => a + (b - a) * rnd();

export class World {
  constructor(N = 7000, B = 80000, T = 14000) {
    this.maxN = N; this.kb = 3; this.vb = .1; this.soft = .8;
    this.p = new Float64Array(N * 3); this.v = new Float64Array(N * 3);
    this.w = new Float64Array(N); this.r = new Float32Array(N);
    this.mat = new Uint8Array(N); this.dmg = new Float32Array(N);
    this.ba = new Int32Array(B); this.bb = new Int32Array(B);
    this.L = new Float64Array(B); this.L0 = new Float64Array(B);
    this.k = new Float64Array(B); this.c = new Float64Array(B);
    this.fy = new Float64Array(B); this.fb = new Float64Array(B);
    this.mx = new Float32Array(B); this.bt = new Uint8Array(B); this.on = new Uint8Array(B);
    this.tri = new Int32Array(T * 3); this.lim = new Float32Array(T);
    this.plist = new Int32Array(400000);
    this.reset();
  }
  reset() {
    this.nn = 0; this.nb = 0; this.nt = 0; this.parts = []; this.wheels = []; this.statics = []; this.bodies = [];
    this.time = 0; this.tick = 0; this.due = 0; this.per = 4; this.pn = 0; this.town = null; this.broken = []; this.ev = []; this.impact = 0; this.impactAt = [0, 0, 0]; this.impactMax = 0;
    this.plastic = 0; this.dmg.fill(0);
  }
  addPart(o) { const q = { car: null, n0: this.nn, n1: this.nn, t0: this.nt, t1: this.nt, loose: -1, box: [0, 0, 0, 0, 0, 0], vel: [0, 0, 0], ...o }; q.id = this.parts.length; this.parts.push(q); return q; }
  addNode(x, y, z, m, r, mat = 0) {
    const i = this.nn++; this.p[i * 3] = x; this.p[i * 3 + 1] = y; this.p[i * 3 + 2] = z; this.v[i * 3] = this.v[i * 3 + 1] = this.v[i * 3 + 2] = 0;
    this.w[i] = 1 / m; this.r[i] = r; this.mat[i] = mat; return i;
  }
  addBeam(a, b, k, zeta, fy = 1e12, fb = 1e12, type = SOLID, L = 0, mx = 1e9) {
    const i = this.nb++, p = this.p;
    const d = Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]);
    this.ba[i] = a; this.bb[i] = b; this.L[i] = L || d; this.L0[i] = d; this.k[i] = k;
    this.c[i] = type === STRUT ? zeta : 2 * zeta * Math.sqrt(k / (this.w[a] + this.w[b]));
    this.fy[i] = fy; this.fb[i] = fb; this.bt[i] = type; this.mx[i] = mx; this.on[i] = 1; return i;
  }
  addTri(a, b, c, lim) { const i = this.nt++; this.tri[i * 3] = a; this.tri[i * 3 + 1] = b; this.tri[i * 3 + 2] = c; this.lim[i] = lim; return i; }

  emit(kind, x, y, z, vx, vy, vz, amt) { if (this.ev.length < 400) this.ev.push([kind, x, y, z, vx, vy, vz, amt]); }
  hit(j, x, y, z) { this.impact += j; if (j > this.impactMax) { this.impactMax = j; this.impactAt = [x, y, z]; } }

  // cheap mode once every wreck is at rest: only loose rigid parts keep moving
  moveBodies() { if (this.fine) for (const b of this.bodies) b.step(this, H); else if (this.tick % 4 === 3) for (const b of this.bodies) b.step(this, H * 4); }
  // shift node positions back by `lag` seconds for drawing, then put the exact state back
  retreat(lag) { this.held = lag > 0; if (!this.held) return; const { p, v } = this, n = this.nn * 3; if (!this.keep || this.keep.length < n) this.keep = new p.constructor(p.length); this.keep.set(p.subarray(0, n)); for (let i = 0; i < n; i++) p[i] -= v[i] * lag; }
  restore() { if (this.held) this.p.set(this.keep.subarray(0, this.nn * 3)); this.held = false; }
  idle() { this.moveBodies(); this.tick++; this.time += H; }
  step() {
    const h = H, { p, v, w, nn } = this;
    if (--this.due <= 0) this.broadphase();
    const g = G * h;
    for (let i = 0; i < nn; i++) if (w[i] > 0) v[i * 3 + 1] -= g;
    for (const q of this.wheels) if (q.on) this.stepWheel(q, h);
    this.solveBeams(h);
    this.solveGround(h);
    if (this.statics.length) this.solveStatics(h);
    if (this.town) this.town.contact(this);
    if (this.pn) this.solvePairs(h);
    const cd = this.calm ? .985 : 1; for (let i = 0, n = nn * 3; i < n; i++) p[i] += (v[i] *= cd) * h;
    this.moveBodies();
    this.tick++; this.time += h;
  }

  solveBeams(h) {
    const { p, v, w, ba, bb, L, L0, k, c, fy, fb, mx, bt, on, dmg, nb } = this;
    let work = 0;
    for (let i = 0; i < nb; i++) {
      if (!on[i]) continue;
      const a = ba[i] * 3, b = bb[i] * 3, wa = w[ba[i]], wb = w[bb[i]];
      const dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2];
      const l = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-9, il = 1 / l, t = bt[i];
      let ext = l - L[i], ki = k[i], ci = c[i];
      if (t !== 0) {
        if (t === 1 && ext > 0) continue;
        if (t === 3 && ext < 0) continue;
        if (t === 2) { // bump / rebound stops
          const s = l / L0[i];
          if (s < .74) { ext = l - L0[i] * .74 - (L[i] - L0[i] * .74) * ki / (ki * 25); ki *= 25; }
          else if (s > 1.3) { ext = l - L0[i] * 1.3; ki *= 12; }
        }
      }
      let f = ki * ext;
      const af = f < 0 ? -f : f;
      if (af > fb[i]) { on[i] = 0; this.broken.push(i); continue; }
      let y = fy[i];
      if (af > y) {
        const s = l / L0[i];
        if (s > 1 + mx[i] || s < 1 - mx[i]) { on[i] = 0; this.broken.push(i); continue; }
        if (s < .5) y *= 1 + 14 * (.5 - s); else if (s > 1.25) y *= 1 + 12 * (s - 1.25);
        if (af > y) {
          const e = (f < 0 ? -y : y) / ki, nl = l - e, dl = nl - L[i];
          L[i] = nl; ext = e;
          const q = (dl < 0 ? -dl : dl); work += q * y;
          const d = q / L0[i] * .55; if (this.soft && s > .45) fy[i] *= 1 - Math.min(.5, q / L0[i] * this.soft); dmg[ba[i]] += d; dmg[bb[i]] += d;
        }
      }
      const nx = dx * il, ny = dy * il, nz = dz * il;
      const rel = (v[b] - v[a]) * nx + (v[b + 1] - v[a + 1]) * ny + (v[b + 2] - v[a + 2]) * nz;
      const j = -h * (ki * (ext + h * rel) + ci * rel) / (1 + h * (wa + wb) * (h * ki + ci));
      const ja = j * wa, jb = j * wb;
      v[a] -= nx * ja; v[a + 1] -= ny * ja; v[a + 2] -= nz * ja;
      v[b] += nx * jb; v[b + 1] += ny * jb; v[b + 2] += nz * jb;
    }
    this.plastic += work;
  }

  // One wheel against ground plane and convex statics. Spin is its own degree of freedom.
  stepWheel(q, h) {
    const { p, v, w } = this, a = q.in * 3, b = q.out * 3;
    let ax = (p[b] - p[a]) * q.side, ay = (p[b + 1] - p[a + 1]) * q.side, az = (p[b + 2] - p[a + 2]) * q.side;
    const s = 1 / (Math.hypot(ax, ay, az) + 1e-9); ax *= s; ay *= s; az *= s;
    const cx = (p[a] + p[b]) / 2, cy = (p[a + 1] + p[b + 1]) / 2, cz = (p[a + 2] + p[b + 2]) / 2;
    q.cx = cx; q.cy = cy; q.cz = cz; q.ax = ax; q.ay = ay; q.az = az; q.load = 0; q.slip = 0;
    if (cy < q.r + .05) this.tyre(q, 0, 1, 0, cy, h);
    for (const o of this.statics) {
      const B = o.box, r = q.r;
      if (cx < B[0] - r || cx > B[3] + r || cy < B[1] - r || cy > B[4] + r || cz < B[2] - r || cz > B[5] + r) continue;
      let m = -1e9, f = null; for (const n of o.planes) { const d = n[0] * cx + n[1] * cy + n[2] * cz - n[3]; if (d > m) { m = d; f = n; } }
      if (m < r) this.tyre(q, f[0], f[1], f[2], m, h);
    }
    q.w += (q.drive || 0) * h / q.I;
    if (q.brake) { const d = q.brake * h / q.I; q.w = Math.abs(q.w) < d ? 0 : q.w - Math.sign(q.w) * d; }
    q.ang += q.w * h;
  }
  tyre(q, nx, ny, nz, dist, h) {
    const { v, w } = this, a = q.in * 3, b = q.out * 3, { ax, ay, az } = q;
    const an = ax * nx + ay * ny + az * nz, sn = Math.sqrt(Math.max(0, 1 - an * an));
    const pen = q.r * sn + q.wd * .5 * Math.abs(an) - dist; if (pen <= 0) return;
    let vx = (v[a] + v[b]) / 2, vy = (v[a + 1] + v[b + 1]) / 2, vz = (v[a + 2] + v[b + 2]) / 2;
    const vn = vx * nx + vy * ny + vz * nz, W = w[q.in] * .5, M = 1 / W;
    const k = q.flat ? 9e5 : 2.4e5 * (1 + Math.max(0, pen - .06) * 40), c = 2600;
    let jn = h * (k * (pen - h * vn) - c * vn) / (1 + h * W * .5 * (h * k + c)); if (jn < 0) return;
    if (jn > M * 14 * 2) jn = M * 28;
    if (jn / h > 90000 && !q.flat) { q.flat = true; q.r *= .86; this.emit(5, q.cx, q.cy - q.r, q.cz, vx, 0, vz, 1); }
    // forward = n x axis, lateral = axis minus normal part
    let fx = ny * az - nz * ay, fy = nz * ax - nx * az, fz = nx * ay - ny * ax; const fl = 1 / (Math.hypot(fx, fy, fz) + 1e-9); fx *= fl; fy *= fl; fz *= fl;
    const sx = fy * nz - fz * ny, sy = fz * nx - fx * nz, sz = fx * ny - fy * nx;
    const vf = vx * fx + vy * fy + vz * fz - q.w * q.r, vs = vx * sx + vy * sy + vz * sz;
    let jf = -vf / (W + q.r * q.r / q.I), js = -vs * M * .8;
    const mu = q.flat ? .55 : 1.0, mx = mu * jn, jt = Math.hypot(jf, js); let sl = 0;
    if (jt > mx) { jf *= mx / jt; js *= mx / jt; sl = Math.hypot(vf, vs); }
    q.w -= jf * q.r / q.I;
    const ix = (nx * jn + fx * jf + sx * js) * W, iy = (ny * jn + fy * jf + sy * js) * W, iz = (nz * jn + fz * jf + sz * js) * W;
    v[a] += ix; v[a + 1] += iy; v[a + 2] += iz; v[b] += ix; v[b + 1] += iy; v[b + 2] += iz;
    if (ny > .5) { q.load = jn / h; q.slip = sl; }
  }

  solveGround() {
    const { p, v, w, r, mat, parts } = this;
    for (const q of parts) {
      if (q.box[1] > .25) continue;
      for (let i = q.n0; i < q.n1; i++) {
        const o = i * 3, y = p[o + 1] - r[i];
        if (y >= 0 || w[i] === 0) continue;
        const vn = v[o + 1], tgt = Math.min(-y * 60, 1.5);
        if (vn > tgt) continue;
        const dn = tgt - vn; v[o + 1] = tgt;
        this.slide(i, o, 0, 1, 0, dn, .5, 0);
      }
    }
  }
  // Coulomb friction against an immovable surface, plus spark and sound events
  slide(i, o, nx, ny, nz, dn, mu, kind) {
    const { p, v, w, mat } = this;
    const vn = v[o] * nx + v[o + 1] * ny + v[o + 2] * nz;
    const tx = v[o] - vn * nx, ty = v[o + 1] - vn * ny, tz = v[o + 2] - vn * nz, t = Math.hypot(tx, ty, tz);
    if (t > 1e-6) { const s = Math.min(1, mu * dn / t); v[o] -= tx * s; v[o + 1] -= ty * s; v[o + 2] -= tz * s; }
    const j = dn / w[i];
    if (dn > .5) this.hit(j, p[o], p[o + 1], p[o + 2]);
    if (mat[i] === METAL && t > 3.5 && dn > .03) {
      if (rnd() < .035 + dn * .06) this.emit(kind, p[o], p[o + 1], p[o + 2], tx, ty, tz, Math.min(1, t / 20 + dn * .1));
    } else if (mat[i] !== METAL && dn > 1.5 && rnd() < .1) this.emit(4, p[o], p[o + 1], p[o + 2], tx, ty, tz, .5);
  }
  solveStatics() {
    const { p, v, w, r } = this;
    for (const s of this.statics) {
      const B = s.box;
      for (const q of this.parts) {
        const b = q.box; if (b[0] > B[3] || b[3] < B[0] || b[1] > B[4] || b[4] < B[1] || b[2] > B[5] || b[5] < B[2]) continue;
        for (let i = q.n0; i < q.n1; i++) {
          if (w[i] === 0) continue;
          const o = i * 3, x = p[o], y = p[o + 1], z = p[o + 2], R = r[i] + s.pad; let m = -1e9, f = null;
          for (const n of s.planes) { const d = n[0] * x + n[1] * y + n[2] * z - n[3]; if (d > m) { m = d; f = n; if (d > R) break; } }
          if (m > R) continue;
          const vn = v[o] * f[0] + v[o + 1] * f[1] + v[o + 2] * f[2], tgt = Math.min((R - m) * 60, 2);
          if (vn > tgt) continue;
          const d = tgt - vn; v[o] += f[0] * d; v[o + 1] += f[1] * d; v[o + 2] += f[2] * d;
          s.hit = Math.max(s.hit || 0, d);
          this.slide(i, o, f[0], f[1], f[2], d, s.mu, 2);
        }
      }
    }
  }

  broadphase() { // contact candidates; refreshed less often once closing speeds are low
    const { p, v, parts, tri, lim } = this, S = H * this.per; let fast = 0; this.due = this.per;
    for (const q of parts) {
      let a = 1e9, b = 1e9, c = 1e9, d = -1e9, e = -1e9, f = -1e9, vx = 0, vy = 0, vz = 0;
      for (let i = q.n0 * 3; i < q.n1 * 3; i += 3) {
        const x = p[i], y = p[i + 1], z = p[i + 2]; if (y < -50) continue;
        if (x < a) a = x; if (x > d) d = x; if (y < b) b = y; if (y > e) e = y; if (z < c) c = z; if (z > f) f = z;
        vx += v[i]; vy += v[i + 1]; vz += v[i + 2];
      }
      const m = 1 / Math.max(1, q.n1 - q.n0), B = q.box, V = q.vel; V[0] = vx * m; V[1] = vy * m; V[2] = vz * m;
      const g = .1 + Math.hypot(V[0], V[1], V[2]) * S; q.g = g;
      B[0] = a - g; B[1] = b - g; B[2] = c - g; B[3] = d + g; B[4] = e + g; B[5] = f + g;
    }
    const out = this.plist; let n = 0; const cand = this._cand || (this._cand = new Int32Array(4000));
    const tb = this._tb || (this._tb = new Float64Array(6 * 4000));
    for (const Q of parts) {
      if (Q.t1 === Q.t0) continue; let boxed = false; const bb = this._bb ||= new Float64Array(this.lim.length * 6); /* box of every panel, worked out once per search instead of once per pair of parts */
      for (const P of parts) {
        if (P === Q) continue;
        if (P.car === Q.car && ((P.loose < 0 && Q.loose < 0) || this.time - Math.max(P.loose, Q.loose) < .35 || P.noself || Q.noself)) continue;
        const b = P.box, B = Q.box, x0 = Math.max(b[0], B[0]), y0 = Math.max(b[1], B[1]), z0 = Math.max(b[2], B[2]), x1 = Math.min(b[3], B[3]), y1 = Math.min(b[4], B[4]), z1 = Math.min(b[5], B[5]);
        if (x0 > x1 || y0 > y1 || z0 > z1) continue;
        const rs = Math.abs(P.vel[0] - Q.vel[0]) + Math.abs(P.vel[1] - Q.vel[1]) + Math.abs(P.vel[2] - Q.vel[2]), g = .05 + rs * S; if (rs > fast) fast = rs;
        if (!boxed) { boxed = true; for (let t = Q.t0, o = t * 6; t < Q.t1; t++, o += 6) { const a = tri[t * 3] * 3, c = tri[t * 3 + 1] * 3, d = tri[t * 3 + 2] * 3; for (let k = 0; k < 3; k++) { const x = p[a + k], y = p[c + k], z = p[d + k]; bb[o + k] = x < y ? x < z ? x : z : y < z ? y : z; bb[o + 3 + k] = x > y ? x > z ? x : z : y > z ? y : z; } } }
        let nc = 0;
        for (let t = Q.t0; t < Q.t1 && nc < 4000; t++) {
          const u = t * 6, m = g + Math.min(lim[t], .45);
          const X0 = bb[u] - m, X1 = bb[u + 3] + m; if (X0 > x1 || X1 < x0) continue;
          const Y0 = bb[u + 1] - m, Y1 = bb[u + 4] + m; if (Y0 > y1 || Y1 < y0) continue;
          const Z0 = bb[u + 2] - m, Z1 = bb[u + 5] + m; if (Z0 > z1 || Z1 < z0) continue;
          const o = nc * 6; tb[o] = X0; tb[o + 1] = Y0; tb[o + 2] = Z0; tb[o + 3] = X1; tb[o + 4] = Y1; tb[o + 5] = Z1; cand[nc++] = t;
        }
        if (!nc) continue;
        // file the panels by where they are in the overlap (8 x 8 columns), in order, so each point meets only those around it
        const cx = 8 / Math.max(1e-6, x1 - x0), cz = 8 / Math.max(1e-6, z1 - z0), bin = this._bin ||= new Int32Array(64); let nx_ = this._nx ||= new Int32Array(40000), id = this._id ||= new Int32Array(40000), nn = 0; bin.fill(-1);
        for (let c = nc - 1; c >= 0; c--) { const o = c * 6, i0 = Math.max(0, Math.floor((tb[o] - x0) * cx)), i1 = Math.min(7, Math.floor((tb[o + 3] - x0) * cx)), j0 = Math.max(0, Math.floor((tb[o + 2] - z0) * cz)), j1 = Math.min(7, Math.floor((tb[o + 5] - z0) * cz)); if (nn > nx_.length - 70) { const a = new Int32Array(nn * 2 + 100), b = new Int32Array(nn * 2 + 100); a.set(nx_); b.set(id); nx_ = this._nx = a; id = this._id = b; } for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * 8 + i; id[nn] = c; nx_[nn] = bin[k]; bin[k] = nn++; } }
        for (let i = P.n0; i < P.n1; i++) {
          const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2];
          if (x < x0 || x > x1 || y < y0 || y > y1 || z < z0 || z > z1) continue;
          const head = n; n += 2;
          for (let e_ = bin[Math.min(7, Math.floor((z - z0) * cz)) * 8 + Math.min(7, Math.floor((x - x0) * cx))]; e_ >= 0; e_ = nx_[e_]) { const c = id[e_], o = c * 6; if (x >= tb[o] && x <= tb[o + 3] && y >= tb[o + 1] && y <= tb[o + 4] && z >= tb[o + 2] && z <= tb[o + 5]) {
            const t = cand[c], a = tri[t * 3] * 3, b = tri[t * 3 + 1] * 3, d = tri[t * 3 + 2] * 3, ax = p[a], ay = p[a + 1], az = p[a + 2], ux = p[b] - ax, uy = p[b + 1] - ay, uz = p[b + 2] - az, sx = p[d] - ax, sy = p[d + 1] - ay, sz = p[d + 2] - az;
            const nx = uy * sz - uz * sy, ny = uz * sx - ux * sz, nz = ux * sy - uy * sx, n2 = nx * nx + ny * ny + nz * nz; if (n2 < 1e-10) continue; const il = 1 / Math.sqrt(n2), qx = x - ax, qy = y - ay, qz = z - az, h = (qx * nx + qy * ny + qz * nz) * il; if (h > g + .12 || h < -lim[t] - g) continue;
            const e = .06 + g * Math.sqrt(Math.max(ux * ux + uy * uy + uz * uz, sx * sx + sy * sy + sz * sz)) * il, B = ((qy * sz - qz * sy) * nx + (qz * sx - qx * sz) * ny + (qx * sy - qy * sx) * nz) / n2; if (B < -e || B > 1 + e) continue; const C = ((uy * qz - uz * qy) * nx + (uz * qx - ux * qz) * ny + (ux * qy - uy * qx) * nz) / n2; if (C < -e || B + C > 1 + e) continue;
            out[n++] = t;
          } }
          if (n === head + 2) n = head; else { out[head] = i; out[head + 1] = n - head - 2; }
          if (n > out.length - 5000) { this.pn = n; return; }
        }
      }
    }
    this.pn = n; const m = parts.reduce((a, q) => Math.max(a, Math.hypot(q.vel[0], q.vel[1], q.vel[2])), 0); this.per = fast > 9 || (!n && m > 12) ? 4 : 10;
  }
  solvePairs() {
    const { p, v, w, r, tri, lim, mat, plist: q, pn } = this;
    for (let e = 0; e < pn;) {
      const i = q[e], cnt = q[e + 1], end = e + 2 + cnt; e += 2; const o = i * 3, wi = w[i];
      if (wi === 0) { e = end; continue; }
      const x = p[o], y = p[o + 1], z = p[o + 2], R = r[i];
      let best = -1e9, bt = -1, bu = 0, bv = 0, bx = 0, by = 0, bz = 0;
      for (; e < end; e++) {
        const t = q[e], a = tri[t * 3] * 3, b = tri[t * 3 + 1] * 3, c = tri[t * 3 + 2] * 3;
        const ax = p[a], ay = p[a + 1], az = p[a + 2], ux = p[b] - ax, uy = p[b + 1] - ay, uz = p[b + 2] - az, sx = p[c] - ax, sy = p[c + 1] - ay, sz = p[c + 2] - az;
        let nx = uy * sz - uz * sy, ny = uz * sx - ux * sz, nz = ux * sy - uy * sx; const n2 = nx * nx + ny * ny + nz * nz; if (n2 < 1e-10) continue;
        const il = 1 / Math.sqrt(n2), qx = x - ax, qy = y - ay, qz = z - az, d = (qx * nx + qy * ny + qz * nz) * il - R;
        if (d > 0 || d < -lim[t] || d < best) continue;
        const B = ((qy * sz - qz * sy) * nx + (qz * sx - qx * sz) * ny + (qx * sy - qy * sx) * nz) / n2; if (B < -.04 || B > 1.04) continue;
        const C = ((uy * qz - uz * qy) * nx + (uz * qx - ux * qz) * ny + (ux * qy - uy * qx) * nz) / n2; if (C < -.04 || B + C > 1.04) continue;
        best = d; bt = t; bu = B; bv = C; bx = nx * il; by = ny * il; bz = nz * il;
      }
      if (bt < 0) continue;
      const ia = tri[bt * 3], ib = tri[bt * 3 + 1], ic = tri[bt * 3 + 2], a = ia * 3, b = ib * 3, c = ic * 3, A = 1 - bu - bv;
      const W = wi + A * A * w[ia] + bu * bu * w[ib] + bv * bv * w[ic];
      const rx = v[o] - A * v[a] - bu * v[b] - bv * v[c], ry = v[o + 1] - A * v[a + 1] - bu * v[b + 1] - bv * v[c + 1], rz = v[o + 2] - A * v[a + 2] - bu * v[b + 2] - bv * v[c + 2];
      const vn = rx * bx + ry * by + rz * bz, tgt = Math.min(-best * this.kb, this.vb); if (vn >= tgt) continue;
      const jn = (tgt - vn) / W; let tx = rx - vn * bx, ty = ry - vn * by, tz = rz - vn * bz; const tl = Math.hypot(tx, ty, tz) + 1e-9, jt = -Math.min(.45 * jn, tl / W) / tl;
      const jx = bx * jn + tx * jt, jy = by * jn + ty * jt, jz = bz * jn + tz * jt;
      v[o] += jx * wi; v[o + 1] += jy * wi; v[o + 2] += jz * wi;
      const wa = A * w[ia], wb = bu * w[ib], wc = bv * w[ic];
      v[a] -= jx * wa; v[a + 1] -= jy * wa; v[a + 2] -= jz * wa; v[b] -= jx * wb; v[b + 1] -= jy * wb; v[b + 2] -= jz * wb; v[c] -= jx * wc; v[c + 1] -= jy * wc; v[c + 2] -= jz * wc;
      const s = Math.hypot(rx, ry, rz);
      if (s > 1) this.hit(jn, x, y, z);
      if (mat[i] === METAL && s > 5 && rnd() < .008 + jn * .0006) this.emit(1, x, y, z, v[o] + rx * .4, v[o + 1] + ry * .4, v[o + 2] + rz * .4, Math.min(1, s / 25));
    }
  }

  blast(x, y, z, R, J) { // radial velocity kick, J in m/s at the centre for a 5 kg node
    const { p, v, w, nn } = this;
    for (let i = 0; i < nn; i++) {
      if (!w[i]) continue; const o = i * 3, dx = p[o] - x, dy = p[o + 1] - y + .35, dz = p[o + 2] - z, d = Math.hypot(dx, dy, dz); if (d > R) continue;
      const f = J * (1 - d / R) ** 1.5 * Math.min(1.6, Math.sqrt(w[i] * 5)) / (d + .25); v[o] += dx * f; v[o + 1] += (dy + .5) * f; v[o + 2] += dz * f;
    }
    for (const b of this.bodies) { const dx = b.p[0] - x, dy = b.p[1] - y + .5, dz = b.p[2] - z, d = Math.hypot(dx, dy, dz); if (d < R * 1.6) { const f = J * 1.1 * (1 - d / R / 1.6) / (d + .3); b.wake(); b.v[0] += dx * f; b.v[1] += dy * f; b.v[2] += dz * f; b.w[0] += rr(-9, 9); b.w[2] += rr(-9, 9); } }
  }
}

export function convex(planes, box, o = {}) { return { planes, box, mu: .55, pad: 0, ...o }; }
export function boxStatic(cx, cz, hx, hy, hz, yaw, o) {
  const c = Math.cos(yaw), s = Math.sin(yaw), P = [[c, 0, -s, 0], [-c, 0, s, 0], [s, 0, c, 0], [-s, 0, -c, 0], [0, 1, 0, hy * 2]];
  const hh = [hx, hx, hz, hz]; for (let i = 0; i < 4; i++) P[i][3] = P[i][0] * cx + P[i][2] * cz + hh[i];
  const ex = Math.abs(c) * hx + Math.abs(s) * hz, ez = Math.abs(s) * hx + Math.abs(c) * hz;
  return convex(P, [cx - ex - .1, -1, cz - ez - .1, cx + ex + .1, hy * 2 + .1, cz + ez + .1], o);
}
export function poleStatic(cx, cz, r, h, o) {
  const P = [[0, 1, 0, h]]; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, x = Math.cos(a), z = Math.sin(a); P.push([x, 0, z, x * cx + z * cz + r]); }
  return convex(P, [cx - r - .2, -1, cz - r - .2, cx + r + .2, h + .1, cz + r + .2], { pad: .05, ...o });
}
export function rampStatic(cx, cz, len, wid, h, yaw) { // curved kicker: the upper envelope of a few planes, rising towards +forward
  const c = Math.cos(yaw), s = Math.sin(yaw), fx = c, fz = -s, out = [], n = 6, Y = t => h * t * t;
  const ex = Math.abs(c) * len / 2 + Math.abs(s) * wid / 2, ez = Math.abs(s) * len / 2 + Math.abs(c) * wid / 2;
  for (let i = 0; i < n; i++) {
    const P = [], add = (nx, ny, nz, px, py, pz) => P.push([nx, ny, nz, nx * px + ny * py + nz * pz]), a = i / n, rise = Y((i + 1) / n) - Y(a), run = len / n, sl = Math.hypot(run, rise), o = len * (a - .5);
    add(-fx * rise / sl, run / sl, -fz * rise / sl, cx + fx * o, Y(a), cz + fz * o); add(fx, 0, fz, cx + fx * len / 2, 0, cz + fz * len / 2);
    add(s, 0, c, cx + s * wid / 2, 0, cz + c * wid / 2); add(-s, 0, -c, cx - s * wid / 2, 0, cz - c * wid / 2);
    out.push(convex(P, [cx - ex - .1, -1, cz - ez - .1, cx + ex + .1, h + .1, cz + ez + .1], { mu: .3, ramp: true }));
  }
  return out;
}

// Rigid body for things that have come off: wheels, mirrors, batteries, exhausts.
export class Body {
  constructor(o) {
    this.p = o.p.slice(); this.q = o.q ? o.q.slice() : [0, 0, 0, 1]; this.v = o.v.slice(); this.w = (o.w || [0, 0, 0]).slice();
    this.im = 1 / o.m; this.ii = o.I.map(a => 1 / a); this.pts = o.pts || null; this.wheel = o.wheel || null; this.rad = o.rad; this.e = o.e ?? .3; this.mu = o.mu ?? .5; this.metal = !!o.metal;
    this.still = 0; this.asleep = false; this.born = 0; this.car = o.car; this.tag = o.tag;
  }
  wake() { this.asleep = false; this.still = 0; }
  rot(x, y, z) { const [a, b, c, d] = this.q, tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); return [x + d * tx + b * tz - c * ty, y + d * ty + c * tx - a * tz, z + d * tz + a * ty - b * tx]; }
  inv(x, y, z) { const [a, b, c, d] = this.q; const s = this.q; this.q = [-a, -b, -c, d]; const r = this.rot(x, y, z); this.q = s; return r; }
  iw(x, y, z) { const l = this.inv(x, y, z); return this.rot(l[0] * this.ii[0], l[1] * this.ii[1], l[2] * this.ii[2]); }
  contact(rx, ry, rz, nx, ny, nz, pen, h, W, vs) {
    const { v, w } = this;
    let ux = v[0] + w[1] * rz - w[2] * ry, uy = v[1] + w[2] * rx - w[0] * rz, uz = v[2] + w[0] * ry - w[1] * rx;
    if (vs) { ux -= vs[0]; uy -= vs[1]; uz -= vs[2]; }
    const vn = ux * nx + uy * ny + uz * nz, tgt = Math.max(vn < -1 ? -vn * this.e : 0, Math.min((pen - .004) * 12, 1)); if (vn >= tgt) return 0;
    const eff = (dx, dy, dz) => { const a = this.iw(ry * dz - rz * dy, rz * dx - rx * dz, rx * dy - ry * dx); return this.im + (a[1] * rz - a[2] * ry) * dx + (a[2] * rx - a[0] * rz) * dy + (a[0] * ry - a[1] * rx) * dz; };
    const jn = (tgt - vn) / eff(nx, ny, nz);
    let tx = ux - vn * nx, ty = uy - vn * ny, tz = uz - vn * nz; const t = Math.hypot(tx, ty, tz); let jt = 0;
    if (t > 1e-5) { tx /= t; ty /= t; tz /= t; jt = -Math.min(this.mu * jn, t / eff(tx, ty, tz)); }
    const jx = nx * jn + tx * jt, jy = ny * jn + ty * jt, jz = nz * jn + tz * jt;
    v[0] += jx * this.im; v[1] += jy * this.im; v[2] += jz * this.im;
    const a = this.iw(ry * jz - rz * jy, rz * jx - rx * jz, rx * jy - ry * jx); w[0] += a[0]; w[1] += a[1]; w[2] += a[2];
    if (this.metal && t > 4 && rnd() < .25) W.emit(0, this.p[0] + rx, this.p[1] + ry, this.p[2] + rz, ux, uy, uz, .4);
    if (vn < -2) W.emit(6, this.p[0] + rx, this.p[1] + ry, this.p[2] + rz, 0, -vn, 0, jn);
    return jn;
  }
  step(W, h) {
    if (this.asleep) return;
    const { p, v, w } = this; this.born += h;
    v[1] -= G * h;
    { // gyroscopic term
      const l = this.inv(w[0], w[1], w[2]), I = this.ii, a = l[1] * l[2] * (1 / I[2] - 1 / I[1]) * I[0], b = l[2] * l[0] * (1 / I[0] - 1 / I[2]) * I[1], c = l[0] * l[1] * (1 / I[1] - 1 / I[0]) * I[2];
      const m = Math.hypot(a, b, c), s = m * h > 5 ? 5 / m : h, d = this.rot(a * s, b * s, c * s); w[0] -= d[0]; w[1] -= d[1]; w[2] -= d[2];
    }
    const test = (nx, ny, nz, d) => { // support points against a half-space n.x < d
      if (this.wheel) {
        const [R, hw] = this.wheel, a = this.rot(0, 0, 1), an = a[0] * nx + a[1] * ny + a[2] * nz, L = Math.sqrt(Math.max(1e-6, 1 - an * an));
        const dx = -(nx - an * a[0]) / L * R, dy = -(ny - an * a[1]) / L * R, dz = -(nz - an * a[2]) / L * R;
        for (const s of [-hw, hw]) { const rx = dx + a[0] * s, ry = dy + a[1] * s, rz = dz + a[2] * s, D = (p[0] + rx) * nx + (p[1] + ry) * ny + (p[2] + rz) * nz - d; if (D < 0) this.contact(rx, ry, rz, nx, ny, nz, -D, h, W); }
      } else for (const q of this.pts) { const r = this.rot(q[0], q[1], q[2]), D = (p[0] + r[0]) * nx + (p[1] + r[1]) * ny + (p[2] + r[2]) * nz - d; if (D < 0) this.contact(r[0], r[1], r[2], nx, ny, nz, -D, h, W); }
    };
    if (p[1] < this.rad) test(0, 1, 0, 0);
    for (const o of W.statics) {
      const B = o.box, r = this.rad; if (p[0] < B[0] - r || p[0] > B[3] + r || p[1] > B[4] + r || p[2] < B[2] - r || p[2] > B[5] + r) continue;
      let m = -1e9, f; for (const n of o.planes) { const d = n[0] * p[0] + n[1] * p[1] + n[2] * p[2] - n[3]; if (d > m) { m = d; f = n; } } if (m < r) test(f[0], f[1], f[2], f[3]);
    }
    // sphere against car skins
    const R = this.rad * .85, P = W.p, V = W.v, T = W.tri;
    for (const q of W.parts) {
      if (q.t0 === q.t1 || (q.car === this.car && this.born < .3)) continue; const B = q.box;
      if (p[0] < B[0] - R || p[0] > B[3] + R || p[1] < B[1] - R || p[1] > B[4] + R || p[2] < B[2] - R || p[2] > B[5] + R) continue;
      let bd = -1e9, bn = null, bt = 0;
      for (let t = q.t0; t < q.t1; t++) {
        const a = T[t * 3] * 3, b = T[t * 3 + 1] * 3, c = T[t * 3 + 2] * 3, ax = P[a], ay = P[a + 1], az = P[a + 2];
        const ux = P[b] - ax, uy = P[b + 1] - ay, uz = P[b + 2] - az, sx = P[c] - ax, sy = P[c + 1] - ay, sz = P[c + 2] - az;
        const nx = uy * sz - uz * sy, ny = uz * sx - ux * sz, nz = ux * sy - uy * sx, n2 = nx * nx + ny * ny + nz * nz; if (n2 < 1e-10) continue;
        const x = p[0] - ax, y = p[1] - ay, z = p[2] - az, il = 1 / Math.sqrt(n2), d = (x * nx + y * ny + z * nz) * il; if (d > R || d < -.3 || d < bd) continue;
        const u = ((y * sz - z * sy) * nx + (z * sx - x * sz) * ny + (x * sy - y * sx) * nz) / n2, k = ((uy * z - uz * y) * nx + (uz * x - ux * z) * ny + (ux * y - uy * x) * nz) / n2;
        if (u < 0 || k < 0 || u + k > 1) continue; bd = d; bn = [nx * il, ny * il, nz * il]; bt = t;
      }
      if (bn) {
        const a = T[bt * 3] * 3, b = T[bt * 3 + 1] * 3, c = T[bt * 3 + 2] * 3, vs = [0, 1, 2].map(i => (V[a + i] + V[b + i] + V[c + i]) / 3);
        const j = this.contact(-bn[0] * R, -bn[1] * R, -bn[2] * R, bn[0], bn[1], bn[2], R - bd, h, W, vs);
        if (j) for (const n of [a, b, c]) { const s = Math.min(j * W.w[n / 3] / 3, 4); for (let i = 0; i < 3; i++) V[n + i] -= bn[i] * s; }
      }
    }
    if (p[1] < this.rad * 1.2) { const d = 1 - h * (this.wheel ? .12 : .8); w[0] *= d; w[1] *= d; w[2] *= d; }
    p[0] += v[0] * h; p[1] += v[1] * h; p[2] += v[2] * h;
    const q = this.q, [a, b, c, d] = q, e = h / 2; q[0] += e * (w[0] * d + w[1] * c - w[2] * b); q[1] += e * (w[1] * d + w[2] * a - w[0] * c); q[2] += e * (w[2] * d + w[0] * b - w[1] * a); q[3] += e * (-w[0] * a - w[1] * b - w[2] * c);
    const l = 1 / Math.hypot(q[0], q[1], q[2], q[3]); q[0] *= l; q[1] *= l; q[2] *= l; q[3] *= l;
    const E = Math.hypot(v[0], v[1], v[2]) + Math.hypot(w[0], w[1], w[2]) * this.rad; this.still = E < .12 && p[1] < 4 ? this.still + h : 0; if (this.still > .6) { this.asleep = true; v.fill(0); w.fill(0); }
  }
}
