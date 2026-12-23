// Recorder for the jet: node positions, the state of every tear, cargo and small debris are stored as they happened and
// played back; smoke, sparks and scorch marks are re-emitted from a log. Everything recorded is plain data, so a tape can be
// written to a file and played again later (tape-file.js).
//   tape.does(kind, fn)            what to do when an event of that kind comes round; tape.event(kind, ...numbers) records one
//   tape.track(name, { save, load, reset })   extra data by name: save() returns plain values and typed arrays, load(data) gets them back
//                                a track may also have enter(), pose(t, back) and exit(): state that is kept, shown and put back round a replay
//   tape.pin(t, text)              the viewer's own marks: rename(id, text), unpin(id), jump(id), step(+1 | -1)
// text that may come from a file or a keyboard and ends up on the page
export const label = (s, n = 60) => String(s ?? '').replace(/[<>&"'`\u0000-\u001f\u007f\u2028\u2029]/g, '').trim().slice(0, n);
const lerp = (a, b, t) => a + (b - a) * t, LIMIT = matchMedia('(pointer:coarse)').matches ? 170e6 : 230e6, PAST = 9;
export class Log { constructor(w) { this.w = w; this.n = 0; this.d = new Float32Array(w * 512); } push(...a) { const o = this.n * this.w; if (o + this.w > this.d.length) { const e = new Float32Array(this.d.length * 2); e.set(this.d); this.d = e; } this.d.set(a, o); this.n++; } t(i) { return this.d[i * this.w]; } row(i) { return this.d.subarray(i * this.w, (i + 1) * this.w); } after(t) { let a = 0, b = this.n; while (a < b) { const m = (a + b) >> 1; this.t(m) < t ? a = m + 1 : b = m; } return a; } }
// one airframe's node positions, damage, tears and loose cargo at time t
function record(K, S, cargo, t) {
  let b = 0; const n = S.nn; if (S.topo2) { K.topoDirty = true; S.topo2 = false; } if (K.topoDirty) { K.topos.push({ t: Uint16Array.from(S.t.subarray(0, S.nt * 3)), torn: S.torn.slice(0, S.nt) }); b += S.nt * 7; K.topoDirty = false; }
  const p = Float32Array.from(S.p.subarray(0, n * 3)), d = new Uint8Array(n * 2); for (let i = 0; i < n; i++) { d[i * 2] = Math.min(255, S.dmg[i] * 200); d[i * 2 + 1] = Math.min(255, S.soot[i] * 200); } let c = null; if (cargo.loose || cargo.awakeLimbs) { c = new Float32Array(cargo.items.length * 7); cargo.items.forEach((q, i) => { if (q.on) { c.set(q.p, i * 7); c.set(q.q, i * 7 + 3); } }); b += c.byteLength; }
  K.A.push({ n, p, d, c, k: K.topos.length - 1 }); K.T.push(t); return b + n * 14;
}
function replay(K, S, cargo, t) {
  const T = K.T; let a = 0, b = T.length - 1; while (b - a > 1) { const m = (a + b) >> 1; T[m] <= t ? a = m : b = m; } const h = T[b] - T[a], u = Math.min(1, Math.max(0, (t - T[a]) / h)), A = K.A[a], B = K.A[b], z = Math.max(0, a - 1), y = Math.min(T.length - 1, b + 1), Z = K.A[z], Y = K.A[y], ka = h / (T[b] - T[z] || h), kb = h / (T[y] - T[a] || h), u2 = u * u, u3 = u2 * u, h0 = 2 * u3 - 3 * u2 + 1, h1 = 1 - h0, g0 = u3 - 2 * u2 + u, g1 = u3 - u2, { p, par } = S;
    if (B.k !== K.k) { K.k = B.k; const q = K.topos[B.k]; S.t.set(q.t); S.torn.set(q.torn); S.topo = true; } S.nn = B.n; const { v } = S, ih = h > 0 ? 1 / h : 0;
    for (let i = 0; i < B.n; i++) { let s = i; while (s >= A.n) s = par[s]; let s2 = s; while (s2 >= Z.n) s2 = par[s2]; for (let j = 0; j < 3; j++) { const q = A.p[s * 3 + j], r = B.p[i * 3 + j], d = r - q; v[i * 3 + j] = d * ih; const L = Math.abs(d) + .05; let m = (r - Z.p[s2 * 3 + j]) * ka, w = (Y.p[i * 3 + j] - q) * kb; if (Math.abs(m - d) > L) m = d; if (Math.abs(w - d) > L) w = d; p[i * 3 + j] = q * h0 + r * h1 + m * g0 + w * g1; } S.dmg[i] = lerp(A.d[s * 2], B.d[i * 2], u) / 200; S.soot[i] = lerp(A.d[s * 2 + 1], B.d[i * 2 + 1], u) / 200; }
    cargo.items.forEach((c, i) => { c.on = c.t >= 0 && t >= c.t && !!B.c; if (!c.on) return; const o = i * 7, D = B.c, C = A.c && T[a] >= c.t ? A.c : D; for (let j = 0; j < 3; j++) c.p[j] = lerp(C[o + j], D[o + j], u); let l = 0, dot = 0; for (let j = 3; j < 7; j++) dot += C[o + j] * D[o + j]; const g = dot < 0 ? -1 : 1; for (let j = 0; j < 4; j++) l += (c.q[j] = lerp(C[o + 3 + j] * g, D[o + 3 + j], u)) ** 2; l = Math.sqrt(l) || 1; for (let j = 0; j < 4; j++) c.q[j] /= l; });
  }
const keep = (S, cargo) => { const n = S.nn; return { n, p: S.p.slice(0, n * 3), v: S.v.slice(0, n * 3), dmg: S.dmg.slice(0, n), soot: S.soot.slice(0, n), t: S.t.slice(), torn: S.torn.slice(), time: S.time, cargo: cargo.items.map(c => [c.p.slice(), c.q.slice(), c.on]) }; }, put = (S, cargo, L) => { S.nn = L.n; S.p.set(L.p); S.v.set(L.v); S.dmg.set(L.dmg); S.soot.set(L.soot); S.t.set(L.t); S.torn.set(L.torn); S.topo = true; S.time = L.time; cargo.items.forEach((c, i) => { [c.p, c.q, c.on] = L.cargo[i]; }); };
export class Tape {
  constructor(c) { this.c = c; this.tracks = new Map(); this.acts = {}; const live = () => !this.on; c.sparks.tap = (...a) => live() && this.sp.push(c.S().time, ...a); c.smoke.tap = o => live() && this.sm.push([c.S().time, { ...o }]); this.reset(); }
  reset() { this.on = false; this.A = []; this.T = []; this.ev = []; this.marks = []; this.sp = new Log(10); this.sm = []; this.st = new Log(16); this.fr = []; this.seen = new Uint8Array(this.c.bits.N); this.topos = []; this.hot = -1; this.pl = 0; this.last = -99; this.lastF = -9; this.bytes = 0; this.topoDirty = true; this.done = false; this.loaded = null; for (const k of this.tracks.values()) k.reset?.(); this.onMarks?.(); }
  get ready() { return this.T.length > 4; } get end() { return this.T.length ? this.T[this.T.length - 1] : 0; }
  mark(kind, text) { this.marks.push({ t: this.c.S().time, kind, text }); }
  does(kind, fn) { this.acts[kind] = fn; return this; }
  track(name, t) { this.tracks.set(name, t); return this; }
  event(kind, ...a) { this.ev.push([this.c.S().time, kind, ...a]); }
  act(e) { if (typeof e[1] === 'function') e[1](); else this.acts[e[1]]?.(...e.slice(2)); }
  // ---- marks set by the viewer
  get pins() { return this.marks.filter(m => m.kind === 'user').sort((a, b) => a.t - b.t); }
  pin(t = this.on ? this.t : this.c.S().time, text = '') { const m = { t: Math.min(Math.max(t, this.T[0] ?? 0), this.on ? this.end : Math.max(t, this.end)), kind: 'user', id: (this.pinN = (this.pinN || 0) + 1), text: label(text) || 'Mark ' + (this.pins.length + 1) }; this.marks.push(m); this.onMarks?.(); return m; }
  rename(id, text) { const m = this.marks.find(q => q.id === id && q.kind === 'user'); if (m) { m.text = label(text) || m.text; this.onMarks?.(); } return m; }
  unpin(id) { const n = this.marks.length; this.marks = this.marks.filter(q => !(q.kind === 'user' && q.id === id)); this.onMarks?.(); return this.marks.length < n; }
  jump(id) { const m = this.marks.find(q => q.id === id && q.kind === 'user'); if (m && this.on) this.want = m.t; return m; }
  step(dir) { const L = this.pins, t = this.want ?? this.t, m = dir > 0 ? L.find(q => q.t > t + .02) : L.findLast(q => q.t < t - .02); if (m && this.on) this.want = m.t; return m; } // next or previous mark of the viewer's own
  tick(force) {
    const S = this.c.S(), { cargo, bits } = this.c, t = S.time; if (this.bytes > LIMIT || (this.T.length && t <= this.end)) return; const n0 = Math.max(1, S.tick - this.last); if (n0 > 3 && (S.plastic - this.pl) / n0 > 6000) this.hot = t + .06; const gap = Math.min(S.tapeGap || 99, t < this.hot ? (this.c.other ? 8 : 5) : S.crashed && t < this.hot + 1.2 ? 15 : 50);
    if (!force && S.tick - this.last < (this.sparse ? Math.max(gap, 45) : gap)) return; /* a long way up, a long way to fall: fewer samples */ this.last = S.tick; this.pl = S.plastic;
    this.bytes += record(this, S, cargo, t); const I = this.c.other; if (I && (force || !I.T.length || (I.odd = !I.odd))) this.bytes += record(I, I.S, I.cargo, t);
    if (t - this.lastF > (t < this.hot ? .008 : .02) || force) { const on = bits.on, s = this.seen, L = []; for (const i of bits.live) L.push(i); for (const i of this.moving || []) if (on[i] === 2 && s[i] !== 2) { L.push(i); s[i] = 2; } this.moving = bits.live.slice(); if (L.length) { const id = Uint16Array.from(L), a = new Float32Array(L.length * 3), q = new Int8Array(L.length * 4); L.forEach((i, e) => { for (let j = 0; j < 3; j++) a[e * 3 + j] = bits.p[i * 3 + j]; for (let j = 0; j < 4; j++) q[e * 4 + j] = bits.q[i * 4 + j] * 127; }); this.fr.push({ t, id, a, q }); this.bytes += L.length * 18; } this.lastF = t; }
  }
  stats(...a) { const t = this.c.S().time; if (!this.st.n || t - this.st.t(this.st.n - 1) > .0016) this.st.push(t, ...a); }
  enter(start) {
    for (const k of this.tracks.values()) k.enter?.(!!this.loaded);
    const S = this.c.S(), { cargo, bits, sparks, smoke } = this.c; if (this.loaded) { this.on = true; this.live = null; bits.live = []; smoke.P = []; this.t = 1e9; this.at = new Int32Array(bits.N); this.want = start; this.hold = false; this.k = -1; this.zero = this.T[0]; const I = this.c.other; if (I) I.k = -1; return; } this.tick(true); this.on = true; const n = S.nn; this.live = { n, p: S.p.slice(0, n * 3), v: S.v.slice(0, n * 3), dmg: S.dmg.slice(0, n), soot: S.soot.slice(0, n), t: S.t.slice(), torn: S.torn.slice(), time: S.time, cargo: cargo.items.map(c => [c.p.slice(), c.q.slice(), c.on]), bp: bits.p.slice(), bq: bits.q.slice(), on: bits.on.slice(), cnt: bits.cnt.slice(), bl: bits.live, sm: smoke.P, sp: [sparks.p.slice(), sparks.v.slice(), sparks.l.slice()] }; bits.live = []; smoke.P = []; this.t = 1e9; this.at = new Int32Array(bits.N); this.want = start; this.hold = false; this.k = -1; this.zero = this.T[0]; const I = this.c.other; if (I) { I.kept = keep(I.S, I.cargo); I.k = -1; }
  }
  exit() { for (const k of this.tracks.values()) k.exit?.(!!this.loaded); if (this.loaded) { this.on = false; this.reset(); return; } const I = this.c.other; if (I) { I.show(true); put(I.S, I.cargo, I.kept); I.kept = null; } const S = this.c.S(), { cargo, bits, sparks, smoke } = this.c, L = this.live; this.discrete(1e9); S.nn = L.n; S.p.set(L.p); S.v.set(L.v); S.dmg.set(L.dmg); S.soot.set(L.soot); S.t.set(L.t); S.torn.set(L.torn); S.topo = true; S.time = L.time; cargo.items.forEach((c, i) => { [c.p, c.q, c.on] = L.cargo[i]; }); bits.p.set(L.bp); bits.q.set(L.bq); bits.on.set(L.on); bits.cnt = L.cnt; bits.live = L.bl; bits.sync(0, true); smoke.P = L.sm; sparks.p.set(L.sp[0]); sparks.v.set(L.sp[1]); sparks.l.set(L.sp[2]); sparks.step(0); this.live = null; this.on = false; }
  seek(t) {
    const S = this.c.S(), { sparks, smoke, bits } = this.c; t = Math.min(Math.max(t, this.zero), this.end); const back = t < this.t, far = back || t - this.t > .4, dt = far ? 0 : t - this.t; if (back) { this.iE = this.iF = 0; this.c.rewind(); bits.on.fill(0); this.at.fill(-1); } this.discrete(t);
    if (far) { sparks.clear(); smoke.clear(); this.iS = this.sp.after(t - 1.5); this.iM = 0; while (this.iM < this.sm.length && this.sm[this.iM][0] < t - PAST) this.iM++; for (let s = Math.max(this.zero, t - PAST); s < t - 1e-6;) { const e = Math.min(1 / 24, t - s); s += e; this.births(s); if (s > t - 1.6) sparks.step(e); smoke.now = s - e; smoke.advance(e); } } else { this.births(t); if (dt) { sparks.step(dt); smoke.now = t - dt; smoke.advance(dt); } }
    this.t = S.time = t; this.pose(t); this.pieces(t); for (const k of this.tracks.values()) k.pose?.(t, back); this.done = t >= this.end; return dt;
  }
  discrete(t) { for (; this.iE < this.ev.length && this.ev[this.iE][0] <= t; this.iE++) this.act(this.ev[this.iE]); }
  births(t) { const { sparks, smoke } = this.c; for (; this.iS < this.sp.n && this.sp.t(this.iS) <= t; this.iS++) { const r = this.sp.row(this.iS); sparks.add(r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8], r[9]); } for (; this.iM < this.sm.length && this.sm[this.iM][0] <= t; this.iM++) smoke.push({ ...this.sm[this.iM][1] }); }
  pose(t) { replay(this, this.c.S(), this.c.cargo, t); const I = this.c.other; if (I && I.T.length > 1) { const on = t >= I.T[0]; I.show(on); if (on) replay(I, I.S, I.cargo, t); } }
  pieces(t) {
    const R = this.fr, { bits } = this.c, { p, q, on } = bits, put = (f, e, g, k, u) => { const i = f.id[e]; for (let j = 0; j < 3; j++) p[i * 3 + j] = g ? lerp(f.a[e * 3 + j], g.a[k * 3 + j], u) : f.a[e * 3 + j]; let l = 0; for (let j = 0; j < 4; j++) l += (q[i * 4 + j] = g ? lerp(f.q[e * 4 + j], g.q[k * 4 + j], u) : f.q[e * 4 + j]) ** 2; l = Math.sqrt(l) || 1; for (let j = 0; j < 4; j++) q[i * 4 + j] /= l; on[i] = 2; };
    for (; this.iF < R.length && R[this.iF].t <= t; this.iF++) { const f = R[this.iF]; for (let e = 0; e < f.id.length; e++) { put(f, e); this.at[f.id[e]] = e; } } const f = R[this.iF - 1], g = R[this.iF]; if (f && g) { const u = (t - f.t) / (g.t - f.t); for (let k = 0; k < g.id.length; k++) { const e = this.at[g.id[k]]; if (e >= 0 && f.id[e] === g.id[k]) put(f, e, g, k, u); } } bits.sync(0, true);
  }
  numbers(t) { const L = this.st; if (!L.n) return null; const b = Math.min(L.n - 1, L.after(t)); return L.row(Math.max(0, b)); }
}
