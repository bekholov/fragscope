import { runInNewContext } from "node:vm";
import { build } from "vite";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("production same-origin authentication", () => {
  it.each([undefined, "http://localhost:4000", "//localhost:4000"])(
    "starts Steam authentication without a localhost URL when configured with %s",
    async (configuredUrl) => {
      vi.stubEnv("DEV", false);
      vi.stubEnv("VITE_FRAGSCOPE_API_URL", configuredUrl);
      const assign = vi.fn();
      vi.stubGlobal("window", { location: { assign } });
      const { startSteamAuthentication } = await import("./api");

      startSteamAuthentication();

      expect(assign).toHaveBeenCalledWith("/api/auth/steam/start");
    },
  );

  it.each([undefined, "http://localhost:4000"])(
    "builds a production Steam redirect without localhost when configured with %s",
    async (configuredUrl) => {
      vi.stubEnv("NODE_ENV", "production");
      const result = await build({
        configFile: false,
        envFile: false,
        mode: "production",
        logLevel: "silent",
        define: {
          "import.meta.env.VITE_FRAGSCOPE_API_URL":
            configuredUrl === undefined ? "undefined" : JSON.stringify(configuredUrl),
        },
        build: {
          write: false,
          minify: false,
          lib: { entry: "src/auth/api.ts", name: "AuthBundle", formats: ["iife"] },
        },
      });
      const output = Array.isArray(result) ? result[0] : result;
      if (!("output" in output)) throw new Error("Expected production build output");
      const chunk = output.output.find((item) => item.type === "chunk");
      if (!chunk) throw new Error("Expected production build chunk");
      const assign = vi.fn();

      runInNewContext(`${chunk.code}\nAuthBundle.startSteamAuthentication();`, {
        URL,
        window: { location: { assign } },
      });

      expect(assign).toHaveBeenCalledWith("/api/auth/steam/start");
    },
  );

  it("uses the proxied health endpoint and sends session credentials and CSRF", async () => {
    vi.stubEnv("DEV", false);
    vi.stubEnv("VITE_FRAGSCOPE_API_URL", undefined);
    vi.stubGlobal("document", { cookie: "fragscope_csrf=test-csrf" });
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: "ok" })))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetch);
    const { getBackendHealth, logout } = await import("./api");

    await getBackendHealth();
    await logout();

    expect(fetch).toHaveBeenNthCalledWith(1, "/api/health", { cache: "no-store" });
    expect(fetch).toHaveBeenNthCalledWith(2, "/api/auth/logout", {
      method: "POST",
      credentials: "include",
      headers: { "x-fragscope-csrf": "test-csrf" },
    });
  });
});
