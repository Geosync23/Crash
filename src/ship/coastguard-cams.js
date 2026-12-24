// Cameras for the sea rescue. They follow the vessels as shown (guard.V), so they work the same live and in the replay.
//
//   RVIEWS                       names of the views behind the button "Rescue"
//   const C = new RescueCams({ get guard, get M, get I, G, camera, O, turnHead })
//   C.run(n, rt)                 view n of the button; false when the service is not out
//   C.direct(rt, now, force)     for the director: takes the picture when something is going on out there, otherwise false
import * as THREE from 'three';
import { CUT, HELI, HOOK, WINCH } from './coastguard.js';
const V3 = THREE.Vector3, { sin, cos, max, hypot, atan2, exp, abs } = Math, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t;
export const RVIEWS = ['Alongside', 'From the bow', 'On the winch', 'Cutter\'s bridge', 'Wide'];
const p = new V3(), q = new THREE.Quaternion(), up = new V3(), e = new V3(), l = new V3(), m4 = new THREE.Matrix4(), ZERO = new V3(), H = {};
export class RescueCams {
  constructor(x) { this.x = x; this.pe = new V3(); this.pl = new V3(); this.reset(); }
  reset() { this.v = -1; this.vT = -9; this.key = ''; this.a = 0; this.kT = -9; this.kind = ''; }
  local(v, x, y, z, o) { o.set(x, y, z).applyQuaternion(q.set(v.q[0], v.q[1], v.q[2], v.q[3])); o.x += v.p[0]; o.y += v.p[1]; o.z += v.p[2]; return o; }
  /* the boat worth watching; stays with it for a while */
  pick(now, small) { const g = this.x.guard, V = g.V, r = this.x.G.real, ok = i => i >= 0 && i <= (small ? 3 : CUT) && V[i]?.on; if (ok(this.v) && r < this.vT) return this.v; const s = g.scene(now); let v = s && ok(s.v) ? s.v : -1; if (v < 0) { const m = g.mid(); let d0 = 1e9; for (let i = 0; i < 4; i++) if (V[i].on) { const d = hypot(V[i].p[0] - m[0], V[i].p[2] - m[1]); if (d < d0) { d0 = d; v = i; } } } if (v < 0 && !small && V[CUT].on) v = CUT; if (v !== this.v) this.key = ''; this.v = v; this.vT = r + 8; return v; }
  clear(a, b) { const { I } = this.x; let c = 0; for (let i = 0; i < 9; i++) { const t = i / 9, x = lerp(a.x, b.x, t), y = lerp(a.y, b.y, t), z = lerp(a.z, b.z, t); if (I && I.contact(x, y, z, H)) c += i < 2 ? 20 : 5; if (this.x.guard.c.hull?.(x, y, z, H) > 0) c += i < 2 ? 20 : 4; } return c; }
  set(key, fov, rt, stiff, ride) { const { camera, G, O } = this.x, cut = G.cut || G.shot !== key; if (cut || !ride) { this.off ||= new V3(); this.ol ||= new V3(); } const base = ride || ZERO; e.sub(base); l.sub(base); if (cut) { this.off.copy(e); this.ol.copy(l); } else { const k = 1 - exp(-rt * stiff); this.off.lerp(e, k); this.ol.lerp(l, k); } camera.position.copy(this.off).add(base); const h = O.calm(camera.position.x, camera.position.z) + .8; if (camera.position.y < h) camera.position.y = h; up.set(0, 1, 0); camera.up.copy(up); camera.lookAt(p.copy(this.ol).add(base)); camera.fov = fov * (camera.aspect < 1 ? 1.2 : 1); G.shot = key; G.cut = false; return true; }
  /* fixed to a vessel, turning with half its roll so that nobody feels unwell */
  mount(v, eye, at, key, fov, rt) { const { camera, G } = this.x, cut = G.cut || G.shot !== key; this.local(v, ...eye, e); up.set(0, 1, 0).applyQuaternion(q).lerp(p.set(0, 1, 0), .5).normalize(); m4.lookAt(e, at, up); q.setFromRotationMatrix(m4); this.x.turnHead(q); camera.position.copy(e); camera.quaternion.slerp(q, cut ? 1 : 1 - exp(-rt * 7)); camera.fov = fov * (camera.aspect < 1 ? 1.2 : 1); G.shot = key; G.cut = false; return true; }

  run(n, rt, now = this.x.M.time) {
    const g = this.x.guard; if (!g?.vis) return false; if (n === 0) return this.along(rt, now); if (n === 1) return this.bow(rt, now); if (n === 2) return this.winch(rt); if (n === 3) return this.bridge(rt); return this.wide(rt);
  }
  along(rt, now) {
    const g = this.x.guard, i = this.pick(now); if (i < 0) return false; const v = g.V[i], big = i === CUT, c = l.set(v.p[0], 0, v.p[2]), R = (big ? 27 : 11.5) * max(1, .95 / this.x.camera.aspect), key = 'ra' + i; c.y = max(v.p[1] + (big ? 3 : 1.2), .5);
    if (this.key !== key || this.x.G.cut) { this.key = key; let b = 0, s0 = 1e9; const s = this.away(v), near = this.x.M.sunk < 0 && g.shipGap(v.p[0], v.p[2]) < 9, n0 = near ? atan2(s[1], s[0]) : atan2(v.m[6], v.m[0]) + 1.0; for (let k = 0; k < 10; k++) { const a = n0 + (k & 1 ? 1 : -1) * (k + 1 >> 1) * .5 + (near ? .5 : 0); e.set(c.x + cos(a) * R, c.y + 2.2, c.z + sin(a) * R); const f = this.clear(e, c) + k * .6; if (f < s0) { s0 = f; b = a; } } this.a = b; } const a = this.a + sin(this.x.G.real * .13) * .28, climb = v.board > .9 && this.x.M.sunk < 0; if (climb) c.y += 1.3; e.set(c.x + cos(a) * R, c.y + (big ? 5 : 2) + (climb ? .8 : 0), c.z + sin(a) * R); return this.set(key, big ? 44 : 46, rt, 3, up.set(v.p[0], 0, v.p[2]).clone());
  }
  away(v) { const g = this.x.guard; if (!g.segs.length) return [1, 0]; const s = g.segs[0], u = clamp(((v.p[0] - s[0]) * (s[2] - s[0]) + (v.p[2] - s[1]) * (s[3] - s[1])) / ((s[2] - s[0]) ** 2 + (s[3] - s[1]) ** 2 + 1e-6)), x = v.p[0] - lerp(s[0], s[2], u), z = v.p[2] - lerp(s[1], s[3], u), d = hypot(x, z) || 1; return [x / d, z / d]; }
  bow(rt, now) { const i = this.pick(now, true); if (i < 0) return false; const v = this.x.guard.V[i]; if (v.m[4] < .3) return this.along(rt, now); this.local(v, 14, .2, 0, l); l.y = lerp(l.y, .8, .6); return this.mount(v, [-.1, 3.05, 0], l, 'rb' + i, 66, rt); }
  winch(rt) { const g = this.x.guard, h = g.V[HELI], k = g.V[HOOK]; if (!h.on) return false; const d = h.p[1] - k.p[1]; if (d < 6.5) { /* nothing below: look at the scene */ const m = g.mid(); l.set(m[0], 0, m[1]); if (hypot(m[0] - h.p[0], m[1] - h.p[2]) < 12) l.set(k.p[0], k.p[1] - 3, k.p[2]); } else l.set(k.p[0], k.p[1], k.p[2]); return this.mount(h, [WINCH[0] + .95, WINCH[1] - .15, WINCH[2] + 1.0], l, 'rw', 58, rt); }
  bridge(rt) { const g = this.x.guard, v = g.V[CUT]; if (!v.on) return false; const j = g.J?.[0], m = g.mid(); if (j?.on > .3) l.set(j.x, j.y, j.z); else l.set(m[0], 2, m[1]); const s = (l.x - v.p[0]) * v.m[2] + (l.z - v.p[2]) * v.m[8] < 0 ? -1 : 1; this.bs = abs(s) && this.x.G.shot === 'rc' && !this.x.G.cut ? this.bs || s : s; return this.mount(v, [6.9, 6.35, this.bs * 3.05], l, 'rc', 56, rt); }
  wide(rt) { const { guard: g, M, G, camera } = this.x, m = g.mid(); let x = m[0] * 2, z = m[1] * 2, n = 2; for (let i = 0; i <= CUT; i++) { const v = g.V[i]; if (v.on && hypot(v.p[0] - m[0], v.p[2] - m[1]) < 70) { x += v.p[0]; z += v.p[2]; n++; } } l.set(x / n, M.sunk >= 0 ? 1 : 5, z / n); const R = (M.sunk >= 0 ? 31 : 62) * max(1, .8 / camera.aspect); if (this.key !== 'wide' || G.cut) { this.key = 'wide'; let b = 0, s0 = 1e9; const c = g.V[CUT], a0 = c.on ? atan2(c.p[2] - l.z, c.p[0] - l.x) + .7 : 0; for (let k = 0; k < 10; k++) { const a = a0 + k * .628; e.set(l.x + cos(a) * R, 14, l.z + sin(a) * R); const f = this.clear(e, l) + k * .5; if (f < s0) { s0 = f; b = a; } } this.a = b; this.w0 = G.real; } const a = this.a + (G.real - this.w0) * .025; e.set(l.x + cos(a) * R, (M.sunk >= 0 ? 8.5 : 13) + 3 * sin(G.real * .07), l.z + sin(a) * R); return this.set('rx', 46, rt, 1.6); }

  direct(rt, now, force) {
    const { guard: g, G } = this.x; if (!g?.vis || !(force || g.scene(now))) return false; const s = g.scene(now), r = G.real; if (!force && !(G.shot?.[0] === 'r')) { /* now and then, when it is worth it */ if (!s || ['flee', 'out'].includes(s.k) || r < (this.nextT || 0)) return false; }
    if (r > this.kT || !this.kind) { if (!force && this.kind && r > this.kT) { this.kind = ''; this.nextT = r + 11; return false; } this.kT = r + 8; this.turn = (this.turn || 0) + 1; const k = s?.k; this.kind = k === 'lift' ? this.turn % 2 ? 'winch' : 'wide' : k === 'jet' || g.J?.[0]?.on > .5 && this.turn % 2 ? 'bridge' : ['along', 'wide', 'along', 'winch', 'bow', 'bridge'][this.turn % 6]; if (this.kind === 'winch' && !(g.V[HELI].on && g.V[HELI].p[1] - g.V[HOOK].p[1] > 7)) this.kind = 'along'; if (this.x.last !== this.kind) G.cut = true; this.x.last = this.kind; }
    return this.kind === 'winch' ? this.winch(rt) : this.kind === 'wide' ? this.wide(rt) : this.kind === 'bridge' ? this.bridge(rt) || this.wide(rt) : this.kind === 'bow' ? this.bow(rt, now) || this.wide(rt) : this.along(rt, now) || this.wide(rt);
  }
}
