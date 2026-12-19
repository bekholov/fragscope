import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { validateTelegramInitData } from "../src/auth/telegram.js";

test("rejects Telegram initData with an invalid signature", () => {
  assert.equal(
    validateTelegramInitData("auth_date=1&user=%7B%22id%22%3A1%7D&hash=bad", "token"),
    null,
  );
});

test("accepts valid Telegram initData", () => {
  const params = new URLSearchParams();
  params.set("auth_date", String(Math.floor(Date.now() / 1000)));
  params.set("user", JSON.stringify({ id: 12345, first_name: "Test" }));

  const sorted = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
  const secretKey = createHmac("sha256", "WebAppData")
    .update("token")
    .digest();
  const hash = createHmac("sha256", secretKey)
    .update(sorted)
    .digest("hex");
  params.set("hash", hash);

  const result = validateTelegramInitData(params.toString(), "token");
  assert.equal(result?.user?.id, 12345);
});
