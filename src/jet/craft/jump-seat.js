/* The cabin crew's fold-down seats: a back pad and harness on the wall, and a separate pan that folds up once nobody sits on it (stewards.js).
     crewSeat(at, x, y, z, yaw, o)   x, y, z: the seat reference point of whoever sits on it; yaw 0 looks forward; o: { hold, kit: 'cabin' | 'winch' } */
import { addTypes, COL as C, box, cyl, pad } from '../debris.js';
const grey = '#2d3b42', strap = '#a3281f';
addTypes({
  jumpseat: [.08, .44, .23, [pad(-.03, 0, 0, .05, .9, .46, '#c9c4b8', .015, .55), pad(.012, -.09, 0, .07, .5, .4, grey, .025, .75), pad(.012, .3, 0, .08, .17, .3, grey, .03, .75), ...[1, -1].map(s => box(.052, -.02, .11 * s, .008, .5, .035, strap, .6)), ...[1, -1].map(s => cyl(-.01, -.4, .19 * s, .02, .02, .06, C.steel, 8, 'z', .3, .9)), box(.0, -.43, 0, .03, .03, .4, C.steel, .35, .8)]],
  jumppan: [.2, .04, .2, [pad(0, 0, 0, .39, .07, .4, grey, .025, .75), box(0, -.045, 0, .36, .02, .36, C.steel, .4, .8), box(.185, -.03, 0, .02, .03, .3, C.dark, .5), ...[1, -1].map(s => box(-.02, -.075, .15 * s, .3, .05, .02, C.steel, .4, .8))]],
});
export function crewSeat(at, x, y, z, yaw = 0, { hold = 1.1, kit = 'cabin' } = {}) {
  const c = Math.cos(yaw), s = Math.sin(yaw), put = (t, u, v, o) => at(t, x + u * c, y + v, z - u * s, yaw, 'cabin', { hold, ...o }); put('jumpseat', -.225, .32, {}); put('jumppan', .02, -.115, { pan: true }); put('dummy', 0, 0, { who: 'Cabin crew', kit });
}
