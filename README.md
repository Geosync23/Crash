# Total Loss

A soft-body crash simulator for the browser and for Android. Wreck cars in a test hall or a small town, bring down a private jet, an airliner or a helicopter, or steam a ship into an iceberg, and watch the insurance claim climb.

Nothing is scripted. Vehicles, ground and buildings are simulated, so every crash is different, and every piece stays where it lands. You can watch in slow motion, from many cameras, and step through the replay frame by frame.

## Play it

There is no build step. three.js and the font load from the network, so you need a connection. Serve the folder and open it:

```sh
python3 -m http.server 8000
```

Then go to http://localhost:8000. Add `?app=cars`, `jet`, `a320`, `dolphin`, `ship` or `road` to pick a mode. You need a browser with WebGL 2.

| Mode | In short |
|---|---|
| Cars | Place vehicles, set speeds, press Start. In the test hall or Downtown |
| Jet, A320, Dolphin | Press Fail and choose what goes wrong, damage the aircraft by hand, or fly it yourself. Five places, takeoffs, landings, collisions, rescue crews |
| Ship | Set out in open water, then send for an iceberg made to measure, or one of twenty other mishaps |

## Documentation

Everything is in [docs/](docs/README.md).

| If you want to | Read |
|---|---|
| know what this is and where it is going | [Overview](docs/overview.md), [History](docs/history.md), [Roadmap](docs/roadmap.md) |
| start working on the code | [AGENTS.md](AGENTS.md), [Architecture](docs/architecture.md), [Development](docs/development.md) |
| understand the simulation | [Physics](docs/physics.md), [Worlds](docs/worlds.md), [Rendering](docs/rendering.md) |
| add something | [Aircraft](docs/aircraft.md), [Cars](docs/cars.md), [Ship](docs/ship.md), [Highway](docs/highway.md), [Interface](docs/interface.md) |
| work with recordings | [Replay](docs/replay.md) |
| publish a version | [Release](docs/release.md) |

## Where things are

| Path | Content |
|---|---|
| `index.html`, `style.css`, `src/app.js` | The page and the mode switch |
| `src/*.js` | Cars |
| `src/jet/` | Aircraft, landscape, buildings, rescue, replay files |
| `src/jet/craft/` | One definition per aircraft |
| `src/ship/` | Ship, sea, ice and flooding |
| `src/road/` | Highway: traffic, drivers, vehicles and pileups |
| `android/` | Builds the offline Android app |
| `docs/tools/` | Small scripts for testing without a graphics card |

Each source file describes its interface at the top; the full module map is in [Architecture](docs/architecture.md).

All companies, airlines and places in the game are invented.
