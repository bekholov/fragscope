import { createHash, randomBytes } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import { config } from "../config.js";
import { planned, pool } from "../db/pool.js";

export type SessionUser = {
  sessionId: string;
  userId: string;
};

export function hashRefreshToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(
  reply: FastifyReply,
  userId: string,
  request: FastifyRequest,
) {
  const refreshToken = randomBytes(48).toString("base64url");
  const csrfToken = randomBytes(32).toString("base64url");
  const refreshTokenHash = hashRefreshToken(refreshToken);
  const expiresAt = new Date(
    Date.now() + config.SESSION_TTL_SECONDS * 1000,
  );

  const result = await pool.query(
    `INSERT INTO sessions
      (user_id, refresh_token_hash, user_agent, ip_hash, expires_at)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [
      userId,
      refreshTokenHash,
      request.headers["user-agent"] ?? null,
      createHash("sha256")
        .update(request.ip)
        .digest("hex"),
      expiresAt,
    ],
  );

  reply.setCookie(config.SESSION_COOKIE_NAME, refreshToken, {
    httpOnly: true,
    secure:
      config.COOKIE_SECURE === "true" ||
      config.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
  reply.setCookie("fragscope_csrf", csrfToken, {
    httpOnly: false,
    secure:
      config.COOKIE_SECURE === "true" ||
      config.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });

  return { sessionId: result.rows[0].id as string, expiresAt };
}

const requestSessions = new WeakMap<FastifyRequest, Promise<SessionUser | null>>();

// The request limit and the route both ask who this is; one lookup serves both.
export function getSession(request: FastifyRequest): Promise<SessionUser | null> {
  let session = requestSessions.get(request);
  if (!session) {
    session = findSession(request);
    requestSessions.set(request, session);
  }
  return session;
}

async function findSession(request: FastifyRequest): Promise<SessionUser | null> {
  const token = request.cookies[config.SESSION_COOKIE_NAME];
  if (!token) return null;

  const refreshTokenHash = hashRefreshToken(token);
  const result = await planned.query(
    `SELECT session.id, session.user_id
     FROM sessions session
     JOIN users ON users.id = session.user_id AND users.blocked_at IS NULL
     WHERE session.refresh_token_hash = $1
       AND session.expires_at > NOW()
       AND session.revoked_at IS NULL`,
    [refreshTokenHash],
  );
  if (!result.rowCount) return null;

  return {
    sessionId: result.rows[0].id as string,
    userId: result.rows[0].user_id as string,
  };
}

export async function revokeSession(
  reply: FastifyReply,
  request: FastifyRequest,
) {
  const session = await getSession(request);
  if (session) {
    await pool.query(
      "UPDATE sessions SET revoked_at = NOW() WHERE id = $1",
      [session.sessionId],
    );
  }

  clearSessionCookies(reply);
}

export function clearSessionCookies(reply: FastifyReply): void {
  reply.clearCookie(config.SESSION_COOKIE_NAME, {
    path: "/",
  });
  reply.clearCookie("fragscope_csrf", {
    path: "/",
  });
}
