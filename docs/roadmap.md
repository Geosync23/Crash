# Roadmap

This page tells what is under way, what is wished for, and what is known not to work. It is a snapshot; when something is finished, move it to [history.md](history.md).

## In progress on other branches

| What | Content |
|---|---|
| People on board (`limp-people`) | They pass out far too easily, and arms and legs go through the hull |
| Cameras (`cams-2`) | Moving the director's picture with two fingers until the next cut; the free camera follows the cockpit section or the largest piece left |

## Wished for next

- **Trains in the city map**, and the highway in a real city.
- **Sound**: brick and timber for buildings, sound in replays loaded from a file, whatever listening on a real phone brings up.
- **More modes** after the trains. Not decided yet.

## Ideas, not promised

- Airport terminal and tower that break
- Saving cars' and ship's replays to files
- Rescue crews in the cars' Downtown

## Known limitations

| Area | Limitation |
|---|---|
| All | Performance on real phones is estimated from counts and timings; only trying it out tells |
| All | Needs WebGL 2. The web page needs a connection for its library and font; the app does not |
| All | Changing between cars in Downtown and the other modes reloads the page |
| Aircraft | Replay files stop working when the structure of that aircraft changes |
| Aircraft | One strip of 640 by 160 m can be dug per crash; beyond it the ground is hard |
| Aircraft | Terminal and tower do not break |
| Sound | A replay loaded from a file is silent |
| Trains | Slow derailments end on their side; the light rail hardly ever goes right over |
| Highway | Fire engines do not climb down to wrecks in the valley of the hill road |
| Cars | Lamp posts and trees in Downtown do not break when a car hits them |
| Cars | At most six vehicles and six obstacles |
| Ship | A line in `ship-sim.js` is partly commented out by accident; see the gap in [physics.md](physics.md) |
| Code | No automatic tests; two very large `main.js` files |

Each page ends with a "Known gaps" section that has the details.
