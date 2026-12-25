/* What a train tells the sound engine, once per picture (src/sound). It reads and changes nothing */
import { Live } from '../sound/live.js'; import { sirens, within } from '../sound/ears.js';
const FAM = ['crash', 'pane', 'body', 'blast', 'debris', 'earth', 'tear', 'glass', 'creak', 'rivet', 'plate', 'heavy', 'soft', 'roll', 'scree0', 'scree1', 'grind0', 'grind1', 'grind2', 'wire', 'trainhorn', 'truck', 'cabin', 'fire', 'burn', 'siren0', 'siren1'];
export class TrainEars {
  /* get() -> { T, G, tape, rescue, camera, fires } */
  constructor(get) { this.get = get; this.ev = []; this.claims = 0; this.was = null; this.last = []; this.now = () => this.get().T.time; this.snd = new Live({ scene: 'train', active: () => get().G.active, only: FAM }); this.snd.extra = E => { const { rescue, tape, T } = get(); sirens(E, tape?.on ? null : rescue, T.time); }; }
  reset() { this.ev.length = 0; this.claims = 0; this.last = []; this.was = null; this.snd.reset(); }
  frame(moved) {
    const { T, G, tape, camera, fires } = this.get(), s = this.snd; if (!s.on || !T) { this.ev.length = 0; return; } if (this.was !== T) { this.reset(); this.was = T; } const ts = G.tsUser === '0' ? 0 : G.ts, cam = camera.position.toArray(), inside = () => T.cars.reduce((m, c) => Math.max(m, within(cam, c.c, c.m, c.J.spec.len, 1.62)), 0);
    if (tape?.on) { s.again(tape.t, cam, tape.hold || tape.done ? 0 : ts, inside()); return; } if (!moved) { if (!ts) s.rest(); return; }
    const t = T.time, ev = this.ev; this.ev = []; for (; this.claims < G.claims.length; this.claims++) ev.push([t, 'claim', String(G.claims[this.claims][0])]);
    const cars = T.cars.map((c, i) => { const V = c.V, o = this.last[i], dv = o ? Math.hypot(V[0] - o[0], V[1] - o[1], V[2] - o[2]) : 0; this.last[i] = [V[0], V[1], V[2]]; return { p: [c.c[0], c.c[1], c.c[2]], v: Math.hypot(V[0], V[1], V[2]), dv: dv / Math.max(1, moved * 24), pop: c.S.popped, tear: c.S.tears, pl: c.S.plastic, off: c.bog ? c.bog.reduce((n, b) => n + (b.on ? 0 : 1), 0) : 0 }; });
    s.tick({ t, cam, cars, v: Math.abs(T.v), first: T.first, glass: G.glass, in: inside(), diesel: G.kind === 'freight', fires: Array.isArray(fires) ? fires.length : fires?.list?.filter(f => !f.out).length || 0 }, ev, ts);
  }
}
