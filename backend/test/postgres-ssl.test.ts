import assert from "node:assert/strict";
import test from "node:test";
import { parseBackendConfig } from "../src/config.js";

const productionConfig = {
  NODE_ENV: "production",
  DATABASE_URL: "postgresql://test:test@db.example.com:5432/test",
  FRONTEND_ORIGIN: "https://app.fragscope.com",
  SESSION_SECRET: "G7!pM2#vR8@qL4$wZ9^xC6&nA3*eT5!k",
  STEAM_REALM: "https://app.fragscope.com",
  STEAM_RETURN_URL: "https://app.fragscope.com/api/auth/steam/callback",
};

test("database SSL defaults to verified TLS in production", () => {
  assert.equal(parseBackendConfig(productionConfig).DATABASE_SSL_MODE, "verify");
  assert.equal(parseBackendConfig({
    ...productionConfig,
    NODE_ENV: "test",
  }).DATABASE_SSL_MODE, "disable");
  assert.throws(() => parseBackendConfig({
    ...productionConfig,
    DATABASE_SSL_MODE: "no-verify",
  }), /DATABASE_SSL_MODE/);
});

test("production plaintext requires a Render internal hostname", () => {
  const internal = "postgresql://test:test@dpg-abcdef012345-a:5432/test";
  assert.equal(parseBackendConfig({
    ...productionConfig,
    DATABASE_URL: internal,
    DATABASE_SSL_MODE: "disable",
  }).DATABASE_SSL_MODE, "disable");

  for (const databaseUrl of [
    productionConfig.DATABASE_URL,
    "postgresql://test:test@dpg-abcdef012345-a.oregon-postgres.render.com:5432/test",
    "postgresql://test:test@dpg--a:5432/test",
    `${internal}?host=external.example.com`,
    `${internal}?%68ost=external.example.com`,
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
      assert.doesNotMatch(error.message, /test:test|external\.example\.com/);
      return true;
    });
  }
});

test("database URL SSL parameters cannot override the configured mode", () => {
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
  assert.doesNotThrow(() => parseBackendConfig({
    ...productionConfig,
    DATABASE_URL: `${productionConfig.DATABASE_URL}?application_name=fragscope`,
  }));
});
