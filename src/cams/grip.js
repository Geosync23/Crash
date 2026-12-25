/* Turning the picture by hand while a director is at work. One finger or the mouse turns, two fingers or the wheel go nearer and farther;
   whatever has been changed stays until the director cuts, then everything is theirs again.

     const G = new Grip(canvas, { on: () => is one of the cameras in use that cut by themselves,  K: () => size of things, 1 for a car,
                             key: () => anything that changes when the person chooses a camera })
     G.before(camera)        first thing before the cameras of the mode run: gives them back their own picture of the last frame
     G.after(camera, rt, x)  when they have finished. x: { at: id => [x, y, z] | null, id, inside, frame, ground(x, z), solid([x, y, z]) }
                             id is the subject now; inside: a view from on board, where turning means turning the head; frame: id => [x, y, z, w],
                             how the thing we are aboard of lies, so that a shot that is held goes on lying the same way
     G.busy                  a finger is down, or was a moment ago       G.used    the picture is not quite the director's

   It works on the finished picture, so no director has to know about it. If one cuts while the hand is on it, the old shot goes on, still
   following the same subject, until 1.5 s after the hand is off, or for ten seconds at most. Cuts are recognised by the jump. */
import { Quaternion, Vector3 } from 'three';
const { exp, log, hypot, abs, min, max, acos, PI } = Math, clamp = (x, a, b) => x < a ? a : x > b ? b : x, UP = new Vector3(0, 1, 0), REST = 1.5, MOST = 10;
export class Grip {
  constructor(cv, x) {
    this.x = x; this.f = new Map(); this.want = { yaw: 0, pit: 0, z: 0 }; this.now = { yaw: 0, pit: 0, z: 0 }; this.base = null; this.held = null; this.t = 0; this.off = -9; this.S = new Vector3(); this.o = new Vector3(); this.d = new Vector3(); this.a = new Vector3(); this.q = new Quaternion(); this.r = new Quaternion(); this.fr = new Quaternion(); this.cost = 0; this.near = 1;
    const end = e => { if (!this.f.delete(e.pointerId)) return; this.gap = 0; if (!this.f.size) { if (this.moved) this.off = this.t; this.moved = false; } };
    cv.addEventListener('pointerdown', e => { if (e.button || !x.on()) return; if (!this.f.size) this.moved = false; this.f.set(e.pointerId, [e.clientX, e.clientY, e.clientX, e.clientY]); this.gap = 0; });
    addEventListener('pointermove', e => {
      const p = this.f.get(e.pointerId); if (!p) return; if (!x.on()) { this.f.clear(); return; } const dx = e.clientX - p[0], dy = (e.clientY - p[1]) * (x.flip?.() ? -1 : 1); /* flip: up and down the other way round, as many like it while flying */ if (!this.moved && this.f.size === 1 && hypot(e.clientX - p[2], e.clientY - p[3]) < 7) return; /* a tap is not a drag */ this.moved = true; p[0] = e.clientX; p[1] = e.clientY;
      if (this.f.size === 1) { const k = 1 / min(innerWidth, innerHeight), W = this.want; if (this.in) { W.yaw = clamp(W.yaw + dx * k * 1.7, -2.7, 2.7); W.pit = clamp(W.pit + dy * k * 1.5, -1.1, 1.1); } else { W.yaw -= dx * k * 4; W.pit += dy * k * 2.6; } }
      else { const [a, b] = [...this.f.values()], g = hypot(a[0] - b[0], a[1] - b[1]); if (this.gap > 8 && g > 8) this.zoom(this.gap / g); this.gap = g; }
    });
    for (const k of ['pointerup', 'pointercancel']) addEventListener(k, end); addEventListener('blur', () => { this.f.clear(); this.moved = false; });
    cv.addEventListener('wheel', e => { if (!x.on()) return; e.preventDefault(); this.zoom(exp(clamp(e.deltaY * (e.deltaMode === 1 ? 20 : 1), -160, 160) * .0016)); this.off = this.t; }, { passive: false });
  }
  zoom(k) { this.want.z = clamp(this.want.z + log(k), -1.5, 3.2); }
  get busy() { return this.f.size > 0 && this.moved || this.t - this.off < REST; }
  get used() { const { want: w, now: n } = this; return abs(w.yaw) + abs(w.pit) + abs(w.z) + abs(n.yaw) + abs(n.pit) + abs(n.z) > 1e-4; }
  reset() { for (const o of [this.want, this.now]) o.yaw = o.pit = o.z = 0; this.held = null; this.near = 1; }
  before(c) { const b = this.base; if (!b || !this.touched) return; c.position.copy(b.p); c.quaternion.copy(b.q); c.fov = b.f; this.touched = false; }
  after(c, rt, x) {
    const t0 = performance.now(); this.t += rt; if (!this.x.on()) { if (this.used || this.held) this.reset(); this.f.clear(); this.base = null; return; }
    { const k = this.x.key?.(); if (k !== this.key) { this.key = k; this.reset(); this.f.clear(); this.moved = false; this.off = -9; this.base = null; } } /* the person has chosen another camera: that is a cut nobody holds back */
    /* did the director cut? */
    const was = this.base, at = x.at(x.id), S = this.S; if (!at) return; S.set(...at); let cut = !was; if (was) { const d = was.o.length(), j = this.o.copy(c.position).sub(S).distanceTo(was.o), turn = 2 * acos(min(1, abs(c.quaternion.dot(was.q)))); cut = x.id !== was.id || x.inside !== was.in || j > max(2.5 * this.x.K(), d * .22) && !x.inside || turn > .3 + rt * 4; }
    if (this.used && cut && was) { if (this.busy && !this.held && x.at(was.id)) { this.held = { id: was.id, o: was.o.clone(), q: was.q.clone(), f: was.f, in: was.in, until: this.t + MOST }; if (was.in && was.fr) { this.fr.copy(was.fr).invert(); this.held.o.applyQuaternion(this.fr); this.held.q.premultiply(this.fr); } } else if (!this.held) this.reset(); }
    const b = this.base ||= { p: new Vector3(), q: new Quaternion(), o: new Vector3() }; b.p.copy(c.position); b.q.copy(c.quaternion); b.f = c.fov; b.o.copy(c.position).sub(S); b.id = x.id; b.in = !!x.inside; { const F = x.inside && x.frame?.(x.id); b.fr = F ? new Quaternion(...F) : null; } this.in = b.in;
    const h = this.held; if (h && (!this.busy || this.t > h.until || !x.at(h.id))) { this.reset(); this.f.clear(); this.off = -9; } /* the plain cut that was kept waiting */
    if (!this.used) { if (this.f.size === 0) this.off = min(this.off, this.t); return; }
    this.touched = true; let inside = x.inside; if (this.held) { S.set(...x.at(h.id)); inside = this.in = h.in; const V = h.in && x.frame?.(h.id), F = V ? this.fr.set(...V) : null; c.position.copy(h.o); c.quaternion.copy(h.q); if (F) { c.position.applyQuaternion(F); c.quaternion.premultiply(F); } c.position.add(S); c.fov = h.f; }
    const w = this.want, n = this.now, k = 1 - exp(-rt * 16); for (const e of ['yaw', 'pit', 'z']) n[e] += (w[e] - n[e]) * k;
    if (inside) { this.q.setFromAxisAngle(UP, n.yaw); c.quaternion.multiply(this.q).multiply(this.r.setFromAxisAngle(this.a.set(1, 0, 0), n.pit)); c.fov = clamp(c.fov * exp(n.z * .6), 12, 100); c.updateProjectionMatrix(); this.cost = performance.now() - t0; return; }
    /* round the subject: the place and the direction turn together, so that it stays where it was in the picture */
    const o = this.o.copy(c.position).sub(S), flat = hypot(o.x, o.z), el = Math.atan2(o.y, flat), aim = clamp(el + n.pit, min(-.5, el), max(1.5, el)); w.pit = clamp(w.pit, -.6 - el, 1.55 - el); this.q.setFromAxisAngle(UP, n.yaw); this.a.set(flat > .05 ? o.z : 1, 0, flat > .05 ? -o.x : 0).normalize().applyQuaternion(this.q); this.r.setFromAxisAngle(this.a, -(aim - el)); this.q.premultiply(this.r); o.applyQuaternion(this.q); c.quaternion.premultiply(this.q);
    const far = o.length(), Z = clamp(far * exp(n.z), 2.2 * this.x.K(), max(far, 900)); o.multiplyScalar(Z / far); /* a wall or a hill between: nearer, gently */ let free = 1; if (x.solid) for (free of [1, .8, .62, .46, .32]) if (!x.solid([S.x + o.x * free, S.y + o.y * free, S.z + o.z * free])) break; this.near += (free - this.near) * (1 - exp(-rt * (free < this.near ? 14 : 2))); o.multiplyScalar(this.near);
    c.position.copy(S).add(o); const g = x.ground(c.position.x, c.position.z) + .5 * min(1.5, this.x.K()); if (c.position.y < g) { this.a.copy(S).sub(c.position).normalize(); c.position.y = g; this.d.copy(S).sub(c.position).normalize(); c.quaternion.premultiply(this.r.setFromUnitVectors(this.a, this.d)); } this.cost = performance.now() - t0;
  }
}
