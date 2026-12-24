/* Which vehicles are on the road. One place to change when the real ones arrive.
     fleetFor(seed, { quality }) -> { spec(n, kind?), view(scene, haze, { max }) }                                            */
import { makeFleet } from './standin.js';
import { view } from './standin-view.js';
export function fleetFor(seed, o) { const F = makeFleet(seed, o); F.view = view; return F; }
