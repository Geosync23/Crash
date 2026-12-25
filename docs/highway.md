# Highway

Two maps: the flat one, described first, and [the hill road](#the-hill-road). Eight lanes of rush hour, four each way, with nothing but a grassy ditch between them. Several hundred vehicles flow in from both ends and drive sensibly until something goes wrong. Then they do not.

Code: `src/road/`. `sim.js`, `lay.js`, `drivers.js`, `failures.js`, `loose.js`, `folk.js` and the vehicle generator run without a browser.

## What the player gets

- **Traffic**: density from Sunday to bank holiday, speed limit from 36 to 94 mph, both adjustable while it runs.
- **Conditions**: dry, wet after rain, snow plowed (banks along the shoulders) and unplowed. Each has its own grip on road and land, rolling drag, pace and distance (`CONDS` in `lay.js`); drivers adapt a little, not enough. Changing it starts a new rush hour.
- **Stretches**: six places along the road (`ZONES`), with and without sound barriers, and with a shallow ditch or a concrete half pipe that throws cars into the oncoming lanes. Choosing one moves the camera, and the next failure happens there.
- **Failures**: 28 of them, from a flipped car to a meteor. Every one warns the drivers who can see it, and if nothing has come of it after some seconds a nearby driver makes sure that it does (`start()` in `failures.js`, `S.fate`).
- **Touch**: flip, shove, burst a tyre, stop dead, detonate. Without the tool, a tap picks the vehicle to follow.
- **Cameras**: the same as in every mode, see [cameras.md](cameras.md). The director follows the front of the chain reaction; *Impact* and *Impact, drone* work out who is about to meet whom and are there first; *Blame* is one long shot that goes from whoever hits to whoever is hit. A camera of your own can stand beside the road or ride on a vehicle.
- **Replay** with marks and frame stepping, a claim form, and the emergency services of the flying maps.

## How it works

| File | Role |
|---|---|
| `lay.js` | Shape of the land as plain functions of position; slip roads; what stands beside the road; hands out whichever of the two maps is in use |
| `hill.js`, `hill-*.js` | The hill road, see below |
| `sim.js` | `Sim`: the traffic, the rigid bodies, the crumpling, the contacts |
| `drivers.js` | Seven styles of driver: what they see, how late, and which wrong thing they do |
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

`node docs/tools/forecast.mjs` compares what the Impact cameras expect with what then happens.

`node tools/road/test.mjs` checks the car pack by itself, and `node tools/road/serve.mjs` opens a showroom of it.

`?cars=640` sets the number of vehicle slots, for measuring. Trailers need a slot of their own.

In a page opened with `?manual&app=road`, `window.__road` offers `tick(dt)`, `fail(key)`, `S`, `G`, `V`, `tape`, `setCam`, `setTs`, `watch()`, `leave()`, `help()`, `report()` and `ready()`, which waits until all vehicle meshes are built. `&seed=5` repeats the same traffic.

## The hill road

Two lanes up and two down on a hillside: 1.7 km between two tunnels, 118 m of climb, seven per cent and less in the two hairpins. Nothing but a double yellow line in the middle, a rock face on one side, a guardrail and a long way down on the other. The legs lie above each other, so whatever leaves the upper road can end on the slope, against a tree, in the valley or on the road below. Chosen like any other stretch, by Map or in the main menu (*Hill road*, *Hairpin*, *Runaway ramp*); `?zone=hill` opens there. The flat map stays the default.

**A place is (s, d), not x.** The road doubles back, so x does not say where on it one is. `s` is metres along the centre line, uphill, 0 in the middle; `d` metres to the right of it. `along(x, z)`, `across(x, z)`, `spot(s, d)` and `dirAt(s)` in `lay.js` translate, and on the flat map `along` is simply x. In the simulation `S.sx(i)` and `S.sd(i)` give both for a body. `S.scene.x`, `S.mx`, `S.fogs[].x`, `S.ghosts[].x` and `X.x` are places along the road; `S.impacts`, events and slicks are places in the world. Code that works with the road uses these and never x.

`setMap('flat' | 'hill')` exchanges what `lay.js` exports (live bindings, so importers notice nothing). It is called between two simulations only.

| File | Role |
|---|---|
| `hill.js` | The line, heights, hillside, ramp, lay-by, what stands there. Ground is read from squares of 16 m, worked out when first asked for |
| `hill-sim.js` | What `sim.js` and `drivers.js` do differently there: bends, grades, rails, no brakes |
| `hill-failures.js` | Failures that differ there, and two that only exist there |
| `hill-view.js` | Drawing: a ribbon along the road, a coarser net round it, tunnels, rails, trees, boulders |
| `hill-cam.js`, `hill-main.js` | What the cameras, the emergency services and the claim form need to know |

- **Traffic**: bends limit the speed (`VMAX`, 0.49 g), with braking in good time; heavy trucks crawl uphill by their weight and hold back coming down. The speed limit is stored apart (58 mph at first). Traffic averages 35 mph, about 39 between the bends; the queues behind the hairpins hold it down, not the limit.
- **Gravity**: drivers hold the hill with the pedals (`foot()`). Whoever has no brakes, or is out, does not. 
- **Brakes fail** takes the heaviest vehicle coming down that has some road ahead of it and a hairpin below. The driver finds the wrong pedal, passes what can be passed, sometimes against the traffic, and does not brake after a hit either; the wheels smoke. Above the upper hairpin some steer for the gravel ramp. `hill.mjs star brakes`, 20 seeds: top speed 58 mph, 34 vehicles involved after 25 s, always five or more, somebody beyond the rail in 75 % and the truck itself in 55 %. *Missing rail*: somebody over in 80 %.
- **Guardrail**: pieces of 4 m that hold a scrape, bend, and tear out with their posts; the next ones then hold less. `node docs/tools/hill.mjs rail`: a sedan at 45 mph is held at 12 degrees and stopped among torn posts at 20; at 60 mph and 25 degrees it goes through, and so do trucks and buses. Everything torn out stays where it lands.
- **Trees and boulders** a vehicle can reach are solid (`give`, looked up by place). Trees break off and lie where they fall.
- **Failures** that differ: *Over the edge* takes the place of the ditch, *Merging bus* leaves the lay-by, *Brakes fail* and *Runaway wheel* go downhill. Only here: *Rockslide* and *Missing rail*.
- **Cameras**: heights count from the level of the road (`level()`), so that a camera beside the drop hovers over the valley; `ground()` keeps the lens clear of rock faces.

`node docs/tools/hill.mjs quiet | rail | star <key> [from] [to] | fail <key | all> [seeds]` checks it without graphics: no invalid numbers, nothing below the ground, no energy from nowhere.

Counted at quality `phone` in an upright picture, both maps in the same run: hill 50 to 54 draw calls and 0.14 to 0.19 million triangles, flat map 45 to 49 and 0.18 to 0.34. Script about the same, 2 to 4 ms a picture.

Gaps: fuel does not run downhill; the wet patch of a slick is drawn as a circle; forecasts are straight lines and therefore poorer in bends; fire engines stay near the road and do not climb down to a wreck in the valley, crews on foot do if the slope allows it.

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
