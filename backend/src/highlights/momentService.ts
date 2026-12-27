import { kastPercent, nishonRating } from "./playerRating.js";
import { planned } from "../db/pool.js";
import { faceitDemoPrefix } from "./steamDemoImport.js";
import { listRoundRows, roundPath, type RoundRow, type RoundStep } from "./roundPath.js";
import { withoutRepeats } from "./momentRepeats.js";
import { listClipProgress, type ClipProgress } from "./clipProgress.js";

export type HighlightProcessingStatus =
  | "queued"
  | "processing"
  | "completed"
  | "failed"
  | "blocked"
  | "cancelled";

export type FaceitDemoMoment = {
  moment_id: string;
  source_provider: "faceit" | "steam";
  provider_match_id: string;
  match_date: string | null;
  map_name: string | null;
  moment_type: string;
  weapon: string | null;
  kill_count: number;
  headshot_count: number;
  round_number: number;
  tick: number;
  timestamp_ms: number | null;
  detection_status: "detected";
  player_name: string | null;
  score: number | null;
  score_factors: Record<string, { value: number; weight: number; points: number }> | null;
  render_status: "queued" | "processing" | "completed" | "failed" | "blocked" | "cancelled" | null;
  render_job_id: string | null;
  render_error_code: string | null;
  // Set while the clip is waiting or being made.
  clip_progress: ClipProgress | null;
  // Without the demo on disk a new clip cannot be recorded.
  /** The recording holds what the teammates said, as FACEIT ones do. */
  has_voices: boolean;
  demo_available: boolean;
};

export type FaceitDemoProcessing = {
  source_provider: "faceit" | "steam";
  // The demo was recorded by a FACEIT server.
  is_faceit: boolean;
  provider_match_id: string;
  status: HighlightProcessingStatus;
  stage: string;
  progress: number;
  error_code: string | null;
  map_name: string | null;
  round_count: number | null;
  parsed_at: string | null;
  /** When the match was played, null when nothing tells it. */
  played_at: string | null;
  /** When the match was added here. */
  found_at: string | null;
  demo_available: boolean;
  // The user's own totals; null without Steam or for matches parsed long ago.
  player: {
    kills: number;
    deaths: number;
    damage: number | null;
    rounds_won: number | null;
    /** Percent of useful rounds. */
    kast: number | null;
    useful_rounds: number | null;
    rating: number | null;
    /** Round by round; empty when the demo names no rounds. */
    rounds: RoundStep[];
  } | null;
};

function ownTotals(
  row: Record<string, unknown>,
  rounds: RoundRow[],
): FaceitDemoProcessing["player"] {
  if (row.own_kills === null || row.own_deaths === null) return null;
  const count = (value: unknown) => value === null ? null : Number(value);
  const totals = {
    rounds: Number(row.round_count),
    kills: Number(row.own_kills),
    deaths: Number(row.own_deaths),
    assists: count(row.own_assists),
    damage: count(row.own_damage),
    kastRounds: count(row.own_kast_rounds),
  };
  return {
    kills: totals.kills,
    deaths: totals.deaths,
    damage: totals.damage,
    rounds_won: count(row.own_rounds_won),
    kast: kastPercent(totals),
    useful_rounds: totals.kastRounds,
    rating: nishonRating(totals),
    rounds: roundPath(rounds, count(row.own_rounds_won)),
  };
}

// Once Steam is linked, only the user's own moments are listed. Without Steam
// their player in the demo is unknown, so every detected moment is returned.
export async function listUserFaceitDemoMoments(userId: string): Promise<{
  processing: FaceitDemoProcessing[];
  moments: FaceitDemoMoment[];
}> {
  const [result, rounds] = await Promise.all([planned.query(
    `SELECT moment.id AS moment_id, m.finished_at AS match_date,
            h.source_provider, h.provider_match_id, h.status, h.stage, h.progress, h.error_code,
            h.created_at AS found_at,
            parsed.id AS parse_id, parsed.map_name, parsed.round_count, parsed.parsed_at,
            own.kills AS own_kills, own.deaths AS own_deaths,
            own.damage AS own_damage, own.rounds_won AS own_rounds_won,
            own.assists AS own_assists, own.kast_rounds AS own_kast_rounds,
            moment.moment_type, moment.weapon, moment.kill_count,
            moment.headshot_count, moment.round_number, moment.tick,
            moment.timestamp_ms, moment.detection_status, player.player_name,
            moment.player_steam_id, moment.evidence->'eventIndices' AS event_indices,
            score.score, score.factors AS score_factors,
            render_job.id AS render_job_id,
            render_job.status AS render_status,
            render_job.error_code AS render_error_code,
            EXISTS (
              SELECT 1 FROM faceit_demo_acquisitions demo
              WHERE demo.id = parsed.acquisition_id
                AND demo.status = 'downloaded' AND demo.expires_at > NOW()
            ) AS demo_available
     FROM highlight_jobs h
     JOIN matches m
       ON m.id = h.match_id
      AND m.provider = h.source_provider
      AND m.provider_match_id = h.provider_match_id
     JOIN match_players mp
       ON mp.match_id = m.id
      AND mp.provider = m.provider
     JOIN provider_accounts pa
       ON pa.user_id = h.user_id
      AND pa.provider = m.provider
      AND pa.provider_user_id = mp.provider_player_id
      AND (pa.linkage_status = 'verified'
        OR (pa.provider = 'steam' AND pa.verified_at IS NOT NULL))
     LEFT JOIN faceit_demo_parses parsed
       ON parsed.highlight_job_id = h.id
      AND parsed.user_id = h.user_id
     LEFT JOIN LATERAL (
       SELECT demo_player.kills, demo_player.deaths,
              demo_player.damage, demo_player.rounds_won,
              demo_player.assists, demo_player.kast_rounds
       FROM faceit_demo_players demo_player
       JOIN provider_accounts own_steam
         ON own_steam.user_id = h.user_id
        AND own_steam.provider = 'steam'
        AND (own_steam.linkage_status = 'verified' OR own_steam.verified_at IS NOT NULL)
        AND own_steam.provider_user_id = demo_player.steam_id
       WHERE demo_player.parse_id = parsed.id
         AND demo_player.kills IS NOT NULL AND demo_player.deaths IS NOT NULL
       LIMIT 1
     ) own ON TRUE
     LEFT JOIN faceit_demo_moments moment
       ON moment.parse_id = parsed.id
      AND NOT EXISTS (
        SELECT 1 FROM provider_accounts steam
        WHERE steam.user_id = h.user_id
          AND steam.provider = 'steam'
          AND (steam.linkage_status = 'verified' OR steam.verified_at IS NOT NULL)
          AND steam.provider_user_id <> moment.player_steam_id
      )
     LEFT JOIN faceit_demo_players player
       ON player.parse_id = parsed.id
      AND player.steam_id = moment.player_steam_id
     LEFT JOIN LATERAL (
       SELECT moment_score.score, moment_score.factors
       FROM faceit_demo_moment_scores moment_score
       WHERE moment_score.moment_id = moment.id
         AND moment_score.user_id = h.user_id
       ORDER BY moment_score.created_at DESC
       LIMIT 1
     ) score ON TRUE
     LEFT JOIN highlight_render_jobs render_job
       ON render_job.moment_id = moment.id
      AND render_job.user_id = h.user_id
     WHERE h.user_id = $1
     ORDER BY h.created_at DESC, moment.timestamp_ms ASC NULLS LAST`,
    [userId],
  ), listRoundRows(userId)]);

  const processing = new Map<string, FaceitDemoProcessing>();
  const found: FaceitDemoMoment[] = [];
  const kills = new Map<string, { player: string; eventIndices: number[] }>();
  for (const row of result.rows) {
    const providerMatchId = String(row.provider_match_id);
    if (!processing.has(providerMatchId)) {
      processing.set(providerMatchId, {
        source_provider: row.source_provider,
        is_faceit: row.source_provider === "faceit" ||
          providerMatchId.startsWith(faceitDemoPrefix),
        provider_match_id: providerMatchId,
        status: row.status as HighlightProcessingStatus,
        stage: String(row.stage),
        progress: Number(row.progress),
        error_code: typeof row.error_code === "string" ? row.error_code : null,
        map_name: typeof row.map_name === "string" ? row.map_name : null,
        round_count: row.round_count === null ? null : Number(row.round_count),
        parsed_at: row.parsed_at instanceof Date
          ? row.parsed_at.toISOString()
          : typeof row.parsed_at === "string"
            ? row.parsed_at
            : null,
        played_at: row.match_date instanceof Date ? row.match_date.toISOString() : null,
        found_at: row.found_at instanceof Date ? row.found_at.toISOString() : null,
        demo_available: row.demo_available === true,
        player: ownTotals(row, rounds.get(String(row.parse_id)) ?? []),
      });
    }

    if (typeof row.moment_type !== "string") continue;
    kills.set(String(row.moment_id), {
      player: String(row.player_steam_id),
      eventIndices: Array.isArray(row.event_indices) ? row.event_indices.map(Number) : [],
    });
    found.push({
      moment_id: typeof row.moment_id === "string" ? row.moment_id : String(row.moment_id),
      source_provider: row.source_provider,
      provider_match_id: providerMatchId,
      match_date: row.match_date instanceof Date
        ? row.match_date.toISOString()
        : typeof row.match_date === "string"
          ? row.match_date
          : null,
      map_name: typeof row.map_name === "string" ? row.map_name : null,
      moment_type: row.moment_type,
      weapon: typeof row.weapon === "string" ? row.weapon : null,
      kill_count: Number(row.kill_count),
      headshot_count: Number(row.headshot_count),
      round_number: Number(row.round_number),
      tick: Number(row.tick),
      timestamp_ms: row.timestamp_ms === null ? null : Number(row.timestamp_ms),
      detection_status: "detected",
      player_name: typeof row.player_name === "string" ? row.player_name : null,
      score: row.score === null || row.score === undefined ? null : Number(row.score),
      score_factors: row.score_factors && typeof row.score_factors === "object"
        ? row.score_factors as FaceitDemoMoment["score_factors"]
        : null,
      render_status: row.render_status && typeof row.render_status === "string"
        ? row.render_status as FaceitDemoMoment["render_status"]
        : null,
      render_job_id: typeof row.render_job_id === "string"
        ? row.render_job_id
        : null,
      render_error_code: typeof row.render_error_code === "string"
        ? row.render_error_code
        : null,
      clip_progress: null,
      demo_available: row.demo_available === true,
      has_voices: processing.get(providerMatchId)?.is_faceit === true,
    });
  }

  // Matches parsed before repeats were dropped still hold them.
  const moments = withoutRepeats(found, (moment) => {
    const { player, eventIndices } = kills.get(moment.moment_id)!;
    return {
      place: `${moment.provider_match_id}:${moment.round_number}:${player}`,
      type: moment.moment_type,
      eventIndices,
      hasClip: moment.render_job_id !== null,
    };
  });

  const working = moments.filter((moment) =>
    moment.render_status === "queued" || moment.render_status === "processing");
  if (working.length > 0) {
    const progress = await listClipProgress(userId);
    for (const moment of working) {
      moment.clip_progress = progress.get(moment.moment_id) ?? null;
    }
  }

  return { processing: [...processing.values()], moments };
}
