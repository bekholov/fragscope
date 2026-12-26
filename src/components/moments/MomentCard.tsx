import { useState } from "react";
import { Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import type { Translations } from "../../i18n/types";
import {
  requestMomentCommentary,
  type FaceitDemoMoment,
  type MomentCommentary,
} from "../../statistics/api";
import { momentGrade } from "../../statistics/momentGrade";
import { momentTitleKey } from "../../statistics/momentLabels";
import { formatWeaponName } from "../../statistics/weaponName";
import { formatMapName } from "../maps/mapName";
import GradeMark from "./GradeMark";
import "./moments.css";

type MomentCardProps = {
  t: Translations;
  moment: FaceitDemoMoment;
  aiCaster?: boolean;
  children?: ReactNode;
};

function formatTimestamp(timestampMs: number): string {
  const totalSeconds = Math.floor(timestampMs / 1000);
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, "0")}`;
}

function MomentCard({ t, moment, aiCaster = false, children }: MomentCardProps) {
  const [commentary, setCommentary] = useState<MomentCommentary | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "error" | "limit">("idle");
  const grade = momentGrade(moment.moment_type, moment.kill_count);

  const askCaster = async () => {
    setState("loading");
    try {
      setCommentary(await requestMomentCommentary(moment.moment_id, t.languageCode));
      setState("idle");
    } catch (error) {
      setState(
        error instanceof Error && error.message === "commentary_limit_reached"
          ? "limit"
          : "error",
      );
    }
  };

  return (
    <article className={`moment grade-${grade}`}>
      <header>
        <GradeMark grade={grade} />
        <h3>{t[momentTitleKey[moment.moment_type]]}</h3>
        {moment.weapon ? <span>{formatWeaponName(moment.weapon)}</span> : null}
      </header>
      <dl>
        <div>
          <dt>{t.detectedMomentMap}</dt>
          <dd>{formatMapName(moment.map_name, t.matchMapUnknown)}</dd>
        </div>
        <div>
          <dt>{t.detectedMomentRound}</dt>
          <dd>{moment.round_number}</dd>
        </div>
        <div>
          <dt>{t.detectedMomentKills}</dt>
          <dd>{moment.kill_count}</dd>
        </div>
        {moment.headshot_count ? (
          <div>
            <dt>{t.detectedMomentHeadshots}</dt>
            <dd>{moment.headshot_count}</dd>
          </div>
        ) : null}
        {moment.score ? (
          <div>
            <dt>{t.highlightScore}</dt>
            <dd>{moment.score}</dd>
          </div>
        ) : null}
        {moment.timestamp_ms ? (
          <div>
            <dt>{t.detectedMomentTimestamp}</dt>
            <dd>{formatTimestamp(moment.timestamp_ms)}</dd>
          </div>
        ) : null}
      </dl>
      {commentary ? (
        <div className="moment-call">
          <strong>{commentary.title}</strong>
          <p>{commentary.commentary}</p>
          <p>{t.casterTip}: {commentary.tip}</p>
          <small>{t.casterByAi}</small>
        </div>
      ) : null}
      {state === "error" || state === "limit" ? (
        <p className="moment-error" role="alert">
          {state === "limit" ? t.casterLimit : t.casterError}
        </p>
      ) : null}
      {children || (aiCaster && !commentary) ? (
        <footer>
          {children}
          {aiCaster && !commentary ? (
            <button
              type="button"
              className="moment-quiet"
              disabled={state === "loading"}
              onClick={() => void askCaster()}
            >
              <Sparkles size={15} aria-hidden="true" />
              {state === "loading" ? t.casterLoading : t.casterButton}
            </button>
          ) : null}
        </footer>
      ) : null}
    </article>
  );
}

export default MomentCard;
