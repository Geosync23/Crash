// Physics tweaks. Every knob is a plain number in TUNE; applyTune() turns the numbers into changes to the shell, the soil
// and the rules (S.law) that one aircraft lives by; the ship and other shells keep theirs. With every knob at its default nothing is touched and a crash is bit-identical to one without
// this file. Calling it again after a change re-scales the aircraft that is already flying (or already in a field).
import { LAW, EDGE, BEND, FRAME } from './shell.js';
const K = (key, label, group, min, max, step, def, unit, hint, live = true) => ({ key, label, group, min, max, step, def, unit, hint, live });
export const KNOBS = [
  K('hull', 'Hull strength', 'Airframe', .1, 5, .05, 1, 'x', 'How much load skin, ribs and spars take before they give.'),
  K('rivet', 'Rivet strength', 'Airframe', .1, 5, .05, 1, 'x', 'Weak rivets: it comes apart in neat panels. Strong ones: the metal between them goes first.'),
  K('tough', 'Skin toughness', 'Airframe', .1, 4, .05, 1, 'x', 'How far a sheet stretches before it tears.'),
  K('frame', 'Frame stiffness', 'Airframe', .1, 5, .05, 1, 'x', 'Ribs, stringers and spars, inside and unseen.'),
  K('weight', 'Weight', 'Airframe', .3, 4, .05, 1, 'x', 'Heavier hits harder and digs deeper. The crew have trimmed for it.'),
  K('spring', 'Springy metal', 'Soft body', .2, 5, .05, 1, 'x', 'Low: every dent stays. High: it unfolds again and denies everything.'),
  K('bow', 'Bowstring fuselage', 'Soft body', 0, 1, .05, 0, '', 'The hull stores the bend instead of folding, then gives it back all at once.'),
  K('jelly', 'Jelly', 'Soft body', 0, 1, .05, 0, '', 'Softens the whole structure until it wobbles.'),
  K('flex', 'Wing flex', 'Soft body', .4, 8, .1, 1, 'x', 'How far the wings bend under load.'),
  K('run', 'Brittle tears', 'Tearing', 0, 1, .05, 0, '', 'Metal ahead of a crack gives up early, so tears keep running.'),
  K('zip', 'Split spread', 'Tearing', 0, 12, 1, 0, 'sheets', 'How many more sheets each split opens the moment it starts.'),
  K('scatter', 'Debris scatter', 'Tearing', .2, 5, .1, 1, 'x', 'How many scraps fly, and how far torn edges are thrown apart.'),
  K('grind', 'Grinding', 'Tearing', 0, 8, .1, 1, 'x', 'How fast sliding along the ground wears the skin through.'),
  K('grav', 'Gravity', 'World', .1, 2.5, .05, 1, 'g', '0.17 is the Moon, 0.38 is Mars, 2.5 is Jupiter. Lift is adjusted so it still flies.'),
  K('air', 'Air density', 'World', 0, 5, .1, 1, 'x', 'What loose pieces meet on the way down. The intact aircraft is trimmed for it.'),
  K('soft', 'Soft dirt', 'World', .1, 10, .1, 1, 'x', 'Low: baked clay. High: freshly ploughed and rained on.'),
  K('deep', 'Dirt depth', 'World', .2, 2, .05, 1, 'x', 'How deep it can dig before the ground pushes back.'),
  K('mu', 'Friction', 'World', .02, 2, .02, .62, '', 'Low: it slides to the next county.'),
  K('plough', 'Ploughing drag', 'World', 0, 4, .1, 1, 'x', 'How hard soil holds on to metal dragged through it.'),
  K('bounce', 'Bounce', 'World', 0, .9, .05, 0, '', 'How much of the landing the ground returns.'),
  K('boom', 'Explosion size', 'Fire', .2, 3, .1, 1, 'x', 'Size and push of every fireball.', false),
  K('fuel', 'Fuel load', 'Fire', 0, 3, .1, 1, 'x', 'How much there is to burn.', false),
  K('fire', 'Fire spread', 'Fire', 0, 5, .1, 1, 'x', 'Low: fires sulk and go out. High: they visit the neighbours.'),
  K('glass', 'Glass strength', 'Cabin', .1, 6, .1, 1, 'x', 'How much bending a window takes before it leaves.'),
  K('belt', 'Belt strength', 'Cabin', .1, 6, .1, 1, 'x', 'How long seats and belts hold on to their occupants.'),
];
export const TUNE = Object.fromEntries(KNOBS.map(k => [k.key, k.def]));
export const PRESETS = [
  { name: 'As shipped', hint: 'The factory settings.', set: {} },
  { name: 'Wet cardboard', hint: 'Folds, tears and stays that way.', set: { hull: .35, spring: .5, tough: .6, frame: .5, soft: 2 } },
  { name: 'Bowstring', hint: 'Bends like a longbow. Do not stand in front.', set: { bow: 1, hull: .8, rivet: 1.1, tough: 1.2 } },
  { name: 'Crisp packet', hint: 'Opens along the whole seam at the first touch.', set: { hull: .5, rivet: .5, run: .7, zip: 6, tough: .4, scatter: 2 } },
  { name: 'Flying brick', hint: 'It will be recovered in one piece, from some depth.', set: { hull: 5, rivet: 5, tough: 3, frame: 4, weight: 2.5, soft: 3, deep: 1.6, glass: 4 } },
  { name: 'Moon gravity', hint: 'The claim takes six times as long to arrive.', set: { grav: .17, air: .2, soft: 2 } },
  { name: 'Trampoline farm', hint: 'The field returns the aircraft to sender.', set: { bounce: .75, hull: 2.5, rivet: 2.5, spring: 3, tough: 2, soft: .3 } },
  { name: 'Jelly', hint: 'Certified by nobody. Wobbles.', set: { jelly: .8, tough: 3, spring: 3, flex: 2, rivet: 2 } },
  { name: 'Ice rink', hint: 'Low friction, long paperwork.', set: { mu: .02, plough: .1, soft: .1, hull: 1.6, grind: 0 } },
  { name: 'China shop', hint: 'Everything is brittle, including the mood.', set: { hull: .8, run: 1, zip: 10, tough: .15, scatter: 4, glass: .2, rivet: 1.4 } },
  { name: 'Quicksand', hint: 'The runway of last resort.', set: { soft: 10, deep: 2, plough: 3, mu: 1 } },
  { name: 'Fuel surcharge', hint: 'Three times the kerosene. No refund.', set: { fuel: 3, boom: 2.2, fire: 4 } },
  { name: 'Budget airline', hint: 'Fewer rivets, thinner belts, same fare.', set: { rivet: .25, belt: .15, glass: .3, weight: 1.3, hull: .8 } },
];
const clean = (k, v) => Number.isFinite(+v) ? Math.min(k.max, Math.max(k.min, +v)) : k.def;
export const setTune = o => { for (const k of KNOBS) if (o && k.key in o) TUNE[k.key] = clean(k, o[k.key]); };
export const resetTune = () => { for (const k of KNOBS) TUNE[k.key] = k.def; };
export const usePreset = p => { resetTune(); setTune((typeof p === 'string' ? PRESETS.find(q => q.name === p) : p)?.set); };
export const changedTune = () => Object.fromEntries(KNOBS.filter(k => TUNE[k.key] !== k.def).map(k => [k.key, TUNE[k.key]])); // only what differs, for saving
const lerp = (a, b, t) => a + (b - a) * t;

// Multipliers of stiffness, yield, breaking load and damping for one class of beam. A heavier aircraft is the same
// aircraft with everything that resists divided by its weight, which leaves the way it flies untouched.
// Nothing is allowed below what flying takes until something has gone wrong, nor far below it until it has touched something.
const FLOOR = [1, .6, 0], GIVE = [5, 12, 99];
function factors(type, riveted, wing, stage) {
  const T = TUNE, W = T.weight, sp = T.spring, soft = Math.min(GIVE[stage], 1 + T.jelly * T.jelly * 28), bend = 1 + 5 * T.bow; let k = 1 / W, y = T.hull / W, b = T.hull / W, c = 1;
  if (type === EDGE) { if (riveted) { y *= T.rivet; b *= T.rivet; } b *= Math.sqrt(T.tough); if (T.tough < 1) y *= Math.sqrt(T.tough); }
  if (type === FRAME) { k *= T.frame; y *= T.frame; b *= T.frame; }
  if (sp > 1) { k /= Math.sqrt(sp); y *= Math.min(sp, 1.4); b *= Math.max(1, Math.min(2, sp / 2)); } else y *= sp;
  k /= type === FRAME ? soft ** .8 : soft; c *= 1 - .6 * T.jelly;
  if (T.bow) { k /= bend; y *= type === FRAME ? bend * 1.6 : type === BEND ? bend * 2 : 1 + 2 * T.bow; b *= type === FRAME ? bend * 1.6 : 1 + 1.4 * T.bow; c *= 1 - (type === FRAME ? .9 : .7) * T.bow; }
  if (wing) k /= T.flex; k = Math.max(k, .025 / W); const f = FLOOR[stage]; if (y < f) y = f; if (b < f) b = f;
  return [k, y, b, c * Math.sqrt(k)];
}
const cls = (S, i) => { const a = S.ba[i], b = S.bb[i], t = S.bt[i]; return t + (t === EDGE && (S.joint[a] || S.joint[b]) ? 3 : 0) + (S.wingN[S.src[a]] && S.wingN[S.src[b]] ? 6 : 0) + (S.ctl[i] || S.rotor && (S.rotor.has(S.src[a]) || S.rotor.has(S.src[b])) ? 12 : 0); };
const amiss = (S, F) => !!(S.hand || F && (F.hit || Object.keys(F.t0 || {}).length)); // has anything gone wrong yet?
function hold(S, F) { // every 4 steps while anything is tuned: a leash on runaway nodes; every 16, metal that creeps back to shape
  const { p, v, L, L0, on, slp, ba, bb, ctl, par } = S, r = TUNE.spring > 1 ? (TUNE.spring - 1) * .55 : 0, u = 1 - Math.exp(-r * 16 * S.h); let bad = 0;
  if (r && S.crashed && S.tick % 16 === 0) for (let i = 0; i < S.nb; i++) if (on[i] && !ctl[i] && L[i] !== L0[i] && !(slp[ba[i]] > 15 && slp[bb[i]] > 15)) L[i] += (L0[i] - L[i]) * u;
  if (S.stage < 2 && (S.crashed || !S.stage && amiss(S, F))) applyTune(S, null, F);
  if ((S.law.zip || S.law.run !== 1) && S.nn > S.maxN * .82) S.law = { ...S.law, zip: 0, run: 1 }; // room for new corners is running out: let the rest tear at its own pace
  for (let i = 0; i < S.nn; i++) { const o = i * 3, s = v[o] * v[o] + v[o + 1] * v[o + 1] + v[o + 2] * v[o + 2]; if (s < 9e4) continue; bad++; if (s < 1e12) { const q = 300 / Math.sqrt(s); v[o] *= q; v[o + 1] *= q; v[o + 2] *= q; } else { const e = par[i] * 3; for (let k = 0; k < 3; k++) { v[o + k] = 0; if (!Number.isFinite(p[o + k])) p[o + k] = Number.isFinite(p[e + k]) ? p[e + k] : F.pos?.[k] ?? 0; } } } S.leashed = (S.leashed || 0) + bad;
}
export const isTuned = () => KNOBS.some(k => TUNE[k.key] !== k.def);
export function applyTune(S, soil, F) {
  const T = TUNE, W = T.weight;
  if (soil) soil.floor = -2.2 * T.deep; if (!S) return; if (!isTuned()) S.law = LAW; else { const g = Math.max(1, Math.sqrt(T.soft)); let e = T.tough === 1 ? LAW.e : 1 + (LAW.e - 1) * T.tough; if (T.jelly || T.bow) e = Math.max(e, 1.45 + T.jelly * .6);
    S.law = { e, wear: LAW.wear * T.grind, q: LAW.q / (T.soft * W), rho: LAW.rho / (T.soft * W), mu: T.mu, plough: LAW.plough * T.plough, bite: LAW.bite * g, deep: LAW.deep * T.deep * g, grav: T.grav, air: T.air / W, bounce: T.bounce, sink: 1 / T.deep, run: 1 - T.run * .55, zip: T.zip, kick: Math.max(0, T.scatter - 1) * 3 }; }
  const stage = S.stage = S.crashed ? 2 : amiss(S, F) ? 1 : 0, old = S.tuned || Array.from({ length: 24 }, () => [1, 1, 1, 1]), now = old.map((_, q) => { const f = factors(q % 3, (q / 3 | 0) % 2 === 1, (q / 6 | 0) % 2 === 1, stage); return q >= 12 ? [1 / W, f[1], f[2], Math.sqrt(1 / W)] : f; }); // control linkages keep their stiffness: the crew still need to fly it
  const need = now.map((f, q) => f.some((x, j) => x !== old[q][j]) ? f.map((x, j) => x / old[q][j]) : null);
  if (need.some(Boolean)) {
    if (F?.J?.rot) S.rotor = F.J.rot; // blades and hub fly on their own stiffness
    if (!S.wingN) { S.wingN = new Uint8Array(S.maxN); for (let i = 0; i < S.nt; i++) if (S.kind[i] === 1 || S.kind[i] === 8) for (let e = 0; e < 3; e++) S.wingN[S.src[S.t[i * 3 + e]]] = 1; for (let i = 0; i < S.nt; i++) if (S.kind[i] === 0) for (let e = 0; e < 3; e++) S.wingN[S.src[S.t[i * 3 + e]]] = 0; }
    for (let i = 0; i < S.nb; i++) { const f = need[cls(S, i)]; if (!f) continue; S.k[i] *= f[0]; S.fy[i] *= f[1]; if (S.fb[i] < 1e11) S.fb[i] *= f[2]; S.c[i] *= f[3]; }
    S.tuned = now; S.slp.fill(0);
  }
  S.guard = isTuned() ? () => hold(S, F) : null;
  lift(S);
}
// Under another gravity, lift of the flying aircraft is scaled with it, drag is not: it cruises as before and falls differently.
function lift(S) { if (S.airy || TUNE.grav === 1) return; const own = Object.hasOwn(S, 'aero') ? S.aero : null, keep = new Float64Array(S.maxN * 3); S.airy = true;
  S.aero = dt => { const g = S.law.grav; if (g === 1) { own ? own.call(S, dt) : Object.getPrototypeOf(S).aero.call(S, dt); return; } const v = S.v, n = S.nn * 3; keep.set(v.subarray(0, n)); own ? own.call(S, dt) : Object.getPrototypeOf(S).aero.call(S, dt); for (let i = 0; i < n; i += 3) { const a = keep[i], b = keep[i + 1], c = keep[i + 2], x = v[i] - a, y = v[i + 1] - b, z = v[i + 2] - c, q = (x * a + y * b + z * c) / (a * a + b * b + c * c + 1e-9) * (1 - g); v[i] = a + x * g + a * q; v[i + 1] = b + y * g + b * q; v[i + 2] = c + z * g + c * q; } }; }
// ---- outside the shell: the aircraft's data sheet, the cabin, panes and fires
export function tuneCraft(craft) { const b = craft.asBuilt ||= { boom: craft.boom, tank: craft.tank }; craft.boom = b.boom * TUNE.boom * Math.max(.4, TUNE.fuel) ** .33; craft.tank = Math.max(1, b.tank * TUNE.fuel); return craft; } // before the flight is set up
export const tuneBits = bits => { bits.grav = TUNE.grav; bits.throw = TUNE.scatter; };
export function tuneCargo(cargo) { cargo.grav = TUNE.grav; for (const c of cargo.items) if (c.hold && (c.person || c.who || /seat|sofa/.test(c.type))) { const b = c.belt0 ||= c.hold; c.hold = b * TUNE.belt; } }
export function tunePanes(win, S) { // the game breaks a pane at .42 damage or 3 opened corners; other strengths decide here first
  const g = TUNE.glass; for (const w of win) { if (w.gone) continue; if (g === 1) { if (w.held) { w.t = w.held; w.held = null; } continue; } const t = w.held || w.t; if (!t.length) continue; let d = 0, o = 0; for (const q of t) for (let j = 0; j < 3; j++) { const n = S.t[q * 3 + j]; if (S.dmg[n] > d) d = S.dmg[n]; o += S.edgeN[n]; }
    if (d > .42 * g || o > 2 * g) { w.t = t; w.held = null; const n = S.t[t[0] * 3]; if (S.dmg[n] < .43) S.dmg[n] = .43; } else { w.held = t; w.t = []; } } }
export function tendFires(fires, S, dt, ignite) { // below 1 they burn out early, above 1 they jump to wreckage nearby
  const q = TUNE.fire; if (q === 1 || !fires.length || !dt) return; if (q < 1) { for (const f of fires) if (!f.out) f.kg -= f.kg * (1 - q) * .9 * dt; return; }
  const n = fires.length; for (let i = 0; i < n && fires.length < 60; i++) { const f = fires[i]; if (f.out || Math.random() > dt * (q - 1) * .12) continue; for (let k = 0; k < 14; k++) { const m = (Math.random() * S.nn | 0) * 3, d = Math.hypot(S.p[m] - f.x, S.p[m + 2] - f.z); if (d < 1.5 || d > 2.5 + q * 1.6 || Math.abs(S.v[m]) > 2 || S.p[m + 1] - (f.y ?? 0) > 3) continue; if (fires.some(e => Math.hypot(e.x - S.p[m], e.z - S.p[m + 2]) < 1.2)) break; ignite(S.p[m], S.p[m + 2], .8 + Math.random() * q * 1.6); S.soot[m / 3] = 1; break; } } }
