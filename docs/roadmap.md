# Lidscape: plan

## Capability status

| Capability | Status |
| --- | --- |
| World map, zoom, city selection and separate menus | Built and checked in the browser and Mac app. |
| Map fold from the lid | Built. Peter confirmed the fold direction on a real MacBook. |
| Mac screen saver | Partial. macOS full-screen rendering and the native lid connection passed on a real MacBook. Physical lid closing and wake-up remain before publication. |
| iPhone motion screen saver | Planned. The paper scene responds to phone tilt in a full-screen app. |
| iPhone Lock Screen image | Planned. Export a still image or short Live Photo from Lidscape. |
| Desktop wallpaper | Partial. Installation, separate settings, the Lock Screen, and removal passed a real Mac test. Updates and power behavior remain. |
| Separate menus for other motifs | Partial. Two motifs are built: a paper Formula 1 car and a brick car. The scene menu and the map panel list cities and motifs in separate groups. The wallpaper settings list only cities. |

See [the world map design](superpowers/specs/2026-10-27-world-map-design.md).
The world map is available only in the app. The screen saver shows a city.

## Later work

### Mac screen saver

- Package a local `.saver` module with the Mac app. macOS uses the Screen Saver framework for third-party screen savers.
- Bundle the picture code for offline use. The website still loads its modules without a build step.
- Generate the Mac settings thumbnail from the default Stockholm scene during the screen saver build. macOS showed the new thumbnail after the module moved to `LidscapeScreenSaver.saver`.
- Save the screen saver's city, theme, and variant in macOS Options. The same controls work with and without the app.
- Theme and variant effect sliders use their defaults. Add screen saver controls for those values later.
- Use the lid as the only active input. Keep the camera, pointer, gestures and menus out of the screen saver.
- Let the app install and remove its own screen saver module. Select the active screen saver in macOS settings.
- Publish the signed, notarized `.saver` as a separate ZIP download. The ZIP is built locally. Its macOS Options sheet provides settings without the app.
- The city passed macOS settings preview checks on macOS 27. The full-screen system host drew live frames on two displays and connected to the lid sensor. The native poster returns when WebKit stops rendering.
- The screen saver starts a separate bundled background app to read the lid. A direct child inherits the system host's sandbox and cannot open the HID sensor. The background app sends the angle over localhost, and the screen saver's native view sends it to the picture.
- The background app starts only when the native view cannot connect. It exits after 20 seconds without a screen saver heartbeat or when its bundle is removed.
- The sensor helper checks for the lid sensor only at startup. Test recovery on a real MacBook when the sensor appears later.
- One locked Mac had 18 connections from the screen saver host to the sensor helper. Check that they close after the screen saver stops.
- WebKit needs a private window-occlusion override in the legacy screen saver host. The call is guarded, and the native poster stays visible if live rendering stops.
- Test physical lid closing and wake-up on a real Mac. Apple reports [legacy screen saver faults](https://developer.apple.com/forums/thread/787444) on secondary displays.
- The [Mac Lock Screen](https://support.apple.com/en-ie/guide/mac-help/mchl8e8b6a34/27/mac/27) shows the selected screen saver after inactivity. Verify Lidscape there during the full-screen test.

### Desktop wallpaper

- The Mac app includes installation, removal, updates, and separate city, theme, and variant settings. Automated tests pass.
- A real Mac test installed the wallpaper and saved the Christmas variant. Peter confirmed Stockholm and lid movement on the Lock Screen.
- Golden Gate was selected before removal. The removal test removed the wallpaper registration.
- Peter reported that the image and lid worked after wake. The system log did not confirm a sleep event. Repeat the sleep test.
- Test updates, battery use, and two-display brightness on a Mac before release. Resolve the Swift concurrency warnings before release.

- Start with an exported still image of the current scene. The still image needs no live inputs.
- Evaluate a moving background separately. Check battery use and macOS support.
- Give the moving background its own saved settings. Enable only inputs that work while it is in the background.
- Evaluate optional camera-based head movement for the background. A local probe followed head movement on the Lock Screen. It processed frames locally and used a temporary position file. Test sleep, wake, failure handling, privacy, and performance before adding it to the app.
- Test a macOS wallpaper extension for the desktop and Lock Screen. [Phosphene and Driftwood](research/macos-lock-screen.md) use private interfaces for moving wallpapers. An isolated probe showed Stockholm on the Lock Screen after Control-Command-Q, and the book followed the physical lid. Test startup while locked, sleep and wake, reliability, battery use, and release signing before publication.

### iPhone motion screen saver

- Build a full-screen iPhone view of the paper scene. Use [Core Motion device attitude](https://developer.apple.com/documentation/coremotion/cmdevicemotion) to move the view when the phone tilts.
- Smooth motion, provide a neutral-position reset, and keep the scene stable when the phone rests. Add a touch fallback when motion data is unavailable.
- Let the user choose the city, theme and variant. Pause rendering and motion updates when the app leaves the foreground.
- Test portrait and landscape layouts, battery use, motion comfort and real-device performance.
- Investigate a [StandBy widget](https://developer.apple.com/design/human-interface-guidelines/widgets) for a still image. Apple describes widgets as non-real-time content, so the moving scene needs the open app.
- Export a still image for the [iPhone Lock Screen](https://support.apple.com/en-by/guide/iphone/-iph4d0e6c351/ios). Evaluate a Live Photo that plays briefly when the phone wakes. The gyro-controlled scene still needs the open app.

### Other motifs

- Motifs live in `src/motifs/` and use the same layers as cities. They have no coordinates and no card on the map. `node tools/check-cities.mjs` checks them.
- A motif flies to the middle of the world map and back, because it has no card there.
- The first motif is a Formula 1 car at a night race, in paper. It carries no team badge, number or sponsor marks.
- The brick car is the same car built from generic toy bricks. It builds in numbered steps from an exploded view, as in building instructions (`steps: true` in `src/model.js`). The bricks have no maker's name on the studs.
- A motif can also load an LDraw model, with real brick shapes from the LDraw parts library (CC BY). Every brick then comes apart on its own, in the file's step order. Pack a model with `node tools/ldraw-pack.mjs`, put it in the untracked `local/` folder, and open `?city=bricks&ldraw=local/<name>.mpd`. A copy of a commercial set stays in `local/` and is never committed.
- Add motifs to the wallpaper and screen saver settings. Add a teddy bear and other motifs.
