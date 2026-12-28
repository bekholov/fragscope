import { limitText, type LimitLanguage } from "../../../backend/src/highlights/limitText";
import "./storageNote.css";

type StorageNoteProps = {
  language: LimitLanguage;
  graceUntil: string | null;
  full: boolean;
  /** No clip may be deleted by itself any more. */
  allKept: boolean;
  limitBytes: number | null;
};

/** Says beforehand which clips will go and how to keep them. */
function StorageNote({ language, graceUntil, full, allKept, limitBytes }: StorageNoteProps) {
  const t = limitText[language];
  const text = graceUntil && limitBytes !== null
    ? t.grace(t.size(limitBytes), t.date(graceUntil))
    : full ? allKept ? t.allKept : t.full : null;
  return text ? <p className="storage-note" role="status">{text}</p> : null;
}

export default StorageNote;
