import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { formatMapName } from "../../components/maps/mapName";
import { useClipSettings } from "../../components/clipSettings/useClipSettings";
import MatchBoard from "../../components/match/MatchBoard";
import RoundList from "../../components/match/RoundList";
import { useRoundList } from "../../components/match/useRoundList";
import DemoUpload from "../../components/moments/DemoUpload";
import MatchTimeline from "../../components/moments/MatchTimeline";
import MomentCard from "../../components/moments/MomentCard";
import { dayText } from "../../dayText";
import type { Translations } from "../../i18n/types";
import {
  createHighlightClip,
  createRoundClip,
  retryHighlightRender,
  type FaceitDemoMoment,
  type FaceitDemoProcessing,
} from "../../statistics/api";
import { momentGrade } from "../../statistics/momentGrade";
import { clipErrorText } from "../../statistics/clipErrors";
import { momentTitleKey } from "../../statistics/momentLabels";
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
  startsOpen,
  onChange,
  onWatch,
}: {
  t: Translations;
  match: FaceitDemoProcessing;
  moments: FaceitDemoMoment[];
  aiCaster: boolean;
  startsOpen: boolean;
  onChange: () => void;
  onWatch: () => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { list, show } = useRoundList(match.provider_match_id, startsOpen);
  const path = match.player?.rounds ?? [];
  const { ask, settings } = useClipSettings(t.languageCode);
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
  const timeline = {
    selectedId,
    onSelect: (id: string) => setSelectedId((current) => current === id ? null : id),
    moments: moments.map((moment) => ({
      id: moment.moment_id,
      round: moment.round_number,
      grade: momentGrade(moment.moment_type, moment.kill_count),
      label: `${t.detectedMomentRound} ${moment.round_number}: ${t[momentTitleKey[moment.moment_type]]}`,
    })),
  };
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
      {ready && match.player && match.round_count ? (
        <MatchBoard
          player={match.player}
          rounds={match.round_count}
          language={t.languageCode}
          timelineLabel={t.detectedMomentsTitle}
          onRound={show}
          {...timeline}
        />
      ) : ready && match.round_count ? (
        <MatchTimeline
          rounds={match.round_count}
          label={t.detectedMomentsTitle}
          {...timeline}
        />
      ) : null}
      {ready && path.length > 0 ? (
        <RoundList
          {...list}
          path={path}
          language={t.languageCode}
          demoAvailable={match.demo_available !== false}
          moments={moments.map((moment) => ({
            id: moment.moment_id,
            type: moment.moment_type,
            title: t[momentTitleKey[moment.moment_type]],
            round: moment.round_number,
            kills: moment.kill_count,
            clip: moment.render_status,
            progress: moment.clip_progress ?? null,
            problem: null,
            canCreate: moment.demo_available !== false,
          }))}
          onCreate={async (round, whole) => {
            const known = moments.find((moment) => moment.moment_id === whole?.id);
            if (known?.render_job_id) {
              await retryHighlightRender(known.render_job_id);
            } else {
              const choice = await ask({
                map: formatMapName(match.map_name, t.matchMapUnknown),
                round,
                kills: path[round - 1].kills,
                hasVoices: match.is_faceit,
              });
              if (!choice) return;
              if (known) await createHighlightClip(known.moment_id, choice);
              else await createRoundClip(match.provider_match_id, round, choice);
            }
            onChange();
          }}
          onWatch={onWatch}
          errorText={(error) => clipErrorText(error, t)}
        />
      ) : null}
      {ready && path.length === 0 && moments.length === 0 ? (
        <p className="dash-empty">{t.matchNoMoments}</p>
      ) : null}
      {selected && path.length === 0 ? (
        <MomentCard key={selected.moment_id} t={t} moment={selected} aiCaster={aiCaster} />
      ) : null}
      {settings}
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
          {processing.map((match, index) => (
            <MatchRow
              key={match.provider_match_id}
              t={t}
              match={match}
              aiCaster={aiCaster}
              startsOpen={index === 0}
              onChange={reload}
              onWatch={() => onNavigate("clips")}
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
