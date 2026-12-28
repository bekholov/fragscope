import type { Translations } from "../i18n/types";

/** Why a clip was not started, in the person's words. */
export function clipErrorText(error: unknown, t: Translations): string {
  const code = error instanceof Error ? error.message : "CLIP_CREATE_FAILED";
  const known: Record<string, string> = {
    capture_adapter_not_configured: t.clipErrorUnavailable,
    monthly_highlight_limit_reached: t.clipErrorMonthlyLimit,
    clip_day_limit_reached: t.clipErrorDayLimit,
    clip_two_day_limit_reached: t.clipErrorTwoDayLimit,
    video_storage_limit_reached: t.clipErrorAllKept,
    monthly_highlight_limit_short: t.clipErrorLimitShort,
    subscription_required: t.subscriptionRequired,
    clips_paused: t.clipErrorPaused,
    account_blocked: t.signInBlocked,
    demo_expired: t.clipDemoExpired,
  };
  return known[code] ?? `${t.clipCreateError} (${code})`;
}
