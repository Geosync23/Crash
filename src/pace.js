/* How much of real time a device can afford, and an even hand in spending it. All modes use this one.

     const P = new Pacer()
     sim += P.next(rt, ts, h, asked)     seconds of simulation for this picture. rt: since the last one, ts: speed wanted, h: length of a step,
                                         asked: somebody has chosen this speed themselves (then it is kept, if need be with fewer pictures)
     P.over(t0)                          inside the loop of steps: has this picture taken too long already?
     P.done(n, ms)                       after the loop: n steps took ms
     P.k                                 share of the speed wanted that is really run: 1, or less on a device that cannot keep up
     P.free = true                       tests and tools: always 1, no limits

   A picture takes R + C: R is the drawing and all the rest, C the steps. Running at full speed, C is a fixed share L of the picture's length, so
   the picture lasts R / (1 - L), however slow the drawing is. As long as L is below 1 real time can be kept; the only question is how few pictures
   a second one puts up with. By itself the game keeps some thirty; for a speed that has been asked for it goes down to ten.
   The share k changes only when it is clearly wrong, and then smoothly: a k that follows every measurement makes everything lurch. */
const { exp, max, min } = Math;
export const LONG = .05, ASKED = .12; /* the longest picture that is made up for, in seconds */
export class Pacer {
  constructor() { this.free = false; this.reset(); }
  reset() { this.k = 1; this.cost = 0; this.rest = 14; this.last = 0; this.seen = 0; this.lim = 60; this.move = false; }
  next(rt, ts, h, asked) {
    if (this.free || !(ts > 0)) { this.lim = 1e9; if (this.free) this.k = 1; return rt * ts; }
    const ms = rt * 1000; this.rest += (min(80, max(3, ms - this.last)) - this.rest) * (1 - exp(-rt / .6)); this.lim = asked ? 150 : 60; if (this.seen < 6) return rt * ts * this.k;
    const load = this.cost / (h * 1000) * ts, may = min(.92, max(asked ? .8 : .5, 1 - this.rest / (asked ? 100 : 33))), want = load > may ? may / load : 1;
    if (want < this.k * .93 || want > this.k * 1.1 || want === 1 && this.k < 1) this.move = true; if (Math.abs(want - this.k) < .02 * this.k) { this.move = false; if (want === 1) this.k = 1; }
    if (this.move) this.k += (want - this.k) * (1 - exp(-rt / (want < this.k ? .22 : .9))); return rt * ts * this.k;
  }
  over(t0) { return performance.now() - t0 > this.lim; }
  /* a single picture tells little: rubbish collection, another program. The cost is averaged over half a second of steps */
  done(n, ms) { this.last = n ? ms : 0; if (n < 1) return; const c = ms / n; if (!this.seen) this.cost = c; this.cost += (min(c, this.cost * 4) - this.cost) * (this.seen < 6 ? .3 : .06); this.seen++; }
}
/* what the speed button says: the truth */
export const rateText = (ts, k = 1) => { const x = ts * k; return ts > .97 && k > .94 ? 'Real time' : x > .3 && k < .94 ? `${x.toFixed(2).replace(/0$/, '')}x` : null; };
