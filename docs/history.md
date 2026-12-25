# History

What each version brought. The first commit in this repository's present history is a baseline of 0.11, so earlier steps are only known in outline.

| Version | Main additions |
|---|---|
| up to 0.11 | Cars in a test hall. A light jet of riveted sheet metal, then soil that can be dug and thinner, volumetric smoke. The A320 and the Dolphin. A first mid-air collision. The ship, with ice, flooding and sinking. Replays. The Android app. |
| 0.12 | Airfield, alps and ocean. Landing gear. Crews that land and take off. Landings, take-offs and runway scenes with two aircraft. Seven kinds of mid-air approach. 29 more failures for the jets, 18 for the helicopter. Ejection seats, cargo charges. Fly it yourself. Physics settings and presets. Touch damage. Replay files and library. Camera styles. Rescue crews. The side menu. |
| 0.13 | Downtown: twenty buildings that carry real loads, break and collapse, with streets, traffic and signs. Cameras that keep out of walls. |
| 0.14 | A new, clean interface: bottom bar with trays, folding menu, failures of your choice on the main screen. Directors B and C, several views per camera. The airport as its own map, the valley without runways again. Crews that land in fields. Missiles and geese that are really there. Mountains solid at any height. Farms, houses, hangars and the fire station break. |
| 0.15 | Trees and hedges push back. Open landing strips in the farmland. Better missile trails and explosions. Taking the controls gives the chase view at normal speed. "Fly again" after a replay. |
| 0.16 | Cars in Downtown. Goose strikes as often as you like, and a bombardment. |
| 0.17 | Geese bounce, dent, break glass and choke engines. Engine fans turn. A flight deck without pilots flies nothing; knocked-out pilots may wake up. |
| 0.18 | Frame-by-frame stepping in every replay. |
| 0.19 | Far less stuttering: compiled solver for the cars, cheaper ground and contact checks, even pacing, warm-up and rehearsal behind the loading screen. Speed buttons no longer start a paused run. Ship: cameras in the rooms, one that follows the flooding, cutaways and odd angles; people who swim, wade and climb; nineteen mishaps besides the iceberg, wave control, a rogue wave. Rescue scene that grows: more ambulances, police, press, investigators. Back to mark in every replay. This documentation. |
| 0.20 | Highway: pileups with hundreds of vehicles from a modular car pack, drivers of every quality, 27 ways to start one. Ship: runs far lighter (the hull is one rigid body whenever nothing bends, blended wave transforms, furniture left out where it cannot be seen), steams on after the ice, dials for the iceberg, people who keep out of walls and leave by broken windows, free camera under water. |
| 0.21 | Ship: lifeboats on davits and ropes, an alarm, 92 people aboard (57 on phones) who make for the boats; the Coast Guard; a director that goes to the plating as it tears and into the room behind it; X-ray in the free camera; the clean bottom bar of the other modes. Six more places to fly over: jungle, islands, rice terraces, vineyard hills, red plains, cold coast. |
| 0.22 | Trains, first version: four trains, a field and a mountain line, a crossing, 22 failures. Highway: winter and wet roads, a ditch that throws cars across, sound barriers, livelier cars, a third of the triangles, impact cameras, all film styles, a camera to place yourself, replays as files. Ship: 172 people (102 on phones) who panic, shove and fight for the boats. All of these and the aircraft share one camera system: steady tracking, impact directors, cameras you place, and directors whose picture can be turned and zoomed by hand until the next cut. |
| 0.23 | Water maps with waves, craters, rings and floating debris. Every cargo charge goes off and tears a hole; nothing leaves through closed skin; torn-off wings hit the aircraft. All cameras, film styles, placed cameras and turning by hand also in cars and trains. Trains: crossing works with every train, the lake holds wrecks, tank, gates, coupling and points do something, lighter on phones. |
| 0.24 | Rescue. Aircraft: survivors leave the wreck by doors, slides, wings and tears, or on rafts; medics fetch the others; the response follows the need; tape that closes round the main wreckage; lifeboats fetch people out of the water; the claim form waits until the scene has calmed down; a director for the rescue camera; replays show the crash only and bring the scene back afterwards. The same at train wrecks, on the highway from the shoulder. Trains: touch mode with ten tools, replays as files, trees that fall. Phones: less than half the triangles in the aircraft modes (lean.js, herd.js). |
| 0.24.1 | A speed chosen by hand is kept: 1x is real time as long as the device can do it at all, with fewer pictures if need be. Where it cannot, time runs evenly slower and the button says how fast (`src/pace.js`). Train cameras no longer jump after a crash. Free camera: two fingers move it sideways and up and down in every mode, also while it follows something (`src/cams/pan.js`). |
| 0.25 | One interface for all modes: eight fixed places in the bar, the same trays, replay bar, menu and keys (`src/ui/bar.js`). Touch tools for ship and cars, eight failures for cars. Trains: smooth window outlines, loads that hit other wagons, injured people who walk along with a stretcher. The clock never runs backwards after a slow picture, which had thrown cameras about. |
| 0.26 | One health record for everybody aboard, from take-off to the end of the rescue. Cabin crew on jump seats, who open the doors; without somebody able a door and its slide stay shut. Pilots leave through the cabin or a side window, nobody through closed skin. A gathering place outside the tape with a medic and blankets, minibuses that fetch the survivors, ambulances that come and go. |
| 0.27 | The same crashes for about half the computing time in aircraft, 5 to 20 % less in trains (vector WebAssembly, `src/jet/fast.js`). No shader is compiled after loading. The free camera glides when it changes its subject. Injured people who can walk go to an ambulance, not to a bus; vehicles that are boxed in try again. |

What is being worked on elsewhere is in [roadmap.md](roadmap.md).

## Lessons that shaped the code

- **Defaults are sacred.** Settings arrived with a proof that an unchanged setting changes nothing; the checksums come from there.
- **The airfield was drawn once per tile** at first, so there were three in a row. That is why land that exists once has its own copy of the height map.
- **Pieces were invisibly tied together** by inner beams after their skin had parted; `sever()` is the answer.
- **The camera followed a point in thin air** when a break ran between the two halves it averaged. `follow.js` now picks the largest piece.
- **Ordinary cameras failed on long falls**: `cams.js` has shots of its own for them, and `sight.js` has the last word on every outside shot.
- **Stutters came from first times**, not from the physics alone: first drawing, first running, first waking.
- **Interface clutter** led to the trays: whatever is new goes behind a button.
