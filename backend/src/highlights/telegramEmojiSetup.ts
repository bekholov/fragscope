// Uploads Nishon's emoji (src/brand/botEmoji.ts) as a pack owned by the first
// admin and writes their ids to telegramEmojiIds.ts. Run by hand with
// npm run telegram-emoji after changing a drawing. The pack is public.
import { writeFileSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";
import { botEmoji } from "../brand/botEmoji.js";
import { config } from "../config.js";
import {
  telegramApiRequest,
  TelegramBotApiError,
  type TelegramApiMethod,
  type TelegramUpload,
} from "./telegramApi.js";

type Sticker = { file_id: string; emoji?: string; custom_emoji_id?: string };

const token = config.TELEGRAM_BOT_TOKEN;
const owner = Number(config.TELEGRAM_ADMIN_IDS[0]);
if (!token || !owner) throw new Error("TELEGRAM_BOT_TOKEN and TELEGRAM_ADMIN_IDS are required");

const call = async <T>(
  method: TelegramApiMethod,
  payload: Record<string, unknown>,
  upload?: TelegramUpload,
): Promise<T> => {
  for (;;) {
    try {
      return await telegramApiRequest<T>(
        token, method, payload, fetch, AbortSignal.timeout(30_000), upload,
      );
    } catch (error) {
      const wait = error instanceof TelegramBotApiError ? error.retryAfterSeconds : null;
      if (!wait || wait > 60) throw error;
      await new Promise((resolve) => setTimeout(resolve, wait * 1000));
    }
  }
};

const { username } = await call<{ username: string }>("getMe", {});
const name = `nishon_by_${username}`;
const stickers = async (): Promise<Sticker[]> => {
  try {
    return (await call<{ stickers: Sticker[] }>("getStickerSet", { name })).stickers;
  } catch (error) {
    if (error instanceof TelegramBotApiError && /STICKERSET_INVALID/.test(error.description ?? "")) {
      return [];
    }
    throw error;
  }
};

const existing = await stickers();
let index = 0;
for (const [emoji, drawing] of botEmoji) {
  const data = new Resvg(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-50 -50 100 100">${drawing}</svg>`,
    { fitTo: { mode: "width", value: 100 } },
  ).render().asPng();
  const upload = { field: "picture", type: "image/png", data, name: "emoji.png" };
  const sticker = { sticker: "attach://picture", format: "static", emoji_list: [emoji] };
  const old = existing[index];
  if (old) {
    await call("replaceStickerInSet", { user_id: owner, name, old_sticker: old.file_id, sticker }, upload);
  } else if (index === 0) {
    await call("createNewStickerSet", {
      user_id: owner, name, title: "Nishon", sticker_type: "custom_emoji", stickers: [sticker],
    }, upload);
  } else {
    await call("addStickerToSet", { user_id: owner, name, sticker }, upload);
  }
  index += 1;
}

const uploaded = await stickers();
const ids = [...botEmoji.keys()].map((emoji, place) => {
  const id = uploaded[place]?.custom_emoji_id;
  if (!id) throw new Error(`No id for ${emoji}`);
  return `  "${emoji}": "${id}",\n`;
});
writeFileSync(
  new URL("./telegramEmojiIds.ts", import.meta.url),
  `// Written by npm run telegram-emoji.\nexport const botEmojiIds: Record<string, string> = {\n${ids.join("")}};\n`,
);
console.log(`https://t.me/addemoji/${name}: ${ids.length}`);
