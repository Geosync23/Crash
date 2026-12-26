# Documentation

Total Loss is a soft-body crash simulator for browsers and Android: cars, aircraft, a ship and a highway, in plain JavaScript with three.js. These pages explain what it is, how it is built, and how to go on with it.

They describe the code on the branch they are stored in. Features being built elsewhere are listed in [roadmap.md](roadmap.md).

## Start here

**You own the project, or just want to know what it is.** No programming needed:

1. [overview.md](overview.md): what the game does, and the rules it follows
2. [history.md](history.md): how it got here
3. [roadmap.md](roadmap.md): what comes next, and what does not work yet
4. [release.md](release.md): above all the part about the signing key, which must not be lost

**You are going to work on the code.** In this order:

1. [../AGENTS.md](../AGENTS.md): one page with the essentials
2. [overview.md](overview.md): the rules of taste decide many technical questions
3. [architecture.md](architecture.md): the parts and how a picture is made
4. [development.md](development.md): running, testing, conventions, traps
5. [physics.md](physics.md), then the page of the mode you are changing

## All pages

| Page | Content |
|---|---|
| [overview.md](overview.md) | Modes, vision, rules of taste, glossary |
| [architecture.md](architecture.md) | Module map, loading and switching, frame loop, data flow, settings |
| [physics.md](physics.md) | Shell, solvers, cars' engine, ground, water, buildings, people, ship, reference checks |
| [aircraft.md](aircraft.md) | Flights, crews, failures; adding a failure, craft or camera |
| [cars.md](cars.md) | Planner, Downtown; adding a car or test |
| [ship.md](ship.md) | Simulation, mishaps; adding a failure or camera |
| [highway.md](highway.md) | Traffic, drivers, pileups, failures; checks and measuring |
| [sound.md](sound.md) | Sound: what is heard, how it is made, where the recordings come from |
| [worlds.md](worlds.md) | Maps, terrain, landing places, rescue; adding a place |
| [rendering.md](rendering.md) | Skins, smoke, sea, quality, warm-up |
| [replay.md](replay.md) | Recording, tracks, file format, compatibility |
| [interface.md](interface.md) | Bar, trays, menu, cameras, keys, texts |
| [claim.md](claim.md) | The claim report: pages per mode, where the numbers come from, adding a page or a line |
| [cameras.md](cameras.md) | Every camera, where it is, how a shot is chosen, why pictures tremble |
| [development.md](development.md) | Running, tools, measuring, conventions, traps |
| [release.md](release.md) | Versions, web, Android, checklist |
| [decisions.md](decisions.md) | Why things are the way they are, and what was learned |
| [history.md](history.md) | What each version brought |
| [roadmap.md](roadmap.md) | In progress, wishes, limitations |
| [trains.md](trains.md) | Design of the coming train mode |

Scripts are in [tools/](tools/). Each page with open points ends with "Known gaps".

## Where do I look for ...?

| Question | Page |
|---|---|
| Why does metal tear the way it does? | [physics.md](physics.md) |
| Did my change alter the crashes? | [physics.md](physics.md), reference checks |
| Why does the page reload when I change modes? | [architecture.md](architecture.md) |
| Why does it stutter at the first impact? | [rendering.md](rendering.md), warm-up |
| Why does an old replay not open? | [replay.md](replay.md), compatibility |
| Where do I put a new button? | [interface.md](interface.md) |
| How do I take a picture without a graphics card? | [development.md](development.md) |

## Keeping this up to date

A change that alters behaviour, an interface or a file format updates its page in the same commit. Correct a wrong sentence when you find it; a wrong document is worse than none.
