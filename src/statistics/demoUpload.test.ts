import { afterEach, describe, expect, it, vi } from "vitest";
import { sendDemoPart } from "./api";

const reply = (status: number, body: object) =>
  new Response(JSON.stringify(body), { status });

describe("sendDemoPart", () => {
  afterEach(() => vi.unstubAllGlobals());
  const send = (signal = new AbortController().signal) =>
    sendDemoPart("id", 0, new Blob(["x"]), signal, 0);

  it("tries again when the server is busy or the connection drops", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(reply(429, {}))
      .mockRejectedValueOnce(new TypeError("network"))
      .mockResolvedValueOnce(reply(200, { received: 0 }));
    vi.stubGlobal("fetch", fetcher);
    await send();
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it("stops at once when the file is refused", async () => {
    const fetcher = vi.fn().mockResolvedValue(reply(415, { code: "unsupported_demo_file" }));
    vi.stubGlobal("fetch", fetcher);
    await expect(send()).rejects.toThrow("unsupported_demo_file");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("does not try again after it is stopped", async () => {
    const controller = new AbortController();
    const fetcher = vi.fn().mockImplementation(async () => {
      controller.abort();
      throw new TypeError("network");
    });
    vi.stubGlobal("fetch", fetcher);
    await expect(send(controller.signal)).rejects.toThrow();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
