/* The two railway lines on paper: where the rails go, how steep, what carries them, and what crosses them.
   Plain data, no graphics. track.js turns a plan into a line, land.js shapes the country round it.

   pis      [x, z, R]  corners of the line on the map; each one is rounded with radius R and eased in and out
   grade    [[s, y], ...]  height of the rail at places along the line, joined by slopes with rounded breaks;
            s may be given from the end as a negative number
   works    [{ kind: 'bridge' | 'trestle' | 'tunnel', s0, s1, ... }]
   cross    level crossing: { x, z } a place near it; the road goes through the line there
   branch   [{ s, side, off, len, name }] a siding beside the line, or { s, k, len } a spur that curves away by itself */
export const PLANS = {
  field: {
    id: 'field', name: 'Long Acre', blurb: 'Flat, fast, and one road in the way.', loop: true,
    pis: [[1690, 1010, 880], [1560, -480, 520], [980, -900, 700], [420, -1330, 560], [-760, -1130, 900], [-1640, -700, 620], [-1560, 1010, 600]],
    vmax: 84, cant: .1, y0: 6.2,
    grade: [[0, 6.2], [1900, 6.2], [2700, 8.2], [3900, 6.4], [5200, 9.4], [6400, 5.6], [7400, 6.2]],
    works: [{ kind: 'bridge', x: -1250, z: -900, len: 46, style: 'girder' }],
    cross: { x: 700, z: 1010, dir: [.14, 1], width: 7 },
    halt: { x: 240, z: 1010, len: 130, side: -1, name: 'Little Wending' },
    roads: [
      { pts: [[790, 2040], [800, 1700], [770, 1400], [728, 1210], [711, 1090], [689, 930], [640, 760], [566, 610], [520, 470], [505, 300], [470, 120], [380, -60], [300, -260], [290, -450]], w: 3.3, hard: true, name: 'Station Road' },
      { pts: [[540, 530], [330, 520], [60, 560], [-250, 470], [-600, 520], [-900, 420], [-1130, 180]], w: 2.4, hard: true, name: 'Mill Lane' },
      { pts: [[512, 380], [760, 340], [980, 180], [1150, -120], [1080, -420]], w: 2.4, hard: true, name: 'Far Lane' },
      { pts: [[711, 1090], [560, 1066], [420, 1040], [180, 1036], [60, 1036]], w: 3, hard: false, name: 'Yard road' }],
    branch: [{ x: -400, z: 1010, side: 1, off: 5.2, len: 860, name: 'Goods siding' }],
  },
  mountain: {
    id: 'mountain', name: 'Stavel Pass', blurb: 'Eight kilometres down. Brakes recommended.', loop: false,
    pis: [[-1330, -1500], [-860, -1330, 260], [-900, -800, 240], [-560, -560, 170], [-560, -170, 150], [420, -300, 180], [450, 190, 260], [860, 560, 230], [900, 1130, 165], [470, 1130, 150], [330, 420, 190], [-330, 300, 150], [-440, 760, 170], [-190, 1060, 120], [-520, 1218, 105], [-612, 1496]],
    vmax: 31, cant: .1, y0: 292,
    grade: [[0, 292], [260, 292], [-190, 6.4], [-1, 6.4]],
    works: [
      { kind: 'tunnel', s0: 830, s1: 1010, rise: 34 }, { kind: 'trestle', s0: 1290, s1: 1470, rise: -30, style: 'timber' }, { kind: 'bridge', s0: 2130, s1: 2410, style: 'arch' },
      { kind: 'tunnel', s0: 3440, s1: 3640, rise: 42 }, { kind: 'trestle', s0: 3960, s1: 4300, rise: -44, style: 'steel' }, { kind: 'trestle', s0: 5225, s1: 5605, rise: -27, style: 'timber' },
      { kind: 'tunnel', s0: 6010, s1: 6150, rise: 30 }, { kind: 'trestle', s0: 6440, s1: 6730, rise: -17, style: 'timber' }],
    cross: { s: 5905, dir: [1, -.3], width: 5 },
    halt: { s: 90, len: 120, side: 1, name: 'Stavel Top' },
    roads: [
      { pts: [[-585, 1478], [-600, 1400], [-625, 1320], [-690, 1230], [-720, 1130], [-630, 990], [-560, 830], [-520, 660], [-455, 510], [-368, 458], [-270, 430], [-180, 440], [-120, 560], [-110, 700]], w: 2.3, hard: false, name: 'Lake road' }],
    branch: [{ s: 2870, side: 1, k: 1 / 150, turn: 1.15, g: -.05, len: 300, name: 'Quarry spur', vmax: 8 }],
    quay: 26,   /* metres of quay behind the last buffers; then the lake */
    first: 1380, start: 130,   /* a train begins at the top station */
  },
};
