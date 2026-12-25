// Trees and hedges that push back. A trunk is a post that takes a force it can stand and an amount of work before it snaps; what hits it
// is stopped node by node, so a wing is cut open by a tree rather than slowed as a whole. Crowns and hedges are drag, and leaves.
//
//   const W = new Wood(world)    W.contact(shell) every physics step    W.bit(p, v, a, r) for loose pieces and cargo
//   W.fell = (i, T, vx, vz, p) => {}    a trunk snapped or a bush was flattened (T.bush)    W.leaves = (p, v, bush) => {}
const T4 = 4096, wrap = d => d - T4 * Math.round(d / T4), { hypot, floor, min, max, sqrt } = Math;
const TOP = 16; // m, no tree is taller unless the map says so (treeTop)
export class Wood {
  constructor(w) { this.w = w; this.fell = () => { }; this.leaves = () => { }; }
  // is there anything at all in the squares of 16 m that a place with r round it touches? r up to 16
  any(x, z, r) { const S = this.w.gs; if (!S) return false; const i0 = floor((x - r) / 16), i1 = floor((x + r) / 16), j0 = floor((z - r) / 16), j1 = floor((z + r) / 16); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = ((j & 255) << 8) + (i & 255); if (S[c] !== S[c + 1]) return true; } return false; }
  // calls f(i, T, dx, dz) for each standing tree within r + its own reach; dx, dz point from the tree to the place
  around(x, z, r, f) {
    const w = this.w, S = w.gs, L = w.gi, N = w.trunks; if (!S) return; const i0 = floor((x - r) / 16), i1 = floor((x + r) / 16), j0 = floor((z - r) / 16), j1 = floor((z + r) / 16);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = ((j & 255) << 8) + (i & 255); for (let k = S[c], e = S[c + 1]; k < e; k++) { const T = N[L[k]]; if (T.down) continue; const dx = wrap(x - T.x), dz = wrap(z - T.z); if (T.f && w.home(x - dx, z - dz) !== (T.f === 1)) continue; f(L[k], T, dx, dz); } }
  }
  contact(S) {
    const { p, v, w, nn, h: H } = S, W = S.wood ||= { hit: [], low: [], bits: 0 };
    if (S.tick % 16 === 0) { // who is low enough, and what do leaves and twigs do to them
      const top = this.w.treeTop || TOP, wide = this.w.treeTop ? 9 : 5, L = W.low; L.length = 0; W.hit.length = 0; const world = this.w; let gy = 0, gx = 1e9, gz = 0; for (let i = 0; i < nn; i++) { const o = i * 3; if (S.slp[i] > 15) continue; if (Math.abs(p[o] - gx) + Math.abs(p[o + 2] - gz) > 12) { gx = p[o]; gz = p[o + 2]; gy = world.base(gx, gz); } if (p[o + 1] < gy + top + 5) L.push(i); }
      const dt = H * 16; for (const i of L) { const o = i * 3, x = p[o], y = p[o + 1], z = p[o + 2], sp = hypot(v[o], v[o + 1], v[o + 2]), reach = .75 + sp * dt; let k = 0, bush = false; if (!this.any(x, z, wide)) continue;
        this.around(x, z, wide, (id, T, dx, dz) => { const d2 = dx * dx + dz * dz, a = y - T.y; if (T.bush) { const r = T.h * .8; if (d2 < r * r && a < T.h && a > -1) { k = max(k, .05); bush = true; T.W = (T.W || 0) + sp * sp * .5 * sp * dt * .05 / w[i]; if (T.W > 2600 && sp > 5) this.down(id, T, v[o], v[o + 2], [x, y, z]); } return; }
          if (a > T.h || a < -1) return; if (d2 < (T.r + reach) ** 2) W.hit.push(i, id); const c = (a / T.h - T.cy) / T.ch; if (d2 < T.cr * T.cr * (1 - c * c)) k = max(k, .014); });
        if (k && sp > .5) { const q = 1 / (1 + dt * (k * sp + (bush ? 1.5 : .3))); v[o] *= q; v[o + 1] *= q; v[o + 2] *= q; S.slp[i] = 0; if (sp > 9 && ++W.bits % (bush ? 14 : 22) === 0) this.leaves([x, y, z], [v[o], v[o + 1], v[o + 2]], bush); } } }
    const L = W.hit, N = this.w.trunks; for (let q = 0; q < L.length; q += 2) { const i = L[q], T = N[L[q + 1]]; if (T.down) continue; const o = i * 3, dx = wrap(p[o] - T.x), dz = wrap(p[o + 2] - T.z), a = (p[o + 1] - T.y) / T.h; if (a > 1) continue; const R = T.r * (1.1 - .7 * max(a, 0)) + .3, d = hypot(dx, dz); if (d >= R) continue;
      const nx = d > .02 ? dx / d : 1, nz = d > .02 ? dz / d : 0, sp = hypot(v[o], v[o + 2]); let vx = nx, vz = nz; if (sp > 3 && v[o] * nx + v[o + 2] * nz < -.5 * sp) { vx = -v[o] / sp; vz = -v[o + 2] / sp; } /* square on: straight back along its path */
      const vn = v[o] * vx + v[o + 2] * vz, want = min((R - d) * 25, 1.5) - vn; if (want <= 0) continue; const j = min(want, T.F * H * w[i]); v[o] += vx * j; v[o + 2] += vz * j; const f = min(1, .25 * j / (Math.abs(v[o + 1]) + 1e-6)); v[o + 1] *= 1 - f; S.slp[i] = 0;
      if (vn < -1) { const E = j / w[i] * -vn; T.W = (T.W || 0) + E; if (-vn > (T.V || 0)) T.V = -vn; S.dmg[i] = min(1, S.dmg[i] + min(.05, j * .004)); if (vn < -4 && S.ev.length < 400 && (S.tick + i) % 9 === 0) S.ev.push([2, p[o], p[o + 1], p[o + 2], v[o] + nx * 3, v[o + 1] + 1, v[o + 2] + nz * 3, j, 8]); if (T.W > T.E + T.M * T.V * T.V * .5) /* snapped, and got out of the way */ this.down(L[q + 1], T, sp ? -vx * sp : nx, sp ? -vz * sp : nz, [p[o], p[o + 1], p[o + 2]]); } }
  }
  down(i, T, vx, vz, p) { if (!T.down) this.fell(i, T, vx, vz, p); }
  bit(p, v, a, r) { // a loose piece: bounces off a trunk, is caught by a hedge
    { const S = this.w.gs; if (!S) return false; const x = p[a], z = p[a + 2], i0 = floor((x - 2.6) / 16) & 255, i1 = floor((x + 2.6) / 16) & 255, j0 = (floor((z - 2.6) / 16) & 255) << 8, j1 = (floor((z + 2.6) / 16) & 255) << 8; if (S[j0 + i0] === S[j0 + i0 + 1] && S[j0 + i1] === S[j0 + i1 + 1] && S[j1 + i0] === S[j1 + i0 + 1] && S[j1 + i1] === S[j1 + i1 + 1]) return false; }
    const sp = Math.sqrt(v[a] * v[a] + v[a + 2] * v[a + 2]); if (sp < .4) return false; const y = p[a + 1]; let hit = false;
    /* most pieces are nowhere near a tree: look in the one or two squares first */
    this.around(p[a], p[a + 2], 2.6, (i, T, dx, dz) => { if (dx > 3 || dx < -3 || dz > 3 || dz < -3) return; const h = y - T.y, d = hypot(dx, dz); if (h > T.h || h < -1) return; if (T.bush) { if (d < T.h * .8) { const q = 1 - min(.12, .02 + sp * .004); v[a] *= q; v[a + 1] *= q; v[a + 2] *= q; } return; } const R = T.r + min(r, 1) * .7; if (d >= R) return; const nx = d > .01 ? dx / d : 1, nz = d > .01 ? dz / d : 0, vn = v[a] * nx + v[a + 2] * nz, q = min(R - d, .4); p[a] += nx * q; p[a + 2] += nz * q; if (vn < 0) { v[a] = (v[a] - nx * 1.3 * vn) * .8; v[a + 2] = (v[a + 2] - nz * 1.3 * vn) * .8; hit = true; } }); return hit;
  }
}
// what a tree of this kind and height can take: k 0 broad, 1 slim, 2 fir, 3 bush
export function timber(k, h) { const r = h * (k === 2 ? .018 : .024), [cr, cy, ch] = [[.42, .62, .38], [.25, .5, .43], [.22, .45, .48], [0, 0, 1]][k] || [.4, .6, .4]; return { r, bush: k === 3, cr: cr * h, cy, ch, V: 0, F: 1.4e6 * (r / .28) ** 2, E: 1.5e5 * (r / .28) ** 3, M: 620 * (r / .28) ** 2.5, W: 0 }; }
// long open stretches where an aircraft in trouble can come down: [x, z, dirX, dirZ, half length, half width]
export function strips({ r, height, dens, taken, n = 14 }) {
  const L = []; for (let q = 0; q < 5000 && L.length < n; q++) { const x = r() * T4, z = (r() - .5) * 1150, a = (r() - .5) * 1.1, c = Math.cos(a), s = Math.sin(a), hl = (L.length < 7 && q < 1500 ? 400 : 290) + r() * 130, hw = 42; if (L.some(o => hypot(wrap(o[0] - x), o[1] - z) < 380)) continue; let ok = true, prev = [], lo = 1e9, hi = -1e9;
    for (let u = -hl; ok && u <= hl; u += 45) for (let k = -1; k < 2; k++) { const X = x + c * u - s * k * hw * .8, Z = z + s * u + c * k * hw * .8, y = height(X, Z); if (y > 34 || dens(X, Z) > .06 || taken(X, Z) || prev[k + 1] !== undefined && Math.abs(y - prev[k + 1]) > 2.6) { ok = false; break; } prev[k + 1] = y; lo = min(lo, y); hi = max(hi, y); }
    if (ok && hi - lo < 11) L.push([x, z, c, s, hl, hw]); } return L;
}
export const inStrip = (L, x, z, m = 0) => L.some(([a, b, c, s, hl, hw]) => { const dx = wrap(x - a), dz = z - b, u = Math.abs(dx * c + dz * s), v = Math.abs(dz * c - dx * s); return u < hl + m && v < hw + m; });
