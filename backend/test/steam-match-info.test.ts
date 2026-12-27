import assert from "node:assert/strict";
import test from "node:test";
import { playedAt } from "../src/highlights/steamMatchInfo.js";

test("the time of a match is read from Steam's note", () => {
  // The first bytes of a real file.
  const info = Buffer.from("08a9818080b8c8ccc8351087c989d9061a1508ba01", "hex");
  assert.equal(playedAt(info)?.toISOString(), "2026-12-16T10:14:31.000Z");
});

test("a note that does not hold a time is left alone", () => {
  assert.equal(playedAt(Buffer.alloc(0)), null);
  assert.equal(playedAt(Buffer.from("PBDEMS2")), null);
  assert.equal(playedAt(Buffer.from("08a9818080b8c8ccc8351001", "hex")), null);
  assert.equal(playedAt(Buffer.from("08a9818080b8c8ccc8351087c9", "hex")), null);
});
