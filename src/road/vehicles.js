/* Which vehicles are on the road: the car pack of fleet.js, told how the highway likes them.
     fleetFor(seed, { quality }) -> { spec(n, kind?, sub?), view(scene, haze, { max }) } */
import { makeFleet } from './fleet.js';
/* a phone draws the nearest few in full, the rest plainly, and shadows only where they can be told apart */
const LEAN = { phone: { near: 5, mid: 56, nearAt: 8, midAt: 38, shadow: 44, shadowFine: 11, vn: 100e3 } };
export function fleetFor(seed, { quality = 'high' } = {}) {
  const F = makeFleet(seed, { quality: { phone: 'medium', low: 'low' }[quality] || 'high' });
  return { spec: (n, kind, sub) => sub ? F.sub(sub, n) || F.spec(n) : kind ? F.of(kind, n) : F.spec(n), view: (s, h, o) => F.view(s, h, { ...o, tune: LEAN[quality] }) };
}
