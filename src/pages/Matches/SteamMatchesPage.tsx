import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { formatMapName } from "../../components/maps/mapName";
import CoachCard from "../../components/coach/CoachCard";
import DrillCard from "../../components/coach/DrillCard";
import { useCoach, type CoachState } from "../../components/coach/useCoach";
import { useClipSettings } from "../../components/clipSettings/useClipSettings";
import MatchCard from "../../components/match/MatchCard";
import MatchDay from "../../components/match/MatchDay";
import { matchDays } from "../../components/match/matchDays";
import MatchRounds, { MatchFacts } from "../../components/match/MatchRounds";
import { matchText } from "../../components/match/matchText";
import DemoUpload from "../../components/demoUpload/DemoUpload";
import MatchTimeline from "../../components/moments/MatchTimeline";
import MomentCard from "../../components/moments/MomentCard";
import { clockText } from "../../dayText";
import type { Translations } from "../../i18n/types";
import {
  createHighlightClip,
  createRoundClip,
  readCoach,
  retryHighlightRender,
  type FaceitDemoMoment,
  type FaceitDemoProcessing,
} from "../../statistics/api";
import { matchResult } from "../../statistics/matchResult";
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
  open,
  coach,
  onToggle,
  onChange,
  onWatch,
}: {
  t: Translations;
  match: FaceitDemoProcessing;
  moments: FaceitDemoMoment[];
  aiCaster: boolean;
  open: boolean;
  coach: CoachState;
  onToggle: () => void;
  onChange: () => void;
  onWatch: () => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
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
  const result = matchResult(match);

  return (
    <MatchCard
      map={formatMapName(match.map_name, t.matchMapUnknown)}
      result={result}
      ready={ready}
      note={!ready
        ? statusLabel[match.status]
        : match.played_at
          ? clockText(match.played_at)
          : match.round_count && !match.is_faceit ? matchText[t.languageCode].rounds(match.round_count) : ""}
      faceit={match.is_faceit}
      language={t.languageCode}
      open={open}
      onToggle={onToggle}
    >
      {result ? <MatchFacts result={result} language={t.languageCode} /> : null}
      <CoachCard matchId={match.provider_match_id} map={formatMapName(match.map_name, t.matchMapUnknown)} won={result?.outcome === "win" ? true : result?.outcome === "loss" ? false : null} path={path} coach={coach} language={t.languageCode} />
      {match.round_count && path.length === 0 ? (
        <MatchTimeline rounds={match.round_count} label={t.detectedMomentsTitle} {...timeline} />
      ) : null}
      {path.length > 0 ? (
        <MatchRounds
          path={path}
          language={t.languageCode}
          demoAvailable={match.demo_available !== false}
          moments={moments.map((moment) => ({
            id: moment.moment_id,
            type: moment.moment_type,
            title: t[momentTitleKey[moment.moment_type]],
            round: moment.round_number,
            kills: moment.kill_count,
            score: moment.score,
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
      {path.length === 0 && moments.length === 0 ? (
        <p className="dash-empty">{t.matchNoMoments}</p>
      ) : null}
      {selected && path.length === 0 ? (
        <MomentCard key={selected.moment_id} t={t} moment={selected} aiCaster={aiCaster} />
      ) : null}
      {settings}
    </MatchCard>
  );
}

function SteamMatchesPage({ t, authenticated, onNavigate }: SteamMatchesPageProps) {
  const { status, moments, processing, aiCaster, reload } = useMoments(authenticated);
  const coach = useCoach(readCoach, authenticated, processing.filter((match) => match.parsed_at).length);
  // Undefined until a row is tapped: the newest ready match is open then.
  const [chosen, setChosen] = useState<string | null>();
  const days = matchDays(
    processing,
    (match) => match.played_at ?? match.parsed_at ??
      (match.status === "failed" ? match.found_at ?? null : null),
    t.languageCode,
  );
  const openId = chosen === undefined
    ? days.flatMap((day) => day.matches).find((match) => match.parsed_at)?.provider_match_id
    : chosen;

  return (
    <div className="dash">
      <header className="dash-head">
        <h1>{t.matches}</h1>
        <p>{t.matchesSteamSubtitle}</p>
      </header>
      {!authenticated ? (
        <p className="dash-empty">{t.homeSignIn}</p>
      ) : (
        <DemoUpload language={t.languageCode} onDone={reload} />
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
          <DrillCard coach={coach} language={t.languageCode} />
          {processing.some((match) => match.player?.rating != null) ? (
            <details className="match-help">
              <summary>{t.matchHelpTitle}</summary>
              <p>{t.matchHelpRating}</p>
              <p>{t.matchHelpKast}</p>
            </details>
          ) : null}
          {days.map((day) => (
            <MatchDay
              key={day.name}
              name={day.name}
              games={day.matches.length}
              wins={day.matches.filter((match) => matchResult(match)?.outcome === "win").length}
              language={t.languageCode}
            >
              {day.matches.map((match) => (
                <MatchRow
                  key={match.provider_match_id}
                  t={t}
                  match={match}
                  aiCaster={aiCaster}
                  coach={coach}
                  open={match.provider_match_id === openId}
                  onToggle={() => setChosen(match.provider_match_id === openId ? null : match.provider_match_id)}
                  onChange={reload}
                  onWatch={() => onNavigate("clips")}
                  moments={moments.filter((moment) =>
                    moment.provider_match_id === match.provider_match_id
                  )}
                />
              ))}
            </MatchDay>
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
