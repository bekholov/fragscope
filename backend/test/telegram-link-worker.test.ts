import assert from "node:assert/strict";
import test from "node:test";
import { inspect } from "node:util";
import {
  TelegramBotApiError,
  logWorkerError,
  telegramApiRequest,
} from "../src/highlights/telegramLinkWorker.js";
import { consumeTelegramLinkCode } from "../src/highlights/telegramLinking.js";

const botToken = "test-bot-token";

test("Telegram getUpdates returns the official result array", async () => {
  let requestBody: unknown;
  const updates = [
    { update_id: 501, message: { text: "/start first" } },
    { update_id: 502, message: { text: "/start second" } },
  ];

  const result = await telegramApiRequest<typeof updates>(
    botToken,
    "getUpdates",
    { offset: 500, timeout: 20, allowed_updates: ["message"] },
    async (_input, init) => {
      assert.equal(init?.method, "POST");
      requestBody = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({ ok: true, result: updates }), {
        status: 200,
      });
    },
  );

  assert.deepEqual(result, updates);
  assert.deepEqual(requestBody, {
    offset: 500,
    timeout: 20,
    allowed_updates: ["message"],
  });
});

test("Telegram API errors preserve safe status details without logging tokens or URLs", async () => {
  const response = {
    ok: false,
    error_code: 429,
    description:
      `Too many requests for ${botToken} at https://api.telegram.org/bot${botToken}/getUpdates`,
  };

  let apiError: TelegramBotApiError | null = null;
  await assert.rejects(
    telegramApiRequest(
      botToken,
      "getUpdates",
      { offset: 0 },
      async () => new Response(JSON.stringify(response), { status: 200 }),
    ),
    (error: unknown) => {
      assert.ok(error instanceof TelegramBotApiError);
      assert.equal(error.httpStatus, 200);
      assert.equal(error.telegramErrorCode, 429);
      assert.match(error.description ?? "", /Too many requests/);
      assert.doesNotMatch(error.description ?? "", new RegExp(botToken));
      assert.doesNotMatch(error.description ?? "", /https?:\/\/api\.telegram\.org/);
      apiError = error;
      return true;
    },
  );

  const output: unknown[][] = [];
  const originalError = console.error;
  console.error = (...args) => {
    output.push(args);
  };
  try {
    logWorkerError("telegram_link_worker_get_updates", apiError, botToken);
  } finally {
    console.error = originalError;
  }
  assert.equal(output.length, 1);
  const completeOutput = inspect(output, {
    colors: false,
    depth: null,
    showHidden: true,
  });
  assert.match(completeOutput, /"http_status":200/);
  assert.match(completeOutput, /"telegram_error_code":429/);
  assert.doesNotMatch(completeOutput, new RegExp(botToken));
  assert.doesNotMatch(completeOutput, /api\.telegram\.org/i);
});

test("Telegram link-attempt update explicitly types the reused count parameter", async () => {
  const statements: string[] = [];
  const database = {
    async connect() {
      return {
        async query(sql: string) {
          statements.push(sql);
          if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") {
            return { rows: [], rowCount: 0 };
          }
          if (sql.includes("INSERT INTO telegram_link_attempts")) {
            return { rows: [], rowCount: 0 };
          }
          if (sql.includes("SELECT window_started_at, attempt_count, blocked_until")) {
            return {
              rows: [{
                window_started_at: new Date(),
                attempt_count: 0,
                blocked_until: null,
              }],
              rowCount: 1,
            };
          }
          if (sql.includes("UPDATE telegram_link_attempts")) {
            return { rows: [], rowCount: 1 };
          }
          if (sql.includes("FROM telegram_link_codes")) {
            return { rows: [], rowCount: 0 };
          }
          throw new Error("Unexpected SQL statement");
        },
        release() {},
      };
    },
  };

  assert.equal(
    await consumeTelegramLinkCode(
      "123456789",
      "A".repeat(43),
      null,
      database,
    ),
    "invalid_code",
  );
  const attemptUpdate = statements.find((sql) =>
    sql.includes("UPDATE telegram_link_attempts")
  );
  assert.ok(attemptUpdate);
  assert.match(attemptUpdate, /attempt_count = \$3::integer/);
  assert.match(attemptUpdate, /WHEN \$3::integer >= \$4::integer/);
});
