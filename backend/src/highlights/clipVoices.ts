// Teammates' voices for a clip. The game loses some of what was said when it
// plays a demo back, and shots drown the rest. So the voices are taken from the
// demo itself, made equally loud and mixed over the game's sound.
import { readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { readVoices, type VoicePacket } from "../../adapters/demoVoice.mjs";
import { inClip, piecesOf, type ClipPlan } from "./clipDesign.js";

export const voiceRate = 48_000;
/** Speech that goes on when the recording ends is heard over the closing card. */
export const voiceTail = 2;
const block = voiceRate / 50;
// Quieter than this is an open microphone, not speech.
const quietest = 0.003;
const wantedLevel = 0.13;
const mostGain = 24;
const pause = 0.3;

/** One thing somebody said, in recording time. */
export type Phrase = { speaker: string; at: number; sound: Float32Array };

/** How many samples at 48 kHz an Opus packet holds, from its first byte. */
export function packetSamples(packet: Uint8Array): number {
  const kind = packet[0] >> 3;
  const frame = kind < 12
    ? [480, 960, 1920, 2880][kind & 3]
    : kind < 16 ? [480, 960][kind & 1] : [120, 240, 480, 960][kind & 3];
  const frames = packet[0] & 3;
  return frame * (frames === 0 ? 1 : frames === 3 ? (packet[1] ?? 0) & 63 : 2);
}

const crcTable = Array.from({ length: 256 }, (_, index) => {
  let value = index << 24;
  for (let bit = 0; bit < 8; bit += 1) value = value & 0x80000000 ? (value << 1) ^ 0x04c11db7 : value << 1;
  return value >>> 0;
});

/** Puts Opus packets into an Ogg file, which ffmpeg can read. */
export function oggOpus(packets: Uint8Array[]): Buffer {
  const pages: Buffer[] = [];
  const page = (data: Uint8Array, samples: number, flags: number) => {
    const sizes = [...Array<number>(Math.floor(data.length / 255)).fill(255), data.length % 255];
    const bytes = Buffer.concat([Buffer.alloc(27), Buffer.from(sizes), data]);
    bytes.write("OggS", 0, "latin1");
    bytes[5] = flags;
    bytes.writeBigInt64LE(BigInt(samples), 6);
    bytes.writeUInt32LE(1, 14);
    bytes.writeUInt32LE(pages.length, 18);
    bytes[26] = sizes.length;
    let crc = 0;
    for (const byte of bytes) crc = ((crc << 8) ^ crcTable[((crc >>> 24) ^ byte) & 255]) >>> 0;
    bytes.writeUInt32LE(crc, 22);
    pages.push(bytes);
  };
  const head = Buffer.alloc(19);
  head.write("OpusHead", 0, "latin1");
  head[8] = 1;
  head[9] = 1;
  head.writeUInt32LE(voiceRate, 12);
  page(head, 0, 2);
  const tags = Buffer.alloc(16);
  tags.write("OpusTags", 0, "latin1");
  page(tags, 0, 0);
  let samples = 0;
  packets.forEach((packet, index) => {
    samples += packetSamples(packet);
    page(packet, samples, index === packets.length - 1 ? 4 : 0);
  });
  return Buffer.concat(pages);
}

const levels = (sound: Float32Array) =>
  Array.from({ length: Math.ceil(sound.length / block) }, (_, index) => {
    const part = sound.subarray(index * block, (index + 1) * block);
    return Math.sqrt(part.reduce((sum, value) => sum + value * value, 0) / part.length);
  });

/** Splits one speaker's sound where it falls silent and makes every part equally loud. */
export function phrasesOf(speaker: string, at: number, sound: Float32Array): Phrase[] {
  const loud = levels(sound);
  const peak = Math.max(0, ...loud);
  if (peak < quietest) return [];
  const threshold = Math.max(quietest, peak * 0.06);
  const parts: Array<[from: number, to: number]> = [];
  loud.forEach((level, index) => {
    if (level < threshold) return;
    const last = parts.at(-1);
    if (last && (index - last[1]) * block < pause * voiceRate) last[1] = index + 1;
    else parts.push([index, index + 1]);
  });
  return parts.filter(([from, to]) => to - from >= 5).map(([from, to]) => {
    // A little around it, so that no first or last letter is lost.
    const start = Math.max(0, from - 4) * block;
    const end = Math.min(sound.length, (to + 6) * block);
    const spoken = loud.slice(from, to).filter((level) => level >= threshold);
    const level = Math.sqrt(spoken.reduce((sum, value) => sum + value * value, 0) / spoken.length);
    const gain = Math.min(mostGain, wantedLevel / level);
    return {
      speaker,
      at: at + start / voiceRate,
      // Rounds off a shout instead of cutting its top.
      sound: sound.slice(start, end).map((value) => 0.7 * Math.tanh((value * gain) / 0.7)),
    };
  });
}

/** Packets are numbered on through a silence, so the time has to follow on too. */
function stretches(voices: VoicePacket[], tickRate: number): VoicePacket[][] {
  const result: VoicePacket[][] = [];
  for (const voice of voices) {
    const last = result.at(-1)?.at(-1);
    if (last && voice.order === last.order + 1 && voice.tick - last.tick < pause * tickRate) result[result.length - 1].push(voice);
    else result.push([voice]);
  }
  return result;
}

/** What the speakers said during the recording; empty when nobody spoke. */
export async function loadVoices(
  demoPath: string,
  startTick: number,
  endTick: number,
  tickRate: number,
  speakers: string[],
  directory: string,
  decode: (input: string, output: string) => Promise<unknown>,
): Promise<Phrase[]> {
  const voices = await readVoices(
    demoPath, startTick, Math.ceil(endTick + voiceTail * tickRate), speakers,
  );
  const phrases: Phrase[] = [];
  for (const [index, speaker] of [...new Set(voices.map((voice) => voice.speaker))].entries()) {
    const own = voices.filter((voice) => voice.speaker === speaker);
    const input = resolve(directory, `voice-${index}.ogg`);
    const output = resolve(directory, `voice-${index}.pcm`);
    await writeFile(input, oggOpus(own.map((voice) => voice.packet)), { mode: 0o600 });
    await decode(input, output);
    const bytes = await readFile(output);
    const sound = new Float32Array(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length - bytes.length % 4),
    );
    await Promise.all([rm(input), rm(output)]);
    let from = 0;
    for (const part of stretches(own, tickRate)) {
      const length = part.reduce((sum, voice) => sum + packetSamples(voice.packet), 0);
      phrases.push(...phrasesOf(
        speaker, (part[0].tick - startTick) / tickRate, sound.subarray(from, from + length),
      ));
      from += length;
    }
  }
  return phrases;
}

/**
 * The voices in the finished clip's time, at their natural speed. What begins
 * before a cut is said to its end; what begins inside a cut is heard from there on.
 */
export function mixVoices(plan: ClipPlan, phrases: Phrase[]): Float32Array {
  const pieces = piecesOf(plan);
  const placed = phrases.flatMap(({ speaker, at, sound }) => {
    const end = at + sound.length / voiceRate;
    const piece = pieces.find(({ from, to }) => to > at && from < end);
    if (!piece) return [];
    const from = Math.max(at, piece.from);
    // Half a word says nothing.
    if (from > at && end - from < 0.4) return [];
    return [{
      speaker,
      start: Math.round(inClip(pieces, from) * voiceRate),
      sound: sound.subarray(Math.round((from - at) * voiceRate)),
    }];
  }).sort((left, right) => left.start - right.start);
  const total = Math.round((plan.total - 0.2) * voiceRate);
  const mix = new Float32Array(Math.round(plan.total * voiceRate));
  const fade = voiceRate / 50;
  placed.forEach(({ speaker, start, sound }, index) => {
    // Nobody talks over themselves.
    const next = placed.slice(index + 1).find((other) => other.speaker === speaker);
    const length = Math.min(sound.length, total - start, next ? next.start - start : Infinity);
    for (let at = 0; at < length; at += 1) {
      mix[start + at] += sound[at] * Math.min(1, at / fade, (length - at) / fade);
    }
  });
  return mix;
}
