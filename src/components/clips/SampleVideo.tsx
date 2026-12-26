import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { samplePicture, type SampleLanguage } from "./samplePicture";

/** A real clip with our design, shown to people who have none yet. */
function SampleVideo({ language, label }: { language: SampleLanguage; label: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    void video.current?.play().catch(() => undefined);
  }, []);

  const toggle = () => {
    const element = video.current;
    if (!element) return;
    if (element.paused) void element.play().catch(() => undefined);
    else element.pause();
  };

  return (
    <>
      <video
        ref={video}
        src={`/media/klip-namuna-${language}.mp4`}
        poster={samplePicture(language)}
        width={960}
        height={540}
        muted
        loop
        playsInline
        preload="metadata"
        aria-label={label}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      />
      <button type="button" onClick={toggle} aria-label={label} aria-pressed={playing}>
        {playing ? <Pause size={18} /> : <Play size={18} />}
      </button>
    </>
  );
}

export default SampleVideo;
