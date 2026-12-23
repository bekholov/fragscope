import assert from "node:assert/strict";
import test from "node:test";
import { parseBackendConfig } from "../src/config.js";

const developmentConfig = {
  DATABASE_URL: "postgresql://user:pass@127.0.0.1:5432/fragscope",
  FRONTEND_ORIGIN: "http://localhost:5173",
  SESSION_SECRET: "development-secret-for-local-test-only",
  STEAM_REALM: "http://localhost:4000",
  STEAM_RETURN_URL: "http://localhost:4000/api/auth/steam/callback",
};

const productionConfig = {
  ...developmentConfig,
  NODE_ENV: "production",
  DATABASE_URL: "postgresql://user:pass@db.fragscope.example:5432/fragscope",
  FRONTEND_ORIGIN: "https://app.fragscope.com",
  SESSION_SECRET: "G7!pM2#vR8@qL4$wZ9^xC6&nA3*eT5!k",
  STEAM_REALM: "https://app.fragscope.com",
  STEAM_RETURN_URL: "https://app.fragscope.com/api/auth/steam/callback",
};

test("accepts development localhost origins and default proxy trust", () => {
  const config = parseBackendConfig({
    ...developmentConfig,
    STEAM_MATCH_HISTORY_ENCRYPTION_KEY: "",
    CS2_CAPTURE_ADAPTER_VERSION: "",
  });
  assert.equal(config.TRUST_PROXY, false);
  assert.equal(config.FRONTEND_ORIGIN, developmentConfig.FRONTEND_ORIGIN);
  assert.equal(config.STEAM_MATCH_HISTORY_ENCRYPTION_KEY, undefined);
  assert.equal(config.CS2_CAPTURE_ADAPTER_VERSION, undefined);
  assert.equal(config.DATABASE_SSL_MODE, "disable");
});

test("selects explicit database SSL modes with a verified production default", () => {
  assert.equal(parseBackendConfig(productionConfig).DATABASE_SSL_MODE, "verify");
  assert.equal(parseBackendConfig({
    ...productionConfig,
    DATABASE_URL: "postgresql://user:pass@dpg-abcdef012345-a:5432/fragscope",
    DATABASE_SSL_MODE: "disable",
  }).DATABASE_SSL_MODE, "disable");
  assert.equal(parseBackendConfig({
    ...developmentConfig,
    DATABASE_SSL_MODE: "verify",
  }).DATABASE_SSL_MODE, "verify");
  assert.throws(() => parseBackendConfig({
    ...productionConfig,
    DATABASE_SSL_MODE: "no-verify",
  }));
});

test("allows production plaintext only for Render internal PostgreSQL hostnames", () => {
  for (const databaseUrl of [
    productionConfig.DATABASE_URL,
    "postgresql://user:pass@dpg-abcdef012345-a.oregon-postgres.render.com:5432/fragscope",
    "postgresql://user:pass@dpg-abcdef012345-a.example.com:5432/fragscope",
    "postgresql://user:pass@dpg--a:5432/fragscope",
    "postgresql://user:pass@dpg-abcdef012345-a:5432/fragscope?host=external.example.com",
    "postgresql://user:pass@dpg-abcdef012345-a:5432/fragscope?%68ost=external.example.com",
    "not-a-url",
  ]) {
    assert.throws(() => parseBackendConfig({
      ...productionConfig,
      DATABASE_URL: databaseUrl,
      DATABASE_SSL_MODE: "disable",
    }), (error: unknown) => {
      assert(error instanceof Error);
      assert.match(error.message, /DATABASE_SSL_MODE/);
      assert.equal(error.message.includes(databaseUrl), false);
      assert.doesNotMatch(error.message, /user|pass|external\.example\.com/);
      return true;
    });
  }
});

test("rejects database URL SSL parameters that could override the selected mode", () => {
  for (const parameter of [
    "ssl=0", "ssl=no-verify", "sslmode=disable", "sslmode=no-verify",
    "sslcert=cert", "sslkey=key", "sslrootcert=ca",
    "sslnegotiation=direct", "uselibpqcompat=true",
  ]) {
    assert.throws(() => parseBackendConfig({
      ...productionConfig,
      DATABASE_URL: `${productionConfig.DATABASE_URL}?${parameter}`,
    }), /DATABASE_URL/);
  }
  assert.throws(() => parseBackendConfig({
    ...productionConfig,
    DATABASE_URL: "postgresql://user:pass@/fragscope?sslmode=disable",
  }), /DATABASE_URL/);
  assert.throws(() => parseBackendConfig({
    ...productionConfig,
    DATABASE_URL: "postgresql://user:pass@dpg-abcdef012345-a:5432/fragscope?sslmode=require",
    DATABASE_SSL_MODE: "disable",
  }), /DATABASE_URL/);
  assert.doesNotThrow(() => parseBackendConfig({
    ...productionConfig,
    DATABASE_URL: `${productionConfig.DATABASE_URL}?application_name=fragscope`,
  }));
});

test("requires public HTTPS URLs and a non-placeholder production secret", () => {
  assert.throws(() => parseBackendConfig({
    ...productionConfig,
    FRONTEND_ORIGIN: "http://app.fragscope.com",
  }));
  assert.throws(() => parseBackendConfig({
    ...productionConfig,
    SESSION_SECRET: "replace-with-a-long-random-development-secret",
  }));
  assert.throws(() => parseBackendConfig({
    ...productionConfig,
    STEAM_RETURN_URL: "https://other.fragscope.com/api/auth/steam/callback",
  }));
});

test("accepts explicit trusted proxy CIDRs but rejects trust-all in production", () => {
  const config = parseBackendConfig({
    ...productionConfig,
    TRUST_PROXY: "10.0.0.0/8,192.168.1.10",
  });
  assert.deepEqual(config.TRUST_PROXY, ["10.0.0.0/8", "192.168.1.10"]);
  assert.throws(() => parseBackendConfig({
    ...productionConfig,
    TRUST_PROXY: "true",
  }));
  assert.throws(() => parseBackendConfig({
    ...productionConfig,
    TRUST_PROXY: "10.0.0.0/99",
  }));
});

test("requires startup secrets and validates any configured credential key", () => {
  assert.throws(() => parseBackendConfig({
    ...productionConfig,
    DATABASE_URL: "",
  }));
  assert.throws(() => parseBackendConfig({
    ...productionConfig,
    SESSION_SECRET: undefined,
  }));
  assert.throws(() => parseBackendConfig({
    ...productionConfig,
    STEAM_MATCH_HISTORY_ENCRYPTION_KEY: "not-a-valid-key",
  }));

  const key = Buffer.alloc(32, 7).toString("base64");
  assert.equal(
    parseBackendConfig({
      ...productionConfig,
      STEAM_MATCH_HISTORY_ENCRYPTION_KEY: key,
    }).STEAM_MATCH_HISTORY_ENCRYPTION_KEY,
    key,
  );
});

test("configuration errors identify fields without echoing secret values", () => {
  const secret = "G7!pM2#vR8@qL4$wZ9^xC6&nA3*eT5!k";
  assert.throws(
    () => parseBackendConfig({
      ...productionConfig,
      SESSION_SECRET: secret,
      STEAM_REALM: "http://localhost:4000",
    }),
    (error: unknown) => {
      assert(error instanceof Error);
      assert.match(error.message, /STEAM_REALM/);
      assert.doesNotMatch(error.message, new RegExp(secret));
      return true;
    },
  );
});
