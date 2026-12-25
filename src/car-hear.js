/* What the cars tell the sound engine, once per picture (src/sound). It reads and changes nothing */
import { Live } from './sound/live.js';
const FAM = ['crash', 'pane', 'body', 'blast', 'debris', 'tear', 'glass', 'creak', 'rivet', 'plate', 'heavy', 'car', 'road', 'skid', 'grind2', 'alarm', 'fire', 'burn'];
export class CarEars {
  /* get() -> { W, G, rep, camera, on } */
  constructor(get) { this.get = get; this.snd = new Live({ scene: 'cars', active: () => get().on, only: FAM }); this.reset(); }
  reset() { this.scrape = 0; this.drops = []; this.claims = 0; this.work = null; this.boom = undefined; this.was = -1; this.snd.reset(); }
  /* the small events of the physics, before the effects use them up: [kind, x, y, z, vx, vy, vz, amount] */
  take(E) { if (!this.snd.on) return; for (const e of E) if (e[0] < 3) this.scrape++; else if (e[0] === 6 && this.drops.length < 6) this.drops.push([e[1], e[2], e[3], e[7]]); }
  frame(moved, rt) {
    const { W, G, rep, camera } = this.get(), s = this.snd; if (!s.on) return; if (G.mode !== 'run') { if (this.was >= 0) this.reset(); return; } const cam = camera.position.toArray(); if (rep.on) { s.again(W.time, cam, moved > 0 && G.tsUser !== '0' ? Math.min(1, Math.max(.0025, moved / Math.max(.004, rt))) : 0, 0); return; }
    if (W.time < this.was) this.reset(); if (moved <= 0) { if (G.tsUser === '0') s.rest(); return; } this.was = W.time; const t = W.time, ev = [], work = this.work === null ? 0 : (W.plastic - this.work) / 1000; this.work = W.plastic; for (; this.claims < G.claims.length; this.claims++) { const n = String(G.claims[this.claims]); if (/shatter|screen|glass|window/i.test(n)) ev.push([t, 'glass', 1]); else if (/separated|departed|lost/i.test(n)) ev.push([t, 'part', 1]); } if (G.boomReal !== this.boom) { this.boom = G.boomReal; if (G.boomP && G.boomReal !== undefined) ev.push([t, 'blast', G.boomP.x, G.boomP.y, G.boomP.z]); }
    s.tick({ t, cam, first: G.first, work, at: [...W.impactAt], scrape: this.scrape, drops: this.drops, cars: G.cars.map(q => ({ p: q.centre(), v: Math.hypot(...q.vel()), slip: q.wheels.reduce((m, w) => w.on && w.load > 300 ? Math.max(m, w.slip || 0) : m, 0), hit: q.hitAt, fire: q.fire ? Math.min(1, (t - q.fire) / 2) * (t - q.fire > 18 ? 0 : 1) : 0 })) }, ev, G.tsUser === '0' ? 0 : G.ts); this.scrape = 0; this.drops = [];
  }
}
