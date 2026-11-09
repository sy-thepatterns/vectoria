# Core game architecture

This release deliberately contains **no telemetry, account system, database, analytics or export service**. Play never depends on a network response. A later, separately approved recorder can observe stage-level events without changing rule functions.

```text
index.html + styles.css
        ↓
main.js (stage navigation, feedback, completion)
        ↓
stages/{shift,trace,battle}.js (one scene per module)
        ↓
config.js (authorable versioned challenges) + rules.js (pure decisions)
        ↓
tests/rules.test.js
```

The stage factory takes `{root, feedback, complete}` and returns `mount()`, `hint()` and `destroy()`. The shell owns navigation; a stage owns its own DOM, current challenge and cleanup. On navigation, the previous stage destroys observers and animation timers. All stage state is ephemeral by design.

To add a fourth stage, create `src/stages/new-stage.js` with the same factory interface, add metadata to `stages` in `config.js`, and register its factory in `main.js`. To customize challenges, edit data in `config.js`; for a new answer model, add a pure function to `rules.js` and a test. Preserve `id` and `version` semantics when collection is eventually added. The present game has no third-party runtime dependencies.

Future collection belongs behind an optional recorder interface. A new anonymous run would have a random `run_id`; a submitted attempt would include stage/challenge/version, difficulty, action, outcome and active response time. No one should infer individual development across years from one anonymous run. The current code must remain playable when the recorder is absent or offline. For a school LAN, multiple browsers require a server endpoint rather than assuming they share a laptop's browser storage.

## Current limitations to review

- The authored TRACE start windows and path animation are not a collision/physics model. Validate any mathematical claims and replace the acceptance model if more exact motion is required.
- SHIFT's targets are fixed, reachable challenge data; the whole-space transformations are visual reasoning interactions, not matrix-algebra scores.
- BATTLE's effect addition is exact in world coordinates, but its third-level arrows are briefly shown rather than fully absent. The cue design and target size need visitor feedback.
- The landing marker in BATTLE is shown only after a submitted turn at harder levels. There is no penalty or timer pressure for retries.
- The demo does not enforce a 5–10 minute duration. Check actual completion times before using it at an Open House.
