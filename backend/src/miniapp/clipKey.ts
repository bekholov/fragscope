import { createHmac, timingSafeEqual } from "node:crypto";
import { config } from "../config.js";

// A <video> element cannot send the mini app's Authorization header, so the
// address itself carries a short-lived key. It opens one clip and nothing else.
const lifetimeSeconds = 3 * 60 * 60;

function sign(videoId: string, userId: string, expiresAt: number): Buffer {
  return createHmac("sha256", config.SESSION_SECRET)
    .update(`mini-app-clip:${videoId.toLowerCase()}:${userId}:${expiresAt}`)
    .digest();
}

export function createClipKey(
  videoId: string,
  userId: string,
  now = Date.now(),
): string {
  const expiresAt = Math.floor(now / 1000) + lifetimeSeconds;
  return `${expiresAt}.${userId}.${sign(videoId, userId, expiresAt).toString("base64url")}`;
}

/** Returns the owner the key was made for, or null when it does not fit. */
export function readClipKey(key: unknown, videoId: unknown, now = Date.now()): string | null {
  if (typeof key !== "string" || typeof videoId !== "string" || key.length > 200) return null;
  const [expires, userId, signature, ...rest] = key.split(".");
  if (!/^\d{10}$/.test(expires) || !userId || !signature || rest.length > 0) return null;
  if (Number(expires) * 1000 <= now) return null;
  const expected = sign(videoId, userId, Number(expires));
  const supplied = Buffer.from(signature, "base64url");
  return supplied.length === expected.length && timingSafeEqual(supplied, expected)
    ? userId
    : null;
}
