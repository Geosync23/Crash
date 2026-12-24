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
- The fragment shader cuts torn edges ragged and shows bare metal there. Seen from inside it draws ribs, primer or cabin panels.
- Paint comes from two canvas textures made at load time by the craft's `atlas()`: colour, and relief, roughness and metal. A window is a spot with very low roughness in that texture and is cut out, so one looks through.
- The ship's planks, rivets and windows are computed in the shader; only lettering is a texture.

Cars work differently: each vertex is bound to a cell of eight nodes, looked up from textures in the vertex shader (`carMaterial()` in `view.js`).

## Many things, one draw call

| What | How |
|---|---|
| Seats, bags, people | one mesh; each vertex looks up the place of its item in a texture |
| Rivets, scraps, glass, clods | one instanced mesh per kind; on a phone a plain shape, plus one small mesh each for the few rivets, scraps and clods near the camera |
| Rescue vehicles and crews | one mesh with "bones" in a texture, for each of the three parties; coarser people below high quality |
| Evacuation | one such mesh for doors, stairs and the light walking figures (30,000 triangles in the A320), one for all slides; everybody else walks in the cargo mesh |
| A building | one mesh; every part it can lose is an element with its own place |
| The sleeping town | one mesh for all buildings; damaged and nearby ones get their own |
| Trees | instanced models nearby, pictures from an atlas further away |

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

## Quality settings

| Setting | How chosen | Effect |
|---|---|---|
| `q` | `phone` on touch screens, otherwise `high`; `?q=low` for tests | texture sizes, number of trees, grass, soil detail, waves |
| Touch screen | detected | lower pixel ratio, fewer puffs and sparks, less antialiasing |
| Resolution | automatic | drops in small steps to half when pictures take too long |
| 3D smoke | menu, Display | switched off by itself as a last resort, with a note; comes back on the next visit |

In the aircraft mode, `high` is 1, `phone` 0.65 and `low` 0.4 (`world.q`); code compares with thresholds such as `q >= .7`.

There is no menu entry for quality. A low graphics mode is on the wish list.

## Warm-up

The graphics driver prepares a shader the first time something is drawn with it, and JavaScript runs slowly the first times. Both used to cause a stutter at the worst moment: the impact. Therefore, behind the loading screen:

1. `warm()` makes every object visible once, including those that only appear later (glass, rescue crews, missiles, smoke, water inside the ship), and renders twice. Shadows are only prepared the second time.
2. `rehearse()` in the aircraft mode flies a short crash that nobody sees, with geese and a fireball, then resets.

If you add an object that appears later, make sure it is in the scene when `warm()` runs, or create it there. A stutter at first use means that it was missed. `warm()` runs again after a change of map.

## Budgets

There is no hard number. As a guide, additions near the airport were once limited to 60 draw calls, 250,000 triangles and 3 ms on a phone; the town to 40, 250,000 and 4 ms while something collapses. Measure with:

```js
__jet.R3.info.render.calls; __jet.R3.info.render.triangles
```

after a picture has been drawn (see [development.md](development.md)). The counter is reset just before the composer runs, so it covers all passes of one picture, shadows included. For comparison, a crash of the jet in the farm valley at `q=low` showed 44 calls and about 600,000 triangles.

### Aircraft on a phone

`src/jet/lean.js` works below `q=high` only and chooses which triangles are sent; it never touches the simulation. Its top comment explains how. Measured at `q=phone`, 390 x 844, shadows included, one picture each:

| Triangles | before | now | of that, rescue |
|---|---|---|---|
| Jet, cruise | 185,000 | 81,000 | |
| Jet, 22 s after the crash | 649,000 | 299,000 | 98,000 |
| A320, cruise | 494,000 | 130,000 | |
| A320, in the cabin | 492,000 | 241,000 | |
| A320, 12 s after the crash | 1,285,000 | 606,000 | 270,000 |
| Dolphin, cruise | 186,000 | 82,000 | |
| Dolphin, 8 s after the crash | 579,000 | 339,000 | 151,000 |

Crashes differ a little from run to run, so the crash rows are not the same accident to the last piece. Up to three draw calls are added while rivets, scraps or clods lie near the camera. Choosing takes about 0.1 ms a picture, 2 ms in the worst one after a cut.

A new kind of thing aboard needs no work: its coarser versions are made from it. Keep its parts separate in `TYPES`, because corners are merged within a part only. Grass (`_inView` in `world.js`) is sent only for the part of the lawn the picture covers, in every mode and quality.

List the dearest meshes of a picture with `docs/tools/triangles.js`.

## Known gaps

- The test hall of the cars ignores `q`; only their Downtown uses it.
- Loss of the graphics context is handled by reloading the page. A replay that has not been saved is lost.

## The crews: `lod.js`

The rescue is three meshes (first crews, later ones, press) and one for the evacuation, whose parts hang on bones. `Lod` rebuilds their index before a picture, when something has changed:

- **full** near the camera (9 m plus three times the size of the part; 2.4 times as far above phone quality), **light** beyond, **far** (main parts only) after some 34 m more, nothing outside the picture or below a pixel or two
- light versions are made by themselves: a box, a prism or a ball for each part, pieces under 11 cm left out
- shadows have a list of their own: main parts near the place where the shadow map lies

It works wherever the world has a `lens` (the camera); without one everything is drawn in full. The cargo has its own way of doing this, `lean.js`, see above; do not put both on one mesh.

Crews and evacuation, A320, farm valley, 390x844, `q=phone`, shadows included: 217,000 to 306,000 triangles before, 15,000 to 44,000 now (64,000 in the worst picture seen).
