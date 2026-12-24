# Overview

This page is for everyone, including people who do not program.

Total Loss is a crash simulator. You pick a vehicle, make something go wrong and watch what happens, at any speed, from many cameras. At the end you get a pink insurance claim form with the bill. It runs in a web browser and as an Android app that works offline.

There is no script and no animation of a crash. Cars, aircraft and ships are built from thousands of small weights joined by springs that bend and break. What you see is what those springs did, so no two crashes are the same.

## What you can do

| Mode | What it is | Details |
|---|---|---|
| Cars | Set up a crash on the floor of a test hall, or in the streets of a small town with breakable buildings | [cars.md](cars.md) |
| Jet | A light business jet | [aircraft.md](aircraft.md) |
| A320 | An airliner with a full cabin | [aircraft.md](aircraft.md) |
| Dolphin | A ten-seat helicopter | [aircraft.md](aircraft.md) |
| Ship | A 68 m expedition ship, an iceberg, and twenty other ways to end the voyage | [ship.md](ship.md) |
| Highway | Eight lanes of rush hour without a central barrier, in four kinds of weather, and 28 ways to start a pileup | [highway.md](highway.md) |

The three aircraft share one flight simulator with five places to fly: a farm valley, an international airport, high mountains, the ocean and a small city. See [worlds.md](worlds.md).

Every mode has a replay with a timeline, slow motion and frame-by-frame steps. Replays of flights can also be saved, named, exported as a file and opened again on another device. See [replay.md](replay.md).

## Rules of taste

These are standing decisions of the owner. They come before technical convenience, and every change should be checked against them.

| Rule | What it means in practice |
|---|---|
| The default feel stays | The way things crash today is liked. New behaviour is added beside it, as an option. An unchanged setting must give an unchanged crash. |
| Everything is simulated | No canned animations or scripted break-ups. A failure weakens, cuts, pushes or blocks something real; the physics does the rest. |
| Nothing disappears | Wreckage, seats, rivets and glass stay where they come to rest. Pieces are not faded out or swept up. |
| Large sections survive | After a crash there should be recognisable parts: a tail, a length of cabin, a wing. Not only confetti. |
| Smoke is see-through | Smoke and fire add to the picture; they must not hide the crash. |
| No sound | The game is silent by decision, not by omission. |
| Dry insurance humour | Texts are deadpan remarks by a claims department: "Two green lights. There should be three." |
| Fictional brands | Airlines, companies, streets and shops are invented. No real operators, makers' logos, landmarks or events, and nothing that recalls a real attack. |
| Nothing gory | People are simple jointed figures. There is no blood and no injury on show. |
| Clean interface | Little on screen, everything else behind a button that opens and closes. |
| Runs on a high-end phone | Every feature is designed with a phone in mind, not trimmed for one afterwards. |
| Opens on an aircraft | A first visit starts in the jet. Later visits return to the aircraft, ship or highway used last; after the cars it is the jet again. |

Two names are close to the real world: the buttons "A320" and "Dolphin" are names of real aircraft types. Their liveries and operators are invented.

## What makes it work

- **Metal** is a skin of triangles that dents, stretches and tears, held at the seams by rivets that pop one at a time.
- **Ground** can be dug. Wreckage ploughs furrows and throws up earth; runways and rock do not give way.
- **Buildings** carry their own weight. Knock out enough columns and the floors above come down.
- **People** sit in their seats, belted in, with arms and legs that swing. If the seat goes, they go with it.
- **Crews** fly, and if asked to, they really try: they pick a runway or a field, lower the wheels and brake.
- **Rescue** arrives after a crash: fire engines, ambulances, a van with cones, and an assessor in a very small car. How many depends on how many need help. Survivors leave by the doors, on slides or rafts where the aircraft has them; the press comes when the work is done.

## Words used in these documents

| Word | Meaning |
|---|---|
| Node | A small weight; a corner of the metal |
| Beam | A spring between two nodes that can bend for good and break |
| Sheet | A triangle of metal between three nodes |
| Shell | A whole vehicle made of nodes, beams and sheets |
| Craft | One aircraft type: its shape, paint, failures and cameras |
| Tape | The recording that a replay plays back |
| Tray | A strip of buttons that opens above the bottom bar |
| Claim | A line on the insurance form, with a price |

Next: [history.md](history.md) for how it grew, [roadmap.md](roadmap.md) for what is planned, or [architecture.md](architecture.md) for how it is built.
