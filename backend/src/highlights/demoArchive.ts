import { Readable, type Transform } from "node:stream";
import { createGunzip, createZstdDecompress } from "node:zlib";
import { DemoAcquisitionError } from "./errors.js";

export type DemoFileKind = "demo" | "gzip" | "zstd";

/** Tells a demo or a packed demo by its first bytes; the file's name proves nothing. */
export function demoFileKind(start: Buffer): DemoFileKind | null {
  if (start.subarray(0, 8).equals(Buffer.from("PBDEMS2\0", "ascii"))) return "demo";
  if (start.subarray(0, 2).equals(Buffer.from([0x1f, 0x8b]))) return "gzip";
  if (start.subarray(0, 4).equals(Buffer.from([0x28, 0xb5, 0x2f, 0xfd]))) return "zstd";
  return null;
}

async function* unpack(source: AsyncIterable<Buffer>): AsyncGenerator<Buffer> {
  const chunks = source[Symbol.asyncIterator]();
  const first = await chunks.next();
  const kind = first.done ? null : demoFileKind(first.value);
  if (!kind) throw new DemoAcquisitionError("unsupported_demo_file", false);
  async function* all() {
    yield first.value as Buffer;
    for (let next = await chunks.next(); !next.done; next = await chunks.next()) {
      yield next.value;
    }
  }
  if (kind === "demo") {
    yield* all();
    return;
  }
  const opener: Transform = kind === "gzip" ? createGunzip() : createZstdDecompress();
  let sourceError: unknown;
  const input = Readable.from(all(), { objectMode: false });
  input.once("error", (error) => {
    sourceError = error;
    opener.destroy(error);
  });
  input.pipe(opener);
  try {
    yield* opener as AsyncIterable<Buffer>;
  } catch {
    // A part that could not be read is tried again; a broken archive is not.
    throw sourceError ?? new DemoAcquisitionError("demo_archive_broken", false);
  } finally {
    input.destroy();
    opener.destroy();
  }
}

/** The demo inside the file, unpacked as it is read. The reader limits its size. */
export function openDemoFile(source: AsyncIterable<Buffer>): Readable {
  return Readable.from(unpack(source), { objectMode: false });
}
