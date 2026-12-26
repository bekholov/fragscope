export type DeviceFacts = {
  userAgent: string;
  hardwareConcurrency?: number;
  deviceMemory?: number;
};

/** Phones where blurring what is behind a button would make scrolling stutter. */
export function isSlowDevice({ userAgent, hardwareConcurrency, deviceMemory }: DeviceFacts): boolean {
  if (!/Android/.test(userAgent)) return false;
  // Telegram writes its own rating of the phone: "...; SDK 29; LOW)".
  if (/Telegram-Android\/[^)]*;\s*LOW\)/.test(userAgent)) return true;
  return (hardwareConcurrency ?? 8) <= 4 || (deviceMemory ?? 8) <= 2;
}

/** Such phones get the same look with a solid ground (see --glass in index.css). */
export function markSlowDevice(): void {
  document.documentElement.classList.toggle("is-slow", isSlowDevice(navigator));
}
