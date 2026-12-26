# Rendering

three.js 0.180.0 on WebGL 2. Each mode owns a renderer, a scene and an `EffectComposer`.

## Passes

| Mode | Order |
|---|---|
| Aircraft | scene, volumetric smoke, bloom, output, final pass (lens colour, shock ripple, vignette, grain, bars) |
| Ship | scene, sea with everything wet, bloom, output, final pass |
| Cars | set up in `Stage` in `src/view.js`: scene, bloom, output, final pass, and a mirrored floor |

In the aircraft and ship modes the bloom shader is patched so that one broken pixel cannot spread over the whole picture.

## Metal: the skin

`src/jet/skin.js` draws a whole hull in one draw call; `ship-skin.js` does the same for the ship.

- Node positions, damage and soot go into one small float texture; which nodes a sheet has, and which edges are torn, into another. Both are uploaded when they change.
- Each sheet carries its own piece of the true curved surface. The vertex shader bends it with the three nodes, so the hull is smooth while whole and creased once bent.
- Windows are cut where the distance to the edge of the pane changes sign. That distance, in metres, is in the alpha channel of the relief picture (`src/jet/craft/glass.js`), so the outline is smooth however small the paint is; cutting where the painted glass begins gave notches on a phone. A new aircraft calls `etch()` at the end of `atlas()`. For the trains nobody lists the windows: `src/train/pane-edge.js` listens while the relief is painted, remembers every outline of glass or doorway and what is painted over it, and writes the same channel (35 to 90 ms for each kind of car at the phone's size).
- The fragment shader cuts torn edges ragged and shows bare metal there. Seen from inside it draws ribs, primer or cabin panels.
- Paint comes from two canvas textures made at load time by the craft's `atlas()`: colour, and relief, roughness and metal. A window is a spot with very low roughness in that texture and is cut out, so one looks through.
- The ship's planks, rivets and windows are computed in the shader; only lettering is a texture.

Cars work differently: each vertex is bound to a cell of eight nodes, looked up from textures in the vertex shader (`carMaterial()` in `view.js`).

## Many things, one draw call

| What | How |
|---|---|
| Seats, bags, people | one mesh; each vertex looks up the place of its item in a texture |
| Rivets, scraps, glass, clods | one instanced mesh per kind; on a phone a plain shape, plus one small mesh each for the few rivets, scraps and clods near the camera |
| Rescue vehicles and crews | one mesh with "bones" in a texture, for each of the four parties |
| Evacuation | one such mesh for doors, stairs, blankets and the light walking figures, one for all slides; everybody else walks in the cargo mesh. The nearest few light figures (5 on a phone, 9 else) are replaced by full ones, one for each set of clothes; their shapes are made while the game loads |
| A building | one mesh; every part it can lose is an element with its own place |
| The sleeping town | one mesh for all buildings; damaged and nearby ones get their own |
| Trees | instanced models nearby, pictures from an atlas further away |

### People

Everybody in every mode is the same figure with other clothes: `src/people/body.js` (free of three.js, so that workers can use it) and `figure.js` (the same, with geometry for three.js). `look(number, wishes)` decides on build, age, skin, hair and
clothes, `figure(look, sizes, level)` makes the ten jointed parts. Uniforms are in `people.js` (`DRESS`) and `rescue-models.js` (`clothes`). The parts are only clothing over the
bodies of the physics: sizes, joints and masses are in `people.js` and do not depend on the looks. Elsewhere `frame()` hangs the
ten parts on given joints: the seats of the highway (`people()` in `road/body-parts.js`, joints from `road/figures.js`, close up level 1 and 2, further away 3) and the ragdolls of the cars mode (`src/occupants.js`, level 0).

- **Drawn, not lifelike**: the figure on an airline safety card is the model. A smooth head whose outline carries the character, dark eyes without whites, bold brows, a small mouth, hair and
  beards as solid pieces with an edge. Faces are shapes laid on the head (`oval`, `stroke` in `head()`); `MOODS` has the seven expressions, all of them concerned. With this few triangles an
  attempt at realism looks wrong at once. `docs/tools/faces.mjs` draws a line-up to judge changes by.
- **Four levels**, about 3,600, 1,600, 750 and 280 triangles, made as such and not melted down. They hang on the shapes as `lod`. On a phone `lean.js` and `herd.js` take them and
  draw at most the nearest six people in full; in trains `src/people/crowd.js` lists the level for each person in one mesh per car.
- **Heads turn** now and then while somebody sits or stands belted in or holding on (`src/people/idle.js`): only in the picture, a function of time alone, so a replay shows the same.
- Replay files compare what is aboard without its clothes (`bare` in `tape-file.js`), so people may change them. Trains compare the number of things aboard: never leave one out.

This is what keeps a crash affordable on a phone. A new kind of object should join one of these, not add meshes of its own.

## Landscape

`world.js` holds the terrain (a quadtree with levels of detail), grass near the camera, and the shaders for all grounds. Several textures are baked at load: field map, shadows from the sun, tree pictures, clouds. `Baker` in `sky.js` slices this work so that a phone does not freeze.

`hazeChunk` and `hazeUniforms` give everything the same haze as the horizon. Every new material in the landscape must pass through `hazed(material, world)` from `debris.js`, or it will glow against the distance. The ship's `sky-sea.js` exports the same names, so shared code gets the right one passed in.

`town-shade.js` adds the shadows and street lamps of Downtown to all of them.

## Smoke and fire

Puffs are created by `puff(kind, ...)` in the aircraft mode. They can be drawn in two ways:

- **Cards** (`fx.js` `Smoke`): soft pictures facing the camera. Used by cars and ship, and by aircraft when 3D smoke is off.
- **Volume** (`vol.js`): the same puffs are gathered into a grid of 96 x 36 x 56 cells (80 x 28 x 44 on a phone). Sunlight is swept through the grid so smoke shades itself, and rays are marched through it at half resolution or less.

Smoke must stay see-through. What hangs between the camera and the wreck is thinned on purpose. The number of dust puffs per picture is limited.

What a missile leaves behind (`blast-fx.js`) is computed from its path and the time alone, so a replay shows exactly the same clouds.

## Sea

`src/ship/ocean.js` draws the sea of the ship mode; `src/jet/sea.js` puts the same sea under the aircraft's sky, and `src/jet/lake.js` draws the calmer waters. The two aircraft waters share `basin.js`: see [Water for aircraft](#water-for-aircraft).

- `waves.js`: open sea as a sum of waves, evaluated with small Fourier transforms on the processor. The graphics card and the physics read the same surface. It depends on time only.
- `patch.js`: a live grid round the ship for wake, splashes and rings.
- Reflections use the sky map and the picture itself. Foam is kept in its own texture.
- `setVoid()` tells the sea where the inside of the hull is, so no water is drawn in dry rooms.

### Water for aircraft

- **One surface.** `sea.height(x, z, t)` is what the hull, the debris, the rescue boats and the picture use. `level(x, z)` is the same, remembered per square metre, for whoever asks thousands of times.
- **Waves of the lakes** (`swell.js`): six sines, written once and given both to the processor and, as text, to the shader.
- **Geometry of the lakes**: rings of tiles round the camera, each twice as coarse as the one inside; a ring's rim melts into the grid of the next, so there is no crack and no jump. Tiles without water are not drawn.
- **Round a crash** (`ripples.js`): the ship's patch of 160 by 128 m (190 by 136 m at `high`), stepped 32 times a second from a log of what struck the water, blended for each picture. It follows the wreck in jumps of whole cells, keeps its own foam, and is switched off when the water is calm.

Measured at `q=phone` with software rendering, light jet, script time per picture of 1/60 s for the water alone:

| | Cruise | First second after impact | One minute later |
|---|---|---|---|
| Ocean, before | 3.0 ms | 3.2 ms | 20.8 ms in the one run measured, cause not looked into |
| Ocean, now | 1.2 ms | 2.6 ms | 1.4 ms |
| Islands, now (before: a flat sheet, 0) | 0.04 ms | 0.9 ms | 0.7 ms |
| Jungle, now (before: 0) | 0.02 ms | 2.3 ms | 0.02 ms |

One run each, and no two crashes are alike: read them as sizes, not as differences. Triangles went up by at most 18,000 a picture, draw calls by at most two.

## Graphics settings

`src/gfx.js` holds the settings, their six presets, storage and the section of the menu; `src/screen.js` applies them to the picture of a mode. Nobody else decides about quality: a mode asks `gfx.v`, or is told by `change(changed, v)`.

**Two rules.** The settings never change the physics or how a crash goes, and nothing goes missing from the debris field. One exception, which says so in its hint: *Traffic* on the highway, see [highway.md](highway.md). Therefore there are two qualities:

| | Goes by | For |
|---|---|---|
| `gfx.quality()` | the setting *Landscape* | what is only seen: textures, sky, clouds, grass, waves, meshes. `world.q`: `high` 1, `phone` 0.65, `low` 0.4 |
| `gfx.device()` | the device alone | what can be bumped into: erosion of the wild maps, places of the trees, rubble, the iceberg, the number of vehicles. `world.solid` |

`?q=low`, `phone` or `high` in the address overrules both (tests). `?gfx=low` and so on starts with a preset without storing it. *High* is what a phone always got, *Ultra* what a computer always got; these are also the first choice on each.

| Setting | What it does | Where |
|---|---|---|
| Resolution, lower it by itself, never below | pixel ratio; in steps of 14 % down when pictures take too long and the script is not the reason, up again after 15 s with room to spare. An attempt that fails makes the next one wait four times as long | `Screen.size`, `keepUp` |
| Pictures a second | leaves out turns of the browser's loop; offered are those that divide the screen's rate evenly | `Screen.due` |
| When it gets tight | speed or smoothness first | `Screen.asked`, `pace.js` |
| Edge smoothing | samples of the two picture buffers | `Screen.apply` |
| Moving shadows, distance | size of the shadow map; *Low* draws it every second picture; *Off* gives the shadow no weight and stops drawing it, so that no shader has to be compiled | `Screen.shadows`, `before` |
| 3D smoke and fire | steps and resolution of the ray march (18, 32, 64); off: cards. Switched off by itself as a last resort, with a note | `Volume.tune` |
| Smoke, sparks | density as drawn; share of the sparks drawn | `fx.js` |
| Small debris, people and cargo | the size in the picture from which the full shape is sent; every piece is always drawn | `lean.js`, `herd.js` (`tend.crumbs`, `tend.things`) |
| Vehicles | distance and number of cars in full | `fleet-view.js` |
| Traffic (highway only) | how many vehicles there are; Minimum to Maximum are the six notches of `road/traffic.js` | `crowd()` in `road/main.js` |
| Trees, grass | reach | `world.treeK`, `world.grassK` |
| Reflections | steps of the search in the water; the mirror floor of the test hall | `Ocean.shine`, `Stage.mirrorOn` |
| Glow, motion blur, sharpening, grain, dark corners, fringes, ripple, bars, brightness, color | the glow pass is left out when off; everything else sits in the film pass, into which `dress()` puts the switches. Motion blur follows the turning of the camera only and fades out towards the middle, where the subject is | `screen.js` |

Not there, because it does not exist and would not be cheap: depth of field, heat shimmer, view distance.

Costs of the presets, measured with `docs/tools/gfx.js` a few seconds into an accident (upright phone, three real pixels to one, a quarter of the picture; drawing by software, so only good for comparing):

Drawing one picture, ms, and thousands of triangles / draw calls:

| | Minimum | Low | Medium | High | Ultra | Maximum |
|---|---|---|---|---|---|---|
| Jet | 62 (88k / 22) | 116 (95k / 38) | 194 (105k / 41) | 249 (127k / 43) | 472 (406k / 42) | 1010 (406k / 42) |
| Commuter train | 68 (248k / 50) | 113 (299k / 73) | 249 (339k / 81) | 313 (352k / 81) | 564 (493k / 82) | 931 (520k / 82) |
| Highway | 79 (212k / 27) | 108 (291k / 43) | 198 (373k / 47) | 217 (374k / 47) | 336 (396k / 49) | 627 (397k / 49) |
| Ship | 127 (553k / 38) | 170 (553k / 51) | 390 (985k / 96) | 638 (985k / 96) | 897 (1121k / 96) | 1960 (1121k / 96) |
| Cars | 63 (156k / 137) | 85 (222k / 210) | 168 (288k / 269) | 232 (449k / 403) | 331 (449k / 403) | 571 (449k / 403) |
| Pixels of the picture, jet | 24 % | 38 % | 67 % | 100 % | 157 % | 352 % |

The mirror floor of the cars is drawn before the picture and not in these times; it is there from *High* on. Triangles and draw calls of the cars include it.

## Warm-up

The graphics driver prepares a shader the first time something is drawn with it, and JavaScript runs slowly the first times. Both used to cause a stutter at the worst moment: the impact. Therefore, behind the loading screen:

1. `warm()` makes every object visible once, including those that only appear later (glass, rescue crews, missiles, smoke, water inside the ship), and renders twice. Shadows are only prepared the second time.
2. `rehearse()` in the aircraft mode flies a short crash that nobody sees, with geese and a fireball, then resets.

`src/jet/spare.js` keeps programs alive. The graphics library throws a compiled program away when the last material using it is disposed of, so whatever is built anew on every reset uses `retire(material)` instead of `material.dispose()`. `lightUp()` draws one picture without meshes first: before the lights have been counted, shadow materials would be compiled for a scene without light, and again later. `docs/tools/uploads.js` lists programs, buffers and textures created while playing.

If you add an object that appears later, make sure it is in the scene when `warm()` runs, or create it there. A stutter at first use means that it was missed. `warm()` runs again after a change of map.

## Budgets

There is no hard number. As a guide, additions near the airport were once limited to 60 draw calls, 250,000 triangles and 3 ms on a phone; the town to 40, 250,000 and 4 ms while something collapses. Measure with:

```js
__jet.R3.info.render.calls; __jet.R3.info.render.triangles
```

after a picture has been drawn (see [development.md](development.md)). The counter is reset just before the composer runs, so it covers all passes of one picture, shadows included. For comparison, a crash of the jet in the farm valley at `q=low` showed 44 calls and about 600,000 triangles.

### Fewer triangles on a phone

Two files choose which triangles are sent; neither touches a simulation. How fine they are is a graphics setting (`tend.things`, `tend.crumbs`); at *Everything* only what is outside the picture is left out.

- `src/jet/herd.js` for meshes that hold many things, each with its place in a texture: what is hidden or outside the picture is not sent, what is far away is sent in a coarser version, and only what reaches the shadow map throws a shadow. Used for the cargo of the aircraft and for the rescue (`new Kit(true)`) in the aircraft, train and highway modes. A mode has to set `tend.on` and call `tend(camera, height, sun)` before each picture. The ship does not, so its meshes are sent whole.
- `src/jet/lean.js` for the aircraft: skin, rivets, scraps, clods, and the rules for what sits inside a closed hull.

Measured at `q=phone`, 390 x 844, shadows and rescue included, one picture each:

| Triangles | before | now |
|---|---|---|
| Jet, cruise / after a crash | 185,000 / 649,000 | 82,000 / 181,000 |
| A320, cruise / after a crash | 494,000 / 1,285,000 | 130,000 / 345,000 |
| Dolphin, cruise / after a crash | 186,000 / 579,000 | 82,000 / 209,000 |
| Commuter train, after a crash | 377,000 | 297,000 |
| Bullet train in the mountains, after a crash | 400,000 | 322,000 |
| Highway, with the rescue | 357,000 | 222,000 |

Aircraft crashes differ a little from run to run, so those rows are not the same accident to the last piece. Up to three draw calls are added while rivets, scraps or clods look large. Choosing takes 0.05 to 0.2 ms a picture, up to 5 ms in a single one after a cut in the A320.

A new kind of thing needs no work: its coarser versions are made from it. Keep its parts separate in `TYPES`, because corners are merged within a part only. Grass (`_inView` in `world.js`) is sent only for the part of the lawn the picture covers, in every mode and quality.

List the dearest meshes of a picture with `docs/tools/triangles.js`. Look for popping with `docs/tools/pop.js`: it moves the camera in small steps, draws each step as in the game and in full (`tend.full`), and reports the largest spot that changes at once. It should stay below about 150 pixels at 390 x 600.

## Known gaps

- The test hall of the cars ignores `q`; only their Downtown uses it.
- Loss of the graphics context is handled by reloading the page. A replay that has not been saved is lost.
