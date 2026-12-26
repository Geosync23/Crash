# Physics

Units everywhere: metres, kilograms, newtons, seconds. Axes of a vehicle: x forward, y up, z to starboard (right).

There are two soft-body engines. They share the idea and the solver arithmetic style, not the code.

| | `Shell` (`src/jet/shell.js`) | `World` (`src/physics.js`) |
|---|---|---|
| Used by | aircraft, ship; its solver also by buildings and farms | cars |
| Structure | thin sheets that tear | cells of nodes with a detailed mesh embedded in them |
| Holds | one vehicle | all cars, dummies, walls and loose parts |
| Step | 1/1200 s (light jet, helicopter), 1/800 s (A320), 1/600 s (ship) | 1/1200 s |

## Shell

### Nodes, sheets, beams

- `S.node(x, y, z, mass)` adds a node. `S.p` holds positions, `S.v` velocities, `S.w` inverse masses, `S.x0` the undamaged shape.
- `S.tri(a, b, c, kind, cl)` adds a sheet. `kind` says what it is (skin, wing, floor and so on); `cl` is how strongly the air acts on it.
- `S.sew(material)` turns every sheet edge into a beam (`EDGE`), and adds bending beams (`BEND`) between neighbouring sheets.
- `S.beam(a, b, FRAME, ...)` adds unseen structure: ribs, stringers, spars.
- `S.finish()` sets the damping and remembers what was joined to what.

A beam has stiffness `k`, a yield force `fy` and a breaking force `fb`. Below `fy` it springs back. Above it, its rest length changes for good; this is a dent, and the work done is added to `S.plastic`. The solver is implicit per beam, so stiff beams stay stable at these step lengths.

### Rivets and tearing

1. An edge that is overloaded or stretched too far is put on the `fail` list.
2. If its nodes lie on a production joint (`S.joint`), the edge is held by rivets, five by default. They pop one at a time, and each one left carries more.
3. `tear()` takes the list, at most about 30 a step. `split()` cuts the sheets around the node at the crack tip along the plane of the tear.
4. `divide()` makes one new node per group of sheets, shares out the mass, and moves the beams to the side they belong to. `S.par` and `S.src` remember which node it came from and which original node it once was.
5. The load moves on to the next node, so cracks run by themselves.
6. `sever()` removes hidden beams that still join two visibly separate pieces.

Splitting adds nodes and beams; sheets never increase. A shell must be built with spare room: about three times the nodes and twice the beams. When `maxN` is reached, tearing silently stops, which looks wrong. `headless.mjs` prints both numbers.

### Order of one step

`S.step()`: gravity; hand tools and guards; every 4th step air loads and a look at the ground; every 20th step after a crash a search for pieces that meet; the solver; contact with ground, solids, trees, farms, water and town; pieces pushing each other apart; movement; tearing.

### Pieces that hit each other in the air

`rub.js` (`S.rub`, aircraft only) looks after a wing, engine, tail or blade that has come off and meets the rest. It does nothing until two pieces of at least six sheets exist that are no longer joined by inner beams, and stops for good when the main body reaches the ground; from there `near()` and `repel()` do the work. An aircraft that comes down in one piece never uses it.

- Every 8 steps it notes which corners are close to which sheets of another piece. In every step a corner is kept on its side of the sheet, with friction; the push goes both ways and the beams decide what dents or tears.
- An edge that gets through between two corners **cuts**: it drags on the sheet, both weaken, and the sheet stops holding the corners. Without this rule pieces hooked into each other and stayed there.
- Corners and sheets that were neighbours in the undamaged aircraft (the lips of the tear) are left alone.
- `S.rub.blows`, `force`, `at` tell the game about a hard knock.

### Sleeping and waking

After the first contact with the ground, `doze()` counts how long each node has been slow. The limit rises with time so that a wreck really comes to rest. Nodes counted beyond 15 are held still and beams between two sleeping nodes are skipped. A node that gets a push above the limit wakes. `S.asleep` is the number of sleeping nodes; the main loop stops stepping when more than 98.5 % sleep.

If you push a wreck from outside, clear `S.slp` for the nodes you touch, as `missiles.js` does, and set `G.calm = 0` so that the loop runs again.

### Laws

`S.law` holds the rules of one shell: friction, soil strength, gravity, toughness and more. `LAW` is the frozen default. `tune.js` gives an aircraft its own set when the player changes something. At the defaults the shell keeps `LAW` itself, so results are bit for bit the same as without `tune.js`.

## The WebAssembly solvers

The beam loop is the hottest code. `jet/solver.js` and `car-solver.js` hold a compiled version of `Shell.solve()` and `World.solveBeams()`:

- `attach(S)` moves the arrays into WebAssembly memory and replaces the method. All other code goes on using `S.p` and friends.
- The compiled module is a base64 string at the top of the file, and its source in AssemblyScript is a comment at the bottom.
- Without WebAssembly the JavaScript method stays. Both do the same arithmetic in the same order. Any change must be made in both.

### The vector module

`src/jet/fast.js` goes further where the browser has vector instructions (every current phone). `solver.js` remains for the rest, and for buildings and farms.

- **Two beams at once, same result.** What a beam does depends only on the order of the beams that share a corner with it. `plan()` lists the beams in pairs that share none and keeps that order. Tears only take dependencies away, so the list stays right while metal breaks; new beams come last until the next plan. If you join beams to other corners or switch them on again from outside, call `S.replan()`.
- Beams between two sleeping corners are left out as long as the set of sleepers is unchanged.
- Air loads, quiet ground contact, `near()`, `repel()`, gravity and movement are compiled as well. A corner that strikes or slides hard is handed back to `Shell.touch()`, because that needs chance and leaves marks.
- **The ground probe** needs the land and the dug soil in the same memory. `src/jet/arena.js` hands out that memory (72 MB, fixed; what finds no room falls back to ordinary arrays). `World.field` says where things are; the railway hands on the same field. Where the kind of ground is not simply grass, `probe()` stops at the corner, sets `ask`, and goes on once JavaScript has put the kind into `sf` and the corner into `told`. On water the small pieces and the cargo keep to the JavaScript.
- `Bits.quick()`, `Soil.lend()/take()` and `src/jet/tumble.js` (loose cargo and people) use the same module. Small pieces and people are not bit-identical to the JavaScript versions, but follow the same rules.
- Whatever builds a new aircraft has to call `S.release()` and `cargo.swift.release()` for the old one.

Checks: `docs/tools/ground.mjs` runs the same crash on rolling land with the JavaScript probe and the compiled one and compares checksums. `docs/tools/cost.mjs` gives the cost of each part without graphics, `docs/tools/where.js` in the real game.

Milliseconds of script for each simulated second, `q=phone`, on the development machine:

| | cruise | first 3 s | next 3 s | next 3 s | 13 to 16 s after |
|---|---|---|---|---|---|
| A320, before | 242 | 1362 | 1522 | 990 | 655 |
| A320, now | 211 | 816 | 1062 | 497 | 499 |
| Jet, before | 197 | 872 | 960 | 600 | 445 |
| Jet, now | 162 | 525 | 476 | 260 | 212 |
| Dolphin, before | 235 | 862 | 975 | 768 | 526 |
| Dolphin, now | 204 | 553 | 502 | 313 | 276 |

Trains (track broken under the train, same accident before and after, first 3 s, next 3 s, next 3 s): commuter 537, 790, 251 before and 468, 665, 198 now; bullet 513, 1098, 817 before and 482, 997, 750 now; freight 227, 391, 197 before and 211, 368, 181 now. Their time is spread over many small functions in `src/train`. About a third of it is spent outside the steps (small pieces, loads, tape, strays), which the pacer does not count. What is left at the bullet's worst: finding out the kind of ground under every corner, contact lists (`contacts.js`), masts and barns.

A seeded test only repeats itself if everything asks `Math.random` when it needs a number. Do not hand the function itself to a module when loading (`chance` in `fast.js`).

To rebuild after a change:

```sh
npm install --no-save assemblyscript@0.28.21
node docs/tools/solver.mjs src/jet/solver.js           # compare source and module
node docs/tools/solver.mjs src/jet/solver.js --write   # compile and store
node docs/tools/solver.mjs src/jet/fast.js
node docs/tools/solver.mjs src/car-solver.js
```

With that version both shipped modules are reproduced byte for byte. The flags are `-O3 --runtime stub --importMemory`, plus `--initialMemory 1` for the shell's solver.

To compare the two versions: `new Shell(n, b, t, { js: true })` keeps the JavaScript solver, and the cars accept `?js` in the address.

## Cars

- `garage.js` describes a car in about ten lines of dimensions. `car.js` turns that into 480 to 560 nodes and about 4000 beams, and embeds a mesh of some 27,000 triangles in the cells between them.
- Beam types: `SOLID`; `PUSH`, which only resists being squashed (what keeps the dummies out of the dashboard, or a door that has come open against its frame); `STRUT`, the suspension with its end stops; `ROPE`, which only resists being pulled and is not used by any car at present.
- Four wheels run on real suspension with tyre slip. Doors, bonnet and lid hang on hinges and latches made of beams.
- Two people per car (`dummies` in the code) are parts of the same `World`. With belts off, the belt beams have a very low breaking load.
- `broadphase()` looks for parts that may touch and is repeated less often once speeds are low. `solvePairs()` handles contact.
- Wheels, bumper bits and boxes that come off become rigid `Body` objects.
- When the cars have stood still for a while, `W.idle()` only advances loose bodies and the clock.

## Ground

`world.kind(x, z)` says what is there. `surface.js` holds the numbers.

| Kind | Surface | Digs | Friction, relative to soil |
|---|---|---|---|
| 0 | soil | yes | 1 |
| 1 | tarmac | no | 0.68 |
| 2 | rock | no | 0.9 |
| 3 | snow | yes, deep | 0.27 |
| 4 | water | no | see below |

**Soil** (`soil.js`) is a strip of 640 by 160 m in cells of 25 cm, laid along the crash when the aircraft is about to hit. Only one strip exists per crash, because the replay stores its changes. Wreckage that overloads the ground pushes cells down, the earth is heaped ahead and aside, and slopes that are too steep slump. Beyond the strip the ground is hard.

**Water** (`water.js`) pushes back on every sheet that moves into it. At speed it is a wall, at a shallow angle a ski. Hulls float on the air inside; torn edges let the sea in, and it spreads from node to node. Height of the water: `sea.height()`, waves and ripples together, looked up on a 2.5 m grid 60 times a second. `plough()` gives the water back what it gets: fast wet sheets are gathered in squares of 3.5 m, and each presses, drags and foams the live patch. Pieces slower than 3 m/s do not, or a wreck rocking on its own waves would keep them going for ever.

## Solid things

| File | What | How |
|---|---|---|
| `surface.js` `Solids` | parked vehicles, walls and other boxes that never break | push nodes out |
| `wood.js` | trees and hedges | a trunk takes a certain force and a certain amount of work, then snaps; crowns and hedges are drag |
| `building.js` | the town's 20 buildings | see below |
| `barn.js` | farms, houses at the edge of town, hangars, the fire station | posts and sheets in timber, brick or metal |
| `rubble.js` | pieces of both | rigid boxes that end up as a heap with a height map |

A **building** is a lattice: a mass at every crossing of columns and floors. Asleep it costs nothing and is one mesh for the whole town. When hit it wakes, and every column starts squeezed by exactly the load above it, so nothing moves without a cause. Columns that are overloaded, lean or are cut let go. Their load looks for another way down; if there is none, the floors fall on the floor below. It is solved with the shell's solver at 1/400 s. Nothing decides in advance how it will fall.

A limit keeps this affordable: when more than 1500 pieces are moving at once (650 below high quality), further columns lie flat under the floor that brought them down instead of tumbling.

## Loose things

- `Bits` in `debris.js`: rivets, scraps, glass, claim forms, insulation, clods. Fixed numbers per kind, for example 10,000 rivets and 2,600 scraps. When a kind is used up no new one is made; none is ever removed.
- `Cargo` in `debris.js`: seats, bags, galleys, engine cores, people. Each is a box with real corners, tied to three nodes until the structure around it opens. All of it is one draw call.
- `walls.js` keeps loose things **inside**. Once a picture the whole way of each thing is swept against the moving sheets, so speed does not matter. Closed metal stops it, takes its momentum (never more than it had) and dents. It gets out where sheets have parted wider than the thing, or through a broken pane of the flight deck or the helicopter (`S.wide`). A thing let go in the middle of a picture starts from where its seat was at the beginning of it, and on the near side of crumpled skin. `c.thru` lets something through until that time (ejection seats). What is still fastened is not checked.
- `people.js`: torso, head, arms and legs as separate boxes held by joints. Once loose the whole body tumbles, and sleeps when it lies still.
- `posture.js`: arms, legs and head of whoever is still strapped in, in aircraft and trains. Each limb hangs on its joint, feels gravity and the jolts of the seat, and is moved by muscles towards a pose that changes every few seconds. `P.tone` (set by `cabin-crew.js` from the health record) says how strong they are: 1 awake, about .5 dazed, 0 out cold. It works in the frame of the seat, where the wall hardly moves; sheets within reach, the seat itself and the one in front stop the limbs, a broken pane does not. The pose of a quiet flight is fitted to the cabin once (`settle()`, `c.sit`). `within()` does the same for the limb ends of loose people.
- Cost of people and cargo with the full A320, in ms a picture: .35 before and .45 now with a failure in the air, 3.0 before and 2.5 now in a crash. In a whole aircraft the walls round a seat are looked at every fourth picture.
- Health (`triage.js`): what counts is what reaches somebody. In the air a seat goes as fast as the middle one of its three corners, so that one kicked sheet is no jolt; coming loose at flying speed hurts nobody; a loose person inside a stretch of whole hull feels no headwind (`P.calm`); a belt holds while its seat does; a goose through the windscreen meets one pilot, one that stays outside only startles. After the first contact with the ground all loads count as they are.
- `docs/tools/limp.mjs` flies through the failures with everybody aboard and lists who passed out and why, and the share of limbs outside the hull. `LIMBS=1` does the latter in `docs/tools/trains.mjs`.

### Afloat

`flotsam.js` looks after loose things in the water. For a second or two a piece is a body: it splashes, bobs up, is braked and turns flat side up. Then it becomes a **raft**: its place is a slow path across the water, its height and tilt follow from the waves by formula. The bodies sleep meanwhile, so hundreds of pieces cost a few tenths of a millisecond. Eight times a second rafts drift, push each other off and keep clear of the hull.

- Afloat: seats, luggage, cushions, tables, trim, people, paper, insulation, every third scrap. Seats and cases soak and settle a little over a minute.
- Sinking: engines, wheels and gear, batteries, galleys, instruments; the list is `SINKS`.
- Hull and wing sections float on the air in them and flood, as before.
- `c.p` of a raft is the place where it settled; only the picture moves on from there.

## Geese, crews and presence

- `geese.js`: every goose flies, sees the aircraft too late, and hits particular nodes with 5.5 kg of bird. It can dent, break glass, or be swallowed by an engine, which may cost power or the engine.
- `seats.js`: watches each pilot in the seat. A pilot can leave, be hurt or be knocked out, and may come round. With nobody left the levers stay where they were and `F.crew` is false. What it finds is kept in the health record (`triage.js`), which itself changes nothing in the flight.
- `fans.js`: engine fans turn with the engine, run down, or stop dead with a goose in them.

## Ship

The ship is a `Shell` of 1,764 nodes and 28,904 rivets in thick steel. `flood.js` handles the water inside: 25 compartments with doors, stairwells, vents and pumps. Water flows through real openings at a speed given by the difference in level, and its weight is added to the nodes around it. `hydro()` pushes on every wet sheet with the pressure of the real wave surface.

`Sim` has two gears: `step()` moves every plate; `glide()` moves the dented ship as one rigid body while she floods, which makes fast-forward possible. `canGlide` tells when nothing bends or touches. See [ship.md](ship.md).

## Performance rules

- Aim at a high-end phone. Real phones can only be judged by trying them; so count draw calls, triangles and milliseconds and stay frugal.
- Asleep must mean free. Buildings, barns, wrecks, debris and people all follow this.
- Look rarely, act often: contact candidates are searched every few steps and used in between.
- Spread work out: rescue planning, waking a full cabin and settling rubble are done a little per picture.
- No allocation in inner loops.
- Everything drawn for the first time stutters. New kinds of object must be part of the warm-up; see [rendering.md](rendering.md).
- Limit effects per picture. A collapse must not flood the smoke.

## Determinism and reference checks

Random choices in the physics use `rnd()` from `shell.js`, seeded with `srand()`. `Math.random` is for decoration, with one known exception: slow digging in `soil.js`. A headless run that seeds both is repeatable:

```sh
node docs/tools/headless.mjs light wing 3
```

Values on this version (Node 22, x86-64 Linux), with the default 6 s after impact:

| Command | Impact after | Pieces | Checksum |
|---|---|---|---|
| `light wing 3` | 7.67 s | 518 | `a6a657918b63` |
| `light dive 5` | 7.08 s | 397 | `f999bc3ea8bb` |
| `a320 wing 3` | 8.55 s | 1027 | `7646478ee390` |
| `a320 dive 3` | 9.61 s | 663 | `2e640edd4423` |
| `dolphin blade 3` | 5.45 s | 613 | `21ccbd9c118d` |
| `light cruise 1 10` | none | 1 | `89fbd9eaf4fc` |

The three runs in which something comes off in the air (`light wing`, `a320 wing`, `dolphin blade`) changed when pieces began to hit each other. With that contact switched off (`RUB=0` in front of the command) they still give the old values `eebd0790848e`, `9c6c3757fb66` and `3a0ebd3c37cb`; the other runs are the same either way.

A change that is meant to be neutral must leave these untouched. If a change is meant to alter crashes, look at several seeds and update the table. Other processors or engine versions may round `Math.sin` and the like differently; compare before and after on the same machine.

In the game, crashes are not repeatable: every restart draws a new seed. Replays are recordings, not re-runs.

## Known gaps

- In a violent crash a few loose things are still squeezed through metal that folds from both sides (3 to 23 of about 100 to 170 that come out, against 90 to 130 before `walls.js`).
- Sheets of one and the same piece do not collide with each other in the air.
- There is no automated reference check for the cars or the ship, only for aircraft over flat soil. Water, buildings and trees are not covered.
