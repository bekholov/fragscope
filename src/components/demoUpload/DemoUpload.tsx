import { useEffect, useId, useState, type FormEvent } from "react";
import {
  resumeUpload, sendDemo, sendDemoLink, stopSending, useDemoUpload,
} from "../../statistics/demoUpload";
import type { AppLanguage as Language } from "../../miniapp/api";
import { matchRoomUrl } from "./demoLinks";
import { demoErrorText, demoUploadText } from "./demoUploadText";
import "./demoUpload.css";

/** Takes a FACEIT match by its link or as a file, on the site and in the mini app. */
function DemoUpload({ language, onDone, openLink }: {
  language: Language;
  onDone: () => void;
  /** Opens FACEIT outside Telegram's window; the site uses a plain link. */
  openLink?: (url: string) => void;
}) {
  const t = demoUploadText[language];
  const upload = useDemoUpload();
  const fileId = useId();
  const linkId = useId();
  const [link, setLink] = useState("");
  const [room, setRoom] = useState<string | null>(null);
  const busy = upload.step === "sending" || upload.step === "fetching" ||
    upload.step === "checking";

  useEffect(() => { void resumeUpload(); }, []);
  useEffect(() => {
    if (upload.step === "done") onDone();
  }, [upload.step, onDone]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const found = matchRoomUrl(link);
    if (found) setRoom(found);
    else if (link.trim()) void sendDemoLink(link.trim());
    setLink("");
  };

  const pickFile = (main: boolean) => (
    <div className="demo-add-file">
      <input
        id={fileId}
        type="file"
        accept=".dem,.gz,.zst"
        onChange={(event) => {
          const file = event.target.files?.[0];
          // The same file can be picked again after a failure.
          event.target.value = "";
          if (file) void sendDemo(file);
        }}
      />
      <label htmlFor={fileId} className={main ? "demo-add-main" : "demo-add-quiet"}>{t.file}</label>
    </div>
  );
  const linkForm = (main: boolean) => (
    <form className="demo-add-link" onSubmit={submit}>
      <label htmlFor={linkId}>{main ? t.link : t.downloadLink}</label>
      <input
        id={linkId}
        type="text"
        inputMode="url"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        maxLength={8192}
        placeholder={main ? "https://www.faceit.com/..." : t.downloadLink}
        value={link}
        onChange={(event) => setLink(event.target.value)}
      />
      {link.trim() ? (
        <button type="submit" className={main ? "demo-add-main" : "demo-add-quiet"}>{t.next}</button>
      ) : null}
    </form>
  );

  return (
    <section className="demo-add" id="demo-add">
      <h2>{busy || !room ? t.title : t.roomTitle}</h2>
      {upload.step === "sending" ? (
        <div className="demo-add-now">
          <p>{t.sending} {upload.percent}%</p>
          <progress max={100} value={upload.percent} aria-label={t.sending} />
          <button type="button" className="demo-add-quiet" onClick={stopSending}>{t.stop}</button>
        </div>
      ) : null}
      {upload.step === "fetching" ? (
        <div className="demo-add-now">
          <p>{t.fetching}{upload.percent === null ? "" : ` ${upload.percent}%`}</p>
          <progress max={100} value={upload.percent ?? undefined} aria-label={t.fetching} />
          <p className="demo-add-dim">{t.fetchingText}</p>
        </div>
      ) : null}
      {upload.step === "checking" ? <p role="status">{t.checking}</p> : null}
      {upload.step === "done" ? <p role="status">{t.done}</p> : null}
      {upload.step === "failed" ? (
        <p className="demo-add-error" role="alert">{demoErrorText(language, upload.code)}</p>
      ) : null}
      {!busy && !room ? (
        <>
          <p className="demo-add-dim">{t.hint}</p>
          <div className="demo-add-ways">
            {linkForm(true)}
            <span>{t.or}</span>
            {pickFile(false)}
          </div>
        </>
      ) : null}
      {!busy && room ? (
        <>
          <p className="demo-add-dim">{t.roomText}</p>
          <ol>
            <li>
              <p>{t.stepOpen}</p>
              <a
                className="demo-add-main"
                href={room}
                target="_blank"
                rel="noreferrer"
                onClick={openLink && ((event) => {
                  event.preventDefault();
                  openLink(room);
                })}
              >
                {t.openRoom}
              </a>
            </li>
            <li>
              <p>{t.stepBring}</p>
              {pickFile(true)}
              {linkForm(false)}
              <details>
                <summary>{t.copyTitle}</summary>
                <p>{t.copyText}</p>
              </details>
            </li>
          </ol>
          <button type="button" className="demo-add-back" onClick={() => setRoom(null)}>
            {t.otherMatch}
          </button>
        </>
      ) : null}
    </section>
  );
}

export default DemoUpload;
