# Total Loss

A soft-body crash simulator for the browser. Wreck cars in a test hall, or bring down a private jet, an airliner or a helicopter, or steam a ship into an iceberg, and watch the insurance claim climb.

## Run it

It is plain JavaScript modules with no build step. three.js loads from a CDN, so you need a connection. Serve the folder and open it:

    python3 -m http.server 8000

Then go to http://localhost:8000. Add `?app=cars`, `jet`, `a320`, `dolphin` or `ship` to pick a mode.

## Where things are

- `src/main.js`, `car.js`, `physics.js`, `view.js`, `fx.js`, `replay.js`: cars
- `src/jet/airframe.js`, `shell.js`, `flight.js`: the jet's structure, tearing and flight
- `src/jet/soil.js`: ground that digs, piles up and slumps
- `src/jet/vol.js`: volumetric smoke and fire
- `src/jet/world.js`, `sky.js`: landscape and clouds
- `src/jet/tape.js`: jet replay

- `src/jet/craft/`: one definition per aircraft (light jet, A320, Dolphin); `light.js` is the pattern for new ones
- `src/jet/people.js`: passengers and crew, with ragdoll joints
- `src/jet/intruder.js`: the second aircraft in a mid-air collision
- `src/jet/solver.js`: the physics core compiled to WebAssembly, with its source
- `src/ship/`: the ship, ocean, icebergs and flooding; each file documents its interface at the top
- `android/`: builds the offline Android app (`./android/build.sh <version> <code>`)

## Versions

Each version is a commit, so you can go back to any of them:

- `3d8c86e`: first jet
- `cf13102`: digging soil, tougher hull, steadier wings
- `8469e85`: thinner smoke, volumetric mode
- `v4` eight failures, 3D fire, steady Director camera, free camera without tracking
- `v5` fires that run on fuel, wind-blown smoke
- `v6` "Dead center" failure

(The last three are named in their commit messages.)
