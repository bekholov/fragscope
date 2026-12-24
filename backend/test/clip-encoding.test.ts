import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { config } from "../src/config.js";
import { encodeArguments } from "../src/highlights/renderWorker.js";

const bitrate = (durationMs: number) => {
  const args = encodeArguments("in.mp4", "out.mp4", durationMs, 49_000_000);
  return Number.parseInt(args[args.indexOf("-maxrate") + 1], 10);
};

test("only long clips get a lower bitrate ceiling", () => {
  assert.equal(bitrate(5_000), 24_000);
  assert.ok(bitrate(15_000) > 20_000);
  const long = bitrate(62_000);
  assert.ok(long > 5_000 && (long + 128) * 1000 / 8 * 63 < 49_000_000);
});

test("only long clips are scaled down", () => {
  const scaled = (durationMs: number) =>
    encodeArguments("in.mp4", "out.mp4", durationMs, 49_000_000).includes("-vf");
  assert.equal(scaled(23_000), false);
  assert.equal(scaled(62_000), true);
});

const noFfmpeg = spawnSync(config.FFMPEG_PATH, ["-version"]).status !== 0;

test("ffmpeg keeps a clip that is hard to compress under the limit", {
  skip: noFfmpeg && "ffmpeg is not installed",
}, async () => {
  const directory = await mkdtemp(join(tmpdir(), "fragscope-encode-"));
  try {
    const source = join(directory, "raw.mp4");
    const output = join(directory, "clip.mp4");
    const made = spawnSync(config.FFMPEG_PATH, [
      "-y", "-f", "lavfi", "-i", "testsrc2=s=640x360:r=60,noise=alls=60:allf=t",
      "-f", "lavfi", "-i", "sine", "-t", "8",
      "-c:v", "libx264", "-preset", "ultrafast", "-crf", "10", "-c:a", "aac", source,
    ]);
    assert.equal(made.status, 0);
    const limit = 2_000_000;
    assert.ok((await stat(source)).size > limit * 4);
    assert.equal(spawnSync(config.FFMPEG_PATH, encodeArguments(source, output, 8_000, limit)).status, 0);
    const { size } = await stat(output);
    assert.ok(size < limit && size > limit / 3, String(size));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
