/* Turning and moving the picture by hand while a director is at work. One finger or the mouse turns; two fingers move the picture sideways, up
   and down, and go nearer and farther in the same gesture. With a mouse the wheel goes nearer and farther, and the right or the middle button,
   or Shift, moves. Whatever has been changed stays until the director cuts, then everything is theirs again.

     const G = new Grip(canvas, { on: () => is one of the cameras in use that cut by themselves,  K: () => size of things, 1 for a car,
                             key: () => anything that changes when the person chooses a camera })
     G.before(camera)        first thing before the cameras of the mode run: gives them back their own picture of the last frame
     G.after(camera, rt, x)  when they have finished. x: { at: id => [x, y, z] | null, id, inside, frame, ground(x, z), solid([x, y, z]) }
                             id is the subject now; inside: a view from on board, where turning means turning the head; frame: id => [x, y, z, w],
                             how the thing we are aboard of lies, so that a shot that is held goes on lying the same way;
                             optional: cut, the crew says that this is a new shot; eye [x, y, z], what the lens looks at if that is not the subject: turned round, and moved in proportion to its distance;
                             hull([x, y, z]), more places the picture may not be moved into; lean, metres the head can be moved on board (.3)
     G.busy                  a finger is down, or was a moment ago       G.used    the picture is not quite the director's

   It works on the finished picture, so no director has to know about it. If one cuts while the hand is on it, the old shot goes on, still
   following the same subject, until 1.5 s after the hand is off, or for ten seconds at most. Cuts are recognised by the jump.

   How far the picture has been moved (want.p, now.p) is kept in the axes of the lens, in heights of the director's picture where the subject is. So it rides along when the shot moves, the subject keeps its place in the picture when the lens changes, and turning or
   zooming goes on round the middle of the picture. Fingers add what each has moved since its own last event, shared among them: one more or one
   less changes nothing by itself. */
import { Quaternion, Vector3 } from 'three';
import { inverted, look } from './invert.js';
const { exp, log, hypot, abs, min, max, acos, PI } = Math, clamp = (x, a, b) => x < a ? a : x > b ? b : x, UP = new Vector3(0, 1, 0), REST = 1.5, MOST = 10;
export class Grip {
  constructor(cv, x) {
    this.x = x; this.f = new Map(); this.want = { yaw: 0, pit: 0, z: 0, p: new Vector3() }; this.now = { yaw: 0, pit: 0, z: 0, p: new Vector3() }; this.rel = new Quaternion(); this.bq = new Quaternion(); this.from = new Vector3(); this.mid = new Vector3(); this.w = new Vector3(); this.v = new Vector3(); this.pk = 1; this.base = null; this.held = null; this.t = 0; this.off = -9; this.S = new Vector3(); this.o = new Vector3(); this.d = new Vector3(); this.a = new Vector3(); this.q = new Quaternion(); this.r = new Quaternion(); this.fr = new Quaternion(); this.cost = 0; this.near = 1;
    const end = e => { if (!this.f.delete(e.pointerId)) return; this.gap = this.apart(); if (!this.f.size) { if (this.moved) this.off = this.t; this.moved = false; } };
    cv.addEventListener('pointerdown', e => { if (e.button && !(e.pointerType === 'mouse' && e.button < 3) || !x.on()) return; if (!this.f.size) this.moved = false; this.f.set(e.pointerId, [e.clientX, e.clientY, e.clientX, e.clientY, e.button > 0]); this.gap = this.apart(); });
    cv.addEventListener('contextmenu', e => { if (x.on()) e.preventDefault(); }); cv.addEventListener('mousedown', e => { if (e.button === 1 && x.on()) e.preventDefault(); });
    addEventListener('pointermove', e => {
      const p = this.f.get(e.pointerId); if (!p) return; if (!x.on()) { this.f.clear(); return; } if (e.pointerType === 'mouse' && !e.buttons && e.isTrusted) return end(e); /* let go outside the window */ const dx = e.clientX - p[0], dy = e.clientY - p[1]; if (!this.moved && this.f.size === 1 && hypot(e.clientX - p[2], e.clientY - p[3]) < 7) return; /* a tap is not a drag */ this.moved = true; p[0] = e.clientX; p[1] = e.clientY;
      if (this.f.size > 1 || p[4] || e.shiftKey) this.slide(dx / this.f.size, dy / this.f.size); else { const k = 1 / min(innerWidth, innerHeight), W = this.want; if (this.in) { W.yaw = clamp(W.yaw + dx * k * 1.7, -2.7, 2.7); W.pit = clamp(W.pit + look(dy) * k * 1.5, -1.1, 1.1); } else { W.yaw -= dx * k * 4; W.pit += (inverted('outside') ? -dy : dy) * k * 2.6; } }
      if (this.f.size > 1) { const g = this.apart(); if (this.gap > 8 && g > 8) this.zoom(this.gap / g); this.gap = g; }
    });
    for (const k of ['pointerup', 'pointercancel']) addEventListener(k, end); addEventListener('blur', () => { this.f.clear(); this.moved = false; });
    cv.addEventListener('wheel', e => { if (!x.on()) return; e.preventDefault(); this.zoom(exp(clamp(e.deltaY * (e.deltaMode === 1 ? 20 : 1), -160, 160) * .0016)); this.off = this.t; }, { passive: false });
  }
  /* how far the first two fingers are apart */
  apart() { const [a, b] = this.f.values(); return b ? hypot(a[0] - b[0], a[1] - b[1]) : 0; }
  zoom(k) { this.want.z = clamp(this.want.z + log(k), -1.5, 3.2); }
  slide(dx, dy) { const p = this.want.p, k = 1 / innerHeight; p.add(this.v.set(-dx * k, dy * k, 0).multiplyScalar(this.in ? 1 : exp(this.now.z))); if (this.in) for (const a of ['x', 'y', 'z']) p[a] = clamp(p[a], -this.lean, this.lean); else p.clampLength(0, 4 * max(1, exp(this.now.z))); }
  get busy() { return this.f.size > 0 && this.moved || this.t - this.off < REST; }
  get used() { const { want: w, now: n } = this; return abs(w.yaw) + abs(w.pit) + abs(w.z) + abs(n.yaw) + abs(n.pit) + abs(n.z) + w.p.length() + n.p.length() > 1e-4; }
  reset() { for (const o of [this.want, this.now]) { o.yaw = o.pit = o.z = 0; o.p.set(0, 0, 0); } this.rel.identity(); this.held = null; this.near = this.pk = 1; }
  before(c) { const b = this.base; if (!b || !this.touched) return; c.position.copy(b.p); c.quaternion.copy(b.q); c.fov = b.f; this.touched = false; }
  after(c, rt, x) {
    const t0 = performance.now(); this.t += rt; if (!this.x.on()) { if (this.used || this.held) this.reset(); this.f.clear(); this.base = null; return; }
    { const k = this.x.key?.(); if (k !== this.key) { this.key = k; this.reset(); this.f.clear(); this.moved = false; this.off = -9; this.base = null; } } /* the person has chosen another camera: that is a cut nobody holds back */
    /* did the director cut? */
    const was = this.base, at = x.at(x.id), S = this.S; if (!at) return; S.set(...at); let cut = !was; if (was) { const d = was.o.length(), j = min(this.o.copy(c.position).sub(S).distanceTo(was.o), c.position.distanceTo(was.p)) /* one that stands still while its subject races past has not cut, nor has one that rides along */, turn = 2 * acos(min(1, abs(c.quaternion.dot(was.q)))); cut = x.cut || x.id !== was.id || x.inside !== was.in || j > max(2.5 * this.x.K(), d * .22) && !x.inside || turn > .3 + rt * 4; }
    if (this.used && cut && was) { if (this.busy && !this.held && x.at(was.id)) { this.held = { id: was.id, o: was.o.clone(), q: was.q.clone(), f: was.f, in: was.in, e: was.e, until: this.t + MOST }; if (was.in && was.fr) { this.fr.copy(was.fr).invert(); this.held.o.applyQuaternion(this.fr); this.held.q.premultiply(this.fr); } } else if (!this.held) this.reset(); }
    const b = this.base ||= { p: new Vector3(), q: new Quaternion(), o: new Vector3() }; b.p.copy(c.position); b.q.copy(c.quaternion); b.f = c.fov; b.o.copy(c.position).sub(S); b.e = x.eye ? new Vector3(...x.eye).sub(S) : null; b.id = x.id; b.in = !!x.inside; { const F = x.inside && x.frame?.(x.id); b.fr = F ? new Quaternion(...F) : null; } this.in = b.in; this.lean = x.lean ?? .3;
    const h = this.held; if (h && (!this.busy || this.t > h.until || !x.at(h.id))) { this.reset(); this.f.clear(); this.off = -9; } /* the plain cut that was kept waiting */
    if (!this.used) { if (this.f.size === 0) this.off = min(this.off, this.t); return; }
    this.touched = true; this.stop = false; let inside = x.inside; if (this.held) { S.set(...x.at(h.id)); inside = this.in = h.in; const V = h.in && x.frame?.(h.id), F = V ? this.fr.set(...V) : null; c.position.copy(h.o); c.quaternion.copy(h.q); if (F) { c.position.applyQuaternion(F); c.quaternion.premultiply(F); } c.position.add(S); c.fov = h.f; }
    const eye = this.held ? h.e : this.base.e; if (eye) S.add(eye); /* from here on: the point to turn round */ const w = this.want, n = this.now, k = 1 - exp(-rt * 16); for (const e of ['yaw', 'pit', 'z']) n[e] += (w[e] - n[e]) * k; n.p.lerp(w.p, k); this.bq.copy(c.quaternion); this.from.copy(c.position); const T = 2 * Math.tan(c.fov * PI / 360), D = c.position.distanceTo(S); this.D = !eye || cut || !this.D ? D : this.D + (D - this.D) * (1 - exp(-rt * 8)); /* what is looked at may change within a shot */
    if (inside) { this.q.setFromAxisAngle(UP, n.yaw); c.quaternion.multiply(this.q).multiply(this.r.setFromAxisAngle(this.a.set(1, 0, 0), n.pit)); c.fov = clamp(c.fov * exp(n.z * .6), 12, 100); c.updateProjectionMatrix(); this.turned(c); c.position.add(this.w.copy(n.p).applyQuaternion(c.quaternion)); this.cost = performance.now() - t0; return; }
    /* round the subject: the place and the direction turn together, so that it stays where it was in the picture */
    const o = this.o.copy(c.position).sub(S), flat = hypot(o.x, o.z), el = Math.atan2(o.y, flat), aim = clamp(el + n.pit, min(-.5, el), max(1.5, el)); w.pit = clamp(w.pit, -.6 - el, 1.55 - el); this.q.setFromAxisAngle(UP, n.yaw); this.a.set(flat > .05 ? o.z : 1, 0, flat > .05 ? -o.x : 0).normalize().applyQuaternion(this.q); this.r.setFromAxisAngle(this.a, -(aim - el)); this.q.premultiply(this.r); o.applyQuaternion(this.q); c.quaternion.premultiply(this.q);
    const far = o.length(), Z = clamp(far * exp(n.z), 2.2 * this.x.K(), max(far, 900)); o.multiplyScalar(Z / far); /* a wall or a hill between: nearer, gently */ let free = 1; if (x.solid) for (free of [1, .8, .62, .46, .32]) if (!x.solid([S.x + o.x * free, S.y + o.y * free, S.z + o.z * free])) break; this.near += (free - this.near) * (1 - exp(-rt * (free < this.near ? 14 : 2))); o.multiplyScalar(this.near);
    c.position.copy(S).add(o); const g = x.ground(c.position.x, c.position.z) + .5 * min(1.5, this.x.K()); if (c.position.y < g) { this.a.copy(S).sub(c.position).normalize(); c.position.y = g; this.d.copy(S).sub(c.position).normalize(); c.quaternion.premultiply(this.r.setFromUnitVectors(this.a, this.d)); }
    this.turned(c); if (n.p.lengthSq() > 1e-9) this.move(c, rt, x, this.D * T * this.near); this.cost = performance.now() - t0;
  }
  /* while a finger turns the picture, what has been moved stays where it is in space, so that it turns round the middle of the picture; else it rides along with the lens */
  turned(c) {
    const { now: n, want: w, rel } = this, R = this.r.copy(this.bq).invert().multiply(c.quaternion); if ((this.f.size || this.t - this.off < .4) && abs(w.yaw - n.yaw) + abs(w.pit - n.pit) > 2e-3) { rel.premultiply(this.q.copy(R).invert()); n.p.applyQuaternion(rel); w.p.applyQuaternion(rel); } rel.copy(R);
  }
  /* sideways, up and down. H: height of the director's picture at the subject, in metres. Not into anything: back along the way we came until it is
     free. While a finger is down that is where the picture then is; without one it goes back to its place once the obstacle has gone */
  move(c, rt, x, H) {
    const { want: w, now: n, a, d } = this, p = this.w.copy(n.p).applyQuaternion(c.quaternion).multiplyScalar(H); a.copy(c.position); this.mid.copy(a); const low = q => min(a.y, x.ground(q.x, q.z) + .5 * min(1.5, this.x.K())), at = k => { d.copy(a).addScaledVector(p, k); d.y = max(d.y, low(d)); /* along the ground, not stopped by it */ return !!(x.solid?.([d.x, d.y, d.z]) || x.hull?.([d.x, d.y, d.z])); };
    let k = 1; if ((x.solid || x.hull) && at(1) && !at(0)) { let lo = 0, hi = 1; for (let i = 15; i > 0; i--) { if (!at(i / 16)) { lo = i / 16; break; } hi = i / 16; } for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; if (at(m)) hi = m; else lo = m; } k = lo; }
    this.pk = k < this.pk ? k : this.pk + (k - this.pk) * (1 - exp(-rt * 3)); c.position.copy(a).addScaledVector(p, this.pk); const g = low(c.position); let up = 0; if (c.position.y < g) { up = g - c.position.y; c.position.y = g; }
    this.stop = k < 1 || up > 0; if (this.f.size && this.stop) { d.copy(c.position).sub(a).divideScalar(H).applyQuaternion(this.r.copy(c.quaternion).invert()); w.p.add(d).sub(n.p); n.p.copy(d); this.pk = 1; }
  }
}
