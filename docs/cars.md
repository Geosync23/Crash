# Cars

Cars were the first mode. They have their own engine (`src/physics.js`), renderer (`src/view.js`) and recorder (`src/replay.js`).

## What the player gets

1. **Plan.** Drag vehicles on the floor, turn them with the white handle, set speed (0 to 60 m/s) and colour, add obstacles. Lines show the paths and a marker shows where contact is expected. Up to six vehicles and six obstacles.
2. **Run.** Time slows down just before contact. Cameras: Director, Free, Chase, In the car, Overhead. "Detonate" blows up a fuel tank, up to three times a run.
3. **Replay** with timeline, speeds and frame steps.
4. **Claim form** with cost per vehicle and dry remarks.

Seat belts can be switched off. The set-up is remembered per place.

| Vehicle | Key in `garage.js` | Weight |
|---|---|---|
| Regent 400, saloon | `sedan` | 1480 kg |
| Pip 1.0, hatchback | `hatch` | 1040 kg |
| Stiletto GT, sports car | `coupe` | 1390 kg |
| Landlord V8, off-roader | `suv` | 2280 kg |
| Loaf Transit, bakery van | `van` | 1980 kg |

Obstacles: concrete wall, lamp post, launch ramp.

Ready-made tests in the hall: Offset head-on, Concrete wall, T-bone, Lamp post, Ramp, Tailgater, Four-way stop. In Downtown: Red light, Shop front, Head-on, Rush hour, Getaway, "First floor, please", Four-way.

## Downtown

`street.js` puts the cars into the same town the aircraft use, built with the hidden map `street`: the town with its main crossing at the origin and the road at height zero.

- The buildings are the breakable ones from `jet/building.js`. The cars are shown to them as if they were one aircraft: an object `S` with positions, velocities and masses.
- Lamp posts and trees near the scene become fixed obstacles in the cars' engine. They do not snap here, unlike under an aircraft.
- Moving traffic is kept at least 62 m from the scene, and parked cars near it are removed.
- The hall's objects are hidden and the light, sky and camera range are swapped in `open()` and `close()`.

The first visit builds the land, which takes a while. Because this land and the flying maps share module state, switching between them reloads the page; see [architecture.md](architecture.md).

## How a car is built

1. `garage.js` holds a definition: length, width, wheel positions, the bonnet and roof line, pillars, price, colours.
2. `car.js` `surfaces()` turns it into smooth outer surfaces, `structure()` into nodes and beams, `mesh()` into the visible car.
3. Every vertex of the mesh is bound to a cell of eight nodes. The graphics card bends the mesh with the nodes, so the engine only moves about 500 points.
4. `template()` does this once per model. `new Car(world, key, definition, options)` places a copy.

What can come off is listed in `PART_INFO` (bonnet, doors, bumpers) and in the mesh's attachments (mirrors, lamps, exhaust and so on), each with a price and a damage threshold. `inspect()` in `main.js` checks panes, attachments, wheels, radiator and fire once per picture after first contact.

## Adding a car

The easiest way is to start from an existing car and change what differs. Below the `CARS` table in `garage.js`:

```js
CARS.wagon = { ...CARS.sedan, name: 'Regent Estate', blurb: 'The saloon, with a shed', L: 4.8, mass: 1560,
  H: [[2.4, .69], [2.0, .8], [1.5, .885], [.9, .955], [0, .965], [-1, .985], [-2.4, 1.03]], /* body line, nose to tail: [x, height] */
  xC: -2.2, xRR: -1.9, yRR: 1.4, /* foot of the rear pillar, end of the roof and its height */
  lid: 'hatch', price: 34500, colors: ['#1f3f6e', '#dfe3e6'] };
```

This one builds and stands on its wheels; its crash behaviour has not been tuned. The palette, planner and set-ups pick up new keys by themselves. A definition that leaves out a field its shape needs fails in `template()` with an error about a missing cell.

- `pre` is the spring preload that makes the car stand at its drawn height. Find it by letting the car stand still and adjusting until it neither rises nor sinks.
- Compare with the nearest existing car; proportions far outside them may produce bad cells.
- Look at it from every side, then crash it head-on, sideways and into the pole.
- Names must be invented.

## Adding a test

Add a line to `TESTS` or `TOWN` in `src/main.js`. `c(key, x, z, degrees, speed, colour)` places a car, `p(key, x, z, degrees)` an obstacle. Entries in `TOWN` may name the spot they are about as a third element.

## Adding a camera

Add it to `CAMS` and a branch in `camera()` in `src/main.js`. The cars do not use `cams.js`.

## Differences from the other modes

- Replays cannot be saved to a file: the recorder keeps functions for one-time events such as a door coming loose, and functions cannot be written down.
- No physics settings or rescue crews. Touch tools and failures are single taps (`src/car-mishaps.js`).
- The interface is the older one: a dock while planning, strips of buttons while running.
