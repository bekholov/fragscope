import assert from "node:assert/strict";
import test from "node:test";
import { botEmoji } from "../src/brand/botEmoji.js";
import { telegramApiRequest } from "../src/highlights/telegramApi.js";
import { withNishonEmoji } from "../src/highlights/telegramEmoji.js";
import { botEmojiIds } from "../src/highlights/telegramEmojiIds.js";

const message = {
  chat_id: "1", parse_mode: "HTML", text: "<b>🎁 Sovg‘a</b> <code>🎁</code> 👇",
  reply_markup: { inline_keyboard: [[
    { text: "⚙️ Sozlamalar", callback_data: "settings" }, { text: "‹ Menyu", callback_data: "home" },
  ]] },
};

test("every drawn emoji has an id", () => {
  assert.deepEqual(Object.keys(botEmojiIds), [...botEmoji.keys()]);
});

test("texts and buttons get Nishon's emoji, code and plain texts do not", () => {
  const changed = withNishonEmoji(message);
  assert.equal(
    changed?.text,
    `<b><tg-emoji emoji-id="${botEmojiIds["🎁"]}">🎁</tg-emoji> Sovg‘a</b> <code>🎁</code> 👇`,
  );
  assert.deepEqual(changed?.reply_markup, { inline_keyboard: [[
    { text: "Sozlamalar", callback_data: "settings", icon_custom_emoji_id: botEmojiIds["⚙️"] },
    { text: "‹ Menyu", callback_data: "home" },
  ]] });
  assert.equal(withNishonEmoji({ chat_id: "1", text: "🎁" }), null);
  const plain = { media: { type: "photo", caption: "✅", parse_mode: "HTML" } };
  assert.match(JSON.stringify(withNishonEmoji(plain)), /tg-emoji/);
  assert.equal(plain.media.caption, "✅", "the plain message stays for a second try");
});

test("a message refused with Nishon's emoji goes with ordinary ones", async () => {
  const sent: string[] = [];
  const answer = (description: string): typeof fetch => async (_url, init) => {
    sent.push(String(init?.body));
    return sent.length === 1
      ? Response.json({ ok: false, error_code: 400, description }, { status: 400 })
      : Response.json({ ok: true, result: {} });
  };
  await telegramApiRequest("1:token", "sendMessage", message, answer("Bad Request: DOCUMENT_INVALID"));
  assert.match(sent[0], /tg-emoji/);
  assert.deepEqual(JSON.parse(sent[1]), message);

  sent.length = 0;
  await assert.rejects(telegramApiRequest(
    "1:token", "editMessageText", message, answer("Bad Request: message is not modified"),
  ));
  assert.equal(sent.length, 1);
});
