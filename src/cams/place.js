/* A camera you put where you like. Four places for each mode, kept between visits.

     const L = new Places(name, on)          L.list  up to four: { on, p, d, up, fov, track, slow }
     L.at          number of the one in use, or -1        L.setting   true while the person is still flying it into position
     L.begin()     start putting up another one           L.set(host, id, p, d, fov)   "Set here"
     L.use(n)   L.change(key, value)   L.zoom(k)   L.forget()
   on: 'ground' stays where it is; 'ride' sits on the subject and goes wherever that goes. p and d are then in its own axes.
   track: a camera on the ground turns to keep the subject in the picture; one that rides turns to whatever is about to hit it. */
import { hypot, clamp, add, dist, spring } from './kit.js';
import { mounted } from './styles.js';
export const MOST = 4;
export class Places {
  constructor(name, on = 'ground') { this.key = 'tl-places-' + name; let L = []; try { L = JSON.parse(localStorage.getItem(this.key)) || []; } catch { } this.list = (Array.isArray(L) ? L : []).filter(q => q && [q.p, q.d].every(v => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite)) && q.fov > 1 && q.fov < 120).slice(0, MOST); this.at = this.list.length ? 0 : -1; this.setting = !this.list.length; this.on = on; }
  get cur() { return this.list[this.at]; }
  save() { try { localStorage.setItem(this.key, JSON.stringify(this.list)); } catch { } }
  begin() { this.setting = true; }
  use(n) { if (this.list[n]) { this.at = n; this.setting = false; } }
  set(host, id, p, d, fov) {
    const r = v => v.map(x => +x.toFixed(3)), q = { on: this.on, p, d, fov: +clamp(fov, 5, 100).toFixed(1), track: this.on === 'ground', slow: false }; if (this.on === 'ride') { const F = host.frameOf(id); if (!F) return false; const own = v => [F.x, F.y, F.z].map(a => a[0] * v[0] + a[1] * v[1] + a[2] * v[2]); q.p = own(add(p, F.p, -1)); q.d = own(d); } q.p = r(q.p); q.d = r(q.d);
    if (this.moving !== undefined && this.list[this.moving]) { const o = this.list[this.moving]; q.slow = o.slow; if (o.on === q.on) q.track = o.track; this.list[this.at = this.moving] = q; } else if (this.list.length < MOST) { this.list.push(q); this.at = this.list.length - 1; } else this.list[this.at = MOST - 1] = q; this.moving = undefined; this.setting = false; this.save(); return true;
  }
  /* fly the one in use somewhere else */
  move() { this.moving = this.at; this.on = this.cur?.on || 'ground'; this.setting = true; }
  change(k, v) { if (this.cur) { this.cur[k] = v; this.save(); } }
  zoom(k) { if (this.cur) this.change('fov', +clamp(this.cur.fov * k, 6, 95).toFixed(1)); }
  forget() { if (!this.cur) return; this.list.splice(this.at, 1); this.at = this.list.length ? Math.min(this.at, this.list.length - 1) : -1; this.setting = !this.list.length; this.save(); }
}
/* the picture of a camera that has been placed; run by Studio like a style */
export function placed(c) {
  const h = this.host, L = this.places, q = L?.cur, s = this.s; if (!q || L.setting) return null; let id = s.id; if (id === undefined || !h.at(id) || h.sent?.(true)) id = h.star(); const same = id === s.id; s.id = id; if (s.at !== L.at || s.p !== q.p) { s.at = L.at; s.p = q.p; this.newShot('placed'); } else if (!same && q.on === 'ride') this.newShot('placed');
  const S = this.aim(id, 1.6), fov = q.fov * (c.aspect < 1 ? 1.1 : 1);
  if (q.on === 'ride') {
    if (!S) return null; if (!q.track) return mounted(this, id, { p: q.p, look: q.d, fov, quick: q.slow ? 4 : 16 }, c.look); const F = h.frameOf(id); if (!F) return null; const at = v => [0, 1, 2].map(k => F.x[k] * v[0] + F.y[k] * v[1] + F.z[k] * v[2]), P = add(at(q.p), F.p), N = [...h.next(3), ...h.past(2).reverse()].find(p => p.a === id || p.b === id), O = N && h.at(N.a === id ? N.b : N.a), T = O ? [O.x, O.y, O.z] : N ? [N.x, N.y, N.z] : add(P, at(q.d), 20);
    s.r ||= F.p.slice(); return { pos: P, look: T, fov, vel: S.v.map(v => v * c.speed), stiff: 24, turn: q.slow ? 30 : 100, quick: q.slow ? 1.6 : 5, loose: true };
  }
  const near1 = h.wrap ? h.wrap(q.p, S) : q.p, look = q.track && S ? [S.x, S.y + S.high * .15, S.z] : add(near1, q.d, 20); return { pos: near1, look, fov, stiff: 3, turn: q.slow ? 28 : 100, quick: q.slow ? 1.5 : 6, group: S?.group, floor: .25 };
}
