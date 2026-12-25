# Sound lab

Demos only; nothing here is part of the game. All recordings are CC0 (`credits.json`: title, author, source).
`pick.py` chooses and trims recordings, `snd.py` is the mixing desk, `mix2.py` the aircraft demo, `scene_train.py` and `scene_road.py` the other two.
`capx.mjs` films a crash and writes down what happened in it (`logs/`). `bands.py`, `step.py` and `look.py` measure a mix. `pick/` holds the chosen recordings as Ogg.

## The live engine

`src/sound/engine.js` (buses, voices, `smash()`, slow motion, limiter), `src/sound/scenes.js` (what aircraft, train and highway say to it) and `src/sound/pack.bin` (149 recordings, 1.9 MB, made by `pack.py`).
`render.mjs` renders a logged crash through it at any speed and prints its cost; `live.html` is the page with the three films; `livetest.mjs` clicks through that page. No mode of the game loads any of this yet.
