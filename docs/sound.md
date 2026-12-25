# Sound

`src/sound/`. Real recordings only (all CC0; who made them: `src/sound/credits.json`), set off by the physics at the moment something happens. In the aircraft, the trains and on the highway; cars and ship are silent so far.

- `engine.js`: Web Audio. Three buses (beds, details, big moments), five places from left to right, at most 64 recordings at once, a limiter at the end. `smash()` builds a crash from many recordings: a crack, folding metal, a tail. Each crash strikes and dies away for itself; without that, many crashes become one wall of noise.
- `scenes.js`: what each kind of vehicle says to the engine, once per picture. `Aircraft`, `Train`, `Road`. What they need is gathered by `hear()` in `jet/main.js`, `train/hear.js` and `road/hear.js`; `ears.js` has what they share (blasts, sirens, being inside).
- `live.js`: one `Live` per mode: starts at the first touch (browsers allow no sound before), remembers what happened and plays it again in the replay from the camera's place, holds the menu section **Sound** (on or off, loudness; one setting for all modes, `tl-sound`).
- `pack.bin`: all recordings, small mp3s with an index in front. Made on the branch `sound` by `docs/sound-lab/pack.py`; that branch also has the demos, the measuring tools and the logs.

In the aircraft: `hear()` in `src/jet/main.js` reads the state and changes nothing. Engines follow their real thrust and fade when the fuel is gone, the rotor follows its real speed, inside the cabin the world is dull, water splashes, sirens come with the rescue. A replay loaded from a file has no memory of what happened and stays silent.

Taste, from the user: a full-bodied, rounded impact; real sounds, no synthesis; never the stock metal clinks of game sound packs. `ring()` in the lab's `snd.py` measures how much a clip rings like a bell; clips above .4 are refused.

Cost: about 0.1 ms a picture for the game, about a tenth of one processor core for the browser's audio thread on the build machine. Not measured on a phone.
