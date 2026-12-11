# Agent guide

This file tells an AI coding agent (Claude Code, Codex) how to work in Glugg. The app was called Lidscape before, and code,
files and stored settings keep that name. Text that people read says Glugg.
`CLAUDE.md` points here.

## "Build <city>"

When someone asks for a city ("Bygg Göteborg", "Make Paris"), follow
CONTRIBUTING.md step by step:

1. Research first. Write `docs/cities/<id>.md`: one real viewpoint, 4 to 7
   landmarks, and a source URL for every height and year. Do not state a
   number you have not found in a source.
2. Draw `src/cities/<id>.js` with `outline` landmarks, following
   `src/cities/stockholm.js`. List the city in `src/cities/index.js`.
3. Run `node tools/check-cities.mjs` until it prints OK.
4. Serve the page (`python3 tools/serve.py`) and look at
   `http://localhost:5173/?city=<id>&progress=1` in a browser. Every landmark
   must stand free against the sky. Fix and look again.
5. Save a screenshot as `docs/<id>.png` and offer to open a pull request.

## "Build this motif" with a picture

A motif is not a place: a car, a toy. It lives in `src/motifs/<id>.js` and is
listed in `src/motifs/index.js`. Follow `src/motifs/formula1.js`.

1. Look at the picture. Name the parts that can fly in on their own: body,
   wings, wheels, driver.
2. Build the motif in the round with `model` parts (`src/model.js`), or with
   flat `layers` like a city. Give each part a `from` direction, so it falls
   apart in all directions when the lid closes. Each motif decides how its
   parts move. `steps: true`, as in `src/motifs/formula1.js`, makes the parts
   wait in an exploded view and go home one numbered step at a time. Without
   it, as in `src/motifs/bricks.js`, they fly apart and together again.
   `signals` are lamps that are lit while the book opens, as start lights.
   For real brick shapes, write an LDraw file with `0 STEP` lines, pack it with
   `node tools/ldraw-pack.mjs`, and keep it in `local/`, which git ignores.
3. Keep the shape and the colour fields. Leave out logos, team badges, race
   numbers and other trademarks.
4. Run `node tools/check-cities.mjs`, then look at the motif at `progress=0.4`
   and `progress=1` on a desktop and a phone viewport.

## "Make a <style> theme" or "Make a <occasion> variant"

A theme is an artistic form for the whole picture (Papper, Miniatyr). A variant
is an occasion over any theme (Jul). Follow "Add a theme" or "Add a variant" in
CONTRIBUTING.md. Never let a variant add something a city lacks: use
`requires` and a trait from `src/traits.js`. Check a variant on a city with the
trait and on one without it, and check a theme's frame time.

## "Translate Glugg to <language>"

Follow "Add a language" in CONTRIBUTING.md. The app must declare the language
in `Info.plist`, or a Mac in that language still opens it in English.

## Rules

- No build step and no npm dependencies in the page. Three.js and MediaPipe
  load from jsDelivr.
- Keep `ITEM_TYPES` and `EFFECT_TYPES` in `tools/check-cities.mjs` in step with
  `BUILDERS` in `src/city.js` and `EFFECTS` in `src/effects.js`.
- The lid bridge (`bridge/LidBridge.swift`) reads an Apple HID device without a
  public API. Test changes to it on a real MacBook.

<!-- BEGIN kit (managed block — edit outside the markers, not inside) -->

## kit

This repo is managed by [kit](https://github.com/sandstream/kit) (env, secrets, security gates). Hooks enforce the hard rules; what you need to know:

- If `kit` is missing (fresh clone/machine): `npm i -g sandstream-kit`, then continue below.
- Start: `kit check` — on `fail`, run `kit fix`, then re-check.
- Prior decisions: `kit memory search "<query>"` (cross-session, cross-agent).
- Secrets: `kit secrets` (vault-backed); placeholders go in `.env.example`, never plaintext in `.env*`.
- Deploy env: `[deploy]` declares required platform key names; `kit check --category deploy` diffs remote names without reading values.
- Deps the install gate hasn't covered (git repos, URLs, vendored code): `kit triage repo <target>` first.
- After a batch of edits: `kit check --category security`; halt and surface findings on `fail`.
- Everything else: `kit --help` — the commands are self-documenting.

<!-- END kit -->
