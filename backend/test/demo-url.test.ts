import assert from "node:assert/strict";
import test from "node:test";
import {
  assertPublicIpAddress,
  getAllowedDemoUrls,
  parseAllowedDemoHosts,
  validateFaceitDemoUrl,
} from "../src/highlights/demoUrl.js";

const hosts = parseAllowedDemoHosts("demos.faceit.example, demos2.faceit.example");

test("demo URL validation accepts only allowlisted HTTPS hosts", () => {
  const url = validateFaceitDemoUrl(
    "https://demos.faceit.example/replay?signature=hidden",
    hosts,
  );
  assert.equal(url.hostname, "demos.faceit.example");

  for (const value of [
    "http://demos.faceit.example/replay",
    "https://demos.faceit.example.attacker.invalid/replay",
    "https://attacker.invalid/replay",
    "https://user@demos.faceit.example/replay",
    "https://demos.faceit.example:444/replay",
    "https://127.0.0.1/replay",
  ]) {
    assert.throws(() => validateFaceitDemoUrl(value, hosts));
  }
});

test("demo URL validation rejects hosts until an explicit allowlist is configured", () => {
  assert.throws(
    () => validateFaceitDemoUrl("https://demos.faceit.example/replay", new Set()),
    /demo_hosts_not_configured/,
  );
});

test("demo host configuration rejects wildcards, URLs and IP addresses", () => {
  for (const value of ["*.faceit.example", "https://faceit.example", "127.0.0.1"]) {
    assert.throws(() => parseAllowedDemoHosts(value));
  }
});

test("demo URL arrays ignore invalid entries and never invent a URL", () => {
  const urls = getAllowedDemoUrls(
    [
      "https://attacker.invalid/replay",
      "https://demos.faceit.example/replay",
      null,
    ],
    hosts,
  );
  assert.deepEqual(urls.map((url) => url.hostname), ["demos.faceit.example"]);
  assert.deepEqual(getAllowedDemoUrls(null, hosts), []);
});

test("private, loopback and reserved DNS results are rejected", () => {
  for (const address of [
    "127.0.0.1",
    "10.0.0.2",
    "172.20.1.2",
    "192.168.1.1",
    "169.254.169.254",
    "::1",
    "fc00::1",
    "fe80::1",
    "::ffff:127.0.0.1",
  ]) {
    assert.throws(() => assertPublicIpAddress(address));
  }
  assert.doesNotThrow(() => assertPublicIpAddress("8.8.8.8"));
});
