import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { renderAsync } from "@resvg/resvg-js";
import { config } from "../src/config.js";
import { overlaySvg, planClip, verticalOverlaySvg, type ClipStory } from "../src/highlights/clipDesign.js";
import { composeClip } from "../src/highlights/renderWorker.js";

const kill = (at: number, more = {}) =>
  ({ at, weapon: "ak47", headshot: false, tag: null, ...more });
const story = (more: Partial<ClipStory> = {}): ClipStory => ({
  playerName: "Player | One", momentType: "wallbang", killCount: 2, weapon: "ak47",
  mapName: "de_ancient", roundNumber: 10, deathAt: null, language: "uz",
  kills: [kill(8, { tag: "smoke_kill" }), kill(24, { tag: "wallbang" })],
  ...more,
});
const near = (actual: number, expected: number) =>
  assert.ok(Math.abs(actual - expected) < 0.001, `${actual} is not ${expected}`);

test("waiting between far kills is cut, close kills stay together", () => {
  const far = planClip(story(), 29);
  assert.equal(far.segments.length, 2);
  near(far.play, 5.4 + 4.8 + 0.6);
  near(far.kills[0], 3.2);
  near(far.kills[1], 5.4 + 2.6 + 0.1);
  assert.equal(planClip(story({ kills: [kill(8), kill(13)] }), 18).segments.length, 1);
});

test("a clutch keeps the waiting", () => {
  const plan = planClip(story({ momentType: "clutch_1v2" }), 40);
  assert.deepEqual(plan.segments, [[0, 40]]);
  assert.equal(plan.kills[0], 8);
  near(plan.kills[1], 24.1);
});

test("the clip ends before the player's death but still shows a traded kill", () => {
  near(planClip(story({ deathAt: 25.5 }), 29).segments[1][1], 25.4);
  near(planClip(story({ deathAt: 24.1 }), 29).segments[1][1], 24.5);
  near(planClip(story({ deathAt: 28 }), 29).segments[1][1], 26.2);
  near(planClip(story({ deathAt: 20 }), 29).segments[1][1], 26.2);
});

test("the last kill plays slowly, but never past the end of its part", () => {
  assert.deepEqual(planClip(story(), 29).slow, [23.9, 24.5]);
  const traded = planClip(story({ deathAt: 24.1 }), 24.2);
  near(traded.slow![1], 24.2);
  near(traded.play, 5.4 + 2.8 + 0.3);
});

test("a recording without known kills is shown whole", () => {
  const plan = planClip(story({ kills: [] }), 12);
  assert.deepEqual(plan.segments, [[0, 12]]);
  assert.equal(plan.slow, null);
  assert.equal(plan.play, 12);
});

test("the design names the player, the moment and each kill", () => {
  const shown = story({ playerName: "a<b>&\"\u0001" });
  const plan = planClip(shown, 29);
  const at = (time: number, language: ClipStory["language"] = "uz") =>
    overlaySvg({ ...shown, language }, plan, time, { width: 1280, height: 720 }, { logo: "", name: null });
  assert.match(at(1.5), /a&lt;b>&amp;&quot;</);
  assert.match(at(1.5), /Devor orqali kill, AK-47\. Ancient, 10-raund/);
  assert.match(at(3.6), /TUTUN ORQALI/);
  assert.match(at(8.4), /DEVOR ORQALI/);
  assert.match(at(8.4, "ru"), /ПРОСТРЕЛ/);
  assert.match(at(plan.total - 0.1, "en"), /Made automatically/);
  // Nothing moves between the kills, so those frames are drawn only once.
  assert.equal(at(6.5), at(6.6));
});

test("the vertical clip tells the same story", () => {
  const plan = planClip(story(), 29);
  const at = (time: number) =>
    verticalOverlaySvg(story(), plan, time, { width: 1080, height: 1920 }, { logo: "", name: null });
  assert.match(at(1.5), /Player \| One/);
  assert.match(at(1.5), />Devor orqali kill, AK-47</);
  assert.match(at(3.6), /TUTUN ORQALI/);
  assert.match(at(8.4), /DEVOR ORQALI/);
  assert.equal(at(6.5), at(6.6));
});

const noFfmpeg = spawnSync(config.FFMPEG_PATH, ["-version"]).status !== 0;

test("ffmpeg cuts the recording without changing the game's colours", {
  skip: noFfmpeg && "ffmpeg is not installed",
}, async () => {
  const directory = await mkdtemp(join(tmpdir(), "fragscope-design-"));
  try {
    for (const sound of [true, false]) {
      const seconds = sound ? 8.5 : 3;
      const source = join(directory, `raw-${sound}.mp4`);
      const output = join(directory, `clip-${sound}.mp4`);
      assert.equal(spawnSync(config.FFMPEG_PATH, [
        "-y", "-f", "lavfi", "-i", `color=c=0x8090a0:s=1920x1080:r=60:d=${seconds}`,
        ...(sound ? ["-f", "lavfi", "-i", `sine=d=${seconds}`, "-c:a", "aac"] : []),
        "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", source,
      ]).status, 0);
      // The name is in a script our fonts do not have.
      const plan = await composeClip(
        source, output,
        story({ playerName: "大神", kills: sound ? [kill(1), kill(7.4)] : [kill(1)] }),
        { durationMs: seconds * 1000, audioCodec: sound ? "aac" : null },
        new AbortController().signal,
      );
      if (!sound) {
        const tall = join(directory, "tall.mp4");
        await composeClip(
          source, tall, story({ kills: [kill(1)] }),
          { durationMs: seconds * 1000, audioCodec: null },
          new AbortController().signal, true,
        );
        const sides = spawnSync(config.FFPROBE_PATH, [
          "-v", "error", "-of", "csv=p=0", "-show_entries", "stream=width,height", tall,
        ]).stdout.toString().trim();
        assert.equal(sides, "1080,1920");
      }
      const probe = JSON.parse(spawnSync(config.FFPROBE_PATH, [
        "-v", "error", "-of", "json", "-show_entries", "stream=codec_type,duration,height", output,
      ]).stdout.toString()) as { streams: Array<{ duration: string; height?: number }> };
      assert.equal(probe.streams.length, sound ? 2 : 1);
      for (const stream of probe.streams) {
        assert.ok(Math.abs(Number(stream.duration) - plan.total) < 0.15, stream.duration);
      }
      const luma = (file: string, at: number) => Number(/YAVG=([\d.]+)/.exec(
        spawnSync(config.FFMPEG_PATH, [
          "-v", "error", "-ss", String(at), "-i", file, "-frames:v", "1",
          "-vf", "crop=300:300:1300:600,signalstats,metadata=print:file=-", "-f", "null", "-",
        ]).stdout.toString(),
      )?.[1]);
      assert.ok(Math.abs(luma(source, 2) - luma(output, 2)) < 1);
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("the overlay is a valid picture", async () => {
  const shown = story();
  const image = await renderAsync(
    overlaySvg(shown, planClip(shown, 29), 1.5, { width: 1280, height: 720 }, { logo: "", name: null }),
  );
  assert.equal(image.pixels.length, 1280 * 720 * 4);
});

test("the headline font has its own Cyrillic letters", async () => {
  const draw = async (family: string) => (await renderAsync(
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="80"><text y="60" font-size="60" font-weight="800" font-family="${family}">В ГОЛОВУ</text></svg>`,
    { font: {
      fontFiles: ["sofia-sans-extra-condensed-800", "onest-700"].map((name) =>
        fileURLToPath(new URL(`../assets/fonts/${name}.ttf`, import.meta.url))),
      loadSystemFonts: false, defaultFontFamily: "Onest",
    } },
  )).pixels;
  assert.notDeepEqual(await draw("Sofia Sans Extra Condensed"), await draw("Onest"));
});
