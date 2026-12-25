import {
  decryptSteamMatchCredentials,
  encryptSteamMatchCredentials,
  SteamMatchCredentialsError,
} from "../auth/steamMatchCredentials.js";
import { config } from "../config.js";
import { pool } from "../db/pool.js";
import {
  SteamMatchHistoryError,
  type SteamMatchCursor,
} from "../providers/steamMatchHistory.js";
import { saveSteamMatch } from "./steamMatches.js";

const leaseSeconds = 180;
const maxMatchesPerSync = 10;
const maxBackoffSeconds = 6 * 60 * 60;

type ClaimedAccount = {
  provider_account_id: string;
  user_id: string;
  steam_id: string;
  ciphertext: Buffer;
  iv: Buffer;
  auth_tag: Buffer;
  encryption_version: number;
  sync_failures: number;
};

async function claimAccount(workerId: string): Promise<ClaimedAccount | null> {
  const result = await pool.query<ClaimedAccount>(
    `WITH candidate AS (
       SELECT credentials.provider_account_id, account.user_id,
              account.provider_user_id AS steam_id
       FROM steam_match_credentials credentials
       JOIN provider_accounts account
         ON account.id = credentials.provider_account_id
        AND account.provider = 'steam'
        AND account.verified_at IS NOT NULL
       JOIN users ON users.id = account.user_id AND users.blocked_at IS NULL
       WHERE credentials.next_sync_at <= NOW()
         AND NOT EXISTS (
           SELECT 1 FROM site_switches WHERE name = 'match_search' AND NOT enabled
         )
         AND (credentials.lease_expires_at IS NULL
           OR credentials.lease_expires_at <= NOW())
       ORDER BY credentials.next_sync_at
       FOR UPDATE OF credentials SKIP LOCKED
       LIMIT 1
     )
     UPDATE steam_match_credentials credentials
     SET locked_by = $1,
         lease_expires_at = NOW() + ($2::int * INTERVAL '1 second')
     FROM candidate
     WHERE credentials.provider_account_id = candidate.provider_account_id
     RETURNING credentials.provider_account_id, candidate.user_id,
               candidate.steam_id, credentials.ciphertext, credentials.iv,
               credentials.auth_tag, credentials.encryption_version,
               credentials.sync_failures`,
    [workerId, leaseSeconds],
  );
  return result.rows[0] ?? null;
}

/**
 * Moves the stored position to `cursorCode` and queues the demos. The IV
 * changes on every write, so a user who replaced or removed the codes in the
 * meantime keeps their own values and nothing is queued.
 */
async function saveProgress(
  account: ClaimedAccount,
  workerId: string,
  authenticationCode: string,
  cursorCode: string,
  shareCodes: string[],
): Promise<Buffer | null> {
  const encrypted = encryptSteamMatchCredentials({
    authenticationCode,
    matchToken: cursorCode,
  });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const updated = await client.query(
      `UPDATE steam_match_credentials
       SET ciphertext = $4, iv = $5, auth_tag = $6, encryption_version = $7
       WHERE provider_account_id = $1 AND locked_by = $2 AND iv = $3`,
      [
        account.provider_account_id,
        workerId,
        account.iv,
        encrypted.ciphertext,
        encrypted.iv,
        encrypted.authTag,
        encrypted.encryptionVersion,
      ],
    );
    if (updated.rowCount !== 1) {
      await client.query("ROLLBACK");
      return null;
    }
    for (const shareCode of shareCodes) {
      const matchId = await saveSteamMatch(client, {
        providerMatchId: shareCode,
        steamId: account.steam_id,
        mapName: null,
      });
      await client.query(
        `INSERT INTO faceit_demo_acquisitions
           (user_id, match_id, provider_match_id, max_attempts)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id, match_id) DO NOTHING`,
        [account.user_id, matchId, shareCode, config.DEMO_JOB_MAX_ATTEMPTS],
      );
    }
    await client.query("COMMIT");
    return encrypted.iv;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Checks one due account for new matches. Returns false when none was due. The
 * match the user entered is queued too, once Steam has accepted the codes.
 */
export async function syncNextSteamAccount(options: {
  workerId: string;
  intervalSeconds: number;
  fetchNextCode: (cursor: SteamMatchCursor) => Promise<string | null>;
}): Promise<boolean> {
  const account = await claimAccount(options.workerId);
  if (!account) return false;

  let errorCode: string | null = null;
  let moreExpected = false;
  try {
    const credentials = decryptSteamMatchCredentials({
      ciphertext: account.ciphertext,
      iv: account.iv,
      authTag: account.auth_tag,
      encryptionVersion: account.encryption_version,
    });
    let knownCode = credentials.matchToken;
    for (let count = 0; count < maxMatchesPerSync; count += 1) {
      const nextCode = await options.fetchNextCode({
        steamId: account.steam_id,
        authenticationCode: credentials.authenticationCode,
        knownCode,
      });
      const iv = await saveProgress(
        account,
        options.workerId,
        credentials.authenticationCode,
        nextCode ?? knownCode,
        nextCode ? [knownCode, nextCode] : [knownCode],
      );
      if (!iv) return true;
      account.iv = iv;
      moreExpected = nextCode !== null;
      if (!nextCode) break;
      knownCode = nextCode;
    }
  } catch (error) {
    errorCode = error instanceof SteamMatchHistoryError ||
        error instanceof SteamMatchCredentialsError
      ? error.code
      : "steam_match_sync_failed";
  }

  const delaySeconds = errorCode
    ? Math.min(
        options.intervalSeconds * 2 ** Math.min(account.sync_failures, 10),
        Math.max(maxBackoffSeconds, options.intervalSeconds),
      )
    : moreExpected ? 0 : options.intervalSeconds;
  await pool.query(
    `UPDATE steam_match_credentials
     SET next_sync_at = NOW() + ($4::int * INTERVAL '1 second'),
         last_synced_at = CASE WHEN $5::varchar IS NULL THEN NOW() ELSE last_synced_at END,
         sync_failures = CASE WHEN $5::varchar IS NULL THEN 0 ELSE sync_failures + 1 END,
         sync_error_code = $5::varchar,
         locked_by = NULL,
         lease_expires_at = NULL
     WHERE provider_account_id = $1 AND locked_by = $2 AND iv = $3`,
    [account.provider_account_id, options.workerId, account.iv, delaySeconds, errorCode],
  );
  return true;
}
