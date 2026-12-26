import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import type { SampleLanguage } from "./samplePicture";
import { useSampleReel, type SampleReel } from "./useSampleReel";

type Props = { language: SampleLanguage; label: string };

/** Real clips with our design, one after another. */
function SampleVideo({ language, label, reel, inView = false }: Props & {
  reel: SampleReel;
  /** Plays only while it is on the screen, without a button. */
  inView?: boolean;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const paused = useRef(false);
  const [playing, setPlaying] = useState(false);
  const file = reel.clip && `/media/${reel.clip.file}-${language}`;

  useEffect(() => {
    const element = video.current;
    if (!file || !element || paused.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const play = () => void element.play().catch(() => undefined);
    if (!inView || !("IntersectionObserver" in window)) {
      play();
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) play();
      else element.pause();
    }, { threshold: 0.4 });
    observer.observe(element);
    return () => observer.disconnect();
  }, [file, inView]);

  const toggle = () => {
    const element = video.current;
    if (!element) return;
    paused.current = !element.paused;
    if (element.paused) void element.play().catch(() => undefined);
    else element.pause();
  };

  return (
    <>
      <video
        ref={video}
        src={file ? `${file}.mp4` : undefined}
        poster={file ? `${file}.jpg` : undefined}
        width={960}
        height={540}
        muted
        playsInline
        preload={inView ? "none" : "metadata"}
        tabIndex={inView ? -1 : undefined}
        aria-label={label}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={reel.next}
      />
      {inView ? null : (
        <button type="button" onClick={toggle} aria-label={label} aria-pressed={playing}>
          {playing ? <Pause size={18} /> : <Play size={18} />}
        </button>
      )}
    </>
  );
}

/** The same, for a page that shows nothing else about the clip. */
export function SampleVideos(props: Props) {
  return <SampleVideo {...props} reel={useSampleReel()} />;
}

export default SampleVideo;
