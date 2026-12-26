# Architecture

Total Loss is about 103 ES modules served as they are. There is no bundler, no transpiler, no framework and no package file. The only library is three.js 0.180.0, found through an import map in `index.html`.

## The parts

```mermaid
flowchart TD
  html[index.html, style.css] --> app[src/app.js<br/>picks and loads a mode]
  app --> cars[src/main.js<br/>cars]
  app --> jet[src/jet/main.js<br/>all aircraft]
  app --> ship[src/ship/main.js<br/>ship]

  cars --> world2[physics.js World<br/>car-solver.js]
  cars --> street[street.js<br/>Downtown for cars]
  street --> land
  street --> bld

  jet --> craft[jet/craft/*<br/>light, a320, dolphin]
  craft --> shell[jet/shell.js Shell<br/>jet/solver.js]
  jet --> land[jet/world.js World<br/>maps, soil, trees]
  jet --> crew[pilot.js, heli.js<br/>failures.js, gear.js]
  jet --> loose[debris.js, people.js]
  jet --> tape[tape.js, tape-file.js]
  jet --> rescue[rescue.js]
  land --> bld[building.js, barn.js<br/>rubble.js]
  bld --> shell
  land --> sea[jet/sea.js]
  sea --> ocean

  ship --> sim[ship-sim.js Sim]
  sim --> shell
  sim --> flood[flood.js]
  ship --> ocean[ship/ocean.js]
  ship --> guard[ship/coastguard*.js<br/>sea rescue]
  ship --> ice[ice.js]
  ship --> loose
```

Two classes are called `World`. The one in `src/physics.js` is the cars' soft-body engine. The one in `src/jet/world.js` is the landscape. `street.js` uses both and imports the second as `Land`.

### Module map

| Files | Content |
|---|---|
| `src/app.js` | Mode switch, loading screen |
| `src/main.js` | Cars: planner, run loop, cameras, claim form |
| `src/physics.js`, `car-solver.js` | Cars' engine and its WebAssembly solver |
| `src/car.js`, `garage.js`, `geo.js` | Car structure and mesh from a short definition |
| `src/view.js`, `fx.js` | Cars' renderer; sparks, smoke and glass (`Sparks` and `Smoke` are also used by the other modes) |
| `src/replay.js` | Cars' recorder |
| `src/frames.js` | Frame-by-frame controls under every replay |
| `src/street.js` | Downtown as a place for cars |
| `src/jet/main.js` | Aircraft: run loop, cameras, effects, menu, claim form |
| `src/jet/shell.js`, `solver.js` | Tearable shell and its WebAssembly solver |
| `src/jet/airframe.js`, `flight.js`, `craft/` | The aircraft |
| `src/jet/pilot.js`, `heli.js`, `site.js`, `gear.js`, `seats.js` | Crews, landing places, landing gear, who is still flying |
| `src/jet/failures.js`, `failures-fx.js`, `fans.js`, `geese.js`, `missiles.js`, `blast-fx.js`, `intruder.js` | What goes wrong, and its effects |
| `src/jet/scenarios.js` | Landings, take-offs, scenes with two aircraft |
| `src/jet/world.js`, `maps.js`, `sky.js`, `soil.js`, `surface.js`, `surface-fx.js`, `wood.js`, `sea.js`, `lake.js`, `water.js` | Landscape and what it does to an aircraft |
| `src/jet/basin.js`, `swell.js`, `ripples.js`, `flotsam.js` | Shared by both waters: one surface height, waves, live ripples round a crash, floating pieces |
| `src/jet/airport.js`, `city.js`, `city-plan.js`, `town-shade.js` | The airfield and the town |
| `src/jet/building.js`, `building-look.js`, `barn.js`, `rubble.js` | Things that collapse |
| `src/jet/fast.js`, `arena.js`, `tumble.js` | Compiled physics with vector instructions, the memory it shares, loose cargo in it |
| `src/jet/herd.js`, `lean.js` | Fewer triangles on a phone: things aboard and the rescue; skin and small pieces of the aircraft |
| `src/jet/debris.js`, `people.js`, `walls.js` | Loose pieces, cargo, passengers, and what keeps them inside |
| `src/jet/posture.js`, `triage.js`, `cabin-crew.js`, `seats.js` | Limbs of whoever is strapped in, everybody's health, bracing, who is flying |
| `src/people/body.js`, `figure.js`, `crowd.js`, `idle.js` | What people look like, their levels of detail in trains, heads that turn |
| `src/jet/rub.js` | Contact between pieces of one aircraft in the air |
| `src/jet/charge.js` | Cargo charges |
| `src/jet/rescue*.js` | Emergency services: `rescue.js` first crews, `rescue-late.js` police, press, investigators, `rescue-tape.js`, `rescue-care.js` medics, `rescue-bus.js` minibuses, ambulances that leave, `rescue-busy.js` busywork, `rescue-view.js` camera |
| `src/jet/triage.js`, `cabin-crew.js` | Health of everybody aboard, from take-off on; bracing |
| `src/jet/evac.js`, `ways-out.js`, `hull-check.js`, `stewards.js`, `gather.js` | The people aboard after a crash: where the exits are, who opens them, how they leave, where they gather |
| `src/jet/tape.js`, `tape-file.js` | Recorder, replay files, library |
| `src/jet/cams.js`, `sight.js`, `follow.js` | Camera styles, line of sight, which piece to follow |
| `src/gfx.js`, `src/screen.js` | Graphics settings of all modes, and what they mean for the picture; see [rendering.md](rendering.md#graphics-settings) |
| `src/ui/home.js`, `hall.js`, `hall/` | The main menu: a gallery with the vehicles in pieces; made by `docs/tools/hang.mjs` |
| `src/ui/claim.js`, `claim-draw.js` | The claim report: pages after the form, and the graphs on them; data from `src/claim-cars.js`, `jet/claim-jet.js`, `ship/claim-ship.js`, `road/claim-road.js`, `train/claim-train.js`; see [claim.md](claim.md) |
| `src/ui/bar.js`, `panel.js` | The controls of all modes: bar, trays, menu, replay bar, keys; see [interface.md](interface.md) |
| `src/car-mishaps.js` | Failures and touch tools of the cars |
| `src/jet/stick.js`, `touch.js`, `tune.js` | Flying controls, touch damage, physics settings |
| `src/jet/skin.js`, `gear-mesh.js`, `vol.js` | Drawing the hull, the landing gear, the smoke |
| `src/ship/` | The ship; see [ship.md](ship.md) |
| `src/road/` | The highway; see [highway.md](highway.md) |
| `android/` | The Android app; see [release.md](release.md) |

Most files describe their interface in the comment at the top. That comment is the first thing to read, and the first thing to update.

## How a mode loads

`app.js` decides what to open, in this order: the address parameter `?app=`, the aircraft, ship or highway used last, then the jet. It never opens on the cars unless asked.

| `?app=` | Module | Hook for tests |
|---|---|---|
| `cars` | `src/main.js` | `window.__tl` |
| `jet`, `a320`, `dolphin` | `src/jet/main.js`, craft `light`, `a320`, `dolphin` | `window.__jet` |
| `ship` | `src/ship/main.js` | `window.__ship` |
| `road` | `src/road/main.js` | `window.__road` |

Each mode is imported the first time it is opened. A mode module exports:

- `boot(progress, id)`: build everything, reporting `progress(fraction, text)` to the loading screen. Only the aircraft use `id`.
- `active(on)`: pause or resume when another mode takes over. The mode stays in memory with its canvas.
- the aircraft also export `pick(id)`, which swaps the craft without a new boot;
- cars also export `inTown()`, true once their Downtown has been built.

### When the page starts over

`maps.js`, `sky.js`, `town-shade.js` and `building.js` keep shared values at module level: one light, one town, one list of buildings. The cars' Downtown and the flying maps would fight over them. So:

- if the cars' Downtown is loaded and another mode is opened, the page reloads with `?app=` set;
- if a flying mode or the ship is loaded and the cars were last in Downtown, or go there now, the page reloads as well.

`app.js` and `goPlace()` in `src/main.js` hold this rule. `window.tlLand` is the flag that a flying mode or the ship has been opened. `manual` and `q` survive the reload from `app.js`.

Changing the map inside the aircraft mode does not reload: `world.setMap(id)` frees the old land and builds the new one.

## How a picture is made

All modes have the same outline: `frame()` is called by the browser, limits the time step to 50 ms, and calls `tick(rt)`, where `rt` is real seconds. Tests call `tick` themselves.

```mermaid
sequenceDiagram
  participant B as Browser
  participant M as jet/main.js tick(rt)
  participant F as Flight
  participant S as Shell
  participant T as Tape
  participant W as World
  B->>M: rt seconds have passed
  M->>M: speed(): how slow should time run now?
  loop as many steps of S.h as fit
    M->>F: every 8th step: F.step()
    M->>S: S.step()
    M->>M: every 20th step: monitor()
    M->>T: tape.tick()
  end
  M->>W: soil.tick, buildings, debris, cargo, smoke
  M->>M: cameras()
  M->>W: world.update()
  M->>B: composer renders
```

Details worth knowing:

- **Time scale.** `speed()` returns the user's choice, or in Auto a schedule: real time before the event, very slow at impact, then back to normal. `G.ts` follows it smoothly.
- **Drawing between steps.** Physics steps rarely end exactly at the moment to draw. Positions are moved back by `lag` seconds along their velocity for the picture and put back afterwards.
- **Pacing.** The cost of a step is measured. A device that cannot keep up runs evenly slower instead of in jerks; a hard time limit per picture is the safety net.
- **Rest.** When nearly everything is asleep, only the clock runs on.
- **Replay.** With the tape on, `tape.seek(t)` writes recorded positions into the same arrays. Cameras, skin and world do not know the difference.

## Data flow in the aircraft mode

1. `craft.build()` returns `J`: a `Shell` as `J.S` plus named groups of nodes (rings, wings, engines, control surfaces).
2. `new craft.Flight(J, world, options)` reads position and attitude from the nodes and acts by moving control-surface nodes, pushing engines and running systems.
3. `S.step()` applies gravity, air, solver, ground, solids, trees, barns, water and city, then tears what has failed.
4. Everything that happened is pushed as plain arrays to `S.ev`. Once per picture `effects()` turns those events into sparks, dust, rivets and paper.
5. `audit()` finds which named parts have come off; `claim()` puts them on the bill.

The `ground` object handed to a shell is the interface between physics and landscape: `height`, `kind`, `over`, `max`, `soil`, and optionally `solids`, `wood`, `barns`, `water` and `city`. A headless test passes a flat one; see `docs/tools/headless.mjs`.

## State and settings

Each mode keeps its state in one object, `G`. Choices are stored in `localStorage`:

| Prefix | Mode | Examples |
|---|---|---|
| `tl-app` | app | last mode |
| `tl.` | cars | `scene`, `scene-town`, `place`, `unit`, `best`; also `tl.fps`, the frame rate of the stepper in all modes |
| `tl-jet-` | aircraft | `map`, `views`, `quick-<craft>`, `tune`, `pilots`, `best-<craft>` |
| `tl-trays` | all modes | which trays are open, figures folded away |
| `tl-ship-` | ship | `kn`, `deg`, `berg`, `views`, `gain` |

Saved flight replays are in IndexedDB, database `total-loss-replays`.

## Address parameters

| Parameter | Effect |
|---|---|
| `app` | mode to open |
| `map` | place for the aircraft: `valley`, `airport`, `alps`, `ocean`, `city` |
| `q` | quality: `low`, `phone`, `high`. For the land, a number is accepted as well. Overrules the graphics settings |
| `gfx` | preset of the graphics settings for this visit: `min`, `low`, `med`, `high`, `ultra`, `max` |
| `manual` | nothing moves until a test calls `tick()`; also enables `__jet` and `__ship` |
| `js` | cars only: use the JavaScript solver instead of WebAssembly |

## Known gaps

- The two large `main.js` files hold interface, cameras, effects and loop together. Splitting them would help, but every branch in progress touches them.
- A mode, once loaded, is never unloaded. Opening all three keeps three renderers in memory. How a phone copes with that has not been measured.

## When a part does not arrive

The web version loads its modules while starting. If one fails (a gap in the connection, or a new version put up at that moment), `stuck()` in `app.js` starts the page over by itself up to three times and then offers *Try again* and *Main menu*. A failed module cannot be asked for again within the same page.
