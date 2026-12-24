// A plan with this many clips a month has no limit in practice.
const unlimitedFrom = 1_000_000;

export function clipLimitText(limit: number): string {
  return limit >= unlimitedFrom ? "∞" : String(limit);
}
