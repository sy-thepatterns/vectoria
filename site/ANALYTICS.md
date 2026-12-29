# Vectoria analytics and PvP data

Vectoria does not require accounts. It creates a random pseudonymous browser ID
and stores it in `localStorage`, alongside the local analytics log. A new run ID
is created for each solo chapter attempt or PvP match, while a tab-scoped
session ID groups activity from one visit.

This gives useful per-run analysis without collecting a name, email address or
login. It is intentionally only an approximation of a person: clearing browser
data creates a new identity, and people sharing one browser share an identity.
Player tags are display-only labels and should not be treated as verified names.

Open `/?analytics=1` to view starts, completions, completion rate, gameplay
actions, returning players, first-input time, idle time, API errors, PvP turn
latency, tutorial completion and average score by chapter. The dashboard also
shows Shift-level attempts, hints and average alignment error, with stage,
screen and date filters. A server admin token enables shared analytics and CSV
export; without it, the dashboard remains a local-browser view.

## Local development

Run the API and the website in separate terminals:

```sh
npm run server
npm run dev
```

Vite proxies `/api` to `http://127.0.0.1:8787`. The API stores events, matches,
PvP run records and leaderboard totals in `data/vectoria.json`. That directory
is ignored by Git.

Useful environment variables:

```sh
PORT=8787
VECTORIA_ALLOWED_ORIGIN=https://vectoria.example
VITE_API_BASE=/api
VITE_ANALYTICS_ENDPOINT=/api/events
VECTORIA_ADMIN_TOKEN=use-a-secret-server-only-value
VECTORIA_DATA_FILE=/persistent/path/vectoria.json
VECTORIA_RETENTION_DAYS=365
```

In production, run `npm run server` behind the same origin or configure
`VITE_API_BASE` and `VECTORIA_ALLOWED_ORIGIN`. `VECTORIA_DATA_FILE` must point
to persistent storage or leaderboard and match data will be lost on restart.

For GitHub Pages, run only `npm run build` and publish `dist/`. Set the build
variable `VITE_API_BASE` to the separately hosted API origin plus `/api` (for
example `https://api.example.com/api`) and set `VITE_ANALYTICS_ENDPOINT` to
that API's `/events` endpoint. GitHub Pages never receives the server-only
`VECTORIA_ADMIN_TOKEN` or `VECTORIA_DATA_FILE` values.

## Event delivery

The app sends credential-free `POST` requests to `/api/events` by default:

```json
{
  "app": "vectoria",
  "schemaVersion": 2,
  "events": []
}
```

Events include pseudonymous `browserId`, `sessionId` and `runId` fields. The
queue is durable when IndexedDB is available, falls back to localStorage when
it is not, drains acknowledged batches until empty, and retries after later
activity or reconnect. Each request contains at most 100 events. The server
validates the schema, acknowledges IDs only after an atomic JSON write, and
rejects conflicting replays of the same ID.

Research telemetry is gated by the entry-screen collection choice. Declining
does not create or upload diagnostic events; solo/PvP competition data remains
a separate casual leaderboard domain. Completion rates use unique run IDs and
terminal states rather than raw completion-event counts.

## Shared solo leaderboard

- `POST /api/runs/solo` records a bounded pseudonymous casual solo run.
- `GET /api/leaderboards?mode=solo` returns per-run shared scores.

The client keeps a local fallback score if the API is unavailable.

## Protected analytics API

- `GET /api/analytics` returns the filtered summary.
- `GET /api/challenges` returns the immutable `open-house-v1` challenge catalog.
- `GET /api/admin/export` returns the consented `gameplay_attempts.csv` shape.
- Supply `x-vectoria-admin-token` matching `VECTORIA_ADMIN_TOKEN`.
- Optional filters: `stage`, `screen`, `from`, and `to`.

The analytics view intentionally does not implement class/cohort IDs. Its
comparison groups are device categories only.

Retention is time-based rather than an arbitrary rolling event cap. The server
uses `VECTORIA_RETENTION_DAYS` (30–3650 days, default 365) for its cleanup job.
Backup, deletion and access approval remain deployment-owner responsibilities.

## PvP API

- `POST /api/matches` creates an invite and returns private reconnect details.
- `POST /api/matches/join` joins a six-character invite code.
- `GET /api/matches/:id` polls the participant-safe match state. Participant
  credentials are sent in `x-vectoria-participant` and
  `x-vectoria-reconnect-token` headers, never in URLs.
- `POST /api/matches/:id/commands` locks one private turn command using the
  same headers.
- `GET /api/leaderboards?mode=pvp` returns aggregate pseudonymous rankings.

The server reveals neither player's command until both have locked. It then
resolves both moves and shots together, records one run per participant when
the match finishes, and updates the leaderboard by pseudonymous browser ID.
