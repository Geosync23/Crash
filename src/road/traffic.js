/* How much traffic there is, and what kind of people are in it. Plain numbers; sim.js, drivers.js and failures.js look things up here.

     TRAFFIC  the notches of the setting 'Traffic' (gfx.v.cars), lowest first: { name, cars, dense, duty }
              cars    vehicle slots that are certainly enough for it, trailers included       dense  1 is the spacing the road has always had
              duty    the share of the road that is occupied. Below 1 traffic comes in bunches with a stretch of empty road between them: inside a
                      bunch people drive closer than usual, so what goes wrong there still has company, with far fewer vehicles to work out and draw
     of(n)    a notch, as options for new Sim({ ... })
     bunch(S, x, side)   metres of empty road from here to the next bunch, 0 inside one. Bunches move along with the traffic
     herd(S, x, side)    and stay together by this factor on the speed people want
     MOODS    'careful', 'normal' (exactly the drivers there were before there was a choice), 'reckless' (what the game starts with):
              T, fast, react, lapse   factors on headway, speed, reaction time, moments of looking elsewhere       share  of each style of driver
              well    how often the right thing is done, against the wrong ones          pack    vehicles set closer when a road is filled
              stop    the best a truck's brakes can do, m/s2; Infinity: as good as a car's
              see     how far up the road somebody else's accident unsettles people, m       nerve  how likely that is
              crowd   when a failure picks its victim: how much company behind it is worth
              soon    share of the usual time after which a nearby driver makes sure something comes of it      least  victims it takes to leave it at that
              merge   1: more room when coming in from a slip road, and nobody moves over into the lane those people need
              wary    1: a minute after the last mishap those who arrive have seen it from afar and come up slowly */
import { LAY } from './lay.js';
const { min, max } = Math;
export const TRAFFIC = [
  { name: 'Sunday', cars: 190, dense: 1.35, duty: .34 },
  { name: 'Quiet', cars: 230, dense: 1.25, duty: .46 },
  { name: 'Light', cars: 280, dense: 1.15, duty: .62 },
  { name: 'Busy', cars: 330, dense: 1.05, duty: .8 },
  { name: 'Rush hour', cars: 360, dense: 1, duty: 1 },
  { name: 'Holiday weekend', cars: 560, dense: 1.45, duty: 1 }];
export const of = n => TRAFFIC[max(0, min(TRAFFIC.length - 1, n | 0))];
export const MOODS = {
  careful: { name: 'Careful', T: 1.2, fast: .95, react: .8, lapse: .6, share: [1.8, 1, .4, .6, 1, .4, .6], well: 1.8, pack: 1, stop: Infinity, see: 75, nerve: .42, crowd: 0, soon: 1, least: 2, merge: 1, wary: 1 },
  normal: { name: 'Normal', T: 1, fast: 1, react: 1, lapse: 1, share: [1, 1, 1, 1, 1, 1, 1], well: 1, pack: 1, stop: Infinity, see: 75, nerve: .42, crowd: 0, soon: 1, least: 2, merge: 0, wary: 0 },
  reckless: { name: 'Reckless', T: .8, fast: 1.06, react: 1.2, lapse: 1.5, share: [.6, .9, 1.6, 1.2, .9, 1.6, 1], well: .6, pack: 1, stop: 5.4, see: 100, nerve: .5, crowd: 1, soon: .6, least: 6, merge: 1, wary: 1 } };
const row = S => LAY.hill && S.duty < .7 ? 560 : 280, pace = S => .88 * S.limit * S.cond.pace; /* from the front of one bunch to the front of the next, m (little traffic on two lanes instead of four: longer bunches, further apart); how fast they come, m/s */
const place = (S, x, side) => { const s = x * side - S.time * pace(S) + (side > 0 ? 0 : row(S) * .45); return ((s % row(S)) + row(S)) % row(S); };
export function bunch(S, x, side) { if (S.duty >= 1) return 0; const at = place(S, x, side); return at < S.duty * row(S) ? 0 : row(S) - at; }
/* what keeps a bunch together: those ahead of its middle dawdle, those behind hurry. A factor on the speed they want */
export function herd(S, x, side) { let d = place(S, x, side) - S.duty * row(S) / 2; if (d > row(S) / 2) d -= row(S); return max(.78, min(1.25, 1 - d / row(S) * 1.1)); }
