import { Share2 } from "lucide-react";
import { useId, useState } from "react";
import type { Translations } from "../../i18n/types";
import { shareUrl, telegramShareUrl } from "../../shareLink";

type ShareVideoProps = {
  t: Translations;
  /** Null while the clip is private. */
  path: string | null;
  onShare: (open: boolean) => Promise<void>;
};

function ShareVideo({ t, path, onShare }: ShareVideoProps) {
  const [open, setOpen] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState(false);
  const [copied, setCopied] = useState(false);
  const panel = useId();

  const change = async (share: boolean) => {
    setWorking(true);
    setError(false);
    setCopied(false);
    try {
      await onShare(share);
      setOpen(share);
    } catch {
      setError(true);
      setOpen(true);
    } finally {
      setWorking(false);
    }
  };
  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // The address stays selectable in the field.
    }
  };

  return (
    <>
      <button
        type="button"
        className={`clip-share${path ? " is-shared" : ""}`}
        aria-label={t.shareVideo}
        title={t.shareVideo}
        aria-expanded={open}
        aria-controls={open ? panel : undefined}
        disabled={working}
        onClick={() => {
          if (open) setOpen(false);
          else if (path) setOpen(true);
          else void change(true);
        }}
      >
        <Share2 size={20} aria-hidden="true" />
      </button>
      {open ? (
        <div className="clip-share-panel" id={panel}>
          {error ? <p role="alert">{t.shareVideoError}</p> : null}
          {path ? (
            <>
              <p>{t.shareVideoText}</p>
              <input
                readOnly
                aria-label={t.shareVideoLink}
                value={shareUrl(path)}
                onFocus={(event) => event.target.select()}
              />
              <div>
                <button type="button" className="is-main" onClick={() => void copy(shareUrl(path))}>
                  <span aria-live="polite">{copied ? t.shareVideoCopied : t.shareVideoCopy}</span>
                </button>
                <a href={telegramShareUrl(path)} target="_blank" rel="noreferrer">
                  {t.shareVideoTelegram}
                </a>
                <button type="button" disabled={working} onClick={() => void change(false)}>
                  {t.shareVideoClose}
                </button>
              </div>
            </>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

export default ShareVideo;
