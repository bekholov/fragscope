# FRAGSCOPE Backend

## Requirements

- Node.js 20 or newer
- PostgreSQL 14 or newer
- Real Telegram bot token for Telegram authentication
- Real Steam Web API key for Steam profile lookups
- Real FACEIT API key for FACEIT account linking

## Installation

```powershell
cd backend
npm.cmd install
copy .env.example .env
```

Then update `DATABASE_URL`, `FRONTEND_ORIGIN`, and `SESSION_SECRET` in `.env`.
Telegram, Steam, and FACEIT credentials may remain empty during local development.

## PostgreSQL and migrations

PostgreSQL 14 or newer must be running and the database in `DATABASE_URL` must
already exist. Example local connection:

```text
postgresql://fragscope:fragscope@127.0.0.1:5432/fragscope
```

For a Render service and PostgreSQL instance in the same region, use Render's
Internal Database URL and set `DATABASE_SSL_MODE=disable` on every backend
service, worker, and migration process using that private network. This sends
database traffic without TLS; do not use it for external connections.
In production, `disable` requires a short hostname matching `dpg-<id>-a`,
where `<id>` contains only letters and digits, and rejects URL `host`
overrides. This hostname check does not verify DNS or the network path; the
service and database must still use Render's same-region private network.

Otherwise, `DATABASE_SSL_MODE=verify` enables TLS with certificate verification.
It is the production default; development and test default to `disable`.
Set `verify` explicitly when a non-production connection needs TLS. SSL-related
parameters in the database URL are rejected so they cannot override this mode.
Setting the mode does not change the database URL.

Apply migrations from the backend directory:

**Production:** Run this command only after an approved release, a verified
backup, and migration preflight checks.

```powershell
npm.cmd run migrate
```

The application does not run migrations automatically: `npm start` starts the
backend without running them. Verify any separate hosting-platform migration job
independently.

Migration state is recorded in the `migrations` table. Apply migrations only once
for a database; rerunning the command skips migrations already recorded.
Migration failures log only safe diagnostics; unrecognized database error
names and codes are omitted.

The runner takes a PostgreSQL session-level advisory lock before checking
migrations. All migration runners must use the lock, and the connection must
provide session affinity; the lock does not stop application or older runner
writes. Each migration and its SHA-256 checksum of the LF-normalized file are
recorded together. Checksums for recorded migrations in this release are
verified before any new migration runs. A mismatch stops the runner.
An applied migration unknown to this release also stops the runner. Its name
is logged only when it matches a SQL file in the release; otherwise it is
redacted.

An existing `migrations` table is extended with a nullable checksum column.
If any previously recorded migration has no checksum, the runner stops rather
than trusting or automatically backfilling the current file. Establish and
approve a baseline against the actual deployed artifacts before proceeding.
Never edit an applied migration. CRLF and LF checkouts of a file are equivalent.

Before migration 010, the runner locks `user_subscriptions` against writes and
checks for duplicate `active`/`trialing` subscriptions. Duplicates stop the
migration without modifying subscription rows. Each migration is committed
separately, so earlier migrations remain applied if a later one fails.
Migrations 009 and 012 use different parent-completion rules; keep application
writers stopped until all intended migrations have completed.

Start the development server after migrations:

```powershell
npm.cmd run dev
```

Docker Compose is not included because Docker is not available in this environment.

## Authentication

### Telegram

Send the Telegram Mini App `initData` value to:

```text
POST /api/auth/telegram
Content-Type: application/json

{"initData":"..."}
```

The backend validates the official Telegram HMAC signature, freshness, and
Telegram user ID. A frontend-provided Telegram user ID is never accepted.

The Profile page also supports a separate bot-based account-linking flow:
authenticated users request a one-time code with
`POST /api/player/telegram/link-code`, then send `/start <code>` to
`@nishoncs2_bot` in a private chat. Codes are stored as hashes, expire after
10 minutes, can be used once, and are throttled per Telegram account. The bot
receiver runs separately from video delivery:

```powershell
npm.cmd run telegram-link-worker
```

This worker uses the official Telegram Bot API `getUpdates` and `sendMessage`
methods. Telegram long polling requires that no webhook is configured for this
bot token; if a webhook is active, unset it before starting this worker. Run
the migration before starting either the API or worker. The link worker only
handles linking responses and does not send highlight videos or enable delivery.

### Steam

Regular web users and linked Telegram users start Steam authentication with:

```text
GET /api/auth/steam/start
```

The backend creates a short-lived server-side OpenID state, redirects to Steam,
verifies the OpenID callback, validates the Steam identity, and creates or
links the account. The callback URL must match `STEAM_RETURN_URL`. The start route
sets a short-lived `fragscope_steam_state` cookie and the callback rejects any
other browser, so both routes must be served from the same host.

The Profile page can also store a user's CS2 Match History Authentication Code
and most recent `CSGO-...` match token. These values are encrypted with
AES-256-GCM before being persisted. Set
`STEAM_MATCH_HISTORY_ENCRYPTION_KEY` to a base64-encoded, random 32-byte key.
Generate one with:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

Keep this key in the backend's secret manager/environment only; never commit it
or expose it through frontend configuration. Changing the key without first
decrypting and re-encrypting existing rows makes those credentials unavailable.
The credential endpoints fail closed for writes when the key is missing or
invalid. Steam OpenID remains separate from these credentials.

The `steam-worker` uses these values to find new matches with Valve's
`ICSGOPlayers_730/GetNextMatchSharingCode/v1` method. Every
`STEAM_MATCH_SYNC_INTERVAL_SECONDS` it asks for the match after the stored one,
moves the stored position forward and queues the demo. The match the user entered
is queued too, once Steam has accepted both values. Errors are kept in
`steam_match_credentials.sync_error_code` and shown on the Profile page; checks
then slow down to at most one every six hours until the user saves new values.

Demos are downloaded by the program in `STEAM_DEMO_DOWNLOADER`.
`adapters/csdm-download.mjs` does this with CS Demo Manager, which needs Windows
and Steam running and logged in. It waits while CS2 is open. It is not an official
Valve API. The program reads one JSON object from stdin:

```json
{
  "protocol": "fragscope-cs2-demo-download-v1",
  "shareCode": "CSGO-xxxxx-xxxxx-xxxxx-xxxxx-xxxxx",
  "outputPath": "<private temporary match.dem>"
}
```

A demo is about 250 MB and is kept for `DEMO_RETENTION_DAYS`.

## API

- `GET /health`
- `GET /api/health`
- `GET /ready`
- `GET /api/ready`
- `GET /api/auth/session`
- `POST /api/auth/telegram`
- `GET /api/auth/steam/start`
- `GET /api/auth/steam/callback`
- `POST /api/auth/refresh`
- `POST /api/auth/logout`
- `POST /api/accounts/faceit/connect`
- `DELETE /api/accounts/:provider`
- `GET /api/player/steam/statistics`
- `GET /api/player/steam/match-history-credentials`
- `POST /api/player/steam/match-history-credentials`
- `DELETE /api/player/steam/match-history-credentials`
- `GET /api/player/matches`
- `POST /api/player/matches/:matchId/demo-acquisition`
- `GET /api/player/matches/:matchId/demo-acquisition`
- `GET /api/player/demo-acquisitions`
- `GET /api/player/demos`
- `GET /api/player/highlights/jobs`
- `GET /api/player/highlights/moments`
- `GET /api/player/subscription`
- `GET /api/player/telegram/notifications`
- `POST /api/player/telegram/notifications`
- `POST /api/player/telegram/link-code`
- `GET /api/player/highlights/library`
- `GET /api/player/highlights/videos/:videoId`
- `POST /api/player/highlights/render-jobs/:renderJobId/retry`
- `POST /api/player/sync`

All authenticated operations use an HTTP-only session cookie. Provider identities
are never created from arbitrary frontend Steam IDs.

The Steam CS2 statistics endpoint uses the authenticated user's linked SteamID64
and a server-side `STEAM_API_KEY`. It returns Steam profile data, public game
ownership/playtime when available, and public CS2 statistics/achievements. Steam
may omit game data for private or restricted profiles; omitted data is reported
as unavailable rather than zero. Steam Web API does not provide complete CS2
Competitive match history.

FACEIT match history and match details are restricted to the authenticated
user's verified linked FACEIT account. During sync, the backend reads the
documented `demo_url` and `instances[].demos[]` fields from
`GET /matches/{match_id}` and stores returned URLs in the database for later
ingestion; demo URLs are not returned to the frontend. `demo_status: "pending"`
means FACEIT did not return a URL on the latest check, not that FACEIT explicitly
reported demo processing. A later sync checks again.

Demo acquisition only accepts matches belonging to the authenticated user's
verified FACEIT account. The request creates an idempotent PostgreSQL-backed
acquisition job only when a stored demo URL passes HTTPS and exact-host
allowlist validation. Demo URLs, storage identifiers, and filesystem paths are
never returned by the API. `GET /api/player/demos` lists metadata for validated,
unexpired downloads; it does not serve the binary.

The worker claims jobs with PostgreSQL `FOR UPDATE SKIP LOCKED`, uses expiring
leases for crash recovery, retries temporary failures with capped exponential
backoff, and removes expired or untracked local files. Its concurrency setting
applies per worker process. PostgreSQL is the only queue infrastructure; no
Redis service is needed for this workload.

Local demos are stored outside the frontend in `backend/var/private/demos` by
default. `DEMO_STORAGE_DIR` may point to another private local directory. The
`PrivateDemoStorage` interface is the seam for a future S3-compatible adapter;
no cloud storage is configured or required. Production S3 use would need a
private bucket, least-privilege credentials, lifecycle policy, and a deployment
decision.

Set `FACEIT_DEMO_ALLOWED_HOSTS` to exact demo CDN hostnames confirmed from a
verified FACEIT match. It intentionally defaults to empty; wildcard hosts,
unlisted redirects, HTTP, nonstandard ports, private/reserved DNS results, and
IP-literal URLs are rejected. Because the linked account currently has no
verified demo URL available, do not add guessed hostnames. A missing allowlist
disables acquisition rather than weakening URL checks.

Run the database migration and worker from the backend directory:

**Production:** Run the migration command only after an approved release, a
verified backup, and migration preflight checks.

```powershell
npm.cmd run migrate
$env:FACEIT_DEMO_ALLOWED_HOSTS = "<exact-verified-demo-host>"
npm.cmd run worker
```

The placeholder must be replaced with a real, verified FACEIT demo hostname.
Additional exact hostnames may be comma-separated. The worker does not start
HTTP routes and demo downloads never run inside API request handlers.

The authenticated `GET /api/player/highlights/jobs` endpoint returns only the
current user's job statuses. The Clips page distinguishes detected moments
from rendered videos; the Highlight Library only consumes validated video
records. The video endpoint verifies session ownership and stored-file SHA-256
before streaming, supports a single HTTP byte range, and never returns a
filesystem path or storage identifier.

Telegram delivery is opt-in. A user must link a Telegram identity through the
verified Telegram Mini App `initData` flow and enable clip delivery in Profile.
When a validated MP4 is published, a PostgreSQL outbox job is created; the
separate `telegram-worker` verifies ownership and file checksum before uploading
the video bytes to the linked private chat. It does not send a private URL.
`TELEGRAM_BOT_TOKEN` is server-side only. The worker refuses to start without
the token, and files over `TELEGRAM_MAX_VIDEO_BYTES` (49,000,000 bytes by
default) are marked blocked rather than uploaded. A configured bot must be
started by the user before it can message them. Delivery cannot be verified in
this environment without a real linked account, bot configuration, validated
rendered MP4 and Telegram API test.

## CS2 demo parsing and event detection

The parser worker uses `@laihoe/demoparser2` version `0.42.3` (MIT), a Rust
parser exposed to Node.js through N-API. Its documented event, player-info,
header, and tick APIs cover the data needed here. Published native packages
include Windows x64 and Linux x64 builds; deploy the worker on a supported
platform with the matching package binary available.
Its Rust/N-API implementation was selected to keep parsing out of the
JavaScript event loop; throughput has not been benchmarked with FRAGSCOPE demos.
The worker's bounded concurrency and parser timeout limit resource contention.

The worker processes only stored FACEIT and Steam demos whose size, CS2 demo
signature, SHA-256 checksum, acquisition owner, match association, and current
verified account of the match's provider are rechecked. Parsing runs in a child process with a
timeout so native parsing cannot block the PostgreSQL lease heartbeat. Parsed
players, rounds, kill events, and detected moments share the `faceit_demo_*`
tables; the match provider tells the two sources apart (migration 015).
Clutch detection requires complete participant alive-state snapshots and a
known round winner; it does not infer a clutch from kill count alone. Missing
event fields are kept unknown, and detections requiring those fields are
skipped.

Tick rate and total ticks are read from the demo's own `CDemoFileInfo` command
(`demoFileInfo.ts`), because `demoparser2` does not expose it and its `game_time`
property assumes 64 ticks. They are left unknown when that summary is absent or
inconsistent, for example in a truncated recording.
Clip boundaries are not produced unless tick rate and a round/demo end bound
are available. A clip runs from the first to the last kill of a moment (for a
clutch, from the first solo tick to the round end) plus pre-roll and post-roll,
and never enters the next round. No authorized real FACEIT demo has been downloaded, and
`FACEIT_DEMO_ALLOWED_HOSTS` remains empty; therefore the FACEIT
path is not verified. Parsing and detection were checked against one real Valve
Competitive demo.
The optional integration test runs only when `CS2_DEMO_TEST_FILE` points to a
legally available real CS2 demo. Unit tests and corrupt-file rejection do not
substitute for that integration test. After parsing, a parent highlight job may
be marked `completed` even when no render jobs exist. On a parent status update
to `completed`, if render jobs exist, all must be `completed` and each must have
a video record with `thumbnail_storage_id` and `thumbnail_sha256`. A render job
status update to `completed` also requires a video record.

### Importing a Steam demo

To add a match without the `steam-worker`, store an unpacked `.dem` file for a user who has already signed in with Steam:

```powershell
npm.cmd run import-steam-demo -- "D:\demos\match.dem" 76561198000000000
```

The demo is rejected unless that SteamID is linked and played in it. The parser
worker then picks it up. Importing the same file twice stores it once.

## Scoring, private video library, and rendering boundary

Migration `009_scoring_video_library_subscriptions.sql` adds versioned moment
scores/evidence, tick-based clip boundaries, plan/subscription/usage records,
render jobs, private video metadata, and completion guards.
`010_one_active_subscription_per_user.sql` enforces one current subscription
per user. Both are registered in the existing migration runner:

**Production:** Run this command only after an approved release, a verified
backup, and migration preflight checks.

```powershell
npm.cmd run migrate
```

`HIGHLIGHT_SCORING_VERSION` identifies a score formula version.
`HIGHLIGHT_SCORING_WEIGHTS` is optional strict JSON containing all seven
non-negative factor weights; `killCount` and `evidenceCompleteness` must be
positive. Score factors and their source evidence are kept with the FACEIT
moment. A new version should be used when weights change.
`HIGHLIGHT_CLIP_PREROLL_SECONDS` and `HIGHLIGHT_CLIP_POSTROLL_SECONDS` bound
clips, which stay between the round start and the next round start or demo end. Unknown time bounds result in a blocked
render job rather than guessed timestamps.

Migration `016_free_plan.sql` seeds the `free` plan (five clips a month, 2 GB of
video storage, one render at a time) and gives it to users without a current
subscription. Sign-in does the same for new users and never replaces another
plan. No paid plan or price is seeded. The subscription endpoint reports
operator-configured active plans and usage; billing and plan purchases are not
implemented. Render jobs require an active subscription record, the monthly
highlight quota, available storage, and a positive concurrency limit. Other plans
must be created and assigned by an authorized operator through a controlled
administrative process; there is no public plan-assignment endpoint. Do not
represent these tables as a payment integration.

Video storage defaults to `backend/var/private/videos`, separate from the
frontend. `VIDEO_STORAGE_DIR` and `VIDEO_TEMP_DIR` may point to other private
directories. Files are addressed internally by random IDs, validated by size
and SHA-256, and never placed under static assets. The implementation is local
filesystem storage only; S3-compatible storage, lifecycle cleanup, and
multi-instance shared storage are not configured.

`adapters/csdm-capture.mjs` records clips with CS Demo Manager. It needs Windows
with a GPU, CS2, Steam running and logged in, and CS Demo Manager with its
FFmpeg installed. It refuses to start while CS2 is already running and never
resumes a paused CS Demo Manager queue that contains other videos. Set
`CSDM_EXECUTABLE` when CS Demo Manager is not in its default location. Run a
single render worker per machine (`VIDEO_WORKER_CONCURRENCY=1`).

Rendering remains blocked unless all of the following are provided by the
operator:

- `CS2_CAPTURE_ADAPTER`: absolute path to a vetted adapter: an executable or a
  `.mjs`/`.js`/`.cjs` script, which runs with the worker's Node.js.
- `CS2_CAPTURE_ADAPTER_VERSION`: explicit adapter version to record in video
  metadata.
- A compatible FFmpeg encoder at `FFMPEG_PATH` and FFprobe at `FFPROBE_PATH`.
- A real, validated downloaded demo and configured subscription/quotas.

The adapter contract is a single JSON object on stdin:

```json
{
  "protocol": "fragscope-cs2-capture-v1",
  "demoPath": "<private verified demo file>",
  "startTick": 1000,
  "endTick": 1800,
  "playerSteamId": "<17-digit SteamID64 to follow>",
  "outputPath": "<private temporary capture.mp4>"
}
```

On failure the adapter may print `{"code":"lower_snake_case"}` as its last stderr
line; it is stored as `capture_<code>`.

The adapter must render the requested in-game replay interval and exit with
code zero only after writing a real MP4 to `outputPath`. FRAGSCOPE invokes it
without a shell, with a bounded timeout, then re-encodes using FFmpeg and
validates MP4 format, H.264 video stream, dimensions, duration, and size with
FFprobe before publishing private metadata. The adapter is trusted executable
code and must be reviewed, isolated under a restricted OS account, and tested
with legally available real demos before production. An adapter that only
copies, synthesizes, or fabricates video is not acceptable. Missing tools,
invalid output, missing subscription, or unavailable boundaries never produce
a completed render/video record.

Run the workers from `backend` in separate terminals:

```powershell
npm.cmd run worker
npm.cmd run steam-worker
npm.cmd run parser-worker
npm.cmd run render-worker
npm.cmd run telegram-worker
```

The render worker uses PostgreSQL leases, bounded concurrency, capped
exponential retry, quota reservation/release, and crash recovery. It does not
run in the API process. No Redis is required.

## Deployment constraints

The frontend is a static Vite application and can be deployed to a static host
such as Vercel. The API requires a persistent Node.js service, PostgreSQL, and
private storage. Acquisition, parser, and render workers are long-running
processes and require separately managed persistent worker processes; do not
deploy these jobs as short-lived Vercel functions. Local filesystem storage is
not shared across replicas and is not durable under ephemeral serverless
deployment. Production needs a deliberate shared private object-storage adapter
and lifecycle policy; that adapter is not implemented here.

For production, set `NODE_ENV=production`, bind `HOST` to an address reachable
from the ingress (commonly `0.0.0.0` in a container), and use public HTTPS
origins for `FRONTEND_ORIGIN`, `STEAM_REALM`, and `STEAM_RETURN_URL`. The Steam
realm and callback must share an origin, and the callback path must be
`/api/auth/steam/callback`. Production rejects placeholder session secrets,
non-PostgreSQL database URLs, insecure/local public URLs, and unrestricted
`TRUST_PROXY=true`.

`TRUST_PROXY` may be `false` or a comma-separated list of trusted proxy IPs or
CIDRs, for example `10.0.0.0/8,192.0.2.10`. Never expose the backend directly
to untrusted clients while trusting forwarded headers. The API reports
liveness from `/health`; `/ready` and `/api/ready` perform a PostgreSQL check
and return HTTP 503 when the database is unavailable. Readiness queries time out
after three seconds, and new database connections are bounded by
`DATABASE_CONNECTION_TIMEOUT_MS`. Readiness failures log only allowlisted
database error names and codes.

To keep the existing host-only CSRF cookie readable by the frontend, route
`/api/*` through the same public origin as the static app. In a production Vite
build, leave `VITE_FRAGSCOPE_API_URL` unset to use relative same-origin API
paths. The development fallback remains `http://localhost:4000`. A separate
frontend/API subdomain requires a deliberate cookie and CSRF redesign; the
current frontend cannot read an API host-only CSRF cookie.

The API redacts request query strings and sensitive headers from request logs,
and does not serialize raw error messages/stacks. HTTPS deployments emit HSTS
and standard content-type, framing, referrer, and permissions headers. The
static host still needs an appropriate Content-Security-Policy and HTTPS
configuration. On SIGTERM/SIGINT, the API stops accepting requests, drains
in-flight requests and scheduled sync work, then closes PostgreSQL. Acquisition,
parser, and render workers stop claiming new jobs and drain their active job;
set the process supervisor's termination grace period long enough for the
configured job timeouts.

No real demo or MP4 has been processed in this environment. Parser-header
interpretation, actual match event extraction, game capture, FFmpeg execution,
and playback through a production host remain unverified.

Apply pending migrations and run the parser worker from `backend`:

**Production:** Run the migration command only after an approved release, a
verified backup, and migration preflight checks.

```powershell
npm.cmd run migrate
npm.cmd run parser-worker
```

Run the existing acquisition worker separately with `npm.cmd run worker`.
PostgreSQL coordinates both queues; no Redis service is required. Parser
concurrency shares `DEMO_WORKER_CONCURRENCY`, and parser timeouts are controlled
by `DEMO_PARSER_TIMEOUT_MS`.

Apply database changes, including highlight job tracking, with:

**Production:** Run this command only after an approved release, a verified
backup, and migration preflight checks.

```powershell
npm.cmd run migrate
```

Run this command as a controlled deployment migration job after taking a
database backup. The migration state of any production database must be checked
separately; this repository audit does not establish that migrations have run.

## Environment

Never commit `.env` or real credentials. Use `.env.example` as the configuration
reference. `SESSION_SECRET` configures the cookie plugin, but the current
refresh-token cookie is not signed. Session lookup hashes that token and checks
the unexpired, unrevoked database session. Changing `SESSION_SECRET` alone
therefore does not invalidate existing sessions; explicitly revoke the relevant
session rows to invalidate them. Keep `STEAM_API_KEY` in the backend environment
only; do not define it as a `VITE_` frontend variable.
