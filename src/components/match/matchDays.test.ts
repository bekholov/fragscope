import { expect, test } from "vitest";
import { matchDays } from "./matchDays";

const now = new Date(2026, 11, 28, 15);
const at = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString();

test("matches are put under the day they were played", () => {
  const matches = [
    { id: "old", date: at(20, 12) },
    { id: "morning", date: at(28, 9) },
    { id: "late", date: at(27, 23) },
    { id: "noon", date: at(28, 12) },
    { id: "new", date: null },
  ];
  const days = matchDays(matches, (match) => match.date, "uz", now)
    .map((day) => [day.name, day.matches.map((match) => match.id)]);
  expect(days).toEqual([
    ["Tayyorlanmoqda", ["new"]],
    ["Bugun", ["noon", "morning"]],
    ["Kecha", ["late"]],
    ["20-dekabr", ["old"]],
  ]);
});
