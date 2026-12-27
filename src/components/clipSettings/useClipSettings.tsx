import { useCallback, useState, type ReactNode } from "react";
import type { AppLanguage } from "../../miniapp/api";
import type { ClipChoice } from "./clipSettingsText";
import ClipSettings, { type ClipSubject } from "./ClipSettings";

type Asked = ClipSubject & { answer: (choice: ClipChoice | null) => void };

/** Shows the settings before a clip is made; null means the person changed their mind. */
export function useClipSettings(language: AppLanguage): {
  ask: (subject: ClipSubject) => Promise<ClipChoice | null>;
  settings: ReactNode;
} {
  const [asked, setAsked] = useState<Asked | null>(null);
  const ask = useCallback((subject: ClipSubject) => new Promise<ClipChoice | null>(
    (resolve) => setAsked({
      ...subject,
      answer: (choice) => {
        setAsked(null);
        resolve(choice);
      },
    }),
  ), []);
  return {
    ask,
    settings: asked ? <ClipSettings {...asked} language={language} onAnswer={asked.answer} /> : null,
  };
}
