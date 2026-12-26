# Quick start for coding assistants and new developers

Total Loss: crash simulator, plain ES modules, three.js 0.180.0, no bundler, no framework. Modes: cars, aircraft (jet, A320, Dolphin), ship, highway; trains in progress. Full documentation: [docs/README.md](docs/README.md).

## First ten minutes

```sh
npm install --no-save three@0.180.0 @fontsource-variable/archivo@5.3.1   # only for tools and the Android build
node docs/tools/check.mjs                      # every module parses
node docs/tools/headless.mjs light wing 3      # checksum must be the one in docs/physics.md
python3 -m http.server 8000                    # play: http://localhost:8000
```

Then read [docs/decisions.md](docs/decisions.md), [docs/overview.md](docs/overview.md), [docs/architecture.md](docs/architecture.md) and the top comment of each file you are about to touch.

## Rules that are not up for discussion

1. The default feel stays. New behaviour comes beside the old one; unchanged settings give bit-identical crashes.
2. Everything is simulated. No scripted break-ups, no canned animation.
3. Nothing disappears. Large sections survive a crash.
4. Smoke is see-through. No sound. Nothing gory.
5. Texts are dry insurance humour. All brands, places and people are invented.
6. The interface stays clean: new controls go into a tray or the menu.
7. It must run on a high-end phone. Count draw calls, triangles and milliseconds.
8. It opens on an aircraft.

## Working habits

- **Never write `//` in the middle of a line.** Lines are long, and the rest is silently lost. Use `/* */`.
- Do not reformat. Keep to the style of the file.
- Put new code in new files, with one small hook in existing ones.
- Physics uses `rnd()` from `src/jet/shell.js`, never `Math.random`.
- Whatever is new must also work in the replay, backwards too, and be drawn once during warm-up.
- Look at pictures of your change (`docs/tools/shot.mjs`), including an upright phone.
- Say what you did not test.
- Update the documentation in the same commit.

## Where things are

| Task | Start at |
|---|---|
| Metal, tearing, sleeping | `src/jet/shell.js`, `solver.js`; compiled twin `fast.js`, both have to change together; measure with `docs/tools/cost.mjs`, `where.js` |
| Aircraft loop, cameras, menu | `src/jet/main.js` |
| What people look like, everywhere but on the highway | `src/people/figure.js`, `crowd.js` (trains), `idle.js`; uniforms in `src/jet/people.js`, `rescue-models.js` |
| Limbs of people in their seats, who passes out | `src/jet/posture.js`, `triage.js`, `cabin-crew.js`, `seats.js`; check with `docs/tools/limp.mjs` |
| Failure for aircraft | `src/jet/failures.js` |
| Loose things and walls, pieces hitting each other, cargo charges | `src/jet/walls.js`, `rub.js`, `charge.js`; check with `docs/tools/charge.mjs` |
| Graphics settings, resolution, post-processing | `src/gfx.js`, `src/screen.js`; whatever the physics meets goes by `gfx.device()`, never by a setting; compare presets with `docs/tools/gfx.js` |
| Triangles on a phone | `src/jet/herd.js`, `lean.js`; count with `docs/tools/triangles.js`, look for popping with `docs/tools/pop.js` |
| New aircraft | `src/jet/craft/light.js` as the pattern |
| Pilots, landing | `src/jet/pilot.js`, `heli.js`, `site.js` |
| After the crash: crews, tape, evacuation | `src/jet/rescue.js`, `rescue-late.js`, `rescue-tape.js`, `evac.js`, `stewards.js` (doors, crew), `gather.js`, `ways-out.js`, `hull-check.js`, `rescue-care.js`, `triage.js` (health of everybody aboard); test with `docs/tools/evac.mjs` |
| Maps, ground | `src/jet/maps.js`, `world.js`, `soil.js` |
| Water, waves, floating debris | `src/jet/basin.js`, `sea.js`, `lake.js`, `swell.js`, `ripples.js`, `flotsam.js`, `water.js` |
| Buildings, farms | `src/jet/building.js`, `barn.js` |
| Claim report | `src/ui/claim.js`, `claim-draw.js`, one `claim-*.js` per mode; check with `docs/tools/claim.mjs` |
| Replay files | `src/jet/tape.js`, `tape-file.js` |
| Cars | `src/main.js`, `car.js`, `garage.js`, `physics.js` |
| Ship | `src/ship/main.js`, `ship-sim.js`, `failures.js` |
| Lifeboats, crowd | `src/ship/lifeboats.js`, `crowd.js` |
| Highway | `src/road/main.js`, `sim.js`, `drivers.js`, `fleet.js`; the hill road `hill.js`, `hill-*.js`, check with `docs/tools/hill.mjs`. A place on the road is `S.sx(i)`, never x |
| Sea rescue | `src/ship/coastguard.js`, `coastguard-hull.js`; count the rescued with `docs/tools/ship-rescue.mjs` |

## Never commit

Signing keys (`*.jks`), app packages, `node_modules`, names or addresses of people, local paths, private notes.

## Before handing over

`check.mjs` is clean, checksums are as expected, one full round of crash, replay, exit and restart works in each mode you touched, and the documents match.
