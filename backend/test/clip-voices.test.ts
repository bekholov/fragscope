import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { config } from "../src/config.js";
import { planClip } from "../src/highlights/clipDesign.js";
import { mixVoices, oggOpus, packetSamples, phrasesOf, voiceRate } from "../src/highlights/clipVoices.js";

const tone = (seconds: number, level: number) =>
  Float32Array.from({ length: Math.round(seconds * voiceRate) }, (_, index) =>
    level * Math.sin(index * 2 * Math.PI * 300 / voiceRate));
const silence = (seconds: number) => new Float32Array(Math.round(seconds * voiceRate));
const join = (...parts: Float32Array[]) => Float32Array.from(parts.flatMap((part) => [...part]));
const loudest = (sound: Float32Array) => sound.reduce((most, value) => Math.max(most, Math.abs(value)), 0);

test("a quiet and a loud speaker end up equally loud, an open microphone is left out", () => {
  const [quiet] = phrasesOf("a", 2, join(silence(1), tone(1, 0.01), silence(1)));
  const [loud] = phrasesOf("b", 2, tone(1, 0.8));
  assert.ok(Math.abs(loudest(quiet.sound) - loudest(loud.sound)) < 0.02);
  assert.ok(quiet.at > 2.85 && quiet.at < 3);
  assert.deepEqual(phrasesOf("a", 0, tone(1, 0.001)), []);
  assert.equal(phrasesOf("a", 0, join(tone(1, 0.3), silence(1), tone(1, 0.3))).length, 2);
});

test("voices follow the cuts and the slow part, and stay out of what was cut", () => {
  const kills = [8, 24].map((at) => ({ at, weapon: "ak47", headshot: false, tag: null }));
  const plan = planClip({ momentType: "double_kill", kills, deathAt: null }, 29);
  const heard = (at: number, length = 0.5) => {
    const mix = mixVoices(plan, [{ speaker: "a", at, sound: tone(length, 0.5) }]);
    const first = mix.findIndex((value) => Math.abs(value) > 0.05);
    return first < 0 ? null : first / voiceRate;
  };
  assert.ok(Math.abs(heard(8)! - plan.kills[0]) < 0.02);
  assert.ok(Math.abs(heard(24)! - plan.kills[1]) < 0.02);
  assert.equal(heard(15), null);
  // Said before the first cut, so it is heard to its end.
  assert.ok(heard(10, 2) !== null);
  assert.equal(mixVoices(plan, []).length, Math.round(plan.total * voiceRate));
});

test("nobody talks over themselves", () => {
  const plan = planClip({ momentType: "clutch_1v1", kills: [], deathAt: null }, 5);
  const said = (speaker: string, at: number) => ({ speaker, at, sound: tone(2, 0.4) });
  assert.ok(loudest(mixVoices(plan, [said("a", 1), said("a", 2)])) < 0.41);
  assert.ok(loudest(mixVoices(plan, [said("a", 1), said("b", 2)])) > 0.5);
});

test("ffmpeg reads the voices we pack", (context) => {
  // A 10 ms packet of silence.
  const packet = Buffer.from([0xf0, 0xff, 0xfe]);
  assert.equal(packetSamples(packet), 480);
  const run = spawnSync(
    config.FFMPEG_PATH,
    ["-v", "error", "-i", "pipe:0", "-ac", "1", "-ar", String(voiceRate), "-f", "f32le", "pipe:1"],
    { input: oggOpus(Array.from({ length: 50 }, () => packet)) },
  );
  if (run.error) return context.skip("ffmpeg is not installed");
  assert.equal(String(run.stderr), "");
  assert.equal(run.stdout.length, 50 * 480 * 4);
});
