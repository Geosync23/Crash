/* The live sound engine. Everything heard is a recording from pack.bin (who made them: docs/sound-lab/credits.json); nothing is generated.

     const E = new Sound(ctx); await E.load(url)
     E.pace(ts)                       slow motion: 1 = real time; 0 = paused. Sounds already under way follow
     E.bed(name, gain, pitch, side)   an endless recording (engine, road, grinding …); call it whenever something changes, 0 turns it off
     E.one(family, { t, g, p, pan, d, low, big })      one recording: seconds from now, gain, pitch, left/right, distance in metres
     E.smash({ k, d, pan, earth, glass, fire, dry })   a crash of size k (.1 a bump, 1 a car against a truck, 1.7 an aircraft against the ground)
     E.hush(seconds)                  everything holds its breath: call it just before something very large
     E.inside(0..1)                   heard from inside a cabin: the world outside is dull
     E.stop()                         silence, for a new start

   Three buses: beds, details, and big moments. When something big happens the other two make room by themselves. At the end stands a limiter. */
const { min, max, exp, abs, random, round, pow } = Math, u = (a, b) => a + (b - a) * random(), clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const VOICES = 64;
export class Sound {
  constructor(ctx) {
    this.ctx = ctx; this.B = {}; this.beds = {}; this.live = new Set(); this.ts = 1; this.most = 0; this.count = 0; this.loud = 0; this.last = -9; this.turn = {};
    const G = v => { const g = ctx.createGain(); g.gain.value = v; return g; }, F = (type, f, gain = 0, q = .7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.gain.value = gain; b.Q.value = q; return b; }, line = (...n) => { n.reduce((a, b) => (a.connect(b), b)); return n[0]; };
    const curve = (k, n = 1024) => { const c = new Float32Array(n * 2 + 1); for (let i = 0; i <= n * 2; i++) { const x = i / n - 1; c[i] = Math.tanh(x * k) / Math.tanh(k); } return c; };
    /* the end of the line: rumble too low for any speaker goes, then a limiter, then a soft edge for what slips through it */
    const soft = ctx.createWaveShaper(), lim = this.lim = ctx.createDynamicsCompressor(); soft.curve = curve(1.6); soft.oversample = '2x'; lim.threshold.value = -13; lim.knee.value = 6; lim.ratio.value = 14; lim.attack.value = .002; lim.release.value = .16;
    this.vol = G(1); this.loud_ = G(1); this.sum = G(1); this.wall = F('lowpass', 20000); line(this.sum, this.wall, F('highpass', 28), lim, G(.95), soft, this.vol, this.loud_, ctx.destination);
    /* open air: a dark answer from the hills */
    this.air = ctx.createConvolver(); this.wet = G(.16); this.pre = ctx.createDelay(.3); this.pre.delayTime.value = .08; line(this.pre, this.air, this.wet, this.sum);
    /* the buses; each has five places from left to right */
    const bus = (g, ...fx) => { const o = G(g), room = G(1); line(...fx, o, room, this.sum); room.connect(this.pre); return { g: o.gain, room: room.gain, in: [-1, -.5, 0, .5, 1].map(p => { const s = ctx.createStereoPanner(); s.pan.value = p * .85; s.connect(fx[0] || o); return s; }) }; };
    this.dull = F('lowpass', 20000); this.bed_ = bus(.40, this.dull); this.det = bus(.34, G(1));
    const body = F('peaking', 180, 2.5, .8); this.big = bus(.66, F('lowshelf', 90, 1), body, F('highshelf', 1800, 1));
    /* overtones of the low end, so that a phone's small speaker can suggest the weight it cannot play */
    const fat = ctx.createWaveShaper(); fat.curve = curve(3); this.fat = G(.30); body.connect(line(F('lowpass', 420), fat, F('lowpass', 1500), F('highpass', 110), this.fat, this.sum)); this.F = F; this.G = G;
  }
  async load(url) { const a = await (await fetch(url)).arrayBuffer(); return this.open(a); }
  /* only the families that a mode asks for are unpacked: unpacked sound is large */
  async open(a, only) {
    const n = new DataView(a).getUint32(0, true), I = JSON.parse(new TextDecoder().decode(new Uint8Array(a, 4, n))).filter(q => !only || q[0] === 'rumble' || only.includes(q[0])), o = 4 + n; this.B = {};
    for (let i = 0; i < I.length; i += 16) await Promise.all(I.slice(i, i + 16).map(async ([k, at, len, loop], j) => { const b = await this.ctx.decodeAudioData(a.slice(o + at, o + at + len)); (this.B[k] ||= [])[I.slice(0, i + j).filter(q => q[0] === k).length] = { b, loop }; }));
    const r = this.B.rumble[0].b, sr = this.ctx.sampleRate, N = round(1.9 * sr), c = this.ctx.createBuffer(2, N, sr), s = r.getChannelData(0), off = round(.9 * sr); for (let ch = 0; ch < 2; ch++) { const d = c.getChannelData(ch); let q = 0; for (let i = 0; i < N; i++) { q += (s[off + i + ch * 370] - q) * .2; d[i] = q * exp(-6 * i / N); } } this.air.buffer = c; this.ready = true; return this;
  }
  level(v) { this.loud_.gain.setTargetAtTime(v, this.ctx.currentTime, .05); }
  /* never the same recording twice in a row */
  pick(k) { const L = this.B[k]; if (!L) return null; let i = random() * L.length | 0; if (L.length > 1 && i === this.turn[k]) i = (i + 1) % L.length; this.turn[k] = i; return L[i].b; }
  get slow() { return max(.24, pow(max(.001, this.ts), .42)); }       /* how far recordings are slowed */
  get stretch() { return 1 / max(.09, pow(max(.001, this.ts), .72)); } /* how far a sequence is spread out */
  pace(ts) {
    if (ts === this.ts) return; const was = this.slow, now = this.ctx.currentTime; if (ts > 0 && this.ts <= 0 || this.held && ts > 0) { this.held = false; this.vol.gain.setTargetAtTime(1, now, .02); } if (ts <= 0) { this.held = true; this.vol.gain.setTargetAtTime(0, now, .03); this.ts = 0; return; }
    this.ts = ts; const f = this.slow; for (const v of this.live) v.s.playbackRate.setTargetAtTime(v.p * f, now, .05); for (const k in this.beds) { const b = this.beds[k]; b.s.playbackRate.setTargetAtTime(b.p * f, now, .07); } this.dull.frequency.setTargetAtTime(max(700, 20000 * pow(ts, .8)), now, .08);
  }
  bed(k, gain, pitch = 1, side = 0) {
    let b = this.beds[k]; const src = this.B[k.split('~')[0]]?.[0], now = this.ctx.currentTime; if (!src) return; if (!b) { if (gain < .004 || this.held) return; const s = this.ctx.createBufferSource(), g = this.G(0); s.buffer = src.b; s.loop = true; s.loopStart = .1; s.loopEnd = .1 + src.loop; s.connect(g); g.connect(this.bed_.in[clamp(round(side * 2) + 2, 0, 4)]); s.playbackRate.value = pitch * this.slow; s.start(now, u(.1, src.loop)); b = this.beds[k] = { s, g, p: pitch, v: 0, off: 0 }; }
    if (abs(gain - b.v) > .004 || gain === 0 && b.v) { b.v = gain; b.g.gain.setTargetAtTime(gain, now, .06); } if (abs(pitch - b.p) > .004) { b.p = pitch; b.s.playbackRate.setTargetAtTime(max(.05, pitch * this.slow), now, .09); }
    if (gain < .004) { if (!b.off) b.off = now; else if (now - b.off > 1) { b.s.stop(); b.g.disconnect(); delete this.beds[k]; } } else b.off = 0;
  }
  one(k, { t = 0, g = 1, p = 1, pan = 0, d = 20, low = 0, big = false, a = .002, hold = 9, tau = .5, len = 0 } = {}) {
    if (!this.ready || this.held) return; const b = this.pick(k), ctx = this.ctx; if (!b) return; g *= min(1.3, pow(22 / max(9, d), big ? .4 : .7)); if (g < .03) return;
    if (this.live.size >= VOICES) { let w = null; for (const v of this.live) if (!w || v.g * (v.big ? 3 : 1) < w.g * (w.big ? 3 : 1)) w = v; if (w.g * (w.big ? 3 : 1) > g * (big ? 3 : 1)) return; this.end(w); }
    const s = ctx.createBufferSource(), e = this.G(0), at = ctx.currentTime + t * this.stretch + min(.28, d / 343), r = p * this.slow; s.buffer = b; s.playbackRate.value = r; s.connect(e); let o = e; if (d > 45) { o = this.F('lowpass', max(1500, 16000 * pow(45 / d, .6))); e.connect(o); } o.connect((big ? this.big : this.det).in[clamp(round(pan * 2) + 2, 0, 4)]);
    e.gain.setValueAtTime(0, at); e.gain.linearRampToValueAtTime(g, at + a); if (hold < 9) e.gain.setTargetAtTime(g * .12, at + a + hold / this.slow, tau / this.slow); const v = { s, e, o, p, g, big, at }; s.start(at, 0, len || undefined); this.live.add(v); this.count++; this.most = max(this.most, this.live.size); s.onended = () => { this.live.delete(v); o.disconnect(); }; return v;
  }
  end(v) { this.live.delete(v); const n = this.ctx.currentTime; try { v.e.gain.cancelScheduledValues(n); v.e.gain.setTargetAtTime(0, n, .012); v.s.stop(n + .06); } catch { } }
  /* a crack to notice it, folding metal for its weight, and a tail for its size. Every crash strikes and dies away for itself, or many of them become one wall of noise */
  smash({ k = 1, d = 20, pan = 0, earth = 0, glass = .5, fire = 0, dry = 1, wide = .7 } = {}) {
    if (!this.ready || this.held) return; k = clamp(k, .08, 2); const now = this.ctx.currentTime, deep = min(1, .55 + .25 * k), hold = (.12 + .30 * k) / dry, tau = (.18 + .42 * k) / dry, D = { d, big: true, hold, tau }, P = (f, t, g, p = 1, q = 0, a) => this.one(f, { ...D, t, g: g * pow(k, 1.2), p, pan: clamp(pan + q * wide, -1, 1), hold: max(.05, hold - t * .4), ...(a && { a }) });
    if (now - this.last > .05) for (const v of this.live) if (v.big && v.at < now) { v.e.gain.cancelScheduledValues(now); v.e.gain.setTargetAtTime(v.g * .28, now, .04); } this.last = now; this.room(k, dry);
    const n = round((3 + 9 * min(1.5, k)) / (dry > 1 ? 1.35 : 1)); for (let i = 0; i < 1 + (k > .5) + (k > 1); i++) P('crash', u(0, .012), u(.8, 1), u(.85, 1.15) / pow(deep, .3), [-.8, .8, 0][i], .0008);
    if (glass) P('pane', u(.01, .08), .5 * glass, u(.8, 1.1), u(-.6, .6)); for (let i = 0; i < n; i++) P('body', .012 + i * .055 * u(.6, 1.4), u(.7, 1) * exp(-i * .12 * dry), u(.5, .85) * pow(deep, .4), (i % 2 ? -1 : 1) * u(.2, 1));
    for (let i = 0; i < (3 * k / dry | 0); i++) P('crash', .06 + i * .24 * u(.7, 1.3), u(.5, .75) * exp(-i * .25), u(.5, .75), (i % 2 ? -1 : 1) * u(.2, .8), .008); for (let i = 0; i < (8 * earth | 0); i++) P('earth', i * .08 * u(.5, 1.5), u(.6, .95) * exp(-i * .12), u(.4, .75), u(-.6, .6));
    P('blast', 0, .45 + .3 * fire, u(.45, .65)); if (k > .8 * dry || fire) this.one('rumble', { d, big: true, t: .05, g: (.5 + .4 * fire) * pow(k, 1.2), p: u(.55, .8), a: .02, hold: 1.2 / dry, tau: 1.3 / dry }); for (let i = 0; i < (5 * k / dry | 0); i++) this.one('debris', { d, big: true, t: .3 + i * .33 * u(.7, 1.3), g: u(.16, .36) * min(1.2, k) * exp(-i * .16), p: u(.7, 1.1), pan: (i % 2 ? -1 : 1) * u(.3, 1), a: .01 });
  }
  /* beds and details step back while something big is going on */
  room(k, dry) { const n = this.ctx.currentTime, low = clamp(.75 - .6 * k, .10, .8); for (const [b, q] of [[this.bed_, low], [this.det, .4 + .6 * low]]) { b.room.cancelScheduledValues(n); b.room.setTargetAtTime(q, n, .015); b.room.setTargetAtTime(1, n + (.3 + .8 * k) / dry, .5 + .5 * k / dry); } }
  hush(t = .3) { const n = this.ctx.currentTime; for (const b of [this.bed_, this.det]) { b.room.cancelScheduledValues(n); b.room.setTargetAtTime(.2, n, t * .3); b.room.setTargetAtTime(1, n + t + .5, .3); } }
  inside(v) { if (abs(v - (this.in_ || 0)) < .02) return; this.in_ = v; this.wall.frequency.setTargetAtTime(20000 * pow(.055, v), this.ctx.currentTime, .06); }
  stop() { for (const v of [...this.live]) this.end(v); const n = this.ctx.currentTime; for (const k in this.beds) { const b = this.beds[k]; b.g.gain.setTargetAtTime(0, n, .02); b.s.stop(n + .15); } this.beds = {}; for (const b of [this.bed_, this.det]) { b.room.cancelScheduledValues(n); b.room.setTargetAtTime(1, n, .05); } this.last = -9; }
}
