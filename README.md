# Total Loss

A soft-body crash simulator for the browser. Wreck cars in a test hall, or bring down a private jet, an airliner or a helicopter, or steam a ship into an iceberg, and watch the insurance claim climb.

## Run it

It is plain JavaScript modules with no build step. three.js loads from a CDN, so you need a connection. Serve the folder and open it:

    python3 -m http.server 8000

Then go to http://localhost:8000. Add `?app=cars`, `jet`, `a320`, `dolphin` or `ship` to pick a mode.

## Where things are

- `src/main.js`, `car.js`, `physics.js`, `view.js`, `fx.js`, `replay.js`: cars
- `src/frames.js`: frame-by-frame stepping under every replay
- `src/street.js`: Downtown for the cars, with the same breakable buildings the aircraft meet
- `src/jet/airframe.js`, `shell.js`, `flight.js`: the jet's structure, tearing and flight
- `src/jet/soil.js`: ground that digs, piles up and slumps
- `src/jet/vol.js`: volumetric smoke and fire
- `src/jet/world.js`, `sky.js`: landscape and clouds
- `src/jet/craft/`: one definition per aircraft (light jet, A320, Dolphin); `light.js` is the pattern for new ones
- `src/jet/people.js`: passengers and crew, with ragdoll joints
- `src/jet/intruder.js`: the second aircraft in a mid-air collision
- `src/jet/solver.js`: the physics core compiled to WebAssembly, with its source
- `src/jet/gear.js`, `pilot.js`, `heli.js`, `failures.js`: landing gear, the crew, and everything that can go wrong
- `src/jet/site.js`: how a crew without a runway picks a field, or a stretch of water
- `src/jet/missiles.js`, `blast-fx.js`, `geese.js`: the launcher on the ground, its smoke trails and explosions, and the flock
- `src/jet/wood.js`: trees and hedges that push back, and the open stretches between them
- `src/jet/scenarios.js`: landings, take-offs and runway collisions
- `src/jet/maps.js`, `airport.js`, `surface.js`, `sea.js`, `water.js`: the places, the airport, and what each surface does to an aircraft
- `src/jet/city.js`, `city-plan.js`, `town-shade.js`: Downtown, its streets and its light
- `src/jet/building.js`, `building-look.js`, `rubble.js`: buildings that carry real loads, break and collapse
- `src/jet/barn.js`: farms, houses, hangars and the fire station, in timber and sheet metal
- `src/jet/rescue*.js`: fire engines, ambulances, lifeboats and their crews
- `src/jet/tune.js`, `touch.js`: physics settings and damage by hand
- `src/jet/tape.js`, `tape-file.js`: recording, the replay library and replay files
- `src/jet/cams.js`, `sight.js`, `follow.js`: the directors and other cameras, their line-of-sight check, and which piece to follow
- `src/jet/deck.js`, `panel.js`, `stick.js`: the bottom bar and its trays, the side menu, the flying controls
- `src/ship/`: the ship, ocean, icebergs and flooding; each file documents its interface at the top
- `src/road/`: the vehicles of the Highway mode, put together from modular parts; `fleet.js` documents the interface. `node tools/road/test.mjs` checks them, `node tools/road/serve.mjs` opens a showroom
- `android/`: builds the offline Android app (`./android/build.sh <version> <code>`)

## Versions

Each version is a commit, and its message starts with the version number, so you can go back to any of them. The first three are `3d8c86e` (first jet), `cf13102` (digging soil) and `8469e85` (thinner smoke).
