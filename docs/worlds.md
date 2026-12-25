# Worlds

The land for all aircraft is built by `World` in `src/jet/world.js`. `maps.js` says how each place is shaped, what grows on it and how its light looks. The ship has its own sea and sky in `src/ship/`; the cars use a test hall or Downtown.

## The places

| Id | Name | What is there |
|---|---|---|
| `valley` | Farm valley | Soft soil, fields, hedges, farms, open strips; hills and mountains at the edges. No runway. |
| `airport` | Total Loss International | The valley with an airfield |
| `alps` | High Alps | Snow, rock, fir forest, an airfield in the valley |
| `ocean` | Open ocean | The ship's sea under a clear sky, islands, an airfield on the largest |
| `city` | Downtown | Twenty breakable buildings, streets, traffic, houses at the edge, an airfield nearby |
| `street` | not in the menu | The same town for the cars, crossing at the origin, road at height zero |

Airfields have two parallel runways (2000 and 1800 m) and one that crosses both (1300 m), taxiways, terminal, tower, hangars and a fire station. Hangars and the fire station break; terminal and tower do not yet.

## How the land works

- **It repeats every 4096 m** in x and z. An aircraft can fly for ever; `wrap()` in `main.js` moves everything back one tile, as long as nothing has gone wrong yet.
- **Things that exist once** (airfield, town, island) stand only in the home tile round the origin. Maps with such things keep two copies of the land: with and without them. `world.home(x, z)` tells which applies. Use `world.base()` and `world.height()`; do not read the arrays.
- **Height grid**: 1024 by 1024 cells of 4 m. `heightN()` returns height and slope exactly as drawn.
- **`world.over(x, y, z)`** is a cheap test for "certainly clear of the ground". Use it before asking for the height.
- **`world.kind(x, z)`** returns the surface number, `world.surface(x, z)` its description. See the table in [physics.md](physics.md).
- **Drawing**: the terrain is a quadtree with levels of detail. Trees are models nearby and pictures farther away. Shadows of trees and buildings are baked once and redrawn where something falls.
- **Dug ground** has its own finer mesh over the 640 by 160 m strip in `soil.js`.

`world.setMap(id, progress)` frees the old place and builds the new one. Afterwards `world.onMap` lets the mode adapt light and smoke.

## Adding a place

1. **Entry** in `MAPS` (`maps.js`): id, name, a dry one-line blurb. It appears in the menu by itself.
2. **Light** in `LOOK`: sun direction and colour, sky palette, haze, clouds, smoke light. Copy the nearest existing one. `LOOK.airport = LOOK.valley` shows how to share.
3. **Land** in `DEF`:

   | Field | Meaning |
   |---|---|
   | `n` | shader family: 0 farmland, 1 alpine, 2 coral sea, 3 town. The ground shader in `world.js` branches on this number |
   | `height(u, v, x, z, pn, air)` | height in metres for families 1 and 2. `u`, `v` run 0 to 1 over the tile; `pn(x, y, period, seed)` is noise that repeats |
   | `forest(...)`, `tree(...)` | how dense trees stand and of which kind |
   | `erode` | drops of water that carve gullies |
   | `air: () => layout({ id, x, z, elev, keep })` | an airfield |
   | `town: () => plan({ x, z, elev })` | the town |
   | `sea` | true for water at height zero |

4. **Heights must repeat**: use only functions of `u` and `v` that are periodic, or the seam between tiles shows.
5. **Keep the flight path clear.** Without a runway start, aircraft appear within 130 m of z = 0, flying towards +x, at the heights given in [aircraft.md](aircraft.md). High ground belongs away from that line.
6. **A new family number** means new branches in `world.js`: in the ground shader (`land()`), in `kind()`, and in planting. This is most of the work. Reusing a family is far cheaper.
7. **Old replay files** name their map. Never reuse or rename an id. If an existing place changes shape, raise the `land` number written by `saveReplay()` in `main.js` and handle older values.

Test from low and high, at `q=low` and `q=high`, with at least one crash, one try-crew landing without power, and the rescue.

Breakable things for a place:

- **Farm-like buildings** go through `world.barns.add()`; the recipe is the same one the mesh builder draws from, so an undamaged building looks as before.
- **Town buildings** are specs in `city-plan.js`: size, floors, bays, style (`brick`, `glass`, `stone`, `concrete`, `shop`, `carpark`), roof, sign. The file header lists every field.
- **Things that never break** are boxes in `world.solids`.
- Trees and hedges from the planting step are solid by themselves (`wood.js`).

## How pilots choose where to land

This applies to crews that try, in `pilot.js` and `heli.js`.

1. The crew notice a failure after some seconds, depending on what it is.
2. Serious trouble makes them look for a **runway** within reach. Reach is the glide distance without engines, otherwise some kilometres. Both ends of every runway are weighed, and approaches with hills in the way are rejected.
3. With no runway in reach, `find()` in `site.js` looks for **the best open ground**. It tries directions and distances ahead, plus the open strips the farmland was given when it was planted.
4. Each candidate is rated for slope, bumps, trees, hedges, walls, rock, shoreline and anything standing in the approach. Water is allowed and gets a belly landing.
5. Without engines the choice is looked at again on the way down. With engines the crew stick to it.
6. `ahead()` watches for high ground in front and asks for a climb or a turn.

Classic crews do none of this. They hold their line and lose in the end.

## Rescue

`rescue.js` runs after the wreck has settled, if "Emergency services" is on.

- `Rescue.survey()` collects what the crews need to know: wreckage, fires, survivors.
- `later()` and `work(ms)` plan over many pictures, a few milliseconds each: where to start (fire station within 950 m, else a road, else open ground), where to park, routes by A* over a cost grid (`rescue-route.js`), who walks where.
- The size of the response follows the need: `survey()` asks `triage.js` how many are well, hurt or beyond help. There is always one fire engine, one ambulance, a van with cones and tape and the assessor; more fire engines for fires and crowds, more ambulances with everybody who has to be carried, only a few where nobody is left alive. Whoever is not sent leaves a gap in the convoy, so the others arrive exactly when they always did.
- **Tape** (`rescue-tape.js`): the outline is the convex line round what lies together. Groups of pieces with less than 4 % of the wreck, or more than 26 m from the main heap, and lone pieces do not count. Posts stand 6.5 m outside it, move a little where the ground is taken, and leave a gap where nothing helps. Up to six people start at different places and share the line so that all finish at about the same time.
- At sea, lifeboats and a helicopter; the helicopter also comes on land when nothing on wheels gets through.
- `pose(t)` places everybody as a pure function of the time since the call.
- `step()` runs live only: foam really takes fuel out of the fires.
- The claim form opens by itself when the scene has calmed down (`rescue.settled`): everybody out, nobody left to carry, five minutes at the latest. Before that the owner can press *Skip rescue*. It was tried early once (22 s after the call) and taken back: the outcome is part of the total.

`rescue-late.js` adds two later parties, each with its own mesh and its own slow planning: more ambulances and two police cars, then news vans, reporters held back by officers, and investigators with markers. The first party's vehicles, times and random numbers are never touched by it.

All vehicles and people are one mesh; `rescue-models.js` stores the place of every moving part in a small texture.

Planning is done live. No replay shows the crews: entering one clears the scene, leaving it brings everybody back as they were (see [replay.md](replay.md)).

### Those who were aboard

`triage.js` keeps one health record for everybody aboard, from take-off to the end of the rescue: ok, dazed, hurt, unconscious or dead. It watches the jolts every seat gets, thin air, a fire on board, and on the ground heat and water; `seats.js` writes what happens to the pilots in flight into the same record. Whoever was knocked out in the air is still out after the landing. It only reads the simulation. `evac.js` starts when nearly all seats have been still for some seconds. `ways-out.js` then measures the wreck as it lies: where the cabin floor is, where the aisle is broken or blocked by metal, which door frames kept their shape, whether there is room outside. Exits are doors, the overwing exits, open ends of a broken cabin, and, where a part has none, a hole the fire crew cut once they have arrived.

- People are drawn by the cargo mesh as before; the one-piece passengers of the A320 (`sitters` in `a320.js`) get a jointed figure with the same looks when they stand up.
- Queues follow a strict order (row, aisle, exit), so nobody waits for somebody who waits for them. `docs/tools/evac.mjs` empties an undamaged aircraft without graphics and tells who is stuck: 79 people take about a minute by all doors, nearly two by a few.
- **Doors need somebody** (`stewards.js`). The cabin crew get up from their jump seats, open the doors within reach, stand beside them and leave last. Without them a pilot does it, else after 15 to 25 seconds a passenger who sits next to a door, and then not at every door; the exits over the wing are opened by the people in that row. A door nobody can open stays shut, and so does its slide. In a severe crash with almost nobody able nothing opens, and the rescuers have to.
- **Pilots** leave through the flight deck door when the cabin is nearly empty. If the way is blocked, they climb out of a side window, if it is broken or (A320) still slides; otherwise they wait to be cut out. Whoever comes round later gets up later.
- **Nobody goes through closed skin.** `hull-check.js` sorts the sheets of the wreck into boxes and counts what a straight line crosses; aisle, exits and the first steps outside are checked with it. Whoever is shut in is freed through a hole that is cut and drawn.
- **Outside** (`gather.js`) people first run clear near their own exit, then a member of the crew leads them round to one place outside the tape line, on the side the help comes from. An officer and a medic with blankets look after them.
- The A320 has slides, at doors higher than 0.95 m, if she is upright and there is room. Jet and helicopter use their doors.
- Over water the slides lie flat as rafts, tied to the sill: people sit down in two rows from the far end, swimmers climb aboard, and those without a raft tread water until a boat comes. `Ways.drift()` keeps all of it with a wreck that moves.
- `rescue-view.js` directs the rescue camera's first view: exits in use, stretchers, the tape, the crowd, and the press and the investigators as soon as they have come.
- When nothing burns any more the crews go on spraying the hot spot and round it, to be safe: monitors 30 to 45 s, hoses 50 to 80 s (`damp` in `rescue.js`), one stopping after the other. The owner found stopping with the flames too quick.
- `rescue-busy.js`: then the nozzles are laid down where they are; from then on everybody without work finds some, for ten to forty seconds at a time: pump panel, lockers, a tool, a look into the wreck, a short burst on a hot spot, a word with a colleague, a seat on the step with the helmet off. Officers, cone people, waiting medics and the press likewise. If a fire flares up again, they run back to the nozzle. Live only.
- `rescue-care.js`: pairs of medics fetch those who cannot walk, through the same exits, the living first; those beyond help are covered and carried away last.

- **Fetched** (`rescue-bus.js`, the third later party): from two and a half minutes after the call, and after the press, minibuses stop beside the gathering place, one for every thirteen people, or lorries where help did not come by road. People queue, are counted, climb in; the door closes and the bus drives back the way it came, in reverse if it is boxed in. If there are more people than seats, one comes again. Ambulances leave once they carry three, and return while somebody is still waiting. Injured people who came out on their own feet beside a stretcher (trains) walk to an ambulance and leave with it, not with a bus. Where only the helicopter gets through, nobody is fetched.
- `rescue-boats.js`: at sea every lifeboat hauls in whoever is within 75 m, from rafts or out of the water, the hurt first, three at a time, eight to a boat; then it takes them ashore and comes back to wherever somebody is still waiting.
- With "Emergency services" switched off people still get out by themselves (`rescue.alone()`); nobody comes for the others.

### Using the crews in another mode

The highway does this today (`help()` in `src/road/main.js`). Nothing in `Rescue` needs an aircraft.

1. **Make it**: `new Rescue({ scene, world })`. `world` needs `height(x, z)`, `base(x, z)` (without anything dug), `kind(x, z)` (0 soil, 1 road, 2 rock, 3 snow, 4 water), `home()` returning true, `solids: { list: [] }`, `trees: { near: () => [] }`, `hazeUniforms`, `hazeChunk`, `look: { sunC, land, sky }`, and `lines` with `_unwarp` if there are roads to come from: `{ type: 3, seg: [[x, z], [x, z]] }`. Optional: `lens` (the camera; foam farther off gets a simpler shape). For light crews on phones the mode sets `tend.on` and calls `tend(camera, height, sun)` before each picture, see `herd.js`, `sun` (the light with the shadow map), `solids.any(x, y, z)`, `q` (quality), `narrow(x, z)` (true on a road between walls: the crews then come along the shoulder and may stop close to the queue), `cut(ax, az, bx, bz)` (a wall between two points), `sea`, `city`, `air`, `town`.
2. **Call it**: `call(o)` plans at once, `later(o)` with `work(ms)` a little per picture. `o`: `x`, `z` the middle, `r` its size, `t` the time now, `wreck` a flat list of x, z of points of wreckage (a few hundred), `fires: [{ x, z, kg }]`, `survivors: [{ x, z, person }]` those who have to be carried, and `need: { ok, hurt, lost }`, which decides how many come. Without `need` the number of survivors is taken.
3. **A person** is what `people.js` makes: `parts` (chest first) with `p`, `q`, `mass`, `type`, `up`, `ja`, `jb`, and `body`. The crews never move `p` and `q`. They write `sp` and `sq` to the parts: whoever draws people shows them there instead, except in a replay.
4. **Every picture**: `pause(replayOpen)`; when live, `step(dt, { fires })` and then, if `active`, `pose(time)`. `clear()` on a restart.
5. **Camera**: `view(0, time)` returns `{ p, t, fov, id }` or null (then film `focus()`); a new `id` is a cut. `status(time)` is the caption.

The gathering place and the minibuses come with an evacuation: a mode that sets `rescue.evac` and calls `rescue.people(dt, fires)` every picture gets both, as the trains do. On the highway nobody leaves a car on foot, so there are none.

The evacuation (`evac.js`) is for aircraft: it needs a `Shell`, its cargo, and an entry in `CABIN` (`ways-out.js`). For anything else, let those who can walk be, and hand over the others as survivors.

Rule for later additions to this scene: add new arrivals after the existing ones and leave the existing times alone.

## Known gaps

- Six more flying maps are being built on another branch; the table of families will grow with them.
- Terminal and tower of the airport are solid boxes.
- Rescue works in the aircraft mode only.

## The six countries

Six more places share one set of files: `lands.js` (shape, light, settlements), `lands-shade.js` (ground colours), `flora.js` (plants and stone walls), `homes.js` (houses as `barn.js` recipes, so they break the same way), `grow.js` (levelling, roads, planting, open stretches to land on) and `lake.js` (calmer water; it answers the same questions as `sea.js`).

Four of them have water: `jungle`, `isles`, `terraces` and `moor`. How high it runs is one line per place in `SWELL` in `swell.js`: gentle swell on the cold coast and round the islands, small ripples on the rivers. Waves fade with the depth of the water, so none climbs a beach. A new place with `water` needs a line there; without one it gets the ripples of `terraces`.

| id | Name | Character |
|---|---|---|
| `jungle` | Green Basin | Closed canopy, brown river with sandbanks, mist; almost nowhere to land |
| `isles` | Palm Islands | Fourteen islands round a lagoon, a fishing village, a grass strip |
| `terraces` | Rice terraces | Limestone towers, flooded paddies, villages |
| `vines` | Vineyard hills | Vines, olive groves, cypress lanes, a stone town on a hill |
| `outback` | Red plains | Red earth, dry riverbed, a rock dome, one homestead with a dirt strip |
| `moor` | Cold coast | Cliffs, heather, walled fields, a harbour village |

Landmarks that exist once stand only in the home tile and do not repeat. These maps build two copies of the land, as the airport and Downtown do, and load more slowly than the valley.
