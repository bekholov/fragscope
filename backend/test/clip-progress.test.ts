import assert from "node:assert/strict";
import test from "node:test";
import { describeClipProgress, type ClipProgressRow } from "../src/highlights/clipProgress.js";
import { appLanguages } from "../src/highlights/momentText.js";
import { clipProgressScreen } from "../src/highlights/telegramBot.js";
import { oneAtATime } from "../src/highlights/telegramLinkWorker.js";
import { progressMessageScreen, type ProgressMessage } from "../src/highlights/telegramProgress.js";

const row = (values: Partial<ClipProgressRow>): ClipProgressRow => ({
  moment_id: "m", status: "processing", stage: "capture", usual_seconds: 240,
  running_seconds: 0, waited_seconds: 0, ahead: 0, front_seconds: null, ...values,
});
const message: ProgressMessage = {
  telegramUserId: "42", messageId: 7, isPhoto: false, shownText: "", userId: "u", momentId: "m",
  language: "uz", sendsClips: true, momentType: "ace", mapName: "de_ancient", roundNumber: 10,
  killCount: 5, headshotCount: 2, renderStatus: "processing", errorCode: null, deliveryStatus: null,
};

test("remaining time comes from recent clips and is dropped when it runs over", () => {
  assert.deepEqual(describeClipProgress(row({ running_seconds: 70 })),
    { step: "record", ahead: 0, minutesLeft: 3 });
  assert.deepEqual(describeClipProgress(row({ stage: "encoding", running_seconds: 200 })),
    { step: "design", ahead: 0, minutesLeft: 1 });
  assert.equal(describeClipProgress(row({ stage: "validating" })).step, "finish");
  assert.deepEqual(describeClipProgress(row({ stage: "publishing", running_seconds: 5 })),
    { step: "finish", ahead: 0, minutesLeft: 1 });
  assert.equal(describeClipProgress(row({ running_seconds: 241 })).minutesLeft, null);
});

test("a waiting clip counts the ones in front of it", () => {
  const queued = (values: Partial<ClipProgressRow>) =>
    describeClipProgress(row({ status: "queued", ...values }));
  assert.deepEqual(queued({}), { step: "queue", ahead: 0, minutesLeft: 4 });
  assert.deepEqual(queued({ ahead: 2, front_seconds: 120, waited_seconds: 500 }),
    { step: "queue", ahead: 2, minutesLeft: 10 });
  // Put off for two minutes, because the recorder is busy with a game.
  assert.equal(queued({ waited_seconds: -120 }).minutesLeft, 6);
  // Nothing is being recorded and nobody takes it.
  assert.equal(queued({ waited_seconds: 121 }).minutesLeft, null);
});

test("the steps read well in every language and never show a percentage", () => {
  for (const language of appLanguages) {
    for (const step of ["queue", "record", "design", "finish"] as const) {
      for (const minutesLeft of [null, 1, 3]) {
        const { text } = clipProgressScreen(message, { step, ahead: 2, minutesLeft }, language, false);
        assert.doesNotMatch(text, /%|undefined|null/);
        assert.equal(text.match(/✅|⏳|🎥|🎨|📤|▫️/gu)?.length, 4);
      }
    }
  }
  const { text } = clipProgressScreen(message, { step: "queue", ahead: 2, minutesLeft: 9 }, "uz", true);
  assert.match(text, /Oldingizda 2 ta klip bor/);
});

test("a progress message ends with the clip or the reason there is none", () => {
  const progress = { step: "record" as const, ahead: 0, minutesLeft: 2 };
  assert.equal(progressMessageScreen(message, progress)?.finished, false);
  const sending = progressMessageScreen(
    { ...message, renderStatus: "completed", deliveryStatus: "processing" }, null);
  assert.equal(sending?.finished, false);
  assert.match(sending?.screen.text ?? "", /📤 <b>Sizga yuborilmoqda/);
  const sent = progressMessageScreen(
    { ...message, renderStatus: "completed", deliveryStatus: "sent" }, null);
  assert.equal(sent?.finished, true);
  assert.match(sent?.screen.text ?? "", /Klip tayyor, pastda/);
  assert.match(progressMessageScreen({ ...message, renderStatus: "completed" }, null)?.screen.text ?? "",
    /«Kliplarim»dan olasiz/);
  const failed = progressMessageScreen({ ...message, renderStatus: "failed", errorCode: "x" }, null);
  assert.equal(failed?.finished, true);
  assert.match(failed?.screen.text ?? "", /Klip chiqmadi/);
  assert.equal(progressMessageScreen({ ...message, renderStatus: null }, null), null);
});

test("bot work runs one at a time, also after a failure", async () => {
  const inTurn = oneAtATime();
  const order: number[] = [];
  const slow = inTurn(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10));
    order.push(1);
    throw new Error("x");
  });
  const next = inTurn(async () => { order.push(2); });
  await assert.rejects(slow);
  await next;
  assert.deepEqual(order, [1, 2]);
});
