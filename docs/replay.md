# Replay

A replay is a recording of positions, not a second run of the physics. It can be played at any speed, backwards by scrubbing, and frame by frame.

There are three recorders, one per engine:

| | Aircraft | Cars | Ship |
|---|---|---|---|
| Class | `Tape`, `src/jet/tape.js` | `Replay`, `src/replay.js` | `ShipTape`, `src/ship/ship-tape.js` |
| Memory limit | 230 MB, touch 170 MB | 180 MB | 220 MB, touch 120 MB |
| At the limit | stops recording | stops recording | thins out old frames |
| Can be saved to a file | yes | no | no |
| User marks | yes | no | no |

## Using it

- **Replay** opens the timeline a couple of seconds before the impact. Ticks show events, explosions and your own marks.
- **Speeds** work as in the live run. Choosing a speed while paused only chooses; Play starts it.
- **Frame steps** (`src/frames.js`): 1, 5, 10 or 30 frames either way, at 60, 240 or 1000 frames a second. Frame 0 is the moment of impact. Holding a button repeats. Arrow keys step one frame, with Shift ten.
- **Marks** (aircraft): "Mark" sets one at the current time. In the menu under Replays they can be renamed, jumped to and removed.
- **Library** (aircraft): "Save" keeps a replay on this device, in IndexedDB. "Export file" writes a `.tlreplay` file, "Load file" opens one.

## How the aircraft tape works

### Recording

`tape.tick()` is called after every physics step and decides whether to store a frame. It stores often while metal bends (every 5 steps), less often afterwards, and rarely in quiet flight or during a very long fall.

| Kept as | What |
|---|---|
| Frames | node positions, damage and soot, place and turn of every cargo item |
| Topologies | which nodes each sheet has and what is torn; a new one only when something tore |
| Small pieces | only those that are moving |
| Logs | every spark and smoke puff at birth; they are simulated again during playback |
| Events | plain arrays `[time, kind, numbers...]`, such as a scorch mark or a fallen tree |
| Tracks | anything else that has state of its own; see below |
| Numbers | claim, rivets, pieces, flashes for the display |

### Playing

`tape.enter(t)` keeps the live state aside. `tape.seek(t)` finds the two frames around `t`, interpolates smoothly and writes the result into the live arrays. Going back runs all one-time events again from the start. `tape.exit()` puts the live state back, and the crash can go on.

### Tracks

Each subsystem with its own state registers a track:

```js
tape.track('fans', {
  save: () => ({ log: Float32Array.from(values) }),   // plain values and typed arrays only
  load: data => { /* check everything, then use it */ },
  reset: () => {},          // a new flight
  enter: () => {},          // optional: replay begins, put live state aside
  pose: (t, back) => {},    // optional: show the state at time t
  exit: () => {},           // optional: back to live
});
```

Tracks today: `blocks` (town buildings), `barns` (farms and houses), `town` (traffic), `fans`, `sam` (missiles and geese), `water`, `lead` (which piece the free camera follows from when on; worked out again if a file has none).

`water` holds what struck the water and, for each floating piece, the pose in which it settled and one point of its path a second: about 50 to 100 kB in a file. The waves are worked out again from that. Going back starts from a state kept every two seconds of the crash. In a replay opened from a file these states do not exist yet: the first long jump takes up to a third of a second and leaves out ripples older than ten seconds. Wakes of rescue boats are not saved, as the boats are not either. Files from before have no `water` track: nothing drifts and the water stays calm round the wreck.

A new effect needs no track if it is a pure function of time and of things already recorded. Prefer that.

Rules:

- Never record a function in an event if the replay should be savable; such events are left out of files. Use `tape.does(kind, fn)` and `tape.event(kind, ...numbers)`.
- Everything visible must come back correctly when scrubbing backwards.
- Anything that changes the ground must go through `world.mark()` or the soil's log.

The ship's rescue service keeps its own track, `guard.tr` in `src/ship/coastguard.js`; see [ship.md](ship.md).

### What is not in a replay

Whoever comes after the crash (crews, evacuation, tape, press, foam) is live only. `rescue.pause(true)` in `rescueTick()` sends everybody away while a replay is open and brings them back where they were on leaving; the clock and any unfinished planning wait meanwhile. People who are carried or walk off are only *drawn* elsewhere (`sp`, `sq` on a cargo item, ignored while `cargo.raw` is set), so the simulated body, and the recording, stay where the crash left them.

Once the wreck has been at rest for three seconds and the rescue is on, `tape.still` stops the recording. It goes on if somebody wakes the wreck again.

## The file format

`src/jet/tape-file.js`. Layout: the text `TLREPLAY`, major and minor version, two zero bytes, the length of the index, the index as JSON, then sections. Each section is squeezed with the browser's own deflate if that helps. Positions are stored as differences in steps of 1/512 m.

The index holds the listing: name, craft, map, date, length, cost, changed physics settings, a `land` number and the table of sections. `peek(blob)` reads only that.

A file is treated as something a stranger sent. Every size, index and number is checked before use; a bad one throws an error whose text can be shown as it is. Keep it that way: check in every `load`.

### Compatibility

| Case | What happens |
|---|---|
| Higher major version | refused: made with a newer version |
| Unknown track | kept and passed on when the replay is saved again |
| Missing track | the subsystem stays in its reset state |
| Another node or sheet count for this aircraft | refused: made with a different version of this aircraft |
| Cargo list changed | the hull plays; loose items stay in their places aboard |
| Files from before 0.14 with map `valley` | opened on `airport`, because the valley had the airfield then (no `land` number) |
| `land` below 3 | fallen trees are not replayed, because trees were planted differently |

So: changing the structure of an aircraft makes all older files of that aircraft unreadable. Say so in the release notes, or avoid it.

Raise the minor version for additions, the major version only when old programs would misread the file.

### On Android

The page hands the bytes to the app in pieces through `TotalLossFiles`, and the system asks where to save. Opening uses the system's file picker. See `MainActivity.java`.

In a browser, `exportFile()` tries the save dialog, then a download, and offers the share sheet where one exists.

## Known gaps

- Cars store closures for one-time events, so saving would need the same change as the aircraft tape once had.
- The soil may still be slumping when a replay is opened within the first seconds; the last fraction of that slump is lost on return.
- When the memory limit of the aircraft or car recorder is reached, the end of the crash is missing from the replay. There is no message.

## Going back to a mark

`src/frames.js` draws a row of marks above the frame steps in every mode. *Back to mark* returns to the mark used last and plays from there; tapping a mark selects it and does the same. Keys while a replay is open: `M` sets a mark, `B` goes back. The aircraft tape keeps its own marks (they are saved with the file); cars and ship use the ones `Frames` keeps for the current recording.
