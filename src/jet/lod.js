// Draws only what can be seen of a mesh whose parts hang on "bones" (the rescue Kit; the cargo has lean.js): every part has a light version made from
// it by itself, and each picture a list says which bones are drawn in full (near), light (farther off), with their main parts only (far) or not at all (outside the picture,
// too small to notice, inside a closed hull). Shadows get a list of their own: light parts near the place where the shadow map lies.
// Still one draw call, and one for the shadow.
//   light(part) -> geometry or null       a box, a prism or a ball for a part made of many triangles; null: too small to matter
//   const L = new Lod(mesh, bones, data, world)     bones: [{ full: [first, count], light: [first, count], far: [first, count], c: centre, r: radius }]
//   data: eight numbers a bone: place, scale (0: hidden; ignored if L.loose), turn      world: { lens: camera, sun, q }
//   L.skip = i => true for a bone nobody can see      The rest happens by itself when the mesh is about to be drawn.
import * as THREE from 'three';
const { hypot, min, max, abs, cos, sin, PI } = Math, MADE = new WeakMap(), SMALL = .11;
export function light(g) {
  if (MADE.has(g)) return MADE.get(g); let out = g; const P = g.attributes.position, n = P.count, a = P.array, T = (g.index ? g.index.count : n) / 3, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < n * 3; i++) { const k = i % 3; if (a[i] < lo[k]) lo[k] = a[i]; if (a[i] > hi[k]) hi[k] = a[i]; } const h = [0, 1, 2].map(k => (hi[k] - lo[k]) / 2), m = [0, 1, 2].map(k => (hi[k] + lo[k]) / 2);
  if (max(...h) * 2 < SMALL) out = null; else if (T > 12) {
    /* round or square, seen along each axis? */ const round = k => { const u = (k + 1) % 3, v = (k + 2) % 3; for (let i = 0; i < n; i++) if (((a[i * 3 + u] - m[u]) / h[u]) ** 2 + ((a[i * 3 + v] - m[v]) / h[v]) ** 2 > 1.08) return false; return true; } /* a bevelled box is not round */, R = [round(0), round(1), round(2)], all = R.every(Boolean), ax = R.indexOf(true); let q;
    if (all) { q = new THREE.IcosahedronGeometry(1, 0).scale(...h); } else if (ax >= 0) { const s = max(...h) > .22 ? 8 : 5; q = new THREE.CylinderGeometry(1, 1, 2, s, 1); if (ax === 0) q.rotateZ(PI / 2); if (ax === 2) q.rotateX(PI / 2); q.scale(...h); } else q = new THREE.BoxGeometry(h[0] * 2, h[1] * 2, h[2] * 2); q = q.index ? q.toNonIndexed() : q; q.translate(...m); if (all) { const p = q.attributes.position, N = q.attributes.normal; for (let i = 0; i < p.count; i++) { const x = (p.getX(i) - m[0]) / h[0] ** 2, y = (p.getY(i) - m[1]) / h[1] ** 2, z = (p.getZ(i) - m[2]) / h[2] ** 2, l = hypot(x, y, z) || 1; N.setXYZ(i, x / l, y / l, z / l); } }
    if (q.attributes.position.count / 3 < T) { const mean = (k, w) => { const s = g.attributes[k]; if (!s) return null; const o = Array(w).fill(0); for (let i = 0; i < n * w; i++) o[i % w] += s.array[i] / n; return o; }, N = q.attributes.position.count; for (const [k, w] of [['color', 3], ['rm', 2], ['fx', 1]]) { const v = mean(k, w); if (!v) continue; if (k === 'fx') v[0] = g.attributes.fx.array[0]; q.setAttribute(k, new THREE.BufferAttribute(new Float32Array(N * w).map((_, i) => v[i % w]), w)); } q.deleteAttribute('uv'); out = q; }
  } MADE.set(g, out); return out;
}
// the light versions of a bone's parts, the largest first, and how many of them are enough from far away
const size = g => { const a = g.attributes.position.array, b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let i = 0; i < a.length; i++) { const k = i % 3; b[k] = min(b[k], a[i]); b[k + 3] = max(b[k + 3], a[i]); } return [0, 1, 2].map(k => b[k + 3] - b[k] + .01).reduce((x, y) => x * y) ** (1 / 3); };
export function lights(parts) { const L = parts.map(light).filter(Boolean).map(g => [size(g), g]).sort((a, b) => b[0] - a[0]), top = L.length ? L[0][0] : 0; let n = 0; L.forEach(([s, g]) => { if (s > top * .55 && n < 6) n++; }); return { L: L.map(q => q[1]), n }; }
// the ball round some parts, for asking whether they are in the picture
export function ball(L) { const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const g of L) { const a = g.attributes.position.array; for (let i = 0; i < a.length; i++) { const k = i % 3; b[k] = min(b[k], a[i]); b[k + 3] = max(b[k + 3], a[i]); } } const c = [0, 1, 2].map(k => (b[k] + b[k + 3]) / 2); return { c, r: hypot(b[3] - c[0], b[4] - c[1], b[5] - c[2]) || .01 }; }
const M = new THREE.Matrix4(), F = new THREE.Frustum(); let ID = new Uint32Array(0);
export class Lod {
  constructor(mesh, bones, data, world) {
    this.m = mesh; this.B = bones; this.D = data; this.w = world; this.loose = false; this.skip = null; let f = 0, l = 0, top = 0; for (const b of bones) { f += b.full[1]; l += b.light[1]; top = max(top, b.full[0] + b.full[1], b.light[0] + b.light[1]); } if (ID.length < top) ID = Uint32Array.from({ length: top }, (_, i) => i); this.st = new Uint8Array(bones.length); this.sh = new Uint8Array(bones.length); this.first = true; this.near = (world.q ?? 1) < .9 ? 1 : 2.4;
    const g = mesh.geometry, A = this.A = new THREE.BufferAttribute(new Uint32Array(f + l * 2), 1); A.setUsage(THREE.DynamicDrawUsage); g.setIndex(A); this.s = this.n = 0; const self = this, up = mesh.updateMatrixWorld; mesh.updateMatrixWorld = function (force) { up.call(this, force); if (this.visible) self.sort(); }; mesh.onBeforeShadow = () => g.setDrawRange(0, self.s); mesh.onAfterShadow = () => g.setDrawRange(self.s, self.n);
  }
  sort() {
    const { B, D, st, sh, w, near } = this, cam = w.lens; if (!cam) return; cam.updateMatrixWorld(); F.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const Q = F.planes, C = cam.position, zoom = 1 / Math.tan((cam.fov || 50) * PI / 360), sun = w.sun?.target?.position, S = sun ? w.sun.shadow.camera.right * 1.25 + 4 : 0; let change = this.first; this.first = false;
    for (let i = 0; i < B.length; i++) {
      const b = B[i], o = i * 8, s = this.loose ? 1 : D[o + 3]; let a = 0, c = 0; if (s > 0 && b.full[1] && !this.skip?.(i)) {
        const [x0, y0, z0] = b.c, qx = D[o + 4], qy = D[o + 5], qz = D[o + 6], qw = D[o + 7], t0 = 2 * (qy * z0 - qz * y0), t1 = 2 * (qz * x0 - qx * z0), t2 = 2 * (qx * y0 - qy * x0), x = D[o] + (x0 + qw * t0 + qy * t2 - qz * t1) * s, y = D[o + 1] + (y0 + qw * t1 + qz * t0 - qx * t2) * s, z = D[o + 2] + (z0 + qw * t2 + qx * t1 - qy * t0) * s, r = b.r * s; let see = true; for (let k = 0; k < 6; k++) { const p = Q[k], e = p.normal; if (e.x * x + e.y * y + e.z * z + p.constant < -r) { see = false; break; } }
        if (see) { const d = max(.1, hypot(x - C.x, y - C.y, z - C.z)) * 1.9 / zoom, lim = (9 + r * 3) * near; /* once light it stays light a little longer */ a = d - r < lim * (st[i] === 1 ? 1.12 : 1) ? 1 : r / d < .003 ? 0 : d - r > 34 * near ? 3 : 2; } if (sun && r > .13 && y > -5e3 && hypot(x - sun.x, z - sun.z) < S + r) c = 1;
      } if (st[i] !== a || sh[i] !== c) { st[i] = a; sh[i] = c; change = true; }
    }
    if (!change) return; const I = this.A.array; let n = 0; const add = q => { I.set(ID.subarray(q[0], q[0] + q[1]), n); n += q[1]; }; for (let i = 0; i < B.length; i++) if (sh[i]) add(B[i].far); this.s = n; for (let i = 0; i < B.length; i++) if (st[i]) add(st[i] === 1 ? B[i].full : st[i] === 2 ? B[i].light : B[i].far); this.n = n - this.s; this.A.clearUpdateRanges(); this.A.addUpdateRange(0, n); this.A.needsUpdate = true; this.m.geometry.setDrawRange(this.s, this.n);
  }
}
