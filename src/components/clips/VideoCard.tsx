import { Download, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Translations } from "../../i18n/types";
import type { HighlightVideo } from "../../statistics/api";
import { momentGrade } from "../../statistics/momentGrade";
import { momentTitleKey } from "../../statistics/momentLabels";
import { formatWeaponName } from "../../statistics/weaponName";
import { formatMapName } from "../maps/mapName";
import GradeMark from "../moments/GradeMark";
import "../moments/moments.css";
import DeleteVideo from "./DeleteVideo";
import ShareVideo from "./ShareVideo";
import "./videoCard.css";

type VideoCardProps = {
  t: Translations;
  video: HighlightVideo;
  onDelete: () => Promise<void>;
  onShare: (open: boolean) => Promise<void>;
};

function formatDuration(durationMs: number): string {
  const totalSeconds = Math.floor(durationMs / 1000);
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, "0")}`;
}

// The play button is gone once the player opens, so the keyboard moves on to it.
const focusPlayer = (player: HTMLVideoElement | null) => player?.focus({ preventScroll: true });

function DownloadMenu({ t, video }: Pick<VideoCardProps, "t" | "video">) {
  const menu = useRef<HTMLDetailsElement>(null);
  const size = (bytes: number) =>
    `${Math.max(1, Math.round(bytes / 1_000_000))} ${t.megabytes}`;
  const wide = `${video.stream_url}?download=1`;

  useEffect(() => {
    const close = (event: Event) => {
      const open = menu.current;
      if (!open?.open) return;
      if (event instanceof KeyboardEvent) {
        if (event.key !== "Escape") return;
        open.querySelector("summary")?.focus();
      } else if (open.contains(event.target as Node)) return;
      open.open = false;
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, []);

  if (!video.vertical_file_size_bytes) {
    return (
      <a className="clip-card-download" href={wide}>
        <Download size={18} aria-hidden="true" />
        {t.downloadVideo}, {size(video.file_size_bytes)}
      </a>
    );
  }
  const close = () => { if (menu.current) menu.current.open = false; };
  return (
    <details className="clip-card-menu" ref={menu}>
      <summary className="clip-card-download">
        <Download size={18} aria-hidden="true" />
        {t.downloadVideo}
      </summary>
      <div>
        <a href={wide} onClick={close}>
          {t.downloadWide} <span>{size(video.file_size_bytes)}</span>
        </a>
        <a href={`${wide}&format=vertical`} onClick={close}>
          {t.downloadVertical} <span>{size(video.vertical_file_size_bytes)}</span>
        </a>
      </div>
    </details>
  );
}

function VideoCard({ t, video, onDelete, onShare }: VideoCardProps) {
  const [playing, setPlaying] = useState(false);
  const title = t[momentTitleKey[video.moment_type]];
  const grade = momentGrade(video.moment_type, video.kill_count);

  return (
    <article className={`clip-card grade-${grade}`}>
      <div className="clip-card-picture">
        {playing ? (
          <video
            ref={focusPlayer}
            controls
            autoPlay
            playsInline
            poster={video.thumbnail_url ?? undefined}
            aria-label={title}
          >
            <source src={video.stream_url} type="video/mp4" />
          </video>
        ) : (
          <>
            {video.thumbnail_url ? <img src={video.thumbnail_url} alt="" loading="lazy" /> : null}
            <span className="clip-card-time">{formatDuration(video.duration_ms)}</span>
            <div className="clip-card-title">
              <GradeMark grade={grade} />
              <div>
                <h3>{title}</h3>
                <p>
                  {video.weapon ? `${formatWeaponName(video.weapon)}, ` : ""}
                  {formatMapName(video.map_name, t.matchMapUnknown)}
                  {`, ${t.roundName.replace("{n}", String(video.round_number))}`}
                </p>
              </div>
            </div>
            <button
              type="button"
              className="clip-card-play"
              aria-label={`${t.watchVideo}: ${title}`}
              onClick={() => setPlaying(true)}
            >
              <span><Play size={26} aria-hidden="true" /></span>
            </button>
          </>
        )}
      </div>
      <footer>
        <dl>
          <div><dt>{t.detectedMomentKills}</dt><dd>{video.kill_count}</dd></div>
          <div><dt>{t.detectedMomentHeadshots}</dt><dd>{video.headshot_count}</dd></div>
          <div><dt>{t.highlightScore}</dt><dd>{video.score ?? "—"}</dd></div>
        </dl>
        <DownloadMenu t={t} video={video} />
        <ShareVideo t={t} path={video.share_path} onShare={onShare} />
        <DeleteVideo t={t} onDelete={onDelete} />
      </footer>
    </article>
  );
}

export default VideoCard;
