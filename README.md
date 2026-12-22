# Total Loss

A soft-body crash simulator for the browser. Wreck cars in a test hall, or bring down a private jet, and watch the insurance claim climb.

## Run it

It is plain JavaScript modules with no build step. three.js loads from a CDN, so you need a connection. Serve the folder and open it:

    python3 -m http.server 8000

Then go to http://localhost:8000. Add `?app=cars` or `?app=jet` to pick a mode.

## Where things are

- `src/main.js`, `car.js`, `physics.js`, `view.js`, `fx.js`, `replay.js`: cars
- `src/jet/airframe.js`, `shell.js`, `flight.js`: the jet's structure, tearing and flight
- `src/jet/soil.js`: ground that digs, piles up and slumps
- `src/jet/vol.js`: volumetric smoke and fire
- `src/jet/world.js`, `sky.js`: landscape and clouds
- `src/jet/tape.js`: jet replay

## Versions

Tags: `v1-first-jet`, `v2-digging-soil`, `v3-volumetric-smoke`.
