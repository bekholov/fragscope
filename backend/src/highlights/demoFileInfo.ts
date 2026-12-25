import { closeSync, fstatSync, openSync, readSync } from "node:fs";

export type DemoFileInfo = {
  playbackTicks: number;
  playbackSeconds: number;
};

const demoStamp = "PBDEMS2\0";
const fileInfoCommand = 2;
const maxFileInfoBytes = 1024 * 1024;

function readVarint(
  bytes: Buffer,
  offset: number,
): { value: number; next: number } | null {
  let value = 0;
  for (let index = 0; index < 10; index += 1) {
    const byte = bytes[offset + index];
    if (byte === undefined) return null;
    value += (byte & 0x7f) * 2 ** (7 * index);
    if ((byte & 0x80) === 0) return { value, next: offset + index + 1 };
  }
  return null;
}

// CDemoFileInfo: field 1 is playback_time (float), field 2 is playback_ticks.
function parseFileInfoMessage(message: Buffer): DemoFileInfo | null {
  let playbackSeconds: number | null = null;
  let playbackTicks: number | null = null;
  let offset = 0;
  while (offset < message.length) {
    const key = readVarint(message, offset);
    if (!key) return null;
    offset = key.next;
    const field = Math.floor(key.value / 8);
    const wireType = key.value % 8;
    if (wireType === 0) {
      const varint = readVarint(message, offset);
      if (!varint) return null;
      if (field === 2) playbackTicks = varint.value;
      offset = varint.next;
    } else if (wireType === 5) {
      if (offset + 4 > message.length) return null;
      if (field === 1) playbackSeconds = message.readFloatLE(offset);
      offset += 4;
    } else if (wireType === 1) {
      offset += 8;
    } else if (wireType === 2) {
      const length = readVarint(message, offset);
      if (!length) return null;
      offset = length.next + length.value;
    } else {
      return null;
    }
  }
  if (
    offset !== message.length ||
    playbackSeconds === null ||
    playbackTicks === null ||
    !Number.isFinite(playbackSeconds) ||
    playbackSeconds <= 0 ||
    !Number.isSafeInteger(playbackTicks) ||
    playbackTicks <= 0
  ) {
    return null;
  }
  return { playbackTicks, playbackSeconds };
}

/**
 * The name of the server that recorded the demo, from CDemoFileHeader, its first
 * command. FACEIT and Valve servers can be told apart by it.
 */
export function readDemoServerName(filePath: string): string | null {
  const file = openSync(filePath, "r");
  try {
    const bytes = Buffer.alloc(4096);
    const start = bytes.subarray(0, readSync(file, bytes, 0, bytes.length, 0));
    if (start.toString("latin1", 0, 8) !== demoStamp) return null;
    const command = readVarint(start, 16);
    const tick = command && readVarint(start, command.next);
    const size = tick && readVarint(start, tick.next);
    if (!command || !size || command.value !== 1) return null;
    const end = Math.min(start.length, size.next + size.value);
    let offset = size.next;
    while (offset < end) {
      const key = readVarint(start, offset);
      const value = key && readVarint(start, key.next);
      if (!key || !value) return null;
      const wireType = key.value % 8;
      if (wireType === 0) offset = value.next;
      else if (wireType === 2) {
        offset = value.next + value.value;
        if (Math.floor(key.value / 8) === 3) {
          return offset <= end ? start.toString("utf8", value.next, offset) : null;
        }
      } else return null;
    }
    return null;
  } finally {
    closeSync(file);
  }
}

/**
 * Reads the demo's own playback summary. demoparser2 does not expose it, and
 * its `game_time` property assumes 64 ticks, so it cannot be used as evidence.
 * Returns null when the summary is missing, e.g. in a truncated recording.
 */
export function readDemoFileInfo(filePath: string): DemoFileInfo | null {
  const file = openSync(filePath, "r");
  try {
    const fileSize = fstatSync(file).size;
    // 8-byte stamp, then the int32 offset of the CDemoFileInfo command.
    const header = Buffer.alloc(12);
    if (
      readSync(file, header, 0, header.length, 0) !== header.length ||
      header.toString("latin1", 0, 8) !== demoStamp
    ) {
      return null;
    }
    const infoOffset = header.readInt32LE(8);
    if (infoOffset < header.length || infoOffset >= fileSize) return null;

    const bytes = Buffer.alloc(Math.min(maxFileInfoBytes, fileSize - infoOffset));
    if (readSync(file, bytes, 0, bytes.length, infoOffset) !== bytes.length) {
      return null;
    }
    // Command, tick and size. A compressed command has a different id and is
    // treated as unavailable.
    const command = readVarint(bytes, 0);
    const tick = command && readVarint(bytes, command.next);
    const size = tick && readVarint(bytes, tick.next);
    if (
      !command ||
      !size ||
      command.value !== fileInfoCommand ||
      size.next + size.value > bytes.length
    ) {
      return null;
    }
    return parseFileInfoMessage(
      bytes.subarray(size.next, size.next + size.value),
    );
  } finally {
    closeSync(file);
  }
}
