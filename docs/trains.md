# Trains: design

A new mode next to Cars, aircraft and Ship. Choose a train, a speed notch and a place, set it going, then make something go wrong. Everything
is simulated: sheared bodies, flying cargo, passengers as ragdolls, long debris fields, then the rescue scene and the claim form.

## What the player gets
- **Trains** (inspired by real types, invented names and liveries): *bullet train* (long nose, welded aluminium, fast), *commuter train*
  (steel, 4 to 6 cars, many doors), *light rail* (2 to 3 short articulated sections, low floor), *freight* (locomotive plus mixed wagons: box,
  tank, flat with containers, open hopper with coal or gravel, car carrier, logs). Clear windows; detailed interiors and people inside.
- **Speed**: notches (Stop, quarter, half, full, too fast), changed while running. Brakes, horn, doors.
- **Places**: *Field* (nearly flat farmland, a line with real curves and a level crossing: most of the chaos happens there) and *Mountain*
  (steep grades, sharp curves, tunnels, a steel bridge, tall curved trestles). Later: the city map.
- **Failures**: too fast for the curve, brakes fail (run away downhill), broken rail, buckled rail, points thrown under the train, coupling
  parts, coupling will not part, wheel or axle breaks, hot axle box, bomb on board, tank wagon leaks and burns, load shifts, driver asleep,
  rockfall, landslide, washed-out track, bridge pier gives way, crosswind, head-on with another train, rear-end collision, wagon left on the line.
- **The crossing**: choose what stands on it: car, bus (empty), fuel tanker, cow (walks off unharmed when it can), lorry with something silly,
  piano, caravan; gates that work or do not. Press again for more.
- **Cameras**: Director (Classic, Action, Wide), free with tracking on or off, cab, inside each car, window, on the bogie, crossing, trackside,
  drone, helicopter. Tapping an active camera shows its next view.
- Same as elsewhere: Auto speed with slow motion at impacts, speed buttons that do not start a paused replay, replay with marks, frame stepping,
  save and load, touch mode, physics settings where they make sense, rescue scene that grows, dry insurance humour.

## Structure (src/train/)
| File | Owner | Content |
|---|---|---|
| `track.js` | rails | the line as a curve: position, direction, cant, curvature, grade, kind; crossings, points, signals; headless |
| `line-look.js` | rails | rails, sleepers, ballast, bridges, trestles, tunnels, overhead line, crossing, stations: drawing and solid shapes |
| `places.js` | rails | the two places: terrain, vegetation, buildings, light, camera spots |
| `body.js` | cars | car bodies as `Shell` (src/jet/shell.js): riveted or welded sheet that dents, shears and tears |
| `fleet.js`, `fleet-*.js` | cars | the trains: shapes, paint, interiors, cargo, prices |
| `sim.js` | cars | a train on a track: bogies, wheels, couplers, buffers, brakes, derailment, contact, sleeping and waking cars; headless |
| `failures.js` | cars | the list above |
| `main.js`, `train-ui.js` | cars | the mode: scene, loop, cameras, effects, replay, claim form |

### Track interface (both sides rely on this; keep it exactly)
```js
const L = new Track(place)            // no rendering, no three.js
L.length                              // metres; L.loop: true when the end meets the start
L.at(s, o)                            // o = { p:[x,y,z] centre between the rail heads, t:[..] forward, u:[..] up incl. cant, r:[..] right, k: curvature 1/m
                                      //  (+ = to the right), g: grade, v: line speed m/s, kind: 'ground'|'cut'|'bank'|'bridge'|'trestle'|'tunnel' }
L.near(x, y, z, hint)                 // -> { s, side, up }: nearest point of the line, distance to the right and above the rail
L.crossing                            // { s, p, dir:[x,z] road direction, width }
L.points                              // [{ s, len, to: Track, open }]  branches
L.breaks                              // [{ s, kind:'gap'|'buckle'|'washout', len }]  filled in by failures; the sim reads it
L.start                               // s where a run begins, so that the first event is 15 to 25 seconds away at full speed
GAUGE = 1.435
```
The ground object handed to the sim is the same as for aircraft: `height(x,z)`, `heightN`, `kind`, `over`, `soil`, plus `solids.contact(shell)` for
bridge decks and parapets, tunnel walls, embankment walls and buildings.

### Windows
`pane-edge.js` listens while car-paint.js paints the relief and writes the distance to the nearest edge of glass into its alpha channel; car-skin.js cuts sheet, shadow and pane there. Painters need not list windows: whatever is painted in GLASS or VOID counts, and whatever is painted over it later is taken off again. Known shapes are listed at the top of the file; a new kind of path needs a line there.

### Physics
- A car body is a `Shell` of 500 to 900 nodes. Undisturbed cars run as rigid bodies on two bogies (cheap); a car wakes to full soft-body when the
  load on it passes a limit, and sleeps again when it lies still. Aim: ten cars awake at once on a desktop, five or six on a phone.
- Wheels stand on the rails through springs. Flange force and wheel unloading decide derailment (a Nadal-like limit), so too much speed in a curve
  tips or climbs by itself. After that the bogie ploughs ballast and soil and may be torn off.
- Couplers and buffers have slack, strength and climb: cars telescope, jack-knife and ride up over each other.
- Nothing disappears. Debris is `Bits`; seats, cargo and people are `Cargo` items (src/jet/debris.js, people.js).

### Staying on the rails
A flange climbs when the sideways push exceeds what the load on *that* rail allows (`LIMIT.nadal`). A car coupled the other way round (`dir` -1) has its own right
over the left rail, so the load must be read from the other side; missing that once let reversed, top-heavy wagons leave the track by themselves in fast curves.
`node docs/tools/trainline.mjs <train> <field|mountain> <notch> <first mix> <last mix>` drives whole lines and reports any derailment without a failure. Run it after every change to sim.js.

### Rules learned from crashes
- What belongs to a wreck that becomes rigid again (`harden`): only what lies near it. A lost bogie counted in would pull the centre of mass into the air, and the car would sink through the ground.
- A train that hits something or has a crumpled car brakes (`halt`, `first`); the claim form comes when it stands. `astray` is the acceleration of cars that have come away.
- Loose fragments: `tame()` limits their speed, and separately how fast they go up.
- A passenger thrown out in the moment of waking up has no limbs in place yet (`fresh`): `Load.free` starts them at the body.
- Contents are kept in by `Load.keep`, bay by bay. The swept hull walls of the aircraft (`walls.js`) are switched off for cars: they cost 15 to 45 % more and did the same work twice.
- Thin things beside the line are in `solids.posts`, not `solids.list`. `solids.cut(a, b)` tests a straight line exactly.
- A failure that needs a certain place skips ahead (`near` in main.js) if that place is far away.
- On phones: simpler bogies, cushions, stones and scraps, no shadows from small loose things, and inside parts cast none beyond 16 m.

### Loads that meet (strays.js)
Inside its own wagon a load looks after itself (freight-loads.js). What has fallen out meets the loads of other wagons and other wagons themselves in `strays.js`, once a picture. Only things of 60 kg or .42 m and more, and coal; coal does not bother with coal and takes turns. A thing is a rod with round ends, sorted along x to find neighbours; a wagon or container is a row of boxes between its rings, wherever those are still whole. Sheet metal gives way, a wagon in one piece does not. A thing asleep on another wakes when that one leaves. Measured on this machine with phone settings: .2 to .6 ms a picture on average, 3 to 12 ms at worst. `THROUGH=1` with trains.mjs counts what ended up inside something else (26, 5 and 26 things before in three freight wrecks, 5, 0 and 1 after); `APART=1` switches it off for comparison.

### Track that comes apart (track-bits.js, damage.js)
Rails and sleepers in place are drawn from the line texture; loose ones are things of their own in `track-bits.js`. The rule: **a piece may only leave the texture by becoming a thing** (`pull` for five or three metres of one rail, `lift` for sleepers), and a thing may only be made by leaving the texture. When all are handed out (56 rails and 130 sleepers on a phone, 96 and 240 otherwise) the track stays where it is, bent. So nothing vanishes and the hole matches the heap. Only on a fallen bridge whatever is left over is taken away, because it would hang in the air.
- They used to vanish for four reasons: a store of 14 rails that was used round and round, only every fifth metre torn out became a piece, sleepers were switched off without a piece, and pieces fell through the ballast because they only knew the field below it. `under(x, z, y, N)` now gives the height of field, bed, deck or platform; bridge parts and stones use it too.
- A rail is bent on the graphics chip, each slot in its own way, and lies on ten points of that bent shape. Pieces are one more load for `strays.js`, so they meet wagons, cargo and each other. At rest they cost nothing.
- A missing length is cut out of the rail dot by dot in the shader, not by moving corners. Wires of a fallen mast hang from the next masts and lie on the ground.
- In the replay: `pose().bits`, eight numbers a piece, blended between two pictures; also in replay files.

### How cars bend, tear and roll
`RULES` in sim.js and `law`, `tough` in the fleets.
- What made cars dissolve on flat ground was the earth itself: at the aircraft's values (`q`, `rho`) it pushed back on a single dug-in corner with up to 10 tonnes, more than a seam holds, so every corner that caught was pulled out of its car. Now 70 kPa and little more with speed.
- Wear (`wear`) is slower, tears run on less (`zip`) and weaken less of what lies ahead (`run`), sheets stretch further (`e`). `tough` lifts the tearing limit but not the bending limit: more warping, not more stiffness.
- Rolling: a car on its side glided broadside at 100 km/h without turning over, since only friction (.42) held its lower edge. `trip()` lets that edge push a wall of earth: only sideways, only on soil, unevenly along the way. It takes speed away and never adds any.
- Going right over: a train lies down while it still races along its own length (20 m/s forward, 2 to 4 sideways), so sideways grip alone never turned it further; taking the couplings away changed nothing. `bank()` lets the edge a leaning car stands on run up something, and its speed becomes roll. The energy is taken from the speed, at most twice per car, not above 160 km/h, not on a hillside (gravity does it there, and help only broke the cars up), and only on nodes that still belong to the car. `trip()` now and then catches hard, and a coupling lets go when one car is really turning over (`twisted`). Cars turned past 120 degrees after a broken rail at full speed: commuter 0 % before, about 30 % after; the bullet train as before. In 0.31 and 0.32 this did not work in the game: `ground.height` there wants an array for the normal, the ground of the measuring tools does not, and a bent car on the track bed found no edge to turn on. After measuring, always play the final version in the game (`rail.mjs`, count cars with `m[4] < -.3`).
- `node docs/tools/measure.mjs [copy of the game] [trains] [n] [kinds]` plays the same crashes and prints sheet in the largest piece, pieces of 5 % and more, tears and degrees rolled. Compare two copies before and after a change; `LAW='{"wear":2e-4,"fb":1.1}'` tries other values. The tools use the real diggable soil since 0.28; without it the cars looked far tougher than they were in the game.

Share of a car's sheet in its largest piece, and cars past 120 degrees, before and after 0.28 (4 runs each):

| | flat, too fast | full speed | mountain bend | off a bridge |
|---|---|---|---|---|
| commuter | 25 to 71 %, 40 to 55 % | upright | 69 to 94 %, 42 to 35 % | 37 to 52 %, 30 to 30 % |
| bullet | 19 to 53 %, 42 to 58 % | 23 to 87 %, 46 to 50 % | 47 to 86 %, 63 to 35 % | 27 to 37 %, 71 to 67 % |
| light rail | 18 to 83 %, 75 to 33 % | upright | 37 to 85 %, 25 to 0 % | 25 to 40 %, 8 to 17 % |
| freight | 56 to 63 %, 51 to 60 % | 93 to 93 %, 8 to 4 % | 66 to 70 %, 51 to 58 % | 33 to 52 %, 32 to 17 % |

### Replays as files (train-file.js)
Save is in the replay's bar; *Export file* and *Load file* are in the menu under Replays. The train is not stored but built again: `set.plan = { seed, few, list, two }`, with every
car, load and crossing object made inside `seeded()`. Code that decides which seats, people or loads exist must therefore ask `Math.random()` at that moment and never
keep a copy of the function from start-up. Everything else is differences, squeezed; about a third of the recording in memory.
A file is something a stranger sent: `unpack` and `install` check every kind, size, index and number, and nothing is changed until all of it is right.
Whatever a replay shows must be plain data: events are `soil`, `mark` and `fell`, and functions cannot be stored. A file from the other place waits in IndexedDB (`parked`) while the page loads that place.

### Touch mode (hand.js)
`Hand` is the aircraft's `Touch` over all cars, plus Uncouple, Rail and Blast, which `handAct` in main.js carries out. A touched car is woken, stays soft while it is handled
(`tried`), and the train brakes. While the hand is on, *Start over* keeps the free camera.

### Rescue at the wreck (rescue-train.js)
Driving, walking, queues, medics, tape and late arrivals are the aircraft's own code (`jet/rescue*.js`, `evac.js`), unchanged. The train adds:
- `TrainWays`: all cars laid end to end are one long cabin with a running measure `x` at even steps; every car is one or more sections. Ways out: sliding doors whose frame kept its
  shape, torn ends, a window where a section has no door left, and what the crews cut open.
- `CarToll`: the jolts of everybody aboard, for a car in one piece too. `TrainEvac`: people keep their own figures (`sp`, `sq` on their parts; `load.walk` makes `Load.sync` show them there).
- `footing()`: the world as a walker finds it, with ballast and bridge decks. The lake counts only when the wreck lies in it.
- The centre is the train, not what it hit, which may lie half a mile back. Crews come by the country's own roads; fences are taken down where they come through.
- `seal()` closes free pockets between wreckage on the walking maps: whoever lies there is reached from the nearest place one can really walk to. The map spans all cars and everybody who fell off on the way.
- The Rescue camera (`Cams.helpers`) takes what `rescue.view` proposes and goes round it until no wreckage (`among`), bush, wall or vehicle is in the way. The Director uses it for 14 of every 27 seconds once the wreck lies still.
- Planning takes at most 2 ms of a picture (`work`, `pump`, `TrainEvac.step`), 5 ms if it is not done after five seconds.
- `TrainEye` gives the shared director (jet/rescue-view.js) the wreckage of all cars.
- In the mountain lake the aircraft's boats and helicopter come; `planSea` picks the open water they start from. A runaway gets there by itself: at the end of the line the rails end.
- A building recipe for barn.js needs a roof at least 10 cm high: less gives sheets without size, a mass of NaN, and a wreck full of broken numbers.
- The claim form is a button while there is something to watch and opens by itself once `settled`.
- Live only: `pause()` clears the scene for a replay and brings everybody back. The recording ends when the crews are called and goes on if the wreck is touched.

Many injured: whoever is hurt but can walk (harm under .8) gets up when a stretcher sets off nearby and goes along to the gathering place, up to four at a time, from inside a car through the same door once the stretcher is out (`TrainCare.along`, `p.helped`). The walking map lets people through woods. "Too fast" with the commuter: 21 still waiting 210 s after the call before, 1 now; head-on 1 after 120 s.

### Tests
- `trains.mjs <train> [n] [seed]` random crashes; `FAIL=`, `PLACE=`, `NOTCH=` choose. `trains.mjs all cross` every train against every crossing object, each in its own process:
  an object once worked only because the commuter had been loaded before.
- `trainline.mjs` whole lines without a failure.

### Cameras and rock
Along a tunnel the ground used by the physics is an open slot, while the hill is drawn closed. `Cams.hid(x, y, z, r)` therefore asks the drawn hill, the bore and the solids.
While the train is in a tunnel every outside view moves into the bore (`bore()`); elsewhere `free()` brings a hidden camera nearer until it stands in the open. A seat in a car that ends up in rock hands over to a view from outside (`sees()`).

### Reuse
Shell, solver, soil, debris, people, tape, replay files, smoke and fire, rescue, wood (trees), barn and building (breakable houses), sight, frames
stepper, vol. If something there needs an option, add it so that aircraft results stay bit for bit the same.

### The fleet
Each train is two files: `fleet-*.js` (figures: outline, rings, masses, bogies, strengths; runs headless) and `*-look.js` (`LOOK`: paint, furniture, people, what hangs
under and stands on it). `look-kit.js` holds what they share: anchoring, windows, curved panels, gangway hoods, people on their feet, `light()` for small devices.
A new train is registered with one entry in `FLEET` in `main.js`.

| Train | Files | Cars | Notes |
|---|---|---|---|
| Commuter | `fleet-commuter.js`, `commuter-look.js` | 4 to 6 | the pattern for the others |
| Bullet, "Premature Express" | `fleet-bullet.js`, `bullet-look.js` | 4 to 8 | the nose is `nose()`, which bends the plain outline; joints run along the car, so it opens in strips. `CHIN` is the apron round the front bogie |
| Light rail, "Dawdle Line" | `fleet-lrv.js`, `lrv-look.js` | 2 or more sections | floor at 40 cm, sections of 9 to 10 m, standing passengers |
| Freight, "Eventual Freight" | `fleet-freight.js`, `wagons.js`, `freight-look.js`, `freight-items.js`, `freight-loads.js` | 12 to 16, 9 on phones, up to 28 with `?cars=` | put together afresh every time the train is chosen |

Options a train may set, all optional; without them everything is as for the commuter train:

| Where | Option | Meaning |
|---|---|---|
| `SPEC[kind]` | `law` | tearing and rubbing rules on top of `RULES` in `sim.js` |
| `SPEC[kind]` | `seat(E, key)` | places for the cameras that ride along, in place of `SEAT` in `cams.js` |
| `SPEC[kind]` | `tone` | colours inside: 1 violet carpet, 2 cheerful, 3 planks, 4 steel, both dark, 5 planks with lamps (`car-skin.js`) |
| `LOOK` | `Load` | a class in place of `Load` for what the cars carry |
| `TRAIN` | `lead` | seconds before the first event at which a run begins, else 19 |
| item in `cargo()` | `stand`, `reach` | the person stands; one hand up |
| item in `cargo()` | `out: true` | stands outside the body: worth a shadow and seen from afar. Set by `outside(at)` in `look-kit.js`; the commuter train does not use it yet |

Paint with a roughness below .09 counts as glass and below .03 as an opening. Lamps and shiny surrounds must stay above that.

**Triangles:** a seat stays under 300, small things around 60. People are by far the largest part of a passenger car; `src/people/crowd.js` picks the level of detail for each of them.

### Freight
- `consist(n)` draws the wagons: always one absurd load (yacht, pineapple, church organ, garden gnome), always an open hopper, a caboose, two diesels from 14 vehicles on.
  A kind is written `type:variant`, for example `flat:logs`, `tank:milk`, `boxes:1`. Kinds that look alike share a sheet of paint (`PAINT`).
- **Containers** and the **upper deck** of the car carrier are more sheets in the wagon's own shell, tied on by beams (twist locks, posts). They dent, tear and fly off.
- **Loads** are items in one draw call per wagon, like seats. `freight-loads.js` adds what they need: cylinders that roll and stack, lumps that pour, things made of
  parts (`host`, `tough`) that come apart when hit, doorways that let the goods out. Replays need nothing extra.
- What is inside closed wagons is not drawn until the wagon is damaged or its doors are opened (`inner`).
- The weight of a load sits about 2 m up, as in life, so a laden wagon tips. It leaves the wagon with the load (`shed`).
- `tankState(car)` in `wagons.js` gives `{ what, burns, litres, holes, rate }` for a tank wagon: the leak, its fire and the bang at the end use it. Every freight train has one tank that burns.
- Items with `who` and `price` appear on the claim form.

**Checks without a browser:** `node docs/tools/trains.mjs <train>` runs 50 random crashes on both lines with the real failures and everything in the cars;
`... <train> weigh` lists nodes, sheets, beams, items, triangles and build time.
