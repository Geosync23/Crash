# Roadmap

This page tells what is under way, what is wished for, and what is known not to work. It is a snapshot; when something is finished, move it to [history.md](history.md).

## In progress on other branches

None of this is in the version described here.

| What | Content |
|---|---|
| Lifeboats | Boats, davits, ropes that snap, many more people aboard, an evacuation. "Snap a boat rope" waits for it |
| Six new flying maps | Mostly sparse and rural, with varied land and cultures, jungle, a string of islands, small towns with breakable buildings |
| Trains | A new mode. The design is in [trains.md](trains.md): four trains, a field with a level crossing, a mountain line with tunnels, a bridge and trestles |
| Highway pileup | A new mode: hundreds of vehicles on a road without a central barrier, drivers of every quality, chain reactions |

## Wished for next

- **Coast Guard** for the ship: arrives after she has sunk, or earlier when called. Pulls people from the water, fights fires, tries to come alongside, and can get caught in it.
- **Trains in the city map**, once the train mode stands by itself.
- **More modes** after the trains. Not decided yet.

## Ideas, not promised

- Airport terminal and tower that break
- A low graphics mode in the menu
- Saving cars' and ship's replays to files
- The bottom bar and trays for cars and ship
- Rescue crews in the cars' Downtown and in saved replays

## Known limitations

| Area | Limitation |
|---|---|
| All | Performance on real phones is estimated from counts and timings; only trying it out tells |
| All | Needs WebGL 2. The web page needs a connection for its library and font; the app does not |
| All | Changing between cars in Downtown and the other modes reloads the page |
| Aircraft | Replay files stop working when the structure of that aircraft changes |
| Aircraft | One strip of 640 by 160 m can be dug per crash; beyond it the ground is hard |
| Aircraft | Terminal and tower do not break |
| Aircraft | Rescue crews are missing from replays opened from a file |
| Cars | Lamp posts and trees in Downtown do not break when a car hits them |
| Cars | At most six vehicles and six obstacles |
| Ship | A line in `ship-sim.js` is partly commented out by accident; see the gap in [physics.md](physics.md) |
| Code | No automatic tests; two very large `main.js` files |

Each page ends with a "Known gaps" section that has the details.
