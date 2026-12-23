// Touch damage: put a finger on the hull and something happens to exactly that sheet. Picking is a ray against the
// deformed triangles, so it finds torn-off pieces and the second aircraft as well. What a tool does is queued and carried
// out inside the next physics step (shell.hand), as impulses on nodes and as cuts through the mesh; nothing is faked.
import * as THREE from 'three';
import { TUNE } from './tune.js';
export const TOOLS = [
  { id: 'poke', name: 'Poke', hint: 'Tap for a dent. Keep pressing for a bigger one.' }, { id: 'pull', name: 'Pull', hint: 'Grab the metal and drag. It stretches, bends, then lets go.' },
  { id: 'cut', name: 'Cut', hint: 'Draw a line across the hull. It opens where you drew it.' }, { id: 'hole', name: 'Hole', hint: 'Tap to punch out a panel.' },
  { id: 'hammer', name: 'Hammer', hint: 'One tap, wide area, no finesse.' }, { id: 'rivet', name: 'Rivets', hint: 'Rub along a seam to pop its rivets.' }, { id: 'burn', name: 'Burn', hint: 'Hold to char and soften the metal until it gives.' }];
const V3 = THREE.Vector3, FRAME = 2, EDGE = 0, WEB = new Set([5, 6, 7]), KIND = ['Fuselage', 'Wing', 'Tail', 'Engine cowling', 'Engine pylon', 'Cabin floor', 'Bulkhead', 'Spar', 'Control surface'];
const R = Math.random, rr = (a, b) => a + (b - a) * R(), clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export class Touch {
  constructor({ canvas, camera, getState }) {
    this.canvas = canvas; this.camera = camera; this.state = getState; this._on = false; this.tool = 'pull'; this.size = 1; this.power = 1; this.fingers = new Map(); this.mine = null; this.q = []; this.hot = null; this.holds = []; this.ray = new THREE.Raycaster(); this.a = new V3(); this.b = new V3(); this.used = 0;
    const o = { capture: true, passive: false }; addEventListener('pointerdown', e => this.down(e), o); addEventListener('pointermove', e => this.move(e), o); for (const k of ['pointerup', 'pointercancel']) addEventListener(k, e => this.up(e), o);
    const s = this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('aria-hidden', 'true'); s.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible;display:none'; s.innerHTML = '<path fill="rgba(247,195,205,.22)" stroke="#f7c3cd" stroke-width="1.5" stroke-linejoin="round"/><path fill="none" stroke="#0b1a1d" stroke-opacity=".55" stroke-width="7" stroke-linecap="round"/><path fill="none" stroke="#f7c3cd" stroke-width="3.5" stroke-linecap="round"/><text fill="#fff" stroke="#0b1a1d" stroke-opacity=".7" stroke-width="3" paint-order="stroke" font-family="Archivo,sans-serif" font-size="14" font-weight="700"></text>'; canvas.after(s);
  }
  get on() { return this._on; }
  set on(v) { this._on = !!v; this.svg.style.display = v ? '' : 'none'; if (!v) { this.drop(); this.hot = null; } }
  get busy() { return !!this.mine || this.holds.length > 0; }
  // ---- fingers. The first one on the hull works; anywhere else, or as soon as a second lands, the camera gets them all.
  down(e) {
    if (e.target !== this.canvas || e.tlSkip) return; const F = this.fingers; F.set(e.pointerId, e); if (!this._on || e.button) return; const st = this.state(); if (st.blocked) return;
    if (F.size > 1) { if (this.mine) { const first = this.mine.e; this.drop(true); const c = new PointerEvent('pointerdown', { pointerId: first.pointerId, pointerType: first.pointerType, isPrimary: true, clientX: this.px ?? first.clientX, clientY: this.py ?? first.clientY, button: 0, buttons: 1, bubbles: false }); c.tlSkip = true; try { this.canvas.dispatchEvent(c); } catch { } } return; }
    const h = this.pick(e.clientX, e.clientY, (e.pointerType === 'mouse' ? 12 : 30) * (this.tool === 'cut' ? 2.5 : 1)); if (!h) return; e.stopPropagation(); e.preventDefault(); this.px = e.clientX; this.py = e.clientY; this.mine = { e, h, tool: this.tool, t: 0, path: [], moved: 0 }; try { this.canvas.setPointerCapture(e.pointerId); } catch { } this.begin(h);
  }
  move(e) {
    if (this.fingers.has(e.pointerId)) this.fingers.set(e.pointerId, e); const m = this.mine; if (!m) { if (this._on && e.pointerType === 'mouse' && e.target === this.canvas && !e.buttons) { this.px = e.clientX; this.py = e.clientY; this.hovering = true; } else this.hovering = false; return; }
    if (e.pointerId !== m.e.pointerId) return; e.stopPropagation(); m.moved += Math.hypot(e.clientX - this.px, e.clientY - this.py); this.px = e.clientX; this.py = e.clientY; m.fresh = true;
  }
  up(e) { this.fingers.delete(e.pointerId); if (this.mine && this.mine.e.pointerId === e.pointerId) { e.stopPropagation(); this.drop(e.type === 'pointercancel'); } }
  drop(cancel) { const m = this.mine; this.mine = null; if (m && m.grab) { if (cancel || !this.state().paused) this.holds = this.holds.filter(g => g !== m.grab); else m.grab.left = .5; } if (cancel) this.q = this.q.filter(o => !o.fresh); this.hovering = false; } // a pull let go while time stands still is carried out when time resumes
  // ---- picking
  shells() { const s = this.state(), L = [{ S: s.S, F: s.F, J: s.J, craft: s.craft }]; if (s.other) L.push({ S: s.other.S, F: s.other, J: s.other.J, craft: s.other.craft, other: s.other }); return L; }
  aim(x, y) { const r = this.canvas.getBoundingClientRect(); this.a.set((x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2, 0); this.camera.updateMatrixWorld(); this.ray.setFromCamera(this.a, this.camera); return this.ray.ray; }
  // nearest sheet under a screen point, or the nearest corner within `slack` pixels; `past` looks for the next sheet behind a depth
  pick(x, y, slack = 0, past = 0, only = null) {
    const ry = this.aim(x, y), ox = ry.origin.x, oy = ry.origin.y, oz = ry.origin.z, dx = ry.direction.x, dy = ry.direction.y, dz = ry.direction.z; let best = null, bd = 1e9;
    for (const A of this.shells()) { const { S } = A; if (only && S !== only) continue; const { p, t } = S; for (let i = 0, k = 0; i < S.nt; i++, k += 3) {
      const a = t[k] * 3, b = t[k + 1] * 3, c = t[k + 2] * 3, ax = p[a] - ox, ay = p[a + 1] - oy, az = p[a + 2] - oz, near = ax * dx + ay * dy + az * dz; if (near < -3 || near > bd + 4) continue; const e1x = p[b] - p[a], e1y = p[b + 1] - p[a + 1], e1z = p[b + 2] - p[a + 2], e2x = p[c] - p[a], e2y = p[c + 1] - p[a + 1], e2z = p[c + 2] - p[a + 2];
      const hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x, det = e1x * hx + e1y * hy + e1z * hz; if (det > -1e-9 && det < 1e-9) continue; const f = -1 / det, u = f * (ax * hx + ay * hy + az * hz); if (u < 0 || u > 1) continue; const sx = -ax, sy = -ay, sz = -az, qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (dx * qx + dy * qy + dz * qz) / det; if (v < 0 || u + v > 1) continue; const d = (e2x * qx + e2y * qy + e2z * qz) / det;
      if (d > past + .02 && d < bd && d > .05) { bd = d; best = { A, S, tri: i, n: [t[k], t[k + 1], t[k + 2]], w: [1 - u - v, u, v], d }; } } }
    if (!best && slack && !past) { const m = this.camera.projectionMatrix.elements, H = this.canvas.clientHeight / 2, px = slack; let bs = 1e9; for (const A of this.shells()) { const { S } = A, { p } = S; if (only && S !== only) continue; for (let i = 0; i < S.nn; i++) { const x = p[i * 3] - ox, y = p[i * 3 + 1] - oy, z = p[i * 3 + 2] - oz, d = x * dx + y * dy + z * dz; if (d < .1) continue; const off = Math.sqrt(Math.max(0, x * x + y * y + z * z - d * d)) / d * m[5] * H; if (off < px && off + d * .05 < bs && S.adjT[i].length) { bs = off + d * .05; const tri = this.triOf(S, i); if (tri >= 0) best = { A, S, tri, n: [i, i, i], w: [1, 0, 0], d, edge: true }; } } } }
    if (best) { best.dir = [dx, dy, dz]; best.x = x; best.y = y; } return best;
  }
  triOf(S, n) { let q = -1; for (const i of S.adjT[n]) { q = i; if (S.kind[i] !== 7) break; } return q; }
  at(h, P = h.S.p) { return [0, 1, 2].map(k => P[h.n[0] * 3 + k] * h.w[0] + P[h.n[1] * 3 + k] * h.w[1] + P[h.n[2] * 3 + k] * h.w[2]); }
  name(h) { const { J, craft } = h.A, s = new Set(h.n.map(n => h.S.src[n])); const L = h.A.J.touchParts ||= craft.parts(J).map(q => [q[0], new Set(q[1])]).sort((a, b) => a[1].size - b[1].size); for (const [n, set] of L) for (const i of s) if (set.has(i)) return n; return KIND[h.S.kind[h.tri]] || 'Hull'; }
  // ---- what a tool starts
  begin(h) {
    const st = this.state(), m = this.mine, S = h.S; if (h.A.other && !h.A.other.live) h.A.other.live = true; // it stops flying on rails the moment somebody leans on it
    const cell = S.gap * 1.75; m.cell = cell; m.S = S; this.used++; st.begin?.(h, this.name(h), m.tool); this.wake(h.A);
    if (m.tool === 'pull') { const g = m.grab = this.hold(h, cell); this.holds.push(g); }
    else if (m.tool === 'poke' || m.tool === 'hammer') this.add(S, { kind: m.tool, h, r: cell * (m.tool === 'poke' ? 1.25 : 3.2) * this.size, v: m.tool === 'poke' ? 26 : 34 });
    else if (m.tool === 'hole') this.add(S, { kind: 'hole', h, r: cell * .95 * this.size }); else if (m.tool === 'rivet') this.add(S, { kind: 'rivet', h, r: cell * 1.5 * this.size });
    else if (m.tool === 'cut') { m.cut = { S, front: null, back: null, open: new Set() }; this.add(S, { kind: 'cut', h, c: m.cut, dir: h.dir, to: this.at(h) }); this.behind(h, m); }
  }
  wake(A) { const S = A.S; S.slowAt = S.time; if (!S.hand) { S.hand = H => this.work(S, H); const F = A.F; if (F && F.settle && !A.other) { const old = F.settle; F.settle = dt => { if (this.quiet > S.time) return; old.call(F, dt); }; } } this.quiet = S.time + .5; this.state().wake?.(); }
  add(S, o) { o.S = S; o.fresh = true; this.q.push(o); if (this.q.length > 400) this.q.shift(); }
  behind(h, m) { if (h.edge) { this.add(h.S, { kind: 'cut', h, c: m.cut, dir: h.dir, back: true }); return; } const deep = h.A.craft.len * .036, b = this.pick(h.x, h.y, 0, h.d + .03, h.S); if (b && b.d - h.d < deep) this.add(h.S, { kind: 'cut', h: b, c: m.cut, dir: h.dir, back: true, to: this.at(b) }); }
  hold(h, cell) { // a handful of metal: nodes near the finger that belong to the same piece
    const { S } = h, P = this.at(h), r = cell * 1.3 * this.size, u = S.pieces(), root = u[h.n[0]], N = []; let M = 0, all = 0; for (let i = 0; i < S.nn; i++) { if (u[i] !== root) continue; const m = 1 / S.w[i]; all += m; const o = i * 3, d = Math.hypot(S.p[o] - P[0], S.p[o + 1] - P[1], S.p[o + 2] - P[2]); if (d < r) { N.push([i, 1 - d / r * .7]); M += m; } }
    if (!N.length) { N.push([h.n[0], 1]); M = 1 / S.w[h.n[0]]; } this.camera.getWorldDirection(this.b); const c = this.camera.position; return { S, A: h.A, h, N, M, all, root, rest: null, cnt: S.tears, depth: (P[0] - c.x) * this.b.x + (P[1] - c.y) * this.b.y + (P[2] - c.z) * this.b.z, x: h.x, y: h.y, to: P.slice(), rel: P.slice(), force: 0, tight: 0 };
  }
  // ---- inside the physics step
  work(S, H) {
    if (this.q.length) { const L = this.q; this.q = []; for (const o of L) { if (o.S !== S) { this.q.push(o); continue; } o.fresh = false; this[o.kind](S, o); } }
    for (const g of this.holds) if (g.S === S) this.drag(S, g, H);
    const L = this.press; if (L) for (let i = L.length - 1; i >= 0; i--) { const o = L[i]; if (o.S !== S) continue; this.lean(S, o, H); if ((o.t -= H) <= 0) L.splice(i, 1); }
  }
  drag(S, g, H) {
    if (g.left !== undefined && (g.left -= H) <= 0) { g.dead = true; return; } if (S.tick % 24 === 0 && S.tears !== g.cnt || !g.rest) { g.cnt = S.tears; const u = S.pieces(), c = new Map(); for (const [n] of g.N) c.set(u[n], (c.get(u[n]) || 0) + 1); const root = [...c].sort((a, b) => b[1] - a[1])[0][0]; g.N = g.N.filter(q => u[q[0]] === root); const set = new Set(g.N.map(q => q[0])); g.rest = []; g.all = 0; g.M = 0; for (let i = 0; i < S.nn; i++) if (u[i] === root) { const m = 1 / S.w[i]; g.all += m; if (set.has(i)) g.M += m; else g.rest.push(i); } }
    const { p, v, w } = S, V = g.vel || [0, 0, 0]; for (let k = 0; k < 3; k++) g.to[k] += V[k] * H; let cx = 0, cy = 0, cz = 0, vx = 0, vy = 0, vz = 0, W = 0; for (const [n, q] of g.N) { const o = n * 3; W += q; cx += p[o] * q; cy += p[o + 1] * q; cz += p[o + 2] * q; vx += v[o] * q; vy += v[o + 1] * q; vz += v[o + 2] * q; } cx /= W; cy /= W; cz /= W; g.c = [cx, cy, cz]; vx /= W; vy /= W; vz /= W;
    const dx = g.to[0] - cx, dy = g.to[1] - cy, dz = g.to[2] - cz, d = Math.hypot(dx, dy, dz) + 1e-6, big = g.A.craft.len / 15, k = g.quick || 1, sp = Math.min(d * 7 * k, 15 * k), lim = this.might(S, big) * Math.min(1, .1 + d / (5 * big)) * (g.ramp = Math.min(1, (g.ramp ?? .15) + H * k * 1.3)); // the further you pull, the harder it pulls
    let ax = (V[0] + dx / d * sp - vx), ay = (V[1] + dy / d * sp - vy), az = (V[2] + dz / d * sp - vz), a = Math.hypot(ax, ay, az) + 1e-9; const eff = g.M + Math.min(g.all - g.M, g.M * 6), want = a * eff * Math.min(1, 60 * H * k) / H, f = Math.min(want, lim, eff * 900 * k), j = f * H / a; ax *= j; ay *= j; az *= j; g.force += (f - g.force) * .02; g.tight = d;
    for (const [n, q] of g.N) { const o = n * 3, u = q / W * w[n]; v[o] += ax * u; v[o + 1] += ay * u; v[o + 2] += az * u; S.slp[n] = 0; }
    if (g.rest.length > 60) { const m = g.all - g.M, back = .92 * Math.min(1, m / (g.M * 8)) / m; for (const n of g.rest) { const o = n * 3; v[o] -= ax * back; v[o + 1] -= ay * back; v[o + 2] -= az * back; } } // the other hand holds on to the rest of the aircraft
    this.quiet = S.time + .5;
  }
  mid(g) { const c = [0, 0, 0]; let W = 0; for (const [n, q] of g.N) { W += q; for (let k = 0; k < 3; k++) c[k] += g.S.p[n * 3 + k] * q; } return c.map(x => x / W); }
  might(S, big) { return 1.5e6 * big ** 1.35 * this.power * Math.max(.35, TUNE.hull) ** .8 / TUNE.weight; }
  around(S, P, r) { const L = [], { p } = S; for (let i = 0; i < S.nn; i++) { const o = i * 3, x = p[o] - P[0], y = p[o + 1] - P[1], z = p[o + 2] - P[2], d = x * x + y * y + z * z; if (d < r * r) L.push([i, 1 - Math.sqrt(d) / r]); } return L; }
  poke(S, o) { (this.press ||= []).push({ S, h: o.h, r: o.r, v: o.v, dir: o.h.dir, t: .05 }); this.spit(S, this.at(o.h), 5); }
  hammer(S, o) { (this.press ||= []).push({ S, h: o.h, r: o.r, v: o.v, dir: o.h.dir, t: .06 }); this.spit(S, this.at(o.h), 16); }
  lean(S, o, H) { const P = this.at(o.h), V = this.at(o.h, S.v), { v, w, dmg } = S, L = o.L ||= this.around(S, P, o.r).map(q => [q[0], q[1] * q[1] * (3 - 2 * q[1])]), k = Math.min(1, 260 * H), W = o.V0 ||= V; for (const [n, q] of L) { const e = n * 3; for (let j = 0; j < 3; j++) { const want = W[j] + o.dir[j] * o.v * q, d = (want - v[e + j]) * k * q; v[e + j] += d; } S.slp[n] = 0; dmg[n] += H * 4 * q; } this.quiet = S.time + .3; }
  hole(S, o) { const P = this.at(o.h); if (this.punch(S, P, o.r, o.h, o.h.dir)) this.spit(S, P, 22); }
  punch(S, P, r, h, dir) { // cut round a patch of sheets and knock it in
    const { t, p } = S, inn = new Set(), far = i => { let x = 0, y = 0, z = 0; for (let e = 0; e < 3; e++) { const o = t[i * 3 + e] * 3; x += p[o] / 3; y += p[o + 1] / 3; z += p[o + 2] / 3; } return Math.hypot(x - P[0], y - P[1], z - P[2]); }, todo = [h.tri]; inn.add(h.tri); while (todo.length) { const i = todo.pop(); for (let e = 0; e < 3; e++) for (const q of S.adjT[t[i * 3 + e]]) if (!inn.has(q) && !WEB.has(S.kind[q]) && far(q) < r) { inn.add(q); todo.push(q); } }
    const N = new Set(); for (const i of inn) for (let e = 0; e < 3; e++) N.add(t[i * 3 + e]); let cut = 0; for (const n of N) { const side = S.adjT[n].map(i => inn.has(i)), some = side.some(Boolean); if (some && side.some(q => !q)) { if (S.divide(n, side)) cut++; } else for (const b of S.adjB[n]) if (S.bt[b] !== EDGE) S.on[b] = 0; }
    const M = new Set(); for (const i of inn) for (let e = 0; e < 3; e++) M.add(t[i * 3 + e]); for (const n of M) { for (const b of S.adjB[n]) if (S.bt[b] !== EDGE && !(M.has(S.ba[b]) && M.has(S.bb[b]))) S.on[b] = 0; for (let k = 0; k < 3; k++) S.v[n * 3 + k] += dir[k] * 13 + rr(-3, 3); S.dmg[n] += .4; S.slp[n] = 0; } return cut;
  }
  rivet(S, o) { let n = 0; for (const [i] of this.around(S, this.at(o.h), o.r)) for (const b of S.adjB[i]) if (S.on[b] && S.riv[b] > 0) { const k = S.riv[b]; S.riv[b] = 0; S.popped += k; for (let j = 0; j < k; j++) S.pop(b); S.fail.push(b); if (++n > 24) return; } }
  burn(S, o) { const u = 1 - Math.min(.5, o.dt * 1.5); for (const [i, q] of this.around(S, this.at(o.h), o.r)) { S.soot[i] = Math.min(1, S.soot[i] + o.dt * 1.4 * q); S.dmg[i] = Math.min(4, S.dmg[i] + o.dt * .35 * q); for (const b of S.adjB[i]) { S.fy[b] *= u; if (S.fb[b] < 1e11) S.fb[b] *= u; } } if (o.through) this.punch(S, this.at(o.h), o.r * .7, o.h, o.h.dir); }
  // walk from corner to corner along the stroke; the sheets on the two sides of the walk come apart behind it
  cut(S, o) {
    const c = o.c, key = o.back ? 'back' : 'front', { p } = S, here = this.at(o.h), d = (n, P) => Math.hypot(p[n * 3] - P[0], p[n * 3 + 1] - P[1], p[n * 3 + 2] - P[2]); let u = c[key], first = u === null; const near = o.h.n[o.h.w.indexOf(Math.max(...o.h.w))]; if (first && o.back) { if (o.h.edge) { c.back = near; return; } if (c.start !== undefined && d(c.start, here) < S.gap * 7) { u = c.back = c.start; first = false; } }
    if (first || d(u, here) > S.gap * 12) { c[key] = near; if (!o.back) c.start = near; return; }
    for (let k = 0; k < 14; k++) { let m = u, best = d(u, here); const A = new Set(); for (const i of S.adjT[u]) if (!WEB.has(S.kind[i])) for (let e = 0; e < 3; e++) A.add(S.t[i * 3 + e]); for (const q of A) if (q !== u) { const e = d(q, here); if (e < best - .01) { best = e; m = q; } } if (m === u) break; const a = S.src[u], b = S.src[m]; c.open.add(a < b ? a + '|' + b : b + '|' + a); this.saw(S, u, m, o.dir); this.part(S, u, c, o); this.part(S, m, c, o); this.spit(S, [p[m * 3], p[m * 3 + 1], p[m * 3 + 2]], 4); u = m; } c[key] = u;
  }
  part(S, u, c) { // split a corner along every opened edge that meets there
    const { t, p } = S; for (let go = 0; go < 4; go++) { const T = S.adjT[u], g = T.map((_, i) => i), root = i => { while (g[i] !== i) i = g[i]; return i; }, O = T.map(i => [0, 1, 2].map(e => t[i * 3 + e]).filter(n => n !== u)), skin = T.map(i => !WEB.has(S.kind[i])), shut = n => { const a = S.src[u], b = S.src[n]; return !c.open.has(a < b ? a + '|' + b : b + '|' + a); };
      for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) if (skin[i] && skin[j]) for (const n of O[i]) if (O[j].includes(n) && shut(n)) g[root(i)] = root(j); const mid = i => [0, 1, 2].map(k => (p[O[i][0] * 3 + k] + p[O[i][1] * 3 + k]) / 2), G = new Map(); T.forEach((_, i) => { if (!skin[i]) return; const r = root(i), m = mid(i), q = G.get(r) || [0, 0, 0, 0]; for (let k = 0; k < 3; k++) q[k] += m[k]; q[3]++; G.set(r, q); }); if (G.size < 2) return; const one = [...G.keys()][0], C = [...G].map(([r, q]) => [r === one, q[0] / q[3], q[1] / q[3], q[2] / q[3]]);
      const side = T.map((_, i) => { if (skin[i]) return root(i) === one; const m = mid(i); let b = 1e9, s = false; for (const q of C) { const e = Math.hypot(m[0] - q[1], m[1] - q[2], m[2] - q[3]); if (e < b) { b = e; s = q[0]; } } return s; }); if (!S.divide(u, side)) return; }
  }
  saw(S, a, b, dir) { // frames and stringers that cross the new edge, seen along the blade
    const { p } = S, A = [p[a * 3], p[a * 3 + 1], p[a * 3 + 2]], E = [0, 1, 2].map(k => p[b * 3 + k] - A[k]), n = [E[1] * dir[2] - E[2] * dir[1], E[2] * dir[0] - E[0] * dir[2], E[0] * dir[1] - E[1] * dir[0]], l = Math.hypot(...n) || 1, ee = E[0] ** 2 + E[1] ** 2 + E[2] ** 2 || 1, r = Math.sqrt(ee), seen = new Set(), f = i => ((p[i * 3] - A[0]) * n[0] + (p[i * 3 + 1] - A[1]) * n[1] + (p[i * 3 + 2] - A[2]) * n[2]) / l;
    for (const [i] of this.around(S, A, r * 3.2)) for (const q of S.adjB[i]) { if (seen.has(q) || !S.on[q] || S.bt[q] === EDGE || S.ctl[q]) continue; seen.add(q); const x = S.ba[q], y = S.bb[q], fx = f(x), fy = f(y); if (fx * fy > 0 || Math.abs(fx - fy) < .02) continue; const u = fx / (fx - fy), X = [0, 1, 2].map(k => p[x * 3 + k] + (p[y * 3 + k] - p[x * 3 + k]) * u - A[k]), s = (X[0] * E[0] + X[1] * E[1] + X[2] * E[2]) / ee, z = X[0] * dir[0] + X[1] * dir[1] + X[2] * dir[2]; if (s > -.35 && s < 1.35 && Math.abs(z) < r * 1.6) S.on[q] = 0; }
  }
  spit(S, P, n) { const s = this.state(); const V = s.F ? s.F.vel : [0, 0, 0]; s.sparks?.burst(P[0], P[1], P[2], V[0] * .92, V[1] + 1, V[2] * .92, n, 5); }
  // ---- once a frame, after the camera has moved. dt: simulated seconds just played
  frame(dt = 0) {
    if (!this._on) return; const st = this.state(), m = this.mine; if (st.blocked) { this.drop(true); this.draw(null); return; } this.holds = this.holds.filter(g => !g.dead);
    const slow = clamp(1 / Math.max(st.speed || 1, .01), 1, 40) ** .55; for (const g of this.holds) { if (m && m.grab === g) { g.x = this.px; g.y = this.py; } const ry = this.aim(g.x, g.y), d = ry.direction, f = this.camera.getWorldDirection(this.b), k = g.depth / Math.max(.2, d.dot(f)); g.to[0] = ry.origin.x + d.x * k; g.to[1] = ry.origin.y + d.y * k; g.to[2] = ry.origin.z + d.z * k; g.vel = st.ride || [0, 0, 0]; g.quick = slow; this.wake(g.A); if (g.tight > .8 && R() < Math.min(.5, g.force / 2e6)) this.spit(g.S, this.mid(g), 3); }
    if (m) { m.t += dt; if (m.tool !== 'pull') { if (m.fresh || m.tool === 'burn') { m.fresh = false; const h = this.pick(this.px, this.py, m.tool === 'cut' ? 34 : 0, 0, m.S); if (h) { m.h = h; if (m.tool === 'cut') { this.add(m.S, { kind: 'cut', h, c: m.cut, dir: h.dir }); this.behind(h, m); this.wake(h.A); } else if (m.tool === 'rivet') { this.add(m.S, { kind: 'rivet', h, r: m.cell * 1.3 * this.size }); this.wake(h.A); } else if (m.tool === 'burn' && dt) { m.heat = (m.heat || 0) + Math.min(.1, dt * slow); const through = m.heat > 1.6; if (through) m.heat = .6; this.add(m.S, { kind: 'burn', h, r: m.cell * 1.4 * this.size, dt: Math.min(.1, dt * slow), through }); this.wake(h.A); st.flame?.(this.at(h), this.at(h, m.S.v), dt); } } }
      if (m.tool === 'poke' && dt && m.t > .18) { m.t = .1; m.press = (m.press || 0) + 1; this.add(m.S, { kind: 'poke', h: m.h, r: m.cell * Math.min(2.6, 1.25 + m.press * .12) * this.size, v: 26 + m.press * 2 }); this.wake(m.h.A); } } }
    else if (this.hovering) this.hot = this.pick(this.px, this.py, 12); else this.hot = null;
    this.draw(m ? m.h : this.hot, st);
  }
  xy(P) { this.a.set(P[0], P[1], P[2]).project(this.camera); if (this.a.z > 1) return null; return [(this.a.x + 1) / 2 * this.canvas.clientWidth, (1 - this.a.y) / 2 * this.canvas.clientHeight]; }
  draw(h, st) {
    const [a, b, c, t] = this.svg.children, g = this.holds[this.holds.length - 1]; let A = '', L = '', T = ''; if (g) h = g.h;
    if (h) { const S = h.S, tris = new Set(); if (S.adjT[h.n[0]]) { const cell = S.gap * 1.75, P = this.at(h), r = cell * ({ hammer: 2.4, hole: .95, poke: 1, burn: 1.1 }[this.tool] || .8) * this.size; tris.add(h.tri); if (!g) for (let i = 0; i < S.nt; i++) { if (WEB.has(S.kind[i])) continue; let x = 0, y = 0, z = 0; for (let e = 0; e < 3; e++) { const o = S.t[i * 3 + e] * 3; x += S.p[o]; y += S.p[o + 1]; z += S.p[o + 2]; } if (Math.hypot(x / 3 - P[0], y / 3 - P[1], z / 3 - P[2]) < r) tris.add(i); if (tris.size > 60) break; } } for (const i of tris) { const q = [0, 1, 2].map(e => { const o = S.t[i * 3 + e] * 3; return this.xy([S.p[o], S.p[o + 1], S.p[o + 2]]); }); if (q.every(Boolean)) A += 'M' + q.map(z => z[0].toFixed(1) + ' ' + z[1].toFixed(1)).join('L') + 'Z'; } T = this.name(h); }
    if (g) { const p = this.xy(g.N.length && g.S.nn ? this.mid(g) : this.at(g.h)); if (p) { const q = g === this.mine?.grab ? [this.px, this.py] : [g.x, g.y], u = Math.min(1, g.force / this.might(g.S, g.A.craft.len / 15)); L = `M${p[0].toFixed(1)} ${p[1].toFixed(1)}L${q[0].toFixed(1)} ${q[1].toFixed(1)}`; c.setAttribute('stroke', `rgb(${247 - 30 * u | 0},${195 - 153 * u | 0},${205 - 173 * u | 0})`); T = st?.paused ? T + ', when time resumes' : g.force > 2e3 ? `${T}, ${(g.force / 9810).toFixed(g.force > 98100 ? 0 : 1)} t` : T; } }
    else if (this.q.length && st?.paused) T += ', when time resumes';
    a.setAttribute('d', A); b.setAttribute('d', L); c.setAttribute('d', L); t.textContent = T; if (T && this.px !== undefined) { const w = this.canvas.clientWidth, right = this.px > w - 190; t.setAttribute('text-anchor', right ? 'end' : 'start'); t.setAttribute('x', this.px + (right ? -18 : 18)); t.setAttribute('y', Math.max(20, this.py - 22)); }
  }
  dispose() { this.svg.remove(); }
}
