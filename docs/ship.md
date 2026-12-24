# Ship

M/V *Total Loss*, port of registry "Port of Claims", is a 68 m expedition ship. Choose speed, angle, waves and an iceberg, or wreck her in one of twenty other ways. She floods room by room, lists, may break in two, and sinks.

Code: `src/ship/`. The simulation files (`ship.js`, `ship-sim.js`, `flood.js`, `ways.js`, `waves.js`, `patch.js`) do no drawing. `ship-sim.js` can be run without a browser.

## What the player gets

- **Set-up**: speed 3 to 24 knots, angle 0 to 90 degrees (0 is bows on, 90 a graze), waves from flat to absurd, three kinds of iceberg (Pinnacle, Slab, Dome), watertight doors and pumps on or off.
- **Run**: a side view of the hull filling up, dials for trim, list and water aboard, a claim that climbs. Auto speed slows down for impacts and fast-forwards while nothing much happens; by hand from 1/400 to 60x.
- **Cameras**: Director, Free, Flooding, Cutaway, Saloons, Cabins, Machinery, Bridge, Odd angles, Underwater, Drone. Tapping the active one shows its next view.
- **Replay** of the whole sinking, frame by frame if wanted.

## The failures

`failures.js`, class `Mishaps`, started from the Failures button:

| | |
|---|---|
| Steel | Snap her in half, Unzip a seam, Lose the funnel, Unbolt everything |
| From above | Drop a weight (iron, safe, piano, engine in turn), Giant hail, Missile |
| From the sea | Rogue wave, Torpedo, Whale (it swims off unharmed) |
| From inside | Boiler explosion, Engine room fire, Cargo shifts, Open the sea valves, Lights out |
| Handling | Lift and drop, Tip her over, Stuck full ahead, Jam the rudder |
| Boats | Snap a boat rope: listed, but disabled in this version because the lifeboats it needs are not merged yet |

The wave slider also works during the run.

## How it works

| File | Role |
|---|---|
| `ship.js` | Lines plan and structure: `build()` returns `J` with the `Shell`, rooms, spaces that flood and the plate edges that keep water out |
| `ship-sim.js` | `Sim`: steps the steel, applies sea, ice and water, detects holes, breaks the hull |
| `flood.js` | Compartments, openings, flows, buoyancy (`hydro()`) |
| `ice.js` | Icebergs as a distance field: contact, crushing, lumps breaking off, floating |
| `ocean.js`, `waves.js`, `patch.js` | The sea: open waves as a function of time, plus a live patch round the ship for wake and splashes |
| `sky-sea.js` | Dusk sky, aurora, light and haze |
| `ship-skin.js`, `ship-paint.js` | Drawing the plating; planks and rivets are computed in the shader |
| `fittings.js`, `ship-cargo.js` | Everything aboard: boats, machines, crockery, people |
| `swim.js`, `ways.js` | People who are awake swim, wade and climb, and look for the way out through doors, hatches and windows |
| `water-fx.js` | Jets, spray, and the water surface inside rooms |
| `failures.js` | The twenty mishaps |
| `ship-tape.js` | Recorder |
| `cams.js`, `ship-ui.js`, `main.js` | Extra cameras; markup and styles; the mode itself |

### Holes and water

Every edge of watertight plating is watched. When it opens, the true gap becomes a hole at that place; rivets that have sprung let water weep in. Holes close together are merged. Water runs through doors, stairs and hatches to the next room. Pumps share a fixed capacity between the wet holds and stop when the power goes, which happens when the engine room or the generators have flooded.

Doors start to close four seconds after the first wound, if switched on. Lamps dim and go out section by section.

### Breaking in two

Past a certain trim, chosen at random per run, the deck begins to part at the weakest frame (`fatigue()`). When the fore and aft pieces are no longer joined, `snap()` splits the simulation into two hulls, each with its own water.

### Two speeds of simulation

`M.step()` moves every plate at 600 steps a second. `M.glide(dt)` moves the ship as one rigid body, dents included, while water goes on flowing. The main loop uses `glide` above 1x when `M.canGlide` says that nothing bends or touches, and always once she is out of sight below.

## Adding a failure

1. Add `['key', 'Button text']` to `LIST` in `failures.js`.
2. Write `do_key()`. Return `false` if it cannot happen now. Announce it with `this.say(claim line, cost, note)`.
3. For something that takes time, push `{ id: 'key', t: 0, ... }` to `this.jobs` and write `job_key(j, h)`. It is called every structural step and returns `false` when finished. Use `this.boom()` for explosions, `this.drop()` for falling things, `this.blaze()` for fires.
4. If it can only happen once, or needs something, say so in `can()`.
5. Add its length to the table in `fire()` and, if the usual side view does not suit, a branch in the director in `main.js`, so that the camera looks at it.
6. Play it back. Whatever is drawn must follow from the tape (`this.tr`, `this.log`, `this.gl`), not from the live state.

Example:

```js
do_sneeze() { this.jobs.push({ id: 'sneeze', t: 0 }); this.say('Crockery, one shelf', 1200, 'Somebody has a cold.'); }
job_sneeze(j, h) { const { S } = this.c; for (let i = 0; i < S.nn; i++) S.v[i * 3 + 1] += .4 * h; return j.t < .5; }
```

## Adding a camera

Add the names of its views to `VIEWS` in `cams.js`, its button to `CAMS` in `ship-ui.js`, and handle it in `run()`. Rooms are described in `SPOT`: a room id and places to stand. A camera inside must not let the sea be drawn through the hull; `O.dry` and `O.setVoid()` take care of that when the camera is in a known room.

## Known gaps

- Lifeboats, davits and an evacuation are being built on another branch.
- Replays of the ship cannot be saved to a file.
- The ship has no rescue scene, touch damage or physics settings.
- `canGlide` relies on the time of last contact, which ice does not refresh; see the gap noted in [physics.md](physics.md).
