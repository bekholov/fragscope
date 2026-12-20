import Fastify from "fastify";
import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { config } from "./config.js";
import { pool } from "./db/pool.js";
import { registerHealthRoutes } from "./health.js";
import {
  findOrCreateProviderUser,
  linkProviderAccount,
} from "./db/identity.js";
import {
  createSession,
  getSession,
  revokeSession,
} from "./auth/session.js";
import { validateTelegramInitData } from "./auth/telegram.js";
import { verifySteamOpenId } from "./auth/steam.js";
import { SteamApi } from "./providers/steam.js";
import { FaceitApi } from "./providers/faceit.js";
import {
  getDashboardStatistics,
  periodSchema,
  syncFaceitStatistics,
} from "./statistics/service.js";

export const app = Fastify({
  trustProxy: config.TRUST_PROXY === "true",
  logger: {
    level: config.LOG_LEVEL,
  },
});

await app.register(cookie, {
  secret: config.SESSION_SECRET,
});
await app.register(cors, {
  origin: config.FRONTEND_ORIGIN,
  credentials: true,
  methods: ["GET", "POST", "DELETE", "OPTIONS"],
});
await app.register(rateLimit, {
  max: 100,
  timeWindow: "1 minute",
});

app.setErrorHandler((error, request, reply) => {
  request.log.error({ err: error }, "request failed");
  const errorWithStatus = error as { statusCode?: unknown };
  const statusCode =
    typeof errorWithStatus.statusCode === "number"
      ? errorWithStatus.statusCode
      : 500;
  const message =
    error instanceof Error
      ? error.message
      : "Request failed";
  reply.status(statusCode).send({
    error:
      statusCode < 500
        ? message
        : "Internal server error",
  });
});

app.addHook("preHandler", async (request, reply) => {
  if (!["POST", "DELETE", "PUT", "PATCH"].includes(request.method)) return;
  const origin = request.headers.origin;
  if (origin && origin !== config.FRONTEND_ORIGIN) {
    return reply.code(403).send({ error: "Invalid request origin" });
  }
  if (request.url === "/api/auth/telegram") return;
  const csrfHeader = request.headers["x-fragscope-csrf"];
  const csrfCookie = request.cookies.fragscope_csrf;
  if (
    typeof csrfHeader !== "string" ||
    !csrfCookie ||
    csrfHeader !== csrfCookie
  ) {
    return reply.code(403).send({ error: "Invalid CSRF token" });
  }
});

registerHealthRoutes(app, pool);

app.get("/api/faceit/profile/:nickname", async (request, reply) => {
  if (!config.FACEIT_API_KEY) {
    return reply.code(503).send({ error: "FACEIT_API_KEY is not configured" });
  }

  const params = z.object({ nickname: z.string().min(1).max(255) })
    .safeParse(request.params);
  if (!params.success) {
    return reply.code(400).send({ error: "Invalid FACEIT nickname" });
  }

  try {
    const profile = await new FaceitApi(config.FACEIT_API_KEY)
      .getPlayerByNickname(params.data.nickname);
    return reply.send({
      ...profile,
      linkageStatus: "unverified",
      source: "faceit",
    });
  } catch (error) {
    request.log.warn({ err: error }, "FACEIT public profile lookup failed");
    return reply.code(502).send({ error: "FACEIT profile lookup failed" });
  }
});

app.get("/api/faceit/profile/id/:faceitId", async (request, reply) => {
  if (!config.FACEIT_API_KEY) {
    return reply.code(503).send({ error: "FACEIT_API_KEY is not configured" });
  }

  const params = z.object({ faceitId: z.string().min(1).max(255) })
    .safeParse(request.params);
  if (!params.success) {
    return reply.code(400).send({ error: "Invalid FACEIT player ID" });
  }

  try {
    const profile = await new FaceitApi(config.FACEIT_API_KEY)
      .getPlayerProfile(params.data.faceitId);
    return reply.send({
      ...profile,
      linkageStatus: "unverified",
      source: "faceit",
    });
  } catch (error) {
    request.log.warn({ err: error }, "FACEIT public profile lookup failed");
    return reply.code(502).send({ error: "FACEIT profile lookup failed" });
  }
});

app.get("/api/faceit/matches/:faceitId", async (request, reply) => {
  if (!config.FACEIT_API_KEY) {
    return reply.code(503).send({ error: "FACEIT_API_KEY is not configured" });
  }

  const params = z.object({ faceitId: z.string().min(1).max(255) })
    .safeParse(request.params);
  if (!params.success) {
    return reply.code(400).send({ error: "Invalid FACEIT player ID" });
  }

  const query = z.object({
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }).safeParse(request.query);
  if (!query.success) {
    return reply.code(400).send({ error: "Invalid match limit" });
  }

  try {
    const matches = await new FaceitApi(config.FACEIT_API_KEY)
      .getMatchHistory(params.data.faceitId, query.data.limit);
    return reply.send({ matches, source: "faceit" });
  } catch (error) {
    request.log.warn({ err: error }, "FACEIT public match lookup failed");
    return reply.code(502).send({ error: "FACEIT match lookup failed" });
  }
});

app.get("/api/faceit/match/:matchId/:faceitId", async (request, reply) => {
  if (!config.FACEIT_API_KEY) {
    return reply.code(503).send({ error: "FACEIT_API_KEY is not configured" });
  }

  const params = z.object({
    matchId: z.string().min(1).max(255),
    faceitId: z.string().min(1).max(255),
  }).safeParse(request.params);
  if (!params.success) {
    return reply.code(400).send({ error: "Invalid FACEIT match parameters" });
  }

  try {
    const stats = await new FaceitApi(config.FACEIT_API_KEY)
      .getMatchStats(params.data.matchId, params.data.faceitId);
    return reply.send({ match: stats, source: "faceit" });
  } catch (error) {
    request.log.warn({ err: error }, "FACEIT match detail lookup failed");
    return reply.code(502).send({ error: "FACEIT match detail lookup failed" });
  }
});

app.get("/api/faceit/maps/:faceitId", async (request, reply) => {
  const params = z.object({ faceitId: z.string().min(1).max(255) })
    .safeParse(request.params);
  if (!params.success) {
    return reply.code(400).send({ error: "Invalid FACEIT player ID" });
  }

  const result = await pool.query(
    `SELECT period, map, matches, wins, losses, win_rate,
            kd_ratio, headshot_percentage, calculated_at
     FROM map_statistics
     WHERE provider = 'faceit'
       AND provider_player_id = $1
     ORDER BY matches DESC, map ASC`,
    [params.data.faceitId],
  );
  return reply.send({ maps: result.rows, source: "faceit" });
});

app.get("/api/auth/session", async (request, reply) => {
  const session = await getSession(request);
  if (!session) {
    return reply.code(401).send({ authenticated: false });
  }

  const result = await pool.query(
    `SELECT u.id, pa.provider, pa.provider_user_id,
            pa.display_name, pa.avatar_url
     FROM users u
     LEFT JOIN provider_accounts pa ON pa.user_id = u.id
     WHERE u.id = $1`,
    [session.userId],
  );

  return {
    authenticated: true,
    user: {
      id: session.userId,
      accounts: result.rows,
    },
  };
});

app.post("/api/auth/telegram", async (request, reply) => {
  const bodySchema = z.object({ initData: z.string().min(1) });
  const parsed = bodySchema.safeParse(request.body);
  if (!parsed.success) {
    return reply.code(400).send({
      error: "Invalid Telegram authentication payload",
    });
  }
  if (!config.TELEGRAM_BOT_TOKEN) {
    return reply.code(503).send({
      error: "Telegram authentication is not configured",
    });
  }

  const telegram = validateTelegramInitData(
    parsed.data.initData,
    config.TELEGRAM_BOT_TOKEN,
  );
  if (!telegram) {
    return reply.code(401).send({
      error: "Telegram authentication failed",
    });
  }

  const telegramUserId = String(telegram.user.id);
  const telegramDisplayName =
    (
      telegram.user.username ??
      [telegram.user.first_name, telegram.user.last_name]
        .filter(Boolean)
        .join(" ")
    ) || null;
  const existingSession = await getSession(request);
  let userId: string;

  if (existingSession) {
    const result = await linkProviderAccount(
      existingSession.userId,
      "telegram",
      telegramUserId,
      telegramDisplayName,
      telegram.user.photo_url ?? null,
    );
    if (!result.ok) {
      return reply.code(409).send({
        error: "Telegram identity belongs to another account",
      });
    }
    userId = existingSession.userId;
  } else {
    userId = await findOrCreateProviderUser(
      "telegram",
      telegramUserId,
      telegramDisplayName,
      telegram.user.photo_url ?? null,
    );
  }

  await createSession(reply, userId, request);
  return reply.send({ authenticated: true, userId });
});

app.get("/api/auth/steam/start", async (request, reply) => {
  const session = await getSession(request);
  const state = randomBytes(32).toString("hex");

  await pool.query(
    `INSERT INTO auth_states
      (state, user_id, return_origin, expires_at)
     VALUES ($1, $2, $3, NOW() + INTERVAL '10 minutes')`,
    [state, session?.userId ?? null, config.FRONTEND_ORIGIN],
  );

  const params = new URLSearchParams({
    "openid.ns": "http://specs.openid.net/auth/2.0",
    "openid.mode": "checkid_setup",
    "openid.return_to": `${config.STEAM_RETURN_URL}?state=${encodeURIComponent(state)}`,
    "openid.realm": config.STEAM_REALM,
  });

  reply.redirect(
    `https://steamcommunity.com/openid/login?${params.toString()}`,
  );
});

app.get("/api/auth/steam/callback", async (request, reply) => {
  const query = request.query as Record<string, string>;
  const state = query.state;
  if (!state) return reply.code(400).send({ error: "Missing state" });

  const authState = await pool.query(
    `SELECT id, user_id
     FROM auth_states
     WHERE state = $1
       AND expires_at > NOW()
       AND consumed_at IS NULL`,
    [state],
  );
  if (!authState.rowCount) {
    return reply.code(400).send({ error: "Invalid or expired state" });
  }

  const consumed = await pool.query(
    `UPDATE auth_states
     SET consumed_at = NOW()
     WHERE id = $1 AND consumed_at IS NULL
     RETURNING id`,
    [authState.rows[0].id],
  );
  if (!consumed.rowCount) {
    return reply.code(400).send({ error: "State has already been used" });
  }

  const callbackParams = new URLSearchParams(query);
  callbackParams.set("openid.return_to",
    `${config.STEAM_RETURN_URL}?state=${encodeURIComponent(state)}`);

  const steamId = await verifySteamOpenId(
    callbackParams,
    config.STEAM_REALM,
  );
  if (!steamId) {
    return reply.code(401).send({ error: "Steam authentication failed" });
  }

  let profile = null;
  if (config.STEAM_API_KEY) {
    try {
      profile = await new SteamApi(config.STEAM_API_KEY)
        .getPlayerProfile(steamId);
      await pool.query(
        `INSERT INTO steam_profiles
          (steam_id, persona_name, avatar_url, profile_url, raw_profile, fetched_at)
         VALUES ($1, $2, $3, $4, $5, NOW())
         ON CONFLICT (steam_id) DO UPDATE SET
           persona_name = EXCLUDED.persona_name,
           avatar_url = EXCLUDED.avatar_url,
           profile_url = EXCLUDED.profile_url,
           raw_profile = EXCLUDED.raw_profile,
           fetched_at = NOW()`,
        [
          profile.steamId,
          profile.personaName,
          profile.avatarUrl,
          profile.profileUrl,
          JSON.stringify(profile.raw),
        ],
      );
    } catch (error) {
      request.log.warn({ err: error }, "Steam profile lookup unavailable");
    }
  }

  const targetUserId = authState.rows[0].user_id as string | null;
  let userId: string;

  if (targetUserId) {
    const result = await linkProviderAccount(
      targetUserId,
      "steam",
      steamId,
      profile?.personaName ?? null,
      profile?.avatarUrl ?? null,
    );
    if (!result.ok) {
      await pool.query(
        "UPDATE auth_states SET consumed_at = NOW() WHERE id = $1",
        [authState.rows[0].id],
      );
      return reply.code(409).send({ error: "Steam identity belongs to another account" });
    }
    userId = targetUserId;
  } else {
    userId = await findOrCreateProviderUser(
      "steam",
      steamId,
      profile?.personaName ?? null,
      profile?.avatarUrl ?? null,
    );
  }

  await pool.query(
    "UPDATE auth_states SET consumed_at = NOW() WHERE id = $1",
    [authState.rows[0].id],
  );
  await createSession(reply, userId, request);

  reply.redirect(config.FRONTEND_ORIGIN);
});

app.post("/api/accounts/faceit/connect", async (request, reply) => {
  const session = await getSession(request);
  if (!session) return reply.code(401).send({ error: "Authentication required" });

  const bodySchema = z.object({ nickname: z.string().min(1).max(255) });
  const parsed = bodySchema.safeParse(request.body);
  if (!parsed.success) {
    return reply.code(400).send({ error: "Invalid FACEIT nickname" });
  }
  if (!config.FACEIT_API_KEY) {
    return reply.code(503).send({ error: "FACEIT_API_KEY is not configured" });
  }

  const faceit = new FaceitApi(config.FACEIT_API_KEY);
  const profile = await faceit.getPlayerByNickname(parsed.data.nickname);

  let linkageStatus = "unverified";
  let verifiedAt: string | null = null;
  if (profile.steamId) {
    const steamAccount = await pool.query(
      `SELECT provider_user_id
       FROM provider_accounts
       WHERE user_id = $1 AND provider = 'steam'
         AND provider_user_id = $2`,
      [session.userId, profile.steamId],
    );
    if (steamAccount.rowCount) {
      linkageStatus = "verified";
      verifiedAt = new Date().toISOString();
    }
  }

  await pool.query(
    `INSERT INTO provider_accounts
      (user_id, provider, provider_user_id, display_name, avatar_url,
       verified_at, metadata, linkage_status)
     VALUES ($1, 'faceit', $2, $3, $4, $5, $6, $7)
     ON CONFLICT (user_id, provider) DO UPDATE SET
       provider_user_id = EXCLUDED.provider_user_id,
       display_name = EXCLUDED.display_name,
       avatar_url = EXCLUDED.avatar_url,
       verified_at = EXCLUDED.verified_at,
       metadata = EXCLUDED.metadata,
       linkage_status = EXCLUDED.linkage_status,
       updated_at = NOW()`,
    [
      session.userId,
      profile.faceitId,
      profile.nickname,
      profile.avatarUrl ?? null,
      verifiedAt,
      JSON.stringify({
        ownership: linkageStatus,
        nickname: profile.nickname,
        steamId: profile.steamId ?? null,
      }),
      linkageStatus,
    ],
  );

  await pool.query(
    `INSERT INTO faceit_profiles
      (faceit_id, nickname, faceit_level, faceit_elo, region, country, raw_profile, fetched_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
     ON CONFLICT (faceit_id) DO UPDATE SET
       nickname = EXCLUDED.nickname,
       faceit_level = EXCLUDED.faceit_level,
       faceit_elo = EXCLUDED.faceit_elo,
       region = EXCLUDED.region,
       country = EXCLUDED.country,
       raw_profile = EXCLUDED.raw_profile,
       fetched_at = NOW()`,
    [
      profile.faceitId,
      profile.nickname,
      profile.faceitLevel,
      profile.faceitElo,
      profile.region,
      profile.country,
      JSON.stringify(profile.raw),
    ],
  );

  return reply.send({ linked: true, faceitId: profile.faceitId });
});

app.delete("/api/accounts/:provider", async (request, reply) => {
  const session = await getSession(request);
  if (!session) return reply.code(401).send({ error: "Authentication required" });

  const paramsSchema = z.object({
    provider: z.enum(["telegram", "steam", "faceit"]),
  });
  const parsed = paramsSchema.safeParse(request.params);
  if (!parsed.success) {
    return reply.code(400).send({ error: "Invalid provider" });
  }

  const remaining = await pool.query(
    `SELECT COUNT(*)::int AS count
     FROM provider_accounts
     WHERE user_id = $1`,
    [session.userId],
  );
  if (remaining.rows[0].count <= 1) {
    return reply.code(409).send({
      error: "Cannot unlink the final authentication provider",
    });
  }

  const deleted = await pool.query(
    `DELETE FROM provider_accounts
     WHERE user_id = $1 AND provider = $2`,
    [session.userId, parsed.data.provider],
  );
  if (!deleted.rowCount) {
    return reply.code(404).send({ error: "Provider account is not linked" });
  }

  return reply.send({ unlinked: true });
});

app.post("/api/auth/logout", async (request, reply) => {
  await revokeSession(reply, request);
  return reply.send({ authenticated: false });
});

app.post("/api/auth/refresh", async (request, reply) => {
  const session = await getSession(request);
  if (!session) {
    return reply.code(401).send({ error: "Session is missing or expired" });
  }

  await pool.query(
    "UPDATE sessions SET revoked_at = NOW() WHERE id = $1",
    [session.sessionId],
  );
  await createSession(reply, session.userId, request);
  return reply.send({ authenticated: true });
});

app.get("/api/player/dashboard", async (request, reply) => {
  const session = await getSession(request);
  if (!session) return reply.code(401).send({ error: "Authentication required" });

  const period = periodSchema.safeParse(
    (request.query as Record<string, string>).period ?? "30d",
  );
  if (!period.success) {
    return reply.code(400).send({ error: "Invalid statistics period" });
  }

  const dashboard = await getDashboardStatistics(
    session.userId,
    period.data,
  );
  return reply.send(dashboard);
});

app.get("/api/player/matches", async (request, reply) => {
  const session = await getSession(request);
  if (!session) return reply.code(401).send({ error: "Authentication required" });

  const account = await pool.query(
    `SELECT provider_user_id
     FROM provider_accounts
     WHERE user_id = $1 AND provider = 'faceit'`,
    [session.userId],
  );
  if (!account.rowCount) {
    return reply.send({ matches: [], stale: true });
  }

  const limit = Math.min(
    Number((request.query as Record<string, string>).limit ?? 20) || 20,
    100,
  );
  const result = await pool.query(
    `SELECT m.provider_match_id, m.map, m.status, m.started_at,
            m.finished_at, m.result, m.score,
            mp.kills, mp.deaths, mp.assists, mp.headshots,
            mp.headshot_percentage, mp.kd_ratio
     FROM matches m
     JOIN match_players mp ON mp.match_id = m.id
     WHERE mp.provider = 'faceit' AND mp.provider_player_id = $1
     ORDER BY m.finished_at DESC NULLS LAST
     LIMIT $2`,
    [account.rows[0].provider_user_id, limit],
  );
  return reply.send({ matches: result.rows });
});

app.post("/api/player/sync", async (request, reply) => {
  const session = await getSession(request);
  if (!session) return reply.code(401).send({ error: "Authentication required" });

  const period = periodSchema.safeParse(
    (request.body as { period?: string } | undefined)?.period ?? "30d",
  );
  if (!period.success) {
    return reply.code(400).send({ error: "Invalid statistics period" });
  }

  try {
    const result = await syncFaceitStatistics(session.userId, period.data);
    return reply.send({
      ...result,
      stale: false,
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("not configured")) {
      return reply.code(503).send({ error: error.message });
    }
    request.log.error({ err: error }, "player synchronization failed");
    return reply.code(502).send({ error: "Provider synchronization failed" });
  }
});

const isMainModule = process.argv[1] !== undefined &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url;

if (isMainModule) {
  await app.listen({ host: config.HOST, port: config.PORT });
}

if (isMainModule && config.FACEIT_API_KEY) {
  const synchronizationInterval = setInterval(async () => {
    const dueUsers = await pool.query(
      `SELECT pa.user_id
       FROM provider_accounts pa
       LEFT JOIN provider_sync_state pss
         ON pss.user_id = pa.user_id AND pss.provider = 'faceit'
       WHERE pa.provider = 'faceit'
         AND (pss.next_sync_at IS NULL OR pss.next_sync_at <= NOW())
       LIMIT 50`,
    );

    for (const row of dueUsers.rows) {
      try {
        await syncFaceitStatistics(String(row.user_id), "30d");
      } catch (error) {
        app.log.warn({ err: error, userId: row.user_id }, "scheduled synchronization failed");
      }
    }
  }, 15 * 60 * 1000);
  synchronizationInterval.unref();
}
