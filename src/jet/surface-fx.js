// What an impact throws up when the ground is not soil. e: one of the shell's events, e[8] the surface (1 tarmac, 2 rock,
// 3 snow, 4 water, 8 building, 9 parked aircraft). Returns true when nothing else should be drawn for it.
import { SCRAP, CLOD, GLASS } from './debris.js';
const R = Math.random, rr = (a, b) => a + (b - a) * R(), GREY = [.36, .35, .34], STONE = [.40, .36, .32], SNOW = [.93, .95, 1], CONC = [.52, .50, .47], SPRAY = [.95, .97, 1];
let busy = 0, was = 0;
export function impact(e, sp, { puff, bits, sparks, world, time, log }) {
  const [k, x, y, z, vx, vy, vz, a, s] = e; if (k !== 2 && k !== 3) return false; if (time !== was) { was = time; busy = 0; } const hard = k === 2, big = hard ? Math.min(1, a / 14) : 0, soil = world.soil;
  if (s === 1 || s === 2) { // bare metal on something harder than it is
    if (soil.live) soil.scuff(x, z, hard ? .5 : .32); if (sp > 7) sparks.burst(x, y + .05, z, vx * .85, hard ? 2.5 : 1.3, vz * .85, (hard ? 6 : 4) + Math.min(12, sp * .14) * R() | 0, hard ? 6 : 3.5); if (sp > 6 && busy++ < 5 && R() < .55) puff(0, x, y + .15, z, vx * .3 + rr(-1, 1), rr(.4, 1.6), vz * .3 + rr(-1.5, 1.5), rr(.25, .6), { c: s === 1 ? GREY : STONE, life: rr(.6, 1.5), grow: .9, a: .22 }); if (hard && a > 5 && R() < .3) bits.add(s === 2 ? CLOD : SCRAP, x, y + .1, z, vx * rr(.3, .8) + rr(-4, 4), rr(2, 6), vz * .6 + rr(-4, 4), rr(.03, .1), 20); return true; }
  if (s === 3) { if (soil.live) soil.scuff(x, z, hard ? .6 : .45); const n = hard ? 1 + Math.min(3, a * .25) : 1; for (let i = 0; i < n && busy < 16; i++, busy++) if (sp > 3) puff(0, x + rr(-.4, .4), y + .3, z + rr(-.4, .4), vx * rr(.15, .5) + rr(-2, 2), rr(1.5, 4 + big * 7), vz * rr(.15, .5) + rr(-2, 2), rr(.5, 1.3), { c: SNOW, life: rr(1.4, 3.6), grow: rr(1, 1.9), a: .5 }); return true; }
  if (s === 8 || s === 9) { if (busy++ < 9 && sp > 2) puff(0, x, y, z, vx * .2 + rr(-2, 2), rr(0, 3), vz * .2 + rr(-2, 2), rr(.5, 1.3), { c: s === 8 ? CONC : GREY, life: rr(1.2, 3), grow: rr(.8, 1.5), a: .42 }); sparks.burst(x, y, z, vx * .5, 2, vz * .5, 4 + R() * 6 | 0, 6); if (R() < .4) bits.add(s === 9 ? SCRAP : R() < .3 ? GLASS : CLOD, x, y, z, vx * rr(.2, .7) + rr(-4, 4), rr(0, 6), vz * rr(.2, .7) + rr(-4, 4), rr(.05, .2), 18); return true; }
  if (s === 4) { // water: tall sheets at speed, a slap when it lands flat, and a ring or a wake left behind
    const n = sp < 7 ? 0 : hard ? 1 + Math.min(3, a * .16) : R() < .4 ? 1 : 0; for (let i = 0; i < n && busy < 14; i++, busy++) puff(2, x + rr(-.6, .6), y + .2, z + rr(-.6, .6), vx * rr(.25, .75) + rr(-3, 3), rr(1.5, 4) + Math.min(17, a * .55 + sp * .08) * R(), vz * rr(.2, .6) + rr(-4, 4), rr(.4, 1) + Math.min(.8, a * .03), { c: SPRAY, life: rr(.9, 2.2), grow: rr(.7, 1.5), a: hard ? .55 : .3 });
    if (world.sea && busy < 13) { const r = 1.4 + Math.min(3, a * .1), q = hard ? -Math.min(1.8, a * .07) : 0, f = hard ? .5 + Math.min(1, a * .05) : .22; log(() => { if (!world.sea) return; if (q) world.sea.disturb(x, z, r, q, vx * .12, vz * .12); world.sea.foam(x, z, r, f); }); } return true; }
  return false;
}
