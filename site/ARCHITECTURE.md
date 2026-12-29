# Vectoria architecture

Vectoria remains a single Svelte + D3 frontend and one Node HTTP API. It has
no account system. Diagnostic telemetry is consent-gated, while competition
data is kept separate from research records.

```text
index.html → main.js → App.svelte
                         ├─ components/HeroScene.svelte
                         ├─ stages/Shift.svelte
                         ├─ stages/Battle.svelte
                         └─ stages/Pvp.svelte
                                  ↓
                 config.js + challenge-catalog.js + pure rules.js + tests

server/index.js → server/pvp.js
                 ├─ consented event ingestion and idempotency
                 ├─ casual solo/PvP competition records
                 ├─ protected analytics and CSV export
                 └─ JSON persistence selected by VECTORIA_DATA_FILE
```

Svelte owns application and stage state. Each stage receives feedback and
completion callbacks from the shell. D3 owns SVG geometry, scales, paths and
transitions. Standard buttons, labels and sliders remain native HTML for
keyboard and screen-reader access.

`src/challenge-catalog.js` is the immutable metadata handoff for the reviewed
question set. Challenge IDs and versions must be preserved; wording, geometry,
assistance, tolerance or rules changes require a new version. `rules.js` is
pure and testable, including the shared bounded-position model used by the
visual and collision calculations in BATTLE.

The browser queue uses IndexedDB when available and localStorage as a fallback.
The API validates schema-versioned events, deduplicates by event ID and writes
acknowledged batches atomically. Run lifecycle records (`run_started` and one
terminal `run_ended`) are the denominator for completion analytics. PvP
reconnect credentials are header-only. TRACE remains archived under
`archive/trace/` and is not part of the visitor flow.
