/* Those who are awake see it coming: seconds before the ground the cabin crew sit back and fold their arms, the passengers put theirs over their
   heads, and whoever is out cold does neither and hangs in the belt. Only the limbs know about it (people.js).
     ready(toll, F, G)    once a picture; toll: the health record (triage.js) */
const turn = (up, side = 0) => { const a = up / 2, b = side / 2; return [Math.sin(b) * Math.cos(a), -Math.sin(b) * Math.sin(a), Math.cos(b) * Math.sin(a), Math.cos(b) * Math.cos(a)]; }; /* parts: chest, head, arm, thigh, forearm, shin, right and left */
const CREW = { 1: turn(.12), 2: turn(.55, .1), 4: turn(1.2, .75), 6: turn(.55, -.1), 8: turn(1.2, -.75) }, PAX = { 1: turn(-.5), 2: turn(1.95, .1), 4: turn(.75, .7), 6: turn(1.95, -.1), 8: turn(.75, -.7) };
export function ready(toll, F, G) {
  const t = toll.now, v = F.vel, low = !F.gone && F.agl < 170 && v[1] < -7 && F.agl / -v[1] < 7 && !!G.last; if (low) toll.duck ??= t; else if (toll.duck !== undefined && (F.gone ? G.first >= 0 && t > G.first + 5 : t > toll.duck + 6)) toll.duck = undefined; if (toll.duck === undefined && !toll.held && !toll.limp) return; toll.held = toll.duck !== undefined; toll.limp = false;
  for (const m of toll.L) { const P = m.c.person; if (!P || m.away) continue; const out = Math.max(m.until, m.faint) > t || m.hurt; P.limp = out; if (out) toll.limp = true; const crew = m.c.who === 'Cabin crew', on = toll.held && !out && m.c.who !== 'Pilot' && t > toll.duck + (crew ? 0 : .4 + 2 * m.luck); if (on && !P.held) { const Q = crew ? CREW : PAX; P.parts.forEach((c, i) => { c.hq = Q[i]; }); } P.held = on; }
}
