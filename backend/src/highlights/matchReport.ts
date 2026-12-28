import { pool } from "../db/pool.js";
import {
  escapeTelegramHtml,
  mapTitle,
  momentBadge,
  momentTitle,
  type AppLanguage,
} from "./momentText.js";
import {
  averageDamage,
  matchScore,
  renderMatchReport,
  type MatchReport,
} from "./matchReportImage.js";
import { kastPercent, nishonRating } from "./playerRating.js";
import { logWorkerError, refusedByTelegram, telegramApiRequest } from "./telegramApi.js";
import { botCopy } from "./telegramBotCopy.js";
import { getCoach } from "../statistics/coach.js";
import { coachText, peppersOf, type Advice, type Drill } from "../statistics/coachText.js";

/** What happened to the clip of the match's best moment. */
export type ReportedClipState = "recording" | "limit" | "pick" | "none";

// The gift clip and the report must name the same moment.
export const bestMomentOrder =
  "score.score DESC, moment.kill_count DESC, moment.headshot_count DESC, moment.id";

const maxAttempts = 5;

/** What Qoplon says about the match, and the drill the player is on. */
export type MatchAdvice = Advice & { drill: Drill | null };

export type ClaimedMatchReport = {
  jobId: string;
  chatId: string;
  language: AppLanguage;
  clipState: ReportedClipState;
  match: MatchReport;
  advice: MatchAdvice | null;
};

// Only for people who get clips in Telegram, and once per match.
export async function queueMatchReport(
  highlightJobId: string,
  clipState: ReportedClipState,
): Promise<void> {
  await pool.query(
    `INSERT INTO telegram_match_reports (highlight_job_id, clip_state)
     SELECT job.id, $2::varchar
     FROM highlight_jobs job
     JOIN telegram_notification_preferences preference
       ON preference.user_id = job.user_id AND preference.clips_enabled
     JOIN provider_accounts telegram
       ON telegram.user_id = job.user_id
      AND telegram.provider = 'telegram'
      AND telegram.verified_at IS NOT NULL
     WHERE job.id = $1
     ON CONFLICT (highlight_job_id) DO NOTHING`,
    [highlightJobId, clipState],
  );
}

async function finishReport(jobId: string): Promise<void> {
  await pool.query(
    "UPDATE telegram_match_reports SET finished_at = NOW() WHERE highlight_job_id = $1",
    [jobId],
  );
}

type PlayerRow = {
  parse_id: string;
  steam_id: string;
  map_name: string | null;
  round_count: number;
  rounds_won: number | null;
  kills: number;
  deaths: number;
  damage: number | null;
  assists: number | null;
  kast_rounds: number | null;
  place: number;
  players: number;
};

async function loadMatch(jobId: string): Promise<MatchReport | null> {
  const found = await pool.query<PlayerRow>(
    `SELECT parsed.id AS parse_id, own.steam_id, parsed.map_name, parsed.round_count,
       own.rounds_won, own.kills, own.deaths, own.damage,
       own.assists, own.kast_rounds,
       (SELECT COUNT(*)::int + 1 FROM faceit_demo_players other
        WHERE other.parse_id = parsed.id
          AND (other.kills, COALESCE(other.damage, 0)) > (own.kills, COALESCE(own.damage, 0))
       ) AS place,
       (SELECT COUNT(*)::int FROM faceit_demo_players other
        WHERE other.parse_id = parsed.id
          AND (other.steam_id = own.steam_id OR other.kills > 0 OR other.deaths > 0)
       ) AS players
     FROM faceit_demo_parses parsed
     JOIN provider_accounts steam
       ON steam.user_id = parsed.user_id
      AND steam.provider = 'steam'
      AND (steam.linkage_status = 'verified' OR steam.verified_at IS NOT NULL)
     JOIN faceit_demo_players own
       ON own.parse_id = parsed.id
      AND own.steam_id = steam.provider_user_id
      AND own.kills IS NOT NULL AND own.deaths IS NOT NULL
     WHERE parsed.highlight_job_id = $1
     LIMIT 1`,
    [jobId],
  );
  const player = found.rows[0];
  if (!player) return null;
  const [kills, best] = await Promise.all([
    pool.query<{ round_number: number | null; kills: number; headshots: number }>(
      `SELECT round_number, COUNT(*)::int AS kills,
         (COUNT(*) FILTER (WHERE is_headshot))::int AS headshots
       FROM faceit_demo_kill_events
       WHERE parse_id = $1 AND killer_steam_id = $2
         AND killer_team <> victim_team
       GROUP BY round_number`,
      [player.parse_id, player.steam_id],
    ),
    pool.query<{ moment_type: string; round_number: number; kill_count: number }>(
      `SELECT moment.moment_type, moment.round_number, moment.kill_count
       FROM faceit_demo_moments moment
       JOIN faceit_demo_moment_scores score ON score.moment_id = moment.id
       WHERE moment.parse_id = $1 AND moment.player_steam_id = $2
         AND moment.clip_end_tick > moment.clip_start_tick
       ORDER BY ${bestMomentOrder}
       LIMIT 1`,
      [player.parse_id, player.steam_id],
    ),
  ]);
  const moment = best.rows[0];
  const totals = {
    rounds: player.round_count,
    kills: player.kills,
    deaths: player.deaths,
    assists: player.assists,
    damage: player.damage,
    kastRounds: player.kast_rounds,
  };
  return {
    mapName: player.map_name,
    rounds: player.round_count,
    roundsWon: player.rounds_won,
    kills: player.kills,
    deaths: player.deaths,
    headshots: kills.rows.reduce((total, row) => total + row.headshots, 0),
    damage: player.damage,
    kast: kastPercent(totals),
    rating: nishonRating(totals),
    place: player.place,
    players: player.players,
    killsByRound: Array.from(
      { length: player.round_count },
      (_, index) => kills.rows.find((row) => row.round_number === index + 1)?.kills ?? 0,
    ),
    best: moment
      ? {
          momentType: moment.moment_type,
          roundNumber: moment.round_number,
          killCount: moment.kill_count,
        }
      : null,
  };
}

async function loadAdvice(userId: string, matchId: string): Promise<MatchAdvice | null> {
  try {
    const { matches, drill } = await getCoach(userId);
    if (!matches[matchId]) return null;
    // A drill that ended in an earlier match is no news.
    const isOver = drill?.finished && drill.results.at(-1)?.matchId !== matchId;
    return { ...matches[matchId], drill: isOver ? null : drill };
  } catch (error) {
    // The report matters more than the advice under it.
    logWorkerError("match_advice", error, "");
    return null;
  }
}

// A claimed report comes back by itself if this process dies or Telegram is down.
export async function claimMatchReport(): Promise<ClaimedMatchReport | null> {
  const claimed = await pool.query<{
    job_id: string;
    chat_id: string;
    language: AppLanguage;
    clip_state: ReportedClipState;
    user_id: string;
    match_id: string;
  }>(
    `WITH candidate AS (
       SELECT report.highlight_job_id, telegram.provider_user_id AS chat_id,
              job.user_id, job.provider_match_id
       FROM telegram_match_reports report
       JOIN highlight_jobs job ON job.id = report.highlight_job_id
       JOIN telegram_notification_preferences preference
         ON preference.user_id = job.user_id AND preference.clips_enabled
       JOIN provider_accounts telegram
         ON telegram.user_id = job.user_id
        AND telegram.provider = 'telegram'
        AND telegram.verified_at IS NOT NULL
       WHERE report.finished_at IS NULL
         AND report.attempts < $1
         AND report.next_attempt_at <= NOW()
         AND report.created_at > NOW() - INTERVAL '1 day'
       ORDER BY report.created_at
       FOR UPDATE OF report SKIP LOCKED
       LIMIT 1
     )
     UPDATE telegram_match_reports report
     SET attempts = report.attempts + 1,
         next_attempt_at = NOW() + (report.attempts + 1) * INTERVAL '2 minutes'
     FROM candidate
     WHERE report.highlight_job_id = candidate.highlight_job_id
     RETURNING report.highlight_job_id AS job_id, candidate.chat_id, report.clip_state,
       candidate.user_id, candidate.provider_match_id AS match_id,
       COALESCE((SELECT bot_user.language FROM telegram_bot_users bot_user
         WHERE bot_user.telegram_user_id = candidate.chat_id), 'uz') AS language`,
    [maxAttempts],
  );
  const row = claimed.rows[0];
  if (!row) return null;
  const match = await loadMatch(row.job_id);
  if (!match) {
    await finishReport(row.job_id);
    return null;
  }
  return {
    jobId: row.job_id,
    chatId: row.chat_id,
    language: row.language,
    clipState: row.clip_state,
    match,
    advice: await loadAdvice(row.user_id, row.match_id),
  };
}

function adviceLines({ praise, fault, drill }: MatchAdvice, language: AppLanguage): string[] {
  const t = coachText[language];
  return [
    "",
    `🐆 <b>${t.title}</b>`,
    ...praise.map((item) => `✅ ${escapeTelegramHtml(t.praise(item))}`),
    fault ? `⚠️ ${t.fault(fault)} ${t.tips[fault.kind]}` : t.noFault,
    ...(drill ? [`🏅 ${t.progress(t.names[drill.kind], peppersOf(drill))}`] : []),
  ];
}

export function matchReportText(
  match: MatchReport,
  clipState: ReportedClipState,
  language: AppLanguage,
  withTotals = false,
  advice: MatchAdvice | null = null,
): string {
  const t = botCopy[language];
  const title = [mapTitle(match.mapName) ?? "CS2", matchScore(match)].filter(Boolean).join(", ");
  return [
    `<b>${escapeTelegramHtml(title)}</b>`,
    // The picture already shows these.
    ...(withTotals
      ? [t.report.totals(match.kills, match.deaths, averageDamage(match))]
      : []),
    ...(match.best
      ? [t.report.best(
          `${momentBadge(match.best.momentType, match.best.killCount)} ` +
          `${momentTitle(match.best.momentType, language)}, ${t.round(match.best.roundNumber)}`,
        )]
      : []),
    ...(advice ? adviceLines(advice, language) : []),
    "",
    t.report[clipState],
  ].join("\n");
}

// Returns false when Telegram could not be reached and the report should wait.
export async function sendMatchReport(
  report: ClaimedMatchReport,
  token: string,
  fetcher: typeof fetch = fetch,
): Promise<boolean> {
  const t = botCopy[report.language];
  const { advice } = report;
  const offered = advice?.fault && (!advice.drill || advice.drill.finished) ? advice.fault : null;
  const common = {
    chat_id: report.chatId,
    parse_mode: "HTML",
    reply_markup: {
      inline_keyboard: [...(offered ? [[
        { text: `🏅 ${coachText[report.language].start}`, callback_data: `new:drill:${offered.kind}`, style: "primary" },
      ]] : []), [
        { text: t.buttonMoments, callback_data: "new:moments" },
        { text: t.buttonClips, callback_data: "new:clips" },
      ]],
    },
  };
  let picture: Buffer | null = null;
  try {
    picture = await renderMatchReport(report.match, report.language);
  } catch (error) {
    logWorkerError("match_report_picture", error, token);
  }
  try {
    const text = matchReportText(report.match, report.clipState, report.language, !picture, advice);
    if (picture) {
      await telegramApiRequest(
        token, "sendPhoto", { ...common, caption: text }, fetcher,
        AbortSignal.timeout(30_000),
        { field: "photo", type: "image/png", data: picture, name: "match.png" },
      );
    } else {
      await telegramApiRequest(
        token, "sendMessage", { ...common, text }, fetcher, AbortSignal.timeout(15_000),
      );
    }
  } catch (error) {
    logWorkerError("telegram_match_report", error, token);
    if (!refusedByTelegram(error)) return false;
  }
  await finishReport(report.jobId);
  return true;
}
