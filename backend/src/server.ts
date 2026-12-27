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
import {
  sensitiveLogPaths,
  serializeErrorForLog,
  serializeRequestForLog,
} from "./logging.js";
import { startBackgroundTasks } from "./background/tasks.js";
import { registerAdminRoutes } from "./admin/adminRoutes.js";
import { ownerTelegramId } from "./admin/siteAdmin.js";
import { readSiteNotice } from "./admin/siteNotice.js";
import { readClipKey } from "./miniapp/clipKey.js";
import { registerMiniAppRoutes } from "./miniapp/miniAppRoutes.js";
import { telegramApiRequest } from "./highlights/telegramApi.js";
import { telegramSiteUrl } from "./highlights/telegramBot.js";
import { requestLimit, requestLimitKey } from "./requestLimits.js";
import { registerHealthRoutes } from "./health.js";
import { registerSecurityHeaders } from "./securityHeaders.js";
import {
  findOrCreateProviderUser,
  SignInRefused,
  linkProviderAccount,
} from "./db/identity.js";
import {
  clearSessionCookies,
  createSession,
  getSession,
  revokeSession,
} from "./auth/session.js";
import { validateTelegramInitData } from "./auth/telegram.js";
import { getMutationSecurityError } from "./auth/requestSecurity.js";
import { registerProviderAccountRoutes } from "./auth/providerRoutes.js";
import { registerSteamMatchCredentialRoutes } from "./auth/steamMatchCredentialRoutes.js";
import {
  buildSteamAuthorizationUrl,
  buildSteamReturnTo,
  verifySteamOpenId,
} from "./auth/steam.js";
import { SteamApi, SteamApiError } from "./providers/steam.js";
import {
  FaceitApi,
  isFaceitOwnershipVerified,
} from "./providers/faceit.js";
import {
  getDashboardStatistics,
  getUserProviderId,
  periodSchema,
  syncFaceitStatistics,
} from "./statistics/service.js";
import { getSteamCs2Statistics } from "./statistics/steam.js";
import { getUserHighlightJobs } from "./highlights/service.js";
import { getPublicDemoStatus } from "./highlights/demoAcquisitions.js";
import { parseAllowedDemoHosts } from "./highlights/demoUrl.js";
import { registerDemoUploadRoutes } from "./highlights/demoUploadRoutes.js";
import { registerDemoRoutes } from "./highlights/demoRoutes.js";
import { registerHighlightMomentRoutes } from "./highlights/momentRoutes.js";
import { registerSubscriptionRoutes } from "./highlights/subscriptionRoutes.js";
import type { FastifyReply, FastifyRequest } from "fastify";
import { inviteCookieName, recordInvite } from "./statistics/invites.js";
import { registerFriendRoutes } from "./statistics/friendRoutes.js";
import { registerHighlightVideoRoutes } from "./highlights/videoRoutes.js";
import { registerClipSharingRoutes } from "./highlights/clipSharingRoutes.js";
import { createUserMomentClip, createUserRoundClip } from "./highlights/roundClip.js";
import { registerHighlightRenderRoutes } from "./highlights/renderRoutes.js";
import { registerTelegramNotificationRoutes } from "./highlights/telegramNotificationRoutes.js";
import { registerTelegramLinkRoutes } from "./highlights/telegramLinkRoutes.js";

export const app = Fastify({
  trustProxy: config.TRUST_PROXY,
  logger: {
    level: config.LOG_LEVEL,
    redact: {
      paths: sensitiveLogPaths,
      censor: "[REDACTED]",
    },
    serializers: {
      req: serializeRequestForLog,
      err: serializeErrorForLog,
    },
  },
});
const steamStateCookieName = "nishon_steam_state";
const steamStateCookieOptions = {
  httpOnly: true,
  secure: config.COOKIE_SECURE === "true" || config.NODE_ENV === "production",
  // Steam returns through a cross-site top-level navigation, which Lax allows.
  sameSite: "lax",
  path: "/api/auth/steam",
} as const;
const faceitDemoAllowedHosts = parseAllowedDemoHosts(
  config.FACEIT_DEMO_ALLOWED_HOSTS,
);

await app.register(cookie, {
  secret: config.SESSION_SECRET,
});
await app.register(cors, {
  origin: config.FRONTEND_ORIGIN,
  credentials: true,
  methods: ["GET", "POST", "DELETE", "OPTIONS"],
});
await app.register(rateLimit, {
  max: requestLimit,
  keyGenerator: (request) => requestLimitKey(request),
  timeWindow: "1 minute",
});

registerSecurityHeaders(app, config.NODE_ENV === "production");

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
  const securityError = getMutationSecurityError({
    method: request.method,
    url: request.url,
    origin: request.headers.origin,
    csrfHeader: request.headers["x-nishon-csrf"],
    csrfCookie: request.cookies.nishon_csrf,
  }, config.FRONTEND_ORIGIN);
  if (securityError) return reply.code(403).send({ error: securityError });
});

registerHealthRoutes(app, pool);

registerAdminRoutes(app, {
  botToken: config.TELEGRAM_BOT_TOKEN,
  adminIds: config.TELEGRAM_ADMIN_IDS,
  site: {
    origin: config.FRONTEND_ORIGIN,
    owner: async (request) => {
      const session = await getSession(request);
      return session ? ownerTelegramId(session.userId) : "signed_out";
    },
  },
});

app.get("/api/notice", async () => {
  const { enabled, uz, ru, en } = await readSiteNotice();
  return { notice: enabled ? { uz, ru, en } : null };
});

registerMiniAppRoutes(app, {
  botToken: config.TELEGRAM_BOT_TOKEN,
  siteUrl: telegramSiteUrl(config),
  call: (method, payload, upload) => telegramApiRequest(
    config.TELEGRAM_BOT_TOKEN ?? "", method, payload, fetch,
    AbortSignal.timeout(upload ? 60_000 : 15_000), upload,
  ),
});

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
  const params = z.object({ faceitId: z.string().min(1).max(255) })
    .safeParse(request.params);
  if (!params.success) {
    return reply.code(400).send({ error: "Invalid FACEIT player ID" });
  }

  const session = await getSession(request);
  if (!session) return reply.code(401).send({ error: "Authentication required" });
  const linkedFaceitId = await getUserProviderId(session.userId, "faceit");
  if (!linkedFaceitId) {
    return reply.code(409).send({ error: "Verified FACEIT account required" });
  }
  if (params.data.faceitId !== linkedFaceitId) {
    return reply.code(403).send({ error: "FACEIT account does not belong to this user" });
  }
  if (!config.FACEIT_API_KEY) {
    return reply.code(503).send({ error: "FACEIT_API_KEY is not configured" });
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
  const params = z.object({
    matchId: z.string().min(1).max(255),
    faceitId: z.string().min(1).max(255),
  }).safeParse(request.params);
  if (!params.success) {
    return reply.code(400).send({ error: "Invalid FACEIT match parameters" });
  }

  const session = await getSession(request);
  if (!session) return reply.code(401).send({ error: "Authentication required" });
  const linkedFaceitId = await getUserProviderId(session.userId, "faceit");
  if (!linkedFaceitId) {
    return reply.code(409).send({ error: "Verified FACEIT account required" });
  }
  if (params.data.faceitId !== linkedFaceitId) {
    return reply.code(403).send({ error: "FACEIT account does not belong to this user" });
  }
  const ownedMatch = await pool.query(
    `SELECT 1
     FROM matches m
     JOIN match_players mp ON mp.match_id = m.id
     WHERE m.provider = 'faceit'
       AND m.provider_match_id = $1
       AND mp.provider = 'faceit'
       AND mp.provider_player_id = $2`,
    [params.data.matchId, linkedFaceitId],
  );
  if (!ownedMatch.rowCount) {
    return reply.code(404).send({ error: "FACEIT match not found" });
  }
  if (!config.FACEIT_API_KEY) {
    return reply.code(503).send({ error: "FACEIT_API_KEY is not configured" });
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

  const session = await getSession(request);
  if (!session) return reply.code(401).send({ error: "Authentication required" });
  const linkedFaceitId = await getUserProviderId(session.userId, "faceit");
  if (!linkedFaceitId) {
    return reply.code(409).send({ error: "Verified FACEIT account required" });
  }
  if (params.data.faceitId !== linkedFaceitId) {
    return reply.code(403).send({ error: "FACEIT account does not belong to this user" });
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
            pa.display_name, pa.avatar_url, pa.verified_at,
            pa.linkage_status
     FROM users u
     JOIN provider_accounts pa ON pa.user_id = u.id
     WHERE u.id = $1`,
    [session.userId],
  );

  return {
    authenticated: true,
    user: {
      id: session.userId,
      accounts: result.rows,
      admin: await ownerTelegramId(session.userId) !== null,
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
    try {
      userId = await findOrCreateProviderUser(
        "telegram",
        telegramUserId,
        telegramDisplayName,
        telegram.user.photo_url ?? null,
      );
      await keepInvite(request, reply, userId);
    } catch (error) {
      if (!(error instanceof SignInRefused)) throw error;
      return reply.code(403).send({ error: "Sign-in refused", code: error.message });
    }
  }

  await createSession(reply, userId, request);
  return reply.send({ authenticated: true, userId });
});

/** An invite never stands in the way of signing in. */
async function keepInvite(request: FastifyRequest, reply: FastifyReply, userId: string) {
  const code = request.cookies[inviteCookieName];
  if (!code) return;
  reply.clearCookie(inviteCookieName, { path: "/" });
  await recordInvite(userId, code).catch((error: unknown) => {
    request.log.error({ err: error, stage: "invite" }, "Invite was not recorded");
  });
}

app.get("/api/auth/steam/start", async (request, reply) => {
  const session = await getSession(request);
  const state = randomBytes(32).toString("hex");

  await pool.query(
    `INSERT INTO auth_states
      (state, user_id, return_origin, expires_at)
     VALUES ($1, $2, $3, NOW() + INTERVAL '10 minutes')`,
    [state, session?.userId ?? null, config.FRONTEND_ORIGIN],
  );

  reply.setCookie(steamStateCookieName, state, {
    ...steamStateCookieOptions,
    maxAge: 10 * 60,
  });
  reply.redirect(
    buildSteamAuthorizationUrl(
      config.STEAM_RETURN_URL,
      config.STEAM_REALM,
      state,
    ),
  );
});

app.get("/api/auth/steam/callback", async (request, reply) => {
  const callbackUrl = new URL(request.url, config.STEAM_REALM);
  const stateValues = callbackUrl.searchParams.getAll("state");
  const state = stateValues.length === 1 ? stateValues[0] : null;
  if (!state) {
    request.log.warn({ stage: "state_missing_or_duplicated" }, "Steam callback rejected");
    return reply.code(400).send({ error: "Missing or invalid state" });
  }
  // The login must finish in the browser that started it. Otherwise a shared
  // login link could attach a victim's Steam identity to the sender's account.
  if (request.cookies[steamStateCookieName] !== state) {
    request.log.warn({ stage: "state_browser_mismatch" }, "Steam callback rejected");
    return reply.code(400).send({ error: "Invalid or expired state" });
  }
  reply.clearCookie(steamStateCookieName, steamStateCookieOptions);

  const authState = await pool.query(
    `SELECT id, user_id, return_origin
     FROM auth_states
     WHERE state = $1
       AND expires_at > NOW()
       AND consumed_at IS NULL`,
    [state],
  );
  if (!authState.rowCount) {
    request.log.warn({ stage: "state_invalid_expired_or_consumed" }, "Steam callback rejected");
    return reply.code(400).send({ error: "Invalid or expired state" });
  }

  if (authState.rows[0].return_origin !== config.FRONTEND_ORIGIN) {
    request.log.warn({ stage: "state_return_origin_mismatch" }, "Steam callback rejected");
    return reply.code(400).send({ error: "Invalid or expired state" });
  }

  const consumed = await pool.query(
    `UPDATE auth_states
     SET consumed_at = NOW()
     WHERE id = $1 AND consumed_at IS NULL AND expires_at > NOW()
     RETURNING id`,
    [authState.rows[0].id],
  );
  if (!consumed.rowCount) {
    request.log.warn({ stage: "state_already_consumed_or_expired" }, "Steam callback rejected");
    return reply.code(400).send({ error: "State has already been used" });
  }

  const assertion = new URLSearchParams();
  for (const [key, value] of callbackUrl.searchParams) {
    if (key.startsWith("openid.")) assertion.append(key, value);
  }

  const verification = await verifySteamOpenId(
    assertion,
    buildSteamReturnTo(config.STEAM_RETURN_URL, state),
    config.STEAM_REALM,
  );
  if (!verification.steamId) {
    request.log.warn(
      { stage: verification.failureStage },
      "Steam OpenID assertion rejected",
    );
    return reply.code(401).send({ error: "Steam authentication failed" });
  }
  const steamId = verification.steamId;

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
    } catch {
      request.log.warn(
        { stage: "steam_profile_lookup_unavailable" },
        "Steam profile lookup unavailable",
      );
    }
  }

  const targetUserId = authState.rows[0].user_id as string | null;
  let userId: string;

  request.log.info({ stage: "openid_verified" }, "Steam callback validation passed");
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
    try {
      userId = await findOrCreateProviderUser(
        "steam",
        steamId,
        profile?.personaName ?? null,
        profile?.avatarUrl ?? null,
      );
      await keepInvite(request, reply, userId);
    } catch (error) {
      if (!(error instanceof SignInRefused)) throw error;
      // The site explains it in the person's language.
      return reply.redirect(`${config.FRONTEND_ORIGIN}/?signin=${error.reason}#dashboard`);
    }
  }

  await pool.query(
    "UPDATE auth_states SET consumed_at = NOW() WHERE id = $1",
    [authState.rows[0].id],
  );
  try {
    await createSession(reply, userId, request);
  } catch (error) {
    request.log.error({ stage: "session_creation_failed" }, "Steam callback could not create a session");
    throw error;
  }

  request.log.info({ stage: "session_created" }, "Steam authentication completed");
  reply.redirect(`${config.FRONTEND_ORIGIN.replace(/\/$/, "")}/#dashboard`);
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
  const steamAccount = await pool.query(
    `SELECT provider_user_id
     FROM provider_accounts
     WHERE user_id = $1 AND provider = 'steam'`,
    [session.userId],
  );
  const linkedSteamId = steamAccount.rowCount
    ? String(steamAccount.rows[0].provider_user_id)
    : null;

  if (!linkedSteamId) {
    return reply.code(409).send({
      error: "Link your Steam account before linking FACEIT",
      code: "STEAM_ACCOUNT_REQUIRED",
    });
  }

  if (!isFaceitOwnershipVerified(profile, linkedSteamId)) {
    return reply.code(409).send({
      error: "FACEIT ownership could not be verified from the linked Steam account",
      code: "FACEIT_OWNERSHIP_NOT_VERIFIED",
    });
  }

  const linkageStatus = "verified";
  const verifiedAt = new Date().toISOString();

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

  return reply.send({
    linked: true,
    linkageStatus,
    faceitId: profile.faceitId,
  });
});

registerProviderAccountRoutes(app, {
  getUserId: async (request) => (await getSession(request))?.userId ?? null,
  endSession: clearSessionCookies,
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

app.get("/api/player/steam/statistics", async (request, reply) => {
  const session = await getSession(request);
  if (!session) {
    return reply.code(401).send({ error: "Authentication required" });
  }

  try {
    return reply.send(
      await getSteamCs2Statistics(session.userId),
    );
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "STEAM_API_KEY is not configured"
    ) {
      return reply.code(503).send({
        error: "STEAM_API_KEY is not configured",
        code: "STEAM_API_KEY_NOT_CONFIGURED",
      });
    }
    if (error instanceof SteamApiError && error.status === 429) {
      return reply.code(503).send({
        error: "Steam API rate limit reached",
        code: "STEAM_RATE_LIMITED",
      });
    }
    request.log.warn(
      { stage: "steam_cs2_statistics_unavailable" },
      "Steam CS2 statistics request failed",
    );
    return reply.code(502).send({
      error: "Steam CS2 statistics are unavailable",
      code: "STEAM_STATISTICS_UNAVAILABLE",
    });
  }
});

app.get("/api/player/matches", async (request, reply) => {
  const session = await getSession(request);
  if (!session) return reply.code(401).send({ error: "Authentication required" });

  const account = await pool.query(
    `SELECT provider_user_id
     FROM provider_accounts
     WHERE user_id = $1
       AND provider = 'faceit'
       AND linkage_status = 'verified'`,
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
    `SELECT m.provider_match_id, COALESCE(mp.map, m.map) AS map,
            m.status, m.started_at, m.finished_at, mp.result, m.score,
            m.demo_status,
            m.demo_urls AS internal_demo_urls,
            acquisition.status AS demo_acquisition_status,
            mp.kills, mp.deaths, mp.assists, mp.headshots,
            mp.headshot_percentage, mp.kd_ratio, mp.won
     FROM matches m
     JOIN match_players mp ON mp.match_id = m.id
     LEFT JOIN faceit_demo_acquisitions acquisition
       ON acquisition.match_id = m.id
      AND acquisition.user_id = $3
     WHERE mp.provider = 'faceit' AND mp.provider_player_id = $1
     ORDER BY m.finished_at DESC NULLS LAST
     LIMIT $2`,
    [account.rows[0].provider_user_id, limit, session.userId],
  );
  const matches = result.rows.map((row) => {
    const {
      internal_demo_urls: demoUrls,
      demo_acquisition_status: acquisitionStatus,
      ...match
    } = row;
    return {
      ...match,
      demo_acquisition_status: getPublicDemoStatus(
        acquisitionStatus ?? null,
        demoUrls,
        faceitDemoAllowedHosts,
      ),
    };
  });
  return reply.send({ matches });
});

registerDemoRoutes(app, {
  getUserId: async (request) => (await getSession(request))?.userId ?? null,
  allowedHosts: faceitDemoAllowedHosts,
  maxAttempts: config.DEMO_JOB_MAX_ATTEMPTS,
});

app.get("/api/player/highlights/jobs", async (request, reply) => {
  const session = await getSession(request);
  if (!session) {
    return reply.code(401).send({ error: "Authentication required" });
  }

  return reply.send({
    jobs: await getUserHighlightJobs(session.userId),
  });
});

registerDemoUploadRoutes(app, {
  getUserId: async (request) => (await getSession(request))?.userId ?? null,
});

registerHighlightMomentRoutes(app, {
  getUserId: async (request) => (await getSession(request))?.userId ?? null,
});

registerSubscriptionRoutes(app, {
  getUserId: async (request) => (await getSession(request))?.userId ?? null,
});

registerFriendRoutes(app, {
  getUserId: async (request) => (await getSession(request))?.userId ?? null,
});

registerClipSharingRoutes(app, {
  origin: config.FRONTEND_ORIGIN,
  getUserId: async (request) => (await getSession(request))?.userId ?? null,
});

registerHighlightVideoRoutes(app, {
  getUserId: async (request) =>
    // The mini app has no session; its clip addresses carry a signed key,
    // which only opens a clip and never changes anything.
    (request.method === "GET" || request.method === "HEAD"
      ? readClipKey(
          (request.query as { key?: unknown }).key,
          (request.params as { videoId?: unknown }).videoId,
        )
      : null) ?? (await getSession(request))?.userId ?? null,
});

registerHighlightRenderRoutes(app, {
  getUserId: async (request) => (await getSession(request))?.userId ?? null,
  create: createUserMomentClip,
  createRound: createUserRoundClip,
});

registerTelegramNotificationRoutes(app, {
  getUserId: async (request) => (await getSession(request))?.userId ?? null,
});

registerTelegramLinkRoutes(app, {
  getUserId: async (request) => (await getSession(request))?.userId ?? null,
});

registerSteamMatchCredentialRoutes(app, {
  getUserId: async (request) => (await getSession(request))?.userId ?? null,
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

const backgroundTasks = new AbortController();
let backgroundTasksDone: Promise<void> = Promise.resolve();
if (isMainModule) {
  await app.listen({ host: config.HOST, port: config.PORT });
  backgroundTasksDone = startBackgroundTasks(backgroundTasks.signal, app.log);
}

const scheduledSyncRuns = new Set<Promise<void>>();
let synchronizationInterval: NodeJS.Timeout | null = null;
let shutdownPromise: Promise<void> | null = null;

async function synchronizeDueUsers(): Promise<void> {
  const dueUsers = await pool.query(
    `SELECT pa.user_id
     FROM provider_accounts pa
     LEFT JOIN provider_sync_state pss
       ON pss.user_id = pa.user_id AND pss.provider = 'faceit'
     WHERE pa.provider = 'faceit'
       AND pa.linkage_status = 'verified'
       AND (pss.next_sync_at IS NULL OR pss.next_sync_at <= NOW())
     LIMIT 50`,
  );

  for (const row of dueUsers.rows) {
    try {
      await syncFaceitStatistics(String(row.user_id), "30d");
    } catch (error) {
      app.log.warn(
        { err: error, userId: row.user_id },
        "scheduled synchronization failed",
      );
    }
  }
}

function scheduleFaceitSynchronization(): void {
  if (scheduledSyncRuns.size > 0) return;
  const run = synchronizeDueUsers().catch((error: unknown) => {
    app.log.warn(
      { err: error },
      "scheduled synchronization scan failed",
    );
  });
  scheduledSyncRuns.add(run);
  void run.finally(() => scheduledSyncRuns.delete(run));
}

async function shutdown(signal: NodeJS.Signals): Promise<void> {
  if (shutdownPromise) return shutdownPromise;
  shutdownPromise = (async () => {
    if (synchronizationInterval) clearInterval(synchronizationInterval);
    app.log.info({ signal }, "server shutdown started");
    backgroundTasks.abort();
    try {
      await Promise.all([
        app.close(),
        backgroundTasksDone,
        ...scheduledSyncRuns,
      ]);
    } finally {
      await pool.end();
    }
    app.log.info({ signal }, "server shutdown completed");
  })();
  return shutdownPromise;
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  if (isMainModule) {
    process.once(signal, () => {
      void shutdown(signal).catch((error: unknown) => {
        app.log.error({ err: error, signal }, "server shutdown failed");
        process.exitCode = 1;
      });
    });
  }
}

if (isMainModule && config.FACEIT_API_KEY) {
  synchronizationInterval = setInterval(() => {
    scheduleFaceitSynchronization();
  }, 15 * 60 * 1000);
  synchronizationInterval.unref();
}
