# Vectoria

An open-source visual reasoning game for Open House visitors. SHIFT, TRACE and BATTLE test decisions about transformations, movement timing and combined pushes **without requiring formal mathematical language**. The game does not teach or diagnose mastery of a syllabus topic. Its questions and interpretations need lecturer review before use as assessment evidence.

## Play the core game

```sh
cd site
python3 -m http.server 8000
```

Open `http://localhost:8000`. No package install, registration, build or internet connection is needed after cloning. Do not open `index.html` directly with `file://`: ES modules require an HTTP server. This release does **not** record visitors or upload anything.

Run the rule tests with `cd site && npm test` (Node 18+). Browsers should support ES modules, Canvas, SVG and ResizeObserver.

## Change the game for your school

- Edit challenge content, tolerances and descriptions in [`site/src/config.js`](site/src/config.js). Preserve or increment challenge IDs/versions if you later collect responses.
- Mathematical and game rules live in [`site/src/rules.js`](site/src/rules.js), separate from display. Update the matching tests when rules change.
- Each stage is self-contained in [`site/src/stages/`](site/src/stages/). A stage exposes `mount`, `hint` and `destroy` to the shell in [`site/src/main.js`](site/src/main.js). A school can replace one stage without rewriting the others.
- Shared layout and theme live in [`site/src/styles.css`](site/src/styles.css). The current 2D game runs without Three.js or other dependencies.
- The root notebooks and curriculum evidence remain independent of the game. No tracking or data export is in this first game-core release; the later collection layer should be optional and separately approved.

The SHIFT preview is reversible; TRACE's item heights, profile shapes and start windows are authored game rules; BATTLE adds two or three vectors under increasingly reduced visual support. BATTLE is **not** a differentiation test and TRACE is **not** a validated derivative assessment. The intended evidence is how visitors respond to these particular reviewed logic challenges, not an overall mathematical maturity score.

## Repository contents

The curriculum source registries and `General_Data_Analysis.ipynb` are independent evidence tools. `Gameplay_Data_Analysis_Pipeline.ipynb` is a future analysis template, not a signal that this game release is already collecting visitor records. Teacher contributions are reviewed before inclusion. See [`README_vectoria_curriculum_data.md`](README_vectoria_curriculum_data.md).
