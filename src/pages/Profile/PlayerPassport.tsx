import { useEffect, useState } from "react";
import { clipLimitText } from "../../clipLimit";
import { pepper } from "../../components/moments/pepper";
import type { Translations } from "../../i18n/types";
import { getSubscriptionOverview, type SubscriptionOverview } from "../../statistics/api";

type PlayerPassportProps = {
  t: Translations;
  name: string;
  avatar: string | null;
  steam: boolean;
  /** null while the server has not answered yet. */
  codes: boolean | null;
  telegram: boolean;
};

function PlayerPassport({ t, name, avatar, steam, codes, telegram }: PlayerPassportProps) {
  const [overview, setOverview] = useState<SubscriptionOverview | null>(null);

  useEffect(() => {
    let active = true;
    void getSubscriptionOverview().then((next) => {
      if (active) setOverview(next);
    }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  const plan = overview?.subscription;
  const limit = overview?.usage.monthly_highlight_limit ?? null;
  const used = overview
    ? overview.usage.reserved_highlights + overview.usage.completed_highlights
    : 0;
  const marks = [
    { name: "Steam", linked: steam, color: "#7d93ff" },
    { name: t.profileCodes, linked: codes, color: "var(--grade-rare)" },
    { name: "Telegram", linked: telegram, color: "#2cc4ae" },
  ];

  return (
    <section className="passport" aria-label={name}>
      <div className="passport-rim" aria-hidden="true" />
      <div className="passport-player">
        {avatar ? (
          <img src={avatar} alt="" width={76} height={76} referrerPolicy="no-referrer" />
        ) : (
          <span className="passport-letter" aria-hidden="true">{[...name][0]?.toUpperCase()}</span>
        )}
        <div>
          <strong>{name}</strong>
          {plan ? (
            <p>
              {t.subscriptionTitle}:{" "}
              {plan.plan_code === "free" ? t.subscriptionFreePlan : plan.display_name}
            </p>
          ) : null}
        </div>
      </div>
      {limit !== null ? (
        <div className="passport-usage">
          <p><span>{t.subscriptionUsage}</span><b>{used} / {clipLimitText(limit)}</b></p>
          <div aria-hidden="true">
            <i style={{ width: `${Math.min(100, (used / Math.max(limit, 1)) * 100)}%` }} />
          </div>
        </div>
      ) : null}
      <ul>
        {marks.map((mark) => (
          <li key={mark.name} className={mark.linked ? "is-linked" : undefined}>
            <svg
              viewBox="-18 -34 38 52"
              aria-hidden="true"
              style={mark.linked ? { color: mark.color } : undefined}
            >
              <path fill="currentColor" fillRule="evenodd" d={pepper} />
            </svg>
            <strong>{mark.name}</strong>
            <small>
              {mark.linked === null
                ? "…"
                : mark.linked ? t.steamAccountLinked : t.steamAccountNotLinked}
            </small>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default PlayerPassport;
