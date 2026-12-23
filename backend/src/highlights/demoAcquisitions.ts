import { pool } from "../db/pool.js";
import {
  getAllowedDemoUrls,
  hasSecureDemoUrlCandidate,
} from "./demoUrl.js";

export type DemoAcquisitionStatus =
  | "available"
  | "configuration_required"
  | "waiting_for_download"
  | "downloading"
  | "validating"
  | "downloaded"
  | "unavailable"
  | "failed";

export class DemoApiError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
  ) {
    super(code);
    this.name = "DemoApiError";
  }
}

type OwnedMatch = {
  id: string;
  provider_match_id: string;
  demo_urls: unknown;
};

function parseDemoUrls(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return [];
  }
}

async function findOwnedMatch(
  userId: string,
  providerMatchId: string,
): Promise<OwnedMatch> {
  const result = await pool.query<OwnedMatch>(
    `SELECT m.id, m.provider_match_id, m.demo_urls
     FROM provider_accounts pa
     JOIN match_players mp
       ON mp.provider = 'faceit'
      AND mp.provider_player_id = pa.provider_user_id
     JOIN matches m
       ON m.id = mp.match_id
      AND m.provider = 'faceit'
      AND m.provider_match_id = $2
     WHERE pa.user_id = $1
       AND pa.provider = 'faceit'
       AND pa.linkage_status = 'verified'
     LIMIT 1`,
    [userId, providerMatchId],
  );
  if (!result.rowCount) {
    throw new DemoApiError(404, "FACEIT_MATCH_NOT_FOUND");
  }
  return result.rows[0];
}

function requireDemoUrls(
  rawUrls: unknown,
  allowedHosts: ReadonlySet<string>,
): URL[] {
  if (allowedHosts.size === 0) {
    throw new DemoApiError(503, "FACEIT_DEMO_HOSTS_NOT_CONFIGURED");
  }
  const urls = getAllowedDemoUrls(parseDemoUrls(rawUrls), allowedHosts);
  if (urls.length === 0) {
    throw new DemoApiError(409, "FACEIT_DEMO_UNAVAILABLE");
  }
  return urls;
}

export function getPublicDemoStatus(
  status: string | null,
  rawUrls: unknown,
  allowedHosts: ReadonlySet<string>,
): DemoAcquisitionStatus {
  if (
    allowedHosts.size === 0 &&
    status !== "downloaded" &&
    hasSecureDemoUrlCandidate(parseDemoUrls(rawUrls))
  ) {
    return "configuration_required";
  }
  if (status === "expired" || status === "unavailable") {
    return getAllowedDemoUrls(parseDemoUrls(rawUrls), allowedHosts).length > 0
      ? "available"
      : "unavailable";
  }
  if (status !== null) return mapStoredDemoStatus(status);
  return getAllowedDemoUrls(parseDemoUrls(rawUrls), allowedHosts).length > 0
    ? "available"
    : "unavailable";
}

function mapStoredDemoStatus(status: string): DemoAcquisitionStatus {
  switch (status) {
    case "queued":
      return "waiting_for_download";
    case "downloading":
    case "validating":
    case "downloaded":
    case "failed":
      return status;
    case "unavailable":
    case "expired":
    default:
      return "unavailable";
  }
}

export async function requestFaceitDemoAcquisition(
  userId: string,
  providerMatchId: string,
  allowedHosts: ReadonlySet<string>,
  maxAttempts: number,
): Promise<DemoAcquisitionStatus> {
  const match = await findOwnedMatch(userId, providerMatchId);
  requireDemoUrls(match.demo_urls, allowedHosts);

  const inserted = await pool.query<{ status: string }>(
    `INSERT INTO faceit_demo_acquisitions
       (user_id, match_id, provider_match_id, status, max_attempts)
     VALUES ($1, $2, $3, 'queued', $4)
     ON CONFLICT (user_id, match_id) DO UPDATE SET
       status = 'queued',
       attempts = 0,
       max_attempts = EXCLUDED.max_attempts,
       next_run_at = NOW(),
       storage_id = NULL,
       file_size_bytes = NULL,
       sha256 = NULL,
       downloaded_at = NULL,
       expires_at = NULL,
       error_code = NULL,
       updated_at = NOW()
     WHERE faceit_demo_acquisitions.storage_id IS NULL
       AND faceit_demo_acquisitions.status IN ('failed', 'unavailable', 'expired')
     RETURNING status`,
    [userId, match.id, match.provider_match_id, maxAttempts],
  );

  const status = inserted.rowCount
    ? inserted.rows[0].status
    : (
      await pool.query<{ status: string }>(
        `SELECT status
         FROM faceit_demo_acquisitions
         WHERE user_id = $1 AND match_id = $2`,
        [userId, match.id],
      )
    ).rows[0]?.status;

  if (!status) throw new Error("Demo acquisition state was not persisted");
  return getPublicDemoStatus(status, match.demo_urls, allowedHosts);
}

export async function getFaceitDemoAcquisitionStatus(
  userId: string,
  providerMatchId: string,
  allowedHosts: ReadonlySet<string>,
): Promise<DemoAcquisitionStatus> {
  const match = await findOwnedMatch(userId, providerMatchId);
  const result = await pool.query<{ status: string | null }>(
    `SELECT status
     FROM faceit_demo_acquisitions
     WHERE user_id = $1 AND match_id = $2`,
    [userId, match.id],
  );
  return getPublicDemoStatus(
    result.rows[0]?.status ?? null,
    match.demo_urls,
    allowedHosts,
  );
}

export async function listUserDemoAcquisitions(
  userId: string,
  allowedHosts: ReadonlySet<string>,
) {
  const result = await pool.query(
    `SELECT d.provider_match_id, d.status, d.file_size_bytes,
            d.downloaded_at, d.error_code, m.demo_urls
     FROM faceit_demo_acquisitions d
     JOIN matches m ON m.id = d.match_id AND m.provider = 'faceit'
     WHERE d.user_id = $1
     ORDER BY d.created_at DESC
     LIMIT 100`,
    [userId],
  );
  return result.rows.map((row) => ({
    provider_match_id: row.provider_match_id as string,
    status: getPublicDemoStatus(
      row.status as string,
      row.demo_urls,
      allowedHosts,
    ),
    file_size_bytes: row.file_size_bytes === null
      ? null
      : Number(row.file_size_bytes),
    downloaded_at: row.downloaded_at,
    error_code: row.error_code,
  }));
}

export async function listUserDownloadedDemos(userId: string) {
  const result = await pool.query(
    `SELECT provider_match_id, file_size_bytes, downloaded_at
     FROM faceit_demo_acquisitions
     WHERE user_id = $1
       AND status = 'downloaded'
       AND expires_at > NOW()
     ORDER BY downloaded_at DESC
     LIMIT 100`,
    [userId],
  );
  return result.rows.map((row) => ({
    provider_match_id: row.provider_match_id as string,
    file_size_bytes: Number(row.file_size_bytes),
    downloaded_at: row.downloaded_at,
  }));
}
