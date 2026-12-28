import { randomUUID } from "node:crypto";
import { spawn, type ChildProcess } from "node:child_process";
import type { Writable } from "node:stream";
import { lstat, readFile, rm, stat, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pool } from "../db/pool.js";
import { config } from "../config.js";
import {
  clipFilter, clipFps, planClip, writeOverlay, type ClipPlan, type ClipStory,
} from "./clipDesign.js";
import { loadVoices, mixVoices, voiceRate, type Phrase } from "./clipVoices.js";
import type { KillTag } from "./demoEventModel.js";
import { DemoAcquisitionError } from "./errors.js";
import { createVideoStorage } from "./r2VideoStorage.js";
import type { ClipFormat } from "./renderRoutes.js";
import { LocalPrivateDemoStorage } from "./storage.js";
import {
  getDefaultVideoTempRoot,
  LocalPrivateVideoStorage,
  type StoredVideo,
} from "./videoStorage.js";

type RenderJob = {
  id: string;
  highlight_job_id: string;
  moment_id: string;
  parse_id: string;
  user_id: string;
  acquisition_id: string;
  demo_storage_id: string;
  demo_file_size_bytes: string | number;
  demo_sha256: string;
  clip_start_tick: string | number | null;
  clip_end_tick: string | number | null;
  clip_start_ms: string | number | null;
  clip_end_ms: string | number | null;
  tick_rate: number | null;
  player_steam_id: string;
  quota_period_start: string;
  entitlement_reserved: boolean;
  attempts: number;
  max_attempts: number;
  with_voices: boolean;
  video_format: ClipFormat;
  clip_cost: number;
};

export class RenderError extends Error {
  constructor(
    readonly code: string,
    readonly retryable: boolean,
  ) {
    super(code);
  }
}

const demoStorage = new LocalPrivateDemoStorage(
  config.DEMO_STORAGE_DIR || undefined,
);
const videoStorage = createVideoStorage();
// Recording always happens on this computer's disk.
const workspace = new LocalPrivateVideoStorage();

function numberOrNull(value: string | number | null): number | null {
  if (value === null) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

async function recoverExhaustedRenderJobs(): Promise<void> {
  const client = await pool.connect();
  let expired: Array<{
    id: string;
    highlight_job_id: string;
    user_id: string;
    quota_period_start: string;
    entitlement_reserved: boolean;
    clip_cost: number;
  }>;
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `UPDATE highlight_render_jobs
       SET status = 'failed', error_code = 'retry_limit_exceeded',
           locked_at = NULL, lease_expires_at = NULL, locked_by = NULL,
           updated_at = NOW()
       WHERE status = 'processing'
         AND (lease_expires_at IS NULL OR lease_expires_at <= NOW())
         AND attempts >= max_attempts
       RETURNING id, highlight_job_id, user_id, quota_period_start::text,
                 entitlement_reserved, clip_cost`,
    );
    expired = result.rows;
    for (const row of expired) {
      if (row.entitlement_reserved) {
        await client.query(
          `UPDATE user_monthly_usage
           SET reserved_highlights = GREATEST(0, reserved_highlights - $3),
               updated_at = NOW()
           WHERE user_id = $1 AND period_start = $2`,
          [row.user_id, row.quota_period_start, row.clip_cost],
        );
        await client.query(
          `UPDATE highlight_render_jobs SET entitlement_reserved = FALSE
           WHERE id = $1 AND status = 'failed'
             AND error_code = 'retry_limit_exceeded'`,
          [row.id],
        );
      }
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  for (const row of expired) {
    await refreshParentJobState(row.highlight_job_id);
  }
}

// Blocks queued jobs that can no longer run and returns their reserved quota.
async function blockUnrunnableRenderJobs(): Promise<void> {
  const client = await pool.connect();
  let blocked: Array<{
    id: string;
    highlight_job_id: string;
    user_id: string;
    quota_period_start: string;
    entitlement_reserved: boolean;
    clip_cost: number;
  }>;
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `UPDATE highlight_render_jobs render
       SET status = 'blocked',
           error_code = CASE
             WHEN NOT EXISTS (
               SELECT 1 FROM user_subscriptions subscription
               WHERE subscription.user_id = render.user_id
                 AND subscription.status IN ('active', 'trialing')
                 AND subscription.period_start <= NOW()
                 AND (subscription.period_end IS NULL OR subscription.period_end > NOW())
             ) THEN 'subscription_required'
             WHEN NOT EXISTS (
               SELECT 1
               FROM faceit_demo_parses parsed
               JOIN faceit_demo_acquisitions acquisition
                 ON acquisition.id = parsed.acquisition_id
               WHERE parsed.id = render.parse_id
                 AND acquisition.status = 'downloaded'
                 AND acquisition.expires_at > NOW()
             ) THEN 'demo_expired'
             ELSE 'rendering_disabled'
           END,
           entitlement_reserved = FALSE, updated_at = NOW()
       WHERE render.status = 'queued'
         AND render.entitlement_reserved = TRUE
         AND (NOT EXISTS (
               SELECT 1
               FROM faceit_demo_parses parsed
               JOIN faceit_demo_acquisitions acquisition
                 ON acquisition.id = parsed.acquisition_id
               WHERE parsed.id = render.parse_id
                 AND acquisition.status = 'downloaded'
                 AND acquisition.expires_at > NOW()
         ) OR NOT EXISTS (
           SELECT 1
           FROM user_subscriptions subscription
           JOIN subscription_plans plan ON plan.id = subscription.plan_id
           WHERE subscription.user_id = render.user_id
             AND subscription.status IN ('active', 'trialing')
             AND subscription.period_start <= NOW()
             AND (subscription.period_end IS NULL OR subscription.period_end > NOW())
             AND plan.is_active = TRUE
             AND plan.max_concurrent_renders > 0
         ))
       RETURNING render.id, render.highlight_job_id, render.user_id,
                 render.quota_period_start::text, TRUE AS entitlement_reserved,
                 render.clip_cost`,
    );
    blocked = result.rows;
    for (const row of blocked) {
      await client.query(
        `UPDATE user_monthly_usage
         SET reserved_highlights = GREATEST(0, reserved_highlights - $3),
             updated_at = NOW()
         WHERE user_id = $1 AND period_start = $2`,
        [row.user_id, row.quota_period_start, row.clip_cost],
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  for (const row of blocked) await refreshParentJobState(row.highlight_job_id);
}

// A job is claimable only while its demo and account link are still valid. The
// user selection and the job selection must share these rules: otherwise a user
// whose jobs cannot run keeps being selected and blocks everyone behind them.
const claimableRenderJobs = `
       FROM highlight_render_jobs render
       JOIN faceit_demo_moments moment ON moment.id = render.moment_id
       JOIN faceit_demo_parses parsed
         ON parsed.id = render.parse_id
        AND parsed.user_id = render.user_id
       JOIN faceit_demo_acquisitions acquisition
         ON acquisition.id = parsed.acquisition_id
        AND acquisition.user_id = render.user_id
        AND acquisition.status = 'downloaded'
        AND acquisition.expires_at > NOW()
       JOIN highlight_jobs highlight
         ON highlight.id = render.highlight_job_id
        AND highlight.user_id = render.user_id
       JOIN matches match
         ON match.id = highlight.match_id
        AND match.provider = highlight.source_provider
        AND match.provider_match_id = highlight.provider_match_id
       JOIN match_players match_player
         ON match_player.match_id = match.id
        AND match_player.provider = match.provider
       JOIN provider_accounts account
         ON account.user_id = render.user_id
        AND account.provider = match.provider
        AND account.provider_user_id = match_player.provider_player_id
        AND (account.linkage_status = 'verified'
          OR (account.provider = 'steam' AND account.verified_at IS NOT NULL))
       WHERE render.entitlement_reserved = TRUE
         AND render.attempts < render.max_attempts
         AND render.next_run_at <= NOW()
         AND (
           render.status = 'queued'
           OR (
             render.status = 'processing'
             AND (render.lease_expires_at IS NULL OR render.lease_expires_at <= NOW())
           )
         )`;

export async function claimNextRenderJob(
  workerId: string,
  leaseSeconds: number,
): Promise<RenderJob | null> {
  await recoverExhaustedRenderJobs();
  await blockUnrunnableRenderJobs();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const entitlement = await client.query<{
      user_id: string;
    }>(
      `SELECT subscription.user_id
       FROM user_subscriptions subscription
       JOIN subscription_plans plan
         ON plan.id = subscription.plan_id
        AND plan.is_active = TRUE
       JOIN LATERAL (
         SELECT render.next_run_at, render.created_at ${claimableRenderJobs}
           AND render.user_id = subscription.user_id
         ORDER BY render.next_run_at, render.created_at
         LIMIT 1
       ) waiting ON TRUE
       WHERE subscription.status IN ('active', 'trialing')
         AND subscription.period_start <= NOW()
         AND (subscription.period_end IS NULL OR subscription.period_end > NOW())
         AND plan.max_concurrent_renders > (
           SELECT COUNT(*)
           FROM highlight_render_jobs active_render
           WHERE active_render.user_id = subscription.user_id
             AND active_render.status = 'processing'
             AND active_render.lease_expires_at > NOW()
         )
       -- Whoever has waited longest goes first, as the queue shown to people says.
       ORDER BY waiting.next_run_at, waiting.created_at,
         subscription.period_start DESC, subscription.created_at DESC
       FOR UPDATE OF subscription, plan SKIP LOCKED
       LIMIT 1`,
    );
    const userId = entitlement.rows[0]?.user_id;
    if (!userId) {
      await client.query("COMMIT");
      return null;
    }

    const candidate = await client.query<{ id: string }>(
      `SELECT render.id
       ${claimableRenderJobs}
         AND render.user_id = $1
       ORDER BY render.next_run_at, render.created_at
       FOR UPDATE OF render SKIP LOCKED
       LIMIT 1`,
      [userId],
    );
    const renderId = candidate.rows[0]?.id;
    if (!renderId) {
      await client.query("COMMIT");
      return null;
    }
    const result = await client.query<RenderJob>(
      `UPDATE highlight_render_jobs render
       SET status = 'processing', stage = 'capture', progress = 5,
           attempts = render.attempts + 1,
           locked_at = NOW(), started_at = NOW(),
           lease_expires_at = NOW() + ($2::int * INTERVAL '1 second'),
           locked_by = $3, error_code = NULL, updated_at = NOW()
     FROM faceit_demo_parses parsed,
          faceit_demo_acquisitions acquisition,
          faceit_demo_moments moment
     WHERE render.id = $1 AND render.user_id = $4
       AND parsed.id = render.parse_id
       AND acquisition.id = parsed.acquisition_id
       AND moment.id = render.moment_id
     RETURNING render.id, render.highlight_job_id, render.moment_id,
       render.parse_id, render.user_id, acquisition.id AS acquisition_id,
       acquisition.storage_id AS demo_storage_id,
       acquisition.file_size_bytes AS demo_file_size_bytes,
       acquisition.sha256 AS demo_sha256,
       moment.clip_start_tick, moment.clip_end_tick, moment.clip_start_ms,
       moment.clip_end_ms, moment.player_steam_id, parsed.tick_rate,
       render.quota_period_start::text,
       render.entitlement_reserved, render.attempts, render.max_attempts,
       render.with_voices, render.video_format, render.clip_cost`,
      [renderId, leaseSeconds, workerId, userId],
    );
    await client.query("COMMIT");
    return result.rows[0] ?? null;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

// Windows does not end child processes with their parent, which would leave the
// game running after a cancelled capture.
function killProcessTree(child: ChildProcess): void {
  if (process.platform === "win32" && child.pid) {
    spawn("taskkill.exe", ["/PID", String(child.pid), "/T", "/F"], {
      shell: false,
      windowsHide: true,
      stdio: "ignore",
    }).once("error", () => child.kill("SIGKILL"));
    return;
  }
  child.kill("SIGKILL");
}

// Script adapters cannot be spawned directly on Windows.
export function resolveAdapterCommand(adapter: string): [string, string[]] {
  return /\.[cm]?js$/i.test(adapter) ? [process.execPath, [adapter]] : [adapter, []];
}

export function readAdapterErrorCode(
  stderr: string,
  prefix = "capture_",
): string | null {
  try {
    const code: unknown = JSON.parse(stderr.trim().split("\n").at(-1) ?? "").code;
    return typeof code === "string" && /^[a-z_]{1,48}$/.test(code)
      ? `${prefix}${code}`
      : null;
  } catch {
    return null;
  }
}

export async function runProcess(
  command: string,
  args: string[],
  options: {
    timeoutMs: number;
    signal: AbortSignal;
    stdin?: string | ((input: Writable) => Promise<void>);
    maxOutputBytes?: number;
    errorCodePrefix?: string;
  },
): Promise<string> {
  return await new Promise((resolvePromise, reject) => {
    const child = spawn(command, args, {
      shell: false,
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
    });
    const output: Buffer[] = [];
    let outputBytes = 0;
    let stderrBytes = 0;
    let stderr = "";
    let settled = false;
    const maxOutputBytes = options.maxOutputBytes ?? 1_000_000;
    const timeout = setTimeout(() => {
      killProcessTree(child);
      finish(new RenderError("render_process_timeout", true));
    }, options.timeoutMs);
    const abort = () => {
      killProcessTree(child);
      finish(new RenderError("render_worker_shutdown", true));
    };
    const finish = (error?: Error, value?: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      options.signal.removeEventListener("abort", abort);
      if (error) reject(error);
      else resolvePromise(value ?? "");
    };
    options.signal.addEventListener("abort", abort, { once: true });
    child.stdout.on("data", (chunk: Buffer) => {
      outputBytes += chunk.length;
      if (outputBytes > maxOutputBytes) {
        killProcessTree(child);
        finish(new RenderError("render_process_output_too_large", false));
        return;
      }
      output.push(chunk);
    });
    child.stderr.on("data", (chunk: Buffer) => {
      if (stderrBytes < 4096) {
        const remaining = 4096 - stderrBytes;
        const bytes = chunk.subarray(0, remaining);
        stderr += bytes.toString("utf8");
        stderrBytes += bytes.length;
      }
    });
    child.once("error", (error: NodeJS.ErrnoException) => {
      finish(new RenderError(
        error.code === "ENOENT" ? "render_tool_not_found" : "render_process_failed",
        error.code !== "ENOENT",
      ));
    });
    child.once("close", (code) => {
      if (settled) return;
      if (code !== 0) {
        finish(new RenderError(
          (options.errorCodePrefix &&
            readAdapterErrorCode(stderr, options.errorCodePrefix)) ||
            "render_process_failed",
          true,
        ));
        return;
      }
      finish(undefined, Buffer.concat(output).toString("utf8"));
    });
    child.stdin.on("error", () => undefined);
    if (typeof options.stdin === "function") {
      options.stdin(child.stdin).catch((error: Error) => {
        killProcessTree(child);
        finish(error);
      });
    } else {
      child.stdin.end(options.stdin ?? "");
    }
  });
}

type ProbeOutput = {
  format?: { format_name?: string; duration?: string };
  streams?: Array<{
    codec_type?: string;
    codec_name?: string;
    width?: number;
    height?: number;
  }>;
};

async function probeVideo(
  filePath: string,
  expectedDurationMs: number,
  signal: AbortSignal,
): Promise<{
  durationMs: number;
  width: number;
  height: number;
  videoCodec: string;
  audioCodec: string | null;
}> {
  const output = await runProcess(
    config.FFPROBE_PATH,
    [
      "-v", "error",
      "-show_entries", "format=format_name,duration:stream=codec_type,codec_name,width,height",
      "-of", "json",
      filePath,
    ],
    { timeoutMs: 30_000, signal },
  );
  let probe: ProbeOutput;
  try {
    probe = JSON.parse(output) as ProbeOutput;
  } catch {
    throw new RenderError("video_probe_invalid", false);
  }
  const durationSeconds = Number(probe.format?.duration);
  const video = probe.streams?.find((stream) => stream.codec_type === "video");
  const audio = probe.streams?.find((stream) => stream.codec_type === "audio");
  const width = Number(video?.width);
  const height = Number(video?.height);
  if (
    !probe.format?.format_name?.split(",").includes("mp4") ||
    !Number.isFinite(durationSeconds) ||
    durationSeconds <= 0 ||
    durationSeconds * 1000 < Math.max(100, expectedDurationMs - 2_000) ||
    durationSeconds * 1000 > expectedDurationMs + 1_500 ||
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 320 ||
    height < 240 ||
    width > 7680 ||
    height > 4320 ||
    video?.codec_name !== "h264"
  ) {
    throw new RenderError("video_validation_failed", false);
  }
  return {
    durationMs: Math.round(durationSeconds * 1000),
    width,
    height,
    videoCodec: video.codec_name,
    audioCodec: audio?.codec_name ?? null,
  };
}

// Keeps every clip small enough for Telegram. Quality is set by CRF; the bitrate
// ceiling only matters for long clips, which would otherwise not be delivered.
function clipBitrate(
  durationMs: number,
  maxBytes = Math.min(config.TELEGRAM_MAX_VIDEO_BYTES, config.VIDEO_MAX_FILE_SIZE_BYTES),
): { audioKbps: number; videoKbps: number; full: boolean } {
  const audioKbps = 128;
  // One second for the encoder's buffer, two for a recording that runs over.
  const seconds = durationMs / 1000 + 3;
  // 2% is left for the MP4 container.
  const totalKbps = maxBytes * 8 * 0.98 / 1000 / seconds;
  const videoKbps = Math.max(300, Math.min(24_000, Math.floor(totalKbps - audioKbps)));
  // A long clip has too few bits for a clean 1080p picture.
  return { audioKbps, videoKbps, full: videoKbps >= 8_000 };
}

function outputArguments(
  { audioKbps, videoKbps }: { audioKbps: number; videoKbps: number },
  outputPath: string,
): string[] {
  return [
    "-c:v", "libx264",
    "-preset", "medium",
    "-crf", "20",
    "-maxrate", `${videoKbps}k`,
    "-bufsize", `${videoKbps}k`,
    "-c:a", "aac",
    "-b:a", `${audioKbps}k`,
    "-movflags", "+faststart",
    outputPath,
  ];
}

export function encodeArguments(
  inputPath: string,
  outputPath: string,
  durationMs: number,
  maxBytes?: number,
): string[] {
  const bitrate = clipBitrate(durationMs, maxBytes);
  return [
    "-nostdin", "-y",
    "-i", inputPath,
    "-map", "0:v:0",
    "-map", "0:a?",
    ...(bitrate.full ? [] : ["-vf", "scale=-2:'min(720,ih)'"]),
    ...outputArguments(bitrate, outputPath),
  ];
}

/** Cuts the recording and draws our design over it, wide or for a phone. */
export async function composeClip(
  inputPath: string,
  outputPath: string,
  moment: ClipStory,
  recording: { durationMs: number; audioCodec: string | null },
  signal: AbortSignal,
  vertical = false,
  phrases: Phrase[] = [],
): Promise<ClipPlan> {
  const seconds = recording.durationMs / 1000;
  const story = {
    ...moment,
    kills: moment.kills.filter((kill) => kill.at >= 0 && kill.at < seconds),
  };
  const plan = planClip(story, seconds);
  const bitrate = clipBitrate(plan.total * 1000);
  const [long, short] = bitrate.full ? [1920, 1080] : [1280, 720];
  const size = vertical ? { width: short, height: long } : { width: long, height: short };
  const hasAudio = recording.audioCodec !== null;
  const hasVoices = hasAudio && phrases.length > 0;
  const voicePath = `${outputPath}.voices.pcm`;
  if (hasVoices) {
    await writeFile(voicePath, new Uint8Array(mixVoices(plan, phrases).buffer), { mode: 0o600 });
  }
  await runProcess(
    config.FFMPEG_PATH,
    [
      "-nostats", "-loglevel", "error", "-y",
      "-i", inputPath,
      "-f", "rawvideo", "-pix_fmt", "rgba",
      "-s", `${size.width}x${size.height}`, "-r", String(clipFps),
      "-i", "pipe:0",
      ...(hasVoices ? ["-f", "f32le", "-ar", String(voiceRate), "-ac", "1", "-i", voicePath] : []),
      "-filter_complex", clipFilter(plan, size, hasAudio, vertical, hasVoices),
      "-map", "[video]",
      ...(hasAudio ? ["-map", "[audio]"] : []),
      ...outputArguments(bitrate, outputPath),
    ],
    {
      timeoutMs: config.VIDEO_RENDER_TIMEOUT_MS,
      signal,
      stdin: (input) => writeOverlay(input, story, plan, size, vertical),
    },
  );
  return plan;
}

/** Whoever was on the player's side in most rounds; the sides swap halfway. */
export async function listTeammates(momentId: string, steamId: string): Promise<string[]> {
  const result = await pool.query<{ steam_id: string }>(
    `WITH sides AS (
       SELECT event.round_number, side.steam_id, side.team
       FROM faceit_demo_moments moment
       JOIN faceit_demo_kill_events event ON event.parse_id = moment.parse_id
       CROSS JOIN LATERAL (VALUES
         (event.killer_steam_id, event.killer_team),
         (event.victim_steam_id, event.victim_team)
       ) AS side (steam_id, team)
       WHERE moment.id = $1 AND side.steam_id IS NOT NULL AND side.team IS NOT NULL
       GROUP BY event.round_number, side.steam_id, side.team
     )
     SELECT other.steam_id
     FROM sides own
     JOIN sides other ON other.round_number = own.round_number AND other.steam_id <> own.steam_id
     WHERE own.steam_id = $2
     GROUP BY other.steam_id
     HAVING COUNT(*) FILTER (WHERE other.team = own.team)
       > COUNT(*) FILTER (WHERE other.team <> own.team)`,
    [momentId, steamId],
  );
  return result.rows.map((row) => row.steam_id).filter((id) => /^\d{17}$/.test(id));
}

export async function loadClipStory(
  momentId: string,
  userId: string,
  startTick: number,
  tickRate: number,
): Promise<ClipStory> {
  const found = await pool.query<{
    parse_id: string;
    moment_type: string;
    kill_count: number;
    weapon: string | null;
    round_number: number;
    player_steam_id: string;
    evidence: { eventIndices?: number[]; tags?: KillTag[]; killTags?: Record<string, KillTag> };
    map_name: string | null;
    player_name: string | null;
    language: ClipStory["language"];
  }>(
    `SELECT moment.parse_id, moment.moment_type, moment.kill_count, moment.weapon,
            moment.round_number, moment.player_steam_id, moment.evidence,
            parsed.map_name, player.player_name,
            COALESCE((
              SELECT bot_user.language
              FROM provider_accounts account
              JOIN telegram_bot_users bot_user
                ON bot_user.telegram_user_id = account.provider_user_id
              WHERE account.user_id = $2 AND account.provider = 'telegram'
              LIMIT 1
            ), 'uz') AS language
     FROM faceit_demo_moments moment
     JOIN faceit_demo_parses parsed ON parsed.id = moment.parse_id
     LEFT JOIN faceit_demo_players player
       ON player.parse_id = moment.parse_id AND player.steam_id = moment.player_steam_id
     WHERE moment.id = $1`,
    [momentId, userId],
  );
  const moment = found.rows[0];
  if (!moment) throw new RenderError("moment_not_found", false);
  const events = await pool.query<{
    event_index: number;
    tick: string;
    weapon: string | null;
    is_headshot: boolean | null;
    is_death: boolean;
  }>(
    `SELECT event_index, tick, weapon, is_headshot,
            victim_steam_id IS NOT DISTINCT FROM $3 AS is_death
     FROM faceit_demo_kill_events
     WHERE parse_id = $1 AND round_number = $2
       AND (event_index = ANY($4::int[]) OR victim_steam_id = $3)
     ORDER BY tick, event_index`,
    [
      moment.parse_id, moment.round_number, moment.player_steam_id,
      moment.evidence.eventIndices ?? [],
    ],
  );
  const at = (tick: string) => (Number(tick) - startTick) / tickRate;
  const kills = events.rows.filter((event) => !event.is_death);
  const death = events.rows.find((event) => event.is_death);
  // Moments found before each kill's own tag was kept only have the shared list.
  const onlyTag = kills.length === 1 ? moment.evidence.tags?.[0] : undefined;
  return {
    playerName: moment.player_name,
    momentType: moment.moment_type,
    killCount: moment.kill_count,
    weapon: moment.weapon,
    mapName: moment.map_name,
    roundNumber: moment.round_number,
    kills: kills.map((kill) => ({
      at: at(kill.tick),
      weapon: kill.weapon,
      headshot: kill.is_headshot === true,
      tag: moment.evidence.killTags?.[String(kill.event_index)] ?? onlyTag ?? null,
    })),
    deathAt: death ? at(death.tick) : null,
    language: moment.language,
  };
}

async function updateRenderProgress(
  jobId: string,
  workerId: string,
  stage: "capture" | "encoding" | "validating" | "publishing",
  progress: number,
): Promise<void> {
  const result = await pool.query(
    `UPDATE highlight_render_jobs
     SET stage = $3, progress = $4, updated_at = NOW()
     WHERE id = $1 AND locked_by = $2 AND status = 'processing'`,
    [jobId, workerId, stage, progress],
  );
  if (result.rowCount !== 1) {
    throw new RenderError("render_lease_lost", false);
  }
}

export async function refreshParentJobState(highlightJobId: string): Promise<void> {
  const result = await pool.query<{
    total: number;
    completed: number;
    live: number;
    failed: number;
  }>(
    `SELECT COUNT(*)::int AS total,
            COUNT(*) FILTER (WHERE status = 'completed')::int AS completed,
            COUNT(*) FILTER (WHERE status IN ('queued', 'processing'))::int AS live,
            COUNT(*) FILTER (WHERE status IN ('failed', 'blocked', 'cancelled'))::int AS failed
     FROM highlight_render_jobs WHERE highlight_job_id = $1`,
    [highlightJobId],
  );
  const counts = result.rows[0];
  if (!counts) return;
  if (counts.total === 0) {
    // Its only clip was taken out of the queue; the match itself stays ready.
    await pool.query(
      `UPDATE highlight_jobs
       SET status = 'blocked', stage = 'rendering', progress = 0,
           error_code = NULL, completed_at = NULL, updated_at = NOW()
       WHERE id = $1 AND stage = 'rendering' AND status = 'queued'`,
      [highlightJobId],
    );
    return;
  }
  const done = counts.completed === counts.total;
  const blocked = !done && counts.live === 0 && counts.failed > 0;
  const status = done ? "completed" : blocked ? "blocked" : "queued";
  await pool.query(
    `UPDATE highlight_jobs
     SET status = $2::varchar,
         stage = CASE WHEN $2::varchar = 'completed' THEN 'publishing' ELSE 'rendering' END,
         progress = $3,
         error_code = CASE WHEN $2::varchar = 'blocked' THEN 'render_jobs_not_completed' ELSE NULL END,
         completed_at = CASE WHEN $2::varchar = 'completed' THEN NOW() ELSE NULL END,
         updated_at = NOW()
     WHERE id = $1 AND status <> 'cancelled'`,
    [
      highlightJobId,
      status,
      Math.floor(counts.completed / counts.total * 100),
    ],
  );
}

async function publishValidatedVideo(
  job: RenderJob,
  workerId: string,
  stored: StoredVideo,
  thumbnail: StoredVideo,
  vertical: StoredVideo | null,
  metadata: Awaited<ReturnType<typeof probeVideo>>,
): Promise<{ verticalKept: boolean }> {
  let verticalKept = vertical !== null;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const current = await client.query(
      `SELECT 1 FROM highlight_render_jobs
       WHERE id = $1 AND user_id = $2 AND status = 'processing'
         AND locked_by = $3 AND entitlement_reserved = TRUE
       FOR UPDATE`,
      [job.id, job.user_id, workerId],
    );
    if (!current.rowCount) throw new RenderError("render_lease_lost", false);

    const plan = await client.query<{
      max_storage_bytes: string | number;
    }>(
      `SELECT plan.max_storage_bytes
       FROM user_subscriptions subscription
       JOIN subscription_plans plan
         ON plan.id = subscription.plan_id
        AND plan.is_active = TRUE
       WHERE subscription.user_id = $1
         AND subscription.status IN ('active', 'trialing')
         AND subscription.period_start <= NOW()
         AND (subscription.period_end IS NULL OR subscription.period_end > NOW())
       ORDER BY subscription.period_start DESC
       LIMIT 1
       FOR UPDATE OF subscription, plan`,
      [job.user_id],
    );
    if (!plan.rowCount) throw new RenderError("subscription_required", false);
    await client.query(
      `INSERT INTO user_video_storage_usage (user_id)
       VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
      [job.user_id],
    );
    const storageUsage = await client.query<{ stored_video_bytes: string | number }>(
      `SELECT stored_video_bytes
       FROM user_video_storage_usage WHERE user_id = $1 FOR UPDATE`,
      [job.user_id],
    );
    const currentBytes = Number(storageUsage.rows[0]?.stored_video_bytes ?? 0);
    if (
      currentBytes + stored.byteSize + thumbnail.byteSize >
      Number(plan.rows[0].max_storage_bytes)
    ) {
      throw new RenderError("video_storage_limit_reached", false);
    }
    // The clip itself matters more than its second copy.
    if (
      vertical &&
      currentBytes + stored.byteSize + thumbnail.byteSize + vertical.byteSize >
        Number(plan.rows[0].max_storage_bytes)
    ) verticalKept = false;
    const phone = verticalKept ? vertical : null;

    const storedVideo = await client.query<{ id: string }>(
      `INSERT INTO highlight_videos (
        render_job_id, moment_id, user_id, source_provider, storage_id,
        file_size_bytes, sha256, duration_ms, width, height,
        video_codec, audio_codec, capture_adapter_version,
        thumbnail_storage_id, thumbnail_file_size_bytes, thumbnail_sha256,
        vertical_storage_id, vertical_file_size_bytes, vertical_sha256
      ) VALUES ($1, $2, $3,
                (SELECT source_provider FROM highlight_render_jobs WHERE id = $1), $4, $5, $6, $7, $8, $9, $10, $11, $12,
                $13, $14, $15, $16, $17, $18)
      RETURNING id`,
      [
        job.id,
        job.moment_id,
        job.user_id,
        stored.storageId,
        stored.byteSize,
        stored.sha256,
        metadata.durationMs,
        metadata.width,
        metadata.height,
        metadata.videoCodec,
        metadata.audioCodec,
        config.CS2_CAPTURE_ADAPTER_VERSION,
        thumbnail.storageId,
        thumbnail.byteSize,
        thumbnail.sha256,
        phone?.storageId ?? null,
        phone?.byteSize ?? null,
        phone?.sha256 ?? null,
      ],
    );
    await client.query(
      `INSERT INTO telegram_video_deliveries (user_id, video_id)
       SELECT video.user_id, video.id
       FROM highlight_videos video
       JOIN telegram_notification_preferences preference
         ON preference.user_id = video.user_id
        AND preference.clips_enabled = TRUE
       JOIN provider_accounts account
         ON account.user_id = video.user_id
        AND account.provider = 'telegram'
        AND account.verified_at IS NOT NULL
       WHERE video.id = $1
       ON CONFLICT (user_id, video_id) DO NOTHING`,
      [storedVideo.rows[0].id],
    );
    await client.query(
      `UPDATE user_video_storage_usage
       SET stored_video_bytes = stored_video_bytes + $2, updated_at = NOW()
       WHERE user_id = $1`,
      [job.user_id, stored.byteSize + thumbnail.byteSize + (phone?.byteSize ?? 0)],
    );
    await client.query(
      `UPDATE user_monthly_usage
       SET reserved_highlights = GREATEST(0, reserved_highlights - $3),
           completed_highlights = completed_highlights + $4,
           updated_at = NOW()
       WHERE user_id = $1 AND period_start = $2`,
      // Both were paid for, but only one could be kept: the other goes back.
      [
        job.user_id, job.quota_period_start, job.clip_cost,
        verticalKept ? job.clip_cost : 1,
      ],
    );
    await client.query(
      `UPDATE highlight_render_jobs
       SET status = 'completed', stage = 'publishing', progress = 100,
           entitlement_reserved = FALSE, error_code = NULL,
           locked_at = NULL, lease_expires_at = NULL, locked_by = NULL,
           completed_at = NOW(), updated_at = NOW()
       WHERE id = $1 AND locked_by = $2 AND status = 'processing'`,
      [job.id, workerId],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  try {
    await refreshParentJobState(job.highlight_job_id);
  } catch {
    console.error(JSON.stringify({
      stage: "video_render_worker",
      code: "parent_job_status_update_failed",
    }));
  }
  return { verticalKept };
}

// States of the recording computer: someone plays on it, or Steam is not ready.
const computerBusyCodes = new Set([
  "capture_game_already_running",
  "capture_steam_not_running",
  "capture_steam_not_signed_in",
  "capture_steam_check_failed",
]);

export async function recordRenderFailure(
  job: RenderJob,
  workerId: string,
  error: unknown,
  retryBaseSeconds: number,
): Promise<void> {
  const details = error instanceof RenderError
    ? { code: error.code, retryable: error.retryable }
    : error instanceof DemoAcquisitionError
      ? { code: error.code, retryable: error.retryable }
      : { code: "render_failed", retryable: true };
  // That is not the clip's fault, so it waits without using up an attempt.
  const computerBusy = computerBusyCodes.has(details.code);
  const retry = computerBusy || (details.retryable && job.attempts < job.max_attempts);
  const waitSeconds = computerBusy ? 120 : Math.min(
    retryBaseSeconds * 2 ** Math.max(0, job.attempts - 1),
    900,
  );
  const status = retry ? "queued" : details.retryable ? "failed" : "blocked";
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const current = await client.query<{
      entitlement_reserved: boolean;
      quota_period_start: string;
    }>(
      `SELECT entitlement_reserved, quota_period_start::text
       FROM highlight_render_jobs
       WHERE id = $1 AND locked_by = $2 AND status = 'processing'
       FOR UPDATE`,
      [job.id, workerId],
    );
    if (!current.rowCount) {
      await client.query("ROLLBACK");
      return;
    }
    await client.query(
      `UPDATE highlight_render_jobs
       SET status = $2::varchar, error_code = $3,
           attempts = CASE WHEN $5::boolean THEN GREATEST(0, attempts - 1) ELSE attempts END,
           progress = CASE WHEN $2::varchar = 'queued' THEN 0 ELSE progress END,
           next_run_at = CASE
             WHEN $2::varchar = 'queued' THEN NOW() + ($4::int * INTERVAL '1 second')
             ELSE next_run_at
           END,
           entitlement_reserved = CASE WHEN $2::varchar = 'queued' THEN entitlement_reserved ELSE FALSE END,
           locked_at = NULL, lease_expires_at = NULL, locked_by = NULL,
           updated_at = NOW()
       WHERE id = $1`,
      [job.id, status, details.code.slice(0, 64), waitSeconds, computerBusy],
    );
    if (!retry && current.rows[0].entitlement_reserved) {
      await client.query(
        `UPDATE user_monthly_usage
         SET reserved_highlights = GREATEST(0, reserved_highlights - $3),
             updated_at = NOW()
         WHERE user_id = $1 AND period_start = $2`,
        [job.user_id, current.rows[0].quota_period_start, job.clip_cost],
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  await refreshParentJobState(job.highlight_job_id);
}

export async function processRenderJob(
  job: RenderJob,
  options: {
    workerId: string;
    retryBaseSeconds: number;
    signal: AbortSignal;
  },
): Promise<void> {
  let stored: StoredVideo | null = null;
  let thumbnail: StoredVideo | null = null;
  let vertical: StoredVideo | null = null;
  let tempDirectory: string | null = null;
  try {
    if (!config.CS2_CAPTURE_ADAPTER) {
      throw new RenderError("capture_adapter_not_configured", false);
    }
    if (!config.CS2_CAPTURE_ADAPTER_VERSION) {
      throw new RenderError("capture_adapter_version_missing", false);
    }
    const startTick = numberOrNull(job.clip_start_tick);
    const endTick = numberOrNull(job.clip_end_tick);
    const startMs = numberOrNull(job.clip_start_ms);
    const endMs = numberOrNull(job.clip_end_ms);
    if (
      startTick === null ||
      endTick === null ||
      startTick < 0 ||
      endTick <= startTick ||
      startMs === null ||
      endMs === null ||
      endMs <= startMs ||
      job.tick_rate === null ||
      job.tick_rate <= 0
    ) {
      throw new RenderError("clip_boundaries_unavailable", false);
    }

    const demoPath = await demoStorage.verifyStoredDemo(
      job.user_id,
      job.demo_storage_id,
      Number(job.demo_file_size_bytes),
      job.demo_sha256,
    );
    tempDirectory = await workspace.createPrivateTempDirectory(
      config.VIDEO_TEMP_DIR || getDefaultVideoTempRoot(),
    );
    const rawPath = resolve(tempDirectory, "capture.mp4");
    const teammates = job.with_voices
      ? await listTeammates(job.moment_id, job.player_steam_id)
      : [];
    let phrases: Phrase[] = [];
    let voicesRead = false;
    if (teammates.length > 0) {
      try {
        phrases = await loadVoices(
          demoPath, startTick, endTick, job.tick_rate, teammates, tempDirectory,
          (input, output) => runProcess(
            config.FFMPEG_PATH,
            [
              "-nostdin", "-y", "-loglevel", "error", "-i", input,
              "-af", "highpass=f=90", "-ac", "1", "-ar", String(voiceRate), "-f", "f32le", output,
            ],
            { timeoutMs: 60_000, signal: options.signal },
          ),
        );
        voicesRead = true;
      } catch (error) {
        if (options.signal.aborted) throw error;
        // Then the game plays them, as well as it can.
        console.error(JSON.stringify({ stage: "clip_voices", jobId: job.id, code: "voices_unreadable" }));
      }
    }
    const outputPath = resolve(tempDirectory, "highlight.mp4");
    await updateRenderProgress(job.id, options.workerId, "capture", 15);
    const [adapter, adapterArguments] = resolveAdapterCommand(
      config.CS2_CAPTURE_ADAPTER,
    );
    await runProcess(
      adapter,
      adapterArguments,
      {
        timeoutMs: config.VIDEO_RENDER_TIMEOUT_MS,
        signal: options.signal,
        stdin: JSON.stringify({
          protocol: "nishon-cs2-capture-v1",
          demoPath,
          startTick,
          endTick,
          playerSteamId: job.player_steam_id,
          // The game shows who speaks; the voices themselves are added below.
          voiceSteamIds: teammates,
          voiceSound: !voicesRead,
          outputPath: rawPath,
        }),
        maxOutputBytes: 64_000,
        errorCodePrefix: "capture_",
      },
    );
    const rawInfo = await lstat(rawPath);
    if (rawInfo.isSymbolicLink() || !rawInfo.isFile() || rawInfo.size <= 0) {
      throw new RenderError("capture_output_missing", false);
    }

    await updateRenderProgress(job.id, options.workerId, "encoding", 55);
    const recording = await probeVideo(rawPath, endMs - startMs, options.signal);
    const verticalPath = resolve(tempDirectory, "vertical.mp4");
    let designed: ClipStory | null = null;
    let expectedMs = endMs - startMs;
    let thumbnailAt = 1;
    try {
      const story = await loadClipStory(
        job.moment_id, job.user_id, startTick, job.tick_rate,
      );
      const plan = await composeClip(
        rawPath, outputPath, story, recording, options.signal, job.video_format === "vertical", phrases,
      );
      expectedMs = plan.total * 1000;
      designed = story;
      const lastKill = plan.kills.at(-1);
      if (lastKill !== undefined) thumbnailAt = Math.min(plan.play, lastKill + 0.25);
    } catch (error) {
      if (options.signal.aborted) throw error;
      // Someone who asked for a TikTok video must not pay for another one.
      if (job.video_format === "vertical") throw new RenderError("vertical_clip_failed", true);
      // The recording took minutes: a plain clip is better than none.
      console.error(JSON.stringify({
        stage: "clip_design",
        jobId: job.id,
        code: error instanceof RenderError ? error.code : "clip_design_failed",
      }));
      await runProcess(
        config.FFMPEG_PATH,
        encodeArguments(rawPath, outputPath, expectedMs),
        { timeoutMs: config.VIDEO_RENDER_TIMEOUT_MS, signal: options.signal },
      );
    }

    await updateRenderProgress(job.id, options.workerId, "validating", 80);
    const finalInfo = await stat(outputPath);
    if (finalInfo.size <= 0 || finalInfo.size > config.VIDEO_MAX_FILE_SIZE_BYTES) {
      throw new RenderError("video_size_limit_exceeded", false);
    }
    const metadata = await probeVideo(
      outputPath,
      expectedMs,
      options.signal,
    );
    stored = await videoStorage.storeValidatedFile(
      job.user_id,
      outputPath,
      config.VIDEO_MAX_FILE_SIZE_BYTES,
    );
    if (designed && job.video_format === "both") {
      try {
        await composeClip(rawPath, verticalPath, designed, recording, options.signal, true, phrases);
        await probeVideo(verticalPath, expectedMs, options.signal);
        vertical = await videoStorage.storeValidatedFile(
          job.user_id,
          verticalPath,
          config.VIDEO_MAX_FILE_SIZE_BYTES,
        );
      } catch (error) {
        if (options.signal.aborted) throw error;
        // The clip is ready without it.
        console.error(JSON.stringify({
          stage: "vertical_clip",
          jobId: job.id,
          code: error instanceof RenderError ? error.code : "vertical_clip_failed",
        }));
      }
    }
    const thumbnailPath = resolve(tempDirectory, "thumbnail.jpg");
    await runProcess(
      config.FFMPEG_PATH,
      [
        "-nostdin", "-y",
        "-ss", thumbnailAt.toFixed(2),
        "-i", outputPath,
        "-frames:v", "1",
        "-q:v", "2",
        thumbnailPath,
      ],
      { timeoutMs: config.VIDEO_RENDER_TIMEOUT_MS, signal: options.signal },
    );
    const thumbnailBytes = await readFile(thumbnailPath);
    if (
      thumbnailBytes.length < 3 ||
      thumbnailBytes[0] !== 0xff ||
      thumbnailBytes[1] !== 0xd8 ||
      thumbnailBytes[2] !== 0xff
    ) {
      throw new RenderError("thumbnail_validation_failed", false);
    }
    thumbnail = await videoStorage.storeThumbnail(
      job.user_id,
      thumbnailPath,
      10 * 1024 * 1024,
    );
    await updateRenderProgress(job.id, options.workerId, "publishing", 95);
    const { verticalKept } = await publishValidatedVideo(
      job, options.workerId, stored, thumbnail, vertical, metadata,
    );
    stored = null;
    thumbnail = null;
    const unused = verticalKept ? null : vertical;
    vertical = null;
    if (unused) {
      await videoStorage.delete(job.user_id, unused.storageId).catch(() => undefined);
    }
  } catch (error) {
    if (stored) {
      await videoStorage.delete(job.user_id, stored.storageId).catch(() => undefined);
    }
    if (vertical) {
      await videoStorage.delete(job.user_id, vertical.storageId).catch(() => undefined);
    }
    if (thumbnail) {
      await videoStorage.deleteThumbnail(job.user_id, thumbnail.storageId)
        .catch(() => undefined);
    }
    await recordRenderFailure(
      job,
      options.workerId,
      error,
      options.retryBaseSeconds,
    );
  } finally {
    if (tempDirectory) {
      await rm(tempDirectory, { recursive: true, force: true });
    }
  }
}

async function renewRenderLease(
  jobId: string,
  workerId: string,
  leaseSeconds: number,
): Promise<boolean> {
  const result = await pool.query(
    `UPDATE highlight_render_jobs
     SET lease_expires_at = NOW() + ($3::int * INTERVAL '1 second'),
         updated_at = NOW()
     WHERE id = $1 AND locked_by = $2 AND status = 'processing'`,
    [jobId, workerId, leaseSeconds],
  );
  return result.rowCount === 1;
}

export async function runVideoRenderWorker(options: {
  concurrency: number;
  pollMs: number;
  leaseSeconds: number;
  retryBaseSeconds: number;
  signal: AbortSignal;
}): Promise<void> {
  const runSlot = async (slot: number) => {
    const workerId = `render-${process.pid}-${slot}-${randomUUID()}`;
    while (!options.signal.aborted) {
      try {
        const job = await claimNextRenderJob(workerId, options.leaseSeconds);
        if (!job) {
          await new Promise((resolvePromise) => setTimeout(resolvePromise, options.pollMs));
          continue;
        }
        const controller = new AbortController();
        const heartbeat = setInterval(() => {
          void renewRenderLease(job.id, workerId, options.leaseSeconds)
            .then((renewed) => {
              if (!renewed) controller.abort();
            })
            .catch(() => controller.abort());
        }, Math.max(1_000, Math.floor(options.leaseSeconds * 1_000 / 3)));
        try {
          await processRenderJob(job, {
            workerId,
            retryBaseSeconds: options.retryBaseSeconds,
            signal: controller.signal,
          });
        } finally {
          clearInterval(heartbeat);
        }
      } catch {
        if (!options.signal.aborted) {
          console.error(JSON.stringify({
            stage: "video_render_worker",
            code: "render_worker_error",
          }));
          await new Promise((resolvePromise) => setTimeout(resolvePromise, options.pollMs));
        }
      }
    }
  };
  await Promise.all(
    Array.from({ length: options.concurrency }, (_, index) => runSlot(index + 1)),
  );
}
