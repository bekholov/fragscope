import { randomUUID } from "node:crypto";
import { pool } from "../db/pool.js";
import { config } from "../config.js";
import { isSwitchedOn } from "../admin/siteSwitches.js";
import { DemoAcquisitionError } from "./errors.js";
import { detectDemoMoments } from "./eventDetection.js";
import {
  cs2DemoParserName,
  cs2DemoParserVersion,
} from "./cs2Parser.js";
import type { DemoParserOutput } from "./demoEventModel.js";
import {
  DemoParserProcessError,
  parseDemoInChildProcess,
} from "./parserProcess.js";
import { LocalPrivateDemoStorage } from "./storage.js";
import { scoreMoment, parseScoringWeights } from "./scoring.js";
import { calculateClipBoundaries } from "./clipBoundaries.js";
import { createUserClipJob } from "./renderRoutes.js";
import {
  bestMomentOrder,
  queueMatchReport,
  type ReportedClipState,
} from "./matchReport.js";

type ClaimedParseJob = {
  id: string;
  user_id: string;
  match_id: string;
  provider_match_id: string;
  acquisition_id: string;
  storage_id: string;
  file_size_bytes: string | number;
  sha256: string;
  attempts: number;
  max_attempts: number;
};

const storage = new LocalPrivateDemoStorage(
  config.DEMO_STORAGE_DIR || undefined,
);

export async function enqueueDownloadedDemos(): Promise<void> {
  await pool.query(
    `INSERT INTO highlight_jobs
       (user_id, match_id, source_provider, provider_match_id,
        status, stage, progress, max_attempts)
     SELECT DISTINCT
       d.user_id, d.match_id, m.provider, d.provider_match_id,
       'queued', 'parsing', 0, $1::int
     FROM faceit_demo_acquisitions d
     JOIN matches m
       ON m.id = d.match_id
      AND m.provider_match_id = d.provider_match_id
     JOIN match_players mp
       ON mp.match_id = d.match_id
      AND mp.provider = m.provider
     JOIN provider_accounts pa
       ON pa.user_id = d.user_id
      AND pa.provider = m.provider
      AND pa.provider_user_id = mp.provider_player_id
      AND (pa.linkage_status = 'verified'
        OR (pa.provider = 'steam' AND pa.verified_at IS NOT NULL))
     WHERE d.status = 'downloaded'
       AND d.expires_at > NOW()
       AND d.storage_id IS NOT NULL
       AND d.file_size_bytes IS NOT NULL
       AND d.sha256 IS NOT NULL
       AND NOT EXISTS (
         SELECT 1
         FROM faceit_demo_parses parsed
         WHERE parsed.acquisition_id = d.id
       )
     ON CONFLICT (user_id, match_id) DO NOTHING`,
    [config.DEMO_JOB_MAX_ATTEMPTS],
  );
}

export async function claimNextDemoParseJob(
  workerId: string,
  leaseSeconds: number,
): Promise<ClaimedParseJob | null> {
  await pool.query(
    `UPDATE highlight_jobs
     SET status = 'failed',
         error_code = 'retry_limit_exceeded',
         locked_at = NULL,
         lease_expires_at = NULL,
         locked_by = NULL,
         updated_at = NOW()
     WHERE status = 'processing'
       AND (lease_expires_at IS NULL OR lease_expires_at <= NOW())
       AND attempts >= max_attempts`,
  );

  const result = await pool.query<ClaimedParseJob>(
    `WITH candidate AS (
       SELECT h.id,
              d.id AS acquisition_id,
              d.storage_id,
              d.file_size_bytes,
              d.sha256
       FROM highlight_jobs h
       JOIN faceit_demo_acquisitions d
         ON d.user_id = h.user_id
        AND d.match_id = h.match_id
        AND d.provider_match_id = h.provider_match_id
        AND d.status = 'downloaded'
        AND d.expires_at > NOW()
       JOIN matches m
         ON m.id = d.match_id
        AND m.provider_match_id = d.provider_match_id
       JOIN match_players mp
         ON mp.match_id = m.id
        AND mp.provider = m.provider
       JOIN provider_accounts pa
         ON pa.user_id = d.user_id
        AND pa.provider = m.provider
        AND pa.provider_user_id = mp.provider_player_id
        AND (pa.linkage_status = 'verified'
          OR (pa.provider = 'steam' AND pa.verified_at IS NOT NULL))
       WHERE h.attempts < h.max_attempts
         AND h.next_run_at <= NOW()
         AND (
           (h.status = 'queued' AND h.stage IN ('preparing', 'parsing'))
           OR (
             h.status = 'processing'
             AND (h.lease_expires_at IS NULL OR h.lease_expires_at <= NOW())
           )
         )
         AND NOT EXISTS (
           SELECT 1
           FROM faceit_demo_parses parsed
           WHERE parsed.acquisition_id = d.id
         )
       ORDER BY h.next_run_at, h.created_at
       FOR UPDATE OF h SKIP LOCKED
       LIMIT 1
     )
     UPDATE highlight_jobs h
     SET status = 'processing',
         stage = 'parsing',
         progress = 10,
         attempts = h.attempts + 1,
         locked_at = NOW(),
         lease_expires_at = NOW() + ($1::int * INTERVAL '1 second'),
         locked_by = $2,
         error_code = NULL,
         updated_at = NOW()
     FROM candidate c, faceit_demo_acquisitions d
     WHERE h.id = c.id
       AND d.id = c.acquisition_id
     RETURNING h.id, h.user_id, h.match_id, h.provider_match_id,
               d.id AS acquisition_id, d.storage_id, d.file_size_bytes,
               d.sha256, h.attempts, h.max_attempts`,
    [leaseSeconds, workerId],
  );
  return result.rows[0] ?? null;
}

async function updateParseStage(
  job: ClaimedParseJob,
  workerId: string,
  stage: "parsing" | "detecting",
  progress: number,
): Promise<void> {
  const result = await pool.query(
    `UPDATE highlight_jobs
     SET stage = $3, progress = $4, updated_at = NOW()
     WHERE id = $1 AND locked_by = $2 AND status = 'processing'`,
    [job.id, workerId, stage, progress],
  );
  if (result.rowCount !== 1) {
    throw new DemoAcquisitionError("processing_lease_lost", false);
  }
}

async function renewParseLease(
  jobId: string,
  workerId: string,
  leaseSeconds: number,
): Promise<boolean> {
  const result = await pool.query(
    `UPDATE highlight_jobs
     SET lease_expires_at = NOW() + ($3::int * INTERVAL '1 second'),
         updated_at = NOW()
     WHERE id = $1
       AND locked_by = $2
       AND status = 'processing'`,
    [jobId, workerId, leaseSeconds],
  );
  return result.rowCount === 1;
}

async function persistParsedDemo(
  job: ClaimedParseJob,
  workerId: string,
  demo: DemoParserOutput,
): Promise<void> {
  const moments = detectDemoMoments(demo);
  const weights = parseScoringWeights(config.HIGHLIGHT_SCORING_WEIGHTS);
  const scoredMoments = moments.map((moment) => ({
    moment,
    score: scoreMoment(moment, weights),
    boundaries: calculateClipBoundaries(demo, moment, {
      preRollSeconds: config.HIGHLIGHT_CLIP_PREROLL_SECONDS,
      postRollSeconds: config.HIGHLIGHT_CLIP_POSTROLL_SECONDS,
    }),
  }));
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const activeJob = await client.query(
      `SELECT 1 FROM highlight_jobs
       WHERE id = $1 AND user_id = $2
         AND status = 'processing' AND locked_by = $3
       FOR UPDATE`,
      [job.id, job.user_id, workerId],
    );
    if (!activeJob.rowCount) {
      throw new DemoAcquisitionError("processing_lease_lost", false);
    }

    const acquisition = await client.query(
     `SELECT d.id
      FROM faceit_demo_acquisitions d
      JOIN matches m
        ON m.id = d.match_id
       AND m.provider_match_id = d.provider_match_id
      JOIN match_players mp
        ON mp.match_id = m.id
       AND mp.provider = m.provider
      JOIN provider_accounts pa
        ON pa.user_id = d.user_id
       AND pa.provider = m.provider
       AND pa.provider_user_id = mp.provider_player_id
       AND (pa.linkage_status = 'verified'
         OR (pa.provider = 'steam' AND pa.verified_at IS NOT NULL))
      WHERE d.id = $1 AND d.user_id = $2
        AND d.status = 'downloaded'
        AND d.storage_id = $3
        AND d.sha256 = $4
        AND d.expires_at > NOW()
       FOR UPDATE`,
      [job.acquisition_id, job.user_id, job.storage_id, job.sha256],
    );
    if (!acquisition.rowCount) {
      throw new DemoAcquisitionError("downloaded_demo_changed", false);
    }

    const parsedRow = await client.query<{ id: string }>(
      `INSERT INTO faceit_demo_parses
         (highlight_job_id, acquisition_id, user_id, demo_sha256,
          file_size_bytes, parser_name, parser_version, map_name,
          tick_rate, round_count, kill_count, total_ticks)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       ON CONFLICT (acquisition_id) DO UPDATE SET
         demo_sha256 = EXCLUDED.demo_sha256,
         file_size_bytes = EXCLUDED.file_size_bytes,
         parser_name = EXCLUDED.parser_name,
         parser_version = EXCLUDED.parser_version,
         map_name = EXCLUDED.map_name,
         tick_rate = EXCLUDED.tick_rate,
         round_count = EXCLUDED.round_count,
         kill_count = EXCLUDED.kill_count,
         total_ticks = EXCLUDED.total_ticks,
         parsed_at = NOW()
       RETURNING id`,
      [
        job.id,
        job.acquisition_id,
        job.user_id,
        job.sha256,
        Number(job.file_size_bytes),
        cs2DemoParserName,
        cs2DemoParserVersion,
        demo.mapName,
        demo.tickRate,
        demo.rounds.length,
        demo.kills.length,
        demo.totalTicks,
      ],
    );
    const parseId = parsedRow.rows[0].id;
    await client.query("DELETE FROM faceit_demo_moments WHERE parse_id = $1", [parseId]);
    await client.query("DELETE FROM faceit_demo_kill_events WHERE parse_id = $1", [parseId]);
    await client.query("DELETE FROM faceit_demo_rounds WHERE parse_id = $1", [parseId]);
    await client.query("DELETE FROM faceit_demo_players WHERE parse_id = $1", [parseId]);

    for (const player of demo.players) {
      await client.query(
        `INSERT INTO faceit_demo_players
           (parse_id, steam_id, player_name, team_number,
            kills, deaths, damage, rounds_won, assists, kast_rounds)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          parseId,
          player.steamId,
          player.name?.slice(0, 128) ?? null,
          player.teamNumber === 2 || player.teamNumber === 3
            ? player.teamNumber
            : null,
          player.stats?.kills ?? null,
          player.stats?.deaths ?? null,
          player.stats?.damage ?? null,
          player.stats?.roundsWon ?? null,
          player.stats?.assists ?? null,
          player.stats?.kastRounds ?? null,
        ],
      );
    }

    for (const round of demo.rounds) {
      await client.query(
        `INSERT INTO faceit_demo_rounds
           (parse_id, round_number, start_tick, end_tick, winner_team)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          parseId,
          round.roundNumber,
          round.startTick,
          round.endTick,
          round.winnerTeam,
        ],
      );
    }

    for (const kill of demo.kills) {
      await client.query(
        `INSERT INTO faceit_demo_kill_events
           (parse_id, event_index, round_number, tick, timestamp_ms,
            killer_steam_id, victim_steam_id, assister_steam_id,
            killer_team, victim_team, weapon, is_headshot)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
        [
          parseId,
          kill.eventIndex,
          kill.roundNumber,
          kill.tick,
          kill.timestampMs,
          kill.killerSteamId,
          kill.victimSteamId,
          kill.assisterSteamId,
          kill.killerTeam,
          kill.victimTeam,
          kill.weapon?.slice(0, 64) ?? null,
          kill.isHeadshot,
        ],
      );
    }

    const persistedMoments: Array<{
      moment: (typeof scoredMoments)[number]["moment"];
      score: (typeof scoredMoments)[number]["score"];
      boundaries: (typeof scoredMoments)[number]["boundaries"];
      id: string;
    }> = [];
    for (const scored of scoredMoments) {
      const { moment } = scored;
      const insert = await client.query<{ id: string }>(
        `INSERT INTO faceit_demo_moments
           (parse_id, round_number, moment_key, moment_type,
            player_steam_id, weapon, kill_count, headshot_count, tick,
            timestamp_ms, evidence, clip_start_tick, clip_end_tick,
            clip_start_ms, clip_end_ms)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb,
                 $12, $13, $14, $15)
         RETURNING id`,
        [
          parseId,
          moment.roundNumber,
          moment.momentKey,
          moment.momentType,
          moment.playerSteamId,
          moment.weapon?.slice(0, 64) ?? null,
          moment.killCount,
          moment.headshotCount,
          moment.tick,
          moment.timestampMs,
          JSON.stringify(moment.evidence),
          scored.boundaries?.startTick ?? null,
          scored.boundaries?.endTick ?? null,
          scored.boundaries?.startTimestampMs ?? null,
          scored.boundaries?.endTimestampMs ?? null,
        ],
      );
      const momentId = insert.rows[0].id;
      await client.query(
        `INSERT INTO faceit_demo_moment_scores
           (moment_id, parse_id, user_id, scoring_version, score,
            factors, weights)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb)
         ON CONFLICT (moment_id, scoring_version) DO UPDATE SET
           score = EXCLUDED.score,
           factors = EXCLUDED.factors,
           weights = EXCLUDED.weights,
           created_at = NOW()`,
        [
          momentId,
          parseId,
          job.user_id,
          config.HIGHLIGHT_SCORING_VERSION,
          scored.score.score,
          JSON.stringify(scored.score.factors),
          JSON.stringify(scored.score.weights),
        ],
      );
      persistedMoments.push({ ...scored, id: momentId });
    }

    if (persistedMoments.length === 0) {
      await client.query(
        `UPDATE highlight_jobs
         SET status = 'blocked', stage = 'rendering', progress = 100,
             error_code = 'no_highlights_detected',
             locked_at = NULL, lease_expires_at = NULL, locked_by = NULL,
             completed_at = NULL, updated_at = NOW()
         WHERE id = $1 AND locked_by = $2 AND status = 'processing'`,
        [job.id, workerId],
      );
      await client.query("COMMIT");
      return;
    }

    const parentStatus = "completed";
    const parentErrorCode = null;
    const updated = await client.query(
      `UPDATE highlight_jobs
       SET status = $3, stage = 'publishing', progress = 100,
           error_code = $4,
           locked_at = NULL, lease_expires_at = NULL, locked_by = NULL,
           completed_at = NULL, updated_at = NOW()
       WHERE id = $1 AND locked_by = $2 AND status = 'processing'`,
      [job.id, workerId, parentStatus, parentErrorCode],
    );
    if (updated.rowCount !== 1) {
      throw new DemoAcquisitionError("processing_lease_lost", false);
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

// Queues the player's best moment of a freshly parsed match for people whose
// bot sends clips by itself. It uses the monthly quota like any other clip.
export async function queueAutomaticClip(highlightJobId: string): Promise<ReportedClipState> {
  const best = await pool.query<{
    moment_id: string;
    user_id: string;
    automatic: boolean;
  }>(
    `SELECT moment.id AS moment_id, parsed.user_id,
       (telegram.user_id IS NOT NULL
        AND COALESCE(preference.clips_enabled AND preference.auto_clips_enabled, FALSE)
       ) AS automatic
     FROM faceit_demo_parses parsed
     JOIN faceit_demo_moments moment ON moment.parse_id = parsed.id
     JOIN faceit_demo_moment_scores score ON score.moment_id = moment.id
     JOIN provider_accounts steam
       ON steam.user_id = parsed.user_id
      AND steam.provider = 'steam'
      AND (steam.linkage_status = 'verified' OR steam.verified_at IS NOT NULL)
      AND steam.provider_user_id = moment.player_steam_id
     LEFT JOIN provider_accounts telegram
       ON telegram.user_id = parsed.user_id
      AND telegram.provider = 'telegram'
      AND telegram.verified_at IS NOT NULL
     LEFT JOIN telegram_notification_preferences preference
       ON preference.user_id = parsed.user_id
     WHERE parsed.highlight_job_id = $1
       AND moment.clip_end_tick > moment.clip_start_tick
     ORDER BY ${bestMomentOrder}
     LIMIT 1`,
    [highlightJobId],
  );
  const moment = best.rows[0];
  if (!moment) return "none";
  if (!moment.automatic || !(await isSwitchedOn("auto_clips"))) return "pick";
  const result = await createUserClipJob(moment.user_id, moment.moment_id, true);
  if (result.ok || result.code === "clip_already_requested") return "recording";
  return result.code === "monthly_highlight_limit_reached" ? "limit" : "pick";
}

function failureDetails(error: unknown): { code: string; retryable: boolean } {
  if (error instanceof DemoParserProcessError) {
    return { code: error.code, retryable: error.retryable };
  }
  if (error instanceof DemoAcquisitionError) {
    return { code: error.code, retryable: error.retryable };
  }
  return { code: "demo_processing_failed", retryable: true };
}

async function recordParseFailure(
  job: ClaimedParseJob,
  workerId: string,
  error: unknown,
  retryBaseSeconds: number,
): Promise<void> {
  const details = failureDetails(error);
  const retry = details.retryable && job.attempts < job.max_attempts;
  const retryDelayMs = Math.min(
    retryBaseSeconds * 1000 * 2 ** Math.max(0, job.attempts - 1),
    15 * 60 * 1000,
  );
  await pool.query(
    `UPDATE highlight_jobs
     SET status = $3::varchar,
         progress = CASE WHEN $3::varchar = 'queued' THEN 0 ELSE progress END,
         stage = CASE WHEN $3::varchar = 'queued' THEN 'parsing' ELSE stage END,
         next_run_at = CASE
           WHEN $3::varchar = 'queued'
             THEN NOW() + ($4::bigint * INTERVAL '1 millisecond')
           ELSE next_run_at
         END,
         error_code = $5,
         locked_at = NULL,
         lease_expires_at = NULL,
         locked_by = NULL,
         updated_at = NOW()
     WHERE id = $1 AND locked_by = $2 AND status = 'processing'`,
    [
      job.id,
      workerId,
      retry ? "queued" : "failed",
      retryDelayMs,
      details.code.slice(0, 64),
    ],
  );
}

export async function processDemoParseJob(
  job: ClaimedParseJob,
  options: {
    workerId: string;
    leaseSeconds: number;
    retryBaseSeconds: number;
    parserTimeoutMs: number;
    signal: AbortSignal;
  },
): Promise<void> {
  try {
    const filePath = await storage.verifyStoredDemo(
      job.user_id,
      job.storage_id,
      Number(job.file_size_bytes),
      job.sha256,
    );
    const demo = await parseDemoInChildProcess(
      filePath,
      options.signal,
      options.parserTimeoutMs,
    );
    await updateParseStage(job, options.workerId, "detecting", 75);
    await persistParsedDemo(job, options.workerId, demo);
  } catch (error) {
    await recordParseFailure(
      job,
      options.workerId,
      error,
      options.retryBaseSeconds,
    );
    return;
  }
  // The match is ready either way; its moments can still be picked by hand.
  const logFailure = (code: string) =>
    console.error(JSON.stringify({ stage: "demo_parser_worker", code }));
  let clipState: ReportedClipState = "pick";
  try {
    clipState = await queueAutomaticClip(job.id);
  } catch {
    logFailure("automatic_clip_failed");
  }
  try {
    await queueMatchReport(job.id, clipState);
  } catch {
    logFailure("match_report_not_queued");
  }
}

export async function runDemoProcessingWorker(options: {
  concurrency: number;
  pollMs: number;
  leaseSeconds: number;
  retryBaseSeconds: number;
  parserTimeoutMs: number;
  signal: AbortSignal;
}): Promise<void> {
  let lastEnqueueAt = 0;
  const runSlot = async (slot: number) => {
    const workerId = `parse-${process.pid}-${slot}-${randomUUID()}`;
    while (!options.signal.aborted) {
      try {
        if (Date.now() - lastEnqueueAt > options.pollMs) {
          lastEnqueueAt = Date.now();
          await enqueueDownloadedDemos();
        }
        const job = await claimNextDemoParseJob(workerId, options.leaseSeconds);
        if (!job) {
          await new Promise((resolve) => setTimeout(resolve, options.pollMs));
          continue;
        }

        const jobController = new AbortController();
        const heartbeat = setInterval(() => {
          void renewParseLease(job.id, workerId, options.leaseSeconds)
            .then((renewed) => {
              if (!renewed) jobController.abort();
            })
            .catch(() => jobController.abort());
        }, Math.max(1_000, Math.floor(options.leaseSeconds * 1_000 / 3)));
        try {
          await processDemoParseJob(job, {
            workerId,
            leaseSeconds: options.leaseSeconds,
            retryBaseSeconds: options.retryBaseSeconds,
            parserTimeoutMs: options.parserTimeoutMs,
            signal: jobController.signal,
          });
        } finally {
          clearInterval(heartbeat);
        }
      } catch {
        if (!options.signal.aborted) {
          console.error(JSON.stringify({
            stage: "faceit_demo_parser_worker",
            code: "processing_worker_error",
          }));
          await new Promise((resolve) => setTimeout(resolve, options.pollMs));
        }
      }
    }
  };

  await Promise.all(
    Array.from({ length: options.concurrency }, (_, index) =>
      runSlot(index + 1),
    ),
  );
}
