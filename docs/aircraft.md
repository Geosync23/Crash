# Aircraft

One flight simulator, `src/jet/main.js`, flies every aircraft. An aircraft is a **craft**: a module in `src/jet/craft/` that describes shape, paint, failures, contents and cameras.

| | Jet | A320 | Dolphin |
|---|---|---|---|
| Craft id | `light` | `a320` | `dolphin` |
| Files | `light.js`, `light-paint.js`, `../airframe.js`, `../flight.js` | `a320*.js` | `dolphin*.js` |
| Length | 15 m | 37.6 m | 14 m |
| Nodes, sheets, beams | 1063, 2422, 8739 | 1875, 4266, 16196 | 1060, 2206, 9635 |
| Rivets | 9,895 | 18,900 | 5,915 |
| Step | 1/1200 s | 1/800 s | 1/1200 s |
| Usual height, speed | 148 to 182 m, 90 m/s | 190 to 230 m, 110 m/s | 95 to 130 m, 62 m/s |
| Insured for | $9.8 million | $101 million | $10.2 million |

## What a flight is made of

- **Structure**: a `Shell`; see [physics.md](physics.md).
- **Flight** (`flight.js` and `a320-flight.js`, `dolphin-flight.js`): reads position, attitude and speed from rings of hull nodes. It steers by moving the nodes of flaps, ailerons, elevators and rudder; the air on those sheets does the rest. The helicopter has a rotor of real spinning masses. `settle()` damps flutter while the hull is whole.
- **Crew** (`pilot.js`, `heli.js`). Two characters:
  - *classic*: the original autopilot. It holds height and heading and mostly watches.
  - *try*: they use instruments, circuits, gear, flaps, brakes, go-arounds and glides. Chosen with "Pilots try to save it"; always used in runway scenes. How they choose where to land is in [worlds.md](worlds.md).
- **Landing gear** (`gear.js`): legs, pistons, wheels and tyres built from nodes in the same shell. It extends, carries, bends, collapses and loses wheels.
- **Presence** (`seats.js`): pilots can be thrown out, hurt, knocked out or wake up again. It writes into the health record of `triage.js`, which the evacuation goes by.
- **Cabin crew** (`craft/jump-seat.js`, `cabin-crew.js`): four in the A320, one each in the jet and the Dolphin, on fold-down seats by the doors. `crewSeat()` places seat, pan and person; the uniform is chosen by `kit`. Seconds before a crash landing everybody who is awake braces, and whoever is out cold hangs in the belt.
- **The player** (`stick.js`): with "Fly", the goal becomes `manual` and `F.input` is read instead of the crew's plan.

`F.goal.mode` is `cruise`, `land`, `takeoff`, `taxi` or `manual`. `F.gone` turns true at the crash. `F.landed` turns true after a safe stop, and the form says "No claim".

## Starting a flight

The *Flight* section of the menu offers "In flight" and six scenes at a runway (`scenarios.js`): Landing, Take-off, Crossing runways, Parallel runways, Same runway, Runway incursion. The last four bring a second aircraft with a crew of its own (`Traffic` in `intruder.js`), timed to arrive at the same moment. Maps without runways switch to the airport map.

"In flight" can start higher: 5,000, 10,000 or 20,000 ft; the helicopter goes no higher than 5,000 ft.

## Failures

`FAILS` in `main.js` joins the craft's own list with five entries that work for every aircraft:

| Key | Button | What it does |
|---|---|---|
| `hit` | Mid-air crash | a second aircraft on a collision course (`midair()`) |
| `bomb` | Cargo charges | small charges hidden in real luggage, one for each place in the hold: eight in the A320, four in the jet, three in the Dolphin; each opens the hull somewhere else (`charge.js`, `charge()`) |
| `eject` | Eject pilots | both pilots leave on rocket seats; nobody flies afterwards |
| `sam` | Fire missile | a lorry in a field files "noise complaints" (`missiles.js`); can be repeated |
| `flock` | Goose bombardment | 26 geese at a time |

The goose strike can also be repeated: pressing it again brings more geese.

The craft lists, by group:

| Group | Jet and A320 | Dolphin |
|---|---|---|
| The usual | engine fire, fuel out, break controls, rip a wing off, snap the tail, cabin blowout, dead center, stall it, nosedive | engine fire, fuel out, tail fan out, throw a blade, snap the boom, lose the rotor, seize gearbox, cabin blowout, goose strike, nosedive |
| Engines | surge, burst, reverser opens, goose strike | surge |
| Controls | one flap out, trim runaway, rudder hardover, yaw damper, aileron flutter | pedals jam |
| Structure | lose windscreen, cargo door, wing skin peels | cabin door |
| Systems | electrical failure, cargo shifts | luggage shifts |
| Landing gear | stuck up, nose leg stuck, one main stuck, unsafe lock, burst tyre, brake fire, brakes fail | ground resonance, stuck up, nose leg stuck, one main stuck, unsafe lock, burst tyre |
| Slow and quiet | fuel leak, oil leak, elevator cable, hull crack, blocked pitot, thin air, icing, hydraulic leak, cabin fire | fuel leak, gearbox oil leak, worn pitch link, icing, hydraulic leak, fumes, cabin fire, boom crack |

Up to twelve failures can be pinned to the main screen, per aircraft ("Edit list").

**Cargo charges** (`charge.js`): `Hold` divides the luggage into places along the hull. Each push uses one up, mostly far from the last hole; now and then next to it, which may part the hull. The place is looked up on the main body as it is now, because the bags may be long gone. `blow()` weakens the skin round the rim of a patch and along a few lines across it and pushes it out; the rest is up to the aircraft. When no place is left the button says so and the notice is dry.

**Mid-air collisions** (`intruder.js`) come from the side, head-on, up the tail, from above, from below, as a wingtip clip or as a slow drift. The other aircraft flies on rails until just before the hulls touch, then both are fully simulated.

**Touch damage** (`touch.js`): poke, pull, cut, hole, hammer, rivets, burn. A ray finds the sheet under the finger; the tool acts inside the next physics step through `S.hand`.

**Physics settings** (`tune.js`): 25 knobs in the groups Airframe, Soft body, Tearing, World, Fire and Cabin, and 13 presets including "As shipped".

## Adding a failure

1. In `failures.js`, add an entry to `WINGED`, `ROTOR` or both:

   ```js
   // key: [button, claim line, note(side), price as a share of the aircraft, g(group, slow)]
   creak: ['Loose floor', 'Cabin floor, unattached', s => `Something is walking about on the ${low(s)}.`, .01, g('structure')],
   ```

2. In `SIGNS`, say when the crew notice: seconds, serious, land now, and the text on the warning line. Every key needs an entry; the code reads it without checking.
3. In class `Trouble`, set it up with a branch in `start(kind)`, and let it develop in a method named `do_<key>(k, T, dt)`; `k` holds what was decided at the start, `T` is seconds since. Work on real things: weaken beams (`S.fb`, `S.fy`), free linkages, change thrust in `T.pw`, move cargo, leak fuel. Use `rnd()` for every choice.
4. Give the director a first look in `moreShots()`, and the adjuster a remark in `said()`, both in the same file.
5. If it should be heard of in the air, push an effect to `F.fx`; `failures-fx.js` draws it, also in the replay.
6. Try several seeds: `node docs/tools/headless.mjs light creak 1`, then 2, 3, and all three aircraft.

A failure that is not tied to a craft goes into `main.js` beside `CHARGE` and `EJECT`, with a branch in `fail()`.

Good failures end with the aircraft on the ground, do not always end the same way, and leave the crew a chance if they try.

## Adding a craft

Use `light.js` as the pattern. Register the module in `CRAFTS` in `src/jet/main.js`, and add an entry in `AIR` in `src/app.js` and a button in `index.html`.

| Field | Meaning |
|---|---|
| `id`, `name`, `price` | identity and insured value |
| `tank`, `cruise`, `alt`, `len` | kg of fuel, m/s, usual heights, length (scales cameras) |
| `boom`, `reach`, `lampX`, `puff` | fireball size; when it can touch the ground given its attitude; where the lit cabin begins; how far a curved sheet may swell |
| `build()` | returns `J`; see below |
| `Flight` | class with the same surface as `flight.js`; subclass it |
| `fails` | `more(FAILS, id, price)` adds the shared list to your own |
| `atlas(size)`, `uv(...)` | paint as canvas textures, and where each sheet lies on them |
| `round(...)`, `bulge(...)` | which sheets are drawn curved, and the true surface |
| `windows(add)` | one call per pane that breaks by itself |
| `parts(J)`, `core(J)`, `tanks(J)`, `scar(J, side)` | what can come off and its price; the main body; where fuel is; what burns after an engine has gone |
| `cargo(J, at, rr)`, `hold(J, c)` | everything loose inside, and which nodes hold it |
| `extras(J, scene, world)` | extra drawing: landing gear, rotor blur |
| `cams` | cameras bolted to the aircraft: `cabin`, `window`, `cockpit`, `wing`, `belly`, `hold`, each a list of `{ name, eye, look, fov, on }` |
| `liner`, `dado` | where the cabin wall panels are drawn |
| `shots` | the director's first 4.6 seconds after each failure |
| `remarks(f, G)` | dry lines for the claim form |

`J` must contain `S`, `uv`, `ring` (rings of nodes from nose to tail, all of equal length), `nose`, `N(i, a)`, `eng.L` and `eng.R` with at least four rings each, `sets`, `ctl`, `base` and `cabin(node)`. Search `main.js` for `J.` and `craft.` to see every use.

You also need an entry in `SPEC` in `pilot.js` (speeds, thrust, control power, glide) and in `GEARS` in `gear.js`, and a rough approach distance in `scenarios.js`.

Checks before it is ready:

- 60 s of `cruise` with no damage and no popped rivet;
- every failure reaches the ground, with clearly different arrivals for different seeds;
- the largest piece after a steep crash is roughly 15 to 45 % of the sheet area;
- nodes and beams stay well below their limits, and "broken numbers" is 0;
- item types stay under about 250 triangles each, so that a full cabin stays affordable;
- livery and names are invented.

## Adding a camera

- **Another view of a bolted camera**: add an entry to `cams` in the craft. `eye` and `look` are in the body axes of the undamaged aircraft; `on` names the place whose structure carries the camera.
- **A new style**: add it to `STYLES` in `cams.js` and a function named after its id to `RUN` there. It receives the scene as `c` and fills `out`. Keep the rule in the file header: a camera is fixed to the ground, or fixed to the subject plus an offset, and only offsets are eased.
- Every outside shot passes `sight.js`, which moves it if a tree, wall or hill is in the way.

Director A, "Classic", is liked as it is. Do not change it; add beside it.

## Known gaps

- `F.status()`, `F.eta()`, `F.place()` and `F.eject()` exist only for flights created with options, or after a crew was hired in flight. Code must test for them.
