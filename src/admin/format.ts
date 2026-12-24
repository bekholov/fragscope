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
  subscription_required: "Foydalanuvchida faol tarif yo‘q.",
  clip_boundaries_unavailable: "Bu momentning klip chegarasi yo‘q.",
  render_job_not_retryable: "Bu klip allaqachon qayta navbatda.",
  render_job_not_found: "Bu klip topilmadi.",
  telegram_video_exceeds_limit: "Klip 49 MB dan katta.",
  network: "Server bilan aloqa yo‘q. Internetni tekshiring.",
};

export function errorName(code: string | null): string {
  return code ? errorNames[code] ?? `Xato kodi: ${code}` : "Sababi yozilmagan.";
}
