import { useState } from "react";
import type { Translations } from "../../i18n/types";
import { WebApp } from "../../telegramWebApp";

const storageKey = "nishon_own_computer";

function isOwnComputer(userId: string): boolean {
  try {
    return window.localStorage.getItem(storageKey) === userId;
  } catch {
    return false;
  }
}

// Nobody sits down at a shared phone: only a computer gets the question.
function isPhone(): boolean {
  return window.matchMedia?.("(hover: none) and (pointer: coarse)").matches ?? false;
}

type SharedComputerNoteProps = {
  userId: string;
  t: Translations;
  onLogout: () => void;
};

// Many players sign in from a computer club. The answer is kept per account,
// so the next person on the same computer is asked again.
function SharedComputerNote({ userId, t, onLogout }: SharedComputerNoteProps) {
  const [hidden, setHidden] = useState(() =>
    Boolean(WebApp.initData) || isPhone() || isOwnComputer(userId)
  );
  if (hidden) return null;

  const keep = () => {
    try {
      window.localStorage.setItem(storageKey, userId);
    } catch {
      // The note then comes back on the next visit.
    }
    setHidden(true);
  };

  return (
    <aside className="shared-note" aria-labelledby="shared-note-title">
      <div>
        <h2 id="shared-note-title">{t.sharedComputerTitle}</h2>
        <p>{t.sharedComputerText}</p>
      </div>
      <div className="shared-note-actions">
        <button type="button" className="moment-main" onClick={keep}>{t.sharedComputerMine}</button>
        <button type="button" className="moment-quiet" onClick={onLogout}>{t.logout}</button>
        <a href="https://steamcommunity.com/" target="_blank" rel="noreferrer">
          {t.sharedComputerSteam}
        </a>
      </div>
    </aside>
  );
}

export default SharedComputerNote;
