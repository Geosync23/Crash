# Decisions and lessons

Why things are the way they are. Newest insights are worked into the topic they belong to. For what exists see the other pages; this one is for whoever wonders "why not simply ...?".

## Foundations

| Decision | Reason | Consequence |
|---|---|---|
| Plain ES modules, no bundler | Runs from any static server, in the web version and inside the Android app from the same files | Import map for three.js; `android/offline.mjs` rewrites the addresses for the app |
| One riveted `Shell` for aircraft, ship and trains | Tearing along the load instead of along prepared cuts was the owner's first wish ("not like Legos") | Beams along sheet edges carry rivets; nodes split; everything else hangs on nodes |
| Solvers in WebAssembly with the JavaScript kept beside them | Two to three times faster; the script version stays as fallback and as reference | Same arithmetic in the same order: results are identical, which the checksums prove |
| Own random numbers in the physics | Repeatable crashes for comparison | `rnd()` in physics, `Math.random` only for looks |
| Cars, aircraft, ship, highway and trains have separate main loops | They grew one after another and need different things | What is shared lives in small modules (`frames.js`, debris, people, rescue, cameras); some duplication is accepted |
| Page reload between modes that need different land | The land modules keep one world per page | `?app=` says where to open |

## Making it run on a phone

The order in which the causes were found, each by measuring, not by guessing:

1. **First appearance.** Shaders are compiled and buffers uploaded when something is first drawn, usually at the impact. Everything is drawn once behind the loading screen (`warm()`), and a hidden crash is played there (`rehearse()`), which also lets the engine optimise the script.
2. **Work in one frame.** Rescue planning took 380 ms at once. Long work is now a generator with a time budget per frame.
3. **Soft bodies where nothing bends.** The ship computed every node of its steel 600 times a second while sailing. As long as nothing bends or touches, a hull moves as one rigid body; soft again just before it matters. Train cars follow the same idea; highway vehicles are on rails until something happens.
4. **Drawing what nobody sees.** Furniture and people were 218,000 triangles, twice with shadows, also from outside. Merged meshes are sorted (outside, people, large, small) and drawn up to a limit that depends on distance; only outside parts cast shadows; people have a light version.
   The aircraft had the same fault in another place: every popped rivet was drawn with 44 triangles, up to 300,000 in one picture, each of them two pixels wide. Nobody had suspected rivets; a list of all meshes by triangles (`docs/tools/triangles.js`) showed it at once.
5. **Transforms every frame.** The sea is computed 15 times a second per wave patch, staggered, and blended; the difference is at most 2 mm.
6. **Jerks.** When a device cannot keep up, time runs evenly slower instead of stopping and jumping. `src/pace.js` decides for all modes: by itself the game keeps about thirty pictures a second; a speed chosen by hand is kept down to ten. The first version gave physics a fixed 13 ms per picture, which slowed time without need whenever drawing was slow, and followed every measurement, which made everything lurch. Tests ran with the pacer switched off, so nobody saw it: try `docs/tools/pacing-phone.mjs`.
7. **Resolution** is lowered only when the graphics chip is the limit.

A later lesson from the crowd on the ship: people who collect well over a hundred properties one by one turn into slow dictionaries inside the engine. Declaring them all in one class (`src/ship/person.js`) made the crowd several times cheaper without touching what it does. Declare new properties of a person there.

Changes 3 to 5 took the ship from "running pretty poorly" to "pretty smooth" on the owner's phone; that is the only real measurement we have, all others come from software rendering.

## Physics choices

- **Failures act on the simulation, never on the result.** Snapping a ship pushes the middle up, the ends down and weakens one frame; the break is computed.
- **Geese dent, they do not pierce.** Glass may break; a hull tears only after more than four hits on one spot.
- **Closed metal is closed.** Loose things used to meet the hull only at its corners, and only after touchdown; the rest flew through the skin. They are now swept against the sheets.
- **What comes off can come back.** Pieces hit each other in the air. A piece that gets stuck in another must cut its way out, because holding it there looked like glue.
- **Blows may not add up.** When eighty suitcases hit one panel in the same picture, each must see how fast the panel moves by then; otherwise energy appears from nowhere.
- **Nobody at the controls, nobody flying.** Steering depends on the crew being present and conscious.
- **Looking dead is a bug of the muscles, not of the health.** The report was that everybody dies when geese hit the jet. Nearly everybody was well: with the first failure the limbs came alive with hardly any muscle behind them and hung through the floor. Record state and picture apart before changing either.
- **Measure people against the aircraft, never against the ground.** Three faults were one: a belt that opened at 120 m/s threw its owner through the cabin at a share of that speed, the headwind blew indoors, and the speed itself counted as an injury.
- **Panic is a crowd, not an animation.** People aboard are discs that push, shove and lose their balance, and their poses follow from how they really move. Loose jointed bodies are kept for falls near the camera, because ten jointed parts per person is what a phone cannot pay for a hundred times over.
- **The ship always meets the ice** (`aim()`, course correction, a gentle pull at the very end), because that is the point of the mode; everything after it is free. She steams on afterwards unless stopped dead, badly flooded or being abandoned.
- **The hill road has a coordinate of its own.** Hairpins were wanted because a car that falls from one leg can land on the next; with them x no longer names a place on the road. Distance along the road and metres beside it do, on both maps, and the flat one gives the same crashes as before.
- **Highway accidents stay on their side** unless something reaches the other one. Half pipe stretches exist to make that happen.
- **Loose things ride along cheaply** until the thing they stand on tilts, stops or tears; from then on they are bodies.
- **Craters and marks are part of the ground**, not decals, so that later wreckage feels them.

- **Wear is slow, tears are rare, bending is easy.** The trains went the way of the aircraft: cars that stay recognisable are more violent to look at than a cloud of scraps, and only a body that survives can roll.
- **Track is conserved.** A rail leaves its place only by becoming a loose rail. When there are no more loose ones, the rest stays put.
- Train failures must have a consequence one can watch: a parted coupling ends in a collision, open gates put somebody on the crossing, a leaking tank burns and goes up.
- Flagged test runs are traced to their cause before a limit is changed. Three of them were real faults (sinking cars, passengers left behind, wagons climbing the rail), two were the test's own measure (wind counted as energy from nowhere, distance measured from a car that had driven on).

## Cameras and interface

- The camera follows the largest surviving piece, not the average of the wreck: the average is a point in empty air.
- A director's place is chosen by score (distance, angle, clear sight, nothing in front of the lens) and then left alone; few cuts, slow drift.
- At a hit the order is: contact from outside, the room behind the tear, along the damage, then the consequences.
- One slim bar with trays in every mode. Whole rows of buttons covered a third of an upright phone before.
- **A hand that has learned one mode knows them all.** Eight fixed places, the same words and icons; a place never moves, it goes grey or empty. Replay and Exit share a place, so the thumb goes in and out at the same spot.
- On a phone one tray at a time: two of them hid the crash.
- Choosing a speed while paused only chooses. Marks: *Back to mark* returns and plays, because that is what marks are for.

## Humour and tone

The frame is an insurance claim: running total, feed of dry entries, a form with a stamp. The joke is always on paperwork and equipment, never on people being hurt. Animals get away. Survivors are "collected"; the texts keep to property and paperwork.

## After the crash

- **The scene is live, the replay is the crash.** The crews were once part of the replay; what stayed visible by mistake looked like a fault, and minutes of clean-up made the crash a dot on the timeline.
- **Feature there, nobody saw it.** The press had worked for two versions, but the claim form covered it and no camera turned to it. Check when and where a player looks, not only whether something exists.
- **A strict order beats distance rules.** Queues in which everybody stops for whoever is close lock up. Row, aisle, exit, and always the one nearer to being out first: no cycles, no deadlock.
- **People are drawn elsewhere, not moved.** The simulated bodies stay where the crash left them, so nothing afterwards can alter the physics or the tape.
- **The injured who can walk, walk.** More stretchers did not help at a train wreck, the ways are too long. Those able to stand go along with the next stretcher, in small groups.

## Testing without a graphics card

Everything was built and judged with software rendering: pictures, stepping by hand, per-function profiles, headless runs. Frame rates on real devices are therefore unknown until the owner has played a version. Lessons:

- Compare before and after in the same run; a busy machine makes absolute times useless.
- A test's own limits can look like failures of the game (time-outs reported as misses, heights measured from the valley floor).
- Look at the picture. Numbers were fine while a camera stared at a wall, a panel covered a button, or an old frame was photographed.
- Many crashes, not one: soak tests of 50 random crashes per vehicle found what single runs never showed.
- **Main menu as a gallery** (0.29). Its own small files instead of the modes' code, because the menu has to be there in a second and a mode takes ten. Baked with the game's own shaders so that liveries never have to be painted twice.
