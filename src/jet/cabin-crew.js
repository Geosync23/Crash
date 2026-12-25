/* What everybody aboard does with their muscles, by how they are (triage.js): awake they hold on and brace, dazed they do so feebly, out cold they hang in the belt.
   Seconds before the ground the cabin crew sit back and fold their arms, and the passengers put theirs over their heads. Only the limbs know about it (posture.js).
     ready(toll, F, G)    once a picture; toll: the health record */
const { max, min } = Math;
const turn = (up, side = 0) => { const a = up / 2, b = side / 2; return [Math.sin(b) * Math.cos(a), -Math.sin(b) * Math.sin(a), Math.cos(b) * Math.sin(a), Math.cos(b) * Math.cos(a)]; }; /* parts: chest, head, arm, thigh, forearm, shin, right and left */
const CREW = { 1: turn(0), 2: turn(.55, .1), 4: turn(1.3, -1.0), 6: turn(.55, -.1), 8: turn(1.3, 1.0) }, PAX = { 1: turn(-.5), 2: turn(1.95, .1), 4: turn(.75, -.5), 6: turn(1.95, -.1), 8: turn(.75, .5) };
export function ready(toll, F, G) {
  const t = toll.now, v = F.vel, low = !F.gone && F.agl < 170 && v[1] < -7 && F.agl / -v[1] < 7 && !!G.last, dt = max(0, min(.1, t - (toll.toned ?? t))); if (low) toll.duck ??= t; else if (toll.duck !== undefined && (F.gone ? G.first >= 0 && t > G.first + 5 : t > toll.duck + 6)) toll.duck = undefined; toll.held = toll.duck !== undefined; toll.toned = t; toll.odd = (toll.odd | 0) + 1;
  for (const m of toll.L) { const P = m.c.person; if (!P || m.away) continue; if (m.lost === undefined || (m.i + toll.odd) % 12 === 0) m.lost = toll.harm(m) >= .95; const out = m.lost || max(m.until, m.faint) > t || !!m.hurt, to = out ? 0 : m.dazed > t ? .45 : 1; P.tone ??= to; P.tone += (to - P.tone) * (1 - Math.exp(-dt * (to < P.tone ? 6 : 1.2))); /* they go slack at once and come round slowly */
    const crew = m.c.who === 'Cabin crew', on = toll.held && !out && m.c.who !== 'Pilot' && t > toll.duck + (crew ? 0 : .4 + 2 * m.luck); if (on && !P.held) { const Q = crew ? CREW : PAX; P.parts.forEach((c, i) => { c.hq = Q[i]; }); } P.held = on; }
}
