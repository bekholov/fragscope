import { expect, it } from "vitest";
import { isSlowDevice } from "./slowDevice";

const telegram = (rating: string) =>
  `Mozilla/5.0 (Linux; Android 10; K) Chrome/140.0 Mobile Safari/537.36 Telegram-Android/11.3.3 (Samsung SM-A105F; Android 10; SDK 29; ${rating})`;
const chrome = "Mozilla/5.0 (Linux; Android 10; K) Chrome/140.0 Mobile Safari/537.36";

it("trusts Telegram's own rating of the phone", () => {
  expect(isSlowDevice({ userAgent: telegram("LOW"), hardwareConcurrency: 8, deviceMemory: 4 })).toBe(true);
  expect(isSlowDevice({ userAgent: telegram("HIGH"), hardwareConcurrency: 8, deviceMemory: 8 })).toBe(false);
});

it("goes by cores and memory in other Android browsers", () => {
  expect(isSlowDevice({ userAgent: chrome, hardwareConcurrency: 4, deviceMemory: 4 })).toBe(true);
  expect(isSlowDevice({ userAgent: chrome, hardwareConcurrency: 8, deviceMemory: 2 })).toBe(true);
  expect(isSlowDevice({ userAgent: chrome })).toBe(false);
});

it("leaves iPhones and computers alone, whatever they report", () => {
  expect(isSlowDevice({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)", hardwareConcurrency: 4 })).toBe(false);
  expect(isSlowDevice({ userAgent: "Mozilla/5.0 (Windows NT 10.0)", hardwareConcurrency: 2, deviceMemory: 2 })).toBe(false);
});
