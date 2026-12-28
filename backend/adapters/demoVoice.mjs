// FACEIT servers record what every player says into the demo, enemies too. CS2
// draws a microphone with the name of whoever speaks, even with the voices off,
// and no game setting hides it. So the part that is about to be recorded is
// played from a copy of the demo with only the voices that belong in the clip.
import { createReadStream, createWriteStream } from "node:fs";
import { open } from "node:fs/promises";
import { pipeline } from "node:stream/promises";

const compressedFlag = 64;
const packetCommands = new Set([7, 8]);
const stopCommand = 0;
const voiceMessage = 47;
const packetDataTag = (3 << 3) | 2;
const headerBytes = 16;
const maxFrameBytes = 64 * 1024 * 1024;

function readVarint(buffer, start) {
  let value = 0;
  for (let index = 0; index < 5; index += 1) {
    const byte = buffer[start + index];
    if (byte === undefined) throw new Error("demo_truncated");
    value += (byte & 127) * 2 ** (7 * index);
    if (byte < 128) return { value: value % 2 ** 32, next: start + index + 1 };
  }
  throw new Error("demo_varint_invalid");
}

function varint(value) {
  const bytes = [];
  let left = value;
  while (left > 127) {
    bytes.push((left % 128) | 128);
    left = Math.floor(left / 128);
  }
  bytes.push(left);
  return Buffer.from(bytes);
}

export function snappyDecompress(input) {
  const { value: length, next } = readVarint(input, 0);
  if (length > maxFrameBytes) throw new Error("demo_frame_too_large");
  const output = Buffer.allocUnsafe(length);
  let from = next;
  let to = 0;
  while (from < input.length) {
    const tag = input[from++];
    if ((tag & 3) === 0) {
      let size = tag >> 2;
      if (size >= 60) {
        const bytes = size - 59;
        size = input.readUIntLE(from, bytes);
        from += bytes;
      }
      size += 1;
      if (from + size > input.length || to + size > length) throw new Error("demo_snappy_invalid");
      input.copy(output, to, from, from + size);
      from += size;
      to += size;
      continue;
    }
    let size;
    let offset;
    if ((tag & 3) === 1) {
      size = ((tag >> 2) & 7) + 4;
      offset = ((tag >> 5) << 8) | input[from];
      from += 1;
    } else {
      size = (tag >> 2) + 1;
      const wide = (tag & 3) === 3;
      offset = wide ? input.readUInt32LE(from) : input.readUInt16LE(from);
      from += wide ? 4 : 2;
    }
    if (offset === 0 || offset > to || to + size > length) throw new Error("demo_snappy_invalid");
    // The copy may overlap what it has just written.
    for (let index = 0; index < size; index += 1, to += 1) output[to] = output[to - offset];
  }
  if (to !== length) throw new Error("demo_snappy_invalid");
  return output;
}

function bitReader(buffer) {
  let position = 0;
  const bits = (count) => {
    let value = 0;
    for (let done = 0; done < count;) {
      const shift = position & 7;
      const take = Math.min(8 - shift, count - done);
      value += ((buffer[position >> 3] >> shift) & ((1 << take) - 1)) * 2 ** done;
      position += take;
      done += take;
    }
    return value;
  };
  return {
    bits,
    left: () => buffer.length * 8 - position,
    position: () => position,
    skipBytes: (count) => { position += count * 8; },
    type: () => {
      const first = bits(6);
      const more = first >> 4;
      return more === 0 ? first : (first & 15) + bits([0, 4, 8, 28][more]) * 16;
    },
    varint: () => {
      let value = 0;
      for (let index = 0; index < 5; index += 1) {
        const byte = bits(8);
        value += (byte & 127) * 2 ** (7 * index);
        if (byte < 128) break;
      }
      return value;
    },
  };
}

/** The Steam ID of who speaks: field 4 of the message, eight bytes. */
function speakerOf(message) {
  for (let at = 0; at < message.length;) {
    const tag = readVarint(message, at);
    const wire = tag.value & 7;
    if (wire === 1) {
      if (tag.value >> 3 === 4) return message.readBigUInt64LE(tag.next).toString();
      at = tag.next + 8;
    } else if (wire === 5) at = tag.next + 4;
    else {
      const value = readVarint(message, tag.next);
      at = wire === 2 ? value.next + value.value : value.next;
    }
  }
  return null;
}

/**
 * The packet's messages without the voices, except those of the Steam IDs to
 * keep; null when there is nothing to take out.
 */
export function withoutVoices(data, keep = new Set()) {
  const reader = bitReader(data);
  const kept = [];
  let found = false;
  while (reader.left() > 7) {
    const from = reader.position();
    const type = reader.type();
    const size = reader.varint();
    if (size * 8 > reader.left()) throw new Error("demo_message_invalid");
    let unwanted = type === voiceMessage;
    if (unwanted && keep.size > 0) {
      const body = Buffer.alloc(size);
      for (let index = 0; index < size; index += 1) body[index] = reader.bits(8);
      unwanted = !keep.has(speakerOf(body));
    } else reader.skipBytes(size);
    if (unwanted) found = true;
    else kept.push([from, reader.position()]);
  }
  if (!found) return null;
  const output = Buffer.alloc(Math.ceil(kept.reduce((sum, [from, to]) => sum + to - from, 0) / 8));
  let at = 0;
  for (const [from, to] of kept) {
    for (let position = from; position < to;) {
      const take = Math.min(8 - (position & 7), 8 - (at & 7), to - position);
      const value = (data[position >> 3] >> (position & 7)) & ((1 << take) - 1);
      output[at >> 3] |= value << (at & 7);
      position += take;
      at += take;
    }
  }
  return output;
}

/** The same frame without voices, uncompressed; null when it holds none. */
function quietFrame(command, tickBytes, body, keep) {
  const message = command & compressedFlag ? snappyDecompress(body) : body;
  const parts = [];
  let found = false;
  for (let at = 0; at < message.length;) {
    const tag = readVarint(message, at);
    let end;
    if ((tag.value & 7) === 0) end = readVarint(message, tag.next).next;
    else if ((tag.value & 7) === 1) end = tag.next + 8;
    else if ((tag.value & 7) === 5) end = tag.next + 4;
    else if ((tag.value & 7) === 2) {
      const size = readVarint(message, tag.next);
      end = size.next + size.value;
      if (end > message.length) throw new Error("demo_message_invalid");
      const quiet = tag.value === packetDataTag
        ? withoutVoices(message.subarray(size.next, end), keep)
        : null;
      if (quiet) {
        found = true;
        parts.push(varint(tag.value), varint(quiet.length), quiet);
        at = end;
        continue;
      }
    } else throw new Error("demo_message_invalid");
    parts.push(message.subarray(at, end));
    at = end;
  }
  if (!found) return null;
  const content = Buffer.concat(parts);
  return Buffer.concat([
    varint(command & ~compressedFlag), tickBytes, varint(content.length), content,
  ]);
}

/** The demo's frames from the first one on; the file has to stay open. */
async function* demoFrames(file, size) {
  let chunk = Buffer.alloc(0);
  let chunkAt = 0;
  const read = async (position, length) => {
    if (position < chunkAt || position + length > chunkAt + chunk.length) {
      const wanted = Buffer.allocUnsafe(Math.min(Math.max(length, 4 * 1024 * 1024), size - position));
      const { bytesRead } = await file.read(wanted, 0, wanted.length, position);
      chunk = wanted.subarray(0, bytesRead);
      chunkAt = position;
    }
    return chunk.subarray(position - chunkAt, position - chunkAt + length);
  };
  for (let position = headerBytes; position < size;) {
    const start = await read(position, Math.min(15, size - position));
    const command = readVarint(start, 0);
    const tick = readVarint(start, command.next);
    const length = readVarint(start, tick.next);
    if (length.value > maxFrameBytes) throw new Error("demo_frame_too_large");
    const bodyAt = position + length.next;
    const next = bodyAt + length.value;
    yield {
      command: command.value,
      kind: command.value & ~compressedFlag,
      tick: tick.value,
      tickBytes: Buffer.from(start.subarray(command.next, tick.next)),
      from: position,
      to: next,
      body: () => read(bodyAt, length.value),
    };
    position = next;
  }
}

async function readHeader(file) {
  const header = Buffer.alloc(headerBytes);
  await file.read(header, 0, headerBytes, 0);
  if (header.toString("latin1", 0, 8) !== "PBDEMS2\0") throw new Error("demo_header_invalid");
  return header;
}

// Tick 4294967295 stands for everything before the match starts.
const isOver = ({ kind, tick }, endTick) =>
  kind === stopCommand || (tick > endTick && tick < 2 ** 32 - 1);

/** The first value of every field of a message; bytes stay bytes. */
function fieldsOf(message) {
  const fields = {};
  for (let at = 0; at < message.length;) {
    const tag = readVarint(message, at);
    const wire = tag.value & 7;
    let value;
    if (wire === 1 || wire === 5) {
      at = tag.next + (wire === 1 ? 8 : 4);
      value = message.subarray(tag.next, at);
    } else {
      const number = readVarint(message, tag.next);
      at = wire === 2 ? number.next + number.value : number.next;
      value = wire === 2 ? message.subarray(number.next, at) : number.value;
    }
    fields[tag.value >> 3] ??= value;
  }
  return fields;
}

const opusFormat = 2;

/** What the given Steam IDs say between the ticks: one Opus packet each. */
export async function readVoices(source, startTick, endTick, speakers) {
  const wanted = new Set(speakers);
  const voices = [];
  const file = await open(source, "r");
  try {
    await readHeader(file);
    for await (const frame of demoFrames(file, (await file.stat()).size)) {
      if (isOver(frame, endTick)) break;
      if (frame.tick < startTick || frame.tick > endTick || !packetCommands.has(frame.kind)) continue;
      const body = await frame.body();
      const { 3: data } = fieldsOf(frame.command & compressedFlag ? snappyDecompress(body) : body);
      if (!data) continue;
      const reader = bitReader(data);
      while (reader.left() > 7) {
        const type = reader.type();
        const size = reader.varint();
        if (size * 8 > reader.left()) throw new Error("demo_message_invalid");
        if (type !== voiceMessage) { reader.skipBytes(size); continue; }
        const message = Buffer.alloc(size);
        for (let index = 0; index < size; index += 1) message[index] = reader.bits(8);
        const speaker = speakerOf(message);
        if (speaker === null || !wanted.has(speaker)) continue;
        const audio = fieldsOf(fieldsOf(message)[1] ?? Buffer.alloc(0));
        if (!audio[2]?.length) continue;
        if (audio[1] !== opusFormat || (audio[7] ?? 1) !== 1) throw new Error("demo_voice_format_unknown");
        // The frame may be read over by the next one, so the packet is copied.
        voices.push({
          speaker, tick: frame.tick, order: audio[4] ?? 0, packet: Buffer.from(audio[2]),
        });
      }
    }
  } finally {
    await file.close();
  }
  return voices;
}

/**
 * Writes a copy of the demo in which only the given Steam IDs speak between the
 * ticks. Returns false, and writes nothing, when that is already so.
 */
export async function writeQuietDemo(source, target, startTick, endTick, speakers = []) {
  const keep = new Set(speakers);
  const file = await open(source, "r");
  const replaced = [];
  let header;
  let size;
  try {
    size = (await file.stat()).size;
    header = await readHeader(file);
    for await (const frame of demoFrames(file, size)) {
      if (frame.tick >= startTick && frame.tick <= endTick && packetCommands.has(frame.kind)) {
        const quiet = quietFrame(frame.command, frame.tickBytes, await frame.body(), keep);
        if (quiet) replaced.push({ from: frame.from, to: frame.to, frame: quiet });
      }
      if (isOver(frame, endTick)) break;
    }
  } finally {
    await file.close();
  }
  if (replaced.length === 0) return false;

  // The header points at two places near the end, which have moved.
  for (const at of [8, 12]) {
    const place = header.readInt32LE(at);
    const moved = replaced
      .filter((item) => item.to <= place)
      .reduce((sum, item) => sum + item.frame.length - (item.to - item.from), 0);
    header.writeInt32LE(place + moved, at);
  }
  const output = createWriteStream(target, { flags: "wx", mode: 0o600 });
  await pipeline(async function* () {
    yield header;
    let copied = headerBytes;
    for (const { from, to, frame } of replaced) {
      if (from > copied) yield* createReadStream(source, { start: copied, end: from - 1 });
      yield frame;
      copied = to;
    }
    if (copied < size) yield* createReadStream(source, { start: copied, end: size - 1 });
  }, output);
  return true;
}
