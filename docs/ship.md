# Ship

M/V *Total Loss*, port of registry "Port of Claims", is a 68 m expedition ship. She sails in open water; nothing happens until you say so. Send for an iceberg made to your wishes, or wreck her in one of twenty other ways. She floods room by room, lists, may break in two, and sinks.

Code: `src/ship/`. The simulation files (`ship.js`, `ship-sim.js`, `flood.js`, `ways.js`, `waves.js`, `patch.js`) do no drawing. `ship-sim.js` can be run without a browser.

## What the player gets

- **Set-up**: speed 3 to 24 knots, waves from flat to absurd, watertight doors and pumps on or off.
- **Iceberg**, the first of the failures: time stands still, a sheet opens, and the ice lies where it will be, ahead of her. Angle 0 to 90 degrees (0 is bows on, 90 a graze), three shapes (Pinnacle, Slab, Dome), size (about 16 to 250 m), distance, how much stands above the water, jaggedness and hardness. *Send it* lets both go on, *Cancel* takes it away. Once a voyage, while she is whole and under way. She steers for the ice and meets it at any setting.
- **Run**: a side view of the hull filling up, dials for trim, list and water aboard, a claim that climbs. Auto speed slows down for impacts and fast-forwards while nothing much happens; by hand from 1/400 to 60x.
- **Cameras**: Director, Free, Flooding, Cutaway, Saloons, Cabins, Machinery, Bridge, Odd angles, Underwater, Drone, and Rescue once the service is out. Tapping the active one shows its next view.
- **Replay** of the whole sinking, frame by frame if wanted.

## The failures

`failures.js`, class `Mishaps`, started from the Failures button:

| | |
|---|---|
| Steel | Snap her in half, Unzip a seam, Lose the funnel, Unbolt everything |
| From above | Giant blade: hangs over her until a place has been chosen, then cuts her there, up to three times. Drop a weight (iron, safe, piano, engine in turn), Giant hail, Missile |
| From the sea | Rogue wave, Torpedo, Whale (it swims off unharmed) |
| From inside | Boiler explosion, Engine room fire, Cargo shifts, Open the sea valves, Lights out |
| Handling | Lift and drop, Tip her over, Stuck full ahead, Jam the rudder |
| Boats | Snap a boat rope: the worst loaded one, or the next to be lowered |

The wave slider also works during the run.

## After the ice

`drive()` in `ship-sim.js`: she steams on, a little slower the further she is down by the bow, and steers away from the ice. She stops when the blow took most of her speed, when trim, list or water aboard get serious, when power fails, or when `M.abandon` is set (the alarm, or help being called).

## The crowd and the lifeboats

172 people are aboard on a computer, 102 on a phone. `crowd.js`, `crowd-pose.js` and `lifeboats.js` look after them from the first blow on:

- **Before:** some stand about on deck and in the saloons. **At the blow** everybody is startled at once, some are thrown; how frightened they are (`P.fear`) follows the speed of the blow, list, trim, water and the lack of places (`Evac.dread`).
- **On foot** a person is a disc with a speed and a sense of balance. Discs push each other apart, so doors and stairs let only so many through. Whoever is blocked shoves; whoever loses balance goes down and gets up again. Near the camera, and up to a limit (26, phone 9), that is the jointed loose body of `ship-cargo.js`, otherwise a figure lying and sliding.
- **Poses** are worked out, not played back: a foot on the deck moves exactly as fast as the hip moves over it, the knee follows. Each joint then runs through a spring, which blends one doing into the next.
- **Boats** hang on two ropes with real tension. More than 19 people wear the ropes down. Boats go back for swimmers, up to 22 aboard; rafts take 12.
- **In the sea** the nearest swimmers are jointed bodies, the others (`P.ev === 'float'`) a cheap figure that heads for the nearest boat or raft.
- **Light:** `person.js` declares every property of a person at once; without that, reading them is several times slower. Poses, steps and maps of rooms are spread over several pictures for those far off or below deck. `crowd-look.js` draws a 386-triangle figure except for the nearest 16 (phone 6).

`cargo.boats` (class `Evac`) offers `launch()`, `fault()`, `state()`, `people(where)`, `where(person)` and `leave(person)`.

Inside, `nav.js` and `ways.js` show the way round furniture and out of each room; `swim.js` gives the swimmers near the camera their strokes.

## The director at a hit

`looks.js` picks a place once per shot by distance, angle to the plating and clear sight: the contact from outside, the room behind the tear, outside along the gash, then the flooding camera, then the people (`Cams.crowd`: the fullest room or the crush under the boats). Later it returns to them every few shots. Shots last at least 2.6 s. Several failures use the inside view too.

**X-ray** is a switch of the Free camera (key X): hull and decks turn see-through on the side facing the lens, without extra render passes.

## The sea rescue

*Send rescue* in the bottom bar calls the Port of Claims Coast Rescue; *Send more* adds two boats. If nobody calls, they come five seconds after she has gone, or when the claim form would be due for a ship that stays afloat. The form then waits until everybody within reach has been fetched, for at most 100 seconds.

| Who | What they do |
|---|---|
| Two, later four, fast boats | Swimmers first, then people on lifeboats and rafts. While she floats and is steady they lie alongside, a hand goes up a net and wakes people, who climb down one by one. Full boats unload at the cutter. |
| The cutter *Due Diligence* | Fires first (two monitors), then leans on a hull that lists, then takes in swimmers. Carries everybody. |
| The helicopter | People on high decks or on the hull, then swimmers far from a boat. A basket for four, lowered onto the cutter. |
| The press | In the way. It has no righting bag. |

When she is about to go (little freeboard, steep trim, a wave, the back broken) everybody backs off. A boat that is turned over loses its people into the water; the bag on its arch rights it. The others take the passengers off a boat that is damaged.

| File | Role |
|---|---|
| `coastguard-hull.js` | `Hull`: a boat as a rigid body on a dozen floats; engine, rudder, station keeping, contact. `KIND` holds the figures |
| `coastguard.js` | `Coastguard`: the call, who needs help, decisions, routes, helicopter and cable, fires, the track |
| `coastguard-people.js` | Seats, and the poses of people on the way and aboard, as a function of time |
| `coastguard-look.js` | Models, crews, water jets, lights, wash. The only file that draws |
| `coastguard-cams.js` | The five views, and what the director uses |

Things to know:

- It has its own random numbers. As long as nobody calls, a crash is bit for bit what it was without it.
- Somebody in its care has `P.guard` set (the index of the vessel) and their body parts at rest, so that `ship-cargo.js` and `swim.js` skip them.
- `cargo.boats` is optional. Anything floating of type `lboat`, `raft` or `rib` is recognised, and people in it are fetched. If `cargo.boats.leave(person)` exists, it is called when somebody is taken.
- For boarding, doors from the deckhouse to the open decks are added to `LINKS` of `ways.js`, and taken out again by `reset()`.
- `f.cool` on a fire is its history of being put out; `failures.js` reads it, so that the replay burns again.
- The replay has a track of its own (`tr`, ten samples a second) and a list per person of who was taken where and when (`chain`).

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
| `lifeboats.js` | Alarm, davits, ropes, boats, rafts, who does what in the panic |
| `crowd.js`, `crowd-pose.js`, `crowd-look.js`, `person.js` | People on their feet: movement, poses, light figures, their one shape in memory |
| `fittings.js`, `ship-cargo.js` | Everything aboard: boats, machines, crockery, people |
| `swim.js`, `ways.js` | People who are awake swim, wade and climb, and look for the way out through doors, hatches and windows |
| `water-fx.js` | Jets, spray, and the water surface inside rooms |
| `failures.js` | The twenty mishaps |
| `ship-tape.js` | Recorder |
| `cams.js`, `ship-ui.js`, `hand.js`, `main.js` | Extra cameras; markup and styles; touch tools; the mode itself |

### Holes and water

Every edge of watertight plating is watched. When it opens, the true gap becomes a hole at that place; rivets that have sprung let water weep in. Holes close together are merged. Water runs through doors, stairs and hatches to the next room. Pumps share a fixed capacity between the wet holds and stop when the power goes, which happens when the engine room or the generators have flooded.

Doors start to close four seconds after the first wound, if switched on. Lamps dim and go out section by section.

### Breaking in two

Past a certain trim, chosen at random per run, the deck begins to part at the weakest frame (`fatigue()`). When the fore and aft pieces are no longer joined, `snap()` splits the simulation into two hulls, each with its own water.

### Two speeds of simulation

`M.step()` moves every plate at 600 steps a second. `M.glide(dt)` moves the ship as one rigid body, dents included, while water goes on flowing. The main loop uses `glide` at every speed of time whenever `M.canGlide` says that nothing bends or touches: on the way to the ice until about a second before it, and again while she only floods. That is what makes the mode run on a phone; whatever bends steel must make `canGlide` false (`M.busyFx`).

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

Add the names of its views to `VIEWS` in `cams.js`, its id to `CAMS` in `main.js`, and handle it in `run()`. Rooms are described in `SPOT`: a room id and places to stand. A camera inside must not let the sea be drawn through the hull; `O.dry` and `O.setVoid()` take care of that when the camera is in a known room.

## Known gaps

- In a fast sinking more people reach the sea than find a place in a boat, and boarding the rafts takes minutes.
- A boat that is half full of water is not bailed out; it counts as lost.
- Swimmers after a break in two have not been examined closely.
- Replays of the ship cannot be saved to a file.
- The ship has no physics settings. Funnel and roofs can be dented by hand but not cut or punched: `touch.js` takes their kinds for inner walls.
- Far below the surface a sunken hull can be thrown about at absurd speeds by the simulation. Nobody sees it; the rescue service ignores a wreck below 26 m or faster than 22 m/s.
- People who go down inside the ship are out of the rescuers' reach.

**The giant blade** (`blade.js`): `fail('blade')` only starts the aiming (`aiming()` in `main.js`: slider, tap on the ship, time at a tenth); `dropIt()` fires it. As the slanted edge passes a corner of the plating, `Shell.divide()` splits it into a sheet for each side of the line, and frames that still span the line are severed. `M.win` tells `sort()` which two pieces are the ship from then on, those next to the first cut; `snap()` does the rest as for any broken back. Pieces cut off later are flotsam.

**The iceberg** is made behind the loading screen and waits out of the world (`Ice.park()`: `live` is false, nothing meets or draws it, snapshots mark it). `floe()` in `main.js` opens the sheet, `lay()` puts the ice on her course with `aim()`, `shift()` and `unshift()` carry it with its loose ice, `send()` makes it real (`M.bound`, `G.aimX`, `G.sent`). The bergs on the horizon follow the ship (`Ice.follow()`), so she never gets there. In tests: `__ship.ice()`.
