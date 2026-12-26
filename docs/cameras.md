# Cameras

One crew films every mode. `src/cams/` holds what they share: the list of cameras, the tray, the shots, the motion, the prediction. A mode describes its world to them in a *host* and keeps only what exists nowhere else.

## Which camera is where

| Camera | Highway | Aircraft | Ship | Cars | Trains | If missing, why |
|---|---|---|---|---|---|---|
| Director: Classic, Action, Wide | yes | own | Classic own, the others yes | Classic own, the others yes | own | |
| Director: Impact; Impact, drone; Blame | yes | yes | yes | yes | yes | |
| Free, with tracking | yes | yes | yes | yes | yes | |
| Place | yes | yes | yes | yes | yes | |
| Chase | yes | yes | yes | yes | yes | |
| From inside | Inside: driver, dashcam, passenger, back seat | Wing, Belly, Cabin, Window, Cockpit, Cargo hold | Flooding, Cutaway, Saloons, Cabins, Machinery, Bridge, Odd angles | Inside: driver, passengers | Cab, Inside, Window, Bogie | each has its own rooms |
| Ground | yes | yes | no | yes | Passing, Low, Long lens; and Crossing | at sea there is nothing to stand on; Bystander has a boat |
| Drone | follow; along the queue | yes | yes | yes | beside, ahead, behind, helicopter | |
| Overhead | yes | yes | yes | yes | yes | |
| Rescue | yes | yes | yes | no | no | nobody comes to the test hall; the trains' rescue is not there yet |
| The nine styles | yes | own | yes, Passengers through the eyes of the people aboard | yes | yes | |
| X-ray | no | no | in Free | no | no | only the ship has something going on behind her plating |

*Own*: made for a subject that comes from a mile up, in `src/jet/cams.js` and `src/jet/main.js`. Names and order are the same.

The Rescue view has a director of its own, `src/jet/rescue-view.js`, used by the aircraft and the highway; the trains use it too, through `Cams.helpers` in `src/train/cams.js`. A mode offers it as `helpShot()` in its host; `styles.js` films the vehicles until it has something to show. Twice a second it checks that no wreckage has drifted within 2.5 m of the lens or in front of the subject, and it stays on the crews' side of a wall if the world says where one stands (`cut(ax, az, bx, bz)`).

## The directors

- **Classic** (highway) is wide enough to understand. It follows the front of the chain reaction: the hardest of what is about to happen and what has just happened, preferring what is near. A shot lasts 3 to 5 s and ends on a blow if it can. The camera stays on one side of the road unless the other is much better. The subject keeps to the middle third with room in front of it.
- **Action** stays tight. **Wide** shows everything.
- **Impact** works out who will meet whom, stands close and low before it happens, and eases into slow motion when the speed is on Auto. **Impact, drone** does the same from above and glides to the next one if it is near.
- **Blame** is one uncut shot that goes from whoever hits to whoever is hit.

## Turning by hand

While any camera that films by itself is at work (directors, styles, Chase, Ground, Drone, Overhead, Rescue), in every mode, live, paused and in the replay:

| Fingers | Mouse | What it does |
|---|---|---|
| one | left button | turns round the subject; in a view from on board, turns the head |
| two, dragged | right or middle button, or Shift with the left | moves the picture sideways and up or down |
| two, pinched (in the same gesture) | wheel | nearer and farther |

It stays that way and rides along with the shot until the next cut, which is held back while a finger is down and for 1.5 s after, for ten seconds at most. Chase, Drone and Overhead hardly ever cut: there it stays until another camera is chosen. `src/cams/grip.js` does this on the finished picture, so directors need not know.

- What is moved is kept in heights of the director's picture where the subject is, in the axes of the lens. So the subject keeps its place when the shot moves or the lens changes, and turning and zooming go on round the middle of the picture.
- A finger counts for what it has moved since its own last event, shared among all that are down. So nothing jumps when one comes or goes.
- The picture is not moved into the ground, a hull, a wall or a hill: it stops there while the finger is down. If something comes to stand there later, the camera steps back on its way and returns once it is clear.
- On board there is no room: two fingers lean the head by 30 cm at most (20 cm in aircraft).
- In Touch mode the first finger on the metal belongs to the tool. A finger elsewhere, or two, move the camera, with a director too. While flying by hand, fingers on the stick do not count.
- A mode tells the hand where it may not go (`hull`, `solid`, `ground`) and what is looked at when that is not the subject (`eye`). `on()` says for which cameras it works; the free camera, placed cameras and the rooms on board (Cabin, Cab, Saloons ...) have gestures of their own.

It did not work before because `grip.js` took only the distance between two fingers and threw away where they went, because it did not listen to the right mouse button, and because it was switched off in Chase, Ground, Drone and Overhead of the ship, the highway and the cars, and everywhere in Touch mode.

## What the free camera follows

**Aircraft** (`Lead` in `src/jet/follow.js`, the same for all of them): the piece that carries the cockpit, as long as it is still a real part of the aircraft, at least 12 percent of all sheet metal. A cockpit torn off on its own is 7 to 8 percent of a jet; with the first rows of the cabin it is 12. After that the largest piece left. The cockpit is given up once and for good, and the piece followed after it only for one more than twice as large, so it cannot go back and forth. A change glides over in about a second. Before, it was the densest heap of scraps, looked for twice a second.

Every choice is written down with its time (`lead` in the replay). A replay looks up the one that belongs to the time shown, so direction and speed do not matter; for files from before, the choices are worked out when the file is opened. It only looks at the wreck: the flight model has its own idea of where the aircraft is (`follow()`), and crashes are the same as before. The directors go by that one.

**Trains**: always the leading car. **Highway**: the vehicle the accident is about. **Cars**: the middle of the wrecks. **Ship**: the ship, or the larger part of her.

## Place

Choose *Place*, fly with the gestures of the free camera, press *Set here*. *On the ground* it stays; *On the vehicle* it rides along, in the vehicle's own axes. Then: tracking, slow follow, zoom, move, forget. Up to four for each mode, kept between visits, usable live and in the replay. One that rides with tracking on turns to whatever is about to hit it.

## How it works

| File | Role |
|---|---|
| `studio.js` | `Studio`: runs a camera, chooses where to stand, steps aside when something stops in front, keeps the lens out of things. The comment at its top describes the host |
| `impact.js` | the directors |
| `styles.js` | the nine styles, chase, ground, drone, overhead, inside |
| `place.js`, `grip.js` | placed cameras; the hand on a director's picture |
| `predict.js` | who will hit whom, from positions, speeds and braking |
| `kit.js`, `steady.js` | springs; following a moving target evenly; the even clock |
| `list.js`, `tray.js`, `wear.js` | names and order; the tray; putting a shot onto a three.js camera |
| `src/road/`, `src/jet/`, `src/ship/`, `src/train/cam-host.js`, `src/car-cams.js` | highway, aircraft, ship, trains and cars as the crew sees them |

A shot is found by trying a handful of places (`KINDS` in `studio.js`) at several moments of the next three seconds: is anything in the way, will something drive through it, is there clutter right in front of the lens? The cheapest wins.

### Why pictures tremble, and what to do

- **Ease offsets, not positions**, and when a target moves use `trail()`, `chase()` or `Turn`. The usual `x += (b - x) * (1 - exp(-k * dt))` trails behind by a distance that depends on the length of that very frame, and frames are never equally long.
- **Film what is drawn.** Physics runs in fixed steps; bodies are drawn between two of them. A camera that follows the raw position trembles against them.
- **Know how old a position is.** The ship's pose is worked out every twelfth step, up to 20 cm behind her plates; `between()` in `src/ship/main.js` makes up for it.
- **Follow every picture**, also those in which physics made no step. In slow motion that is most of them.
- **Carry a camera on the average of many points**, not on three that may vibrate.
- **Hand out even time.** `Clock` smooths the frame times a browser reports.

### Adding a camera

A style: a function in `STYLE` that returns `{ pos, look, fov, ... }`, a line in `list.js`, and its id in the mode's list. A kind of director's shot: a line in `KINDS` and its name in the lists at the top of `impact.js`. A mode: a host, a `Tray`, a `Grip`, and `wear()`.

## Measuring

```sh
node docs/tools/shot.mjs road /tmp/x "import('/docs/tools/cam-probe.js').then(m => m.suite({ cams: [['auto', 0]], fail: 'jack' }))"
node docs/tools/shot.mjs jet /tmp/x "import('/docs/tools/smooth.js').then(m => m.suite([['news'], ['cabin', 1]]))"
node docs/tools/shot.mjs jet /tmp/x "__jet.fail('wing')" "drag .5 .4 .8 .4" shot release "wheel 300" shot
node docs/tools/fingers.mjs ship live,paused auto:0,news  # real fingers and the mouse on a director's picture
node docs/tools/lead.mjs a320 3     # what the free camera follows after every failure, and how evenly
node docs/tools/forecast.mjs        # do the predictions come true?
node docs/tools/pacing.mjs          # what the even clock does for a screen that misses frames
```

`cam-probe.js` (highway) reports how often the subject is hidden or outside, cuts, and cost. `smooth.js` runs with uneven frame times and reports the tremble in pixels. `seq 6 .5` takes a picture every half second: look at them like a film editor.

## Known gaps

- Long lens and Passer-by are hidden in up to a quarter of the time when trucks queue in front of them.
- Blame needs about a second to glide to the next one, during which its subject is outside the picture.
- An aircraft that breaks up does not fall where it was going to: Impact corrects its aim all the way down and is a little off for up to a tenth of the time.
- The rooms on board (Cabin, Cockpit, Cab, Saloons ...) and placed cameras have no two-finger move; there the first finger turns the head and a second one is ignored.
- When something passes between or in front, or the camera is pressed against a wall, two fingers can only move it as far as there is room; close to a hull that is not much.
- The point followed after an aircraft has broken up far apart crosses the gap in about a second: a fast pan.
- While a cutaway of the ship is shown, turning and moving by hand is off: the sea is opened for one direction only.
- In Downtown a tree can stand in front of a tripod; only houses, posts and the elevated line are looked at.
- In a tunnel the trains' own cameras take over from the crew: there is only the bore to stand in.
- Trackside cabinets of the railway are thin and a sampled sight line steps over them. Where the world offers `solids.cut` the cameras use it; without it they keep 2.2 m above the ground.
- Blame starts on a side with a clear view, and when something comes between it walks round to the nearest clear one. It never cuts, so for a second or two the wreck can be hidden.
- The relay hut beside the level crossing is known to `src/train/spots.js` by the same formula as in `line-look.js`. Move one, move both.
- Not judged on a real phone yet.
- Everything that follows has to measure a leap against the way the subject should have gone in this picture, never against a fixed distance: at ten pictures a second an aircraft goes 12 m in one. `Gap` in `steady.js` does it, and lets the aim glide over. Test with `phone` in `docs/tools/smooth.js`: uneven pictures and the real pacer, which is off in the test mode otherwise.
