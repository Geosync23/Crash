# Highway

Two maps: the flat one, described first, and [the hill road](#the-hill-road). Eight lanes of rush hour, four each way, with nothing but a grassy ditch between them. Several hundred vehicles flow in from both ends and drive sensibly until something goes wrong. Then they do not.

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
| `lay.js` | Shape of the land as plain functions of position; slip roads; what stands beside the road; hands out whichever of the two maps is in use |
| `hill.js`, `hill-*.js` | The hill road, see below |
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

After a minute those who arrive have seen the wreck from afar and come up slowly (`wary`); a new failure starts the clock again.

| 29 failures, 3 seeds each, 30 s | before | now |
|---|---|---|
| vehicles involved after 12 s | 15.5 | 26.3 |
| hard blows (over 6 m/s in a tenth of a second) in the first 12 s | 4.3 | 7.9 |
| vehicles involved after 30 s | 103 | 102 |
| on their side or roof, on the other carriageway, in the air | 23.6, 2.2, 0.9 | 25.0, 1.7, 1.0 |
| runs that come to nothing | 16 % | 0 % |

Nothing about a single crash was touched: metal, bounce, roll and blasts are what they were. *Normal* gives the same traffic and, for the same seed, the same crashes as before there was a choice, bit for bit, except for two faults that were mended (below).

**Little traffic.** Below *Rush hour* traffic comes in bunches (`duty`, `bunch()`, `herd()`): closer together inside, empty road between. Failures look for a bunch, also those that belong to a place, like the deer (`AHEAD` in `failures.js`). So a pileup stays one with half the vehicles.

**Slip roads.** Whoever finds no gap must be able to stop at the line, and nobody moves over into a lane somebody is about to come into (`mood.merge`). Before, one quiet road in twenty had an accident of its own within 90 seconds.

**On the hill** the same settings apply. Rush hour, ten failures, 3 seeds each: 9.9 vehicles involved after 12 s before and 16.0 now, 49 and 89 after 30 s, runs that come to nothing 50 % and 10 %. More of it spills over the double yellow line (2.2 and 6.4 vehicles), because more goes wrong. With *Busy* 20 % come to nothing. Below that the bunches are twice as long there and twice as far apart, or two lanes would hold too few cars (*Sunday* 27 %, *Quiet* 20 %, *Light* 7 %, five failures, 3 seeds). `pileup.mjs zone=hill` and `road-cost.mjs zone=hill` measure it.

**What it costs.** The simulation is the largest part, before drawing. Whatever is below was found with `docs/tools/road-cost.mjs`, which imitates a phone in the real page (processor slowed four times, drawing by software and therefore only counted):

- `level()`: a body on flat, hard road asks for the ground once every few meters instead of for each of its points in each step.
- Heaps trembled for ever, so that thirty cars were still being worked out two minutes later. Whatever has not left its spot for three seconds lies down (`settle()`, also in `loose.js`: torn-off mirrors).
- Sleeping trucks went on tugging at their trailers, and vehicles more than 5 m up in the air alarmed the wrong carriageway by a leftover note. These are the two faults.
- Only the used part of a changed row goes to the graphics chip (`touch()` in `fleet-view.js`): 110 to 210 KB a picture in a pileup instead of 220 to 850.

Milliseconds of the test machine for one second of simulation, old and new side by side, means of six accidents:

| | quiet | 10 to 20 s after | 30 to 40 s | 80 to 90 s |
|---|---|---|---|---|
| before | 38 | 83 | 170 | 83 |
| now, same traffic and drivers | 37 | 82 | 143 | 41 |
| now, *Busy* and reckless: what a phone starts with | 33 | 78 | 148 | 38 |
| now, *Sunday* and reckless | 17 | 41 | 54 | 43 |

So the peak itself is only a sixth cheaper; it consists of contacts between bodies (`pair()`, `solve()`). What helps a slow phone there is less traffic.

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
- The figures above were counted with software rendering and a slowed-down desktop processor; frame rates on a phone have not been measured.
- In very dense traffic two buses can still touch where the slip road meets the street above.

**Flip a semi** (`tip`): trailer and tractor are thrown onto their side and the driver brakes. The hitch now passes roll on: past a few degrees a trailer that goes over takes its tractor along, in every crash. `node docs/tools/tip.mjs [seeds]` checks it without graphics.
