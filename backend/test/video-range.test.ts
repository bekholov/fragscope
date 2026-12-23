import assert from "node:assert/strict";
import test from "node:test";
import { parseByteRange } from "../src/highlights/videoRoutes.js";

test("video byte ranges support bounded, open-ended, and suffix requests", () => {
  assert.deepEqual(parseByteRange("bytes=2-5", 10), { start: 2, end: 5 });
  assert.deepEqual(parseByteRange("bytes=7-", 10), { start: 7, end: 9 });
  assert.deepEqual(parseByteRange("bytes=-3", 10), { start: 7, end: 9 });
  assert.equal(parseByteRange(undefined, 10), null);
});

test("video byte ranges reject malformed and unsatisfiable requests", () => {
  assert.equal(parseByteRange("bytes=0-1,4-5", 10), "invalid");
  assert.equal(parseByteRange("bytes=10-", 10), "invalid");
  assert.equal(parseByteRange("bytes=-0", 10), "invalid");
});
