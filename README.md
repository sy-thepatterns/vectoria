# Vectoria

Vectoria is an open-source visual reasoning game for Open House visitors. SHIFT
and BATTLE test decisions about transformations, movement timing and combined
pushes **without requiring formal mathematical language**. TRACE is archived.
The game is not a lesson or a validated diagnosis of syllabus mastery.

## Run the Svelte + D3 game

From a fresh clone:

```sh
cd ~
git clone https://github.com/sy-thepatterns/vectoria.git
cd vectoria/site
npm install
npm run dev -- --open
```

If you already cloned it:

```sh
cd ~/vectoria
git pull
cd site
npm install
npm run dev -- --open
```

`cd site` only works when your terminal is already in the Vectoria repository.
Use the Vite URL printed in the terminal, normally `http://localhost:5173`.

For the API, copy `site/.env.example` to `site/.env` and configure
`VECTORIA_ADMIN_TOKEN` and `VECTORIA_DATA_FILE` before running `npm run server`.
The server refuses to start without both values. GitHub Pages only needs
`npm run build`; point `VITE_API_BASE` at a separately hosted API if shared
leaderboards or analytics are required.

Run `npm test`, `npm run check`, and `npm run build` from `site/`.

## Modify it

- `site/src/config.js`: school-editable challenges, tolerances and versions.
- `site/src/rules.js`: pure scoring and mathematical rules with Node tests.
- `site/src/stages/*.svelte`: one replaceable Svelte component per game.
- D3 draws and animates every visual scene. Native HTML controls remain accessible.
- Research telemetry is optional and consent-gated; no account is required.
- The API stores validated event, run, match and leaderboard state in the
  configured persistent JSON file.

The curriculum registries and notebooks at the repository root remain independent evidence tools. Teacher contributions require review before inclusion.
