import Backdrop from "../components/backdrop/Backdrop";
import { newestMap, rememberMap } from "../components/backdrop/lastMap";
import { SiteNotice } from "../notice/SiteNotice";
import { limitText } from "../../backend/src/highlights/limitText";
import { clipLimitText } from "../clipLimit";
import KeepVideo from "../components/clips/KeepVideo";
import StorageNote from "../components/clips/StorageNote";
import { ClipSteps } from "../ClipSteps";
import {
  TrendingUp, Check, Clapperboard, Gift, Pin, Play, Send, Settings2, Share2, Smartphone, Swords, Trash2,
  UsersRound,
} from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { friendsText } from "../../backend/src/statistics/friendsText";
import AchievementList from "../components/achievements/AchievementList";
import { SampleVideos } from "../components/clips/SampleVideo";
import NavPepper from "../components/navigation/NavPepper";
import type { ClipChoice } from "../components/clipSettings/clipSettingsText";
import { growthText } from "../../backend/src/statistics/growthText";
import GrowthPage from "../components/growth/GrowthPage";
import CoachCard from "../components/coach/CoachCard";
import DrillCard from "../components/coach/DrillCard";
import { useCoach, type CoachState } from "../components/coach/useCoach";
import { useClipSettings } from "../components/clipSettings/useClipSettings";
import DemoUpload from "../components/demoUpload/DemoUpload";
import MatchCard from "../components/match/MatchCard";
import MatchDay from "../components/match/MatchDay";
import { matchDays } from "../components/match/matchDays";
import MatchRounds, { MatchFacts } from "../components/match/MatchRounds";
import GradeMark from "../components/moments/GradeMark";
import MatchTimeline from "../components/moments/MatchTimeline";
import { pepper } from "../components/moments/pepper";
import { telegramBotUrl } from "../features";
import NoMatchCode from "../components/auth/NoMatchCode";
import SteamGuide from "../components/auth/SteamGuide";
import HelpList from "../pages/Help/HelpList";
import type { Language } from "../types/language";
import SavesCard from "../components/saves/SavesCard";
import FriendsPage, { type FriendsApi } from "../pages/Friends/FriendsPage";
import { clockText } from "../dayText";
import { matchResult } from "../statistics/matchResult";
import { momentGrade } from "../statistics/momentGrade";
import { formatWeaponName } from "../statistics/weaponName";
import { TelegramRequestError } from "../telegramRequest";
import { shareUrl, telegramShareUrl } from "../shareLink";
import { WebApp } from "../telegramWebApp";
import { useLoad } from "../useLoad";
import {
  mediaUrl,
  miniApi,
  type Account,
  type AppLanguage,
  type Clip,
  type Match,
  type Me,
  type Moment,
  type Settings,
} from "./api";
import { copy, dayText, guessLanguage, languageNames, type Copy } from "./copy";

type Tab = "matches" | "clips" | "growth" | "friends" | "settings";

const shownMoments = 3;

// These need Telegram 6.1; older apps only print a warning.
const hasModernTelegram = () => WebApp.isVersionAtLeast?.("6.1") ?? false;

function feel(kind: "success" | "error") {
  if (hasModernTelegram()) WebApp.HapticFeedback.notificationOccurred(kind);
}

// Steam sign-in belongs in the person's own browser, not in this window.
const openSite = () => WebApp.openLink(`${window.location.origin}/#dashboard`);
const openLink = (url: string) => WebApp.openLink(url);
const goToUpload = () => document.getElementById("demo-add")?.scrollIntoView();
const openProfile = () => WebApp.openLink(`${window.location.origin}/#dashboard/profile`);

function errorText(error: unknown, t: Copy): string {
  if (!(error instanceof TelegramRequestError)) return t.errors.other;
  return error.text ?? (error.code === "network" ? t.errors.network : t.errors.other);
}

function Failure({ code, t, onRetry }: { code: string; t: Copy; onRetry: () => void }) {
  const signIn = code === "telegram_sign_in_required";
  return (
    <div className="note" role="alert">
      <p>{signIn || code === "network" ? t.errors[code] : t.errors.other}</p>
      {!signIn && <button type="button" className="quiet" onClick={onRetry}>{t.again}</button>}
    </div>
  );
}

/** Qoplon says what this page is waiting for. */
function HostCard({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <section className="host-card">
      <div className="host-words">
        <h2>{title}</h2>
        <p>{text}</p>
      </div>
      <img src="/qoplon.webp" alt="" width={138} height={120} />
      {children}
    </section>
  );
}

/** What a finished clip looks like, while there is none of their own. */
function SampleBlock({ t, language }: { t: Copy; language: AppLanguage }) {
  return (
    <section className="sample-block">
      <h2 className="label">{t.sampleTitle}</h2>
      <div className="guest-video">
        <SampleVideos key={language} language={language} label={t.sampleLabel} />
      </div>
    </section>
  );
}

function SetupCard({ account, gift, t }: { account: Account; gift: boolean; t: Copy }) {
  const left = Number(!account.steamLinked) + Number(!account.matchCodesSaved);
  const steps = [
    { label: account.steamLinked ? t.setupSteamDone : t.setupSteam, done: account.steamLinked },
    { label: t.setupTelegramDone, done: true },
    { label: t.setupCodes, done: account.matchCodesSaved },
  ];
  const next = steps.findIndex((step) => !step.done);
  return (
    <HostCard
      title={t.setupLeft(left)}
      text={account.steamLinked ? t.codesText : t.steamText}
    >
      <ol className="setup-steps">
        {steps.map((step, index) => (
          <li
            key={step.label}
            className={step.done ? "is-done" : undefined}
            aria-current={index === next ? "step" : undefined}
          >
            <span aria-hidden="true">{step.done ? <Check size={16} strokeWidth={3} /> : index + 1}</span>
            {step.label}
          </li>
        ))}
      </ol>
      {gift && <p className="setup-gift"><Gift size={20} aria-hidden="true" /> {t.setupGift}</p>}
      <button type="button" className="main" onClick={openProfile}>
        {account.steamLinked ? t.enterCodes : t.connectSteam}
      </button>
    </HostCard>
  );
}

// The server keeps what was chosen the first time.
const sameAgain: ClipChoice = { voices: false, format: "wide" };

function MomentRow({ moment, clip, t, language, onChange, onWatch, ask }: {
  moment: Moment;
  clip: Clip | undefined;
  t: Copy;
  language: AppLanguage;
  onChange: () => void;
  onWatch: (id: string) => void;
  ask: () => Promise<ClipChoice | null>;
}) {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const working = moment.clip === "queued" || moment.clip === "processing";
  const problem = error ?? moment.problem;

  const create = async () => {
    // A failed clip is made again the way it was first asked for.
    const choice = moment.problem ? sameAgain : await ask();
    if (!choice) return;
    setSending(true);
    setError(null);
    try {
      await miniApi.createClip(moment.id, choice);
      feel("success");
      onChange();
    } catch (reason) {
      setError(errorText(reason, t));
      feel("error");
    }
    setSending(false);
  };

  return (
    <li className={`grade-${momentGrade(moment.type, moment.kills)}`}>
      <div>
        <h3>{moment.title}</h3>
        <p>
          {t.round(moment.round)}
          {moment.weapon && `, ${formatWeaponName(moment.weapon)}`}
        </p>
        <p>{t.kills(moment.kills, moment.headshots)}</p>
        {problem && <p className="problem" role={error ? "alert" : undefined}>{problem}</p>}
      </div>
      {moment.progress ? (
        <ClipSteps progress={moment.progress} language={language} />
      ) : working ? null : clip ? (
        <button type="button" className="quiet" onClick={() => onWatch(clip.id)}>{t.watch}</button>
      ) : moment.canCreate ? (
        <button type="button" className="main" disabled={sending} onClick={() => void create()}>
          {moment.problem ? t.retry : t.create}
        </button>
      ) : !moment.problem && moment.clip !== "completed" && (
        <span className="working">{t.expired}</span>
      )}
    </li>
  );
}

const resultOf = (match: Match) => matchResult({ player: match.player, round_count: match.rounds });

function MatchBlock({ match, clips, open, coach, onToggle, t, language, onChange, onWatch }: {
  match: Match;
  open: boolean;
  onToggle: () => void;
  coach: CoachState;
  clips: Clip[];
  t: Copy;
  language: AppLanguage;
  onChange: () => void;
  onWatch: (id: string) => void;
}) {
  const [all, setAll] = useState(false);
  const result = resultOf(match);
  const path = match.player?.rounds ?? [];
  const hidden = match.moments.length - shownMoments;
  const { ask, settings } = useClipSettings(language);
  const timeline = match.moments.map((moment) => ({
    id: moment.id,
    round: moment.round,
    grade: momentGrade(moment.type, moment.kills),
    label: `${t.round(moment.round)}: ${moment.title}`,
  }));
  return (
    <MatchCard
      map={match.map ?? (match.state === "waiting" ? t.newMatch : t.unknownMap)}
      result={result}
      ready={match.state === "ready"}
      note={match.state === "waiting"
        ? t.waiting
        : match.state === "failed"
          ? t.parseFailed
          : match.playedAt ? clockText(match.playedAt) : match.rounds && !match.hasVoices ? t.rounds(match.rounds) : ""}
      faceit={match.hasVoices}
      language={language}
      open={open}
      onToggle={onToggle}
    >
      {settings}
      {result ? <MatchFacts result={result} language={language} /> : null}
      <CoachCard matchId={match.id} map={match.map} won={result?.outcome === "win" ? true : result?.outcome === "loss" ? false : null} path={path} coach={coach} language={language} />
      {path.length > 0 ? (
        <MatchRounds
          path={path}
          language={language}
          demoAvailable={match.canClip}
          moments={match.moments}
          onCreate={async (round, moment) => {
            const choice = moment?.problem ? sameAgain : await ask({
              map: match.map, round, kills: path[round - 1].kills, hasVoices: match.hasVoices,
            });
            if (!choice) return;
            try {
              await (moment
                ? miniApi.createClip(moment.id, choice)
                : miniApi.createRoundClip(match.id, round, choice));
            } catch (reason) {
              feel("error");
              throw reason;
            }
            feel("success");
            onChange();
          }}
          onWatch={(id) => {
            const clip = clips.find((item) => item.momentId === id);
            if (clip) onWatch(clip.id);
          }}
          errorText={(reason) => errorText(reason, t)}
        />
      ) : match.moments.length === 0 ? (
        <p className="state">{t.noMoments}</p>
      ) : (
        <>
          {match.rounds && (
            <MatchTimeline rounds={match.rounds} label={t.timeline} moments={timeline} />
          )}
          <ul className="moments">
            {match.moments.slice(0, all ? undefined : shownMoments).map((moment) => (
              <MomentRow
                key={moment.id}
                moment={moment}
                clip={clips.find((item) => item.momentId === moment.id)}
                t={t}
                language={language}
                onChange={onChange}
                onWatch={onWatch}
                ask={() => ask({
                  map: match.map, round: moment.round, kills: moment.kills, hasVoices: match.hasVoices,
                })}
              />
            ))}
          </ul>
          {hidden > 0 && (
            <button type="button" className="more" aria-expanded={all} onClick={() => setAll(!all)}>
              {all ? t.showLess : t.showAll(hidden)}
            </button>
          )}
        </>
      )}
    </MatchCard>
  );
}

function ShareClip({ clip, t, onChange }: { clip: Clip; t: Copy; onChange: () => void }) {
  const [path, setPath] = useState(clip.sharePath);
  const [working, setWorking] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const change = async (open: boolean) => {
    setWorking(true);
    setError(null);
    setCopied(false);
    try {
      setPath((await miniApi.shareClip(clip.id, open)).sharePath);
      feel("success");
      onChange();
    } catch (reason) {
      setError(errorText(reason, t));
      feel("error");
    } finally {
      setWorking(false);
    }
  };
  const send = (shared: string) => {
    const url = telegramShareUrl(shared);
    if (hasModernTelegram()) WebApp.openTelegramLink(url);
    else window.open(url, "_blank", "noopener");
  };
  const copy = async (shared: string) => {
    try {
      await navigator.clipboard.writeText(shareUrl(shared));
      setCopied(true);
    } catch {
      // The address is on screen and can be selected by hand.
    }
  };
  return (
    <>
      {path ? (
        <div className="note share">
          <p>{t.shareText}</p>
          <p className="address">{shareUrl(path)}</p>
          <div className="choices">
            <button type="button" className="main" onClick={() => send(path)}>
              {t.shareTelegram}
            </button>
            <button type="button" className="quiet" onClick={() => void copy(path)}>
              <span aria-live="polite">{copied ? t.shareCopied : t.shareCopy}</span>
            </button>
            <button
              type="button"
              className="quiet"
              disabled={working}
              onClick={() => void change(false)}
            >
              {t.shareClose}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="tool"
          disabled={working}
          onClick={() => void change(true)}
        >
          <Share2 size={22} aria-hidden="true" />
          {t.share}
        </button>
      )}
      {error && <p className="problem" role="alert">{error}</p>}
    </>
  );
}

function ClipPage({ clip, canKeep, language, t, onDeleted, onShared }: {
  clip: Clip;
  /** Old clips are deleted by themselves, so marking one makes sense. */
  canKeep: boolean;
  language: AppLanguage;
  t: Copy;
  onDeleted: () => void;
  onShared: () => void;
}) {
  const [sending, setSending] = useState<"wide" | "vertical" | null>(null);
  const [sent, setSent] = useState<Partial<Record<"wide" | "vertical", "sent" | "queued">>>({});
  const lastSent = sent.vertical ?? sent.wide;
  const [error, setError] = useState<string | null>(null);
  const [broken, setBroken] = useState(false);
  const [removal, setRemoval] = useState<"idle" | "asking" | "working">("idle");
  const [kept, setKept] = useState(clip.kept === true);
  const keep = async (next: boolean) => {
    const answer = await miniApi.keepClip(clip.id, next);
    setKept(answer.kept);
    feel("success");
    onShared();
  };
  const send = async (format: "wide" | "vertical") => {
    setSending(format);
    setError(null);
    try {
      const { status } = await miniApi.sendClip(clip.id, format === "vertical");
      setSent((before) => ({ ...before, [format]: status }));
      feel("success");
    } catch (reason) {
      setError(errorText(reason, t));
      feel("error");
    } finally {
      setSending(null);
    }
  };
  const remove = async () => {
    setRemoval("working");
    setError(null);
    try {
      await miniApi.deleteClip(clip.id);
      feel("success");
      onDeleted();
    } catch (reason) {
      setError(errorText(reason, t));
      setRemoval("asking");
      feel("error");
    }
  };
  const grade = momentGrade(clip.type, clip.kills);
  return (
    <main className={`player grade-${grade}`}>
      <video
        className={clip.isVertical ? "is-tall" : undefined}
        src={mediaUrl(clip.video)}
        poster={clip.picture ? mediaUrl(clip.picture) : undefined}
        controls
        playsInline
        preload="metadata"
        onError={() => setBroken(true)}
      />
      <div className="player-rim" aria-hidden="true" />
      {broken && <p className="problem" role="alert">{t.videoError}</p>}
      <header>
        <GradeMark grade={grade} />
        <div>
          <h1>{clip.title}</h1>
          <p>
            {clip.map ?? t.unknownMap}, {t.round(clip.round)}
            {clip.weapon && `, ${formatWeaponName(clip.weapon)}`}
          </p>
        </div>
      </header>
      <div className="kill-row">
        {/* A pepper for every kill, red ones for headshots. */}
        <span aria-hidden="true">
          {Array.from({ length: clip.kills }, (_, index) => (
            <svg key={index} viewBox="-17 -34 38 52" className={index < clip.headshots ? "is-head" : ""}>
              <path d={pepper} fill="currentColor" fillRule="evenodd" />
            </svg>
          ))}
        </span>
        <p>{t.kills(clip.kills, clip.headshots)}</p>
      </div>
      {lastSent && (
        <p className="done" role="status">{lastSent === "sent" ? t.sent : t.sendQueued}</p>
      )}
      {!sent.wide && (
        <button
          type="button"
          className="main"
          disabled={sending !== null}
          onClick={() => void send("wide")}
        >
          <Send size={20} aria-hidden="true" />
          {sending === "wide" ? t.sending : clip.isVertical ? t.sendVertical : t.send}
        </button>
      )}
      {error && <p className="problem" role="alert">{error}</p>}
      <div className="tools">
        {clip.hasVertical && !sent.vertical && (
          <button
            type="button"
            className="tool"
            disabled={sending !== null}
            onClick={() => void send("vertical")}
          >
            <Smartphone size={22} aria-hidden="true" />
            {sending === "vertical" ? t.sending : t.sendVertical}
          </button>
        )}
        {canKeep && <KeepVideo language={language} kept={kept} onKeep={keep} />}
        <ShareClip clip={clip} t={t} onChange={onShared} />
        {removal === "idle" && (
          <button type="button" className="tool remove" onClick={() => setRemoval("asking")}>
            <Trash2 size={22} aria-hidden="true" />
            {t.remove}
          </button>
        )}
      </div>
      {canKeep && <p className="tools-note">{limitText[language].keepNote}</p>}
      {removal !== "idle" && (
        <div className="note">
          <p>{t.removeAsk}</p>
          <div className="choices">
            <button
              type="button"
              className="danger"
              disabled={removal === "working"}
              onClick={() => void remove()}
            >
              {removal === "working" ? t.removing : t.removeYes}
            </button>
            <button
              type="button"
              className="quiet"
              disabled={removal === "working"}
              onClick={() => setRemoval("idle")}
            >
              {t.keep}
            </button>
          </div>
        </div>
      )}
    </main>
  );
}

function ClipList({ clips, firstToGo, t, language, onWatch, onMatches }: {
  clips: Clip[];
  /** The clip a new one replaces, when there is no room left. */
  firstToGo: string | null;
  t: Copy;
  language: AppLanguage;
  onWatch: (id: string) => void;
  onMatches: () => void;
}) {
  if (clips.length === 0) {
    return (
      <>
        <HostCard title={t.clipsEmpty} text={t.clipsEmptyText}>
          <button type="button" className="main" onClick={onMatches}>{t.openMatches}</button>
        </HostCard>
        <SampleBlock t={t} language={language} />
      </>
    );
  }
  return (
    <ul className="shelf">
      {clips.map((clip) => (
        <li key={clip.id} className={`grade-${momentGrade(clip.type, clip.kills)}`}>
          <button type="button" onClick={() => onWatch(clip.id)}>
            <span className="picture">
              {clip.picture && <img src={mediaUrl(clip.picture)} alt="" loading="lazy" />}
              <span className="shelf-time" aria-label={t.seconds(clip.seconds)}>
                <Play size={14} aria-hidden="true" />
                {`${Math.floor(clip.seconds / 60)}:${String(Math.round(clip.seconds) % 60).padStart(2, "0")}`}
              </span>
              {clip.kept && (
                <span className="shelf-pin" role="img" aria-label={limitText[language].kept}>
                  <Pin size={16} aria-hidden="true" />
                </span>
              )}
              <span className="shelf-title">
                <GradeMark grade={momentGrade(clip.type, clip.kills)} />
                <strong>{clip.title}</strong>
              </span>
            </span>
            <span>
              {clip.map ?? t.unknownMap}, {t.round(clip.round)}
            </span>
            <span>{dayText(clip.createdAt, language)}</span>
            {clip.id === firstToGo && <span className="shelf-first">{limitText[language].goesFirst}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}

function Switch({ label, text, on, disabled, onChange }: {
  label: string;
  text?: string;
  on: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      className="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={() => onChange(!on)}
    >
      <span>
        {label}
        {text && <small>{text}</small>}
      </span>
      <i aria-hidden="true" />
    </button>
  );
}

function SettingsPage({ me, account, t, onSave }: {
  me: Me;
  account: Account;
  t: Copy;
  onSave: (change: Partial<Settings>) => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async (change: Partial<Settings>) => {
    setSaving(true);
    setError(null);
    try {
      await onSave(change);
    } catch (reason) {
      setError(errorText(reason, t));
      feel("error");
    }
    setSaving(false);
  };
  return (
    <main>
      <h1>{t.settings}</h1>
      {error && <p className="problem" role="alert">{error}</p>}
      <h2 className="label">{t.clipMessages}</h2>
      <Switch
        label={t.delivery}
        on={account.delivery}
        disabled={saving}
        onChange={(delivery) => void save({ delivery })}
      />
      <Switch
        label={t.paper}
        on={me.paperEnabled}
        disabled={saving}
        onChange={(paper) => void save({ paper })}
      />
      <Switch
        label={t.news}
        on={me.newsEnabled}
        disabled={saving}
        onChange={(news) => void save({ news })}
      />

      <h2 className="label">{t.language}</h2>
      <div className="languages" role="group" aria-label={t.language}>
        {(Object.keys(languageNames) as AppLanguage[]).map((language) => (
          <button
            key={language}
            type="button"
            lang={language}
            aria-pressed={language === me.language}
            disabled={saving}
            onClick={() => void save({ language })}
          >
            {languageNames[language]}
          </button>
        ))}
      </div>

      <h2 className="label">{t.accountTitle}</h2>
      <dl>
        <div><dt>Steam</dt><dd>{account.steamLinked ? account.steamName ?? "Steam" : t.steamNo}</dd></div>
        <div><dt>{t.codes}</dt><dd>{account.matchCodesSaved ? t.yes : t.no}</dd></div>
        <div>
          <dt>{limitText[me.language].usage(account.clipDays ?? null)}</dt>
          <dd>{account.clipsUsed}{account.clipLimit !== null && ` / ${clipLimitText(account.clipLimit)}`}</dd>
        </div>
      </dl>
      <button type="button" className="quiet" onClick={openSite}>{t.openSite}</button>

      <HelpList
        language={me.language.toUpperCase() as Language}
        onAdmin={(url) => {
          if (hasModernTelegram()) WebApp.openTelegramLink(url);
          else window.open(url, "_blank", "noopener");
        }}
      />
    </main>
  );
}

const chatFriends: FriendsApi = {
  friends: miniApi.friends,
  invite: miniApi.invite,
  picture: async (friend) => {
    await miniApi.sendFriend(friend.steamId);
    feel("success");
    return true;
  },
  picturesGoToChat: true,
};

function AchievementsPart({ t, language }: { t: Copy; language: AppLanguage }) {
  const words = friendsText[language];
  const { data, error, loading, reload } = useLoad(miniApi.achievements);
  const saves = useLoad(miniApi.saves).data;
  const [picture, setPicture] = useState<"idle" | "working" | "sent" | "error">("idle");
  const send = async () => {
    setPicture("working");
    try {
      await miniApi.sendAchievements();
      setPicture("sent");
      feel("success");
    } catch {
      setPicture("error");
      feel("error");
    }
  };
  return (
    <section aria-busy={loading}>
      <h2>{words.achievementsTitle}</h2>
      {error && <Failure code={error} t={t} onRetry={reload} />}
      {data && (data.matches === 0 ? (
        <HostCard title={words.achievementMissing} text={words.achievementsEmpty} />
      ) : (
        <>
          <p className="usage">{words.achievementsText.replace("{n}", String(data.matches))}</p>
          <AchievementList data={data} language={language} />
          <button
            type="button"
            className="main wide"
            disabled={picture === "working"}
            onClick={() => void send()}
          >
            {picture === "working" ? words.friendsPictureWorking : words.friendsToChat}
          </button>
          {picture === "sent" && <p className="done" role="status">{words.friendsInChat}</p>}
          {picture === "error" && (
            <p className="problem" role="alert">{words.friendsPictureError}</p>
          )}
          {saves && saves.matches > 0 && <SavesCard data={saves} language={language} />}
        </>
      ))}
    </section>
  );
}

function Welcome({ t, language, onConnected }: {
  t: Copy;
  language: AppLanguage;
  onConnected: () => void;
}) {
  return (
    <main className="welcome guest">
      <div className="guest-clip">
        <p>{t.welcomeClip}</p>
        <img src="/qoplon.webp" alt="" width={172} height={150} />
        <div className="guest-video"><SampleVideos key={language} language={language} label={t.sampleLabel} /></div>
      </div>
      <h1>{t.welcome[0]} <span>{t.welcome[1]}</span></h1>
      <ol>{t.steps.map((step) => <li key={step}>{step}</li>)}</ol>
      <div className="guest-start">
        <button type="button" className="main" onClick={openSite}>{t.connect}</button>
        <button type="button" className="quiet" onClick={onConnected}>{t.connected}</button>
        <p>{t.safe}</p>
      </div>
    </main>
  );
}

function Home({ me, account, t, reloadMe }: {
  me: Me;
  account: Account;
  t: Copy;
  reloadMe: () => void;
}) {
  const [tab, setTab] = useState<Tab>("matches");
  const [clipId, setClipId] = useState<string | null>(null);
  // Undefined until a row is tapped: the newest ready match is open then.
  const [chosen, setChosen] = useState<string | null>();
  const load = useCallback(
    async (signal: AbortSignal) => {
      const [{ matches }, { clips }] = await Promise.all([
        miniApi.matches(signal), miniApi.clips(signal),
      ]);
      rememberMap(newestMap(matches.filter((match) => match.state === "ready").map((match) => ({
        map: match.map, at: match.playedAt ?? match.foundAt,
      }))));
      // Titles come from the server in the person's language.
      return { matches, clips, language: me.language };
    },
    [me.language],
  );
  const { data, error, loading, reload } = useLoad(load);
  const coach = useCoach(
    miniApi.coach, account.steamLinked,
    data?.matches.filter((match) => match.state === "ready").length ?? 0,
  );
  const refresh = useCallback(() => { reload(); reloadMe(); }, [reload, reloadMe]);
  const days = matchDays(data?.matches ?? [], (match) => match.playedAt ?? match.foundAt, me.language);
  const openId = chosen === undefined
    ? days.flatMap((day) => day.matches).find((match) => match.state === "ready")?.id
    : chosen;
  const ready = account.steamLinked && account.matchCodesSaved;
  const working = data?.matches.some((match) =>
    match.moments.some((moment) => moment.clip === "queued" || moment.clip === "processing"),
  ) ?? false;

  // A clip being recorded moves by itself; otherwise coming back refreshes.
  useEffect(() => {
    if (!working) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) refresh();
    }, 6_000);
    return () => window.clearInterval(timer);
  }, [working, refresh]);
  useEffect(() => {
    const back = () => { if (!document.hidden) refresh(); };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [refresh]);

  // Telegram's own back arrow; without one the page draws its button.
  const telegramBack = hasModernTelegram();
  useEffect(() => {
    if (!telegramBack || !clipId) return;
    const back = () => setClipId(null);
    WebApp.BackButton.onClick(back);
    WebApp.BackButton.show();
    return () => {
      WebApp.BackButton.offClick(back);
      WebApp.BackButton.hide();
    };
  }, [telegramBack, clipId]);
  useEffect(() => { window.scrollTo({ top: 0, behavior: "instant" }); }, [tab, clipId]);

  // The address of an open clip must not change under a playing video.
  const [opened, setOpened] = useState<Clip | null>(null);
  const watch = (id: string) => {
    setOpened(data?.clips.find((item) => item.id === id) ?? null);
    setClipId(id);
  };
  const tabs = [
    { id: "matches", label: t.matches, icon: Swords },
    { id: "clips", label: t.clips, icon: Clapperboard },
    { id: "growth", label: growthText[me.language].title, icon: TrendingUp },
    { id: "friends", label: friendsText[me.language].friendsTitle, icon: UsersRound },
    { id: "settings", label: t.settings, icon: Settings2 },
  ] as const;

  return (
    <>
      {clipId && opened ? (
        <>
          {!telegramBack && (
            <button type="button" className="more" onClick={() => setClipId(null)}>{t.back}</button>
          )}
          <ClipPage
            key={clipId}
            clip={opened}
            canKeep={Boolean(account.storage)}
            language={me.language}
            t={t}
            onShared={refresh}
            onDeleted={() => {
              setClipId(null);
              refresh();
            }}
          />
        </>
      ) : tab === "growth" ? (
        <main>
          <GrowthPage language={me.language} read={miniApi.growth} coach={coach}>
            <AchievementsPart t={t} language={me.language} />
          </GrowthPage>
        </main>
      ) : tab === "friends" ? (
        <main>
          <FriendsPage
            language={me.language}
            api={chatFriends}
            mascot="/qoplon.webp"
            yourName={WebApp.initDataUnsafe?.user?.first_name ?? null}
          />
        </main>
      ) : tab === "settings" ? (
        <SettingsPage
          me={me}
          account={account}
          t={t}
          onSave={async (change) => {
            await miniApi.save(change);
            reloadMe();
          }}
        />
      ) : (
        <main aria-busy={loading}>
          <SiteNotice language={me.language} />
          <h1>{tab === "matches" ? t.matches : t.clips}</h1>
          <p className="usage">
            {limitText[me.language].usage(account.clipDays ?? null)}: {account.clipsUsed}
            {account.clipLimit !== null && ` / ${clipLimitText(account.clipLimit)}`}
            {account.nextClipDay && `. ${limitText[me.language].next(account.nextClipDay).replace("-", "-\u2060")}`}
          </p>
          {tab === "clips" && account.storage && (data?.clips.length ?? 0) > 0 && (
            <StorageNote
              language={me.language}
              graceUntil={account.storage.graceUntil}
              full={account.storage.full}
              allKept={account.storage.nextVideoId === null}
              limitBytes={account.storage.limitBytes}
            />
          )}
          {error && <Failure code={error} t={t} onRetry={refresh} />}
          {tab === "matches" && !ready && (
            <>
              <SetupCard account={account} gift={data?.matches.length === 0} t={t} />
              <SteamGuide language={me.language} />
              {account.steamLinked && <NoMatchCode language={me.language} onUpload={goToUpload} />}
            </>
          )}
          {tab === "matches" && account.steamLinked && (
            <DemoUpload language={me.language} onDone={refresh} openLink={openLink} />
          )}
          {data && (tab === "clips"
            ? (
              <ClipList
                clips={data.clips}
                t={t}
                firstToGo={account.storage?.full ? account.storage.nextVideoId : null}
                language={me.language}
                onWatch={watch}
                onMatches={() => setTab("matches")}
              />
            )
            : data.matches.length === 0
            ? (
              <>
                {ready && <HostCard title={t.matchesEmpty} text={t.matchesEmptyText} />}
                <SampleBlock t={t} language={me.language} />
              </>
            )
            : <><DrillCard coach={coach} language={me.language} />{data.matches.some((match) => match.player?.rating != null) && (
              <details className="match-help">
                <summary>{t.helpTitle}</summary>
                <p>{t.helpRating}</p>
                <p>{t.helpKast}</p>
              </details>
            )}{days.map((day) => (
              <MatchDay
                key={day.name}
                name={day.name}
                games={day.matches.length}
                wins={day.matches.filter((match) => resultOf(match)?.outcome === "win").length}
                language={me.language}
              >
                {day.matches.map((match) => (
                  <MatchBlock
                    key={match.id}
                    match={match}
                    open={match.id === openId}
                    onToggle={() => setChosen(match.id === openId ? null : match.id)}
                    coach={coach}
                    clips={data.clips}
                    t={t}
                    language={me.language}
                    onChange={refresh}
                    onWatch={watch}
                  />
                ))}
              </MatchDay>
            ))}</>)}
        </main>
      )}
      <Backdrop />
      <nav className="glass-menu" aria-label={t.sections}>
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-current={tab === id ? "page" : undefined}
            onClick={() => {
              setClipId(null);
              setTab(id);
            }}
          >
            {tab === id ? <NavPepper /> : <Icon size={20} aria-hidden="true" />}
            {label}
          </button>
        ))}
      </nav>
    </>
  );
}

export function MiniApp() {
  const inside = Boolean(WebApp.initData);
  const { data: me, error, reload } = useLoad(
    useCallback((signal: AbortSignal) => inside ? miniApi.me(signal) : Promise.reject(), [inside]),
  );
  const language = me?.language ??
    guessLanguage(WebApp.initDataUnsafe?.user?.language_code ?? navigator.language);
  const t = copy[language];
  useEffect(() => { document.documentElement.lang = language; }, [language]);

  if (!inside) {
    return (
      <main className="welcome">
        <img src="/qoplon.webp" alt="" width={215} height={188} />
        <h1>Nishon</h1>
        <p>{t.outside}</p>
        <a className="main" href={telegramBotUrl}>{t.openBot}</a>
      </main>
    );
  }
  if (!me) {
    return <main aria-busy={!error}>{error && <Failure code={error} t={t} onRetry={reload} />}</main>;
  }
  return me.account
    ? <Home me={me} account={me.account} t={t} reloadMe={reload} />
    : <Welcome t={t} language={language} onConnected={reload} />;
}
