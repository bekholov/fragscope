import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { readVoices, snappyDecompress, withoutVoices, writeQuietDemo } from "../adapters/demoVoice.mjs";

type Message = [type: number, body: number[]];

/** Packs messages the way the game does: bit by bit, type first. */
function packet(messages: Message[]): Buffer {
  const bits: number[] = [];
  const put = (value: number, count: number) => {
    for (let index = 0; index < count; index += 1) bits.push((value >> index) & 1);
  };
  for (const [type, body] of messages) {
    if (type < 16) put(type, 6);
    else { put((type & 15) | 16, 6); put(type >> 4, 4); }
    put(body.length, 8);
    for (const byte of body) put(byte, 8);
  }
  const bytes = Buffer.alloc(Math.ceil(bits.length / 8));
  bits.forEach((bit, index) => { bytes[index >> 3] |= bit << (index & 7); });
  return bytes;
}
const frame = (command: number, tick: number, data: Buffer) => {
  const body = Buffer.concat([Buffer.from([0x1a, data.length]), data]);
  return Buffer.concat([Buffer.from([command, tick, body.length]), body]);
};
const voice: Message = [47, [1, 2, 3]];
const others: Message[] = [[4, [9, 8]], [55, [7]], [4, []]];

test("voices leave a packet, every other message stays as it was", () => {
  assert.deepEqual(withoutVoices(packet([others[0], voice, others[1], voice, others[2]])), packet(others));
  assert.equal(withoutVoices(packet(others)), null);
});

test("the voices asked for stay, the others leave", () => {
  const speech = (id: bigint): Message => {
    const steam = Buffer.alloc(8);
    steam.writeBigUInt64LE(id);
    // Sound first, then the speaker, as the game writes it.
    return [47, [0x0a, 2, 5, 6, 0x18, 0, 0x21, ...steam, 0x28, 1]];
  };
  const [mate, enemy] = [76561198000000002n, 76561198000000003n];
  const mixed = packet([others[0], speech(mate), speech(enemy), others[1]]);
  assert.deepEqual(
    withoutVoices(mixed, new Set([String(mate)])),
    packet([others[0], speech(mate), others[1]]),
  );
  assert.equal(withoutVoices(packet([speech(mate)]), new Set([String(mate)])), null);
});

test("snappy blocks open, overlapping copies included, and broken ones are refused", () => {
  // "ab", then six bytes copied from two bytes back.
  assert.equal(String(snappyDecompress(Buffer.from([8, 4, 97, 98, 9, 2]))), "abababab");
  assert.throws(() => snappyDecompress(Buffer.from([8, 4, 97, 98, 9, 5])));
  assert.throws(() => snappyDecompress(Buffer.from([9, 4, 97, 98, 9, 2])));
});

test("only the recorded part loses its voices and the header follows", async () => {
  const directory = await mkdtemp(join(tmpdir(), "nishon-voice-"));
  try {
    const loud = packet([others[0], voice]);
    const quiet = packet([others[0]]);
    const build = (middle: Buffer) => {
      const frames = [frame(7, 10, loud), frame(7, 50, middle), frame(7, 90, loud)];
      const header = Buffer.alloc(16);
      header.write("PBDEMS2\0", "latin1");
      const end = 16 + frames.reduce((sum, item) => sum + item.length, 0);
      header.writeInt32LE(end, 8);
      header.writeInt32LE(16 + frames[0].length, 12);
      return Buffer.concat([header, ...frames, Buffer.from([2, 120, 1, 0])]);
    };
    const [source, target] = [join(directory, "a.dem"), join(directory, "b.dem")];
    await writeFile(source, build(loud));
    assert.equal(await writeQuietDemo(source, target, 60, 80), false);
    assert.equal(await writeQuietDemo(source, target, 40, 60), true);
    assert.deepEqual(await readFile(target), build(quiet));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("only the wanted voices from the recorded part are read, in order", async () => {
  const directory = await mkdtemp(join(tmpdir(), "nishon-voice-"));
  try {
    const mate = 76561198000000002n;
    const speech = (id: bigint, order: number, format = 2): Message => {
      const steam = Buffer.alloc(8);
      steam.writeBigUInt64LE(id);
      const audio = [0x08, format, 0x12, 2, 0xf0, order, 0x20, order];
      return [47, [0x0a, audio.length, ...audio, 0x21, ...steam]];
    };
    const save = async (messages: Message[]) => {
      const path = join(directory, "a.dem");
      const header = Buffer.alloc(16);
      header.write("PBDEMS2\0", "latin1");
      const frames = [10, 50, 60].map((tick) => frame(7, tick, packet(messages)));
      await writeFile(path, Buffer.concat([header, ...frames, Buffer.from([0, 120, 1, 0])]));
      return path;
    };
    const path = await save([others[0], speech(mate, 7), speech(mate + 1n, 9), voice]);
    assert.deepEqual(await readVoices(path, 40, 55, [String(mate)]), [
      { speaker: String(mate), tick: 50, order: 7, packet: Buffer.from([0xf0, 7]) },
    ]);
    // A sound we cannot read is an error, so the game plays the voices instead.
    await assert.rejects(readVoices(await save([speech(mate, 7, 0)]), 40, 55, [String(mate)]));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
