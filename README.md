# FRAGSCOPE

FRAGSCOPE is a CS2 player-statistics and highlight platform. Steam and FACEIT
data remain separate: Steam exposes public profile/game statistics, while the
current match/demo pipeline is FACEIT-only.

## Local development (Windows)

Requirements: Node.js 20+, PostgreSQL 14+, and PowerShell.

```powershell
npm.cmd install
Set-Location backend
npm.cmd install
Copy-Item .env.example .env
```

Set `DATABASE_URL`, `FRONTEND_ORIGIN`, and a long random `SESSION_SECRET` in
`backend/.env`; keep provider keys server-side. Do not copy secrets into Vite
variables or commit `.env`.

Run the migrations and start the frontend/API in separate terminals:

**Production:** Run the migration command only after an approved release, a
verified backup, and migration preflight checks.

```powershell
# backend
Set-Location backend
npm.cmd run migrate
npm.cmd run dev

# frontend
Set-Location ..
npm.cmd run dev
```

The application does not run migrations automatically: backend `npm start`
starts the server without running them. Verify any separate hosting-platform
migration job independently.

The backend defaults to `http://127.0.0.1:4000`; Vite defaults to
`http://localhost:5173`.

## Highlight processing

The implemented pipeline is:

1. Authenticated users request acquisition only for their verified FACEIT
   matches.
2. A PostgreSQL-backed worker validates and privately stores eligible `.dem`
   files. `FACEIT_DEMO_ALLOWED_HOSTS` must contain exact, verified HTTPS demo
   hostnames; it intentionally defaults to empty.
3. A separate parser worker checks ownership, demo signature and checksum,
   parses CS2 events, scores detections, and creates render jobs only when
   verified clip boundaries and a manually assigned active plan exist.
4. A separate render worker can invoke an explicitly configured capture
   adapter, encode with FFmpeg, validate with FFprobe, and store private MP4s.
5. The authenticated Highlight Library lists and streams only validated video
   records belonging to the current user. Video requests support HTTP byte
   ranges; filesystem paths and storage identifiers are not returned.

Start the workers from `backend` in separate terminals:

```powershell
npm.cmd run worker
npm.cmd run parser-worker
npm.cmd run render-worker
npm.cmd run telegram-worker
```

`npm.cmd run worker` downloads demos, `parser-worker` processes verified demos,
`render-worker` handles queued video jobs, and `telegram-worker` delivers
opted-in validated videos. PostgreSQL coordinates jobs; Redis is not required.

## Current service boundaries

- No real FACEIT demo has been downloaded in this environment. The demo host
  allowlist remains empty, so live acquisition and parsing are not verified.
- No CS2 playback/capture adapter is shipped or configured. Rendering is
  fail-closed and creates no placeholder files. See
  [backend/README.md](./backend/README.md) for the adapter protocol and
  deployment requirements.
- No real MP4 has been rendered or validated here. The private library will
  show only database records created after FFprobe validation and checksum
  storage.
- Telegram notifications are opt-in and use an authenticated Telegram
  identity, a private PostgreSQL outbox, and a separate worker. Live delivery
  still requires a configured bot token, a user who has started the bot, and a
  validated MP4 below the Telegram upload size cap.
- Subscription tables and server-side quota checks exist, but no plans are
  seeded, no purchase flow or payment provider is configured, and no prices
  are advertised. An operator must assign a plan before rendering is eligible.
- Steam Web API has no complete CS2 Competitive match-history or demo endpoint.
  Steam statistics are not used as FACEIT match data.
- The frontend can be deployed as a static site (including on Vercel), but the
  authenticated API, PostgreSQL, private disk/object storage, and long-running
  acquisition/parser/render workers require persistent backend infrastructure.
  Serverless functions alone are not suitable for these workers or local private
  media storage.
- For production, route `/api/*` through the frontend's public origin and leave
  `VITE_FRAGSCOPE_API_URL` unset so the current host-only CSRF cookie works.
  The backend validates production HTTPS origins and explicit proxy trust,
  exposes PostgreSQL readiness at `/ready`, redacts request query strings, and
  drains active requests/jobs on shutdown. See
  [backend/README.md](./backend/README.md) for deployment configuration and
  remaining demo, Steam discovery, and capture-adapter blockers.

## Vercel and Render Steam login

The root `vercel.json` rewrites `/api/*` to the Render API without changing the
browser origin. On Vercel, leave `VITE_FRAGSCOPE_API_URL` unset (or empty) at
build time. Redeploy the frontend after changing build-time variables.

On Render, configure `NODE_ENV`, `HOST`, `FRONTEND_ORIGIN`, `STEAM_REALM`, and
`STEAM_RETURN_URL`, as well as the existing `DATABASE_URL`, `DATABASE_SSL_MODE`,
and `SESSION_SECRET` settings. Set `FRONTEND_ORIGIN` and `STEAM_REALM` to the
public HTTPS Vercel origin; set `STEAM_RETURN_URL` to that same origin followed
by `/api/auth/steam/callback`. Use `NODE_ENV=production` and a host binding
reachable by Render. Keep secrets in the hosting provider's environment, not in
frontend variables.

The browser sends the Steam start request and receives the callback through the
Vercel origin. The proxy must preserve the callback query, redirects, cookies,
and request headers. This keeps the host-only session and CSRF cookies on the
frontend origin; authenticated requests continue to use credentials and CSRF
headers. Verify the complete flow on the deployed infrastructure after release.

## Validation

```powershell
npm.cmd test
npm.cmd run lint
npm.cmd run build
Set-Location backend
npm.cmd test
npm.cmd run typecheck
```

Database-backed backend tests can be enabled with:

```powershell
$env:RUN_DATABASE_TESTS = "true"
npm.cmd test
Remove-Item Env:\RUN_DATABASE_TESTS
```

See [backend/README.md](./backend/README.md) for API, migration, security, and
worker details.
