import assert from "node:assert/strict";
import { Readable } from "node:stream";
import test from "node:test";
import {
  downloadFaceitDemo,
  isRetryableDemoError,
  resolvePublicDemoAddress,
  requestValidatedDemo,
  type DemoHttpResponse,
} from "../src/highlights/downloader.js";
import { getDemoRetryDelayMs } from "../src/highlights/acquisitionWorker.js";
import { DemoAcquisitionError } from "../src/highlights/errors.js";
import type { PrivateDemoStorage } from "../src/highlights/storage.js";
import { parseAllowedDemoHosts } from "../src/highlights/demoUrl.js";

const hosts = parseAllowedDemoHosts("demos.faceit.example, mirror.faceit.example");
const signal = new AbortController().signal;

function response(
  statusCode: number,
  headers: Record<string, string> = {},
  body = Readable.from([]),
): DemoHttpResponse {
  return {
    statusCode,
    headers,
    body,
  };
}

test("redirects are revalidated against the exact allowlist", async () => {
  const calls: string[] = [];
  const finalResponse = response(200);
  const result = await requestValidatedDemo(
    new URL("https://demos.faceit.example/start"),
    hosts,
    async (url) => {
      calls.push(url.hostname);
      return calls.length === 1
        ? response(302, { location: "https://mirror.faceit.example/final" })
        : finalResponse;
    },
    signal,
  );
  assert.equal(result, finalResponse);
  assert.deepEqual(calls, ["demos.faceit.example", "mirror.faceit.example"]);
});

test("redirects to unlisted hosts and insecure schemes are rejected before another request", async () => {
  let requests = 0;
  await assert.rejects(
    requestValidatedDemo(
      new URL("https://demos.faceit.example/start"),
      hosts,
      async () => {
        requests += 1;
        return response(302, {
          location: "http://127.0.0.1/admin",
        });
      },
      signal,
    ),
    (error: unknown) =>
      error instanceof DemoAcquisitionError &&
      error.code === "demo_redirect_rejected",
  );
  assert.equal(requests, 1);
});

test("redirect loops and redirect chains beyond the limit are rejected", async () => {
  await assert.rejects(
    requestValidatedDemo(
      new URL("https://demos.faceit.example/a"),
      hosts,
      async () =>
        response(302, { location: "https://demos.faceit.example/a" }),
      signal,
    ),
    /demo_redirect_loop/,
  );
  await assert.rejects(
    requestValidatedDemo(
      new URL("https://demos.faceit.example/0"),
      hosts,
      async (url) => {
        const index = Number(url.pathname.slice(1));
        return response(302, {
          location: `https://demos.faceit.example/${index + 1}`,
        });
      },
      signal,
    ),
    /demo_redirect_rejected/,
  );
});

test("download validates response status, size headers and content type", async () => {
  const storage: PrivateDemoStorage = {
    async put() {
      throw new Error("storage should not be called");
    },
    async delete() {},
    async removeUntrackedFiles() { return 0; },
  };
  const cases: Array<{
    response: DemoHttpResponse;
    code: string;
    retryable: boolean;
  }> = [
    { response: response(503), code: "demo_http_503", retryable: true },
    {
      response: response(404),
      code: "demo_http_404",
      retryable: false,
    },
    {
      response: response(200, { "content-type": "text/html" }),
      code: "invalid_demo_content_type",
      retryable: false,
    },
    {
      response: response(200, { "content-length": "not-a-number" }),
      code: "invalid_content_length",
      retryable: false,
    },
  ];

  for (const item of cases) {
    await assert.rejects(
      downloadFaceitDemo({
        url: new URL("https://demos.faceit.example/file"),
        allowedHosts: hosts,
        storage,
        userId: "9c6d87fa-e521-4419-91d2-51f65e99a7c3",
        storageId: "a39b53ac-7799-4c1b-a176-3fa364f2398c",
        maxBytes: 1024,
        signal,
        onValidating: async () => {},
        transport: async () => item.response,
      }),
      (error: unknown) =>
        error instanceof DemoAcquisitionError &&
        error.code === item.code &&
        error.retryable === item.retryable,
    );
  }
});

test("temporary provider failures are retryable but content failures are not", async () => {
  const retryable = new DemoAcquisitionError("demo_http_503", true);
  const permanent = new DemoAcquisitionError("invalid_demo_format", false);
  assert.equal(isRetryableDemoError(retryable), true);
  assert.equal(isRetryableDemoError(permanent), false);
  assert.equal(getDemoRetryDelayMs(1, 10), 10_000);
  assert.equal(getDemoRetryDelayMs(3, 10), 40_000);
  assert.equal(getDemoRetryDelayMs(20, 10), 15 * 60 * 1000);
});

test("DNS resolution rejects any private answer and pins only public addresses", async () => {
  const resolved = await resolvePublicDemoAddress(
    "demos.faceit.example",
    async () => [{ address: "8.8.8.8", family: 4 }],
  );
  assert.equal(resolved.address, "8.8.8.8");

  await assert.rejects(
    resolvePublicDemoAddress(
      "demos.faceit.example",
      async () => [
        { address: "8.8.8.8", family: 4 },
        { address: "169.254.169.254", family: 4 },
      ],
    ),
    /unsafe_demo_host_address/,
  );
});
