/* Two fingers (or the right mouse button) move the free camera sideways and up and down, also while it follows something. What they have moved is
   kept as an offset from the thing followed, so that following no longer pulls the picture back.

     const P = new Pan()
     P.follow(controls, camera, focus, moved, rt, { cut, ground })   one picture while tracking. moved: how far the focus has come since the last one (Vector3)
     P.reset()                                                       tracking has just been switched on, or another camera was in between

   The fingers move controls.target between two pictures, in their own events: whatever differs from where we left it is theirs. */
import { Vector3 } from 'three';
const FAR = 400;
export class Pan {
  constructor() { this.off = new Vector3(); this.end = new Vector3(); this.a = new Vector3(); this.on = false; }
  reset() { this.off.set(0, 0, 0); this.on = false; }
  follow(controls, camera, focus, moved, rt, { cut = false, ground = null, rate = 3 } = {}) {
    const t = controls.target, { off, end, a } = this; if (cut) this.reset(); if (this.on) off.add(a.copy(t).sub(end)); off.clampLength(0, FAR);
    if (moved) { t.add(moved); camera.position.add(moved); } t.lerp(a.copy(focus).add(off), 1 - Math.exp(-rt * rate));
    a.copy(t); controls.update(); off.add(a.subVectors(t, a));
    if (ground) { const g = ground(t.x, t.z) + .2; if (t.y < g) { const d = g - t.y; t.y += d; off.y += d; camera.position.y += d; } } end.copy(t); this.on = true;
  }
}
