import { config } from "../config.js";
import { pool } from "../db/pool.js";
import { calculateClipBoundaries } from "./clipBoundaries.js";
import type { DetectedMoment, KillTag } from "./demoEventModel.js";
import { wholeRoundType, withoutRepeats } from "./momentRepeats.js";
import { createUserClipJob, type ClipChoices, type CreateClipResult } from "./renderRoutes.js";
import { parseScoringWeights, scoreMoment } from "./scoring.js";

const mostKills = 5;
const quickRoundMs = 5_000;

type Match = {
  parse_id: string;
  steam_id: string;
  tick_rate: number | null;
  total_ticks: string | null;
  demo_available: boolean;
};
type Kill = {
  event_index: number;
  tick: string;
  timestamp_ms: string | null;
  weapon: string | null;
  is_headshot: boolean | null;
};
type RoundMoment = {
  id: string;
  moment_type: string;
  evidence: { eventIndices?: number[]; killTags?: Record<string, KillTag> };
  has_clip: boolean;
};

const refused = (code: string, statusCode: 404 | 409 = 409): CreateClipResult =>
  ({ ok: false, statusCode, code });

/**
 * Records every kill the user made in one round, whether or not the round held
 * a moment. A moment that already shows all of them is used as it is.
 */
export async function createUserRoundClip(
  userId: string,
  providerMatchId: string,
  roundNumber: number,
  choices: ClipChoices = {},
): Promise<CreateClipResult> {
  return recordRound(userId, providerMatchId, roundNumber, null, choices);
}

/**
 * Records a moment together with the round's other kills. Matches parsed before
 * moments held whole rounds have ones that miss some; those are filled in first.
 */
export async function createUserMomentClip(
  userId: string,
  momentId: string,
  choices: ClipChoices = {},
): Promise<CreateClipResult> {
  const found = await pool.query<{ provider_match_id: string; round_number: number; moment_type: string }>(
    `SELECT job.provider_match_id, moment.round_number, moment.moment_type
     FROM faceit_demo_moments moment
     JOIN faceit_demo_parses parsed ON parsed.id = moment.parse_id AND parsed.user_id = $2
     JOIN highlight_jobs job ON job.id = parsed.highlight_job_id
     JOIN faceit_demo_acquisitions demo ON demo.id = parsed.acquisition_id
     JOIN provider_accounts steam
       ON steam.user_id = parsed.user_id
      AND steam.provider = 'steam'
      AND steam.provider_user_id = moment.player_steam_id
     WHERE moment.id = $1
       AND moment.moment_type NOT LIKE 'clutch%' AND moment.moment_type <> 'ace'
       AND demo.status = 'downloaded' AND demo.expires_at > NOW()
       AND NOT EXISTS (SELECT 1 FROM highlight_render_jobs render
         WHERE render.moment_id = moment.id)
       AND moment.kill_count < (
         SELECT COUNT(*) FROM faceit_demo_kill_events event
         WHERE event.parse_id = moment.parse_id
           AND event.round_number = moment.round_number
           AND event.killer_steam_id = moment.player_steam_id
           AND event.victim_steam_id <> moment.player_steam_id
           AND event.killer_team <> event.victim_team)`,
    [momentId, userId],
  );
  const partial = found.rows[0];
  if (!partial) return createUserClipJob(userId, momentId, choices);
  const result = await recordRound(
    userId, partial.provider_match_id, partial.round_number,
    { id: momentId, type: partial.moment_type }, choices,
  );
  // Without exact times the round cannot be filled in; the moment still can be shown.
  return !result.ok && result.code === "clip_boundaries_unavailable"
    ? createUserClipJob(userId, momentId, choices)
    : result;
}

async function recordRound(
  userId: string,
  providerMatchId: string,
  roundNumber: number,
  partial: { id: string; type: string } | null,
  choices: ClipChoices,
): Promise<CreateClipResult> {
  const found = await pool.query<Match>(
    `SELECT parsed.id AS parse_id, steam.provider_user_id AS steam_id,
            parsed.tick_rate, parsed.total_ticks,
            demo.status = 'downloaded' AND demo.expires_at > NOW() AS demo_available
     FROM faceit_demo_parses parsed
     JOIN highlight_jobs job
       ON job.id = parsed.highlight_job_id AND job.user_id = parsed.user_id
     JOIN faceit_demo_acquisitions demo ON demo.id = parsed.acquisition_id
     JOIN provider_accounts steam
       ON steam.user_id = parsed.user_id
      AND steam.provider = 'steam'
      AND (steam.linkage_status = 'verified' OR steam.verified_at IS NOT NULL)
     WHERE parsed.user_id = $1 AND job.provider_match_id = $2
     LIMIT 1`,
    [userId, providerMatchId],
  );
  const match = found.rows[0];
  if (!match) return refused("moment_not_found", 404);
  const [killRows, momentRows, roundRows] = await Promise.all([
    pool.query<Kill>(
      `SELECT event_index, tick, timestamp_ms, weapon, is_headshot
       FROM faceit_demo_kill_events
       WHERE parse_id = $1 AND round_number = $2 AND killer_steam_id = $3
         AND victim_steam_id <> $3 AND killer_team <> victim_team
       ORDER BY tick, event_index`,
      [match.parse_id, roundNumber, match.steam_id],
    ),
    pool.query<RoundMoment>(
      `SELECT moment.id, moment.moment_type, moment.evidence,
              EXISTS (SELECT 1 FROM highlight_render_jobs render
                WHERE render.moment_id = moment.id) AS has_clip
       FROM faceit_demo_moments moment
       WHERE moment.parse_id = $1 AND moment.round_number = $2
         AND moment.player_steam_id = $3
       ORDER BY moment.tick, moment.moment_type`,
      [match.parse_id, roundNumber, match.steam_id],
    ),
    pool.query<{ round_number: number; start_tick: string; end_tick: string | null }>(
      `SELECT round_number, start_tick, end_tick FROM faceit_demo_rounds
       WHERE parse_id = $1 ORDER BY round_number`,
      [match.parse_id],
    ),
  ]);
  const kills = killRows.rows.slice(0, mostKills);
  if (kills.length === 0) return refused("round_without_kills");
  const whole = partial ? undefined : withoutRepeats(momentRows.rows, (moment) => ({
    place: "round",
    type: moment.moment_type,
    eventIndices: moment.evidence.eventIndices ?? [],
    hasClip: moment.has_clip,
  })).find((moment) =>
    kills.every((kill) => moment.evidence.eventIndices?.includes(kill.event_index)));
  if (whole) return createUserClipJob(userId, whole.id, choices);
  if (!match.demo_available) return refused("demo_expired");

  const first = kills[0];
  const last = kills[kills.length - 1];
  const headshots = kills.filter((kill) => kill.is_headshot === true).length;
  const killTags = Object.fromEntries(momentRows.rows
    .flatMap((moment) => Object.entries(moment.evidence.killTags ?? {}))
    .filter(([index]) => kills.some((kill) => String(kill.event_index) === index)));
  const tags = [...new Set(Object.values(killTags))];
  const timed = first.timestamp_ms !== null && last.timestamp_ms !== null;
  const slow = timed && Number(last.timestamp_ms) - Number(first.timestamp_ms) > quickRoundMs;
  const moment: DetectedMoment = {
    momentKey: `round:${roundNumber}:${match.steam_id}`,
    momentType: wholeRoundType(partial?.type ?? null, kills.length),
    roundNumber,
    playerSteamId: match.steam_id,
    weapon: last.weapon,
    killCount: kills.length,
    headshotCount: headshots,
    startTick: Number(first.tick),
    endTick: Number(last.tick),
    tick: Number(last.tick),
    timestampMs: last.timestamp_ms === null ? null : Number(last.timestamp_ms),
    evidence: {
      eventIndices: kills.map((kill) => kill.event_index),
      completeAliveSnapshot: false,
      opponentsRemaining: null,
      roundWinner: null,
      knownHeadshots: kills.filter((kill) => kill.is_headshot !== null).length,
      unknownHeadshots: kills.filter((kill) => kill.is_headshot === null).length,
      ...(slow ? { slow } : {}),
      ...(tags.length > 0 ? { tags, killTags } : {}),
    },
  };
  const boundaries = calculateClipBoundaries({
    mapName: null,
    tickRate: match.tick_rate,
    // The first kill's own time tells where the match clock started.
    matchStartTick: match.tick_rate && first.timestamp_ms !== null
      ? Math.round(Number(first.tick) - Number(first.timestamp_ms) * match.tick_rate / 1000)
      : 0,
    totalTicks: match.total_ticks === null ? null : Number(match.total_ticks),
    players: [],
    rounds: roundRows.rows.map((round) => ({
      roundNumber: round.round_number,
      startTick: Number(round.start_tick),
      endTick: round.end_tick === null ? null : Number(round.end_tick),
      winnerTeam: null,
    })),
    kills: [],
    aliveSnapshots: [],
  }, moment, {
    preRollSeconds: config.HIGHLIGHT_CLIP_PREROLL_SECONDS,
    postRollSeconds: config.HIGHLIGHT_CLIP_POSTROLL_SECONDS,
  });
  if (!boundaries) return refused("clip_boundaries_unavailable");
  const score = scoreMoment(moment, parseScoringWeights(config.HIGHLIGHT_SCORING_WEIGHTS));

  if (partial) {
    await pool.query(
      `WITH filled AS (
         UPDATE faceit_demo_moments
         SET moment_type = $2, weapon = $3, kill_count = $4, headshot_count = $5,
             tick = $6, timestamp_ms = $7, evidence = $8::jsonb,
             clip_start_tick = $9, clip_end_tick = $10, clip_start_ms = $11, clip_end_ms = $12
         WHERE id = $1
         RETURNING id
       )
       UPDATE faceit_demo_moment_scores
       SET score = $13, factors = $14::jsonb, weights = $15::jsonb
       WHERE moment_id IN (SELECT id FROM filled) AND scoring_version = $16`,
      [
        partial.id, moment.momentType, moment.weapon, moment.killCount, moment.headshotCount,
        moment.tick, moment.timestampMs, JSON.stringify(moment.evidence),
        boundaries.startTick, boundaries.endTick,
        boundaries.startTimestampMs, boundaries.endTimestampMs,
        score.score, JSON.stringify(score.factors), JSON.stringify(score.weights),
        config.HIGHLIGHT_SCORING_VERSION,
      ],
    );
    return createUserClipJob(userId, partial.id, choices);
  }

  const saved = await pool.query<{ id: string }>(
    `WITH saved AS (
       INSERT INTO faceit_demo_moments
         (parse_id, round_number, moment_key, moment_type, player_steam_id,
          weapon, kill_count, headshot_count, tick, timestamp_ms, evidence,
          clip_start_tick, clip_end_tick, clip_start_ms, clip_end_ms)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12, $13, $14, $15)
       ON CONFLICT (parse_id, moment_key) DO UPDATE SET evidence = EXCLUDED.evidence
       RETURNING id, parse_id
     ), scored AS (
       INSERT INTO faceit_demo_moment_scores
         (moment_id, parse_id, user_id, scoring_version, score, factors, weights)
       SELECT id, parse_id, $16, $17, $18, $19::jsonb, $20::jsonb FROM saved
       ON CONFLICT (moment_id, scoring_version) DO NOTHING
     )
     SELECT id FROM saved`,
    [
      match.parse_id, roundNumber, moment.momentKey, moment.momentType,
      match.steam_id, moment.weapon, moment.killCount, moment.headshotCount,
      moment.tick, moment.timestampMs, JSON.stringify(moment.evidence),
      boundaries.startTick, boundaries.endTick,
      boundaries.startTimestampMs, boundaries.endTimestampMs,
      userId, config.HIGHLIGHT_SCORING_VERSION, score.score,
      JSON.stringify(score.factors), JSON.stringify(score.weights),
    ],
  );
  const momentId = saved.rows[0].id;
  const result = await createUserClipJob(userId, momentId, choices);
  if (!result.ok) {
    // A round nobody recorded is no moment of the match.
    await pool.query(
      `DELETE FROM faceit_demo_moments moment
       WHERE moment.id = $1
         AND NOT EXISTS (SELECT 1 FROM highlight_render_jobs render
           WHERE render.moment_id = moment.id)`,
      [momentId],
    );
  }
  return result;
}
