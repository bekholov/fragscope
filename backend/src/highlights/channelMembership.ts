import { pool } from "../db/pool.js";
import type { AppLanguage } from "./momentText.js";
import type { TelegramApiMethod } from "./telegramApi.js";
import type { Button, Screen } from "./telegramBot.js";
import { botCopy } from "./telegramBotCopy.js";

/** The channel a person has to stay in to get clips from the bot. */
export const channelName = "nishoncs2";
/** Why a ready clip is kept back; such clips leave as soon as the person joins. */
export const notInChannel = "channel_not_joined";

type Call = (method: TelegramApiMethod, payload: Record<string, unknown>) => Promise<unknown>;

export function isInside(member: unknown): boolean {
  const { status, is_member: stays } = (member ?? {}) as { status?: unknown; is_member?: unknown };
  return status !== "left" && status !== "kicked" && !(status === "restricted" && stays === false);
}

/**
 * Telegram answers only while the bot is an administrator of the channel. When
 * it does not answer, nobody is kept from their clips because of that.
 */
export async function isChannelMember(
  call: Call,
  telegramUserId: string,
  onError: (error: unknown) => void,
): Promise<boolean> {
  try {
    return isInside(await call("getChatMember", {
      chat_id: `@${channelName}`, user_id: Number(telegramUserId),
    }));
  } catch (error) {
    onError(error);
    return true;
  }
}

/** Asks to join, or says why no clip came: the person left, or a clip waits. */
export function channelScreen(reason: "ask" | "left" | "held", language: AppLanguage): Screen {
  const t = botCopy[language].channel;
  const buttons: Button[][] = [
    [{ text: t.buttonJoin, url: `https://t.me/${channelName}`, style: "primary" }],
    [{ text: t.buttonJoined, callback_data: "joined", style: "success" }],
  ];
  return { text: t[reason], buttons };
}

/** Sends the clips that waited for this person to join; says how many. */
export async function releaseHeldClips(telegramUserId: string): Promise<number> {
  const result = await pool.query(
    `UPDATE telegram_video_deliveries delivery
     SET status = 'queued', attempts = 0, next_run_at = NOW(),
         error_code = NULL, updated_at = NOW()
     FROM provider_accounts account
     WHERE account.provider = 'telegram' AND account.provider_user_id = $1
       AND account.verified_at IS NOT NULL
       AND delivery.user_id = account.user_id
       AND delivery.status = 'blocked' AND delivery.error_code = $2`,
    [telegramUserId, notInChannel],
  );
  return result.rowCount ?? 0;
}

/** Keeps a claimed clip back. True when the person should be told about it now. */
export async function holdClip(
  delivery: { id: string; user_id: string },
  workerId: string,
): Promise<boolean> {
  // One notice a day is enough, however many clips are waiting.
  const told = await pool.query(
    `SELECT 1 FROM telegram_video_deliveries
     WHERE user_id = $1 AND id <> $2 AND status = 'blocked' AND error_code = $3
       AND updated_at > NOW() - INTERVAL '1 day'`,
    [delivery.user_id, delivery.id, notInChannel],
  );
  const held = await pool.query(
    `UPDATE telegram_video_deliveries
     SET status = 'blocked', error_code = $4, locked_at = NULL,
         lease_expires_at = NULL, locked_by = NULL, updated_at = NOW()
     WHERE id = $1 AND user_id = $2 AND locked_by = $3 AND status = 'processing'`,
    [delivery.id, delivery.user_id, workerId, notInChannel],
  );
  return (held.rowCount ?? 0) > 0 && (told.rowCount ?? 0) === 0;
}
