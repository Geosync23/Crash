/* Is anybody flying? Follows each pilot from the seat: thrown out or torn loose, hurt when the flight deck is crushed round them,
   knocked out by a blow or by the goose that comes in at their own pane, and perhaps coming round again. With nobody left the levers stay where they were and the
   aircraft is on its own (F.crew false, F.out true); with everybody only unconscious, F.ko is set until one of them wakes.
     watch(A, dt, now, say)   A: { F, S, cargo }   say(text, kind): 'gone', 'out', 'empty', 'asleep', 'back' */
import { rnd } from './shell.js';
import { health, seatV } from './triage.js'; /* one record for everybody aboard: this file only writes the pilots' part of it while they fly */
const { hypot, min, max } = Math, rr = (a, b) => a + (b - a) * rnd();
export function watch(A, dt, now, say = () => { }) {
  const { F, S, cargo } = A; if (!F || F.crew === false || F.gone || F.landed) return; const L = cargo.seated ||= cargo.items.filter(c => c.who === 'Pilot'); if (!L.length) return; if (cargo.seatT === undefined || now < cargo.seatT) for (const c of L) c.man = Object.assign(health(S, cargo).of(c), { V: [], until: 0, hurt: false, left: false, crush: 0, dark: false }); cargo.seatT = now;
  let blow = (F.thumps || 0) - (cargo.thumps || 0); cargo.thumps = F.thumps || 0; const guests = (F.guests || 0) - (cargo.guests || 0), came = guests > 0 ? (F.inlet || []).slice(-guests) : []; cargo.guests = F.guests || 0; let up = 0, back = false;
  /* a goose that comes in through the glass meets one of them, whoever sits behind that pane; one that stays outside only makes them jump */
  const met = new Map(); for (const n of came) { let b = null, d = 1e9; for (const c of L) if (!c.on) { const X = S.x0, o = S.src[n] * 3, e = hypot(X[o] - c.x[0], X[o + 1] - c.x[1], X[o + 2] - c.x[2]) + rnd() * .25; if (e < d) { d = e; b = c; } } if (b) met.set(b, (met.get(b) || 0) + 1); }
  for (const c of L) { const m = c.man; if (m.left || m.hurt) continue; if (c.on) { m.left = true; say('gone'); continue; }
    const v = seatV(S, c.a); m.V.push([now, v]); while (m.V.length > 2 && m.V[0][0] < now - .11) m.V.shift(); const o = m.V[0], g = now - o[0] > .06 ? hypot(v[0] - o[1][0], v[1] - o[1][1], v[2] - o[1][2]) / (now - o[0]) / 9.81 : 0;
    let d = 0, e = 0; for (const n of c.watch) { d += min(1, S.dmg[n]); e += S.edgeN[n]; } d /= c.watch.length; e /= c.watch.length; m.crush = max(0, (m.crush || 0) + dt * (d * .6 + e * .5 - .75));
    const was = m.until > now; if (g > 42 || m.crush > .5) { m.hurt = true; say('out'); continue; } if (g > 22 && !was && rnd() < .6) m.until = now + rr(6, 18); if (blow) m.dazed = max(m.dazed || 0, now + .5 + rnd()); for (let i = met.get(c) || 0; i > 0; i--) { const u = rnd(); if (u < .08) { m.hurt = true; say('out'); break; } if (u < .40) m.until = max(m.until, now + rr(6, 20)); else m.dazed = max(m.dazed || 0, now + rr(3, 8)); } if (m.hurt) continue; if (m.until > now) { if (!was) say('out'); } else { up++; if (m.dark) back = true; } m.dark = m.until > now; }
  if (up) { if (F.ko) { F.ko = false; if (back) say('back'); } F.hands = up; return; }
  if (L.every(c => c.man.left || c.man.hurt)) { F.crew = false; F.out = true; F.ko = false; F.hands = 0; say('empty'); } else if (!F.ko) { F.ko = true; F.hands = 0; say('asleep'); }
}
