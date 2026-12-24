import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import test from "node:test";
import { sendTelegramVideo } from "../src/highlights/telegramNotifications.js";

test("sends a validated video as a private Telegram upload, not a URL", async () => {
  const directory = await mkdtemp(resolve(tmpdir(), "fragscope-telegram-"));
  const videoPath = resolve(directory, "clip.mp4");
  await writeFile(videoPath, Buffer.from("validated-mp4-content"));
  let requestUrl = "";
  let uploadedBytes = 0;
  try {
    const fileId = await sendTelegramVideo(
      "test-token",
      "12345",
      videoPath,
      1024,
      async (input, init) => {
        requestUrl = String(input);
        assert.equal(init?.method, "POST");
        assert.ok(init?.body instanceof FormData);
        const form = init.body as FormData;
        assert.equal(form.get("chat_id"), "12345");
        assert.equal(form.get("supports_streaming"), "true");
        assert.equal(form.get("video_url"), null);
        const video = form.get("video");
        assert.ok(video instanceof Blob);
        uploadedBytes = (await video.arrayBuffer()).byteLength;
        assert.equal(form.get("caption"), "<b>ACE</b>");
        assert.equal(form.get("duration"), "15");
        assert.equal(form.get("width"), "1280");
        return new Response(JSON.stringify({
          ok: true,
          result: { video: { file_id: "file-1" } },
        }), { status: 200 });
      },
      { caption: "<b>ACE</b>", durationMs: 15_033, width: 1280, height: 720 },
    );

    assert.equal(fileId, "file-1");
    assert.match(requestUrl, /\/sendVideo$/);
    assert.equal(uploadedBytes, Buffer.byteLength("validated-mp4-content"));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("rejects oversized videos before making a Telegram request", async () => {
  const directory = await mkdtemp(resolve(tmpdir(), "fragscope-telegram-limit-"));
  const videoPath = resolve(directory, "clip.mp4");
  await writeFile(videoPath, Buffer.from("too large"));
  let requested = false;
  try {
    await assert.rejects(
      sendTelegramVideo(
        "test-token",
        "12345",
        videoPath,
        2,
        async () => {
          requested = true;
          return new Response(JSON.stringify({ ok: true }), { status: 200 });
        },
      ),
      /telegram_video_exceeds_limit/,
    );
    assert.equal(requested, false);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("rejects non-user Telegram chat identifiers", async () => {
  await assert.rejects(
    sendTelegramVideo("test-token", "https://example.test", "unused", 1024),
    /telegram_chat_unavailable/,
  );
});
