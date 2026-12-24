/* Drawing less on a phone, without showing less. Nothing in here touches the simulation: it only chooses which triangles are sent.

     const lean = new Lean({ bits, camera, scene })     once
     lean.craft(cargo, skin, whole)        after every new aircraft; whole(): nothing broken yet (then nobody can see into the hold)
     lean.other(cargo, skin)               a second aircraft in the air, or nothing
     lean.frame(height)                    before each picture; height: of the picture in real pixels

   Cargo   one mesh as before, now with an index: every thing aboard has four versions, and the index lists the one that suits its distance.
           Coarser versions come from merging the corners of each part that lie in one small cell (coarse()), so a new kind of thing needs no work.
           What throws a shadow is listed first; what sits inside a closed hull throws none, unless the camera is in there as well.
   Skin    casts its shadow with one flat triangle for each plate; the ribs inside are left out from afar.
   Bits    rivets, scraps and clods have a plain shape; the few close to the camera are drawn by a second mesh with the full one.
           The shaders decide which of the two shows a piece, by the same distance, so none is ever drawn twice or not at all. */
import * as THREE from 'three';
import { TYPES, RIVET, SCRAP, GLASS, PAPER, CLOD, shape } from './debris.js';
const { abs, max, min, hypot, round, tan, PI } = Math;

/* corners of the same part within one cell become one. Without cell: only identical corners are shared */
const CELLS = [0, .022, .045, .1], LV = CELLS.length;
function coarse(parts, cell) {
  const pos = [], nor = [], col = [], rm = [], idx = []; let big = 0;
  const size = parts.map(g => { g.computeBoundingBox(); const b = g.boundingBox; return hypot(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z); }); for (const s of size) big = max(big, s);
  parts.forEach((g, e) => {
    if (cell && size[e] < cell * 1.3 && size[e] < big) return; /* a button on a coat */
    const P = g.attributes.position.array, N = g.attributes.normal.array, C = g.attributes.color.array, M = g.attributes.rm.array, n = P.length / 3, b = g.boundingBox, c = [(b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2];
    const E = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z], plain = !cell || n <= 36, k = plain ? 1e-4 : cell, slim = E.map(e => !plain && e < cell * 2), bin = (v, j) => slim[j] ? +(v > 0) : round(v / k), spots = new Map(), verts = new Map(), tri = new Set(), at = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      const o = i * 3, key = `${bin(P[o] - c[0], 0)},${bin(P[o + 1] - c[1], 1)},${bin(P[o + 2] - c[2], 2)}`; let s = spots.get(key); if (!s) spots.set(key, s = { p: [0, 0, 0], n: 0 }); for (let j = 0; j < 3; j++) s.p[j] += P[o + j]; s.n++;
      const ax = [abs(N[o]), abs(N[o + 1]), abs(N[o + 2])], w = ax.indexOf(max(...ax)), kn = plain ? `${round(N[o] * 50)},${round(N[o + 1] * 50)},${round(N[o + 2] * 50)}` : w * 2 + (N[o + w] > 0), kv = key + '/' + kn + '/' + round(C[o] * 99) + ',' + round(C[o + 1] * 99) + ',' + round(C[o + 2] * 99) + '/' + M[i * 2];
      let v = verts.get(kv); if (!v) verts.set(kv, v = { s, n: [0, 0, 0], c: i, id: verts.size }); for (let j = 0; j < 3; j++) v.n[j] += N[o + j]; at[i] = v.id;
    }
    /* a thin part keeps two sides, or a rod would become a line: half way between the mean of its corners and the outermost one */
    for (const s of spots.values()) for (let j = 0; j < 3; j++) { const m = s.p[j] / s.n; s.p[j] = slim[j] ? (m + c[j] + (m > c[j] ? .5 : -.5) * E[j]) / 2 : m; }
    const V = [...verts.values()], base = pos.length / 3; let used = 0; const list = [];
    for (let i = 0; i < n; i += 3) { const a = at[i], q = at[i + 1], d = at[i + 2], A = V[a].s, B = V[q].s, D = V[d].s; if (A === B || B === D || A === D) continue; const key = [a, q, d].sort((x, y) => x - y).join(); if (tri.has(key)) continue; tri.add(key); list.push(a, q, d); used++; }
    if (!used) return;
    for (const v of V) { const l = hypot(...v.n) || 1, o = v.c * 3; for (let j = 0; j < 3; j++) { pos.push(v.s.p[j]); nor.push(v.n[j] / l); col.push(C[o + j]); } rm.push(M[v.c * 2], M[v.c * 2 + 1]); }
    for (const i of list) idx.push(base + i);
  });
  return { pos, nor, col, rm, idx };
}
const MADE = new Map(); /* kind of thing -> its versions. People are built anew for each flight, but the same name with the same number of corners is the same person */
const versions = type => {
  const parts = TYPES[type][3], key = type + parts.map(g => g.attributes.position.count).join(); let q = MADE.get(key); if (q) return q;
  q = CELLS.map(c => coarse(parts, c)); for (let l = 1; l < LV; l++) if (!q[l].idx.length || q[l].idx.length >= q[l - 1].idx.length) q[l] = q[l - 1]; MADE.set(key, q); return q;
};

const INNER = /^(cabin|cock|bay|bin|ceil|hold)$/, BELOW = /^(bay|hold)$/, GEAR = /wh|wheel|leg|strut/, SHIN = /(sh|th)[LR]$/, NEAR = [0, 3.5, 4.5, 6]; /* a version is used from the distance at which its cell is that many pixels; the shape is then wrong by about a third of that */
class Hold {
  constructor(cargo, whole) {
    this.c = cargo; this.whole = whole; const L = cargo.items, S = this.S = cargo.S; let nv = 0, ni = 0; const at = [], T = L.map(c => versions(c.type)); this.level = new Int8Array(L.length).fill(-1); this.cast = new Uint8Array(L.length);
    for (const q of T) { const o = []; for (let l = 0; l < LV; l++) { if (l && q[l] === q[l - 1]) { o.push(o[l - 1]); continue; } o.push(nv); nv += q[l].pos.length / 3; } at.push(o); ni += max(...q.map(v => v.idx.length)); }
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = new Float32Array(nv * 3), M = new Float32Array(nv * 2), I = new Float32Array(nv);
    this.list = T.map((q, i) => q.map((v, l) => { const b = at[i][l]; if (!l || v !== q[l - 1]) { P.set(v.pos, b * 3); N.set(v.nor, b * 3); C.set(v.col, b * 3); M.set(v.rm, b * 2); I.fill(i, b, b + v.pos.length / 3); } return Uint32Array.from(v.idx, k => k + b); }));
    const g = this.g = new THREE.BufferGeometry(), a = (k, d, n) => g.setAttribute(k, new THREE.BufferAttribute(d, n)); a('position', P, 3); a('normal', N, 3); a('color', C, 3); a('rm', M, 2); a('sid', I, 1); this.ix = new THREE.BufferAttribute(new Uint32Array(ni), 1).setUsage(THREE.DynamicDrawUsage); g.setIndex(this.ix);
    this.inner = L.map(c => INNER.test(c.how) || !!c.up && INNER.test(c.person?.body.how ?? c.how)); this.under = L.map(c => BELOW.test(c.how) && !GEAR.test(c.type)); this.shin = L.map(c => !!c.up && SHIN.test(c.type));
    const m = cargo.m; m.geometry.dispose(); m.geometry = g; this.nc = this.n = 0; m.onBeforeRender = () => g.setDrawRange(0, this.n); m.onBeforeShadow = () => g.setDrawRange(0, this.nc); m.onAfterShadow = () => g.setDrawRange(0, this.n); this.age = 99; this.at = new THREE.Vector3(1e9, 0, 0);
  }
  frame(cam, px) {
    if (!this.c.m.visible) return; const p = cam.position, jump = p.distanceTo(this.at) > max(1.5, (this.close || 0) * .15); if (!jump && ++this.age < 8) return; this.age = 0; this.at.copy(p);
    const L = this.c.items, D = this.c.data, S = this.S, n = L.length, whole = !!this.whole?.(); let near = 1e9; if (whole) for (let i = 0; i < n; i++) if (this.inner[i]) { const o = i * 8, x = D[o] - p.x, y = D[o + 1] - p.y, z = D[o + 2] - p.z, d = x * x + y * y + z * z; if (d < near) near = d; } const shut = whole && near > 36; this.close = Math.sqrt(near < 1e9 ? near : 0); let diff = this.n === 0;
    for (let i = 0; i < n; i++) {
      const c = L[i], o = i * 8, d = max(.1, hypot(D[o] - p.x, D[o + 1] - p.y, D[o + 2] - p.z) - c.r), was = this.level[i]; let l = 0; while (l < LV - 1 && CELLS[l + 1] * px / d < NEAR[l + 1] * (was > l ? 1.12 : 1)) l++;
      let s = 1; if (!c.on && !c.sp && this.inner[i]) { if (shut) { s = 0; if (this.under[i] || this.shin[i] && d > 25) l = LV; } else if (!whole && d > 12) { const W = c.watch || c.person?.body.watch; let e = 0; if (W) for (const k of W) e += S.edgeN[k] + S.dmg[k]; if (W && e < W.length * .15) s = 0; } }
      if (s && c.r * px / d < 5) s = 0; /* a shadow of a few pixels */ if (l !== was || s !== this.cast[i]) { this.level[i] = l; this.cast[i] = s; diff = true; }
    }
    if (!diff) return; const A = this.ix.array; let k = 0; for (let w = 1; w >= 0; w--) { for (let i = 0; i < n; i++) if (this.cast[i] === w && this.level[i] < LV) { const q = this.list[i][this.level[i]]; A.set(q, k); k += q.length; } if (w) this.nc = k; } this.n = k; this.ix.clearUpdateRanges(); this.ix.addUpdateRange(0, k); this.ix.needsUpdate = true; this.g.setDrawRange(0, k);
  }
}

/* the index of the skin in three parts: plates, ribs, and the plates once more as flat triangles for the shadow */
function thin(skin, camera) {
  const g = skin.geo, I = g.index.array, M = g.attributes.meta.array, B = g.attributes.bary.array, plates = [], ribs = [], flat = new Map(), n = M.length / 3;
  for (let i = 0; i < I.length; i += 3) (M[I[i] * 3 + 1] === 20 ? ribs : plates).push(I[i], I[i + 1], I[i + 2]);
  for (const i of plates) { const t = M[i * 3]; let q = flat.get(t); if (!q) flat.set(t, q = [-1, -1, -1]); for (let k = 0; k < 3; k++) if (B[i * 3 + k] > .999 && q[k] < 0) q[k] = i; }
  const F = []; for (const q of flat.values()) if (min(...q) >= 0) F.push(...q); else return; const all = plates.length + ribs.length; g.setIndex(new THREE.BufferAttribute(new (n > 65535 ? Uint32Array : Uint16Array)([...plates, ...ribs, ...F]), 1));
  const m = skin.mesh, main = () => g.setDrawRange(0, camera.position.distanceTo(m.position) * tan(camera.fov * PI / 360) > 28 ? plates.length : all); m.onBeforeRender = main; m.onBeforeShadow = () => g.setDrawRange(all, F.length); m.onAfterShadow = main; main();
}

const FINE = { [RIVET]: [5, 300], [SCRAP]: [11, 260], [CLOD]: [13, 260] }; /* metres with an ordinary lens (WIDE pixels for a metre at one metre), and how many at most */
const WIDE = 1450;
class Crumbs {
  constructor(bits, scene) {
    this.b = bits; this.near = [];
    for (const k of [RIVET, SCRAP, CLOD, GLASS, PAPER]) {
      const m = bits.m[k], old = m.geometry; if (k === GLASS || k === PAPER) { m.geometry = shape(k, true); old.dispose(); m.material.forceSinglePass = true; continue; }
      const [far, cap] = FINE[k], U = { value: far }, cut = (mat, sign) => { const o = mat.onBeforeCompile; mat.onBeforeCompile = (s, r) => { o.call(mat, s, r); s.uniforms.uFine = U; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uFine;').replace(/\}\s*$/, `if(distance(instanceMatrix[3].xyz,cameraPosition)${sign}uFine)gl_Position=vec4(2.,2.,2.,1.);}`); }; mat.customProgramCacheKey = () => 'crumb' + sign + k; return mat; };
      const copy = m.material.clone(); copy.onBeforeCompile = m.material.onBeforeCompile; const fine = cut(copy, '>='); const q = new THREE.InstancedMesh(old, fine, cap); q.name = 'crumbs near'; q.frustumCulled = false; q.castShadow = false; q.receiveShadow = m.receiveShadow; q.count = 0; q.visible = false; q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (m.instanceColor) { q.setColorAt(0, new THREE.Color()); q.instanceColor.setUsage(THREE.DynamicDrawUsage); }
      cut(m.material, '<'); m.geometry = k === RIVET ? new THREE.TetrahedronGeometry(1.05, 0).scale(.85, .85, 1.25) : shape(k, true); if (k === CLOD) { m.onBeforeShadow = () => { m.count = this.far ? 0 : bits.cnt[k]; }; m.onAfterShadow = () => { m.count = bits.cnt[k]; }; } scene.add(q); this.near.push({ k, m, q, U, far, cap, d: new Float32Array(10000), id: new Int32Array(10000) });
    }
  }
  frame(cam, px) {
    const p = cam.position, b = this.b, zoom = max(.6, min(6, px / WIDE)); let close = 1e9;
    for (const N of this.near) {
      const { m, q, d, id, cap } = N, A = m.instanceMatrix.array, n = b.cnt[N.k], R = N.far * zoom, R2 = R * R; let c = 0; for (let i = 0, o = 12; i < n; i++, o += 16) { const x = A[o] - p.x, y = A[o + 1] - p.y, z = A[o + 2] - p.z, e = x * x + y * y + z * z; if (e < R2 && c < d.length) { d[c] = e; id[c++] = i; } else if (e < close) close = e; } if (c) close = 0;
      let r = R; if (c > cap) { const s = Float32Array.from(d.subarray(0, c)).sort(); r = Math.sqrt(s[cap - 1]) * .999; } N.U.value = r; const M = q.instanceMatrix.array, C = q.instanceColor?.array, F = m.instanceColor?.array; let j = 0; for (let e = 0; e < c && j < cap; e++) if (d[e] < r * r * 1.001) { const i = id[e]; for (let k = 0; k < 16; k++) M[j * 16 + k] = A[i * 16 + k]; if (C) for (let k = 0; k < 3; k++) C[j * 3 + k] = F[i * 3 + k]; j++; }
      q.count = j; q.visible = j > 0 && m.visible; if (j) for (const a of [q.instanceMatrix, q.instanceColor]) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, j * a.itemSize); a.needsUpdate = true; }
    }
    this.far = close > (32 * zoom) ** 2;
  }
}

export class Lean {
  constructor({ bits, camera, scene }) { this.camera = camera; this.crumbs = new Crumbs(bits, scene); this.holds = []; }
  craft(cargo, skin, whole) { this.holds.length = 0; this.other(cargo, skin, whole); }
  other(cargo, skin, whole) { this.holds.push(new Hold(cargo, whole)); thin(skin, this.camera); }
  frame(height) { const c = this.camera, px = height / (2 * tan(c.fov * PI / 360)); for (const h of this.holds) h.frame(c, px); this.crumbs.frame(c, px); }
}
