import { createHmac, randomInt } from "node:crypto";
import { config } from "../config.js";
import { pool } from "../db/pool.js";
import { refusedByTelegram, type TelegramApiMethod } from "../highlights/telegramApi.js";
import type { AppLanguage } from "../highlights/momentText.js";
import { clipsPerFriend, friendsPerMonth, friendsText } from "./friendsText.js";

/** The site keeps the code from an opened invite link in this cookie. */
export const inviteCookieName = "nishon_invite";
const codePattern = /^[a-z2-9]{8}$/;
const letters = "abcdefghjkmnpqrstuvwxyz23456789";

export type Invite = {
  url: string;
  /** Friends who signed up with the link. */
  joined: number;
  /** Those who already brought clips. */
  rewarded: number;
};

export async function getInvite(userId: string): Promise<Invite> {
  const code = Array.from({ length: 8 }, () => letters[randomInt(letters.length)]).join("");
  await pool.query(
    "INSERT INTO invite_codes (user_id, code) VALUES ($1, $2) ON CONFLICT (user_id) DO NOTHING",
    [userId, code],
  );
  const { rows } = await pool.query<{ code: string; joined: number; rewarded: number }>(
    `SELECT code,
       (SELECT COUNT(*) FROM user_invites WHERE inviter_user_id = $1)::int AS joined,
       (SELECT COUNT(*) FROM invite_rewards WHERE inviter_user_id = $1)::int AS rewarded
     FROM invite_codes WHERE user_id = $1`,
    [userId],
  );
  const { joined, rewarded } = rows[0];
  return {
    url: `${config.FRONTEND_ORIGIN.replace(/\/$/, "")}/?invite=${rows[0].code}`,
    joined,
    rewarded,
  };
}

/** Remembers who invited an account that was created just now. */
export async function recordInvite(friendUserId: string, code: string | undefined): Promise<void> {
  if (!code || !codePattern.test(code)) return;
  await pool.query(
    `INSERT INTO user_invites (friend_user_id, inviter_user_id)
     SELECT friend.id, invite.user_id
     FROM invite_codes invite
     JOIN users friend ON friend.id = $1
     WHERE invite.code = $2 AND invite.user_id <> friend.id
       AND friend.created_at > NOW() - INTERVAL '5 minutes'
     ON CONFLICT DO NOTHING`,
    [friendUserId, code],
  );
}

/**
 * Gives the clips for friends who saved their match codes and have a match
 * analysed. Past the month's limit the friend waits for the next month.
 */
export async function rewardInvites(): Promise<number> {
  const due = await pool.query<{ friend: string; inviter: string; steam_id: string }>(
    `SELECT invite.friend_user_id AS friend, invite.inviter_user_id AS inviter,
            steam.provider_user_id AS steam_id
     FROM user_invites invite
     JOIN users inviter ON inviter.id = invite.inviter_user_id AND inviter.blocked_at IS NULL
     JOIN users friend ON friend.id = invite.friend_user_id AND friend.blocked_at IS NULL
     JOIN provider_accounts steam
       ON steam.user_id = friend.id AND steam.provider = 'steam'
      AND (steam.linkage_status = 'verified' OR steam.verified_at IS NOT NULL)
     WHERE invite.rewarded_at IS NULL
       AND EXISTS (SELECT 1 FROM steam_match_credentials credentials
         WHERE credentials.provider_account_id = steam.id)
       AND EXISTS (SELECT 1 FROM faceit_demo_parses parsed
         JOIN faceit_demo_players player
           ON player.parse_id = parsed.id AND player.steam_id = steam.provider_user_id
         WHERE parsed.user_id = friend.id)
     ORDER BY invite.created_at`,
  );
  let given = 0;
  for (const { friend, inviter, steam_id: steamId } of due.rows) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT 1 FROM users WHERE id = $1 FOR UPDATE", [inviter]);
      const month = await client.query<{ friends: number }>(
        `SELECT COUNT(*)::int AS friends FROM invite_rewards
         WHERE inviter_user_id = $1 AND given_at >= date_trunc('month', NOW())`,
        [inviter],
      );
      if (month.rows[0].friends < friendsPerMonth) {
        const hash = createHmac("sha256", config.SESSION_SECRET)
          .update(`invite-reward:${steamId}`).digest("hex");
        const taken = await client.query(
          `INSERT INTO invite_rewards (account_hash, inviter_user_id) VALUES ($1, $2)
           ON CONFLICT DO NOTHING`,
          [hash, inviter],
        );
        if (taken.rowCount !== 1) {
          // This Steam account has been counted before.
          await client.query("DELETE FROM user_invites WHERE friend_user_id = $1", [friend]);
        } else {
          await client.query(
            "UPDATE user_invites SET rewarded_at = NOW() WHERE friend_user_id = $1", [friend],
          );
          await client.query(
            `INSERT INTO user_monthly_usage (user_id, period_start, bonus_highlights)
             VALUES ($1, date_trunc('month', NOW())::date, $2)
             ON CONFLICT (user_id, period_start) DO UPDATE
             SET bonus_highlights = user_monthly_usage.bonus_highlights + EXCLUDED.bonus_highlights,
                 updated_at = NOW()`,
            [inviter, clipsPerFriend],
          );
          given += 1;
        }
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
  return given;
}

/** Tells inviters in Telegram about the clips they got. */
export async function tellInviters(
  call: (method: TelegramApiMethod, payload: Record<string, unknown>) => Promise<unknown>,
  onError: (error: unknown) => void,
): Promise<void> {
  const { rows } = await pool.query<{
    friend: string; name: string | null; chat: string; language: AppLanguage;
  }>(
    `SELECT invite.friend_user_id AS friend, steam.display_name AS name,
            telegram.provider_user_id AS chat, COALESCE(bot_user.language, 'uz') AS language
     FROM user_invites invite
     JOIN provider_accounts telegram
       ON telegram.user_id = invite.inviter_user_id AND telegram.provider = 'telegram'
      AND telegram.verified_at IS NOT NULL
     LEFT JOIN telegram_bot_users bot_user ON bot_user.telegram_user_id = telegram.provider_user_id
     LEFT JOIN provider_accounts steam
       ON steam.user_id = invite.friend_user_id AND steam.provider = 'steam'
     WHERE invite.told_at IS NULL AND invite.rewarded_at > NOW() - INTERVAL '3 days'
     ORDER BY invite.rewarded_at`,
  );
  for (const { friend, name, chat, language } of rows) {
    const t = friendsText[language];
    try {
      await call("sendMessage", {
        chat_id: chat,
        text: t.inviteArrived.replace("{name}", () => name ?? t.friendsNoName)
          .replace("{n}", String(clipsPerFriend)),
      });
    } catch (error) {
      onError(error);
      if (!refusedByTelegram(error)) continue;
    }
    await pool.query("UPDATE user_invites SET told_at = NOW() WHERE friend_user_id = $1", [friend]);
  }
}
