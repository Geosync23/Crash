/* Frame by frame through a replay, one at a time or in jumps, both ways. A row under the timeline of every replay.
   Frames are counted from the moment of impact, which is frame 0. How long one lasts is up to the person: 60 a second like a film
   of it, or 240 or 1000 like a high-speed camera, for when a sixtieth of a second is a metre and a half of aeroplane.
     new Frames(reel, { t: () => now, zero: () => impact, range: () => [from, to], live: () => replaying, go: t => {}, pause: () => {} })
     .step(n)   n frames on, or back
   Marks: set one, then go back to it and play from there as often as you like. Marks the replay itself keeps can be handed in:
     marks: { list: () => [{ id, t, text }], add: () => {}, remove: id => {} };  play: () => {} starts playback;
     run: () => anything that is a new object for every new recording;  place: t => 0..1 along the timeline */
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
    this.marking(reel);
    addEventListener('blur', stop); setInterval(() => { if (this.on.live()) { this.show(); this.chips(); } }, 80);
  }
  // ---- marks
  marking(reel) {
    const on = this.on; let own = [], run, n = 0; if (!on.marks) { const L = () => { const r = on.run?.(); if (r !== run) { run = r; own = []; n = 0; } return own; };
      this.M = { list: L, add: () => { L().push({ id: ++n, t: on.t(), text: 'Mark ' + n }); own.sort((a, b) => a.t - b.t); }, remove: id => { own = L().filter(m => m.id !== id); } };
      const b = document.createElement('button'); b.className = 'setmark'; b.textContent = 'Mark'; b.setAttribute('aria-label', 'Set mark'); b.addEventListener('click', () => this.set()); reel.append(b); const p = this.pinsEl = document.createElement('div'); p.className = 'ticks'; reel.querySelector('.rail')?.append(p);
    } else this.M = on.marks;
    const el = this.mel = document.createElement('div'); el.className = 'marks'; el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Marks'); el.innerHTML = '<button class="back">Back to mark</button><div class="strip"></div>'; el.hidden = true; reel.after(el);
    el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.off) { this.M.remove(+b.dataset.off); this.chips(); } else this.back(b.dataset.mark ? +b.dataset.mark : undefined); });
    addEventListener('keydown', e => { if (!on.live() || e.metaKey || e.ctrlKey || e.altKey || e.repeat || (e.target.tagName === 'INPUT' && e.target.type !== 'range')) return; const k = e.key.toLowerCase(); if (k === 'm') this.set(); else if (k === 'b') this.back(); });
  }
  set() { if (!this.on.live()) return; const had = new Set(this.M.list().map(m => m.id)); this.M.add(); this.last = this.M.list().find(m => !had.has(m.id))?.id; this.chips(); }
  // to a mark, and play on from there: the one used last, unless told which
  back(id) { const L = this.M.list(); if (!L.length || !this.on.live()) return; const m = L.find(q => q.id === (id ?? this.last)) || L[L.length - 1]; this.last = m.id; this.aim = null; this.on.go(m.t); this.on.play(); this.chips(); }
  chips() {
    const L = this.on.live() ? this.M.list() : []; if (this.known) { const m = L.find(q => !this.known.has(q.id)); if (m) this.last = m.id; } /* a mark just set, by whatever button, is the one to go back to */ this.known = new Set(L.map(q => q.id)); const cur = L.find(m => m.id === this.last) || L[L.length - 1], key = L.map(m => m.id + m.text + m.t).join() + '|' + cur?.id; if (key === this.key) return; this.key = key; const z = this.on.zero(), esc = t => String(t).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';'); this.mel.hidden = !L.length;
    this.mel.querySelector('.strip').innerHTML = L.map(m => `<span${m === cur ? ' class="on"' : ''}><button data-mark="${m.id}" aria-pressed="${m === cur}" aria-label="Play from ${esc(m.text)}">${esc(m.text)} <small>${m.t < z ? '\u2212' : '+'}${Math.abs(m.t - z).toFixed(2)} s</small></button>${m === cur ? `<button data-off="${m.id}" aria-label="Remove ${esc(m.text)}">\u00d7</button>` : ''}</span>`).join('');
    if (this.pinsEl) this.pinsEl.innerHTML = L.map(m => `<i class="pin" style="left:${clamp(this.on.place(m.t), 0, 1) * 100}%"></i>`).join('');
  }
  at(t) { return Math.round((t - this.on.zero()) * this.fps); }
  show(k) { const n = k ?? (this.aim && performance.now() - this.aim.at < 200 ? this.aim.n : this.at(this.on.t())); if (n === this.seen) return; this.seen = n; this.num.textContent = (n < 0 ? '\u2212' : '') + Math.abs(n).toLocaleString('en-US'); }
  step(n) {
    if (!this.on.live()) return; this.on.pause(); const now = this.on.t(), z = this.on.zero(), [a, b] = this.on.range(), from = this.aim && performance.now() - this.aim.at < 600 ? this.aim.n : this.at(now), lo = Math.ceil((a - z) * this.fps - 1e-6), hi = Math.floor((b - z) * this.fps + 1e-6), k = clamp(from + n, lo, hi); this.aim = { n: k, at: performance.now() }; this.on.go(z + k / this.fps); this.show(k);
  }
}
