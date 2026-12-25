# Highway

Eight lanes of rush hour, four each way, with nothing but a grassy ditch between them. Several hundred vehicles flow in from both ends and drive sensibly until something goes wrong. Then they do not.

Code: `src/road/`. `sim.js`, `lay.js`, `drivers.js`, `failures.js`, `loose.js`, `folk.js` and the vehicle generator run without a browser.

## What the player gets

- **Traffic**: six notches from *Sunday* to *Holiday weekend* (a phone has the first five), speed limit from 36 to 94 mph. The amount is a graphics setting (`gfx.v.cars`), shown here and under More > Graphics > World. It applies at once as long as nothing has happened, otherwise to those who arrive from then on.
- **Drivers**: careful, normal, reckless. The game starts with reckless.
- **Conditions**: dry, wet after rain, snow plowed (banks along the shoulders) and unplowed. Each has its own grip on road and land, rolling drag, pace and distance (`CONDS` in `lay.js`); drivers adapt a little, not enough. Changing it starts a new rush hour.
- **Stretches**: six places along the road (`ZONES`), with and without sound barriers, and with a shallow ditch or a concrete half pipe that throws cars into the oncoming lanes. Choosing one moves the camera, and the next failure happens there.
- **Failures**: 28 of them, from a flipped car to a meteor. Every one warns the drivers who can see it, and if nothing has come of it after some seconds a nearby driver makes sure that it does (`start()` in `failures.js`, `S.fate`).
- **Touch**: flip, shove, burst a tyre, stop dead, detonate. Without the tool, a tap picks the vehicle to follow.
- **Cameras**: the same as in every mode, see [cameras.md](cameras.md). The director follows the front of the chain reaction; *Impact* and *Impact, drone* work out who is about to meet whom and are there first; *Blame* is one long shot that goes from whoever hits to whoever is hit. A camera of your own can stand beside the road or ride on a vehicle.
- **Replay** with marks and frame stepping, a claim form, and the emergency services of the flying maps.

## How it works

| File | Role |
|---|---|
| `lay.js` | Shape of the land as plain functions of position; slip roads; what stands beside the road |
| `sim.js` | `Sim`: the traffic, the rigid bodies, the crumpling, the contacts |
| `drivers.js` | Seven styles of driver: what they see, how late, and which wrong thing they do |
| `traffic.js` | The notches of traffic, the bunches it comes in, the three kinds of drivers: plain numbers |
| `failures.js` | Failures and touch tools |
| `loose.js`, `folk.js` | Torn-off parts and small cargo; people without seat belts |
| `fleet.js` and the files it names | The car pack: generator, bodies, trailers, loads, drawing. See the comment at its top |
| `vehicles.js` | Connects the car pack to the mode |
| `highway.js` | Sky, road, city edge, trees; snow and wetness; chooses which trees and grass are worth drawing |
| `fixtures.js` | Lamps, signs, gantries, overpass, advertising and sound barriers: one material, one sheet of lettering, five meshes |
| `road-fx.js` | Smoke, sparks, tyre marks; crumbs of glass, whose whole flight is worked out at birth and played by the graphics chip from the clock |
| `road-file.js` | Replays as files, checked on opening like everything a stranger sends |
| `road-tape.js` | Recorder; writes old states back into the simulation's own arrays |
| `cams.js`, `cam-host.js` | The free camera; the highway as the shared camera crew (`src/cams`) sees it: vehicles, sight lines, what will collide |
| `road-ui.js`, `main.js` | Markup and styles; the mode itself |

A vehicle is in one of these states: `LANE` (follows the road and the car in front, costs next to nothing), `BODY` (a rigid body on sprung wheels with a friction circle for each tyre), `SLEEP` (at rest until hit again), `FIXED` (lamps, signs, piers, until they break off). `promote()` and `demote()` change between the first two.

**Crumpling.** Every vehicle hangs on a cage of up to 48 points. Contact boxes and outline points are bound to the cage, so a crumpled car is crumpled for the others too. A contact can only push as hard as the weaker structure bears (`Y`, in newtons); what is left over becomes a dent, shared out by strength, and a dented spot gets harder (`hard()`). Crush depth, crash time and energy loss follow from that one rule.

**Before the accident** (`S.hot` is false) nobody is caught out by ordinary traffic. Afterwards drivers only sample the road now and then, and follow the last picture they have.

**How bad it gets** (`traffic.js`, measured with `docs/tools/pileup.mjs`). Pileups used to become large, but late: in the first twelve seconds, which is what people watch, a third of the runs came to nothing. The causes, and what *reckless* does about them:

- Drivers came at long, even distances, so few of them arrived. They now keep four fifths of the distance and drive 6 % faster; there are more tailgaters and weavers, fewer who do everything right, and all react a fifth later.
- A failure picked a victim without looking whether anybody was behind it, although the comment said so. `company()` counts them.
- Trucks stopped like cars. Now 5.4 m/s2 is the best they can do.
- Hardly anybody was unsettled by an accident more than 75 m ahead, and the nearby driver who makes sure that something comes of it (`S.fate`) was late and satisfied with two victims.

Nothing about a single crash was touched: metal, bounce, roll and blasts are what they were. *Normal* gives bit-identical traffic and crashes to those before there was a choice.

**Little traffic.** Below *Rush hour* traffic comes in bunches (`duty`, `bunch()`, `herd()`): closer together inside, empty road between. Failures look for a bunch, also those that belong to a place, like the deer (`AHEAD` in `failures.js`). So a pileup stays one with half the vehicles.

**Slip roads.** Whoever finds no gap must be able to stop at the line, and nobody moves over into a lane somebody is about to come into (`mood.merge`). Before, one quiet road in twenty had an accident of its own within 90 seconds.

**Which side.** An accident makes only its own carriageway nervous (`S.heat(side)`). The other one drives on until a vehicle or a load reaches it, or, rarely and late, until somebody stares too long (`gape()`).

**Barriers** are 4 m panels. They bend and crack while they stand (`give`, `crack`) and fall when a blow passes `hold`. Standing ones are looked up by place (`walls()`), so they cost nothing until something comes near.

**For cameras**: `S.forecast(seconds)` lists the likeliest collisions of the next 0.3 to 3 s, best first, as `{ a, b, t, x, y, z, speed, mass }`; `b` is -1 for a barrier. It draws straight lines, and its first guess comes true about half the time. `S.impacts` holds the last few hundred hits as `{ t, x, y, z, e, dv, a, b }`. `S.wallStands(x, side)` tells whether a barrier would block the view.

**Counting.** At quality `phone` in an upright picture, during a pileup: about 49 draw calls and 0.25 to 0.33 million triangles. Trees have two shapes, only the nearest 26 are full and cast shadows; noise in the shaders comes from one small picture; vehicles that lie still are neither posed nor uploaded; resolution drops only when the graphics chip is what holds things up, and the setting is remembered.

## Checks

```sh
./test/road.sh                      # all of these side by side
node test/road.mjs quiet 3 4        # a minute of traffic without an accident, for each seed
node test/road.mjs brake            # same seed, same accident; stopping distances; head-on crashes
node test/road.mjs sides            # trouble stays on its side, except at the half pipe; forecast against what happened
node test/road.mjs pile 1 4         # random pileups: no invalid numbers, nothing clamped
```

The cameras add their own, broader search to `S.forecast` (`cam-host.js`): together three of four predictions come true and three of four hard hits are known in time.

`node docs/tools/pileup.mjs` plays failures over many seeds and prints how bad they get, how soon, and how many come to nothing; `notch=2`, `mood=normal`, `fails=all` and more are explained at its top.

`node docs/tools/forecast.mjs` compares what the Impact cameras expect with what then happens.

`node tools/road/test.mjs` checks the car pack by itself, and `node tools/road/serve.mjs` opens a showroom of it.

`?cars=640` sets the number of vehicle slots, for measuring. Trailers need a slot of their own.

In a page opened with `?manual&app=road`, `window.__road` offers `tick(dt)`, `fail(key)`, `S`, `G`, `V`, `tape`, `setCam`, `setTs`, `watch()`, `leave()`, `help()`, `report()` and `ready()`, which waits until all vehicle meshes are built. `&seed=5` repeats the same traffic.

## Known gaps

- The deer and the balls are seen by the drivers, but do not push large vehicles.
- Contacts are felt with 30 outline points for each body. Two thin edges can pass through each other a little.
- Fire spreads by distance alone, and does not melt or weaken anything.
- A saved replay needs the same version of the car pack: vehicles are stored as numbers and rolled again.
- Snow does not pile up in front of wheels, and tracks off the road show only where something slid.
- The camera on the bank can end up behind a sound barrier.
- Without module workers the vehicle meshes are built on the main thread, one a frame: 1 to 4 ms each, 10 to 18 ms for the finest level. The Android app has not been tried.
- The figures above were counted with software rendering; frame rates on a phone have not been measured.

**Flip a semi** (`tip`): trailer and tractor are thrown onto their side and the driver brakes. The hitch now passes roll on: past a few degrees a trailer that goes over takes its tractor along, in every crash. `node docs/tools/tip.mjs [seeds]` checks it without graphics.
