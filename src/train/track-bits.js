/* Rails and sleepers that have come out of the track. Each is a real thing: it flies, lands on the ballast or the field, rolls over, knocks against
   wagons and loads (strays.js) and lies where it stopped until the line is mended. A piece is only handed out while there is one left; whoever
   asks for one takes the same length out of the track, so the hole in the line and what lies beside it always agree.

     const B = new TrackBits({ ground, solids, concrete, few })     ground(x, z, y, N) -> height of whatever lies under that place, N: its slope
     B.free(kind)                       'rail' (5 m) | 'stub' (3 m) | 'sleeper': how many are left
     B.add(kind, p, heading, v, w)      -> the piece, or null
     B.step(dt)      B.state() -> numbers for the replay, eight for each piece      B.put(a, b, u)      B.clear()
     B.show(group, haze)                the drawing: one instanced mesh for rails, one for sleepers. Without it everything else still works
     B.items, B.loose, B.own            looks like one more load to strays.js */
import * as THREE from 'three';
const { hypot, sin, cos, min, max, ceil } = Math, rr = (a, b) => a + (b - a) * Math.random();
const LONG = 2.5, SHORT = 1.5, STEP = 1 / 120;
const mix = n => { const x = sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

export class TrackBits {
  constructor({ ground, solids = null, concrete = false, few = false }) {
    const nr = few ? 56 : 96, ns = few ? 130 : 240; this.ground = ground; this.solids = solids; this.own = true; this.track = true; this.loose = 0; this.awake = 0; this.items = []; this.car = null; this.g = { height: (x, z) => ground(x, z, 1e9, null) };
    /* what a slot looks like is fixed, so a replay only needs places */
    for (let i = 0; i < nr; i++) { const l = i % 4 === 3 ? SHORT : LONG, k = l / LONG, m = mix(i); this.make('rail', i, l < LONG ? 'stub' : 'rail', l, [.085, .05], 56 * l * 2, [(mix(i + 90) - .4) * .34 * k, (mix(i + 40) - .5) * (m > .72 ? 2.6 : 1.1) * k, (mix(i + 70) - .5) * .9 * k]); }
    for (let i = 0; i < ns; i++) this.make('sleeper', i, 'sleeper', i % 6 === 5 ? .74 : 1.26, [.10, .13], (concrete ? 260 : 85) * (i % 6 === 5 ? .6 : 1), null);
    this.concrete = concrete; this.n = [0, 0]; this.fresh = true;
  }
  make(mesh, slot, kind, l, [hy, hz], kg, bend) {
    const h = [l, hy, hz], P = []; if (bend) for (let i = 0; i < 5; i++) { const u = i / 2 - 1; for (const e of [-1, 1]) P.push([u * l, bend[0] * (u * u - 1 / 3) + e * hy, bend[1] * (u * u - 1 / 3) + bend[2] * (u * u * u - .6 * u)]); } else for (let i = 0; i < 8; i++) P.push([i & 1 ? l : -l, i & 2 ? hy : -hy, i & 4 ? hz : -hz]);
    const thick = bend ? .012 + (bend[0] ** 2 + bend[1] ** 2) * .12 : (hy * hy + hz * hz) / 3 * 1.5, c = { mesh, slot, kind, h, kg, bend, P, r: l, on: false, asleep: true, still: 0, p: [0, -900, 0], q: [0, 0, 0, 1], v: [0, 0, 0], w: [0, 0, 0] };
    c.ip = 1 / (l * l / 3); c.ia = 1 / max(.02, thick); c.rod_ = { c, rad: max(hy, hz), axis: 0, half: l - .1, kg, ia: c.ia, ip: c.ip, reach: l + .1, ax: [1, 0, 0] }; this.items.push(c);
  }
  free(kind) { let n = 0; for (const c of this.items) if (!c.on && c.kind === kind) n++; return n; }
  add(kind, p, a = 0, v = [0, 0, 0], w = [rr(-1, 1), rr(-2, 2), rr(-1.5, 1.5)]) {
    const c = this.items.find(c => !c.on && c.kind === kind); if (!c) return null; c.on = true; c.asleep = false; c.still = 0; c.perch = null; this.loose++; this.fresh = true;
    for (let k = 0; k < 3; k++) { c.p[k] = p[k]; c.v[k] = v[k]; c.w[k] = w[k]; } c.q[0] = c.q[2] = 0; c.q[1] = sin(-a / 2); c.q[3] = cos(a / 2); const m = c.mesh === 'rail' ? 0 : 1; this.n[m] = max(this.n[m], c.slot + 1); return c;
  }
  step(dt) {
    this.awake = 0; if (!this.loose || !(dt > 0)) return; const n = min(8, ceil(dt / STEP)), e = dt / n; for (const c of this.items) { if (!c.on || c.asleep) continue; this.awake++; for (let k = 0; k < n; k++) this.move(c, e); this.rest(c, dt); } if (this.awake) this.moved = true;
  }
  move(c, e) {
    const { p, v, w, q } = c, s = hypot(v[0], v[1], v[2]), d = 1 / (1 + e * (.02 + s * .003)); v[1] -= 9.81 * e; for (let k = 0; k < 3; k++) { v[k] *= d; p[k] += v[k] * e; }
    const [x, y, z, r] = q, a = w[0] * e / 2, b = w[1] * e / 2, f = w[2] * e / 2; q[0] = x + a * r + b * z - f * y; q[1] = y + b * r + f * x - a * z; q[2] = z + f * r + a * y - b * x; q[3] = r - a * x - b * y - f * z; const l = 1 / hypot(...q); for (let k = 0; k < 4; k++) q[k] *= l;
    if (this.solids && s > 2.5) this.solids.bit(p, v, 0, .1);
    const N = this.N ||= [0, 1, 0], y0 = this.ground(p[0], p[2], p[1], N); if (p[1] - c.r - .4 > y0) { c.touch = 0; return; }
    const [X, Y, Z, R] = q, m0 = 1 - 2 * (Y * Y + Z * Z), m1 = 2 * (X * Y - Z * R), m2 = 2 * (X * Z + Y * R), m3 = 2 * (X * Y + Z * R), m4 = 1 - 2 * (X * X + Z * Z), m5 = 2 * (Y * Z - X * R), m6 = 2 * (X * Z - Y * R), m7 = 2 * (Y * Z + X * R), m8 = 1 - 2 * (X * X + Y * Y); let hits = 0, lift = 0;
    for (const P of c.P) {
      const rx = m0 * P[0] + m1 * P[1] + m2 * P[2], ry = m3 * P[0] + m4 * P[1] + m5 * P[2], rz = m6 * P[0] + m7 * P[1] + m8 * P[2], g = this.ground(p[0] + rx, p[2] + rz, p[1] + ry + .5, N), pen = (g - p[1] - ry) * N[1]; if (pen <= 0) continue; hits++; if (pen > lift) lift = pen;
      const ux = v[0] + w[1] * rz - w[2] * ry, uy = v[1] + w[2] * rx - w[0] * rz, uz = v[2] + w[0] * ry - w[1] * rx, vn = ux * N[0] + uy * N[1] + uz * N[2], want = min(pen * 10, 1.2) + (vn < -2 ? -vn * .25 : 0); if (vn >= want) continue;
      const give = (i, j, k) => { const A = ry * k - rz * j, B = rz * i - rx * k, D = rx * j - ry * i, E = A * m0 + B * m3 + D * m6; return 1 + c.ip * (A * A + B * B + D * D - E * E) + c.ia * E * E; };
      const j = (want - vn) / give(N[0], N[1], N[2]) * .7, tx = ux - vn * N[0], ty = uy - vn * N[1], tz = uz - vn * N[2], t = hypot(tx, ty, tz) + 1e-6, f = min(.6 * j, t / give(tx / t, ty / t, tz / t) * .5) / t, jx = N[0] * j - tx * f, jy = N[1] * j - ty * f, jz = N[2] * j - tz * f, A = ry * jz - rz * jy, B = rz * jx - rx * jz, D = rx * jy - ry * jx, E = (A * m0 + B * m3 + D * m6) * (c.ia - c.ip);
      v[0] += jx; v[1] += jy; v[2] += jz; w[0] += A * c.ip + m0 * E; w[1] += B * c.ip + m3 * E; w[2] += D * c.ip + m6 * E;
    }
    c.touch = hits; if (hits) { if (lift > .015) p[1] += min(.03, (lift - .015) * .2); const k = 1 - min(.5, e * 2.2); w[0] *= k; w[1] *= k; w[2] *= k; } const o = hypot(...w); if (o > 25) for (let k = 0; k < 3; k++) w[k] *= 25 / o;
  }
  rest(c, dt) { if (c.touch && hypot(...c.v) < .32 && hypot(...c.w) < .5) { c.still += dt; if (c.still > .5) { c.asleep = true; c.v.fill(0); c.w.fill(0); this.fresh = true; } } else c.still = 0; }

  /* ---------- replay ---------- */
  state() { if (!this.moved && !this.fresh && this.last) return this.last; this.moved = false; const L = []; this.items.forEach((c, i) => { if (c.on) L.push(i); }); const a = new Float32Array(L.length * 8); L.forEach((i, e) => { a[e * 8] = i; a.set(this.items[i].p, e * 8 + 1); a.set(this.items[i].q, e * 8 + 4); }); return this.last = a; }
  put(a, b = a, u = 0) {
    for (const c of this.items) c.on = false; this.loose = 0; this.n = [0, 0]; const at = new Map(); if (u > 0 && b !== a) for (let o = 0; o < b.length; o += 8) at.set(b[o], o);
    for (let o = 0; o < a.length; o += 8) { const c = this.items[a[o]]; if (!c) continue; const e = at.get(a[o]); c.on = c.asleep = true; this.loose++; const m = c.mesh === 'rail' ? 0 : 1; this.n[m] = max(this.n[m], c.slot + 1); let d = 0; for (let k = 0; k < 3; k++) c.p[k] = e === undefined ? a[o + 1 + k] : a[o + 1 + k] + (b[e + 1 + k] - a[o + 1 + k]) * u; for (let k = 4; k < 8; k++) d += e === undefined ? 0 : a[o + k] * b[e + k]; let l = 0; for (let k = 0; k < 4; k++) { const x = a[o + 4 + k]; c.q[k] = e === undefined ? x : x + (b[e + 4 + k] * (d < 0 ? -1 : 1) - x) * u; l += c.q[k] ** 2; } l = 1 / Math.sqrt(l || 1); for (let k = 0; k < 4; k++) c.q[k] *= l; } this.fresh = true; this.last = null;
  }
  clear() { for (const c of this.items) { c.on = false; c.asleep = true; c.perch = null; c.p[1] = -900; } this.loose = this.awake = 0; this.n = [0, 0]; this.fresh = true; this.last = null; }

  /* ---------- drawing ---------- */
  show(group, haze, hazed, few) {
    const rail = shape(few ? 6 : 10, few), wood = this.concrete ? '#8c877c' : '#4a3a2c', box = new THREE.BoxGeometry(2.52, .2, .26).toNonIndexed(); box.deleteAttribute('uv'); { const c = new THREE.Color(wood), n = box.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const k = box.attributes.normal.getY(i) > .5 ? 1.05 : .82; a.set([c.r * k, c.g * k, c.b * k], i * 3); } box.setAttribute('color', new THREE.BufferAttribute(a, 3)); }
    this.m = ['rail', 'sleeper'].map((kind, i) => {
      const L = this.items.filter(c => c.mesh === kind), g = i ? box : rail, mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: i ? .95 : .62, metalness: i ? 0 : .35 }), bend = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aBend;').replace('#include <begin_vertex>', 'float bu=position.x/2.5;vec3 transformed=position+vec3(0.,aBend.x*(bu*bu-.3333),aBend.y*(bu*bu-.3333)+aBend.z*(bu*bu*bu-.6*bu));'); }, dep = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
      if (!i) { const a = new Float32Array(L.length * 3); L.forEach((c, k) => a.set(c.bend, k * 3)); g.setAttribute('aBend', new THREE.InstancedBufferAttribute(a, 3)); mat.onBeforeCompile = bend; dep.onBeforeCompile = bend; dep.customProgramCacheKey = () => 'railbend'; } hazed(mat, haze, i ? 'sleeper' : 'rail');
      const m = new THREE.InstancedMesh(g, mat, L.length); if (!i) m.customDepthMaterial = dep; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.count = 0; m.visible = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.list = L; group.add(m); return m;
    }); this.fresh = true;
  }
  sync() {
    if (!this.m) return; const all = this.fresh; if (!all && !this.awake) return; this.fresh = false; this.m.forEach((m, i) => { const A = m.instanceMatrix.array, L = m.list, n = m.count = this.n[i]; m.visible = n > 0; let hot = all; for (let k = 0; k < n; k++) { const c = L[k]; if (!all && (!c.on || c.asleep)) continue; hot = true; const o = k * 16; if (!c.on) { A.fill(0, o, o + 16); continue; }
      const [x, y, z, w] = c.q, s = c.h[0] / (i ? 1.26 : LONG); A[o] = (1 - 2 * (y * y + z * z)) * s; A[o + 1] = 2 * (x * y + z * w) * s; A[o + 2] = 2 * (x * z - y * w) * s; A[o + 3] = 0; A[o + 4] = 2 * (x * y - z * w); A[o + 5] = 1 - 2 * (x * x + z * z); A[o + 6] = 2 * (y * z + x * w); A[o + 7] = 0; A[o + 8] = 2 * (x * z + y * w); A[o + 9] = 2 * (y * z - x * w); A[o + 10] = 1 - 2 * (x * x + y * y); A[o + 11] = 0; A[o + 12] = c.p[0]; A[o + 13] = c.p[1]; A[o + 14] = c.p[2]; A[o + 15] = 1; } if (hot) { m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true; } });
  }
}
/* five metres of flat-bottomed rail in short lengths, so that it can bend: head, web and foot */
function shape(n, few) {
  const P = [], N = [], C = [], out = [[-.036, .085], [.036, .085], [.036, .045], [.010, .040], [.010, -.066], [.075, -.072], [.075, -.085], [-.075, -.085], [-.075, -.072], [-.010, -.066], [-.010, .040], [-.036, .045]], E = few ? [0, 1, 3, 5, 6, 7, 9, 11] : [...out.keys()], RUST = [.115, .062, .036], TOP = [.30, .31, .33], put = (a, b, c, d, nn, col) => { /* seen from outside, corners run anticlockwise */ const u = b.map((x, k) => x - a[k]), v = d.map((x, k) => x - a[k]); if ((u[1] * v[2] - u[2] * v[1]) * nn[0] + (u[2] * v[0] - u[0] * v[2]) * nn[1] + (u[0] * v[1] - u[1] * v[0]) * nn[2] < 0) [b, d] = [d, b]; for (const p of [a, b, c, a, c, d]) { P.push(...p); N.push(...nn); C.push(...col); } };
  for (let i = 0; i < n; i++) { const a = -LONG + 2 * LONG * i / n, b = -LONG + 2 * LONG * (i + 1) / n; for (let q = 0; q < E.length; q++) { const [z0, y0] = out[E[q]], [z1, y1] = out[E[(q + 1) % E.length]], l = hypot(z1 - z0, y1 - y0) || 1, ny = (z1 - z0) / l, nz = -(y1 - y0) / l; put([a, y0, z0], [b, y0, z0], [b, y1, z1], [a, y1, z1], [0, ny, nz], q === 0 ? TOP : RUST); } }
  for (const e of [-1, 1]) for (const [y0, y1, z] of [[.045, .085, .036], [-.07, .045, .010], [-.085, -.07, .075]]) { const x = e * LONG, A = [x, y0, -z], B = [x, y0, z], D = [x, y1, z], F = [x, y1, -z]; e > 0 ? put(A, F, D, B, [1, 0, 0], TOP) : put(A, B, D, F, [-1, 0, 0], TOP); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g;
}
