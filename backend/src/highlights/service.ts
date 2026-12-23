import { pool } from "../db/pool.js";

export async function getUserHighlightJobs(userId: string) {
  const result = await pool.query(
    `SELECT id, match_id, source_provider, provider_match_id, status, stage,
            progress, attempts, error_code, created_at, updated_at, completed_at
     FROM highlight_jobs
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT 50`,
    [userId],
  );

  return result.rows;
}
