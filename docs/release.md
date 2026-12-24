# Release

A release is the same set of static files, delivered three ways: as a web page, as an Android app, and as source on GitHub.

## Version numbers

- **Name**, such as 0.18: goes up by 0.01 per release.
- **Code**, a whole number for Android, such as 19: goes up by one with every app handed out, never down. So far the code has been the hundredths plus one.
- Neither is stored in the source. Both are given to the build script. The game itself does not show a version.

[history.md](history.md) lists what each version brought. Add an entry with every release.

## Web

Upload `index.html`, `style.css` and `src/` to any static host. The page loads three.js from jsDelivr and the font from Google Fonts, so visitors need access to both.

For a copy that needs no other server, use the script that prepares the Android app. Run it from the project root:

```sh
mkdir -p /tmp/site && cp -r index.html style.css src /tmp/site/
node android/offline.mjs /tmp/site
```

It copies the parts of three.js that are used and the font into `lib/`, and points the page at them. It stops with an error if the page would still reach for the network.

Some hosts show pages inside a frame. Downloads may be blocked there; the game then offers the share sheet for replay files.

## Android

The app is a full-screen `WebView` that serves the game from its own files. It answers every request itself and refuses all others, so nothing is ever fetched.

```sh
./android/build.sh 0.19 20      # version name, version code
```

| Needs | Notes |
|---|---|
| `aapt`, `dalvik-exchange`, `zipalign`, `apksigner` | from the Android SDK build tools or the Debian packages |
| a JDK | sources are compiled for Java 8 |
| `android.jar` | default path `/usr/lib/android-sdk/platforms/android-23/android.jar`; set `ANDROID_JAR` for another |
| `node_modules/three`, `node_modules/@fontsource-variable/archivo` | see [development.md](development.md) |

| Variable | Default | Meaning |
|---|---|---|
| `KEY` | `$HOME/total-loss-signing.jks` | the signing key |
| `BUILD` | `/tmp/apk` | working folder; **it is deleted first** |

The result is `total-loss-<name>.apk` in the working folder. It runs on Android 7 (API 24) and later and needs OpenGL ES 3.

What the app adds to the page: a bridge named `TotalLossFiles` for saving replays, the system file picker for opening them, full screen beside the camera cutout, and a screen that stays on. The code is one file, `android/java/lab/totalloss/MainActivity.java`.

### The signing key

Android only installs an update over an existing app if both carry the same signature.

- The key is private. It lives outside the repository and must never be committed; `.gitignore` excludes `*.jks`.
- The script's password for the key file is written in the script and therefore public. The file itself is the secret. Keep it in a safe place, with a backup in another.
- **If no key file is found, the script creates a new one without asking.** An app built that way does not install over existing ones. Before a release, make sure that the right file is where `KEY` points.
- **If the key is lost**, no update can be delivered to existing installations. People must uninstall the app and install the new one, which deletes the replays and settings kept in it. They should export their replays first.
- **If the key leaks**, somebody else could sign an app that installs over this one. Change to a new key and tell people to reinstall.

## GitHub

The `main` branch holds the latest released version. The owner has asked for it to be updated with each new version. Work in progress is not pushed there.

Before pushing, look through the changes for things that do not belong in public: names, addresses, keys, local paths, private notes.

## Checklist

1. All finished branches are merged; `git status` is clean.
2. `node docs/tools/check.mjs` reports no errors.
3. Checksums match the table in [physics.md](physics.md), or the table was updated on purpose.
4. In every mode: load, crash, claim form, replay, scrub backwards, leave, restart. Look at pictures.
5. Aircraft: each map loads; one landing with trying pilots; one failure from each group; save, reload the page, open the replay; open a replay file from the previous version.
6. Switch between the modes, including Downtown for cars and back.
7. Narrow upright, sideways phone and wide screens.
8. If performance could have changed: profile the first second after impact, and try it on a phone.
9. README, [history.md](history.md) and [roadmap.md](roadmap.md) are up to date; so is the description in `index.html`.
10. Build the app with the next name and code. Check that the signature is the usual one:

    ```sh
    apksigner verify --print-certs total-loss-0.19.apk
    ```

11. Install it over the previous version on a phone. Settings and saved replays must still be there.
12. Update the web version, then GitHub.

## Known gaps

- The build script was read but not run for this page.
- `minSdkVersion` allows Android 7, but the page needs a recent WebView (import maps, deflate streams). Which is the oldest that works has not been tested.
- The build is not reproducible in the strict sense, and there is no automatic release.
