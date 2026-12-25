// What does the free camera follow after a break-up, and does it jump? Crashes one aircraft with every failure over several seeds, without
// graphics, and looks at the rule in src/jet/follow.js the way the game does: sixty pictures a second.
//
//   node docs/tools/lead.mjs <light|a320|dolphin> [seeds] [failures, comma] [seconds after impact]
//   OLD=1 in front: the point the free camera followed before, the densest heap of scraps, to compare
//
// switches: how often another piece was chosen (or, OLD, how often the place leapt by more than 4 m).  jump: the farthest the point went in one
// picture beyond what the piece itself did, in metres.  share: how much of the sheet metal is followed at the end.  back: is the choice at each
// moment the same when the record is played backwards, at uneven speed?
globalThis.matchMedia = () => ({ matches: false });
const root = new URL('../../src/jet/', import.meta.url), load = f => import(new URL(f, root)); let q = 1; Math.random = () => { q = q + 0x6D2B79F5 | 0; let t = Math.imul(q ^ q >>> 15, 1 | q); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const [, , id = 'light', seeds = '3', only = '', secs = '6'] = process.argv, shell = await load('shell.js'), { Soil } = await load('soil.js'), { Lead, follow, tethered } = await load('follow.js'), craft = (await load(`craft/${id}.js`)).default, OLD = !!process.env.OLD, RT = 1 / 60;
const pile = S => { const X = [], Z = []; let bn = -1, b; for (let i = 0; i < S.nn; i += 24) { const x = S.p[i * 3], z = S.p[i * 3 + 2]; let n = 0; for (let k = 0; k < S.nn; k += 8) if (Math.abs(S.p[k * 3] - x) < 9 && Math.abs(S.p[k * 3 + 2] - z) < 9) n++; if (n > bn) { bn = n; b = [x, z]; } } return b; }, median = (S, k) => { const L = []; for (let i = 0; i < S.nn; i += 6) L.push(S.p[i * 3 + k]); return L.sort((a, b) => a - b)[L.length >> 1]; };
let worst = 0, sum = 0, runs = 0, most = 0, bad = 0, small = 0;
for (const what of only ? only.split(',') : Object.keys(craft.fails)) { let why = [], sw = [], jump = 0, share = [], cab = 0, n = 0, back = true;
  for (let seed = 1; seed <= +seeds; seed++) {
    q = seed; shell.srand(seed); const J = craft.build(), S = J.S, soil = new Soil(() => 0); S.ground = { max: 3, soil, height(x, z, n, k) { const h = soil.at(x, z); if (n) { const l = 1 / Math.hypot(soil.gx, soil.gz, 1); n[k] = -soil.gx * l; n[k + 1] = l; n[k + 2] = -soil.gz * l; } return h; } };
    const F = new craft.Flight(J, S.ground), y = (craft.alt[0] + craft.alt[1]) / 2; for (let i = 0; i < S.nn; i++) { S.v[i * 3] = craft.cruise; S.p[i * 3 + 1] += y; } F.alt = y; F.lane = 0; F.onGone = () => soil.place(F.pos[0] + 285, F.pos[2], 1, 0);
    if (OLD) tethered(F); const L = new Lead(); L.begin(S, F, craft); let hit = -1, drawn = 0, was = null, tick = 0, at = -9, cnt = -1, leaps = 0, midT = -9, heap = null; const begin = Math.round(1 / S.h), log = [];
    while (S.time < 60) {
      if (tick === begin) F.fail(what); if (tick % 8 === 0) F.step(8 * S.h); S.step(); tick++; if (F.gone && hit < 0) hit = S.time; if (hit >= 0 && S.time > hit + +secs) break; if (what && hit < 0 && S.time > 45) break;
      if (tick % 20 === 0 && S.tears !== cnt && S.time - at > .08) { cnt = S.tears; at = S.time; if (OLD) follow(F, J, S); { const no = L.no; L.look(S, S.time); if (L.no !== no) why.push(`${seed}: ${hit < 0 ? 'in the air' : (S.time - hit).toFixed(1) + ' s'}${no ? '' : ', cockpit down to ' + (L.left * 100).toFixed(0) + '%'}`); } }
      if (S.time - drawn < RT) continue; const dt = S.time - drawn; drawn = S.time; soil.tick(S.time); S.ev.length = 0; F.state(); let p, v;
      if (OLD) { p = F.pos.slice(); v = F.vel; if (hit >= 0 && S.time > hit + 1.6) { v = [0, 0, 0]; let m = [median(S, 0), median(S, 2)]; if (S.time > hit + 3) { if (S.time - midT > .5) { midT = S.time; heap = pile(S); } m = heap; } p = [m[0], .8, m[1]]; } } else { p = L.at(S, S.time, dt, !was); v = L.mean(S.v, L.list[L.i].n, S.nn); }
      if (was) { const d = Math.hypot(...p.map((x, k) => x - was.p[k] - (v[k] + was.v[k]) / 2 * dt)); if (d > jump) jump = d; if (OLD && d > 4) leaps++; } was = { p, v }; log.push([S.time, L.piece]);
    }
    n++; const u = S.pieces(), root = L.last.map(n => u[n]).sort((a, b) => a - b)[L.last.length >> 1]; let a = 0; for (let i = 0; i < S.nt; i++) if (u[S.t[i * 3]] === root) a += S.area[i]; share.push(a / L.all); if (L.nose) cab++; sw.push(OLD ? leaps : L.list.at(-1).piece); if (L.list.length > most) most = L.list.length;
    /* the record again, from the end, in steps of any length */ for (let i = log.length - 1; i >= 0; i -= 1 + i % 5) { L.at(S, log[i][0], .03, false); if (L.piece !== log[i][1]) back = false; } S.release?.();
  }
  runs += n; for (const x of sw) sum += x; worst = Math.max(worst, jump); if (OLD) back = true; if (!back) bad++; small += share.filter(x => x < .12).length; console.log(what.padEnd(11), 'switches', sw.join(' ').padEnd(2 * +seeds), ' jump', jump.toFixed(2).padStart(6), 'm  share', share.map(x => (x * 100).toFixed(0).padStart(3) + '%').join(' '), ' cockpit kept', cab + '/' + n, why.join('; '), back ? '' : ' NOT THE SAME BACKWARDS');
}
console.log(`${id}: ${runs} crashes, ${(sum / runs).toFixed(2)} switches each, largest jump ${worst.toFixed(2)} m, longest record ${most}, ${bad} differ backwards, ${small} end on less than 12%`);
