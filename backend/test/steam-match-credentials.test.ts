import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import Fastify from "fastify";
import test from "node:test";
import { registerSteamMatchCredentialRoutes } from "../src/auth/steamMatchCredentialRoutes.js";
import {
  decryptSteamMatchCredentials,
  encryptSteamMatchCredentials,
  getSteamMatchCredentialsForUser,
  getSteamMatchCredentialsStatus,
  revokeSteamMatchCredentials,
  SteamMatchCredentialsError,
  storeSteamMatchCredentials,
  type CredentialDatabase,
  type EncryptedSteamMatchCredentials,
} from "../src/auth/steamMatchCredentials.js";

const encryptionKey = randomBytes(32).toString("base64");

function createCredentialDatabase() {
  const accounts = new Map<string, string>();
  const verifiedAccounts = new Set<string>();
  const credentials = new Map<string, {
    encrypted: EncryptedSteamMatchCredentials;
    updatedAt: Date;
  }>();
  const statements: string[] = [];

  const database: CredentialDatabase = {
    async connect() {
      return {
        async query(sql, values = []) {
          const normalized = sql.replace(/\s+/g, " ").trim();
          statements.push(normalized);
          if (["BEGIN", "COMMIT", "ROLLBACK"].includes(normalized)) {
            return { rows: [], rowCount: 0 };
          }
          if (normalized.startsWith("SELECT credentials.updated_at")) {
            const userId = String(values[0]);
            const accountId = accounts.get(userId);
            if (!accountId) return { rows: [], rowCount: 0 };
            const credential = credentials.get(accountId);
            return {
              rows: [{ updated_at: credential?.updatedAt ?? null }],
              rowCount: 1,
            };
          }
          if (normalized.startsWith("SELECT credentials.ciphertext")) {
            const userId = String(values[0]);
            const accountId = accounts.get(userId);
            const credential = accountId
              ? credentials.get(accountId)
              : undefined;
            if (!verifiedAccounts.has(userId) || !credential) {
              return { rows: [], rowCount: 0 };
            }
            return {
              rows: [{
                ciphertext: credential.encrypted.ciphertext,
                iv: credential.encrypted.iv,
                auth_tag: credential.encrypted.authTag,
                encryption_version: credential.encrypted.encryptionVersion,
              }],
              rowCount: 1,
            };
          }
          if (normalized.startsWith("SELECT id FROM provider_accounts")) {
            const accountId = accounts.get(String(values[0]));
            return {
              rows: accountId ? [{ id: accountId }] : [],
              rowCount: accountId ? 1 : 0,
            };
          }
          if (normalized.startsWith("INSERT INTO steam_match_credentials")) {
            const [accountId, ciphertext, iv, authTag, encryptionVersion] = values;
            const updatedAt = new Date("2026-12-20T12:00:00.000Z");
            credentials.set(String(accountId), {
              encrypted: {
                ciphertext: Buffer.from(ciphertext as Buffer),
                iv: Buffer.from(iv as Buffer),
                authTag: Buffer.from(authTag as Buffer),
                encryptionVersion: Number(encryptionVersion),
              },
              updatedAt,
            });
            return { rows: [{ updated_at: updatedAt }], rowCount: 1 };
          }
          if (normalized.startsWith("DELETE FROM steam_match_credentials")) {
            const accountId = accounts.get(String(values[0]));
            const deleted = accountId ? credentials.delete(accountId) : false;
            return { rows: [], rowCount: deleted ? 1 : 0 };
          }
          throw new Error(`Unexpected SQL in test: ${normalized}`);
        },
        release() {},
      };
    },
  };

  return { accounts, credentials, database, statements, verifiedAccounts };
}

test("Steam match credentials use authenticated AES-256-GCM encryption", () => {
  const credentials = {
    authenticationCode: "sample-auth-code",
    matchToken: "CSGO-sample-token",
  };
  const encrypted = encryptSteamMatchCredentials(credentials, encryptionKey);

  assert.notEqual(encrypted.ciphertext.toString("utf8"), JSON.stringify(credentials));
  assert.deepEqual(
    decryptSteamMatchCredentials(encrypted, encryptionKey),
    credentials,
  );

  const tampered = {
    ...encrypted,
    authTag: Buffer.from(encrypted.authTag),
  };
  tampered.authTag[0] ^= 1;
  assert.throws(
    () => decryptSteamMatchCredentials(tampered, encryptionKey),
    { code: "steam_match_credentials_decryption_failed" },
  );
  assert.throws(
    () => encryptSteamMatchCredentials(credentials, ""),
    { code: "steam_match_credentials_encryption_not_configured" },
  );
});

test("Steam credential update, status, and revocation are scoped to the linked account", async () => {
  const fixture = createCredentialDatabase();
  const ownerId = randomUUID();
  const otherId = randomUUID();
  fixture.accounts.set(ownerId, randomUUID());
  fixture.accounts.set(otherId, randomUUID());
  fixture.verifiedAccounts.add(ownerId);
  fixture.verifiedAccounts.add(otherId);

  const first = {
    authenticationCode: "owner-auth-code",
    matchToken: "CSGO-owner-first",
  };
  await storeSteamMatchCredentials(
    ownerId,
    first,
    encryptionKey,
    fixture.database,
  );
  assert.deepEqual(
    await getSteamMatchCredentialsStatus(ownerId, fixture.database),
    {
      steamLinked: true,
      configured: true,
      updatedAt: "2026-12-20T12:00:00.000Z",
      lastSyncedAt: null,
      syncErrorCode: null,
    },
  );
  assert.deepEqual(
    await getSteamMatchCredentialsStatus(otherId, fixture.database),
    {
      steamLinked: true,
      configured: false,
      updatedAt: null,
      lastSyncedAt: null,
      syncErrorCode: null,
    },
  );

  const ownerAccountId = fixture.accounts.get(ownerId)!;
  const originalCiphertext =
    fixture.credentials.get(ownerAccountId)!.encrypted.ciphertext.toString("hex");
  assert.deepEqual(
    decryptSteamMatchCredentials(
      fixture.credentials.get(ownerAccountId)!.encrypted,
      encryptionKey,
    ),
    first,
  );

  await storeSteamMatchCredentials(
    ownerId,
    {
      authenticationCode: "owner-auth-code-updated",
      matchToken: "CSGO-owner-updated",
    },
    encryptionKey,
    fixture.database,
  );
  assert.notEqual(
    fixture.credentials.get(ownerAccountId)!.encrypted.ciphertext.toString("hex"),
    originalCiphertext,
  );
  assert.equal(
    decryptSteamMatchCredentials(
      fixture.credentials.get(ownerAccountId)!.encrypted,
      encryptionKey,
    ).matchToken,
    "CSGO-owner-updated",
  );

  await revokeSteamMatchCredentials(otherId, fixture.database);
  assert.equal(fixture.credentials.has(ownerAccountId), true);
  await revokeSteamMatchCredentials(ownerId, fixture.database);
  assert.equal(fixture.credentials.has(ownerAccountId), false);
  assert.deepEqual(
    await getSteamMatchCredentialsStatus(ownerId, fixture.database),
    {
      steamLinked: true,
      configured: false,
      updatedAt: null,
      lastSyncedAt: null,
      syncErrorCode: null,
    },
  );
});

test("Steam match credential API authenticates users, validates input, and never returns secrets", async () => {
  const fixture = createCredentialDatabase();
  const ownerId = randomUUID();
  const ownerAccountId = randomUUID();
  fixture.accounts.set(ownerId, ownerAccountId);
  fixture.verifiedAccounts.add(ownerId);
  const secrets = {
    authenticationCode: "private-auth-code",
    matchToken: "CSGO-private-token",
  };
  const app = Fastify();

  registerSteamMatchCredentialRoutes(app, {
    getUserId: async (request) =>
      request.headers.authorization === "Bearer owner" ? ownerId : null,
    services: {
      getStatus: (userId) =>
        getSteamMatchCredentialsStatus(userId, fixture.database),
      store: (userId, credentials, key) =>
        storeSteamMatchCredentials(userId, credentials, key, fixture.database),
      revoke: (userId) =>
        revokeSteamMatchCredentials(userId, fixture.database),
      getEncryptionKey: () => encryptionKey,
    },
  });

  try {
    const unauthenticated = await app.inject({
      method: "GET",
      url: "/api/player/steam/match-history-credentials",
    });
    assert.equal(unauthenticated.statusCode, 401);

    const invalid = await app.inject({
      method: "POST",
      url: "/api/player/steam/match-history-credentials",
      headers: {
        authorization: "Bearer owner",
        "content-type": "application/json",
      },
      payload: {
        authenticationCode: "private-auth-code",
        matchToken: "not-a-match-token",
      },
    });
    assert.equal(invalid.statusCode, 400);
    assert.equal(JSON.stringify(invalid.json()).includes(secrets.authenticationCode), false);

    const saved = await app.inject({
      method: "POST",
      url: "/api/player/steam/match-history-credentials",
      headers: {
        authorization: "Bearer owner",
        "content-type": "application/json",
      },
      payload: secrets,
    });
    assert.equal(saved.statusCode, 200);
    assert.equal(JSON.stringify(saved.json()).includes(secrets.authenticationCode), false);
    assert.equal(JSON.stringify(saved.json()).includes(secrets.matchToken), false);

    const status = await app.inject({
      method: "GET",
      url: "/api/player/steam/match-history-credentials",
      headers: { authorization: "Bearer owner" },
    });
    assert.equal(status.statusCode, 200);
    assert.deepEqual(status.json(), {
      steamLinked: true,
      configured: true,
      updatedAt: "2026-12-20T12:00:00.000Z",
      lastSyncedAt: null,
      syncErrorCode: null,
    });
    assert.equal(JSON.stringify(status.json()).includes(secrets.authenticationCode), false);
    assert.equal(JSON.stringify(status.json()).includes(secrets.matchToken), false);

    const revoked = await app.inject({
      method: "DELETE",
      url: "/api/player/steam/match-history-credentials",
      headers: { authorization: "Bearer owner" },
    });
    assert.equal(revoked.statusCode, 200);
    assert.deepEqual(revoked.json(), { configured: false });
    assert.equal(fixture.credentials.has(ownerAccountId), false);
  } finally {
    await app.close();
  }
});

test("Steam credential loader is scoped to the user's verified Steam identity", async () => {
  const fixture = createCredentialDatabase();
  const ownerId = randomUUID();
  const otherId = randomUUID();
  fixture.accounts.set(ownerId, randomUUID());
  fixture.accounts.set(otherId, randomUUID());
  fixture.verifiedAccounts.add(ownerId);
  fixture.verifiedAccounts.add(otherId);

  const ownerCredentials = {
    authenticationCode: "owner-auth-code",
    matchToken: "CSGO-owner-token",
  };
  const otherCredentials = {
    authenticationCode: "other-auth-code",
    matchToken: "CSGO-other-token",
  };
  await storeSteamMatchCredentials(
    ownerId,
    ownerCredentials,
    encryptionKey,
    fixture.database,
  );
  await storeSteamMatchCredentials(
    otherId,
    otherCredentials,
    encryptionKey,
    fixture.database,
  );

  assert.deepEqual(
    await getSteamMatchCredentialsForUser(ownerId, encryptionKey, fixture.database),
    ownerCredentials,
  );
  assert.deepEqual(
    await getSteamMatchCredentialsForUser(otherId, encryptionKey, fixture.database),
    otherCredentials,
  );

  const unverifiedId = randomUUID();
  fixture.accounts.set(unverifiedId, randomUUID());
  await storeSteamMatchCredentials(
    unverifiedId,
    {
      authenticationCode: "unverified-auth-code",
      matchToken: "CSGO-unverified-token",
    },
    encryptionKey,
    fixture.database,
  );
  await assert.rejects(
    getSteamMatchCredentialsForUser(unverifiedId, encryptionKey, fixture.database),
    { code: "steam_match_credentials_unavailable" },
  );
});

test("Steam credential loader rejects missing and revoked credentials", async () => {
  const fixture = createCredentialDatabase();
  const userId = randomUUID();
  fixture.accounts.set(userId, randomUUID());
  fixture.verifiedAccounts.add(userId);

  await assert.rejects(
    getSteamMatchCredentialsForUser(userId, encryptionKey, fixture.database),
    { code: "steam_match_credentials_unavailable" },
  );

  await storeSteamMatchCredentials(
    userId,
    {
      authenticationCode: "revoked-auth-code",
      matchToken: "CSGO-revoked-token",
    },
    encryptionKey,
    fixture.database,
  );
  await revokeSteamMatchCredentials(userId, fixture.database);
  await assert.rejects(
    getSteamMatchCredentialsForUser(userId, encryptionKey, fixture.database),
    { code: "steam_match_credentials_unavailable" },
  );
});

test("Steam credential loader rejects invalid keys and tampered encrypted data safely", async () => {
  const fixture = createCredentialDatabase();
  const userId = randomUUID();
  const accountId = randomUUID();
  fixture.accounts.set(userId, accountId);
  fixture.verifiedAccounts.add(userId);
  await storeSteamMatchCredentials(
    userId,
    {
      authenticationCode: "protected-auth-code",
      matchToken: "CSGO-protected-token",
    },
    encryptionKey,
    fixture.database,
  );

  for (const invalidKey of ["", "not-base64-or-32-bytes"]) {
    await assert.rejects(
      getSteamMatchCredentialsForUser(userId, invalidKey, fixture.database),
      { code: "steam_match_credentials_encryption_not_configured" },
    );
  }
  await assert.rejects(
    getSteamMatchCredentialsForUser(
      userId,
      randomBytes(32).toString("base64"),
      fixture.database,
    ),
    { code: "steam_match_credentials_decryption_failed" },
  );

  const encrypted = fixture.credentials.get(accountId)!.encrypted;
  encrypted.authTag[0] ^= 1;
  await assert.rejects(
    getSteamMatchCredentialsForUser(userId, encryptionKey, fixture.database),
    (error: unknown) => {
      assert.ok(error instanceof SteamMatchCredentialsError);
      assert.equal(error.code, "steam_match_credentials_decryption_failed");
      assert.equal(
        String(error).includes("protected-auth-code"),
        false,
      );
      assert.equal(
        String(error).includes("CSGO-protected-token"),
        false,
      );
      return true;
    },
  );
});
