import type { FastifyRequest } from "fastify";
import { telegramUserFromHeader } from "./auth/telegram.js";
import { getSession } from "./auth/session.js";
import { config } from "./config.js";
import { readClipKey } from "./miniapp/clipKey.js";

export const personRequestsPerMinute = 200;
// Behind the site's proxy visitors who have not signed in can share one
// address, so their common limit is higher.
export const addressRequestsPerMinute = 600;

/**
 * Names who is counted for a request. Only a proven identity gets its own
 * count: an unchecked cookie or signature would let anyone start afresh.
 */
export async function requestLimitKey(
  request: FastifyRequest,
  deps = { getSession, readClipKey, botToken: config.TELEGRAM_BOT_TOKEN },
): Promise<string> {
  const telegramUser = deps.botToken
    ? telegramUserFromHeader(request.headers.authorization, deps.botToken)
    : null;
  if (telegramUser) return `person:telegram:${telegramUser.id}`;
  const videoId = /^\/api\/player\/highlights\/videos\/([0-9a-f-]{36})/i.exec(request.url)?.[1];
  const clipOwner = videoId
    ? deps.readClipKey((request.query as { key?: unknown } | undefined)?.key, videoId)
    : null;
  if (clipOwner) return `person:${clipOwner}`;
  try {
    const session = await deps.getSession(request);
    if (session) return `person:${session.userId}`;
  } catch {
    // Without the database the request is counted by address.
  }
  return `address:${request.ip}`;
}

export function requestLimit(_request: FastifyRequest, key: string): number {
  return key.startsWith("person:") ? personRequestsPerMinute : addressRequestsPerMinute;
}
