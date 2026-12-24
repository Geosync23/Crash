/* Where a flight starts, and who else is about. plan(id, ctx) returns null for the usual flight, or
   { main: Flight options, second?: { opts, how, at?: {x, z}, dist? }, say }.  The second aircraft is flown by its own crew;
   `how` tells Traffic (intruder.js) what they are doing wrong: 'cross', 'swerve', 'headon' or 'block'. */
export const SCENES = [
  { id: 'usual', name: 'In flight', hint: 'Already airborne. You choose what goes wrong.' },
  { id: 'land', name: 'Landing', hint: 'On final approach, wheels down.' },
  { id: 'takeoff', name: 'Take-off', hint: 'Lined up, brakes on, optimism high.' },
  { id: 'cross', name: 'Crossing runways', two: true, hint: 'Two runways, one intersection, two clearances.' },
  { id: 'swerve', name: 'Parallel runways', two: true, hint: 'Two aircraft on parallel approaches. One picks the wrong runway.' },
  { id: 'headon', name: 'Same runway', two: true, hint: 'Both ends of it. At once.' },
  { id: 'block', name: 'Runway incursion', two: true, hint: 'Somebody is taxiing across.' },
];
export const HEIGHTS = [[0, 'Usual'], [1500, '5,000 ft'], [3000, '10,000 ft'], [6000, '20,000 ft']];
const APP = { light: 2300, a320: 3300, dolphin: 900 };
const meet = (a, b) => { const c = Math.cos(a.heading), s = Math.sin(a.heading), C = Math.cos(b.heading), Z = Math.sin(b.heading), dx = b.x - a.x, dz = b.z - a.z, k = (dx * Z - dz * C) / (c * Z - s * C); return { x: a.x + c * k, z: a.z + s * k, a: k, b: (dx * s - dz * c) / (c * Z - s * C) }; };
const along = (r, d, off = 0) => ({ x: r.x + Math.cos(r.heading) * d - Math.sin(r.heading) * off, z: r.z + Math.sin(r.heading) * d + Math.cos(r.heading) * off });
export function plan(id, { world, craft, rival, pilots, height, rr, manual }) {
  const R = Object.fromEntries(world.runways.map(r => [r.id, r])), A = world.runways[0], B = world.runways[1], C = world.runways[2], base = { pilots }, far = APP[craft.id] || 2300;
  if (id === 'usual') return { main: { ...base, start: 'air', heading: 0, alt: Math.min(height || rr(...craft.alt), craft.id === 'dolphin' ? 2500 : 6000), x: world.map === 'city' && !height ? 450 - craft.cruise * rr(7, 13) : rr(...world.def.start?.x || [-1900, -200]), z: world.map === 'city' ? 40 + rr(-90, 90) : rr(...world.def.start?.z || [-130, 130]) } };
  const heli = craft.id === 'dolphin', land = { ...base, start: 'approach', runway: A, dist: far }, go = { ...base, start: 'takeoff', runway: A };
  if (id === 'land') return { main: { ...land, runway: Math.random() < .6 ? A : B }, say: 'Cleared to land.' };
  if (id === 'takeoff') return { main: { ...go, runway: Math.random() < .6 ? A : B }, say: 'Cleared for take-off.' };
  const two = { pilots: 'try' };
  if (heli && id !== 'swerve') { /* a helicopter does not roll: it sets down exactly where somebody else is going */
    const X = id === 'cross' ? meet(A, C) : along(A, 520), spot = { ...along({ ...A, heading: A.heading }, 0), ...A, x: X.x - Math.cos(A.heading) * 60, z: X.z - Math.sin(A.heading) * 60 }, side = Math.random() < .5 ? 1 : -1, s = along(A, 520, -side * 62);
    return { main: { ...land, runway: spot }, second: { how: id === 'block' ? 'block' : 'cross', at: X, opts: id === 'cross' ? { ...two, start: 'takeoff', runway: C } : id === 'headon' ? { ...two, start: 'takeoff', runway: A.back, dist: A.len - 520 - 330 } : { ...two, start: 'taxi', x: s.x, z: s.z, heading: A.heading + side * Math.PI / 2, speed: 8 } }, say: SCENES.find(q => q.id === id).hint };
  }
  if (id === 'cross') { const X = meet(A, C); return { main: Math.random() < .5 ? land : go, second: { how: 'cross', at: X, opts: { ...two, start: 'takeoff', runway: C } }, say: 'Tower: both of you are cleared.' }; }
  if (id === 'swerve') return { main: { ...land, dist: far + 200 }, second: { how: 'swerve', to: A, opts: { ...two, start: 'approach', runway: B, dist: far + 200 + B.x - A.x } }, say: 'Tower: one of you is on the wrong runway.' };
  if (id === 'headon') { const gap = heli ? 500 : 1050; return { main: go, second: { how: 'headon', opts: { ...two, start: 'takeoff', runway: A.back, dist: A.len - gap - 24 } }, say: 'Tower: traffic is opposite direction. Same runway.' }; }
  if (id === 'block') { const land_ = Math.random() < .6, d = heli ? 120 : land_ ? rr(420, 560) : rr(420, 620), side = Math.random() < .5 ? 1 : -1, X = along(A, d), s = along(A, d, -side * 62); return { main: land_ && !heli ? land : go, second: { how: 'block', at: X, opts: { ...two, start: 'taxi', x: s.x, z: s.z, heading: A.heading + side * Math.PI / 2, speed: 8 } }, say: 'Tower: hold short. Tower: I said hold short.' }; }
  return null;
}
