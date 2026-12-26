import { pool } from "../db/pool.js";
import { listClipProgress, type ClipProgress } from "./clipProgress.js";
import type { AppLanguage } from "./momentText.js";
import { refusedByTelegram, type TelegramApiMethod } from "./telegramApi.js";
import {
  clipFailureScreen,
  clipProgressScreen,
  clipReadyScreen,
  isUnchanged,
  withAppButton,
  type Screen,
} from "./telegramBot.js";
import { telegramBotStore, type ClipFacts } from "./telegramBotStore.js";

export type ProgressMessage = ClipFacts & {
  telegramUserId: string;
  messageId: number;
  isPhoto: boolean;
  shownText: string;
  userId: string;
  momentId: string;
  language: AppLanguage;
  sendsClips: boolean;
  renderStatus: string | null;
  errorCode: string | null;
  deliveryStatus: string | null;
};

/** What the message should say now; null when there is nothing left to say. */
export function progressMessageScreen(
  message: ProgressMessage,
  progress: ClipProgress | null,
): { screen: Screen; finished: boolean } | null {
  const { language, renderStatus, deliveryStatus } = message;
  if (renderStatus === "failed" || renderStatus === "blocked") {
    return { screen: clipFailureScreen(message, language), finished: true };
  }
  if (renderStatus === "completed") {
    // The clip is made, its video is on the way to this chat.
    if (deliveryStatus === "queued" || deliveryStatus === "processing") {
      return {
        screen: clipProgressScreen(message, { step: "finish", ahead: 0, minutesLeft: 1 }, language, true),
        finished: false,
      };
    }
    return { screen: clipReadyScreen(message, language, deliveryStatus === "sent"), finished: true };
  }
  return progress && {
    screen: clipProgressScreen(message, progress, language, message.sendsClips),
    finished: false,
  };
}

export async function listProgressMessages(): Promise<ProgressMessage[]> {
  const result = await pool.query<Omit<ProgressMessage, "messageId"> & { messageId: string }>(
    `SELECT shown.telegram_user_id AS "telegramUserId", shown.message_id AS "messageId",
       shown.is_photo AS "isPhoto", shown.shown_text AS "shownText",
       shown.user_id AS "userId", shown.moment_id AS "momentId",
       COALESCE(bot_user.language, 'uz') AS language,
       COALESCE(preference.clips_enabled, FALSE) AS "sendsClips",
       moment.moment_type AS "momentType", parsed.map_name AS "mapName",
       moment.round_number AS "roundNumber", moment.kill_count AS "killCount",
       moment.headshot_count AS "headshotCount",
       render.status AS "renderStatus", render.error_code AS "errorCode",
       delivery.status AS "deliveryStatus"
     FROM telegram_progress_messages shown
     JOIN provider_accounts account
       ON account.user_id = shown.user_id AND account.provider = 'telegram'
      AND account.provider_user_id = shown.telegram_user_id
      AND account.verified_at IS NOT NULL
     JOIN faceit_demo_moments moment ON moment.id = shown.moment_id
     JOIN faceit_demo_parses parsed ON parsed.id = moment.parse_id
     LEFT JOIN telegram_bot_users bot_user ON bot_user.telegram_user_id = shown.telegram_user_id
     LEFT JOIN telegram_notification_preferences preference ON preference.user_id = shown.user_id
     LEFT JOIN highlight_render_jobs render
       ON render.moment_id = shown.moment_id AND render.user_id = shown.user_id
     LEFT JOIN highlight_videos video
       ON video.moment_id = shown.moment_id AND video.user_id = shown.user_id
     LEFT JOIN telegram_video_deliveries delivery
       ON delivery.video_id = video.id AND delivery.user_id = shown.user_id
     ORDER BY shown.created_at`,
  );
  return result.rows.map((row) => ({ ...row, messageId: Number(row.messageId) }));
}

export type ProgressUpdateDependencies = {
  call: (method: TelegramApiMethod, payload: Record<string, unknown>) => Promise<unknown>;
  onError: (error: unknown) => void;
  siteUrl: string | null;
  // Keeps an edit from landing on a message whose button is being handled.
  inTurn: <T>(run: () => Promise<T>) => Promise<T>;
};

export async function updateProgressMessages(deps: ProgressUpdateDependencies): Promise<void> {
  await pool.query(
    "DELETE FROM telegram_progress_messages WHERE created_at < NOW() - INTERVAL '1 day'",
  );
  for (const message of await listProgressMessages()) {
    const { telegramUserId, messageId, momentId, userId } = message;
    const progress = (await listClipProgress(userId, momentId)).get(momentId) ?? null;
    const next = progressMessageScreen(message, progress);
    await deps.inTurn(async () => {
      if (next && !next.finished && next.screen.text === message.shownText) return;
      // The person may have opened another screen in this message meanwhile.
      const still = await pool.query(
        `SELECT 1 FROM telegram_progress_messages
         WHERE telegram_user_id = $1 AND message_id = $2`,
        [telegramUserId, messageId],
      );
      if (still.rowCount === 0) return;
      if (next) {
        try {
          await deps.call(message.isPhoto ? "editMessageCaption" : "editMessageText", {
            chat_id: telegramUserId,
            message_id: messageId,
            [message.isPhoto ? "caption" : "text"]: next.screen.text,
            parse_mode: "HTML",
            reply_markup: {
              inline_keyboard: withAppButton(next.screen.buttons, deps.siteUrl, message.language),
            },
          });
        } catch (error) {
          if (!isUnchanged(error)) {
            deps.onError(error);
            // A deleted message or a blocked bot; anything else is tried again.
            if (refusedByTelegram(error)) {
              await telegramBotStore.stopProgress(telegramUserId, messageId);
            }
            return;
          }
        }
      }
      if (!next || next.finished) {
        await telegramBotStore.stopProgress(telegramUserId, messageId);
      } else {
        await pool.query(
          `UPDATE telegram_progress_messages SET shown_text = $3
           WHERE telegram_user_id = $1 AND message_id = $2`,
          [telegramUserId, messageId, next.screen.text],
        );
      }
    });
  }
}
