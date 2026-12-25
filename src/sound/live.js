/* Sound for a running mode. The mode says what has just happened, once per picture; here it is heard, remembered, and heard again in the replay.

     const snd = new Live({ scene: 'aircraft', only: [families], active: () => bool })
     bar.panel.add(snd.menu())                       the section "Sound" of the menu: on or off, loudness. One setting for all modes
     snd.tick(f, ev, ts)                             while it happens: what the scene wants to know (scenes.js), and how fast time runs
     snd.again(t, cam, ts, inside)                   in a replay: the same crash from memory, at the time the replay shows, heard from where the camera is now
     snd.extra(E)                                    may be set: beds of its own, such as sirens
     snd.reset()                                     a new start
   A browser lets no page make a sound before the first touch, so nothing is loaded before that. Without sound switched on it costs nothing */
import { Sound } from './engine.js'; import { SCENES } from './scenes.js';
const KEY = 'tl-sound', S = (() => { try { return { on: true, vol: .8, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { return { on: true, vol: .8 }; } })(), keep = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { } };
let ctx = null, pack = null; const ALL = [], fetchPack = () => pack ||= fetch(new URL('./pack.bin', import.meta.url)).then(r => { if (!r.ok) throw Error('sound pack ' + r.status); return r.arrayBuffer(); }).catch(e => { pack = null; throw e; });
export class Live {
  constructor({ scene, only, active = () => true }) {
    this.kind = scene; this.only = only; this.active = active; this.E = null; this.Z = null; this.rec = []; this.at = 0; this.t = 0; this.wait = 0; ALL.push(this);
    const go = () => { if (S.on && this.active()) this.start(); }; for (const e of ['pointerup', 'keydown', 'touchend']) addEventListener(e, go, { passive: true, capture: true }); document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend(); else if (S.on) ctx.resume(); });
  }
  async start() {
    try { ctx ||= new AudioContext({ latencyHint: 'interactive' }); if (ctx.state !== 'running') ctx.resume(); if (this.E || this.busy || performance.now() < this.wait) return; this.busy = true; const E = new Sound(ctx); await E.open(await fetchPack(), this.only); this.E = E; this.volume(); } catch (e) { console.warn('no sound:', e.message); this.wait = performance.now() + 15000; } this.busy = false;
  }
  volume() { if (this.E) this.E.level(S.on ? S.vol * S.vol * 1.25 : 0); }
  get on() { return S.on; }
  reset() { this.rec = []; this.at = 0; this.fresh(); }
  fresh() { this.E?.stop(); this.Z = null; }
  tick(f, ev, ts) {
    const last = this.rec[this.rec.length - 1]; if (this.back) { this.back = false; this.fresh(); }
    if (last && f.t < last.f.t) this.rec = []; /* remembered at 60 pictures a second at most, for four minutes */ if (!last || f.t - last.f.t > .015 || ev.length) { this.rec.push({ f, ev }); if (this.rec.length > 15000) this.rec.splice(0, 3000); }
    this.play(f, ev, ts);
  }
  play(f, ev, ts) { const E = this.E; if (!E || !S.on) return; E.pace(ts); if (ts <= 0) return; if (!this.Z) { this.Z = new SCENES[this.kind](E); this.t = f.t; if (f.first >= 0) this.Z.hit = f.first; if (f.pop > 15) this.Z.hurt = f.t; } this.Z.step(f, ev, Math.max(0, Math.min(.2, f.t - this.t))); this.t = f.t; this.extra?.(E); }
  again(t, cam, ts, inside) {
    const E = this.E, R = this.rec; if (!E || !S.on) return; if (!this.back) { this.back = true; this.fresh(); this.now = -1e9; } if (ts <= 0) { E.pace(0); this.now = t; return; }
    if (!(t >= this.now && t - this.now < .5)) { /* jumped */ this.fresh(); let a = 0, b = R.length; while (a < b) { const m = a + b >> 1; if (R[m].f.t < t) a = m + 1; else b = m; } this.at = a; } this.now = t; const L = []; while (this.at < R.length && R[this.at].f.t <= t) L.push(R[this.at++]); if (!L.length) { E.pace(ts); return; }
    /* several remembered moments in one picture are heard as one, so that no hit is lost */ const f = { ...L[L.length - 1].f, cam, in: inside, hits: L.flatMap(q => q.f.hits || []) }; this.play(f, L.flatMap(q => q.ev), ts);
  }
  /* the mode is not on the screen, or everything stands still */
  rest() { this.E?.pace(0); }
  menu() {
    const all = () => { for (const q of ALL) { if (!S.on) q.fresh(); q.volume(); if (S.on && q.active()) q.start(); } keep(); };
    return { id: 'sound', title: 'Sound', note: () => S.on ? Math.round(S.vol * 100) + ' %' : 'Off', items: [{ kind: 'switch', label: 'Sound', hint: 'Real recordings, played by the crash itself. Slow motion slows them too.', get: () => S.on, set: v => { S.on = v; all(); } }, { kind: 'range', label: 'Loudness', min: 0, max: 1, step: .05, get: () => S.vol, set: v => { S.vol = v; this.volume(); keep(); }, show: n => Math.round(n * 100) + ' %' }] };
  }
}
