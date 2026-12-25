import { useEffect, useId } from "react";
import type { Translations } from "../../i18n/types";
import {
  resumeUpload, sendDemo, stopSending, useDemoUpload,
} from "../../statistics/demoUpload";

function errorText(t: Translations, code: string): string {
  switch (code) {
    case "steam_account_not_linked": return t.uploadErrorSteam;
    case "file_too_large": return t.uploadErrorSize;
    case "unsupported_demo_file":
    case "invalid_demo_format":
    case "demo_archive_broken": return t.uploadErrorFile;
    case "player_not_in_demo": return t.uploadErrorPlayer;
    case "upload_in_progress": return t.uploadErrorBusy;
    case "uploads_paused": return t.uploadErrorPaused;
    case "daily_upload_limit_reached": return t.uploadErrorDaily;
    default: return t.uploadErrorOther;
  }
}

function DemoUpload({ t, onDone }: { t: Translations; onDone: () => void }) {
  const upload = useDemoUpload();
  const inputId = useId();
  const busy = upload.step === "sending" || upload.step === "checking";

  useEffect(() => { void resumeUpload(); }, []);
  useEffect(() => {
    if (upload.step === "done") onDone();
  }, [upload.step, onDone]);

  return (
    <section className="demo-upload">
      <div>
        <h2>{t.uploadTitle}</h2>
        <p>{t.uploadText}</p>
      </div>
      {upload.step === "sending" ? (
        <div className="demo-upload-now">
          <p>{t.uploadSending} {upload.percent}%</p>
          <progress max={100} value={upload.percent} aria-label={t.uploadSending} />
          <button type="button" className="moment-quiet" onClick={stopSending}>
            {t.uploadCancel}
          </button>
        </div>
      ) : null}
      {upload.step === "checking" ? <p role="status">{t.uploadChecking}</p> : null}
      {upload.step === "done" ? <p role="status">{t.uploadDone}</p> : null}
      {upload.step === "failed" ? (
        <p className="demo-upload-error" role="alert">{errorText(t, upload.code)}</p>
      ) : null}
      {!busy ? (
        <div className="demo-upload-pick">
          <input
            id={inputId}
            type="file"
            accept=".dem,.gz,.zst"
            onChange={(event) => {
              const file = event.target.files?.[0];
              // The same file can be picked again after a failure.
              event.target.value = "";
              if (file) void sendDemo(file);
            }}
          />
          <label htmlFor={inputId} className="moment-main">{t.uploadChoose}</label>
        </div>
      ) : null}
    </section>
  );
}

export default DemoUpload;
