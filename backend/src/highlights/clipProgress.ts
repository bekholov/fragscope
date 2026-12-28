import { pool } from "../db/pool.js";

/** Midnight in Tashkent, when the limits of a day start again. */
export const todayInTashkent =
  "date_trunc('day', NOW() AT TIME ZONE 'Asia/Tashkent') AT TIME ZONE 'Asia/Tashkent'";

export type ClipStep = "queue" | "record" | "design" | "finish";
export type ClipProgress = {
  step: ClipStep;
  // Clips that will be made before this one.
  ahead: number;
  // A guess from recent clips; null once this one takes longer than they did.
  minutesLeft: number | null;
};

export type ClipProgressRow = {
  moment_id: string;
  status: string;
  stage: string;
  usual_seconds: number;
  running_seconds: number;
  waited_seconds: number;
  ahead: number;
  // How long the clip in front has been running, when there is one.
  front_seconds: number | null;
};

// Used until enough clips have been measured.
export const defaultClipSeconds = 240;
// A free recorder takes the next clip within seconds. Waiting longer means it
// is switched off or busy, and then no honest guess can be made.
const idleSeconds = 120;

export function describeClipProgress(row: ClipProgressRow): ClipProgress {
  const minutes = (seconds: number) => Math.max(1, Math.ceil(seconds / 60));
  if (row.status === "queued") {
    if (row.front_seconds === null && row.waited_seconds > idleSeconds) {
      return { step: "queue", ahead: row.ahead, minutesLeft: null };
    }
    const front = Math.min(row.front_seconds ?? 0, row.usual_seconds);
    const pause = Math.max(0, -row.waited_seconds);
    return {
      step: "queue",
      ahead: row.ahead,
      minutesLeft: minutes(row.usual_seconds * (row.ahead + 1) - front + pause),
    };
  }
  const step = row.stage === "capture" ? "record" : row.stage === "encoding" ? "design" : "finish";
  const rest = row.usual_seconds - row.running_seconds;
  // The video is made by now and only has to be saved.
  const left = step === "finish" ? Math.min(rest, 60) : rest;
  return { step, ahead: 0, minutesLeft: left > 0 ? minutes(left) : null };
}

/** Clips of one person that are waiting or being made, by moment. */
export async function listClipProgress(
  userId: string,
  momentId: string | null = null,
): Promise<Map<string, ClipProgress>> {
  const result = await pool.query<ClipProgressRow>(
    `WITH usual AS (
       SELECT COALESCE(
         percentile_cont(0.75) WITHIN GROUP (ORDER BY recent.seconds), $3::float8
       )::float8 AS seconds
       FROM (
         SELECT EXTRACT(EPOCH FROM completed_at - started_at)::float8 AS seconds
         FROM highlight_render_jobs
         WHERE status = 'completed' AND started_at IS NOT NULL
         ORDER BY completed_at DESC LIMIT 20
       ) recent
     ),
     -- The order claimNextRenderJob takes clips in: with plans that count by the
     -- day, everyone's next clip comes after those of people who got fewer.
     line AS (
       SELECT waiting.id, waiting.status, waiting.started_at, waiting.locked_at,
         waiting.next_run_at, waiting.created_at,
         CASE WHEN sale.enabled THEN (
           SELECT COUNT(*) FROM highlight_render_jobs made
           WHERE made.user_id = waiting.user_id AND made.status = 'completed'
             AND made.completed_at >= ${todayInTashkent}
         ) + ROW_NUMBER() OVER (
           PARTITION BY waiting.user_id
           ORDER BY waiting.status = 'processing' DESC, waiting.next_run_at, waiting.created_at, waiting.id
         ) ELSE 0 END AS turn
       FROM highlight_render_jobs waiting
       LEFT JOIN site_switches sale ON sale.name = 'plus' AND sale.enabled
       WHERE waiting.entitlement_reserved AND waiting.status IN ('queued', 'processing')
     )
     SELECT mine.moment_id, mine.status, mine.stage, usual.seconds AS usual_seconds,
       COALESCE(EXTRACT(EPOCH FROM NOW() - COALESCE(mine.started_at, mine.locked_at)), 0)::float8
         AS running_seconds,
       EXTRACT(EPOCH FROM NOW() - mine.next_run_at)::float8 AS waited_seconds,
       front.ahead, front.front_seconds
     FROM highlight_render_jobs mine
     CROSS JOIN usual
     LEFT JOIN line own ON own.id = mine.id
     CROSS JOIN LATERAL (
       SELECT COUNT(*)::int AS ahead,
         (MAX(EXTRACT(EPOCH FROM NOW() - COALESCE(other.started_at, other.locked_at)))
           FILTER (WHERE other.status = 'processing'))::float8 AS front_seconds
       FROM line other
       WHERE mine.status = 'queued' AND other.id <> mine.id
         AND (other.status = 'processing'
           OR (other.status = 'queued'
             AND (other.turn, other.next_run_at, other.created_at, other.id)
               < (COALESCE(own.turn, 0), mine.next_run_at, mine.created_at, mine.id)))
     ) front
     WHERE mine.user_id = $1
       AND mine.status IN ('queued', 'processing')
       AND ($2::uuid IS NULL OR mine.moment_id = $2::uuid)`,
    [userId, momentId, defaultClipSeconds],
  );
  return new Map(result.rows.map((row) => [row.moment_id, describeClipProgress(row)]));
}
