/* What each mode says to the engine. One call per picture with what the physics did since the last one; no scene knows what comes next.
   The shape of `f` is what docs/sound-lab/capx.mjs writes down, so a logged crash and a running game sound the same. */
const { min, max, exp, abs, random, ceil, hypot, pow, sin, sqrt } = Math, u = (a, b) => a + (b - a) * random(), clamp = (x, a, b) => x < a ? a : x > b ? b : x, far = (a, b) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/* small damage: rivets and tearing sheet */
const bits = (E, dt, d, pop, tear, pan = 0) => { for (let i = 0; i < min(7, ceil(pow(max(0, pop), .6))); i++) E.one('rivet', { t: u(0, dt), g: u(.08, .22), p: u(.5, 1.2), pan: pan + u(-.6, .6), d }); for (let i = 0; i < min(5, ceil(pow(max(0, tear), .55))); i++) E.one('tear', { t: u(0, dt), g: u(.16, .36), p: u(.34, .75), pan: pan + u(-.6, .6), d }); };

export class Aircraft {
  /* f.eng: how hard each engine pushes, 0 to 1, or missing for a logged crash; f.nr: speed of a rotor; f.wet: over water; f.in: the camera sits inside */
  constructor(E) { this.E = E; this.q = null; this.hurt = 0; this.hit = null; this.dop = 1; this.spool = null; }
  step(f, ev, dt) {
    const E = this.E, q = this.q || f, d = far(f.cam, f.pos), was = far(q.cam, q.pos), size = f.size || 1, near = min(1, pow(30 * size / max(26 * size, d), .5)), pop = f.pop - q.pop, tear = f.tear - q.tear, pl = max(0, f.plastic - q.plastic), quiet = 1 - .75 * (f.in || 0); this.q = f; if (pop > 15 && !this.hurt) { this.hurt = f.t; if (!(f.first >= 0)) E.smash({ k: .4 * size, d, earth: 0, glass: 0, dry: 1.8 }); }
    const down = f.first >= 0, v = f.spd / 85; if (down && this.hit === null) { this.hit = f.t; const k = clamp(.35 + f.spd / 55, .4, 1.45) * (.82 + .2 * size); E.smash({ k: min(1.9, k), d, earth: f.wet ? 0 : 1, glass: min(1, k), fire: f.fuel ?? 1, wide: 1 }); if (f.wet) for (let i = 0; i < 9; i++) E.one('splash', { t: i * .13 * u(.5, 1.5), g: u(.7, 1) * exp(-i * .16), p: u(.32, .6), pan: u(-1, 1), d, big: true, a: .01 }); }
    const since = down ? f.t - this.hit : 0, live = down ? max(0, 1 - since / .7) : 1, age = this.hurt ? f.t - this.hurt : 0, rough = this.hurt ? min(1, age / .4) : 0;
    if (!down && dt > 0) { const sink = (q.agl - f.agl) / dt; if (sink > 9 && f.agl / sink < .30 && !this.held) { this.held = true; E.hush(.3); } }
    if (abs(d - was) < 14 && dt > 0) this.dop += (1 + clamp((was - d) / dt / 343, -.35, .45) * .8 - this.dop) * min(1, dt * 5);
    const e = f.eng || (f.nr === undefined ? [1, 1].map(() => .8 * (1 - .18 * min(1, age / 2.5))) : [0, 0]), low = .5 + .5 / size; this.spool ||= [...e]; for (let i = 0; i < 2; i++) { const to = e[i]; this.spool[i] += (to - this.spool[i]) * min(1, dt * (to > this.spool[i] ? 1.6 : .7)); const s = this.spool[i], g = near * live * pow(s, .7) * quiet; E.bed('eng' + i, (i ? .27 : .31) * g, (i ? 1.08 : .84) * low * this.dop * (.45 + .62 * s), i ? .5 : -.5); }
    if (f.nr !== undefined) { const n = clamp(abs(f.nr), 0, 1.3), g = min(1, n * 1.4) * near * live; E.bed('rotor', .62 * g * quiet, (.35 + .65 * n) * this.dop); E.bed('rotorin', (f.in || 0) * .5 * g, .35 + .65 * n); } else E.bed('cabin', (f.in || 0) * live * .34 * min(1, v), .8 + .25 * v);
    const w = min(1.6, pow(v, 1.2)) * near * live; E.bed('wind0', w * (.2 + .10 * rough) * (1 + .5 * (1 - max(...this.spool))) * quiet, .8 + f.spd / 160, .5); E.bed('wind1', w * (.02 + .09 * rough) + (down ? .03 : 0), .55 + f.spd / 200, -.5); E.inside((f.in || 0) * (1 - .8 * rough));
    const calm = down ? max(.4, 1 - since / 5) : 1; bits(E, dt, d * 1.5 / calm, pop, tear); if (tear > 4 || pop > 40) E.one('plate', { t: u(0, dt), g: u(.25, .5), p: u(.45, .85) * low, pan: u(-.5, .5), d }); if (pl && random() < min(.55, pow(pl / 4e5, .4)) * dt * 24) E.one('creak', { t: u(0, dt), g: u(.12, .28), p: u(.22, .42) * low, pan: u(-.5, .5), d, a: .03 });
    for (const [w, m, x, y, z] of [...f.hits].sort((a, b) => b[0] * pow(b[1], .4) - a[0] * pow(a[1], .4)).slice(0, 5)) E.one(m > 60 ? 'heavy' : random() < .5 ? 'plate' : 'soft', { t: u(0, dt), g: min(.6, .025 * w * pow(m / 12, .25)), p: u(.6, 1.2) * pow(12 / max(6, m), .08), pan: u(-1, 1), d: far(f.cam, [x, y, z]) });
    for (const e of ev) if (e[1] === 'blast') { if (this.hit !== null && since < .12) continue; const s = min(1.5, e[6] / 14) * (this.hit !== null ? .55 * exp(-since * .12) : 1), D = far(f.cam, e.slice(2, 5)); E.smash({ k: s, d: D, glass: 0, fire: 1, dry: 1.3 }); } else if (e[1] === 'launch') E.one('launch', { g: .9, p: .8, d: min(120, far(f.cam, e.slice(2, 5))), pan: u(-.5, .5) }); else if (e[1] === 'glass') for (let i = 0; i < min(3, e[2]); i++) E.one('glass', { t: u(0, .06), g: u(.25, .45), p: u(.85, 1.15), pan: u(-1, 1), d }); else if (e[1] === 'claim' && !down && f.t - this.hurt > .3 && /engine|wing|tail|cockpit|door|gear|blade|rotor/i.test(e[2])) E.smash({ k: .35, d, glass: /ockpit/.test(e[2]) ? .8 : 0, dry: 1.4 });
    const fire = min(1, f.fires / 5) * min(1, pow(24 / max(12, d), .8)) * quiet; E.bed('burn', .42 * fire, .9); E.bed('fire', .28 * fire, 1, .5);
  }
}

export class Train {
  constructor(E) { this.E = E; this.q = null; this.off = []; this.v0 = 0; this.slid = 0; }
  step(f, ev, dt) {
    const E = this.E, q = this.q || f, C = f.cars, D = C.map(c => far(c.p, f.cam)), dn = min(...D), near = min(1, pow(24 / max(14, dn), .55)); this.q = f; this.v0 = max(this.v0, f.v, 1); const v = f.v / this.v0; let on = 0, drag = 0; for (const c of C) { const o = c.off / 2, s = c.v / this.v0; on += (1 - o) * s / C.length; drag += o * s / C.length; }
    E.bed('roll', near * on * .62, .55 + .5 * v, -.5); E.bed('roll~low', near * on * .3, (.55 + .5 * v) * .62, .5); const g = min(1, drag * 2.2), sq = .7 * min(1, drag * 3); E.bed('scree0', near * sq * .5, .8 + .3 * v, .5); E.bed('scree1', near * sq * .4, .7 + .35 * v, -.5);
    E.bed('grind0', near * g * .62, .45 + .5 * v, -.5); E.bed('grind1', near * g * .5, .4 + .5 * v, .5); E.bed('grind2', near * g * .5, .35 + .4 * v); E.bed('wire', near * min(.35, g * .3), .5 + .4 * v, 1);
    C.forEach((c, j) => { const o = q.cars[j], d = D[j], pan = clamp((j - 2) * .3 + u(-.3, .3), -1, 1); bits(E, dt, d, (c.pop - o.pop) * .8, (c.tear - o.tear) * .8, pan); const pl = c.pl - o.pl; if (pl > 0 && random() < min(.5, pow(pl / 3e5, .4)) * dt * 24) E.one('creak', { t: u(0, dt), g: u(.14, .32), p: u(.22, .42), pan, d, a: .03 });
      if (c.off > (this.off[j] || 0)) { const first = !this.off.some(Boolean); this.off[j] = c.off; E.smash(first ? { k: 1.45, d: min(26, d), earth: 1, glass: .7, wide: 1 } : { k: c.off > 1 ? .6 : .85, d, pan, earth: .6, glass: .2, dry: 1.3 }); }
      else if (c.dv > .75 && random() < .35 * dt * 24) { E.one('body', { t: 0, g: u(.35, .6), p: u(.4, .65), pan, d, big: true }); E.one('heavy', { g: u(.35, .55), p: u(.4, .7), pan, d, big: true }); }
      if (c.off && c.v > 3 && random() < .2 * c.v / this.v0 * dt * 24) E.one('earth', { t: u(0, dt), g: u(.3, .55), p: u(.4, .75), pan, d }); });
    if (f.glass > q.glass) for (let i = 0; i < min(3, f.glass - q.glass); i++) E.one('glass', { t: u(0, .05), g: u(.25, .45), p: u(.85, 1.15), pan: u(-1, 1), d: dn });
    for (const e of ev) if (/^(Rail|Object|Obstacle)/.test(e[2] || '') && !this.horn) { this.horn = true; E.one('trainhorn', { t: .4, g: .55, pan: -.4, d: dn, a: .05 }); }
    for (const e of ev) if (e[1] === 'blast') E.smash({ k: clamp(e[6] / 11, .5, 1.7), d: far(f.cam, e.slice(2, 5)), glass: 1, fire: 1, dry: 1.2 }); if (f.in !== undefined) { E.inside(f.in * (f.first >= 0 ? .45 : 1)); E.bed('cabin', f.in * .22 * v, .7 + .3 * v); } if (f.diesel) E.bed('truck', near * .34 * (f.first >= 0 ? max(0, 1 - (f.t - f.first) / 4) : 1), .5 + .12 * v, .5); { const b = min(1, (f.fires || 0) / 4) * near; E.bed('burn', .4 * b, .9); E.bed('fire', .26 * b, 1, .5); }
    if (drag > .05) this.slid = f.t; if (this.slid && v < .05 && f.t - this.slid < 5 && random() < 2.4 * dt) E.one(['creak', 'debris', 'rivet'][random() * 3 | 0], { g: u(.12, .26), p: u(.28, .5), pan: u(-.8, .8), d: 12, a: .02 }); /* it settles */
  }
}

export class Road {
  constructor(E) { this.E = E; this.q = null; this.A = 0; this.T = 0; this.w = 0; this.big = -9; this.first = null; this.horn = 0; this.top = 0; }
  step(f, ev, dt) {
    const E = this.E, q = this.q || f, ease = min(1, dt * 9); this.q = f; let A = 0, T = 0, pv = 0; for (const [d, v, m] of f.near) { const g = pow(min(1, v / 24), 1.2) * pow(min(1, 9 / max(6, d)), .9); if (m > 4500) T += g; else A += g; pv = max(pv, v); } this.A += (min(1.6, A) - this.A) * ease; this.T += (min(1.4, T) - this.T) * ease; const p = min(1, pv / 24);
    E.bed('road', .5 * pow(this.A, .8), .7 + .35 * p, -.5); E.bed('car', .16 * this.A, .6 + .35 * p, .5); E.bed('truck', .46 * this.T + .04, .75 + .35 * p, .5); const s = clamp(f.sk / 2.2, 0, 1); E.bed('skid', .55 * pow(s, 1.2), .92 + .1 * sin(f.t * 2.7), -.5); E.bed('skid~2', .36 * max(0, s - .35), 1.17 + .07 * sin(f.t * 1.9), .5); if (f.sc !== undefined) { this.sc = (this.sc || 0) + (min(1.2, f.sc) - (this.sc || 0)) * ease; E.bed('grind2', .5 * this.sc, .55 + .25 * min(1, this.sc)); E.bed('grind2~low', .4 * max(0, this.sc - .3), .34, .5); } if (f.sk - q.sk > .25 && random() < .3) E.one('skids', { g: .3, p: u(.8, 1.15), pan: u(-.7, .7), d: 14, a: .01 });
    let shut = 0; for (const e of ev) if (e[1] === 'hit') {
      const d = far(e.slice(2, 5), f.cam), k = clamp(pow(e[5] / 3e6, .5), .1, 1.8), pan = u(-.8, .8); this.first ??= f.t; if (k > .9) this.top = f.t; shut = d;
      if (k > .4 && f.t - this.big > .3) { this.big = f.t; E.smash({ k: k * (d < 70 ? 1 : .8), d, pan: pan * .5, glass: min(1, k), dry: k < 1.4 ? 3.2 : 1.6 }); } else { E.one('plate', { g: .5 + .8 * k, p: u(.6, 1), pan, d }); E.one('plate', { t: u(0, .03), g: .4 + .8 * k, p: u(.6, 1), pan, d }); E.one('body', { g: .7 + k, p: u(.6, .95), pan, d }); E.one('soft', { g: .5 * k, p: u(.6, .9), pan, d }); }
      for (let i = 0; i < 2 + 4 * k; i++) E.one('rivet', { t: u(0, .4), g: u(.07, .18), p: u(.7, 1.3), pan: pan + u(-.3, .3), d }); for (let i = 0; i < 2 * k; i++) E.one('tear', { t: u(0, .3), g: u(.2, .45) * k, p: u(.4, .8), pan, d });
    } else if (e[1] === 'blast') E.smash({ k: clamp(.7 + e[5] * .35, .7, 1.7), d: far(f.cam, e.slice(2, 5)), glass: 1, fire: 1 }); else if (e[1] === 'glass') for (let i = 0; i < min(3, e[2]); i++) E.one('glass', { t: u(0, .08), g: u(.3, .5), p: u(.9, 1.2), pan: u(-1, 1), d: shut || 20 });
    if (this.first !== null && f.t > this.horn) { this.horn = f.t + u(.45, 1.6); E.one('horn', { g: u(.12, .32), p: u(.86, 1.12), pan: u(-1, 1), d: u(14, 60), a: .012 }); }
    E.bed('alarm', this.top && f.t - this.top > 2.2 ? .14 : 0, 1, -1); E.bed('fire', min(1, f.fires) * .3, 1, .5);
  }
}
/* two or more cars and whatever they meet. f.work: kJ of metal bent since the last picture; f.cars: { p, v, slip, hit, fire } */
export class Cars {
  constructor(E) { this.E = E; this.acc = 0; this.last = -9; this.met = false; this.s = 0; this.alarm = 0; }
  step(f, ev, dt) {
    const E = this.E; let run = 0, sk = 0, fire = 0, v0 = 0; f.cars.forEach((c, i) => { const d = far(c.p, f.cam), near = pow(min(1, 11 / max(8, d)), .8); if (c.hit < 0) { run = max(run, near * min(1, c.v / 14)); v0 = max(v0, c.v); } sk = max(sk, min(1, c.slip / 9) * near); fire = max(fire, c.fire * near); if (i < 2) E.bed('car~' + i, c.hit < 0 ? .34 * near * min(1, .25 + c.v / 26) : 0, .62 + c.v / 42 + i * .07, i ? .5 : -.5); }); E.bed('road', .20 * run, .7 + v0 / 70); this.v = max((this.v || 0) * .98, v0);
    this.s += (sk - this.s) * min(1, dt * 14); E.bed('skid', .5 * pow(this.s, 1.2), .95 + .08 * sin(f.t * 5)); E.bed('burn', .4 * fire, .9); E.bed('fire', .28 * fire, 1, .5); this.acc += max(0, f.work); const d = far(f.at, f.cam);
    if (!this.met && (this.acc > 4 || f.first >= 0 && this.acc > 1)) { this.met = true; this.last = f.t; this.acc = 0; E.smash({ k: clamp(this.v / 24, .35, 1.55), d, glass: .8, wide: 1, dry: 1.15 }); }
    else if (this.met && this.acc > 26 && f.t - this.last > .26) { E.smash({ k: clamp(sqrt(this.acc / 260), .25, 1.1), d, glass: .3, dry: 1.8 }); this.last = f.t; this.acc = 0; } else if (this.met) this.acc *= exp(-dt * 1.4);
    if (f.work > .4) { for (let i = 0; i < min(4, ceil(pow(f.work, .5))); i++) E.one('tear', { t: u(0, dt), g: u(.14, .32), p: u(.42, .85), pan: u(-.8, .8), d }); for (let i = 0; i < min(4, ceil(pow(f.work, .4))); i++) E.one('rivet', { t: u(0, dt), g: u(.08, .2), p: u(.7, 1.3), pan: u(-1, 1), d }); if (random() < .5 * dt * 24) E.one('creak', { g: u(.12, .26), p: u(.3, .55), pan: u(-.5, .5), d, a: .02 }); }
    this.g = (this.g || 0) + (min(1, f.scrape / 6) - (this.g || 0)) * min(1, dt * 10); E.bed('grind2', .42 * this.g, .8); for (const [x, y, z, j] of f.drops) E.one(j > 60 ? 'heavy' : 'plate', { t: u(0, dt), g: clamp(j / 220, .06, .5), p: u(.8, 1.3), pan: u(-1, 1), d: far(f.cam, [x, y, z]) });
    for (const e of ev) if (e[1] === 'blast') E.smash({ k: 1.6, d: far(f.cam, e.slice(2, 5)), glass: 1, fire: 1, wide: 1 }); else if (e[1] === 'glass') for (let i = 0; i < 3; i++) E.one(i ? 'glass' : 'pane', { t: u(0, .05), g: u(.3, .55), p: u(.95, 1.25), pan: u(-1, 1), d }); else if (e[1] === 'part') E.one('plate', { t: u(.1, .5), g: u(.25, .45), p: u(.7, 1.1), pan: u(-1, 1), d });
    if (this.met && !this.alarm && f.t - this.last > 1.6) this.alarm = f.t; E.bed('alarm', this.alarm && f.t - this.alarm < 9 ? .09 : 0, 1.03, -1);
  }
}

/* the ship. f.flow: cubic metres a second coming in; f.in: the camera is inside the hull; f.deep: under water; f.jolt: how suddenly everything shook */
export class Ship {
  constructor(E) { this.E = E; this.q = null; this.met = false; this.last = -9; this.ice = 0; this.f = 0; this.blew = 0; this.w = 0; }
  step(f, ev, dt) {
    const E = this.E, q = this.q || f, d = max(6, far(f.cam, f.pos) - 24), near = pow(min(1, 26 / max(26, d)), .6), pop = f.pop - q.pop, tear = f.tear - q.tear, pl = max(0, f.plastic - q.plastic), out = 1 - .7 * f.in; this.q = f; const mean = (f.in ? .62 : .42);
    E.bed('sea', (.30 + .10 * min(2, f.waves)) * out * (1 - .5 * f.deep), .82 + .05 * sin(f.t * .21), -.5); E.bed('sea~2', .20 * out, .62, .5); E.inside(max(f.deep, f.in * .55)); E.bed('shipeng', f.eng * near * mean, .62 + .3 * f.eng, .5); E.bed('wind1', .05 * out, .5);
    if (!this.blew && f.t > 1.2 && f.t < 6) { this.blew = 1; E.one('shiphorn', { g: .8, p: .82, d: min(60, d), a: .08, pan: -.3 }); } if (this.blew === 1 && this.met && f.t > this.met + 9) { this.blew = 2; E.one('shiphorn', { g: .7, p: .8, d: min(70, d), a: .08, pan: .3 }); }
    const rub = f.ice ? min(1, pow((pl + pop * 2e3) / max(.004, dt) / 3e6, .5) + (pl > 0 ? .1 : 0)) : 0; this.ice += (rub - this.ice) * min(1, dt * (rub > this.ice ? 9 : 1.6)); E.bed('grind0', .55 * this.ice * near, .34); E.bed('grind2', .5 * this.ice * near, .30, .5); E.bed('scree1', .26 * this.ice * near, .42, -.5);
    if (f.ice && !this.met) { this.met = f.t; E.smash({ k: clamp(.6 + f.speed / 9, .6, 1.6), d, earth: 1, glass: .25, wide: 1 }); this.last = f.t; } if (this.ice > .1 && random() < this.ice * 9 * dt) E.one('ice', { g: u(.2, .5), p: u(.3, .7), pan: u(-1, 1), d });
    if (f.jolt > .3 && f.t - this.last > .6) { this.last = f.t; E.smash({ k: clamp(.35 + f.jolt, .5, 1.7), d, earth: .6, glass: .5, wide: 1, fire: f.jolt > .8 ? 1 : 0 }); for (let i = 0; i < 6; i++) E.one('splash', { t: u(0, 1), g: u(.3, .7), p: u(.35, .7), pan: u(-1, 1), d }); }
    if (f.parts > q.parts) { this.last = f.t; E.smash({ k: 1.85, d, earth: 1, glass: 1, wide: 1 }); for (let i = 0; i < 8; i++) E.one('tear', { t: i * .22 * u(.6, 1.4), g: u(.5, .8), p: u(.2, .4), pan: u(-1, 1), d, big: true }); }
    bits(E, dt, d * 1.2, pop, tear); /* steel under strain */ const load = min(1, abs(f.list) / 30 + abs(f.trim) / 12) + (this.ice > .1 ? .5 : 0); if (this.met && random() < (.05 + .5 * load) * dt) E.one('creak', { g: u(.25, .6) * (f.in ? 1.2 : .8), p: u(.10, .24), pan: u(-.9, .9), d: f.in ? 12 : d, a: .25, big: load > .7 });
    this.w += (min(1, pow(max(0, f.flow) / 14, .5)) - this.w) * min(1, dt * 2); E.bed('rapids', this.w * (f.in ? .75 : .3) * near, .62 + .2 * this.w, -.5); if (f.sunk && random() < 1.1 * dt) E.one('splash', { g: u(.2, .5), p: u(.3, .6), pan: u(-1, 1), d });
    for (const e of ev) if (e[1] === 'glass') E.one('glass', { g: u(.2, .4), p: u(.8, 1.1), pan: u(-1, 1), d });
  }
}
export const SCENES = { aircraft: Aircraft, train: Train, road: Road, cars: Cars, ship: Ship };
