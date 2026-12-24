/* Which vehicles are on the road: the car pack of fleet.js, told how the highway likes them.
     fleetFor(seed, { quality }) -> { spec(n, kind?, sub?), view(scene, haze, { max }) }      kind 'box' as a stand-in: ?boxes   */
import { makeFleet } from './fleet.js';
export function fleetFor(seed, { quality = 'high' } = {}) {
  const F = makeFleet(seed, { quality: { phone: 'medium', low: 'low' }[quality] || 'high' });
  return { spec: (n, kind, sub) => sub ? F.sub(sub, n) || F.spec(n) : kind ? F.of(kind, n) : F.spec(n), view: (s, h, o) => F.view(s, h, o) };
}
