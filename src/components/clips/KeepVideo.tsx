import { Pin } from "lucide-react";
import { useState } from "react";
import { limitText, type LimitLanguage } from "../../../backend/src/highlights/limitText";
import "./keepVideo.css";

type KeepVideoProps = {
  language: LimitLanguage;
  kept: boolean;
  onKeep: (keep: boolean) => Promise<void>;
};

/** Marks a clip that must stay when old ones are deleted to make room. */
function KeepVideo({ language, kept, onKeep }: KeepVideoProps) {
  const t = limitText[language];
  const [state, setState] = useState<"idle" | "working" | "error">("idle");
  const change = async () => {
    setState("working");
    try {
      await onKeep(!kept);
      setState("idle");
    } catch {
      setState("error");
    }
  };
  return (
    <>
      <button
        type="button"
        className={`clip-keep${kept ? " is-kept" : ""}`}
        aria-pressed={kept}
        title={t.keepNote}
        disabled={state === "working"}
        onClick={() => void change()}
      >
        <Pin size={18} aria-hidden="true" />
        {kept ? t.kept : t.keep}
      </button>
      {state === "error" ? <p className="clip-keep-error" role="alert">{t.keepError}</p> : null}
    </>
  );
}

export default KeepVideo;
