/* Drawing less on a phone, without showing less. Nothing in here touches the simulation: it only chooses which triangles are sent.

     const lean = new Lean({ bits, camera, scene, sun })     once; sun(): the light with the shadow
     lean.craft(cargo, skin, whole)        after every new aircraft; whole(): nothing broken yet (then nobody can see into the hold)
     lean.other(cargo, skin)               a second aircraft in the air, or nothing
     lean.frame(height)                    before each picture; height: of the picture in real pixels

   Cargo   one mesh as before, now with an index: every thing aboard has four versions, and the index lists the one that suits its distance.
           Coarser versions come from merging the corners of each part that lie in one small cell (herd.js), so a new kind of thing needs no work.
           What sits inside a closed hull throws no shadow, unless the camera is in there as well.
   Skin    casts its shadow with one flat triangle for each plate; the ribs inside are left out from afar.
   Bits    rivets, scraps and clods have a plain shape; the few that look large are drawn by a second mesh with the full one.
           The shaders decide which of the two shows a piece, by the same size in the picture, so none is ever drawn twice or not at all. */
import * as THREE from 'three';
import { Herd, tend, melt, CELLS, LV } from './herd.js';
import { TYPES, RIVET, SCRAP, GLASS, PAPER, CLOD, shape } from './debris.js';
const { max, min, hypot, tan, PI } = Math;

/* the versions of one kind of thing, all its parts together */
function coarse(parts, cell) {
  const pos = [], nor = [], col = [], rm = [], idx = []; let big = 0; for (const g of parts) { g.computeBoundingBox(); const b = g.boundingBox; big = max(big, hypot(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z)); }
  for (const g of parts) {
    const q = cell ? melt(g, cell, big) : null; if (q === false) continue; const A = g.attributes, C = A.color.array, M = A.rm.array, base = pos.length / 3, n = q ? q.src.length : A.position.count, P = q ? q.pos : A.position.array, N = q ? q.nor : A.normal.array;
    for (let i = 0; i < n; i++) { const o = (q ? q.src[i] : i); for (let j = 0; j < 3; j++) { pos.push(P[i * 3 + j]); nor.push(N[i * 3 + j]); col.push(C[o * 3 + j]); } rm.push(M[o * 2], M[o * 2 + 1]); if (!q) idx.push(base + i); } if (q) for (const i of q.idx) idx.push(base + i);
  }
  return { pos, nor, col, rm, idx };
}
const MADE = new Map(); /* kind of thing -> its versions. People are built anew for each flight, but the same name with the same number of corners is the same person */
const versions = type => {
  const parts = TYPES[type][3], key = type + parts.map(g => g.attributes.position.count).join(); let q = MADE.get(key); if (q) return q;
  q = parts.lod ? parts.lod.map(s => ({ pos: s.p, nor: s.normals, col: s.c, rm: s.m, idx: s.i })) : CELLS.map(c => coarse(parts, c)); /* people bring their own */ for (let l = 1; l < LV; l++) if (!q[l].idx.length || q[l].idx.length >= q[l - 1].idx.length) q[l] = q[l - 1]; MADE.set(key, q); return q;
};

const INNER = /^(cabin|cock|bay|bin|ceil|hold)$/, BELOW = /^(bay|hold)$/, GEAR = /wh|wheel|leg|strut/, SHIN = /(sh|th)[LR]$/;
class Hold extends Herd {
  constructor(cargo, whole) {
    const L = cargo.items, T = L.map(c => versions(c.type)), at = []; let nv = 0; for (const q of T) { const o = []; for (let l = 0; l < LV; l++) { if (l && q[l] === q[l - 1]) { o.push(o[l - 1]); continue; } o.push(nv); nv += q[l].pos.length / 3; } at.push(o); }
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = new Float32Array(nv * 3), M = new Float32Array(nv * 2), I = new Float32Array(nv);
    const lists = T.map((q, i) => q.map((v, l) => { const b = at[i][l]; if (!l || v !== q[l - 1]) { P.set(v.pos, b * 3); N.set(v.nor, b * 3); C.set(v.col, b * 3); M.set(v.rm, b * 2); I.fill(i, b, b + v.pos.length / 3); } return Uint32Array.from(v.idx, k => k + b); }));
    const g = new THREE.BufferGeometry(), a = (k, d, n) => g.setAttribute(k, new THREE.BufferAttribute(d, n)); a('position', P, 3); a('normal', N, 3); a('color', C, 3); a('rm', M, 2); a('sid', I, 1); cargo.m.geometry.dispose(); cargo.m.geometry = g;
    super(cargo.m, cargo.data, lists, L.map(c => c.r)); this.c = cargo; this.whole = whole; this.S = cargo.S;
    this.people([...cargo.people.map(P => P.parts.map(c => L.indexOf(c))), ...L.map((c, i) => /^pax[A-Z]$/.test(c.type) ? [i] : null).filter(Boolean)]); this.inner = L.map(c => INNER.test(c.how) || !!c.up && INNER.test(c.person?.body.how ?? c.how)); this.under = L.map(c => BELOW.test(c.how) && !GEAR.test(c.type)); this.shin = L.map(c => !!c.up && SHIN.test(c.type));
  }
  before(p) { this.w = !!this.whole?.(); this.shut = false; if (!this.w) return; const D = this.data; let near = 1e9; for (let i = 0; i < this.inner.length; i++) if (this.inner[i]) { const o = i * 8, x = D[o] - p.x, y = D[o + 1] - p.y, z = D[o + 2] - p.z; near = min(near, x * x + y * y + z * z); } this.shut = near > 36; }
  rule(i, d) {
    const c = this.c.items[i]; if (c.on || c.sp || !this.inner[i]) return;
    if (this.shut) { this.s = false; if (this.under[i] || this.shin[i] && d > 25) { this.l = LV; } } else if (!this.w && d > 12) { const W = c.watch || c.person?.body.watch, S = this.S; let e = 0; if (W) { for (const k of W) e += S.edgeN[k] + S.dmg[k]; if (e < W.length * .15) this.s = false; } }
  }
}

/* the index of the skin in three parts: plates, ribs, and the plates once more as flat triangles for the shadow */
function thin(skin, camera) {
  const g = skin.geo, I = g.index.array, M = g.attributes.meta.array, B = g.attributes.bary.array, plates = [], ribs = [], flat = new Map(), n = M.length / 3;
  for (let i = 0; i < I.length; i += 3) (M[I[i] * 3 + 1] === 20 ? ribs : plates).push(I[i], I[i + 1], I[i + 2]);
  for (const i of plates) { const t = M[i * 3]; let q = flat.get(t); if (!q) flat.set(t, q = [-1, -1, -1]); for (let k = 0; k < 3; k++) if (B[i * 3 + k] > .999 && q[k] < 0) q[k] = i; }
  const F = []; for (const q of flat.values()) if (min(...q) >= 0) F.push(...q); else return; const all = plates.length + ribs.length; g.setIndex(new THREE.BufferAttribute(new (n > 65535 ? Uint32Array : Uint16Array)([...plates, ...ribs, ...F]), 1));
  const m = skin.mesh, main = () => g.setDrawRange(0, !tend.full && camera.position.distanceTo(m.position) * tan(camera.fov * PI / 360) > 28 ? plates.length : all); m.onBeforeRender = main; m.onBeforeShadow = () => g.setDrawRange(all, F.length); m.onAfterShadow = main; main();
}

const FINE = { [RIVET]: [3.2, 300], [SCRAP]: [10, 260], [CLOD]: [6.5, 500] }; /* drawn in full while its half size is more than so many pixels; and how many at most: then the largest ones */
class Crumbs {
  constructor(bits, scene) {
    this.b = bits; this.near = [];
    for (const k of [RIVET, SCRAP, CLOD, GLASS, PAPER]) {
      const m = bits.m[k], old = m.geometry; if (k === GLASS || k === PAPER) { m.geometry = shape(k, true); old.dispose(); m.material.forceSinglePass = true; continue; }
      const [least, cap] = FINE[k], U = { value: 1 }, cut = (mat, sign) => { const o = mat.onBeforeCompile; mat.onBeforeCompile = (s, r) => { o.call(mat, s, r); s.uniforms.uFine = U; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uFine;').replace(/\}\s*$/, `if(distance(instanceMatrix[3].xyz,cameraPosition)${sign}uFine*length(instanceMatrix[0].xyz))gl_Position=vec4(2.,2.,2.,1.);}`); }; mat.customProgramCacheKey = () => 'crumb' + sign + k; return mat; };
      const copy = m.material.clone(); copy.onBeforeCompile = m.material.onBeforeCompile; const fine = cut(copy, '>='); const q = new THREE.InstancedMesh(old, fine, cap); q.name = 'crumbs near'; q.frustumCulled = false; q.castShadow = false; q.receiveShadow = m.receiveShadow; q.count = 0; q.visible = false; q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (m.instanceColor) { q.setColorAt(0, new THREE.Color()); q.instanceColor.setUsage(THREE.DynamicDrawUsage); }
      cut(m.material, '<'); m.geometry = k === RIVET ? new THREE.TetrahedronGeometry(1.05, 0).scale(.85, .85, 1.25) : shape(k, true); if (k === CLOD) { m.onBeforeShadow = () => { m.count = this.far ? 0 : bits.cnt[k]; }; m.onAfterShadow = () => { m.count = bits.cnt[k]; }; } scene.add(q); this.near.push({ k, m, q, U, least, cap, plain: m.geometry, fine: old, d: new Float32Array(10000), id: new Int32Array(10000) });
    }
  }
  frame(cam, px) {
    const p = cam.position, b = this.b, zoom = max(.6, min(6, px / 1450)); let close = 1e9;
    for (const N of this.near) {
      const { m, q, d, id, cap } = N; const all = tend.full || tend.crumbs >= 9; m.geometry = all ? N.fine : N.plain; if (all) { N.U.value = 0; q.visible = false; continue; } const A = m.instanceMatrix.array, n = b.cnt[N.k], z = b.sz, at = b.off[N.k], R = px / N.least, R2 = R * R; let c = 0;
      for (let i = 0, o = 12; i < n; i++, o += 16) { const x = A[o] - p.x, y = A[o + 1] - p.y, w = A[o + 2] - p.z, g = z[at + i], e = x * x + y * y + w * w; if (e < close) close = e; if (e < R2 * g * g) { d[c] = e / (g * g); id[c++] = i; } }
      let r = R; if (c > cap) { const s = Float32Array.from(d.subarray(0, c)).sort(); r = Math.sqrt(s[cap - 1]) * .999; } N.U.value = r; const M = q.instanceMatrix.array, C = q.instanceColor?.array, F = m.instanceColor?.array; let j = 0; for (let e = 0; e < c && j < cap; e++) if (d[e] < r * r * 1.001) { const i = id[e]; for (let k = 0; k < 16; k++) M[j * 16 + k] = A[i * 16 + k]; if (C) for (let k = 0; k < 3; k++) C[j * 3 + k] = F[i * 3 + k]; j++; }
      q.count = j; q.visible = j > 0 && m.visible; if (j) for (const a of [q.instanceMatrix, q.instanceColor]) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, j * a.itemSize); a.needsUpdate = true; }
    }
    this.far = !tend.full && tend.crumbs < 9 && close > (32 * zoom) ** 2;
  }
}

export class Lean {
  constructor({ bits, camera, scene, sun }) { this.camera = camera; this.sun = sun; this.crumbs = new Crumbs(bits, scene); this.holds = []; tend.on = true; }
  craft(cargo, skin, whole) { for (const h of this.holds) h.dispose(); this.holds.length = 0; this.other(cargo, skin, whole); }
  other(cargo, skin, whole) { this.holds.push(new Hold(cargo, whole)); thin(skin, this.camera); }
  frame(height) { const c = this.camera; tend(c, height, this.sun()); this.crumbs.frame(c, height / (2 * tan(c.fov * PI / 360)) * min(3, tend.crumbs)); }
}
