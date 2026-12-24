/* What can go wrong. Each entry: button, claim line, remark, price, what it does. `T` is the mode's own toolbox:
     { train, L (line), G, note, claim, mark, shake, rr, want(v) }      fire(k) returns false when it does not apply just now */
const pick = a => a[Math.random() * a.length | 0];
export const FAILS = {
  fast: ['Too fast', 'Speed, excessive', ['The next corner has opinions.', 'The timetable has been overtaken.'], 0, T => { T.notch(4); T.train.drive = 'run'; let m = 1e9; for (let d = 80; d < 1500; d += 20) m = Math.min(m, T.L.tip ? T.L.tip(T.train.lead.s + d, 1.75) : 1e9); T.train.want = Math.max(T.train.v * 1.3, Math.min(m * 1.14, 125)); T.train.power = 4.5; }],
  brakes: ['Brakes fail', 'Brakes, absent', ['The brake handle is now ornamental.'], 85000, T => { T.train.brakeA = 0; T.train.nobrake = true; T.train.drive = 'off'; }],
  asleep: ['Driver asleep', 'Driver, resting', ['The driver is resting his eyes. Both.', 'The driver has nodded off at full power.'], 0, T => { T.train.drive = 'run'; T.train.want = T.train.top * 1.35; T.train.power = 1.8; T.G.asleep = true; }],
  rail: ['Broken rail', 'Rail, 1 off', ['A length of rail has gone home early.'], 9000, T => T.tear('gap', 3.2)],
  buckle: ['Buckled rail', 'Track, no longer straight', ['The rails have expanded their horizons.'], 22000, T => T.tear('buckle', 14)],
  wash: ['Washed-out track', 'Embankment, missing', ['The ground under the track has other plans.'], 140000, T => T.tear('washout', 16)],
  part: ['Coupling parts', 'Coupling, parted', ['The train is now two trains.'], 18000, T => { const L = T.train.links.filter(l => l.on); if (!L.length) return false; const l = L[Math.random() * L.length | 0]; l.weak = -1; T.train.part(l, 'failed'); }],
  axle: ['Axle breaks', 'Axle, in two', ['One wheel has started its own company.'], 31000, T => { const c = T.train.cars.filter(q => !q.soft); if (!c.length) return false; const q = pick(c.slice(0, 3)); T.train.derail(q, Math.random() * 2 | 0, 'axle'); }],
};
export const LIST = Object.entries(FAILS).map(([k, f]) => [k, f[0]]);
export function fire(k, T) { const f = FAILS[k]; if (!f || f[4](T) === false) return false; T.mark(f[0]); T.claim(f[1], f[3]); T.note(pick(f[2])); return true; }
