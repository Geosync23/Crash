/* Frame by frame through a replay, one at a time or in jumps, both ways. A row under the timeline of every replay.
   Frames are counted from the moment of impact, which is frame 0. How long one lasts is up to the person: 60 a second like a film
   of it, or 240 or 1000 like a high-speed camera, for when a sixtieth of a second is a metre and a half of aeroplane.
     new Frames(reel, { t: () => now, zero: () => impact, range: () => [from, to], live: () => replaying, go: t => {}, pause: () => {} })
     .step(n)   n frames on, or back */
const RATES = [60, 240, 1000], JUMPS = [30, 10, 5, 1], KEY = 'tl.fps', clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export class Frames {
  constructor(reel, on) {
    this.on = on; let r = 60; try { r = +localStorage.getItem(KEY) || 60; } catch { } this.fps = RATES.includes(r) ? r : 60; this.aim = null;
    const el = this.el = document.createElement('div'); el.className = 'steps'; el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Step through the frames');
    const b = n => `<button data-step="${n}" aria-label="${Math.abs(n)} frame${Math.abs(n) > 1 ? 's' : ''} ${n < 0 ? 'back' : 'forward'}">${n < 0 ? '\u2212' : '+'}${Math.abs(n)}</button>`;
    el.innerHTML = JUMPS.map(n => b(-n)).join('') + '<button class="fps" title="How long one frame lasts"><b></b><small></small></button>' + JUMPS.slice().reverse().map(b).join(''); reel.after(el); this.num = el.querySelector('b'); this.rate = el.querySelector('small'); this.rate.textContent = this.fps + ' fps';
    el.querySelector('.fps').addEventListener('click', () => { this.fps = RATES[(RATES.indexOf(this.fps) + 1) % RATES.length]; try { localStorage.setItem(KEY, this.fps); } catch { } this.aim = null; this.rate.textContent = this.fps + ' fps'; this.show(); });
    /* a tap is one step; held down it keeps going */
    let wait = 0, run = 0; const stop = () => { clearTimeout(wait); clearInterval(run); wait = run = 0; };
    for (const q of el.querySelectorAll('[data-step]')) { const n = +q.dataset.step; q.addEventListener('pointerdown', e => { if (e.button) return; stop(); this.step(n); wait = setTimeout(() => { run = setInterval(() => this.on.live() ? this.step(n) : stop(), 90); }, 380); }); for (const k of ['pointerup', 'pointercancel', 'pointerleave']) q.addEventListener(k, stop); q.addEventListener('click', e => { if (e.detail === 0) this.step(n); }); q.addEventListener('contextmenu', e => e.preventDefault()); }
    addEventListener('blur', stop); setInterval(() => { if (this.on.live()) this.show(); }, 80);
  }
  at(t) { return Math.round((t - this.on.zero()) * this.fps); }
  show(k) { const n = k ?? (this.aim && performance.now() - this.aim.at < 200 ? this.aim.n : this.at(this.on.t())); if (n === this.seen) return; this.seen = n; this.num.textContent = (n < 0 ? '\u2212' : '') + Math.abs(n).toLocaleString('en-US'); }
  step(n) {
    if (!this.on.live()) return; this.on.pause(); const now = this.on.t(), z = this.on.zero(), [a, b] = this.on.range(), from = this.aim && performance.now() - this.aim.at < 600 ? this.aim.n : this.at(now), lo = Math.ceil((a - z) * this.fps - 1e-6), hi = Math.floor((b - z) * this.fps + 1e-6), k = clamp(from + n, lo, hi); this.aim = { n: k, at: performance.now() }; this.on.go(z + k / this.fps); this.show(k);
  }
}
