import { useEffect, useState } from "react";
import { sampleClips, type SampleClip } from "./samplePicture";

export type SampleReel = {
  /** Null until the browser has picked: the pre-rendered page is the same for everyone. */
  clip: SampleClip | null;
  show: (clip: SampleClip) => void;
  next: () => void;
};

// Picked once per visit, so two players on one page never show the same clip.
const start = Math.floor(Math.random() * sampleClips.length);

/** Everyone starts with a different clip; when it ends, the next one follows. */
export function useSampleReel(offset = 0): SampleReel {
  const [index, setIndex] = useState<number | null>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setIndex((start + offset) % sampleClips.length));
    return () => cancelAnimationFrame(frame);
  }, [offset]);
  return {
    clip: index === null ? null : sampleClips[index],
    show: (clip) => setIndex(sampleClips.indexOf(clip)),
    next: () => setIndex((now) => ((now ?? 0) + 1) % sampleClips.length),
  };
}
