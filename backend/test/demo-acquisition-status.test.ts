import assert from "node:assert/strict";
import test from "node:test";
import { getPublicDemoStatus } from "../src/highlights/demoAcquisitions.js";

const hosts = new Set(["demos.faceit.example"]);
const availableUrls = ["https://demos.faceit.example/match.dem"];

test("demo statuses distinguish source availability from acquisition stages", () => {
  assert.equal(
    getPublicDemoStatus(null, availableUrls, new Set()),
    "configuration_required",
  );
  assert.equal(getPublicDemoStatus(null, availableUrls, hosts), "available");
  assert.equal(getPublicDemoStatus("queued", availableUrls, hosts), "waiting_for_download");
  assert.equal(getPublicDemoStatus("downloading", availableUrls, hosts), "downloading");
  assert.equal(getPublicDemoStatus("validating", availableUrls, hosts), "validating");
  assert.equal(getPublicDemoStatus("downloaded", availableUrls, hosts), "downloaded");
  assert.equal(getPublicDemoStatus("failed", availableUrls, hosts), "failed");
  assert.equal(getPublicDemoStatus(null, [], hosts), "unavailable");
  assert.equal(getPublicDemoStatus("expired", [], hosts), "unavailable");
  assert.equal(
    getPublicDemoStatus(null, ["http://demos.faceit.example/match.dem"], new Set()),
    "unavailable",
  );
});

test("expired and unavailable records become requestable only when a valid source URL exists", () => {
  assert.equal(getPublicDemoStatus("expired", availableUrls, hosts), "available");
  assert.equal(getPublicDemoStatus("unavailable", availableUrls, hosts), "available");
  assert.equal(
    getPublicDemoStatus("unavailable", ["https://attacker.invalid/demo.dem"], hosts),
    "unavailable",
  );
});
