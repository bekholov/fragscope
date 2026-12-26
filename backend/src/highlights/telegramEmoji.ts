// Puts Nishon's own emoji in place of the ordinary ones in a message. Telegram
// shows them only while the bot's owner has Premium, so the plain message is
// always kept for a second try (telegramApi.ts).
import { botEmojiIds } from "./telegramEmojiIds.js";

const bare = (emoji: string) => emoji.replace("\ufe0f", "");
const ids = new Map(Object.entries(botEmojiIds).map(([emoji, id]) => [bare(emoji), id]));
const one = `(${[...ids.keys()].join("|")})\\ufe0f?(?!\\u200d)`;
const everywhere = new RegExp(one, "gu");
const leading = new RegExp(`^${one}\\s*(?=\\S)`, "u");
// Links, code and attributes keep the ordinary emoji: no entity may stand there.
const untouched = /(<(?:a|code|pre)\b[\s\S]*?<\/(?:a|code|pre)>|<[^>]*>)/;

const html = (text: string): string => text.split(untouched).map((part, index) =>
  index % 2 ? part : part.replace(everywhere, (emoji, name: string) =>
    `<tg-emoji emoji-id="${ids.get(name)}">${emoji}</tg-emoji>`)
).join("");

type Fields = Record<string, unknown>;
const isFields = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function withText(fields: Fields): Fields {
  const changed = { ...fields };
  if (fields.parse_mode !== "HTML") return changed;
  for (const key of ["text", "caption"]) {
    if (typeof changed[key] === "string") changed[key] = html(changed[key]);
  }
  return changed;
}

const button = (item: unknown): unknown => {
  if (!isFields(item) || typeof item.text !== "string") return item;
  const found = leading.exec(item.text);
  return found
    ? { ...item, text: item.text.slice(found[0].length), icon_custom_emoji_id: ids.get(found[1]) }
    : item;
};

/** The same message with Nishon's emoji, or null when it has none. */
export function withNishonEmoji(payload: Fields): Fields | null {
  if (ids.size === 0) return null;
  const changed = withText(payload);
  if (isFields(changed.media)) changed.media = withText(changed.media);
  const markup = changed.reply_markup;
  if (isFields(markup) && Array.isArray(markup.inline_keyboard)) {
    changed.reply_markup = {
      ...markup,
      inline_keyboard: markup.inline_keyboard.map((row: unknown) =>
        Array.isArray(row) ? row.map(button) : row),
    };
  }
  return JSON.stringify(changed) === JSON.stringify(payload) ? null : changed;
}
