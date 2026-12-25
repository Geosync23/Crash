/* The people in one railway car as one mesh: each part in four levels (figure.js), and an index that lists the level that suits the distance.
     const C = new Crowd(items, material)      items: the list of src/jet/debris.js; C.mesh, or null if nobody is aboard
     C.pick(near, eye, data, most)             near: metres from the camera to the car; eye: the camera as seen from the car, or null; data: the places
                                               of all things; most: how many may be drawn in full. Changes the index only when something has changed */
import * as THREE from 'three';
import { TYPES } from '../jet/debris.js';
export class Crowd {
  constructor(items, material, k = 1) {
    this.k = k; const L = this.L = [], P = []; items.forEach((c, i) => { if (c.person?.body === c) L.push({ i, l: -1, parts: c.person.parts.map(q => items.indexOf(q)) }); }); let nv = 0, ni = 0; for (const q of L) { q.lists = [0, 1, 2, 3].map(() => []); for (const e of q.parts) TYPES[items[e].type][3].lod.forEach((s, l) => { P.push([s, e, nv]); q.lists[l].push([s, nv]); nv += s.p.length / 3; if (!l) ni += s.i.length; }); }
    this.mesh = null; if (!L.length) return; const A = { position: [3, new Float32Array(nv * 3)], normal: [3, new Float32Array(nv * 3)], color: [3, new Float32Array(nv * 3)], rm: [2, new Float32Array(nv * 2)], sid: [1, new Float32Array(nv)] }; for (const [s, e, at] of P) { A.position[1].set(s.p, at * 3); A.normal[1].set(s.normals, at * 3); A.color[1].set(s.c, at * 3); A.rm[1].set(s.m, at * 2); A.sid[1].fill(e, at, at + s.p.length / 3); }
    const g = this.g = new THREE.BufferGeometry(); for (const n in A) g.setAttribute(n, new THREE.BufferAttribute(A[n][1], A[n][0])); this.ix = new THREE.BufferAttribute(new Uint32Array(ni), 1).setUsage(THREE.DynamicDrawUsage); g.setIndex(this.ix); this.mesh = new THREE.Mesh(g, material); for (const q of L) q.lists = q.lists.map(T => { const n = T.reduce((a, [s]) => a + s.i.length, 0), o = new Uint32Array(n); let k = 0; for (const [s, at] of T) for (const v of s.i) o[k++] = v + at; return o; }); this.wait = 0; this.pick(99, null, null, 0);
  }
  pick(near, eye, data, most = 6) {
    if (!this.mesh) return; const { L, k } = this, far = near > 45 * k ? 3 : near > 13 * k ? 2 : 1, inside = near < 13 * k && eye; if (!inside ? this.far === far : (this.wait = (this.wait + 1) % 6) && this.far === 0) return; this.far = inside ? 0 : far; let diff = false;
    if (inside) { for (const q of L) { const o = q.i * 8; q.d = Math.hypot(data[o] - eye.x, data[o + 1] - eye.y, data[o + 2] - eye.z) * (q.l === 0 ? .85 : 1); } const S = L.slice().sort((a, b) => a.d - b.d); S.forEach((q, i) => { const d = q.d / k, l = i < most && d < 7.5 ? 0 : d < 10.5 ? 1 : d < 26 ? 2 : 3; if (l !== q.l) { q.l = l; diff = true; } }); } else for (const q of L) if (q.l !== far) { q.l = far; diff = true; }
    if (!diff) return; let n = 0; const A = this.ix.array; for (const q of L) { A.set(q.lists[q.l], n); n += q.lists[q.l].length; } this.ix.clearUpdateRanges(); this.ix.addUpdateRange(0, n); this.ix.needsUpdate = true; this.g.setDrawRange(0, n); this.tris = n / 3;
  }
}
