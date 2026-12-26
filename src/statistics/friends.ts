import type { Friend, FriendMetric } from "./api";

export function metricText(metric: FriendMetric, value: number | null): string {
  if (value === null) return "—";
  if (metric === "rating" || metric === "kd") return value.toFixed(2);
  if (metric === "adr") return value.toFixed(1);
  return metric === "clutches" ? String(value) : `${value}%`;
}

export const initial = (name: string | null): string =>
  ([...(name ?? "")].find((sign) => /[\p{L}\p{N}]/u.test(sign)) ?? "?").toUpperCase();

/** Those with enough matches together, and those still on the way. */
export function splitFriends(friends: Friend[]) {
  return {
    compared: friends.filter((friend) => friend.comparison !== null),
    waiting: friends.filter((friend) => friend.comparison === null),
  };
}
