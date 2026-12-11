# Plan: seasons and Halloween

Research: `docs/research/seasons.md`. Branch: `feat/seasons` from `main`, in the
worktree `../lidscape-seasons`.

## Working rules

- Write the failing test first, then the code, then run the row's check.
- A variant never shows what a city lacks. New traits go in `src/traits.js`,
  with a source in `docs/cities/<id>.md` for every city.
- Every name and setting label has Swedish and English text.
- Keep `EFFECT_TYPES` in `tools/check-cities.mjs` in step with `EFFECTS` in
  `src/effects.js`.
- Look at each variant in a browser at
  `http://localhost:5173/?city=stockholm&variant=<id>&progress=1`. Save a
  screenshot as `docs/<id>.png`.
- Gate after each phase: `npm test && node tools/check-cities.mjs`.
  Commit prefix: `Seasons:`. Do not push.

## Phase 1: a variant can change the light (done 2026-10-31)

`src/look.js` holds `withLook()`. Tests: `src/look.test.js`.

| Row | Work | Check |
|---|---|---|
| 1.1 | Add `look` to a variant: `sky`, `light`, `water` and `windows`, as a mix toward target colours (`{ horizon: ['#e8a050', 0.4] }`). | Unit test in `src/city.test.js`: the mixed colour is correct. |
| 1.2 | A city can replace the mix with its own values under `seasons.<variantId>`. | Unit test: the city value wins over the variant mix. |
| 1.3 | Apply `look` in `buildCity()` and in the lights in `src/main.js`. A variant without `look` gives the same picture as today. | `src/main.test.js` and a screenshot of Christmas that matches `main`. |
| 1.4 | `look.moon: false` hides the moon. `look.windows.litShare` changes the lit windows. | Unit test, and the summer picture in step 3.2. |

## Phase 2: new effects (done 2026-10-31, frame time still open)

Tests: `src/effects.seasons.test.js`. Leaves can fall from the round trees
(`from: 'trees'`): trees report their crowns in `ctx.treeSpots`, and a leaf that
lands on the quay starts over from a crown. Without trees they fall from the
sky. Frame time was not measured: headless Chromium stays at its 120 Hz cap
with and without effects. Measure on a real Mac in row 5.3.

| Row | Work | Check |
|---|---|---|
| 2.1 | `falling`: the `snowfall` particles with a leaf or petal shape, colours, and a side-to-side drift. Keep `snowfall` as it is. | `src/effects.test.js`, frame time on a slow Mac (quality fallback). |
| 2.2 | `trees` gets a `shape` (`fir`, `round`, `bare`) and a colour list. The fir stays the default for Christmas. | `src/effects.test.js`, Christmas screenshot unchanged. |
| 2.3 | `windowLanterns`: a carved-pumpkin glow in some windows, built as `windowStars`. | `src/effects.test.js`. |
| 2.4 | `mist`: thin layers between the cards that move with the parallax. | Browser check with the lid moving. |
| 2.5 | Add the new types to `EFFECT_TYPES`. | `node tools/check-cities.mjs` prints OK. |

## Phase 3: four seasons and Halloween (done 2026-10-31)

Screenshots: `docs/spring.png`, `docs/summer.png`, `docs/autumn.png`,
`docs/winter.png`, `docs/halloween.png` (Halloween over autumn). Row 4.1 and
4.2 came along: `src/season.js` picks the season from the date and the latitude,
and the season picker has "Follow the date". Per decision 3, the occasion does
not follow the date. Browser tests now pin `season=none`, so they do not depend
on the date.

| Row | Work | Check |
|---|---|---|
| 3.1 | New traits: `autumnColour`, `blossom`, `lightNights`, `halloween`. Set them for Stockholm, with a source for each. Use an almanac for the midsummer twilight. | `src/traits.test.js`, `node tools/check-cities.mjs`. |
| 3.2 | Variants `spring`, `summer`, `autumn`, `winter`. Winter uses the snow and ice effects without Christmas decorations. | Variant tests, and screenshots of all four. |
| 3.3 | Variant `halloween`: dark orange horizon, mist, bare trees, lanterns only where `halloween` is true. Grave candles only where `allSaintsCandles` is true (Stockholm yes, with a source). | Check on Stockholm and on a test city without the traits. |
| 3.4 | Two choices: season (`?season=`) and occasion (`?variant=`). Effects from both are built. The occasion's `look` wins over the season's. Christmas with summer gives lights but no snow, as in Sydney. | `src/main.test.js`, browser check of autumn + Halloween and summer + Christmas. |
| 3.5 | Add the new effects and traits to CONTRIBUTING.md. | Read it once against the code. |

## Phase 4: follow the date

| Row | Work | Check |
|---|---|---|
| 4.1 | `pickVariant(date, lat)`: Halloween from 24 October to 1 November, Christmas in December, else the season. Reverse the seasons when `lat < 0`. | Unit tests for both hemispheres and the date limits. |
| 4.2 | Variant choice `auto` ("Följ datumet" / "Follow the date") in the page. | `src/main.test.js`, browser check with a fixed date. |
| 4.3 | The screen saver reads the date when it starts. | `screensaver/LidscapeSaver.test.js`. |

## Phase 5: the Mac app, screen saver and wallpaper

| Row | Work | Check |
|---|---|---|
| 5.1 | Add the new variants and `auto` to `screensaver/options.mjs` and `wallpaper/ProbeHost/options.json`. | Screen saver and wallpaper tests (`wallpaper/tests/check-settings.sh`, `check-shared-settings.sh`). |
| 5.2 | Check `app/src-tauri/src/wallpaper.rs` for a fixed list of variant ids. | Rust tests. |
| 5.3 | Real Mac: select autumn and Halloween in macOS Options and in the wallpaper settings. | Screenshot from the Mac. Frame time and battery use with leaves falling. |

## Decisions for Peter

1. Decided 2026-10-31: two choices that combine (season + occasion).
2. Decided 2026-10-31: grave candles for Sweden only, through the trait
   `allSaintsCandles`. Other cities get Halloween without them.
3. Decided 2026-10-31: season follows the date by default, occasion is
   "None" by default.
