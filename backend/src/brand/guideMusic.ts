// The quiet tune under the guide film, made here note by note, so nobody else
// owns it: dutar-like plucks over a soft doira.
const rate = 44_100;
const beat = 60 / 88;

/** A small fixed noise source, so the same film always gets the same sound. */
function noise(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) >>> 0;
    return state / 2 ** 31 - 1;
  };
}

/** A plucked string: a short burst of noise that circles and grows dull. */
function pluck(out: Float32Array, at: number, pitch: number, loud: number): void {
  const random = noise(Math.round(pitch * 100));
  const ring = Float32Array.from({ length: Math.round(rate / pitch) }, random);
  for (let pass = 0; pass < 2; pass += 1) {
    for (let index = 1; index < ring.length; index += 1) ring[index] = (ring[index] + ring[index - 1]) / 2;
  }
  // The ring holds whole samples only; reading it a little faster or slower tunes it.
  const speed = pitch * (ring.length + 0.5) / rate;
  const string = new Float32Array(Math.ceil(rate * 1.6 * speed) + 2);
  for (let index = 0; index < string.length; index += 1) {
    const place = index % ring.length;
    string[index] = ring[place];
    ring[place] = (ring[place] + ring[(place + 1) % ring.length]) * 0.498;
  }
  const start = Math.round(at * rate);
  for (let index = 0; index < rate * 1.6 && start + index < out.length; index += 1) {
    const low = Math.floor(index * speed);
    const part = index * speed - low;
    const value = string[low] * (1 - part) + string[low + 1] * part;
    out[start + index] += value * loud * Math.min(1, index / 60);
  }
}

/** The doira: "bum" in the middle of the skin, "bak" at its edge. */
function drum(out: Float32Array, at: number, kind: "bum" | "bak", loud: number): void {
  const random = noise(Math.round(at * 1000) + 7);
  const start = Math.round(at * rate);
  let soft = 0;
  for (let index = 0; index < rate * 0.4 && start + index < out.length; index += 1) {
    const time = index / rate;
    soft += (random() - soft) * 0.25;
    out[start + index] += loud * (kind === "bum"
      ? Math.sin(2 * Math.PI * (78 * time + 1.6 * (1 - Math.exp(-time * 30)))) * Math.exp(-time * 11)
      : (Math.sin(2 * Math.PI * 310 * time) * 0.35 + soft) * Math.exp(-time * 38));
  }
}

// Steps of the scale from D: D E F G A B C.
const scale = [0, 2, 3, 5, 7, 9, 10];
const pitch = (step: number) =>
  146.83 * 2 ** ((scale[((step % 7) + 7) % 7] + 12 * Math.floor(step / 7)) / 12);

// Eighths of four bars; null is a rest.
const melody: Array<number | null> = [
  7, null, 8, 9, 11, null, 9, 8, 9, null, 8, 7, 8, null, null, null,
  7, null, 8, 9, 11, null, 12, 11, 9, 8, 7, 8, 7, null, null, null,
];
const bass = [0, 3, 4, 0];

/** The tune as a WAV file, fading in and out. */
export function guideMusic(seconds: number): Buffer {
  const out = new Float32Array(Math.round(seconds * rate));
  const eighth = beat / 2;
  for (let step = 0; step * eighth < seconds; step += 1) {
    const at = step * eighth;
    const place = step % 8;
    const bar = Math.floor(step / 8);
    const note = melody[step % melody.length];
    // The tune rests every third time, only the strings below go on.
    if (note !== null && bar % 12 < 8) pluck(out, at, pitch(note), 0.3);
    if (place % 4 === 0) pluck(out, at, pitch(bass[bar % 4]), 0.32);
    if (place % 4 === 2) pluck(out, at, pitch(bass[bar % 4] + 4), 0.17);
    if (place === 0 || place === 3) drum(out, at, "bum", 0.3);
    if (place === 2 || place === 5 || place === 6) drum(out, at, "bak", 0.13);
  }
  const wav = Buffer.alloc(44 + out.length * 2);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + out.length * 2, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(out.length * 2, 40);
  out.forEach((value, index) => {
    const edge = Math.min(1, index / rate, (out.length - index) / (rate * 2.5));
    wav.writeInt16LE(Math.round(Math.max(-1, Math.min(1, value * edge * 0.8)) * 32_767), 44 + index * 2);
  });
  return wav;
}
