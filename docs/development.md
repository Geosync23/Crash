# Development

## Run it

There is nothing to build. Serve the folder and open it:

```sh
python3 -m http.server 8000
```

Then open `http://localhost:8000`. three.js and the font come from the network. Any static server works, as long as `.js` files are served as JavaScript. Opening `index.html` as a file does not work, because browsers do not load modules that way.

For the tools and the Android build you need Node 22 and two packages. They are not listed in a `package.json`; versions matter:

```sh
npm install --no-save three@0.180.0 @fontsource-variable/archivo@5.3.1
```

`node_modules` is ignored by git. If you change the three.js version, change it in `index.html` and `android/offline.mjs` as well.

## The tools

| Script | Purpose |
|---|---|
| `docs/tools/check.mjs` | does every module parse? |
| `docs/tools/headless.mjs` | fly and crash an aircraft without graphics, print a report and a checksum |
| `docs/tools/fingers.mjs` | real touch and mouse events on the picture of every camera: does it go where the fingers go, does it jump, does the cut take it back |
| `docs/tools/lead.mjs`, `lead-page.js` | which piece the free camera follows after every failure, how often it changes and how evenly; the second runs in the page, with replays and files |
| `docs/tools/walkers.js` | page helper for `shot.mjs`: does anybody walk through closed skin after a crash |
| `docs/tools/evac.mjs` | empty an undamaged aircraft without graphics: how long, how close, who is stuck |
| `docs/tools/limp.mjs` | fly an aircraft with everybody aboard through its failures: who is out cold, dazed, hurt or loose and why, and how many hands and feet stick out of the hull |
| `docs/tools/charge.mjs` | the same with everything loose aboard: sets off cargo charges or a failure, counts what came out through closed metal, watches energy and times |
| `docs/tools/pileup.mjs` | play highway failures over many seeds without graphics: how bad, how soon, how many come to nothing |
| `docs/tools/road-cost.mjs` | what the highway costs in the real page on an imitated phone: script by parts, draw calls, triangles, uploads |
| `docs/tools/claim.mjs` | every page of the claim report after a real crash, at four screen sizes, with checks for small, cut-off and overlapping text |
| `docs/tools/shot.mjs` | drive the real game in Chromium without a graphics card, take pictures, profile |
| `docs/tools/triangles.js` | runs inside the page: draw calls and triangles of one picture, with the dearest meshes, shadows apart |
| `docs/tools/pop.js` | runs inside the page of an aircraft: a slow camera move, drawn as in the game and in full, to find anything that jumps |
| `docs/tools/cost.mjs` | what the physics of an aircraft costs, part by part, without graphics |
| `docs/tools/where.js`, `uploads.js` | run inside the page: script time part by part and the longest pictures; what is compiled and sent to the graphics chip while playing |
| `docs/tools/ground.mjs` | the compiled ground probe against the JavaScript one |
| `docs/tools/clock.mjs` | the even clock of the cameras fed with picture lengths as phones report them |
| `docs/tools/gfx.js` | runs inside the page: what a preset of the graphics settings costs |
| `docs/tools/ship-rescue.mjs` | sink the ship without graphics and count whom the rescue service fetches |
| `docs/tools/solver.mjs` | compare or rebuild the WebAssembly solvers |

### Syntax

```sh
node docs/tools/check.mjs
```

### Physics without a browser

```sh
node docs/tools/headless.mjs a320 wing 3      # craft, failure, seed
node docs/tools/headless.mjs light cruise 1 60
node docs/tools/headless.mjs dolphin x        # an unknown failure prints the list
```

Look at: does it reach the ground, how large are the largest pieces, are nodes and beams below their limits, are there broken numbers. The checksum answers "did I change the physics?"; reference values are in [physics.md](physics.md).

Physics modules avoid three.js where they can. The craft files do import it, which works in Node because nothing is drawn.

### The real game without a graphics card

`shot.mjs` needs Playwright with Chromium, installed in the project or globally.

```sh
node docs/tools/shot.mjs jet /tmp/a "__jet.setTs('1')" "__jet.fail('wing')" "hit 40" "run 2" shot
node docs/tools/shot.mjs cars /tmp/c "__tl.loadTest(0)" "__tl.start()" "__tl.setTs('1')" "hit 10" shot
node docs/tools/shot.mjs ship /tmp/s "__ship.G.kn=20;__ship.go();__ship.setTs('4')" "hit 60" "run 1" shot
```

It writes `/tmp/a0.png` and so on. **Look at the pictures.** Numbers do not show that a camera sits inside a tree.

Drawing in software is slow: the page needs 5 to 60 s to start, two minutes on a busy machine, and seconds per picture. Keep the size small, use `Q=low`, and let time pass with `run`, which does not draw.

## Manual mode

With `?manual` in the address, the page draws nothing by itself. A test decides when time passes.

| Object | Mode | Useful members |
|---|---|---|
| `__jet` | aircraft | `G`, `S`, `F`, `J`, `tick(rt)`, `fail(key)`, `reset()`, `pick(craft)`, `setCam(id, view)`, `setTs('auto' or '1' ...)`, `watch()`, `leave()`, `tape`, `world`, `cargo`, `midair(how)`, `callRescue()`, `rescue`, `sam`, `saveReplay()`, `openReplay(blob)`, `Tune`, `R3` |
| `__ship` | ship | `G`, `M`, `S`, `J`, `tick`, `go()`, `again()`, `toSetup()`, `mis.fire(key)`, `guard`, `setCam`, `setTs`, `watch()`, `leave()`, `tape`, `cams`, `O`, `W`, `I` |
| `__tl` | cars; exists without `manual` too | `G`, `W`, `tick`, `loadTest(n)`, `start()`, `back()`, `detonate()`, `goPlace('town')`, `setCam`, `setTs`, `watch()`, `leave()`, `rep`, `stage` |

```js
// in the browser console, at /?manual&app=jet
const step = (sec, dt = 1 / 30) => { __jet.G.noDraw = true; for (let i = 0; i < sec / dt; i++) __jet.tick(dt); __jet.G.noDraw = false; };
__jet.setTs('1'); __jet.fail('fire'); step(8); __jet.tick(1e-5);   // the last call draws one picture
```

- `tick(rt)` takes real seconds; the time scale turns them into simulated seconds. Set it with `setTs('1')` when counting.
- `G.noDraw` skips the drawing in aircraft and ship. For the cars replace `__tl.stage.render` for the time being.
- `SEED=3` in front of `shot.mjs` gives the same flight every time, and the same accident up to the moment of impact. Afterwards two runs drift apart slightly.
- `G.locked = true` stops the loop from dropping steps on a slow machine. The aircraft set it in manual mode; for the cars set it yourself. `shot.mjs` does.
- With 3D smoke, set `__jet.vol.wait = 0` before a picture, or the smoke grid may be an old one.
- `G.first >= 0` (aircraft, cars) and `M.hit >= 0` (ship) mean that the crash has begun.

To repeat a crash in the game, seeds are not enough, because effects use `Math.random`. Use the headless tool, or a replay.

## Measuring performance

```sh
node docs/tools/shot.mjs jet /tmp/p "__jet.setTs('1')" "__jet.fail('dive')" "hit 40" "profile 1"
```

`profile` prints the time per picture without drawing and the functions that used it. Compare before and after on the same quiet machine; the absolute values say little.

- Draw calls and triangles: `__jet.R3.info.render` after a picture.
- `G.stepMs` is the measured cost of a physics step, `G.pace` how far time is stretched to keep up (1 is not at all).
- The worst moment is the first quarter of a second after impact at 1x. Slow motion hides problems.
- Final word: a real phone. Nothing here replaces it.

## Coding conventions

- Plain modern JavaScript, ES modules, no dependencies beyond three.js.
- **Long lines are normal here.** One line often holds one thought: a whole small function or a step of a calculation. Follow the style of the file; do not reformat. It would bury real changes and break every open branch.
- **Never put `//` in the middle of a line.** Whatever follows it on that line is gone, and with long lines that has already swallowed working code three times. Use `/* ... */` inside a line; `//` only on a line of its own or at the very end.
- Comments say why, in whole sentences. The top of a file lists its interface.
- Names are short in formulas (`S`, `J`, `F`, `p`, `v`), clear elsewhere.
- Flat typed arrays for everything numerous. No allocation in loops that run every step.
- New behaviour goes into a new file with a small hook in one place. It keeps merges easy.
- Physics files stay free of rendering, so that they run headless.
- Random numbers in physics: `rnd()` from `shell.js`. Decoration: `Math.random`.

## Working on several things at once

Parallel work is done on branches in separate git worktrees, each owning certain files, and merged into `main` often. Commit small, with a plain sentence that says what the player or the next developer gets.

Before a merge: `check.mjs`; the checksums if physics files changed; pictures of the thing itself; one full round of flight, crash, replay, exit, restart in every mode that shares the changed files.

## Known traps

| Trap | What happens |
|---|---|
| `//` inside a long line | the rest of the line silently disappears |
| Shell limits | when `maxN` is reached tearing stops without a message |
| Beams across pieces | parts hang together invisibly; `sever()` handles it, new beam types must too |
| Sleeping nodes | a push on a sleeping wreck has no effect unless `S.slp` is cleared and `G.calm` reset |
| World repeats every 4096 m | compare positions with `wrap()`; unwrapped distances are wrong at the edge |
| Module state in `building.js`, `sky.js`, `maps.js` | two lands cannot exist in one page |
| Replay | effects made from live state look wrong when scrubbed; test backwards |
| Things that appear late | stutter at first sight unless `warm()` has drawn them |
| Changing a structure | replay files of that aircraft can no longer be opened |
| Camera easing at speed | easing after a fast target trails by varying distances; ease offsets, not positions |
| A NaN | one broken number can blacken the picture through the bloom pass; the shader is patched against it, the cause still needs finding |
| Upright phones | the picture is narrow and the bar covers its foot; check every camera there |

## Known gaps

- There is no automatic test run. All checks are started by hand.
- The three tools that need packages rely on the versions named above; nothing enforces them.
- The cars have no headless report like the aircraft. `World` and `Car` can be used in Node; a script has not been written.
