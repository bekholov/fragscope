import { Shield } from "lucide-react";
import type { Translations } from "../i18n/types";

/** The owner's way into the panel, drawn like the other menu items around it. */
export function AdminLink({ t, count, className, size }: {
  t: Translations;
  count: number | null;
  className: string;
  size: number;
}) {
  return (
    <a
      className={`${className} admin-link`}
      href="/admin.html"
      aria-label={count ? `${t.adminPanel}, ${t.adminProblems}: ${count}` : t.adminPanel}
    >
      <Shield className="nav-icon" size={size} strokeWidth={1.8} aria-hidden="true" />
      <small>{t.adminShort}</small>
      {count ? <b>{count}</b> : null}
    </a>
  );
}
