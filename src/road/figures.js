/* People as ten jointed pieces, for seats, saddles and the tarmac. No three.js.
     figure(seat) -> { pose, look, parts:[{ name, c, h, m, up, joint }] }
   c = centre and joint = socket on the parent, both in vehicle coordinates; h half size; up = parent index (-1 torso).
   Masses add up to 75 kg. Order: torso, head, then right and left upper arm, forearm, thigh, shin. */
const SKIN = ['#f0c8a4', '#d9a273', '#a86f45', '#6f452b', '#e6b48c', '#87593a'], HAIR = ['#2a1c14', '#6b4427', '#c59a55', '#141210', '#8d8f8f', '#7d2f1c'];
const TOP = ['#e9ebe8', '#2f4d66', '#7a3b46', '#4d6350', '#c9a24b', '#3c3f46', '#b9c6cf', '#d9603b', '#6b4b8a', '#2f7d74', '#f2d5dc', '#a3a83f'], LEG = ['#24303d', '#3a3a3c', '#54483a', '#1f2224', '#5d6b7a'];
const LEATHER = [['#17181a', '#d3121a'], ['#17181a', '#e9e9e6'], ['#2b4fa8', '#f1f1ee'], ['#c7d916', '#17181a'], ['#7a1f1f', '#17181a'], ['#e07b1a', '#1c1d20']];
export const NAMES = ['Torso', 'Head', 'Right upper arm', 'Right forearm', 'Right thigh', 'Right shin', 'Left upper arm', 'Left forearm', 'Left thigh', 'Left shin'];

export function figure(s) {
  const i = s.who || 1, bike = s.ride, k = bike ? 'ride' : s.driver ? 'drive' : 'sit', lean = bike === 'sport' ? .72 : bike === 'cruiser' ? -.02 : bike ? .3 : -.16, size = s.driver ? .97 + i % 7 * .012 : i % 9 === 0 ? .74 : .92 + i % 11 * .012;
  const sn = Math.sin(lean), cs = Math.cos(lean), up = (x, y, z) => [x * cs + y * sn, y * cs - x * sn, z]; // along the spine
  const P = [], at = v => [s.x + v[0] * size, s.y + v[1] * size, s.z + v[2] * size];
  const put = (n, a, b, r, m, parent) => { const c = [0, 1, 2].map(q => (a[q] + b[q]) / 2); P.push({ name: NAMES[n], c: at(c), h: [0, 1, 2].map(q => (Math.abs(a[q] - b[q]) / 2 + r) * size), a: at(a), b: at(b), r: r * size, m: m, up: parent, joint: at(a) }); };
  const hip = [0, .06, 0], neck = up(0, .5, 0), head = up(lean > .5 ? .06 : .015, .66, 0);
  P.push({ name: NAMES[0], c: at(up(0, .25, 0)), h: [.13 * size, .29 * size, .2 * size], a: at(hip), b: at(neck), r: .13 * size, m: 34, up: -1, joint: at(hip) });
  P.push({ name: NAMES[1], c: at(head), h: [.1 * size, .13 * size, .09 * size], a: at(neck), b: at(head), r: .1 * size, m: 5, up: 0, joint: at(neck) });
  for (const g of [1, -1]) {
    const o = g > 0 ? 2 : 6, sh = up(0, .44, .2 * g);
    const el = k === 'drive' ? [sh[0] + .17, sh[1] - .22, .27 * g] : k === 'ride' ? [sh[0] + .17, sh[1] - .17, .34 * g] : [sh[0] + .06, sh[1] - .27, .24 * g];
    const hand = k === 'drive' ? [.43, .33, .15 * g] : k === 'ride' ? (s.grip ? [(s.grip[0] - s.x) / size, (s.grip[1] - s.y) / size, s.grip[2] * g / size] : [.5, .28, .32 * g]) : [.3, .12, .12 * g];
    put(o, sh, el, .046, 2.8, 0); put(o + 1, el, hand, .036, 2, o);
    const h = [0, .02, .09 * g], kn = k === 'ride' ? [.36, s.ride === 'cruiser' ? .12 : .02, .2 * g] : [.44, .06, (k === 'drive' ? .13 : .1) * g];
    const drop = Math.max(-.42, Math.min(-.2, (s.floor ?? s.y - .36) + .06 - s.y)), ft = k === 'ride' ? (s.ride === 'cruiser' ? [.62, -.28, .22 * g] : [.1, -.36, .2 * g]) : [k === 'drive' ? .74 : .56, drop, .11 * g];
    put(o + 2, h, kn, .07, 8.2, 0); put(o + 3, kn, ft, .05, 5, o + 2);
  }
  const L = LEATHER[i % 6];
  return { pose: k, size, look: { skin: SKIN[i * 5 % 6], hair: HAIR[i * 7 % 6], long: i % 3 === 1, top: bike ? L[0] : TOP[i % 12], leg: bike ? L[0] : LEG[i % 5], trim: bike ? L[1] : '', helmet: bike ? (i % 2 ? L[1] : L[0]) : '', hat: !bike && i % 13 === 0 ? TOP[(i + 3) % 12] : '', short: i % 2 === 0 }, parts: P };
}
