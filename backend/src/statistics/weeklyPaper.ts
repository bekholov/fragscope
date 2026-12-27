import { readFile } from "node:fs/promises";
import { pool } from "../db/pool.js";
import { bestMomentOrder } from "../highlights/matchReport.js";
import type { AppLanguage } from "../highlights/momentText.js";
import { nishonRating, type MatchTotals } from "../highlights/playerRating.js";
import { createVideoStorage } from "../highlights/r2VideoStorage.js";
import { refusedByTelegram } from "../highlights/telegramApi.js";
import type { TelegramApiMethod, TelegramUpload } from "../highlights/telegramApi.js";
import { botCopy } from "../highlights/telegramBotCopy.js";
import { getInvite } from "./invites.js";
import { listSaveRows } from "./saves.js";
import { renderWeeklyPaper } from "./weeklyPaperImage.js";
import { paperWords, type Paper } from "./weeklyPaperText.js";

type Call = (
  method: TelegramApiMethod,
  payload: Record<string, unknown>,
  upload?: TelegramUpload,
) => Promise<unknown>;

const day = 24 * 60 * 60 * 1000;
/** Sunday 19:00 in Tashkent, which has no summer time, is 14:00 UTC. */
const outHour = 14;
/** Nobody wants last week's paper: after Monday noon it is not sent any more. */
const freshHours = 17;

export type Edition = { start: Date; end: Date; from: Date; to: Date; fresh: boolean };

/** The newest issue: seven days up to Sunday evening. */
export function editionAt(now: Date): Edition {
  const end = new Date(now);
  end.setUTCHours(outHour, 0, 0, 0);
  end.setTime(end.getTime() - end.getUTCDay() * day);
  if (end > now) end.setTime(end.getTime() - 7 * day);
  const to = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()));
  return {
    start: new Date(end.getTime() - 7 * day),
    end,
    from: new Date(to.getTime() - 6 * day),
    to,
    fresh: now.getTime() - end.getTime() < freshHours * 60 * 60 * 1000,
  };
}

type MatchRow = MatchTotals & {
  id: string;
  steam_id: string;
  player_name: string | null;
  map_name: string | null;
  rounds_won: number | null;
};

export type LoadedPaper = {
  paper: Paper;
  /** The best moment's clip, when it was recorded. */
  clip: {
    id: string; thumbnail_storage_id: string | null;
    thumbnail_file_size_bytes: string | number | null; thumbnail_sha256: string | null;
  } | null;
};

/** Null when the person had no match in the week. */
export async function loadWeeklyPaper(userId: string, edition: Edition): Promise<LoadedPaper | null> {
  const { rows: matches } = await pool.query<MatchRow>(
    `SELECT * FROM (
       SELECT DISTINCT ON (parsed.demo_sha256)
              parsed.id, own.steam_id, own.player_name, parsed.map_name, parsed.parsed_at,
              parsed.round_count AS rounds, own.rounds_won, own.kills, own.deaths,
              own.assists, own.damage, own.kast_rounds AS "kastRounds"
       FROM faceit_demo_parses parsed
       JOIN provider_accounts steam
         ON steam.user_id = parsed.user_id AND steam.provider = 'steam'
        AND (steam.linkage_status = 'verified' OR steam.verified_at IS NOT NULL)
       JOIN faceit_demo_players own
         ON own.parse_id = parsed.id AND own.steam_id = steam.provider_user_id
        AND own.kills IS NOT NULL AND own.deaths IS NOT NULL
       WHERE parsed.user_id = $1 AND parsed.parsed_at >= $2 AND parsed.parsed_at < $3
       ORDER BY parsed.demo_sha256, parsed.parsed_at DESC
     ) week ORDER BY parsed_at DESC`,
    [userId, edition.start, edition.end],
  );
  if (matches.length === 0) return null;
  const [saves, weapons, best] = await Promise.all([
    listSaveRows(userId),
    pool.query<{ weapon: string; kills: number }>(
      `SELECT weapon, COUNT(*)::int AS kills
       FROM (
         SELECT CASE WHEN weapon ~* 'knife|bayonet' THEN 'knife'
                     ELSE regexp_replace(LOWER(weapon), '^weapon_', '') END AS weapon
         FROM faceit_demo_kill_events
         WHERE parse_id = ANY($1::uuid[]) AND killer_steam_id = $2
           AND victim_steam_id <> $2 AND killer_team <> victim_team AND weapon <> ''
       ) used
       GROUP BY weapon ORDER BY kills DESC, weapon`,
      [matches.map(({ id }) => id), matches[0].steam_id],
    ),
    pool.query<{
      moment_type: string; kill_count: number; round_number: number; map_name: string | null;
    } & NonNullable<LoadedPaper["clip"]>>(
      `SELECT moment.moment_type, moment.kill_count, moment.round_number, parsed.map_name,
              video.id, video.thumbnail_storage_id, video.thumbnail_file_size_bytes,
              video.thumbnail_sha256
       FROM faceit_demo_moments moment
       JOIN faceit_demo_parses parsed ON parsed.id = moment.parse_id
       JOIN faceit_demo_moment_scores score
         ON score.moment_id = moment.id AND score.user_id = parsed.user_id
       LEFT JOIN highlight_videos video
         ON video.moment_id = moment.id AND video.user_id = parsed.user_id
       WHERE moment.parse_id = ANY($1::uuid[]) AND moment.player_steam_id = $2
         AND moment.clip_end_tick > moment.clip_start_tick
       ORDER BY ${bestMomentOrder}
       LIMIT 1`,
      [matches.map(({ id }) => id), matches[0].steam_id],
    ),
  ]);
  const known = matches.filter((match) => match.rounds_won !== null);
  const won = (match: MatchRow) => (match.rounds_won ?? 0) * 2 > match.rounds;
  const lost = (match: MatchRow) => (match.rounds_won ?? 0) * 2 < match.rounds;
  const maps = new Map<string | null, Paper["maps"][number] & { played: number }>();
  for (const match of matches) {
    const map = maps.get(match.map_name) ?? { map: match.map_name, won: 0, lost: 0, played: 0 };
    map.played += 1;
    if (match.rounds_won !== null && won(match)) map.won += 1;
    if (match.rounds_won !== null && lost(match)) map.lost += 1;
    maps.set(match.map_name, map);
  }
  // Older matches do not tell everything a rating needs, so they are left out of it.
  const rated = matches.filter((match) => nishonRating(match) !== null);
  const total = (key: keyof MatchTotals, from = matches) =>
    from.reduce((sum, match) => sum + (match[key] ?? 0), 0);
  const rescues = saves.filter((row) =>
    row.mine && row.parsed_at >= edition.start && row.parsed_at < edition.end);
  const moment = best.rows[0];
  return {
    paper: {
      name: matches[0].player_name ?? "Nishon",
      from: edition.from,
      to: edition.to,
      matches: matches.length,
      won: known.filter(won).length,
      lost: known.filter(lost).length,
      kills: total("kills"),
      deaths: total("deaths"),
      rating: rated.length === 0 ? null : nishonRating({
        rounds: total("rounds", rated), kills: total("kills", rated), deaths: total("deaths", rated),
        assists: total("assists", rated), damage: total("damage", rated),
        kastRounds: total("kastRounds", rated),
      }),
      maps: [...maps.values()].sort((left, right) => right.played - left.played)
        .map(({ map, won: wins, lost: losses }) => ({ map, won: wins, lost: losses })),
      best: moment ? {
        type: moment.moment_type, kills: moment.kill_count,
        map: moment.map_name, round: moment.round_number,
      } : null,
      saved: rescues.length,
      closest: rescues.length > 0 ? Math.min(...rescues.map((row) => row.health_left)) : null,
      weapons: weapons.rows,
    },
    clip: moment?.id ? moment : null,
  };
}

/** The clip's still picture; the paper comes out without it when it cannot be read. */
async function clipFrame(userId: string, clip: LoadedPaper["clip"]): Promise<Uint8Array | null> {
  if (!clip?.thumbnail_storage_id) return null;
  const storage = createVideoStorage();
  try {
    if ("thumbnailLink" in storage) {
      const answer = await fetch(
        await storage.thumbnailLink(userId, clip.thumbnail_storage_id),
        { signal: AbortSignal.timeout(15_000) },
      );
      return answer.ok ? new Uint8Array(await answer.arrayBuffer()) : null;
    }
    return await readFile(await storage.resolveVerifiedThumbnail(
      userId, clip.thumbnail_storage_id,
      Number(clip.thumbnail_file_size_bytes), clip.thumbnail_sha256 ?? "",
    ));
  } catch {
    return null;
  }
}

const escape = (value: string) =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

/** The caption goes along when the picture is passed on, so it speaks to the friend. */
async function sendPaper(
  call: Call, userId: string, chat: string, language: AppLanguage, loaded: LoadedPaper,
): Promise<void> {
  const t = botCopy[language];
  const { paper, clip } = loaded;
  const picture = await renderWeeklyPaper(paper, language, await clipFrame(userId, clip));
  const { url } = await getInvite(userId);
  await call("sendPhoto", {
    chat_id: chat,
    parse_mode: "HTML",
    caption: `<b>${escape(paperWords[language].title)}</b>\n${t.paper.caption}\n${escape(url)}`,
    reply_markup: {
      inline_keyboard: [
        [{ text: t.paper.share, callback_data: "passon", style: "success" }],
        [
          clip
            ? { text: t.paper.clip, callback_data: `new:clip:${clip.id}` }
            : { text: t.buttonMoments, callback_data: "new:moments" },
          { text: t.buttonMenu, callback_data: "new:home" },
        ],
      ],
    },
  }, { field: "photo", type: "image/png", data: picture, name: "gazeta.png" });
}

/** Papers sent in one go; the rest follow a minute later. */
const papersAtOnce = 10;
const mostAttempts = 5;

/** Sends the week's papers that are due. */
export async function sendWeeklyPapers(
  call: Call,
  onError: (error: unknown) => void,
  now = new Date(),
): Promise<number> {
  const edition = editionAt(now);
  if (!edition.fresh) return 0;
  const week = edition.to.toISOString().slice(0, 10);
  await pool.query(
    `INSERT INTO weekly_papers (user_id, week_ends)
     SELECT DISTINCT telegram.user_id, $1::date
     FROM provider_accounts telegram
     JOIN users ON users.id = telegram.user_id AND users.blocked_at IS NULL
     JOIN telegram_bot_users bot_user
       ON bot_user.telegram_user_id = telegram.provider_user_id
      AND bot_user.blocked_at IS NULL AND bot_user.paper_enabled
     JOIN faceit_demo_parses parsed
       ON parsed.user_id = telegram.user_id
      AND parsed.parsed_at >= $2 AND parsed.parsed_at < $3
     WHERE telegram.provider = 'telegram' AND telegram.verified_at IS NOT NULL
     ON CONFLICT DO NOTHING`,
    [week, edition.start, edition.end],
  );
  let sent = 0;
  for (let count = 0; count < papersAtOnce; count += 1) {
    // Counted before sending, so a paper that breaks the bot is not tried forever.
    const { rows } = await pool.query<{ user_id: string; chat: string; language: AppLanguage }>(
      `WITH candidate AS (
         SELECT paper.user_id, bot_user.telegram_user_id AS chat, bot_user.language
         FROM weekly_papers paper
         JOIN provider_accounts telegram
           ON telegram.user_id = paper.user_id AND telegram.provider = 'telegram'
          AND telegram.verified_at IS NOT NULL
         JOIN telegram_bot_users bot_user
           ON bot_user.telegram_user_id = telegram.provider_user_id
          AND bot_user.blocked_at IS NULL AND bot_user.paper_enabled
         WHERE paper.week_ends = $1::date AND paper.finished_at IS NULL
           AND paper.attempts < $2 AND paper.next_attempt_at <= NOW()
         ORDER BY paper.next_attempt_at
         FOR UPDATE OF paper SKIP LOCKED LIMIT 1
       )
       UPDATE weekly_papers paper
       SET attempts = paper.attempts + 1,
           next_attempt_at = NOW() + (paper.attempts + 1) * INTERVAL '3 minutes'
       FROM candidate
       WHERE paper.user_id = candidate.user_id AND paper.week_ends = $1::date
       RETURNING paper.user_id, candidate.chat, candidate.language`,
      [week, mostAttempts],
    );
    const due = rows[0];
    if (!due) break;
    try {
      const loaded = await loadWeeklyPaper(due.user_id, edition);
      if (loaded) {
        await sendPaper(call, due.user_id, due.chat, due.language, loaded);
        sent += 1;
      }
    } catch (error) {
      onError(error);
      if (!refusedByTelegram(error)) continue;
    }
    await pool.query(
      "UPDATE weekly_papers SET finished_at = NOW() WHERE user_id = $1 AND week_ends = $2::date",
      [due.user_id, week],
    );
  }
  return sent;
}
