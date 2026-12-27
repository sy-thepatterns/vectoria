# Vectoria analytics and PvP data

Vectoria does not require accounts. It creates a random anonymous browser ID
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
VECTORIA_DATA_FILE=/persistent/path/vectoria.json
VECTORIA_ALLOWED_ORIGIN=https://vectoria.example
VITE_API_BASE=/api
VITE_ANALYTICS_ENDPOINT=/api/events
VECTORIA_ADMIN_TOKEN=use-a-secret-server-only-value
VECTORIA_DATA_FILE=/persistent/path/vectoria.json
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

Events include anonymous `browserId`, `sessionId` and `runId` fields. The queue
keeps failed batches locally and retries after later events. Each request
contains at most 100 events. The local log keeps the latest 2,000 events and
the delivery queue keeps the latest 500. The server deduplicates events by
event ID.

## Shared solo leaderboard

- `POST /api/runs/solo` records a bounded anonymous solo run.
- `GET /api/leaderboards?mode=solo` returns per-run shared scores.

The client keeps a local fallback score if the API is unavailable.

## Protected analytics API

- `GET /api/analytics` returns the filtered summary.
- Supply `x-vectoria-admin-token` matching `VECTORIA_ADMIN_TOKEN`.
- Optional filters: `stage`, `screen`, `from`, and `to`.

The analytics view intentionally does not implement class/cohort IDs. Its
comparison groups are device categories only.

## PvP API

- `POST /api/matches` creates an invite and returns private reconnect details.
- `POST /api/matches/join` joins a six-character invite code.
- `GET /api/matches/:id` polls the participant-safe match state.
- `POST /api/matches/:id/commands` locks one private turn command.
- `GET /api/leaderboards?mode=pvp` returns aggregate anonymous rankings.

The server reveals neither player's command until both have locked. It then
resolves both moves and shots together, records one run per participant when
the match finishes, and updates the leaderboard by anonymous browser ID.
