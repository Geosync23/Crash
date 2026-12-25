/* One mesh with many things in it, each at its own place in a small texture: send only the triangles that matter for this picture.

     tend.on = true                        said by a mode that calls tend() for every picture; until then every mesh is sent whole
     tend(camera, height, sun)             just before a picture is drawn; height in real pixels; sun: the light with the shadow, or nothing
     new Herd(mesh, data, lists, reach)    data: eight numbers for each thing, x y z scale and its turn, as the mesh reads them
                                           lists[i][level]: numbers of the corners of thing i; reach[i]: how far it stretches from its place
     yield* pack(parts, L)                 for a Kit (rescue-models.js): coarser versions of [shape, thing] pairs, put behind the corners in L

   A thing is left out while it is hidden (scale 0) or outside the picture, is drawn more coarsely from the distance at which nobody can tell, and
   throws a shadow only where the shadow map reaches and only if the shadow is more than a few pixels. Nothing here changes what the things do. */
import * as THREE from 'three';
const { abs, max, min, hypot, round, sqrt, tan, PI } = Math;
export const CELLS = [0, .022, .045, .1], LV = CELLS.length, NEAR = [0, 3.5, 4.5, 6]; /* a version is used from the distance at which its cell is that many pixels; the shape is then wrong by about a third of that */

/* one part with the corners inside each small cell made one. null: leave it as it is; false: too small to be worth a triangle */
export function melt(g, cell, big = 1e9) {
  const P = g.attributes.position.array, n = P.length / 3; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox, c = [(b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2], E = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z], size = hypot(...E);
  if (size < cell * 1.3 && size < big) return false; if (n <= 36) return null; /* a box is a box */
  const N = g.attributes.normal.array, C = g.attributes.color.array, slim = E.map(e => e < cell * 2), bin = (v, j) => slim[j] ? +(v > 0) : round(v / cell) + 500, spots = new Map(), verts = new Map(), at = new Int32Array(n), S = [], V = []; let area = 0;
  for (let i = 0; i < n; i++) {
    const o = i * 3, k = (bin(P[o] - c[0], 0) * 1024 + bin(P[o + 1] - c[1], 1)) * 1024 + bin(P[o + 2] - c[2], 2); let s = spots.get(k); if (s === undefined) { spots.set(k, s = S.length); S.push([0, 0, 0, 0]); } const q = S[s]; q[0] += P[o]; q[1] += P[o + 1]; q[2] += P[o + 2]; q[3]++;
    const x = abs(N[o]), y = abs(N[o + 1]), z = abs(N[o + 2]), w = x >= y && x >= z ? 0 : y >= z ? 1 : 2, h = round(C[o] * 40) * 1681 + round(C[o + 1] * 40) * 41 + round(C[o + 2] * 40), kv = (s * 6 + w * 2 + (N[o + w] > 0)) * 131072 + h % 131072; let v = verts.get(kv); if (v === undefined) { verts.set(kv, v = V.length); V.push([s, i, 0, 0, 0]); } if (i % 3 === 0) { const a = P[o + 3] - P[o], d = P[o + 4] - P[o + 1], e = P[o + 5] - P[o + 2], f = P[o + 6] - P[o], h = P[o + 7] - P[o + 1], m = P[o + 8] - P[o + 2]; area = hypot(d * m - e * h, e * f - a * m, a * h - d * f) + 1e-9; } /* a large flat face outweighs its bevelled edges, or slabs would be shaded like barrels */
    const u = V[v]; u[2] += N[o] * area; u[3] += N[o + 1] * area; u[4] += N[o + 2] * area; at[i] = v;
  }
  /* a thin part keeps two sides, or a rod would become a line: half way between the mean of its corners and the outermost one */
  for (const q of S) for (let j = 0; j < 3; j++) { const m = q[j] / q[3]; q[j] = slim[j] ? (m + c[j] + (m > c[j] ? .5 : -.5) * E[j]) / 2 : m; }
  const idx = [], seen = new Set(), M = V.length; for (let i = 0; i < n; i += 3) { const a = at[i], d = at[i + 1], e = at[i + 2]; if (V[a][0] === V[d][0] || V[d][0] === V[e][0] || V[a][0] === V[e][0]) continue; const lo = min(a, d, e), hi = max(a, d, e), k = (lo * M + a + d + e - lo - hi) * M + hi; if (seen.has(k)) continue; seen.add(k); idx.push(a, d, e); }
  if (!idx.length) return false; if (idx.length >= n) return null; const pos = new Float32Array(M * 3), nor = new Float32Array(M * 3), src = new Int32Array(M); V.forEach((u, i) => { const l = hypot(u[2], u[3], u[4]) || 1; for (let j = 0; j < 3; j++) { pos[i * 3 + j] = S[u[0]][j]; nor[i * 3 + j] = u[2 + j] / l; } src[i] = u[1]; }); return { pos, nor, src, idx };
}

const DONE = new WeakMap(), KIT = [0, 1, 2, 3]; /* two coarser versions are enough for vehicles; people (src/people/figure.js) bring three of their own: g.lod */
export function* pack(parts, L) {
  const at = [], base = L[0][2].length / 3; let n = 0, extra = 0, m = 0; const big = []; for (const [g, id] of parts) { if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox; big[id] = max(big[id] || 0, hypot(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z)); }
  for (const [g, id] of parts) { let q = DONE.get(g); const c = g.attributes.position.count; if (!q) { DONE.set(g, q = g.lod ? g.lod.map(s => s && { pos: s.p, nor: s.normals, col: s.c, rm: s.m, idx: s.i, src: { length: s.p.length / 3 } }) : KIT.map(l => l > 1 ? melt(g, CELLS[l], big[id]) : null)); if ((m += c) > 1500) { m = 0; yield; } } at.push(q); for (const v of q) if (v) extra += v.src.length; }
  for (const e of L) { const [k, z, a] = e, A = new Float32Array((base + extra) * z); A.set(a); e[2] = A; void k; } yield;
  const A = Object.fromEntries(L.map(([k, z, a]) => [k, [z, a]])), lists = [], reach = []; let free = base, i = 0;
  for (const [g, id] of parts) {
    const c = g.attributes.position.count, B = lists[id] ||= Array.from({ length: LV }, () => []), P = g.attributes.position.array; for (let k = 0; k < P.length; k += 3) reach[id] = max(reach[id] || 0, P[k] * P[k] + P[k + 1] * P[k + 1] + P[k + 2] * P[k + 2]);
    let was = null; KIT.forEach((l, e) => { let q = at[i][e], ix; if (q === false) ix = []; else if (!q) ix = was || (g.index ? Array.from(g.index.array, k => n + k) : Array.from({ length: c }, (_, k) => n + k)); else { ix = q.idx.map(k => k + free); A.position[1].set(q.pos, free * 3); A.normal[1].set(q.nor, free * 3); for (const [k, [z, a]] of Object.entries(A)) if (k !== 'position' && k !== 'normal') if (q.col) { if (k === 'color') a.set(q.col, free * z); else if (k === 'rm') a.set(q.rm, free * z); else if (k === 'uv') for (let j = 0; j < q.src.length; j++) { a[(free + j) * 2] = .5; a[(free + j) * 2 + 1] = .985; } else if (k === 'sid') a.fill(id, free, free + q.src.length); } else q.src.forEach((s, j) => { for (let y = 0; y < z; y++) a[(free + j) * z + y] = a[(n + s) * z + y]; }); free += q.src.length; } if (!e || g.lod) was = ix; for (const k of ix) B[l].push(k); });
    n += c; i++; if ((m += c) > 4000) { m = 0; yield; }
  }
  return { lists: lists.map(B => B.map(q => Uint32Array.from(q))), reach: reach.map(sqrt) };
}

const ALL = new Set(), FR = new THREE.Frustum(), PV = new THREE.Matrix4(), FW = new THREE.Vector3(), SD = new THREE.Vector3();
export class Herd {
  constructor(mesh, data, lists, reach) {
    this.m = mesh; this.data = data; this.lists = lists; this.reach = reach; const n = lists.length, g = this.g = mesh.geometry; this.level = new Int8Array(n).fill(-2); this.show = new Uint8Array(n); let size = 0; for (const q of lists) size += max(...q.map(v => v.length)); this.ix = new THREE.BufferAttribute(new Uint32Array(size), 1).setUsage(THREE.DynamicDrawUsage); g.setIndex(this.ix);
    /* in the index: things that only throw a shadow, things that do both, things that are only seen */
    let k = 0; for (const q of lists) { this.ix.array.set(q[0], k); k += q[0].length; } this.a = 0; this.b = this.n = k; const main = () => g.setDrawRange(this.a, this.n - this.a); mesh.onBeforeRender = main; mesh.onAfterShadow = main; mesh.onBeforeShadow = () => g.setDrawRange(0, this.b); main(); this.age = 99; this.px = 0; this.at = new THREE.Vector3(1e9, 0, 0); this.fw = new THREE.Vector3(); this.close = 0; ALL.add(this);
  }
  dispose() { ALL.delete(this); }
  /* L: numbers of the things that make up one person each. Only the few nearest people of all are ever drawn in full */
  people(L) { this.folk = L; this.whose = new Int16Array(this.lists.length).fill(-1); L.forEach((q, k) => { for (const i of q) this.whose[i] = k; }); this.top = new Uint8Array(L.length); }
  /* for those who know more: before() for each round, rule(i, d, level) may change this.l (LV: leave out) and this.s (shadow) */
  before() { } rule() { }
  frame(cam, px, sun) {
    const p = cam.position; let on = this.m.visible && !!this.m.parent; if (!on) { this.age = 99; return; } if (++this.age < 5 && !tend.full === !this.whole_ && abs(px / this.px - 1) < .03 && FW.dot(this.fw) > .9988 && p.distanceTo(this.at) < max(.5, this.close * .1)) return; this.age = 0; this.whole_ = tend.full; this.px = px; this.fw.copy(FW); this.at.copy(p); this.before(p);
    const D = this.data, n = this.lists.length, F = FR.planes, T = sun?.target.position, W = sun ? sun.shadow.camera.right * 1.45 + 2 : 0; if (sun) SD.copy(sun.position).sub(T).normalize(); let diff = false, close = 1e9;
    for (let i = 0; i < n; i++) {
      const o = i * 8, r = this.reach[i], X = D[o], Y = D[o + 1], Z = D[o + 2], was = this.level[i]; let l = 0, w = 0;
      if (this.kit && D[o + 3] === 0) l = LV; else {
        const x = X - p.x, y = Y - p.y, z = Z - p.z, e = sqrt(x * x + y * y + z * z), d = max(.1, e - r); if (d < close) close = d; while (l < LV - 1 && CELLS[l + 1] * px / d < NEAR[l + 1] * (was > l && was < LV ? 1.12 : 1)) l++;
        w = 2; const pad = r + .6 + .12 * e; for (let k = 0; k < 4; k++) if (F[k].normal.x * X + F[k].normal.y * Y + F[k].normal.z * Z + F[k].constant < -pad) { w = 0; break; }
        let s = r * px / d > 5; if (s && sun) { const a = X - T.x, b = Y - T.y, c = Z - T.z, t = a * SD.x + b * SD.y + c * SD.z; s = a * a + b * b + c * c - t * t < (W + r) * (W + r); } this.l = l; this.s = s; this.rule(i, d); if (this.whose && !this.l && tend.things < 9 && this.whose[i] >= 0 && !this.top[this.whose[i]]) this.l = 1; if (tend.full) { this.l = 0; this.s = true; w = 2; } l = this.l; if (this.s) w |= 1; if (!w) l = LV;
      }
      if (l !== was || w !== this.show[i]) { this.level[i] = l; this.show[i] = w; diff = true; }
    }
    this.close = close < 1e9 ? close : 0; if (!diff) return; const A = this.ix.array; let k = 0; for (const w of [1, 3, 2]) { for (let i = 0; i < n; i++) if (this.show[i] === w && this.level[i] < LV) { const q = this.lists[i][this.level[i]]; A.set(q, k); k += q.length; } if (w === 1) this.a = k; if (w === 3) this.b = k; }
    this.n = k; this.ix.clearUpdateRanges(); this.ix.addUpdateRange(0, k); this.ix.needsUpdate = true; this.g.setDrawRange(this.a, k - this.a);
  }
}
export function tend(camera, height, sun) { if (!ALL.size) return; camera.updateMatrixWorld(); FR.setFromProjectionMatrix(PV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); camera.getWorldDirection(FW); const px = height / (2 * tan(camera.fov * PI / 360)); crowd(camera.position); for (const h of ALL) h.frame(camera, px * tend.things, sun); }
let turn_ = 0; const FULL = 6, C = [];
function crowd(p) { if (++turn_ % 6) return; C.length = 0; for (const h of ALL) { if (!h.folk || !h.m.visible || !h.m.parent) continue; const D = h.data; h.folk.forEach((q, k) => { const o = q[0] * 8; if (h.kit && D[o + 3] === 0) { h.top[k] = 0; return; } const x = D[o] - p.x, y = D[o + 1] - p.y, z = D[o + 2] - p.z, d = x * x + y * y + z * z; if (d < 120) C.push([h.top[k] ? d * .8 : d, h, k]); else h.top[k] = 0; }); } C.sort((a, b) => a[0] - b[0]); C.forEach(([, h, k], i) => { const on = i < FULL ? 1 : 0; if (h.top[k] !== on) { h.top[k] = on; h.age = 99; } }); }
tend.on = tend.full = false; tend.things = tend.crumbs = 1; /* graphics settings: finer above 1, coarser below; 9 and more is everything in full, only not what is outside the picture */ /* full: everything as it is, for comparing pictures (docs/tools/pop.js) */
