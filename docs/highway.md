# Highway

Eight lanes of rush hour, four each way, with nothing but a grassy ditch between them. Several hundred vehicles flow in from both ends and drive sensibly until something goes wrong. Then they do not.

Code: `src/road/`. `sim.js`, `lay.js`, `drivers.js`, `failures.js`, `loose.js`, `folk.js` and the vehicle generator run without a browser.

## What the player gets

- **Traffic**: density from Sunday to bank holiday, speed limit from 36 to 94 mph, both adjustable while it runs.
- **Failures**: 27 of them, from a flipped car to a meteor. Every one warns the drivers who can see it, and if nothing has come of it after some seconds a nearby driver makes sure that it does (`start()` in `failures.js`, `S.fate`).
- **Touch**: flip, shove, burst a tyre, stop dead, detonate. Without the tool, a tap picks the vehicle to follow.
- **Cameras**: the same as in every mode, see [cameras.md](cameras.md). The director follows the front of the chain reaction; *Impact* and *Impact, drone* work out who is about to meet whom and are there first; *Blame* is one long shot that goes from whoever hits to whoever is hit. A camera of your own can stand beside the road or ride on a vehicle.
- **Replay** with marks and frame stepping, a claim form, and the emergency services of the flying maps.

## How it works

| File | Role |
|---|---|
| `lay.js` | Shape of the land as plain functions of position; slip roads; what stands beside the road |
| `sim.js` | `Sim`: the traffic, the rigid bodies, the crumpling, the contacts |
| `drivers.js` | Seven styles of driver: what they see, how late, and which wrong thing they do |
| `failures.js` | Failures and touch tools |
| `loose.js`, `folk.js` | Torn-off parts and small cargo; people without seat belts |
| `fleet.js` and the files it names | The car pack: generator, bodies, trailers, loads, drawing. See the comment at its top |
| `vehicles.js` | Connects the car pack to the mode |
| `highway.js` | Sky, road, city edge, trees, signs and lamps |
| `road-fx.js` | Smoke, sparks, tyre marks; crumbs of glass, whose whole flight is worked out at birth and played by the graphics chip from the clock |
| `road-tape.js` | Recorder; writes old states back into the simulation's own arrays |
| `cams.js`, `cam-host.js` | The free camera; the highway as the shared camera crew (`src/cams`) sees it: vehicles, sight lines, what will collide |
| `road-ui.js`, `main.js` | Markup and styles; the mode itself |

A vehicle is in one of these states: `LANE` (follows the road and the car in front, costs next to nothing), `BODY` (a rigid body on sprung wheels with a friction circle for each tyre), `SLEEP` (at rest until hit again), `FIXED` (lamps, signs, piers, until they break off). `promote()` and `demote()` change between the first two.

**Crumpling.** Every vehicle hangs on a cage of up to 48 points. Contact boxes and outline points are bound to the cage, so a crumpled car is crumpled for the others too. A contact can only push as hard as the weaker structure bears (`Y`, in newtons); what is left over becomes a dent, shared out by strength, and a dented spot gets harder (`hard()`). Crush depth, crash time and energy loss follow from that one rule.

**Before the accident** (`S.hot` is false) nobody is caught out by ordinary traffic. Afterwards drivers only sample the road now and then, and follow the last picture they have.

## Checks

```sh
./test/road.sh                      # all of these side by side
node test/road.mjs quiet 3 4        # a minute of traffic without an accident, for each seed
node test/road.mjs brake            # same seed, same accident; stopping distances; head-on crashes
node test/road.mjs pile 1 4         # random pileups: no invalid numbers, nothing clamped
```

`node docs/tools/forecast.mjs` compares what the Impact cameras expect with what then happens.

`node tools/road/test.mjs` checks the car pack by itself, and `node tools/road/serve.mjs` opens a showroom of it.

`?cars=640` sets the number of vehicle slots, for measuring. Trailers need a slot of their own.

In a page opened with `?manual&app=road`, `window.__road` offers `tick(dt)`, `fail(key)`, `S`, `G`, `V`, `tape`, `setCam`, `setTs`, `watch()`, `leave()`, `help()`, `report()` and `ready()`, which waits until all vehicle meshes are built. `&seed=5` repeats the same traffic.

## Known gaps

- The deer and the balls are seen by the drivers, but do not push large vehicles.
- Contacts are felt with 30 outline points for each body. Two thin edges can pass through each other a little.
- Fire spreads by distance alone, and does not melt or weaken anything.
- Replays of the highway cannot be saved to a file.
- Without module workers the vehicle meshes are built on the main thread, one a frame: 1 to 4 ms each, 10 to 18 ms for the finest level. The Android app has not been tried.
- Not measured on a phone or on a real graphics card yet.
