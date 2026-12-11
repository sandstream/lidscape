# Seasons and occasions for the city pictures

Research for spring, summer, autumn, winter and Halloween variants.
Written 2026-10-31.

## What the code does today

- A variant is a list of effects from `src/effects.js`
  (`src/variants/christmas.js`). `buildEffects()` adds the effects that the
  city's traits allow.
- A variant can only add objects. It cannot change the sky, the light, the
  water or the window lights. These values come from the city file
  (`sky`, `light`, `water`, `windows` in `src/cities/stockholm.js`).
- Every city is drawn at blue hour with lit windows. The seasons need a
  different sky and light, so this is the main gap.
- The page takes one variant at a time (`?variant=`). The screen saver and the
  wallpaper save one variant each.
- Traits in `src/traits.js` stop a variant from showing what a city lacks.
  There are three traits now: `snow`, `adventStars`, `ice`.

## What makes a season readable

A season must read in two seconds, as a city does. Each season needs one
change in light and one change in objects.

| Season | Light and sky | Objects | Effects we can reuse |
|---|---|---|---|
| Spring | Paler, cooler sky, a green tint low in the picture | Blossom on the trees, falling petals | `trees` (new shape and colours), `snowfall` (petals) |
| Summer | Light night: the sky stays bright at the horizon | Full green trees, open windows, boats or flags | `trees`, `stringLights` (outdoor cafés) |
| Autumn | Warm, low sun, haze between the cards | Orange and red trees, falling leaves, wet reflections | `trees`, `snowfall` (leaves) |
| Winter | Today's blue hour | Snow, ice, no Christmas decorations | `snowfall`, `snowcaps`, `ice` |
| Halloween | Dark, orange horizon, mist | Lanterns in windows, pumpkins on the quay, bats | `windowStars` (lantern pattern), `trees` (bare trees) |

## Realism by city

The roles of traits stay the same: a variant asks, the city answers with a
source.

- **Hemisphere.** Seasons are reversed south of the equator. Every city has
  `lat`, so a variant that follows the date can pick the correct season. A
  city with `lat < 0` shows summer in December.
- **Light summer nights.** At high latitude the summer sky does not get dark.
  For Stockholm the sources give a sunset near 22:00 at midsummer and civil
  twilight until about 23:30. The sources disagree, so use an almanac before
  the trait gets a number ([Alpenglow](https://alpenglowapp.com/times/stockholm),
  [Stockholm tourism](https://www.stockholmtourism.org/?p=545)). A trait
  `lightNights` is better than a latitude rule, because each city gets a
  source.
- **Autumn colour.** Deciduous trees change colour in temperate cities. A
  tropical city keeps green trees. Proposed trait: `autumnColour`.
- **Blossom.** Some cities have a known spring blossom: cherry trees in
  Kungsträdgården, Tokyo and Washington. Proposed trait: `blossom`, with the
  colour from the source.
- **Halloween.** Sweden adopted Halloween from the USA in the 1990s. The
  sources do not agree on the exact start. It exists next to Alla helgons dag,
  when people light candles at graves
  ([The Local](https://www.thelocal.se/20141030/halloween-vs-all-saints-day-how-to-celebrate-in-sweden),
  [Svenska kyrkan](https://www.svenskakyrkan.se/lidingo/allhelgona-och-halloween-vad-ar-vad),
  [Study in Sweden](https://studyinsweden.se/blogs/2025/11/03/what-is-halloween-like-in-sweden)).
  Proposed trait: `halloween` for carved pumpkins and costumes. The grave
  candles are a separate custom and need their own trait (`allSaintsCandles`).
  A city without the trait gets the dark sky and the mist, but no pumpkins.

## Options for the sky and light

1. **The variant mixes the city's colours toward a target.** For example,
   autumn moves the horizon 40 % toward amber. This works for every city with
   no new city data. The result can look wrong for some cities.
2. **The city gives its own colours for each season.** This gives the best
   result, but each city needs more research and drawing.
3. **Both.** The variant gives the mix. A city can replace it with its own
   colours under `seasons.<id>`.

Recommendation: option 3. A new city then works at once, and a city that looks
wrong can get its own colours.

## Options for the pickers

1. **One list, as today.** Seasons and occasions share the variant list.
   Halloween includes the autumn effects itself.
2. **Two pickers: season and occasion.** Halloween can then lie over autumn,
   and Christmas over winter. This changes the URL, the macOS settings and the
   wallpaper settings.

Recommendation: option 1 first, with groups in the list (`<optgroup>`). Add a
choice "Follow the date" that selects the season and the occasion from the
date and the hemisphere. Two pickers can come later if people ask for them.

## Risks

- Particles for leaves and petals cost frame time. The theme guide asks for a
  frame time check on a slow Mac. Reuse the instanced particles in `snowfall`.
- A bright summer sky makes lit windows and the moon look wrong. The summer
  look must turn down `windows.litShare` and hide the moon.
- The screen saver and the wallpaper save the variant id. A new id must work
  in macOS Options and in the wallpaper settings, with names in Swedish and
  English.
- "Follow the date" changes the picture without a user action. The screen
  saver must read the date at start, not only when the settings change.
