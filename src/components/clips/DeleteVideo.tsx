import { Trash2 } from "lucide-react";
import { useState } from "react";
import type { Translations } from "../../i18n/types";

type DeleteVideoProps = {
  t: Translations;
  onDelete: () => Promise<void>;
};

// Asks once more, because a deleted clip cannot be brought back.
function DeleteVideo({ t, onDelete }: DeleteVideoProps) {
  const [state, setState] = useState<"idle" | "asking" | "working" | "error">("idle");

  const remove = async () => {
    setState("working");
    try {
      await onDelete();
    } catch {
      setState("error");
    }
  };

  if (state === "idle") {
    return (
      <button
        type="button"
        className="video-delete"
        aria-label={t.deleteVideo}
        title={t.deleteVideo}
        onClick={() => setState("asking")}
      >
        <Trash2 size={20} aria-hidden="true" />
      </button>
    );
  }
  return (
    <div className="video-delete-ask">
      <p role={state === "error" ? "alert" : undefined}>
        {state === "error" ? t.deleteVideoError : t.deleteVideoAsk}
      </p>
      <button
        type="button"
        className="is-danger"
        disabled={state === "working"}
        onClick={() => void remove()}
      >
        {state === "working" ? t.deleteVideoWorking : t.deleteVideoYes}
      </button>
      <button type="button" disabled={state === "working"} onClick={() => setState("idle")}>
        {t.deleteVideoNo}
      </button>
    </div>
  );
}

export default DeleteVideo;
