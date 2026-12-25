/* Building kit for everything beside, above and under the rails: members, plates and boxes that belong to parts, and parts
   that can come loose. One draw call per group, however many parts have fallen.

     const K = new Kit()                      collects geometry (no graphics needed until mesh())
     const id = K.part([x, y, z], { m, h: [along, up, across], a, hp })   a rigid piece round this centre; h: half sizes, a: heading; hp: work in J it takes
     K.beam(id, a, b, w, d, colour, mat)      a member from a to b (world places), w wide, d deep
     K.box(id, c, [hx, hy, hz], a, colour, mat, tilt)   a block round c turned by heading a (hx along it)
     K.quad(id, a, b, c, d, colour, mat, uv)  K.tri(...)
     K.fine = true                            what follows is small and is not drawn from afar
     K.group(name)                            starts a new group: own mesh, own limits for drawing
     K.loose(id, v, spin)   K.step(dt, ground, hit)   K.heal()        pieces that fall, land, tumble and lie still
     mat: 0 stone or concrete, 1 timber, 2 painted or bare steel, 3 lamp (glows by K.lit[colour index]), 4 polished, 5 sign paint (flat) */
import * as THREE from 'three';
const { abs, min, max, hypot, sin, cos, sqrt, floor, round } = Math;
export const V = { add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm: a => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, len: a => hypot(...a) };
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const turn = (q, x, y, z) => { const a = q[1] * z - q[2] * y + q[3] * x, b = q[2] * x - q[0] * z + q[3] * y, c = q[0] * y - q[1] * x + q[3] * z, d = -q[0] * x - q[1] * y - q[2] * z; return [a * q[3] - d * q[0] - b * q[2] + c * q[1], b * q[3] - d * q[1] - c * q[0] + a * q[2], c * q[3] - d * q[2] - a * q[1] + b * q[0]]; };
export class Kit {
  constructor() { this.groups = []; this.parts = []; this.live = []; this.group('main'); this.dirty = true; }
  group(name, o = {}) { let g = this.groups.find(q => q.name === name); if (!g) this.groups.push(g = { name, P: [], N: [], C: [], U: [], I: [], J: [], lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9], far: 2600, ...o }); this.g = g; return g; }
  /* small members go to a second list that is left out from afar: K.fine = true */
  get L() { return this.fine ? this.g.J : this.g.I; }
  part(c, o = {}) { const id = this.parts.length; this.parts.push({ id, c: [...c], x: [...c], q: [0, 0, 0, 1], v: [0, 0, 0], w: [0, 0, 0], m: o.m || 100, h: o.h || [.5, .5, .5], a: o.a || 0, hp: o.hp ?? 5e4, W: 0, on: false, gone: false, rest: 0, box: null, tag: o.tag }); return id; }
  vert(id, p, n, col, mat, u, v) { const g = this.g, c = this.parts[id].c, k = g.P.length / 3; g.P.push(p[0] - c[0], p[1] - c[1], p[2] - c[2]); g.N.push(round(n[0] * 127), round(n[1] * 127), round(n[2] * 127), 0); g.C.push(sqrt(max(0, col[0])) * 255, sqrt(max(0, col[1])) * 255, sqrt(max(0, col[2])) * 255, mat * 16 + 8); g.U.push(u, v, id); for (let i = 0; i < 3; i++) { if (p[i] < g.lo[i]) g.lo[i] = p[i]; if (p[i] > g.hi[i]) g.hi[i] = p[i]; } return k; }
  quad(id, a, b, c, d, col, mat = 0, uv, n) { n ||= V.norm(V.cross(V.sub(b, a), V.sub(d, a))); const lu = V.len(V.sub(b, a)), lv = V.len(V.sub(d, a)), t = uv || [[0, 0], [lu, 0], [lu, lv], [0, lv]], k = this.vert(id, a, n, col, mat, ...t[0]); this.vert(id, b, n, col, mat, ...t[1]); this.vert(id, c, n, col, mat, ...t[2]); this.vert(id, d, n, col, mat, ...t[3]); this.L.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  tri(id, a, b, c, col, mat = 0) { const n = V.norm(V.cross(V.sub(b, a), V.sub(c, a))), k = this.vert(id, a, n, col, mat, 0, 0); this.vert(id, b, n, col, mat, 1, 0); this.vert(id, c, n, col, mat, 0, 1); this.L.push(k, k + 1, k + 2); }
  /* f: forward, u: up, r: right, all unit; half sizes */
  brick(id, c, f, u, r, hf, hu, hr, col, mat = 0, open = 0, top) { const p = (i, j, k) => [0, 1, 2].map(e => c[e] + f[e] * hf * i + u[e] * hu * j + r[e] * hr * k); const A = p(-1, -1, -1), B = p(1, -1, -1), C = p(1, 1, -1), D = p(-1, 1, -1), E = p(-1, -1, 1), F = p(1, -1, 1), G = p(1, 1, 1), H = p(-1, 1, 1); this.quad(id, E, F, G, H, col, mat); this.quad(id, B, A, D, C, col, mat); this.quad(id, H, G, C, D, top || col, mat); if (!(open & 1)) this.quad(id, A, B, F, E, col, mat); if (!(open & 2)) { this.quad(id, F, B, C, G, col, mat); this.quad(id, A, E, H, D, col, mat); } }
  box(id, c, h, a, col, mat = 0, open = 0, top) { const x = cos(a), z = sin(a); this.brick(id, c, [x, 0, z], [0, 1, 0], [-z, 0, x], h[0], h[1], h[2], col, mat, open, top); }
  beam(id, a, b, w, d, col, mat = 0, side) { const f = V.sub(b, a), l = V.len(f), t = V.norm(f); let r = side || (abs(t[1]) > .97 ? [1, 0, 0] : V.norm(V.cross(t, [0, 1, 0]))); const u = V.norm(V.cross(r, t)); r = V.norm(V.cross(t, u)); this.brick(id, [0, 1, 2].map(i => (a[i] + b[i]) / 2), t, u, r, l / 2, d / 2, w / 2, col, mat, 0); }
  tube(id, a, b, r0, r1, n, col, mat = 2, cap) { const t = V.norm(V.sub(b, a)), s = V.norm(abs(t[1]) > .9 ? V.cross(t, [1, 0, 0]) : V.cross(t, [0, 1, 0])), e = V.cross(t, s), at = (c, r, i) => { const q = i / n * 6.28318; return V.add(V.add(c, s, cos(q) * r), e, sin(q) * r); }; for (let i = 0; i < n; i++) { const n1 = V.norm(V.sub(at([0, 0, 0], 1, i + .5), [0, 0, 0])); this.quad(id, at(a, r0, i), at(a, r0, i + 1), at(b, r1, i + 1), at(b, r1, i), col, mat, undefined, n1); if (cap) this.tri(id, at(b, r1, i + 1), at(b, r1, i), b, col, mat); } }
  get tris() { return this.groups.reduce((a, g) => a + (g.I.length + g.J.length) / 3, 0); }

  /* ---------- drawing ---------- */
  mesh(material) {
    const n = max(1, this.parts.length), W = 256, H = Math.ceil(n * 2 / W); this.T = new Float32Array(W * H * 4); this.tex = new THREE.DataTexture(this.T, W, H, THREE.RGBAFormat, THREE.FloatType); for (const p of this.parts) this.write(p); this.tex.needsUpdate = true; this.dirty = false;
    return this.groups.filter(g => g.I.length || g.J.length).map(g => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(g.P, 3)); q.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(g.N), 4, true)); q.setAttribute('col', new THREE.BufferAttribute(new Uint8Array(g.C), 4, true)); q.setAttribute('uvp', new THREE.Float32BufferAttribute(g.U, 3)); g.main = g.I.length; g.all = g.main + g.J.length; q.setIndex(g.I.concat(g.J)); const m = new THREE.Mesh(q, material); m.frustumCulled = false; m.receiveShadow = true; m.renderOrder = 3; g.mesh = m; g.c = [0, 1, 2].map(i => (g.lo[i] + g.hi[i]) / 2); g.r = hypot(g.hi[0] - g.lo[0], g.hi[1] - g.lo[1], g.hi[2] - g.lo[2]) / 2 + 4; g.bs = new THREE.Sphere(new THREE.Vector3(...g.c), g.r); g.moved = false; g.P = g.N = g.C = g.U = g.I = g.J = []; return m; });
  }
  write(p) { this.stir = (this.stir || 0) + 1; const o = p.id * 8, T = this.T; if (!T) return; T[o] = p.x[0]; T[o + 1] = p.x[1]; T[o + 2] = p.x[2]; T[o + 3] = p.gone ? 0 : 1; T[o + 4] = p.q[0]; T[o + 5] = p.q[1]; T[o + 6] = p.q[2]; T[o + 7] = p.q[3]; this.dirty = true; }
  /* pose of every loose piece, for a replay: get() copies, set() puts them back */
  pose() { if (!this.live.length && this.kept && this.stir === this.keptAt) return this.kept; this.keptAt = this.stir; return this.kept = this.pose1(); }
  pose1() { const L = this.parts.filter(p => p.on || p.moved), A = new Float32Array(L.length * 8); L.forEach((p, i) => A.set([p.id, ...p.x, ...p.q], i * 8)); return A; }
  setPose(A, B, u = 0) { const s = new Set(); for (let i = 0; i < A.length; i += 8) { const p = this.parts[A[i]], Z = B && B[i] === A[i] ? B : A, f = k => A[i + k] + (Z[i + k] - A[i + k]) * u; p.x = [f(1), f(2), f(3)]; p.q = Z !== A && A[i + 4] * Z[i + 4] + A[i + 5] * Z[i + 5] + A[i + 6] * Z[i + 6] + A[i + 7] * Z[i + 7] > 0 ? V4norm([f(4), f(5), f(6), f(7)]) : [A[i + 4], A[i + 5], A[i + 6], A[i + 7]]; s.add(p.id); this.write(p); } for (const p of this.parts) if (p.moved && !s.has(p.id)) { p.x = [...p.c]; p.q = [0, 0, 0, 1]; this.write(p); } }
  sync() { if (this.dirty && this.tex) { this.tex.needsUpdate = true; this.dirty = false; } }

  /* ---------- pieces on the move ---------- */
  loose(id, v = [0, 0, 0], spin = [0, 0, 0]) { const p = this.parts[id]; if (p.gone) return p; if (!p.on) { p.on = p.moved = true; p.rest = 0; this.live.push(p); p.base = [cos(p.a / 2), sin(p.a / 2)]; for (const g of this.groups) if (g.c && hypot(g.c[0] - p.c[0], g.c[2] - p.c[2]) < g.r + 1) g.moved = true; } p.v = V.add(p.v, v); p.w = V.add(p.w, spin); p.rest = 0; return p; }
  /* boxes with eight corners; ground: { heightN(x, z, N, 0, y) }, solid: (p, v, r) for decks and walls */
  step(dt, ground, solid) {
    const N = [0, 1, 0]; for (let q = this.live.length - 1; q >= 0; q--) {
      const p = this.live[q]; const { x, v, w, h } = p, n = min(6, Math.ceil(dt * 120)), e = dt / n; const I = (h[0] ** 2 + h[1] ** 2 + h[2] ** 2) / 3 + .02;
      for (let k = 0; k < n; k++) {
        v[1] -= 9.81 * e; const s = hypot(v[0], v[1], v[2]), dr = 1 - min(.5, e * (.02 + s * .0025)); for (let i = 0; i < 3; i++) { v[i] *= dr; x[i] += v[i] * e; w[i] *= 1 - e * .25; }
        const dq = qmul([w[0] * e / 2, w[1] * e / 2, w[2] * e / 2, 0], p.q); p.q = V4norm([p.q[0] + dq[0], p.q[1] + dq[1], p.q[2] + dq[2], p.q[3] + dq[3]]);
        if (solid && s > .5) solid(x, v, min(h[0], h[1], h[2]));
        const r = hypot(...h), y = ground.heightN(x[0], x[2], N, 0, x[1]); if (x[1] - r > y + 2) continue; const c = cos(p.a), z = sin(p.a);
        for (let m = 0; m < 8; m++) { const a = m & 1 ? h[0] : -h[0], b = m & 2 ? h[1] : -h[1], d = m & 4 ? h[2] : -h[2], [rx, ry, rz] = turn(p.q, a * c - d * z, b, a * z + d * c), g = ground.heightN(x[0] + rx, x[2] + rz, N, 0, x[1] + ry), pen = (g - x[1] - ry) * N[1]; if (pen <= 0) continue;
          const ux = v[0] + w[1] * rz - w[2] * ry, uy = v[1] + w[2] * rx - w[0] * rz, uz = v[2] + w[0] * ry - w[1] * rx, vn = ux * N[0] + uy * N[1] + uz * N[2], want = min(pen * 14, 1.6) + (vn < -1.5 ? -vn * .22 : 0) - vn; if (want <= 0) continue;
          const tx = ux - vn * N[0], ty = uy - vn * N[1], tz = uz - vn * N[2], t = hypot(tx, ty, tz) + 1e-6, cx = ry * N[2] - rz * N[1], cy = rz * N[0] - rx * N[2], cz = rx * N[1] - ry * N[0], j = want / (1 + (cx * cx + cy * cy + cz * cz) / I) * .5, f = min(.65 * j, t * .3), jx = N[0] * j - tx / t * f, jy = N[1] * j - ty / t * f, jz = N[2] * j - tz / t * f;
          v[0] += jx; v[1] += jy; v[2] += jz; w[0] += (ry * jz - rz * jy) / I; w[1] += (rz * jx - rx * jz) / I; w[2] += (rx * jy - ry * jx) / I; x[1] += min(.02, pen * .08); }
      }
      const m = hypot(...v) + hypot(...w) * .5; p.rest = m < .35 ? p.rest + dt : 0; if (p.rest > .7 || x[1] < -400) { this.live.splice(q, 1); p.on = false; p.v = [0, 0, 0]; p.w = [0, 0, 0]; } this.write(p);
    }
  }
  heal() { this.live.length = 0; for (const p of this.parts) if (p.moved || p.gone || p.W) { p.x = [...p.c]; p.q = [0, 0, 0, 1]; p.v = [0, 0, 0]; p.w = [0, 0, 0]; p.on = p.moved = p.gone = false; p.W = p.rest = 0; this.write(p); } for (const g of this.groups) g.moved = false; }
  dispose() { this.tex?.dispose(); for (const g of this.groups) g.mesh?.geometry.dispose(); }
}
const V4norm = q => { const l = 1 / hypot(...q); return [q[0] * l, q[1] * l, q[2] * l, q[3] * l]; };
