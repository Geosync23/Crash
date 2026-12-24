// Downtown for the cars: the same town the aircraft fall on, with its main crossing at the origin and the road at height zero.
// The buildings are the ones that break (jet/building.js). Here a car is shown to them as if it were an aircraft: a set of corners
// with masses that trade blows with walls, columns and floors.
//
//   const T = new Street({ stage, W, smoke, sparks, chunks })   await T.load(progress)   T.open() / T.close()
//   T.begin([x, z])  a fresh scene round this spot: town mended, lamp posts and trees as obstacles, traffic held back
//   T.contact(W)  every physics step   T.step(dt)  after them   T.draw(t, focus)  before the picture   T.near(W)  about to hit something?
//   T.boxes()  footprints for the planner   T.clear(p, t)  moves a camera out of a building   T.cost()   T.track  for the replay
import * as THREE from 'three';
import { World as Land } from './jet/world.js';
import { Building } from './jet/building.js';
import { boxStatic, poleStatic, H } from './physics.js';
const { hypot, abs, floor, min, max } = Math, rr = (a, b) => a + (b - a) * Math.random(), DUST = [[.62, .58, .53], [.55, .50, .46], [.70, .67, .62]], CRUMB = ['#8d877e', '#7a3a2a', '#a49d92', '#5f5a54'];
export class Street {
  constructor(o) { Object.assign(this, o); this.on = false; this.at = [0, 0]; this.track = Building.track; this.puffs = 0; }
  async load(progress) {
    const { stage, W } = this, touch = matchMedia('(pointer: coarse)').matches, q = new URLSearchParams(location.search).get('q') || (touch ? 'phone' : 'high'); const L = this.land = new Land(stage.renderer, stage.scene, { quality: q, comp: stage.composer, map: 'street' }); L.shadowSize = 24; const seen = new Set(stage.scene.children); await L.build((f, m) => progress(f * .97, m)); this.own = [L.group, L.sun, L.sun.target, ...stage.scene.children.filter(c => !seen.has(c) && c !== Building.yard.crowd?.mesh)]; this.vis = new Map(this.own.map(o => [o, o.visible]));
    this.parked = L.city.P.parked.slice(); const run = L.city.traffic.bind(L.city); L.city.traffic = (t, put) => run(t, (x, z, a, k, s) => { if (hypot(x - this.at[0], z - this.at[1]) > 62) put(x, z, a, k, s); }); /* the police have closed the block */
    const U = { tPaint: { value: stage.paintRT.texture } }, m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: U, vertexShader: 'varying vec2 q;void main(){q=vec2(position.x,-position.z)+.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 q;uniform sampler2D tPaint;void main(){vec4 p=texture2D(tPaint,q);float r=min(p.r,1.)*.78,g=min(p.g,1.)*.55,b=smoothstep(.15,.6,p.b)*.8;vec3 c=mix(mix(vec3(.012),vec3(.34,.33,.33),g/(g+r+.001)),vec3(.02,.022,.024),b);float a=max(max(r,g),b);if(a<.01)discard;gl_FragColor=vec4(c,a);}` }); this.decal = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), m); this.decal.scale.setScalar(stage.paintSize); this.decal.position.y = .02; this.decal.renderOrder = 1; stage.scene.add(this.decal); this.own.push(this.decal);
    const h = Building.hooks, live = () => this.on && !Building.yard.showing; h.time = () => W.time;
    h.dust = (p, v, s) => { if (!live() || this.puffs++ > 14 && Math.random() < .8) return; this.smoke.add(0, p[0] + rr(-.8, .8), max(.2, p[1] + rr(-.5, .5)), p[2] + rr(-.8, .8), v[0] * .5 + rr(-2, 2), v[1] * .4 + rr(0, 1.6), v[2] * .5 + rr(-2, 2), rr(.5, 1) * s, { c: DUST[Math.random() * 3 | 0], life: rr(1.2, 2.4), grow: 1.8, a: .8 }); };
    h.glass = (p, v, n) => { if (!live()) return; for (let i = 0; i < n * 2; i++) this.chunks.add([p[0] + rr(-1.2, 1.2), p[1] + rr(-1, 1), p[2] + rr(-1.2, 1.2)], [v[0] * rr(.2, .8) + rr(-2.5, 2.5), v[1] * .4 + rr(-.5, 2.5), v[2] * rr(.2, .8) + rr(-2.5, 2.5)], rr(.02, .11), '#a9c6c8'); for (let i = 0; i < 12; i++) this.sparks.add(p[0] + rr(-1, 1), p[1] + rr(-1, 1), p[2] + rr(-1, 1), v[0] * .4 + rr(-3, 3), rr(0, 3), v[2] * .4 + rr(-3, 3), rr(.2, .6), .003, 1); };
    h.crumbs = (p, v, n) => { if (!live()) return; for (let i = 0; i < n; i++) this.chunks.add([p[0] + rr(-.8, .8), max(.05, p[1] + rr(-.5, .5)), p[2] + rr(-.8, .8)], [v[0] * rr(.3, 1) + rr(-3, 3), v[1] * .5 + rr(0, 3), v[2] * rr(.3, 1) + rr(-3, 3)], rr(.03, .13), CRUMB[Math.random() * 4 | 0]); };
    this.close();
  }
  open() {
    if (this.on) return; this.on = true; const { stage: s, land: L } = this; for (const o of s.hall) o.visible = false; for (const o of this.own) o.visible = this.vis.get(o) ?? true; this.was = { bg: s.scene.background, fog: s.scene.fog, env: s.scene.environment, k: s.scene.environmentIntensity, e: s.renderer.toneMappingExposure, far: s.camera.far, th: s.bloom.threshold };
    s.scene.background = null; s.scene.fog = null; s.scene.environment = L.env; s.scene.environmentIntensity = 1; s.renderer.toneMappingExposure = 1.3; s.fin.uniforms.uV.value = .4; this.was.bs = s.bloom.strength; s.bloom.strength = .2; s.bloom.threshold = 1.35; s.camera.far = 16000; s.camera.updateProjectionMatrix(); s.town = this;
  }
  close() { const { stage: s } = this; for (const o of this.own) o.visible = false; if (Building.yard.crowd) Building.yard.crowd.mesh.visible = false; for (const b of this.land.city.b) if (b.mesh) b.mesh.visible = false; for (const o of s.hall) o.visible = true; s.town = null; if (this.on && this.was) { const w = this.was; s.scene.background = w.bg; s.scene.fog = w.fog; s.scene.environment = w.env; s.scene.environmentIntensity = w.k; s.renderer.toneMappingExposure = w.e; s.fin.uniforms.uV.value = 1; s.bloom.strength = w.bs; s.bloom.threshold = w.th; s.camera.far = w.far; s.camera.updateProjectionMatrix(); } this.on = false; s.paintAt(0, 0); }
  begin(at) {
    const { W, land: L, stage } = this, C = L.city, P = C.P, near = (x, z, r = 44) => hypot(x - at[0], z - at[1]) < r; this.at = at; this.track.reset(); C.reset(); C.halt = -30; L.trees.unfell(); P.parked = this.parked.filter(q => !near(q.x, q.z, 36)); stage.paintAt(...at); this.decal.position.set(at[0], .02, at[1]); this.puffs = 0;
    for (const l of P.lamps) if (near(l.x, l.z)) W.statics.push(poleStatic(l.x, l.z, .1, 6)); for (const t of P.trees) if (near(t[0], t[1])) W.statics.push(poleStatic(t[0], t[1], .13, 5));
    for (const q of L.solids.list) if (near(q.x, q.z, 48) && q.y0 < 1.5 && q.hl < 30 && q.hw < 30) { if (q.kind === 'plane' && !P.parked.some(c => c.x === q.x && c.z === q.z)) continue; W.statics.push(boxStatic(q.x, q.z, q.hl, q.y1 / 2, q.hw, -Math.atan2(q.s, q.c))); }
    /* how the buildings see the cars */ const N = W.maxN; this.S = { p: W.p, v: W.v, w: W.w, nn: W.nn, maxN: N, tick: 0, time: 0, h: H, gap: .42, cell: .55, slp: new Uint8Array(N), ev: [], hitE: 0, crashed: false, meanV: 99, dmg: W.dmg, head: null, next: null }; W.town = this; this.hole = null; this.leafAt = null;
  }
  // which footprints are near enough to matter; refreshed now and then
  close_(W) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const q of W.parts) if (q.box[1] > -40) { x0 = min(x0, q.box[0]); x1 = max(x1, q.box[3]); z0 = min(z0, q.box[2]); z1 = max(z1, q.box[5]); } const g = 5; return this.land.city.b.some(({ spec: s }) => x0 < s.x + s.w / 2 + g && x1 > s.x - s.w / 2 - g && z0 < s.z + s.d / 2 + g && z1 > s.z - s.d / 2 - g); }
  contact(W) {
    const S = this.S, t = W.tick; if (t % 48 === 0) { this.any = this.close_(W); let s = 0, n = 0; for (let i = 0; i < W.nn; i += 9) if (W.w[i] > 0) { s += hypot(W.v[i * 3], W.v[i * 3 + 1], W.v[i * 3 + 2]); n++; } S.meanV = n ? s / n : 0; } if (!this.any) return;
    S.nn = W.nn; S.tick = t; S.time = W.time; if (S.crashed && t % 48 === 0) this.grid(S); this.land.city.contact(S); if (S.crashed && !this.hole) { const o = S.struck * 3, B = this.land.city.b.map(b => b.spec).find(q => abs(W.p[o] - q.x) < q.w / 2 + 1 && abs(W.p[o + 2] - q.z) < q.d / 2 + 1); let f = 0; if (B) { let k = 0; while (k < B.floors - 1 && W.p[o + 1] > B.ground + k * B.storey - .3) k++; f = k ? B.ground + (k - 1) * B.storey : 0; } this.hole = [W.p[o], W.p[o + 1], W.p[o + 2], f]; }
    if (t % 4 === 3) for (const b of W.bodies) if (!b.asleep && b.p[1] < 60) { const v = hypot(...b.v); if (v > 3 && this.land.city.hitBy(b.p, b.v, 1 / b.im)) { for (let k = 0; k < 3; k += 2) { b.p[k] -= b.v[k] * H * 5; b.v[k] *= -.3; } } }
  }
  grid(S) { const { p, nn } = S, C = 1 / S.cell; if (!S.head) { S.head = new Int32Array(8192); S.next = new Int32Array(S.maxN); } S.head.fill(-1); for (let i = 0; i < nn; i++) { const o = i * 3; if (p[o + 1] < -1) continue; const k = ((floor(p[o] * C) * 73856093) ^ (floor(p[o + 1] * C) * 19349663) ^ (floor(p[o + 2] * C) * 83492791)) & 8191; S.next[i] = S.head[k]; S.head[k] = i; } }
  step(dt) { this.puffs = 0; if (dt > 0) this.land.city.step(dt); const E = this.S?.ev; if (E?.length) { for (const [, x, y, z, vx, vy, vz, j] of E) { this.sparks.burst(x, y, z, vx, vy, vz, 1 + (j * .2 | 0), 4); } E.length = 0; } }
  get struck() { return !!this.S?.crashed; }
  near(W) { return this.land.city.b.some(({ spec: s }) => W.parts.some(q => !q.dummy && q.box[1] < s.height && q.box[3] > s.x - s.w / 2 && q.box[0] < s.x + s.w / 2 && q.box[5] > s.z - s.d / 2 && q.box[2] < s.z + s.d / 2)); }
  boxes() { return this.land.city.b.map(({ spec: s }) => ({ x: s.x, z: s.z, a: s.w / 2, b: s.d / 2, C: 1, S: 0, name: s.name })); }
  get resting() { return !this.land.city.b.some(b => b.awake); }
  cost() { return this.on ? this.land.city.cost() : 0; }
  hurt() { return this.land.city.b.filter(b => b.hurt && b.cost() > 0).map(b => [b.spec.name, b.cost(), b.standing]); }
  blast(p, r, k) { this.land.city.blast(p, r, k); if (this.S) this.S.crashed = true; }
  // the camera: out of the buildings, with nothing of them or of a tree in the way. A car that has gone inside is watched
  // through the hole it made: from outside, back along the way it came. f: its heading. Returns 0, or how it had to help
  clear(p, t, f) {
    const L = this.land.city.b.filter(b => b.standing > .5).map(b => b.spec), within = (s, x, z, m) => abs(x - s.x) < s.w / 2 + m && abs(z - s.z) < s.d / 2 + m, home = L.find(s => within(s, t.x, t.z, -.4) && t.y < s.height), leaf = this.leaf ||= []; if (this.leafAt !== this.at) { this.leafAt = this.at; leaf.length = 0; for (const q of this.land.city.P.trees) if (hypot(q[0] - this.at[0], q[1] - this.at[1]) < 60) leaf.push(q); for (const q of this.land.solids.list) if (q.hl < 1 && q.hw < 1 && q.y0 < 1 && hypot(q.x - this.at[0], q.z - this.at[1]) < 60) leaf.push([q.x, q.z, 0, 9]); }
    const bad = (x, y, z) => { for (const s of L) { if (y > s.height + 1) continue; if (s === home || within(s, t.x, t.z, 2.4)) { /* half in already: any place outside will do, as long as it is on the same side */ const ox = abs(t.x - s.x) - s.w / 2, oz = abs(t.z - s.z) - s.d / 2, u = ox > oz ? (x - s.x) * Math.sign(t.x - s.x) - s.w / 2 : (z - s.z) * Math.sign(t.z - s.z) - s.d / 2; if (u < .9) return true; continue; } const X = s.w / 2 + .7, Z = s.d / 2 + .7; let a = 0, e = 1; for (const [o, d, h] of [[x - s.x, t.x - x, X], [z - s.z, t.z - z, Z]]) { if (abs(d) < 1e-6) { if (abs(o) > h) a = 2; continue; } let u = (-h - o) / d, w = (h - o) / d; if (u > w) [u, w] = [w, u]; a = max(a, u); e = min(e, w); } if (a < e) return true; }
      const dx = t.x - x, dz = t.z - z, l2 = dx * dx + dz * dz || 1; for (const q of leaf) { const u = max(0, min(.85, ((q[0] - x) * dx + (q[1] - z) * dz) / l2)), d = hypot(x + dx * u - q[0], z + dz * u - q[1]), h = y + (t.y - y) * u; if (d < (q[3] === 9 ? 1.25 : 0) || d < (h > 2.1 ? u < .4 ? 1.9 : 1.2 : .35)) return true; } return false; };
    if (home) { const h = this.hole; if (h) { /* step in after it */ const dx = t.x - h[0], dz = t.z - h[2], l = hypot(dx, dz), y = h[3] + 1.75; if (l > 5.5) { p.set(h[0] + f[0] * .9, y, h[2] + f[1] * .9); return 2; } p.set(h[0] - f[0] * (5.5 - l * .3) - f[1] * 1.6, y, h[2] - f[1] * (5.5 - l * .3) + f[0] * 1.6); return 3; } return 0; }
    if (!bad(p.x, p.y, p.z)) return 0; const dx = p.x - t.x, dz = p.z - t.z; for (const r of [1, .72, 1.3]) for (const a of [.3, -.3, .6, -.6, .95, -.95, 1.4, -1.4, 2, -2, 2.6, -2.6, 3.14]) { const c = Math.cos(a) * r, s = Math.sin(a) * r, x = t.x + dx * c - dz * s, z = t.z + dx * s + dz * c; if (!bad(x, p.y, z)) { p.x = x; p.z = z; return 1; } } p.y += 9; return 1;
  }
  draw(t, focus) { const { stage: s, land: L } = this; if (Building.yard.crowd) Building.yard.crowd.mesh.visible = true; L.update(s.camera, focus, max(0, this.W.time), 0); }
}
