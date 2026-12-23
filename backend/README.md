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

```powershell
npm.cmd run migrate
```

Migration state is recorded in the `migrations` table. Apply migrations only once
for a database; rerunning the command skips migrations already recorded.
Migration and readiness failures log only allowlisted error names and codes;
unknown values are omitted.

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

### Steam

Regular web users and linked Telegram users start Steam authentication with:

```text
GET /api/auth/steam/start
```

The backend creates a short-lived server-side OpenID state, redirects to Steam,
verifies the OpenID callback, validates the Steam identity, and creates or
links the account. The callback URL must match `STEAM_RETURN_URL`.

## API

- `GET /health`
- `GET /api/health`
- `GET /api/auth/session`
- `POST /api/auth/telegram`
- `GET /api/auth/steam/start`
- `GET /api/auth/steam/callback`
- `POST /api/auth/refresh`
- `POST /api/auth/logout`
- `POST /api/accounts/faceit/connect`
- `DELETE /api/accounts/:provider`

All authenticated operations use an HTTP-only session cookie. Provider identities
are never created from arbitrary frontend Steam IDs.

## Environment

Never commit `.env` or real credentials. Use `.env.example` as the configuration
reference. Rotate `SESSION_SECRET` during deployment; changing it invalidates
existing sessions.
