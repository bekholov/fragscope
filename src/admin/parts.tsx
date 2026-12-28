import { RefreshCw } from "lucide-react";
import { useState, type ReactNode } from "react";
import { WebApp } from "../telegramWebApp";
import { errorName } from "./format";

/** A button that asks once more in place before it acts. */
export function ConfirmButton({ label, question, busy, onConfirm }: {
  label: string;
  question: string;
  busy: boolean;
  onConfirm: () => void;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button type="button" className="quiet" disabled={busy} onClick={() => setAsking(true)}>
        {label}
      </button>
    );
  }
  return (
    <span className="confirm" role="group" aria-label={question}>
      <span>{question}</span>
      <button
        type="button"
        className="danger"
        disabled={busy}
        onClick={() => {
          setAsking(false);
          onConfirm();
        }}
      >
        Ha
      </button>
      <button type="button" className="quiet" onClick={() => setAsking(false)}>Yo‘q</button>
    </span>
  );
}

const access: Record<string, string> = {
  telegram_sign_in_required: "Kirish muddati tugadi. Panelni yoping va botdan qayta oching.",
  sign_in_required: "Avval saytga Steam orqali kiring, keyin shu sahifani yangilang.",
  not_an_admin: "Bu panel faqat Nishon egasi uchun. Saytda Telegram akkauntingiz ulanganini tekshiring.",
  admin_panel_not_configured: "Panel serverda hali yoqilmagan: TELEGRAM_ADMIN_IDS kiritilmagan.",
};

export function Failure({ code, onRetry }: { code: string; onRetry: () => void }) {
  return (
    <div className="message" role="alert">
      <p>{access[code] ?? (code === "network" ? errorName(code) : "Ma’lumotni yuklab bo‘lmadi.")}</p>
      {!access[code] && <button type="button" onClick={onRetry}>Qayta urinish</button>}
      {access[code] && !WebApp.initData && <a href="/#dashboard/profile">Saytga o‘tish</a>}
    </div>
  );
}

export function Page({ title, count, loading, reload, children }: {
  title: string;
  count?: number;
  loading: boolean;
  reload: () => void;
  children: ReactNode;
}) {
  return (
    <main aria-busy={loading}>
      <div className="page-title">
        <h1>{title}{count !== undefined && <span className="title-count"> {count}</span>}</h1>
        <button type="button" className="reload" onClick={reload} aria-label="Yangilash">
          <RefreshCw size={20} className={loading ? "is-turning" : ""} aria-hidden="true" />
        </button>
      </div>
      {children}
    </main>
  );
}
