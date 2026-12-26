import { keepDeletedUsage } from "../db/deletedUsage.js";
import { pool } from "../db/pool.js";
import { createDemoPartStore, type DemoPartStore } from "../highlights/demoUploadParts.js";
import { createVideoStorage, type VideoStorage } from "../highlights/r2VideoStorage.js";

/**
 * Deletes a person and everything kept about them. The files go first: when the
 * storage does not answer, the account is still there and they can try again.
 * Demo files lie on the clip computer, which removes files nothing points at
 * within about an hour.
 */
export async function deleteAccount(
  userId: string,
  videos: Pick<VideoStorage, "deleteAll"> = createVideoStorage(),
  parts: DemoPartStore = createDemoPartStore(),
): Promise<boolean> {
  await videos.deleteAll(userId);
  const uploads = await pool.query<{ id: string; part_count: number }>(
    "SELECT id, part_count FROM demo_uploads WHERE user_id = $1 AND has_parts",
    [userId],
  );
  for (const upload of uploads.rows) await parts.remove(upload.id, upload.part_count);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const user = await client.query("SELECT 1 FROM users WHERE id = $1 FOR UPDATE", [userId]);
    if (!user.rowCount) {
      await client.query("ROLLBACK");
      return false;
    }
    const accounts = (await client.query<{ provider: string; provider_user_id: string }>(
      "SELECT provider, provider_user_id FROM provider_accounts WHERE user_id = $1",
      [userId],
    )).rows;
    await keepDeletedUsage(client, userId, accounts);
    const matches = await client.query<{ match_id: string }>(
      "SELECT match_id FROM highlight_jobs WHERE user_id = $1",
      [userId],
    );
    // Everything that points at the user goes with it: sessions, codes, demos,
    // moments, clips, limits and settings.
    await client.query("DELETE FROM users WHERE id = $1", [userId]);
    // These are kept by provider id, not by user.
    for (const { provider, provider_user_id: id } of accounts) {
      if (provider === "telegram") {
        await client.query("DELETE FROM telegram_bot_users WHERE telegram_user_id = $1", [id]);
        await client.query("DELETE FROM support_messages WHERE telegram_user_id = $1", [id]);
        await client.query("DELETE FROM telegram_link_attempts WHERE telegram_user_id = $1", [id]);
        continue;
      }
      if (provider === "steam") {
        await client.query("DELETE FROM steam_cs2_statistics WHERE steam_id = $1", [id]);
        await client.query("DELETE FROM steam_profiles WHERE steam_id = $1", [id]);
      } else {
        await client.query("DELETE FROM faceit_profiles WHERE faceit_id = $1", [id]);
      }
      for (const table of ["match_players", "player_statistics", "map_statistics"]) {
        await client.query(
          `DELETE FROM ${table} WHERE provider = $1 AND provider_player_id = $2`,
          [provider, id],
        );
      }
    }
    // A match someone else here played in is theirs too.
    await client.query(
      `DELETE FROM matches m WHERE m.id = ANY($1::uuid[])
         AND NOT EXISTS (SELECT 1 FROM highlight_jobs job WHERE job.match_id = m.id)`,
      [matches.rows.map((row) => row.match_id)],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  // A clip may have been finished between the first cleaning and the deletion.
  await videos.deleteAll(userId).catch(() => {
    console.error(JSON.stringify({ stage: "account_deletion", code: "storage_cleanup_failed" }));
  });
  return true;
}
