import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { formatMapName } from "../../components/maps/mapName";
import DemoUpload from "../../components/moments/DemoUpload";
import MatchTimeline from "../../components/moments/MatchTimeline";
import MomentCard from "../../components/moments/MomentCard";
import { dayText } from "../../dayText";
import type { Translations } from "../../i18n/types";
import type {
  FaceitDemoMoment,
  FaceitDemoProcessing,
} from "../../statistics/api";
import { momentGrade } from "../../statistics/momentGrade";
import { momentTitleKey } from "../../statistics/momentLabels";
import { matchResult } from "../../statistics/matchResult";
import { useMoments } from "../../statistics/useMoments";
import type { NavigationId } from "../../types/navigation";

type SteamMatchesPageProps = {
  t: Translations;
  authenticated: boolean;
  onNavigate: (id: NavigationId) => void;
};

function MatchRow({
  t,
  match,
  moments,
  aiCaster,
}: {
  t: Translations;
  match: FaceitDemoProcessing;
  moments: FaceitDemoMoment[];
  aiCaster: boolean;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = moments.find((moment) => moment.moment_id === selectedId);
  // Recording a clip puts the match's job back in a queue; the match stays ready.
  const ready = match.parsed_at !== null;
  const statusLabel: Record<FaceitDemoProcessing["status"], string> = {
    queued: t.momentWaiting,
    processing: t.momentProcessing,
    completed: t.momentCompleted,
    failed: t.momentFailed,
    blocked: t.momentBlocked,
    cancelled: t.momentCancelled,
  };
  const result = matchResult(match);
  const outcomeLabel = { win: t.matchWon, loss: t.matchLost, draw: t.matchDraw };
  const date = moments.find((moment) => moment.match_date)?.match_date ??
    match.parsed_at;

  return (
    <article className="match">
      <header>
        <h2>{formatMapName(match.map_name, t.matchMapUnknown)}</h2>
        {match.is_faceit ? <span className="match-source">FACEIT</span> : null}
        {date ? (
          <time dateTime={date}>{dayText(date, t.languageCode)}</time>
        ) : null}
        <span>
          {ready && match.round_count
            ? `${match.round_count} ${t.matchRounds}, ${moments.length} ${t.matchMomentsCount}`
            : statusLabel[match.status]}
        </span>
      </header>
      {result ? (
        <dl className="match-totals">
          {result.outcome ? (
            <div className={result.outcome}>
              <dt>{outcomeLabel[result.outcome]}</dt>
              <dd>{result.score}</dd>
            </div>
          ) : null}
          {result.rating !== null ? (
            <div>
              <dt>{t.matchRating}</dt>
              <dd>{result.rating.toFixed(2)}</dd>
            </div>
          ) : null}
          {result.kast !== null ? (
            <div>
              <dt>KAST</dt>
              <dd>{result.kast}%</dd>
            </div>
          ) : null}
          <div>
            <dt>{t.matchKillsDeaths}</dt>
            <dd>{result.kills} / {result.deaths}</dd>
          </div>
          {result.damagePerRound !== null ? (
            <div>
              <dt>{t.matchDamage}</dt>
              <dd>{result.damagePerRound}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}
      {ready && match.round_count ? (
        <MatchTimeline
          rounds={match.round_count}
          label={t.detectedMomentsTitle}
          selectedId={selectedId}
          onSelect={(id) => setSelectedId((current) => current === id ? null : id)}
          moments={moments.map((moment) => ({
            id: moment.moment_id,
            round: moment.round_number,
            grade: momentGrade(moment.moment_type, moment.kill_count),
            label: `${t.detectedMomentRound} ${moment.round_number}: ${t[momentTitleKey[moment.moment_type]]}`,
          }))}
        />
      ) : null}
      {ready && moments.length === 0 ? (
        <p className="dash-empty">{t.matchNoMoments}</p>
      ) : null}
      {selected ? (
        <MomentCard key={selected.moment_id} t={t} moment={selected} aiCaster={aiCaster} />
      ) : null}
    </article>
  );
}

function SteamMatchesPage({ t, authenticated, onNavigate }: SteamMatchesPageProps) {
  const { status, moments, processing, aiCaster, reload } = useMoments(authenticated);

  return (
    <div className="dash">
      <header className="dash-head">
        <h1>{t.matches}</h1>
        <p>{t.matchesSteamSubtitle}</p>
      </header>
      {!authenticated ? (
        <p className="dash-empty">{t.homeSignIn}</p>
      ) : (
        <DemoUpload t={t} onDone={reload} />
      )}
      {!authenticated ? null : status === "loading" ? (
        <p className="dash-empty" role="status">{t.loadingMatches}</p>
      ) : status === "error" ? (
        <div className="inline-alert" role="alert">{t.matchHistoryErrorTitle}</div>
      ) : processing.length === 0 ? (
        <div className="dash-empty">
          <img src="/nishoncha.svg" alt="" width={144} height={136} />
          <h2>{t.matchesSteamEmpty}</h2>
          <p>{t.matchesSteamEmptyText}</p>
          <button type="button" className="moment-main" onClick={() => onNavigate("profile")}>
            {t.openProfile}
          </button>
        </div>
      ) : (
        <>
          {processing.some((match) => match.player?.rating != null) ? (
            <details className="match-help">
              <summary>{t.matchHelpTitle}</summary>
              <p>{t.matchHelpRating}</p>
              <p>{t.matchHelpKast}</p>
            </details>
          ) : null}
          {processing.map((match) => (
            <MatchRow
              key={match.provider_match_id}
              t={t}
              match={match}
              aiCaster={aiCaster}
              moments={moments.filter((moment) =>
                moment.provider_match_id === match.provider_match_id
              )}
            />
          ))}
          <button
            type="button"
            className="text-button section-link"
            onClick={() => onNavigate("clips")}
          >
            {t.openClips}<ArrowRight size={15} aria-hidden="true" />
          </button>
        </>
      )}
    </div>
  );
}

export default SteamMatchesPage;
