/* What can go wrong with a car besides the crash itself, and what a finger can do to one. Everything here pulls on what the crash uses as well: wheels,
   panels, panes and trim come off through the same functions, a kick is a push on the nodes, and the replay sees it as it sees the rest.
     const m = new Mischief({ G, W, rep, sparks, camera, claim, detonate, dropWheel, breakPane, detach, dropAtt, rr,
                              work: f => {} })      work runs f and books the energy it brings in
     m.fire(id)  one of MISHAPS, on the car in the picture       m.can(id)  is there anything left for it to do
     m.touch(tool, x, y)  one of TOOLS at a point of the screen; false when there is no car there                                         */
import * as THREE from 'three';
export const MISHAPS = [['boom', 'Detonate'], ['fire', 'Engine fire'], ['wheel', 'Lose a wheel'], ['glass', 'All the glass'], ['doors', 'Panels off'], ['trim', 'Shed the trim'], ['kick', 'Pothole, deep'], ['shove', 'Side wind']].map(([id, text]) => ({ id, text }));
export const TOOLS = [['kick', 'Hammer', 'Tap a car. One dent, no finesse.'], ['shove', 'Shove', 'Tap a car. It goes the way you are looking.'], ['wheel', 'Wheel', 'Tap near a wheel to take it off.'], ['glass', 'Glass', 'Tap near a window or a lamp.'], ['panel', 'Panel', 'Tap a door, a lid or a bumper to undo it.'], ['burn', 'Burn', 'Tap a car to light the engine.'], ['boom', 'Blast', 'Tap anywhere on a car. Stand back first.']].map(([id, name, hint]) => ({ id, name, hint }));
const { hypot, max } = Math, V3 = THREE.Vector3;
export class Mischief {
  constructor(x) { this.x = x; this.ray = new THREE.Raycaster(); this.v = new THREE.Vector2(); }
  get cars() { return this.x.G.cars; }
  /* the one that has suffered least: there is more left to break */
  star(ok = () => true) { return this.cars.filter(ok).sort((a, b) => (b.speed > 0) - (a.speed > 0) || a.claims.length - b.claims.length)[0]; }
  can(id) { const { G } = this.x; if (!this.cars.length) return false; return id === 'boom' ? G.blown < 3 : id === 'fire' ? this.cars.some(q => !q.fire) : id === 'wheel' ? this.cars.some(q => q.wheels.some(w => w.on)) : id === 'glass' ? this.cars.some(q => q.T.panes.some(p => q.paneState[p.id] < 2)) : id === 'doors' ? this.cars.some(q => q.panels.some(p => !p.loose)) : id === 'trim' ? this.cars.some(q => q.T.atts.some(a => a && q.attOn[a.id])) : true; }
  wake() { const { G, W } = this.x; G.still = 0; W.calm = false; }
  fire(id) {
    if (!this.can(id)) return false; const { x } = this, { rr } = x; this.wake(); if (id === 'boom') { x.detonate(); return true; }
    if (id === 'fire') { this.burn(this.star(q => !q.fire)); return true; }
    if (id === 'wheel') { const q = this.star(k => k.wheels.some(w => w.on)), L = q.wheels.filter(w => w.on), f = L.filter(w => w.front); x.dropWheel(q, (f.length ? f : L)[Math.random() * (f.length || L.length) | 0]); return true; }
    if (id === 'glass') { for (const q of this.cars) for (const p of q.T.panes) x.breakPane(q, p, 2.4); return true; }
    if (id === 'doors') { const q = this.star(k => k.panels.some(p => !p.loose)); for (const p of q.panels) if (!p.loose) x.detach(q, p); return true; }
    if (id === 'trim') { const q = this.star(k => k.T.atts.some(a => a && k.attOn[a.id])); for (const a of q.T.atts) if (a && q.attOn[a.id]) x.dropAtt(q, a); return true; }
    const q = this.star(), c = q.centre(), f = [Math.cos(q.yaw), -Math.sin(q.yaw)]; if (id === 'kick') { this.push(q, [0, 5.2, 0], [c[0] + f[0] * 1.1, c[1], c[2] + f[1] * 1.1], 1.5); x.claim(q, 'Road, missing a piece', 0); } else { const s = Math.random() < .5 ? -1 : 1, d = [-f[1] * s, 0, f[0] * s]; this.push(q, [d[0] * 6, .6, d[2] * 6], c, 9); x.claim(q, 'Weather, sideways', 0); } return true;
  }
  burn(q) { if (q.fire) return; q.fire = this.x.W.time; q.leak ||= this.x.W.time; this.x.claim(q, 'Engine bay fire', q.d.price * .08); }
  /* a change of speed, strongest at the point and gone at the edge */
  push(q, dv, at, r) { const { W } = this.x; q.poked = W.time; q.vPrev = null; this.x.work(() => { for (let i = q.n0; i < q.n1; i++) { if (!(W.w[i] > 0)) continue; const o = i * 3, k = max(0, 1 - hypot(W.p[o] - at[0], W.p[o + 1] - at[1], W.p[o + 2] - at[2]) / r), e = k * k * (3 - 2 * k); for (let j = 0; j < 3; j++) W.v[o + j] += dv[j] * e; } }); }
  /* the node nearest to the line of sight, on the near side of whatever is there */
  pick(px, py) {
    const { W } = this.x, C = this.x.camera(), r = this.ray; r.setFromCamera(this.v.set(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2), C); const { origin: o, direction: d } = r.ray; let best = null, bs = 1e9;
    for (const q of this.cars) for (let i = q.n0; i < q.n0 + q.T.bodyN; i++) { const x = W.p[i * 3] - o.x, y = W.p[i * 3 + 1] - o.y, z = W.p[i * 3 + 2] - o.z, t = x * d.x + y * d.y + z * d.z; if (t < .1) continue; const off = Math.sqrt(max(0, x * x + y * y + z * z - t * t)); if (off < .42 && t + off * 2 < bs) { bs = t + off * 2; best = { q, t, p: [o.x + d.x * t, o.y + d.y * t, o.z + d.z * t] }; } }
    if (best) best.d = [d.x, d.y, d.z]; return best;
  }
  touch(tool, px, py) {
    const h = this.pick(px, py), { x } = this; if (!h) return false; this.wake(); const { q, p, d } = h, near = (L, at) => L.map(e => { const c = at(e); return [e, hypot(c[0] - p[0], c[1] - p[1], c[2] - p[2])]; }).sort((a, b) => a[1] - b[1])[0]?.[0];
    if (tool === 'kick') { this.push(q, [d[0] * 13, d[1] * 13, d[2] * 13], p, .85); x.sparks.burst(p[0], p[1], p[2], 0, 1, 0, 24, 5); if (!q.tapped) { q.tapped = true; x.claim(q, 'Handling damage', 0); } }
    else if (tool === 'shove') { const l = hypot(d[0], d[2]) || 1; this.push(q, [d[0] / l * 7, .8, d[2] / l * 7], q.centre(), 9); if (!q.tapped) { q.tapped = true; x.claim(q, 'Handling damage', 0); } }
    else if (tool === 'wheel') { const w = near(q.wheels.filter(k => k.on), k => [k.cx, k.cy, k.cz]); if (!w) return false; x.dropWheel(q, w); }
    else if (tool === 'glass') { const e = near(q.T.panes.filter(k => q.paneState[k.id] < 2), k => q.point(k.mid)); if (!e) return false; x.breakPane(q, e, 3); }
    else if (tool === 'panel') { const e = near(q.panels.filter(k => !k.loose), k => this.middle(q, k)); if (!e) return false; x.detach(q, e); }
    else if (tool === 'burn') this.burn(q); else if (x.G.blown < 3) x.detonate(q); return true;
  }
  middle(q, k) { const { W } = this.x, c = [0, 0, 0]; let n = 0; for (const e of [...k.hinge, ...k.latch, ...k.seat]) for (const i of [W.ba[e], W.bb[e]]) { n++; for (let j = 0; j < 3; j++) c[j] += W.p[i * 3 + j]; } return c.map(a => a / max(1, n)); }
}
