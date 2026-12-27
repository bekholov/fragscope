import type { AppLanguage } from "../../miniapp/api";

const uz = {
  title: "Klip sozlamalari",
  round: (n: number) => `${n}-raund`,
  kills: "Killar",
  killCount: (n: number) => n === 1 ? "1 ta" : `${n} ta, hammasi bitta klipda`,
  format: "Video turi",
  wide: "Oddiy",
  vertical: "TikTok",
  both: "Ikkalasi",
  cost: (n: number): string => n === 1
    ? "Limitdan 1 ta klip ketadi."
    : "2 ta video tayyorlanadi, limitdan 2 ta klip ketadi.",
  sound: "O‘yin ovozi",
  always: "Doim bor",
  voices: "Sheriklar ovozi",
  off: "Klipda faqat o‘yin ovozi bo‘ladi.",
  on: "Sheriklaringiz gapi eshitiladi. Klipni ulashsangiz, uni boshqalar ham eshitadi.",
  none: "Steam sheriklar ovozini yozib olmaydi, shuning uchun bu klipda bo‘lmaydi.",
  create: "Klip yaratish",
  cancel: "Bekor qilish",
};

/** What the person chose; both formats count as two clips. */
export type ClipChoice = { voices: boolean; format: "wide" | "vertical" | "both" };

export type ClipSettingsText = typeof uz;

const ru: ClipSettingsText = {
  title: "Настройки клипа",
  kills: "Убийства",
  round: (n) => `раунд ${n}`,
  killCount: (n) => n === 1 ? "1" : `${n}, все в одном клипе`,
  format: "Тип видео",
  wide: "Обычный",
  vertical: "TikTok",
  both: "Оба",
  cost: (n) => n === 1
    ? "Из лимита уйдёт 1 клип."
    : "Будет 2 видео, из лимита уйдёт 2 клипа.",
  sound: "Звук игры",
  always: "Всегда есть",
  voices: "Голоса союзников",
  off: "В клипе будет только звук игры.",
  on: "Союзников будет слышно. Если поделитесь клипом, их услышат и другие.",
  none: "Steam не записывает голоса союзников, поэтому в этом клипе их не будет.",
  create: "Создать клип",
  cancel: "Отмена",
};

const en: ClipSettingsText = {
  title: "Clip settings",
  kills: "Kills",
  round: (n) => `round ${n}`,
  killCount: (n) => n === 1 ? "1" : `${n}, all in one clip`,
  format: "Video type",
  wide: "Regular",
  vertical: "TikTok",
  both: "Both",
  cost: (n) => n === 1
    ? "Uses 1 clip of your limit."
    : "Makes 2 videos and uses 2 clips of your limit.",
  sound: "Game sound",
  always: "Always on",
  voices: "Teammates’ voices",
  off: "The clip will only have the game’s sound.",
  on: "Your teammates will be heard. If you share the clip, others hear them too.",
  none: "Steam does not record teammates’ voices, so this clip will not have them.",
  create: "Create clip",
  cancel: "Cancel",
};

export const clipSettingsText: Record<AppLanguage, ClipSettingsText> = { uz, ru, en };
