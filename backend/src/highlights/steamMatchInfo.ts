/**
 * When the match was played, from the ".dem.info" file Steam gives with a demo.
 * It is a protobuf message: field 1 is the match id, field 2 the Unix time.
 */
export function playedAt(info: Uint8Array): Date | null {
  let at = 0;
  const number = (): bigint | null => {
    let value = 0n;
    for (let shift = 0n; at < info.length && shift < 70n; shift += 7n) {
      const byte = info[at++];
      value |= BigInt(byte & 0x7f) << shift;
      if (byte < 0x80) return value;
    }
    return null;
  };
  if (number() !== 0x08n || number() === null || number() !== 0x10n) return null;
  const seconds = Number(number() ?? 0n);
  // CS2 came out in 2023; anything far from now is not a time.
  const time = seconds * 1000;
  return time > Date.UTC(2023, 0) && time < Date.now() + 86_400_000 ? new Date(time) : null;
}
