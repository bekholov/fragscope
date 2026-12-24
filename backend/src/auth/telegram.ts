import { createHmac, timingSafeEqual } from "node:crypto";

export type TelegramInitData = {
  auth_date: number;
  hash: string;
  query_id?: string;
  user?: {
    id: number;
    first_name?: string;
    last_name?: string;
    username?: string;
    photo_url?: string;
    language_code?: string;
  };
};

export function validateTelegramInitData(
  rawInitData: string,
  botToken: string,
  maxAgeSeconds = 24 * 60 * 60,
) {
  const params = new URLSearchParams(rawInitData);
  const hash = params.get("hash");
  if (!hash) return null;
  params.delete("hash");

  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");

  const secretKey = createHmac("sha256", "WebAppData")
    .update(botToken)
    .digest();
  const calculatedHash = createHmac("sha256", secretKey)
    .update(dataCheckString)
    .digest("hex");

  const calculated = Buffer.from(calculatedHash, "hex");
  const supplied = Buffer.from(hash, "hex");
  if (calculated.length !== supplied.length ||
      !timingSafeEqual(calculated, supplied)) {
    return null;
  }

  const authDate = Number(params.get("auth_date"));
  if (!Number.isFinite(authDate)) return null;
  if (Math.abs(Date.now() / 1000 - authDate) > maxAgeSeconds) return null;

  const userJson = params.get("user");
  if (!userJson) return null;

  try {
    const user = JSON.parse(userJson) as TelegramInitData["user"];
    if (!user?.id) return null;
    return { authDate, user };
  } catch {
    return null;
  }
}

/** Reads "Authorization: tma <initData>", which mini apps send every time. */
export function telegramUserFromHeader(
  authorization: string | undefined,
  botToken: string,
  maxAgeSeconds?: number,
) {
  const initData = authorization?.startsWith("tma ") ? authorization.slice(4) : "";
  if (!initData || initData.length > 8192) return null;
  return validateTelegramInitData(initData, botToken, maxAgeSeconds)?.user ?? null;
}
