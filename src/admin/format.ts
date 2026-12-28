import type { LogEntry, Problem, ProblemKind, ServiceName, SwitchName } from "./api";

const months = [
  "yanvar", "fevral", "mart", "aprel", "may", "iyun",
  "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr",
];

// "2026-12-24" as "24-dekabr".
export function dayName(day: string): string {
  const [, month, date] = day.split("-").map(Number);
  return `${date}-${months[month - 1]}`;
}

export function ago(minutes: number): string {
  if (minutes < 1) return "hozirgina";
  if (minutes < 60) return `${minutes} daqiqa oldin`;
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)} soat oldin`;
  return `${Math.floor(minutes / (60 * 24))} kun oldin`;
}

export function agoFrom(date: string, now = Date.now()): string {
  return ago(Math.max(0, Math.floor((now - Date.parse(date)) / 60_000)));
}

export function gigabytes(bytes: number): string {
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

const momentNames: Record<string, string> = {
  single_kill: "Bitta kill",
  double_kill: "Double kill",
  triple_kill: "Triple kill",
  quad_kill: "Quad kill",
  ace: "ACE",
  awp_multi_kill: "AWP multi-kill",
  ak47_multi_kill: "AK-47 multi-kill",
  headshot_streak: "Headshot seriyasi",
  noscope: "Noscope",
  blind_kill: "Ko‘r holatda kill",
  wallbang: "Devor orqali kill",
  smoke_kill: "Tutun orqali kill",
};

export function momentName(type: string): string {
  const clutch = type.match(/^clutch_1v(\d)$/);
  return clutch ? `1 ga ${clutch[1]} clutch` : momentNames[type] ?? type;
}

// Only errors the owner can act on get words. Others keep their code.
const errorNames: Record<string, string> = {
  capture_game_already_running: "CS2 ochiq turgan edi. Uni yopib, qayta urining.",
  capture_adapter_not_configured: "Klip yozish sozlanmagan.",
  demo_expired: "Demo eskirgan, undan endi klip yozib bo‘lmaydi.",
  retry_limit_exceeded: "Hamma urinishlar muvaffaqiyatsiz tugadi.",
  monthly_highlight_limit_reached: "Foydalanuvchining oylik limiti tugagan.",
  clip_day_limit_reached: "Foydalanuvchining kunlik limiti tugagan.",
  clip_two_day_limit_reached: "Foydalanuvchining 2 kunlik limiti tugagan.",
  monthly_highlight_limit_short: "Ikkita video uchun limiti yetmaydi.",
  subscription_required: "Foydalanuvchida faol tarif yo‘q.",
  clip_boundaries_unavailable: "Bu momentning klip chegarasi yo‘q.",
  render_job_not_retryable: "Bu klip allaqachon qayta navbatda.",
  render_job_not_found: "Bu klip topilmadi.",
  telegram_video_exceeds_limit: "Klip 49 MB dan katta.",
  problem_not_found: "Bu muammo allaqachon hal bo‘lgan. Sahifani yangilang.",
  clip_already_started: "Bu klip yozila boshlagan, endi bekor qilib bo‘lmaydi.",
  cannot_block_owner: "Panel egasini bloklab bo‘lmaydi.",
  clips_paused: "Klip yaratish sozlamalarda o‘chirilgan.",
  account_blocked: "Bu foydalanuvchi bloklangan.",
  rendering_disabled: "Foydalanuvchining tarifida klip yozish yo‘q.",
  video_storage_limit_reached: "Foydalanuvchining klip joyi to‘lgan.",
  video_storage_unavailable: "Kliplar ombori javob bermadi.",
  render_process_timeout: "Klip yozish juda cho‘zilib, to‘xtatildi.",
  capture_output_missing: "CS2 video fayl bermadi.",
  invalid_or_corrupt_demo: "Demo fayl buzilgan.",
  invalid_demo_format: "Demo fayl buzilgan.",
  demo_processing_failed: "Demoni tahlil qilishda xato bo‘ldi.",
  parser_timeout: "Demo tahlili juda cho‘zilib, to‘xtatildi.",
  demo_download_failed: "Demoni yuklab bo‘lmadi.",
  demo_source_unavailable: "Demo manbasi javob bermadi.",
  demo_file_not_found: "Demo fayl topilmadi.",
  upload_part_unavailable: "Yuklangan faylning bir qismi topilmadi.",
  capture_steam_not_running: "Klip kompyuterida Steam yopiq. Ochilishi bilan klip o‘zi yoziladi.",
  capture_steam_not_signed_in: "Klip kompyuterida Steam akkauntiga kirilmagan. Kirsangiz, klip o‘zi yoziladi.",
  capture_recording_failed: "CS2 klipni yozib ulgurmadi.",
  demo_steam_not_running: "Demo yuklaydigan kompyuterda Steam ochiq emas.",
  demo_steam_not_signed_in: "Demo yuklaydigan kompyuterda Steam akkauntiga kirilmagan.",
  steam_unavailable: "Steam vaqtincha javob bermayapti.",
  steam_rate_limited: "Steamga juda ko‘p so‘rov yuborildi, biroz kuting.",
  steam_access_denied: "Steam kodni qabul qilmadi: foydalanuvchi kodini yangilashi kerak.",
  steam_match_code_rejected: "Match kodi noto‘g‘ri: foydalanuvchi uni yangilashi kerak.",
  telegram_chat_unavailable: "Foydalanuvchi botni bloklagan yoki suhbatni o‘chirgan.",
  telegram_network_error: "Telegram bilan aloqa uzildi.",
  telegram_temporarily_unavailable: "Telegram vaqtincha javob bermadi.",
  telegram_video_unavailable: "Klip fayli topilmadi.",
  csrf: "Sahifani yangilab, qayta urining.",
  sign_in_required: "Saytga qayta kiring.",
  network: "Server bilan aloqa yo‘q. Internetni tekshiring.",
};

export function errorName(code: string | null): string {
  return code ? errorNames[code] ?? `Xato kodi: ${code}` : "Sababi yozilmagan.";
}

export const serviceNames: Record<ServiceName, { title: string; job: string }> = {
  bot: { title: "Telegram bot", job: "Odamlarga javob beradi" },
  sender: { title: "Klip yuboruvchi", job: "Tayyor klip va hisobotlarni Telegramga yuboradi" },
  parser: { title: "Demo tahlilchi", job: "Demodan momentlarni topadi" },
  finder: { title: "Match topuvchi", job: "Steamdan yangi match va demolarni oladi" },
  recorder: { title: "Klip yozuvchi", job: "CS2 orqali video yozadi" },
  steam: { title: "Steam", job: "Klip kompyuterida ochiq va akkauntga kirilgan bo‘lishi kerak" },
};

export const problemKindName: Record<ProblemKind, string> = {
  clip: "Klip yozilmadi",
  analysis: "Demo tahlil qilinmadi",
  download: "Demo yuklanmadi",
  delivery: "Telegramga yuborilmadi",
  sync: "Match topilmadi",
  upload: "Yuklangan demo olinmadi",
};

export const switchNames: Record<SwitchName, { title: string; off: string }> = {
  sign_ups: {
    title: "Yangi odamlarni qabul qilish",
    off: "O‘chirilsa, faqat avval ro‘yxatdan o‘tganlar kira oladi.",
  },
  clips: {
    title: "Klip yaratish",
    off: "O‘chirilsa, yangi klip navbatga tushmaydi. Navbatdagilari yoziladi.",
  },
  auto_clips: {
    title: "Yangi odamga sovg‘a klip",
    off: "O‘chirilsa, sovg‘a yozilmaydi. Qayta yoqilsa, keyingi matchidan beriladi.",
  },
  demo_uploads: {
    title: "Demo faylni saytga yuklash",
    off: "O‘chirilsa, FACEIT va boshqa demo fayllar qabul qilinmaydi.",
  },
  match_search: {
    title: "Steamdan yangi match qidirish",
    off: "O‘chirilsa, yangi matchlar qidirilmaydi. Yoqilganda qolganlari topiladi.",
  },
  plus: {
    title: "Plus tarifi va yangi limitlar",
    off: "Yoqilsa, bepul tarif 2 kunda 1 klip va 500 MB, Plus kuniga 10 klip va 15 GB bo‘ladi. O‘chirilsa, hammada oylik limit qoladi.",
  },
};

// Trying again cannot help with these.
const finalCodes = new Set(["demo_expired", "clip_boundaries_unavailable", "telegram_video_exceeds_limit"]);

export function canRetry(problem: Pick<Problem, "kind" | "code">): boolean {
  return problem.kind !== "upload" && !finalCodes.has(problem.code ?? "");
}

// "Triple kill, mirage, 7-raund"
export function momentPlace(
  item: { momentType: string | null; mapName: string | null; roundNumber: number | null },
): string {
  const map = item.mapName?.replace(/^(de|cs|ar)_/, "");
  return [
    item.momentType && momentName(item.momentType),
    map && map[0].toUpperCase() + map.slice(1),
    item.roundNumber !== null && `${item.roundNumber}-raund`,
  ].filter(Boolean).join(", ");
}

export function logText({ action, subject }: Pick<LogEntry, "action" | "subject">): string {
  const name = subject ?? "ismsiz foydalanuvchi";
  const problem = problemKindName[subject as ProblemKind] ?? subject;
  const part = switchNames[subject as SwitchName]?.title ?? subject;
  switch (action) {
    case "problem_retried": return `Qayta boshlandi: ${problem}`;
    case "problem_hidden": return `Yopildi: ${problem}`;
    case "clip_cancelled": return "Klip navbatdan olindi";
    case "user_blocked": return `Bloklandi: ${name}`;
    case "user_unblocked": return `Blokdan chiqarildi: ${name}`;
    case "plan_changed": return `Tarif almashtirildi: ${name}`;
    case "bonus_added": return `Qo‘shimcha klip berildi: ${name}`;
    case "switched_on": return `Yoqildi: ${part}`;
    case "switched_off": return `O‘chirildi: ${part}`;
    case "notice_shown": return `E’lon ko‘rsatildi: ${subject ?? ""}`;
    case "notice_hidden": return "E’lon yashirildi";
    default: return action;
  }
}
