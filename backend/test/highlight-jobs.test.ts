import assert from "node:assert/strict";
import test from "node:test";
import { assertHighlightJobTransition } from "../src/highlights/jobState.js";

test("highlight jobs allow forward processing and retry transitions", () => {
  assert.doesNotThrow(() => assertHighlightJobTransition("queued", "processing"));
  assert.doesNotThrow(() => assertHighlightJobTransition("processing", "completed"));
  assert.doesNotThrow(() => assertHighlightJobTransition("failed", "queued"));
  assert.doesNotThrow(() => assertHighlightJobTransition("blocked", "cancelled"));
});

test("highlight jobs reject transitions out of terminal states", () => {
  assert.throws(
    () => assertHighlightJobTransition("completed", "processing"),
    /Invalid highlight job transition/,
  );
  assert.throws(
    () => assertHighlightJobTransition("cancelled", "queued"),
    /Invalid highlight job transition/,
  );
});
