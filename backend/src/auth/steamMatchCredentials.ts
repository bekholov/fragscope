import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
} from "node:crypto";
import { config } from "../config.js";
import { pool } from "../db/pool.js";

const KEY_BYTES = 32;
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;
const ENCRYPTION_VERSION = 1;

export type SteamMatchCredentials = {
  authenticationCode: string;
  matchToken: string;
};

export type EncryptedSteamMatchCredentials = {
  ciphertext: Buffer;
  iv: Buffer;
  authTag: Buffer;
  encryptionVersion: number;
};

export class SteamMatchCredentialsError extends Error {
  constructor(
    readonly statusCode: 409 | 500 | 503,
    readonly code: string,
  ) {
    super(code);
    this.name = "SteamMatchCredentialsError";
  }
}

type QueryResult = {
  rows: Array<Record<string, unknown>>;
  rowCount: number | null;
};

type CredentialClient = {
  query: (text: string, values?: unknown[]) => Promise<QueryResult>;
  release: () => void;
};

export type CredentialDatabase = {
  connect: () => Promise<CredentialClient>;
};

const defaultDatabase: CredentialDatabase = {
  async connect() {
    const client = await pool.connect();
    return {
      query: (text, values) => client.query(text, values),
      release: () => client.release(),
    };
  },
};

function decodeEncryptionKey(encodedKey: string | undefined): Buffer {
  if (!encodedKey) {
    throw new SteamMatchCredentialsError(
      503,
      "steam_match_credentials_encryption_not_configured",
    );
  }

  const key = Buffer.from(encodedKey, "base64");
  if (
    key.length !== KEY_BYTES ||
    key.toString("base64") !== encodedKey
  ) {
    throw new SteamMatchCredentialsError(
      503,
      "steam_match_credentials_encryption_not_configured",
    );
  }
  return key;
}

export function encryptSteamMatchCredentials(
  credentials: SteamMatchCredentials,
  encodedKey: string | undefined = config.STEAM_MATCH_HISTORY_ENCRYPTION_KEY,
): EncryptedSteamMatchCredentials {
  const key = decodeEncryptionKey(encodedKey);
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(credentials), "utf8"),
    cipher.final(),
  ]);
  return {
    ciphertext,
    iv,
    authTag: cipher.getAuthTag(),
    encryptionVersion: ENCRYPTION_VERSION,
  };
}

export function decryptSteamMatchCredentials(
  encrypted: EncryptedSteamMatchCredentials,
  encodedKey: string | undefined = config.STEAM_MATCH_HISTORY_ENCRYPTION_KEY,
): SteamMatchCredentials {
  const key = decodeEncryptionKey(encodedKey);
  if (
    encrypted.encryptionVersion !== ENCRYPTION_VERSION ||
    encrypted.iv.length !== IV_BYTES ||
    encrypted.authTag.length !== AUTH_TAG_BYTES
  ) {
    throw new SteamMatchCredentialsError(
      500,
      "steam_match_credentials_decryption_failed",
    );
  }

  try {
    const decipher = createDecipheriv("aes-256-gcm", key, encrypted.iv);
    decipher.setAuthTag(encrypted.authTag);
    const plaintext = Buffer.concat([
      decipher.update(encrypted.ciphertext),
      decipher.final(),
    ]).toString("utf8");
    const value = JSON.parse(plaintext) as Partial<SteamMatchCredentials>;
    if (
      typeof value.authenticationCode !== "string" ||
      typeof value.matchToken !== "string"
    ) {
      throw new Error("invalid_credentials_payload");
    }
    return {
      authenticationCode: value.authenticationCode,
      matchToken: value.matchToken,
    };
  } catch {
    throw new SteamMatchCredentialsError(
      500,
      "steam_match_credentials_decryption_failed",
    );
  }
}

function timestampValue(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString();
  return typeof value === "string" ? value : null;
}

export async function getSteamMatchCredentialsStatus(
  userId: string,
  database: CredentialDatabase = defaultDatabase,
) {
  const client = await database.connect();
  try {
    const result = await client.query(
      `SELECT credentials.updated_at, credentials.last_synced_at,
              credentials.sync_error_code
       FROM provider_accounts account
       LEFT JOIN steam_match_credentials credentials
         ON credentials.provider_account_id = account.id
       WHERE account.user_id = $1
         AND account.provider = 'steam'
       LIMIT 1`,
      [userId],
    );
    if (!result.rowCount) {
      return {
        steamLinked: false,
        configured: false,
        updatedAt: null,
        lastSyncedAt: null,
        syncErrorCode: null,
      };
    }
    const updatedAt = timestampValue(result.rows[0].updated_at);
    return {
      steamLinked: true,
      configured: updatedAt !== null,
      updatedAt,
      lastSyncedAt: timestampValue(result.rows[0].last_synced_at),
      syncErrorCode: typeof result.rows[0].sync_error_code === "string"
        ? result.rows[0].sync_error_code
        : null,
    };
  } finally {
    client.release();
  }
}

// Internal only: callers must never log or return these decrypted values.
export async function getSteamMatchCredentialsForUser(
  userId: string,
  encodedKey: string | undefined = config.STEAM_MATCH_HISTORY_ENCRYPTION_KEY,
  database: CredentialDatabase = defaultDatabase,
): Promise<SteamMatchCredentials> {
  const client = await database.connect();
  try {
    const result = await client.query(
      `SELECT credentials.ciphertext, credentials.iv, credentials.auth_tag,
              credentials.encryption_version
       FROM provider_accounts account
       JOIN steam_match_credentials credentials
         ON credentials.provider_account_id = account.id
       WHERE account.user_id = $1
         AND account.provider = 'steam'
         AND account.verified_at IS NOT NULL
       LIMIT 1`,
      [userId],
    );
    const row = result.rows[0];
    if (!row) {
      throw new SteamMatchCredentialsError(
        409,
        "steam_match_credentials_unavailable",
      );
    }

    const { ciphertext, iv, auth_tag: authTag, encryption_version: version } = row;
    if (
      !Buffer.isBuffer(ciphertext) ||
      !Buffer.isBuffer(iv) ||
      !Buffer.isBuffer(authTag) ||
      typeof version !== "number" ||
      !Number.isInteger(version)
    ) {
      throw new SteamMatchCredentialsError(
        500,
        "steam_match_credentials_decryption_failed",
      );
    }

    return decryptSteamMatchCredentials({
      ciphertext,
      iv,
      authTag,
      encryptionVersion: version,
    }, encodedKey);
  } finally {
    client.release();
  }
}

export async function storeSteamMatchCredentials(
  userId: string,
  credentials: SteamMatchCredentials,
  encodedKey: string | undefined = config.STEAM_MATCH_HISTORY_ENCRYPTION_KEY,
  database: CredentialDatabase = defaultDatabase,
) {
  const encrypted = encryptSteamMatchCredentials(credentials, encodedKey);
  const client = await database.connect();
  let transactionStarted = false;
  try {
    await client.query("BEGIN");
    transactionStarted = true;
    const account = await client.query(
      `SELECT id
       FROM provider_accounts
       WHERE user_id = $1 AND provider = 'steam'
       FOR UPDATE`,
      [userId],
    );
    if (!account.rowCount) {
      throw new SteamMatchCredentialsError(
        409,
        "steam_account_not_linked",
      );
    }

    const result = await client.query(
      `INSERT INTO steam_match_credentials
         (provider_account_id, ciphertext, iv, auth_tag, encryption_version)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (provider_account_id) DO UPDATE SET
         ciphertext = EXCLUDED.ciphertext,
         iv = EXCLUDED.iv,
         auth_tag = EXCLUDED.auth_tag,
         encryption_version = EXCLUDED.encryption_version,
         updated_at = NOW(),
         next_sync_at = NOW(),
         last_synced_at = NULL,
         sync_error_code = NULL,
         sync_failures = 0,
         locked_by = NULL,
         lease_expires_at = NULL
       RETURNING updated_at`,
      [
        account.rows[0].id,
        encrypted.ciphertext,
        encrypted.iv,
        encrypted.authTag,
        encrypted.encryptionVersion,
      ],
    );
    await client.query("COMMIT");
    transactionStarted = false;
    return {
      steamLinked: true,
      configured: true,
      updatedAt: timestampValue(result.rows[0].updated_at),
      lastSyncedAt: null,
      syncErrorCode: null,
    };
  } catch (error) {
    if (transactionStarted) await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function revokeSteamMatchCredentials(
  userId: string,
  database: CredentialDatabase = defaultDatabase,
) {
  const client = await database.connect();
  try {
    await client.query(
      `DELETE FROM steam_match_credentials credentials
       USING provider_accounts account
       WHERE credentials.provider_account_id = account.id
         AND account.user_id = $1
         AND account.provider = 'steam'`,
      [userId],
    );
  } finally {
    client.release();
  }
  return {
    configured: false,
  };
}
