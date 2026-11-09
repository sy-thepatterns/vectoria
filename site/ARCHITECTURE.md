# Svelte + D3 core architecture

This release deliberately contains no telemetry, account system, database, analytics or export service.

```text
index.html → main.js → App.svelte
                         ├─ components/HeroScene.svelte
                         ├─ stages/Shift.svelte
                         ├─ stages/Trace.svelte
                         └─ stages/Battle.svelte
                                  ↓
                 config.js + pure rules.js + tests
```

Svelte owns application and stage state. Each stage receives `feedback` and `complete` callbacks from the shell. D3 owns SVG geometry, scales, paths, transitions and drag behaviour. Standard buttons, labels and sliders remain native HTML for keyboard and screen-reader access.

Schools change challenge data in `config.js`. New answer models belong in `rules.js` with tests. To add a stage, create another Svelte component and register it in `App.svelte`. Preserve challenge IDs and versions once response collection exists.

A future recorder must remain optional and must not change the rules. The current build stores and uploads nothing. TRACE uses authored acceptance windows rather than physics; SHIFT is whole-space visual reasoning; BATTLE tests combined pushes/vector addition, not differentiation.
