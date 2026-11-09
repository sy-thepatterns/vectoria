# Vectoria

Vectoria is an open-source visual reasoning game for Open House visitors. SHIFT, TRACE and BATTLE test decisions about transformations, movement timing and combined pushes **without requiring formal mathematical language**. The game is not a lesson or a validated diagnosis of syllabus mastery.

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

`cd site` only works when your terminal is already in the Vectoria repository. The earlier command failed because it was run from `~`, where no `~/site` folder existed; Python then served the home directory. Use the Vite URL printed in the terminal, normally `http://localhost:5173`.

Run `npm test`, `npm run check`, and `npm run build` from `site/`.

## Modify it

- `site/src/config.js`: school-editable challenges, tolerances and versions.
- `site/src/rules.js`: pure scoring and mathematical rules with Node tests.
- `site/src/stages/*.svelte`: one replaceable Svelte component per game.
- D3 draws and animates every visual scene. Native HTML controls remain accessible.
- This core release has no tracker, database, account or upload.

The curriculum registries and notebooks at the repository root remain independent evidence tools. Teacher contributions require review before inclusion.
