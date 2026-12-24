// Contact between pieces of one aircraft while it is still in the air: a wing that has come off meets the fuselage, an engine
// meets the tail. The corners of every piece are kept on their side of the sheets of the others; the push goes both ways and
// the beams decide what it dents or tears. Costs nothing until something has come off, and hands over to Shell.near() and
// repel() once the main body has reached the ground.
//   S.rub = new Rub(S)     Shell calls sort() after a tear has been looked at, step() every step
const { abs, min, max, sqrt } = Math, EVERY = 8, LEAST = 6, MAXP = 6000, FAR = 4;
export class Rub {
  constructor(S) { this.S = S; this.live = this.off = false; this.force = 0; this.blows = 0; this.at = [0, 0, 0]; this.n = 0; this.thick = S.gap * .36; this.id = new Int32Array(S.maxN).fill(-1); this.node = new Int32Array(MAXP); this.sheet = new Int32Array(MAXP); this.side = new Int8Array(MAXP); this.old = new Map(); this.held = new Set(); this.box = new Map(); }
  // which pieces are there, and which of them are still bolted together inside
  sort() {
    if (this.off) return; const { S, id, held, box } = this, u = S.root, n = S.nn; if (S.crashed && !this.live) { this.off = true; return; } /* came down in one piece: the ground has it now */
    const size = new Map(); for (let i = 0; i < S.nt; i++) { const r = u[S.t[i * 3]]; size.set(r, (size.get(r) || 0) + 1); } let best = 0; this.main = -1; box.clear(); for (const [r, k] of size) if (k >= LEAST) { box.set(r, { r, k, lo: [0, 0, 0], hi: [0, 0, 0], N: [], T: [], mv: 0 }); if (k > best) { best = k; this.main = r; } }
    for (let i = 0; i < n; i++) { id[i] = u[i]; box.get(u[i])?.N.push(i); } for (let i = 0; i < S.nt; i++) box.get(u[S.t[i * 3]])?.T.push(i);
    held.clear(); for (let b = 0; b < S.nb; b++) if (S.on[b] && S.bt[b] === 2) { const a = u[S.ba[b]], c = u[S.bb[b]]; if (a !== c) held.add(a < c ? a * 65536 + c : c * 65536 + a); }
    const L = this.list = [...box.values()]; this.pairs = []; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i].r, c = L[j].r; if (!held.has(a < c ? a * 65536 + c : c * 65536 + a)) this.pairs.push([L[i], L[j]]); } this.live = this.pairs.length > 0; if (!this.live) this.n = 0;
  }
  look() { // corners close to somebody else's sheets, given the speed at which they are closing
    const { S, side, old } = this, { p, v } = S, dt = S.h * EVERY; if (S.crashed) { const M = this.box.get(this.main); if (M) for (const i of M.N) if (S.gh[i] > -1e8 && p[i * 3 + 1] - S.gh[i] < .05) { this.off = true; this.live = false; this.n = 0; return; } }
    old.clear(); for (let q = 0; q < this.n; q++) old.set(this.sheet[q] * 16384 + this.node[q], side[q]); this.n = 0;
    for (const B of this.list) { const { lo, hi } = B; lo[0] = lo[1] = lo[2] = 1e9; hi[0] = hi[1] = hi[2] = -1e9; for (const i of B.N) for (let k = 0; k < 3; k++) { const x = p[i * 3 + k], y = x + v[i * 3 + k] * dt * 1.5; if (x < lo[k]) lo[k] = x; if (y < lo[k]) lo[k] = y; if (x > hi[k]) hi[k] = x; if (y > hi[k]) hi[k] = y; } }
    const m = this.thick; for (const [A, B] of this.pairs) { let ok = true; for (let k = 0; k < 3; k++) if (A.lo[k] > B.hi[k] + m || B.lo[k] > A.hi[k] + m) { ok = false; break; } if (!ok) continue; this.gather(A, B); this.gather(B, A); }
  }
  gather(A, B) { // nodes of A, sheets of B
    const { S, node, sheet, side, old, thick } = this, { p, v, t, x0 } = S, dt = S.h * EVERY * 1.5, { lo, hi } = B, L = this.tmp ||= [], far = (S.gap * 2.1) ** 2; let m = 0; for (const i of A.N) { const o = i * 3, x = p[o], y = p[o + 1], z = p[o + 2], e = thick; if (x > lo[0] - e && x < hi[0] + e && y > lo[1] - e && y < hi[1] + e && z > lo[2] - e && z < hi[2] + e) L[m++] = i; } if (!m) return;
    const a = A.lo, b = A.hi; for (const i of B.T) { const q = t[i * 3], r = t[i * 3 + 1], s = t[i * 3 + 2], Q = q * 3, R = r * 3, T = s * 3, cx = (p[Q] + p[R] + p[T]) / 3, cy = (p[Q + 1] + p[R + 1] + p[T + 1]) / 3, cz = (p[Q + 2] + p[R + 2] + p[T + 2]) / 3; const c2 = sqrt(max((p[Q] - cx) ** 2 + (p[Q + 1] - cy) ** 2 + (p[Q + 2] - cz) ** 2, (p[R] - cx) ** 2 + (p[R + 1] - cy) ** 2 + (p[R + 2] - cz) ** 2, (p[T] - cx) ** 2 + (p[T + 1] - cy) ** 2 + (p[T + 2] - cz) ** 2)) + thick; if (cx < a[0] - c2 || cx > b[0] + c2 || cy < a[1] - c2 || cy > b[1] + c2 || cz < a[2] - c2 || cz > b[2] + c2) continue;
      const vx = v[Q], vy = v[Q + 1], vz = v[Q + 2], X0 = (x0[Q] + x0[R] + x0[T]) / 3, Y0 = (x0[Q + 1] + x0[R + 1] + x0[T + 1]) / 3, Z0 = (x0[Q + 2] + x0[R + 2] + x0[T + 2]) / 3; for (let e = 0; e < m && this.n < MAXP; e++) { const n = L[e], o = n * 3, x = p[o] - cx, y = p[o + 1] - cy, z = p[o + 2] - cz, lim = c2 + (abs(v[o] - vx) + abs(v[o + 1] - vy) + abs(v[o + 2] - vz)) * dt; if (x * x + y * y + z * z > lim * lim) continue; if ((x0[o] - X0) ** 2 + (x0[o + 1] - Y0) ** 2 + (x0[o + 2] - Z0) ** 2 < far) continue; /* were neighbours: the lips of the tear itself */
        const j = this.n++; node[j] = n; sheet[j] = i; side[j] = old.get(i * 16384 + n) || 0; } } }
  step() { if (!this.live) return; if (this.S.tick % EVERY === 0) this.look(); if (this.n) this.push(); }
  push() {
    const { S, node, sheet, side, thick, at } = this, { p, v, w, t } = S; let e = 0, m = 0, X = 0, Y = 0, Z = 0;
    for (let q = 0; q < this.n; q++) { const o = node[q] * 3, i = sheet[q] * 3, na = t[i], nb = t[i + 1], nc = t[i + 2], a = na * 3, b = nb * 3, c = nc * 3, bx = p[b] - p[a], by = p[b + 1] - p[a + 1], bz = p[b + 2] - p[a + 2], cx = p[c] - p[a], cy = p[c + 1] - p[a + 1], cz = p[c + 2] - p[a + 2], x = p[o] - p[a], y = p[o + 1] - p[a + 1], z = p[o + 2] - p[a + 2]; let nx = by * cz - bz * cy, ny = bz * cx - bx * cz, nz = bx * cy - by * cx; const l = sqrt(nx * nx + ny * ny + nz * nz); if (l < 1e-6) continue; nx /= l; ny /= l; nz /= l; const s = x * nx + y * ny + z * nz;
      if (abs(s) > thick && side[q] && s * side[q] > 0) continue; const bb = bx * bx + by * by + bz * bz, cc = cx * cx + cy * cy + cz * cz, bc = bx * cx + by * cy + bz * cz, xb = x * bx + y * by + z * bz, xc = x * cx + y * cy + z * cz, det = bb * cc - bc * bc, g1 = (cc * xb - bc * xc) / det, g2 = (bb * xc - bc * xb) / det, g0 = 1 - g1 - g2;
      if (g0 < -.04 || g1 < -.04 || g2 < -.04 || !side[q]) { side[q] = s < 0 ? -1 : 1; continue; } /* only over the sheet can it be on the wrong side of it */
      const d = s * side[q]; if (d > thick) continue; if (d < -S.gap * 1.5) { side[q] = -side[q]; continue; } nx *= side[q]; ny *= side[q]; nz *= side[q];
      const wn = w[node[q]], wa = w[na], wb = w[nb], wc = w[nc], rx = v[o] - v[a] * g0 - v[b] * g1 - v[c] * g2, ry = v[o + 1] - v[a + 1] * g0 - v[b + 1] * g1 - v[c + 1] * g2, rz = v[o + 2] - v[a + 2] * g0 - v[b + 2] * g1 - v[c + 2] * g2, vn = rx * nx + ry * ny + rz * nz, tgt = min((thick - d) * 9, FAR); if (vn >= tgt) continue;
      const J = (tgt - vn) / (wn + g0 * g0 * wa + g1 * g1 * wb + g2 * g2 * wc) * .7, tx = rx - vn * nx, ty = ry - vn * ny, tz = rz - vn * nz, ts = sqrt(tx * tx + ty * ty + tz * tz) + 1e-6, jt = min(.3 * J, ts / (wn + wa) * .4) / ts, ix = nx * J - tx * jt, iy = ny * J - ty * jt, iz = nz * J - tz * jt;
      v[o] += ix * wn; v[o + 1] += iy * wn; v[o + 2] += iz * wn; const f0 = g0 * wa, f1 = g1 * wb, f2 = g2 * wc; v[a] -= ix * f0; v[a + 1] -= iy * f0; v[a + 2] -= iz * f0; v[b] -= ix * f1; v[b + 1] -= iy * f1; v[b + 2] -= iz * f1; v[c] -= ix * f2; v[c + 1] -= iy * f2; v[c + 2] -= iz * f2;
      if (vn < -6) { S.dmg[node[q]] += .03; S.dmg[na] += .02; S.dmg[nb] += .02; S.dmg[nc] += .02; e -= vn; X += p[o]; Y += p[o + 1]; Z += p[o + 2]; m++; } }
    if (m) { at[0] = X / m; at[1] = Y / m; at[2] = Z / m; this.force += e; this.blows++; this.when = S.time; }
  }
}
