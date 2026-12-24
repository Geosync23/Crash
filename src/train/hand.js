/* Hands on the train. Pulling, cutting, punching and burning are the aircraft's own tools (jet/touch.js) working on the cars; three more belong to a
   railway: a coupling, a rail, a charge. A car that is touched bends from then on, and its driver stops.
     const H = new Hand({ canvas, camera, getState, act })
       getState() -> { crew, train, blocked, paused, speed, ride, sparks, begin(h, name, tool), flame(p, v, dt), ground(x, z) }
       act(tool, { p, h, x, y })        'couple' | 'rail' | 'blast': carried out by the mode; p: the place touched
     HANDS: [{ id, name, hint, say }]   say: what is remarked the first time      H.tool, H.size, H.on as in touch.js      H.frame(dt) once a picture */
import { Touch } from '../jet/touch.js';
export const HANDS = [
  { id: 'pull', name: 'Pull', hint: 'Grab the metal and drag. It gives, then lets go.', say: 'Please do not lean on the train.' }, { id: 'poke', name: 'Poke', hint: 'Tap for a dent. Keep pressing for a bigger one.', say: 'That will not polish out.' },
  { id: 'hammer', name: 'Hammer', hint: 'One tap, wide area, no finesse.', say: 'Maintenance has been carried out.' }, { id: 'cut', name: 'Cut', hint: 'Draw a line across a car. It opens where you drew it.', say: 'The car now has an additional door.' },
  { id: 'hole', name: 'Hole', hint: 'Tap to punch out a panel.', say: 'Ventilation has been improved.' }, { id: 'rivet', name: 'Rivets', hint: 'Rub along a seam to pop its welds.', say: 'Those were holding something.' },
  { id: 'burn', name: 'Burn', hint: 'Hold to soften the metal until it gives.', say: 'This is a no smoking car.' }, { id: 'couple', name: 'Uncouple', hint: 'Tap between two cars. The rest is momentum.', say: 'The train is now two trains, by request.' },
  { id: 'rail', name: 'Rail', hint: 'Tap the track ahead to bend it.', say: 'The track has been corrected.' }, { id: 'blast', name: 'Blast', hint: 'Tap anything. Stand back first.', say: 'Noise complaint, one.' }];
const OWN = new Set(['couple', 'rail', 'blast']), PART = ['side', 'floor', 'roof', 'end wall', 'inner wall', 'load floor', 'load'], { hypot, abs } = Math;
export class Hand extends Touch {
  constructor(o) { super(o); this.act = o.act; }
  /* cars under the finger, nearest first; those in one piece get their points worked out now */
  shells() {
    const st = this.state(), r = this.ray.ray, L = []; for (const e of st.crew) { const c = e.c; if (e.on === false) continue; const x = c.c[0] - r.origin.x, y = c.c[1] - r.origin.y, z = c.c[2] - r.origin.z, d = x * r.direction.x + y * r.direction.y + z * r.direction.z, len = c.J.spec.len; if (d < -len) continue; if (hypot(x - r.direction.x * d, y - r.direction.y * d, z - r.direction.z * d) > len * .6 + 2) continue; L.push([d, e]); }
    return L.sort((a, b) => a[0] - b[0]).slice(0, 4).map(([, e]) => { const c = e.c; if (!c.soft) c.spread(true); return { S: c.S, J: c.J, c, e, craft: { len: c.J.spec.len } }; });
  }
  name(h) { const { c } = h.A, st = this.state(), k = PART[h.S.kind[h.tri]] || 'side'; if (c.thing) return c.name || 'Object'; const i = st.train.cars.indexOf(c); return `Car ${i + 1}, ${k}`; }
  wake(A) { const T = this.state().train, c = A.c; if (!c.soft) T.wake(c, 'hand'); else if (c.still) T.rouse(c); c.still = false; c.slow = 0; c.tried = c.touched = T.time + .3; /* it stays soft while it is being handled */ T.calm = 0; super.wake(A); }
  down(e) { if (this._on && OWN.has(this.tool) && e.target === this.canvas && !e.button && !this.state().blocked) { this.tap = this.fingers.size ? null : { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0 }; this.fingers.set(e.pointerId, e); return; } super.down(e); }
  move(e) { const t = this.tap; if (t && t.id === e.pointerId) t.far = Math.max(t.far, abs(e.clientX - t.x) + abs(e.clientY - t.y)); super.move(e); }
  up(e) { const t = this.tap; if (t && t.id === e.pointerId) { this.tap = null; if (e.type === 'pointerup' && t.far < 12) this.at_(t.x, t.y); } super.up(e); }
  /* a tap with one of the railway's tools: what is there, a car or the ground? */
  at_(x, y) { const h = this.pick(x, y, 14); let p = h ? this.at(h) : null; if (!p) { const r = this.aim(x, y), g = this.state().ground, q = [0, 0, 0]; for (let d = 2, s = .6; d < 900; d += s, s *= 1.015) { for (let k = 0; k < 3; k++) q[k] = r.origin.getComponent(k) + r.direction.getComponent(k) * d; if (q[1] < g(q[0], q[2]) + .35) { p = q; break; } } } if (p) this.act(this.tool, { p, h, x, y }); }
  frame(dt = 0) { if (OWN.has(this.tool)) { this.hot = null; this.hovering = false; } super.frame(dt); }
}
