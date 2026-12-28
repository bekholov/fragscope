import type { SubscriptionOverview } from "./statistics/api";

// A plan with this many clips a month has no limit in practice.
const unlimitedFrom = 1_000_000;

export function clipLimitText(limit: number): string {
  return limit >= unlimitedFrom ? "∞" : String(limit);
}

/** What counts now; a server older than the site only knows the month. */
export function clipUsage(overview: SubscriptionOverview | null): NonNullable<SubscriptionOverview["clips"]> {
  return overview?.clips ?? {
    used: overview ? overview.usage.reserved_highlights + overview.usage.completed_highlights : 0,
    limit: overview?.usage.monthly_highlight_limit ?? null,
    window_days: null,
    next_day: null,
  };
}
