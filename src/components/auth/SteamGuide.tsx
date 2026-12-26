import { CirclePlay } from "lucide-react";
import type { SampleLanguage } from "../clips/samplePicture";
import "./steamGuide.css";

const titles: Record<SampleLanguage, string> = {
  uz: "Qanday ulanadi? Qisqa video",
  ru: "Как подключить? Короткое видео",
  en: "How does it work? A short video",
};

/** The film about connecting Steam (backend/src/brand/steamGuide.ts). */
function SteamGuide({ language, open = false }: { language: SampleLanguage; open?: boolean }) {
  return (
    <details className="steam-guide" open={open}>
      <summary>
        <CirclePlay size={22} aria-hidden="true" />
        {titles[language]}
      </summary>
      <video
        key={language}
        src={`/media/steam-ulash-${language}.mp4`}
        poster={`/media/steam-ulash-${language}.jpg`}
        width={1080}
        height={1080}
        controls
        playsInline
        preload="none"
        aria-label={titles[language]}
      />
    </details>
  );
}

export default SteamGuide;
