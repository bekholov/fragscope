import type { Coach, DrillKind } from "../../backend/src/statistics/coachText";
import type { Growth } from "../../backend/src/statistics/growthText";
import type { ClipChoice } from "../components/clipSettings/clipSettingsText";
import type { Saves } from "../../backend/src/statistics/savesText";
import type { AchievementKind } from "../../backend/src/brand/badgeArt";
export type { Saves };

export type PlayerMatch = {
  provider_match_id: string;
  map: string | null;
  status: string | null;
  started_at: string | null;
  finished_at: string | null;
  result: string | null;
  score: unknown;
  demo_status: "available" | "pending";
  demo_acquisition_status: DemoAcquisitionStatus;
  kills?: number | null;
  deaths?: number | null;
  assists?: number | null;
  headshots?: number | null;
  headshot_percentage?: number | null;
  kd_ratio?: number | null;
  won?: boolean | null;
};

export type DemoAcquisitionStatus =
  | "available"
  | "configuration_required"
  | "waiting_for_download"
  | "downloading"
  | "validating"
  | "downloaded"
  | "unavailable"
  | "failed";

export type DemoAcquisition = {
  provider_match_id: string;
  status: DemoAcquisitionStatus;
  file_size_bytes: number | null;
  downloaded_at: string | null;
  error_code: string | null;
};

export type DownloadedDemo = {
  provider_match_id: string;
  file_size_bytes: number;
  downloaded_at: string;
};

export type FaceitDemoMomentType =
  | "single_kill"
  | "double_kill"
  | "triple_kill"
  | "quad_kill"
  | "ace"
  | "awp_multi_kill"
  | "ak47_multi_kill"
  | "headshot_streak"
  | "clutch_1v1"
  | "clutch_1v2"
  | "clutch_1v3"
  | "clutch_1v4"
  | "clutch_1v5"
  | "noscope"
  | "blind_kill"
  | "wallbang"
  | "smoke_kill";

export type ClipProgress = {
  step: "queue" | "record" | "design" | "finish";
  ahead: number;
  // Null once the clip takes longer than recent ones did.
  minutesLeft: number | null;
};

export type FaceitDemoMoment = {
  moment_id: string;
  source_provider: "faceit" | "steam";
  provider_match_id: string;
  match_date: string | null;
  map_name: string | null;
  moment_type: FaceitDemoMomentType;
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
  clip_progress?: ClipProgress | null;
  render_job_id: string | null;
  render_error_code: string | null;
  // Without the demo on disk a new clip cannot be recorded.
  demo_available?: boolean;
  // FACEIT recordings hold what the teammates said, Steam ones do not.
  has_voices?: boolean;
};

/** What one round was for the player. */
export type RoundStep = {
  kills: number;
  died: boolean;
  /** Null when the winner or the player's side is unknown. */
  won: boolean | null;
  side: "ct" | "t" | null;
  /** The player's kills in order. */
  shots?: Array<{ weapon: string | null; headshot: boolean }>;
};

export type FaceitDemoProcessing = {
  source_provider: "faceit" | "steam";
  // The demo was recorded by a FACEIT server.
  is_faceit: boolean;
  provider_match_id: string;
  status: "queued" | "processing" | "completed" | "failed" | "blocked" | "cancelled";
  stage: string;
  progress: number;
  error_code: string | null;
  map_name: string | null;
  round_count: number | null;
  parsed_at: string | null;
  // Null when nothing tells when the match was played.
  played_at?: string | null;
  // When the match was added here.
  found_at?: string | null;
  // Without the demo on disk a new clip cannot be recorded.
  demo_available?: boolean;
  // The user's own totals; null without Steam or for matches parsed long ago.
  player: {
    kills: number;
    deaths: number;
    damage: number | null;
    rounds_won: number | null;
    /** Percent of useful rounds. */
    kast: number | null;
    rating: number | null;
    /** Rounds with a kill, an assist, survival or a trade. */
    useful_rounds?: number | null;
    rounds?: RoundStep[];
  } | null;
};

export type SubscriptionOverview = {
  billingConfigured: false;
  subscription: {
    plan_code: string;
    display_name: string;
    status: string;
    period_start: string;
    period_end: string | null;
  } | null;
  plans: Array<{
    plan_code: string;
    display_name: string;
    monthly_highlight_limit: number;
    /** Null while the plan counts by the month. */
    window_days?: number | null;
    window_clips?: number | null;
    max_storage_bytes: number;
    max_concurrent_renders: number;
  }>;
  usage: {
    reserved_highlights: number;
    completed_highlights: number;
    stored_video_bytes: number;
    monthly_highlight_limit: number | null;
    max_storage_bytes: number | null;
  };
  /** What the person may still make now; a server older than the site has none. */
  clips?: {
    used: number;
    limit: number | null;
    /** Null while the limit is a monthly one. */
    window_days: number | null;
    /** The day the next clip comes, when none is left now. */
    next_day: string | null;
  };
  /** Null while a full storage simply takes no more clips. */
  storage?: {
    grace_until: string | null;
    next_video_id: string | null;
    full: boolean;
  } | null;
};

export type TelegramNotificationSettings = {
  linked: boolean;
  enabled: boolean;
  botConfigured: boolean;
  maxVideoBytes: number;
};

export type TelegramLinkCode = {
  code: string;
  expiresAt: string;
  botUrl: string;
};

export type HighlightVideo = {
  video_id: string;
  moment_id: string;
  source_provider: "faceit" | "steam";
  file_size_bytes: number;
  /** Clips made before the vertical copy existed have none. */
  vertical_file_size_bytes: number | null;
  duration_ms: number;
  width: number;
  height: number;
  video_codec: string;
  audio_codec: string | null;
  created_at: string;
  provider_match_id: string;
  map_name: string | null;
  moment_type: FaceitDemoMomentType;
  weapon: string | null;
  kill_count: number;
  headshot_count: number;
  round_number: number;
  timestamp_ms: number | null;
  player_name: string | null;
  score: number | null;
  stream_url: string;
  thumbnail_url: string | null;
  /** Path of the page anyone may open, null while the clip is private. */
  share_path: string | null;
  /** The owner marked it, so it is never deleted to make room. */
  is_kept?: boolean;
};

export type FaceitMatchDetail = {
  matchId: string;
  faceitId: string;
  kills: number | null;
  deaths: number | null;
  assists: number | null;
  headshots: number | null;
  headshotPercentage: number | null;
  kdRatio: number | null;
  map: string | null;
  result: string | null;
  won: boolean | null;
  raw: unknown;
};

export type SteamCs2UnavailableReason =
  | "private_or_restricted"
  | "rate_limited"
  | "temporarily_unavailable"
  | "not_returned";

type SteamCs2Unavailable = {
  status: "unavailable";
  reason: SteamCs2UnavailableReason;
};

export type SteamCs2Statistics = {
  source: "steam";
  appId: 730;
  profile: {
    personaName: string | null;
    avatarUrl: string | null;
    profileUrl: string | null;
    communityVisibilityState: number | null;
  };
  ownership:
    | {
        status: "owned";
        playtimeForeverMinutes: number | null;
        playtimeTwoWeeksMinutes: number | null;
      }
    | SteamCs2Unavailable;
  playerStats:
    | {
        status: "available";
        stats: Array<{ name: string; value: number | string }>;
      }
    | SteamCs2Unavailable;
  achievements:
    | {
        status: "available";
        items: Array<{
          name: string;
          achieved: boolean;
          unlockTime: number | null;
        }>;
      }
    | SteamCs2Unavailable;
  fetchedAt: string;
};

export type SteamCs2StatisticsResponse =
  | { linked: false; data: null; cached: false }
  | { linked: true; data: SteamCs2Statistics; cached: boolean };

export type DashboardStatistics = {
  period: "7d" | "30d" | "90d" | "all";
  steam: {
    steam_id: string;
    persona_name: string | null;
    avatar_url: string | null;
    profile_url: string | null;
    fetched_at: string;
  } | null;
  faceit: {
    provider_player_id?: string;
    matches: number;
    wins: number;
    losses: number;
    win_rate: number | null;
    kills: number;
    deaths: number;
    assists: number;
    kd_ratio: number | null;
    headshots: number;
    headshot_percentage: number | null;
    elo: number | null;
    level: number | null;
    recent_form: string[];
    calculated_at: string;
  } | null;
  matches: PlayerMatch[];
  sync: Array<{
    provider: string;
    status: string;
    last_synced_at: string | null;
    next_sync_at: string;
    stale_after_seconds: number;
    attempt_count: number;
    last_error: string | null;
  }>;
};

import { resolveApiBaseUrl } from "../apiBaseUrl";

const apiBaseUrl =
  resolveApiBaseUrl(
    (import.meta.env as { VITE_NISHON_API_URL?: string } | undefined)
      ?.VITE_NISHON_API_URL,
    import.meta.env.DEV,
  );

function csrfHeaders(): Record<string, string> {
  if (typeof document === "undefined") return {};
  const csrfCookie = document.cookie
    .split("; ")
    .find((cookie) => cookie.startsWith("nishon_csrf="));
  const csrfToken = csrfCookie?.slice("nishon_csrf=".length);
  return csrfToken ? { "x-nishon-csrf": csrfToken } : {};
}

export async function getDashboardStatistics(
  period: DashboardStatistics["period"] = "30d",
): Promise<DashboardStatistics> {
  const response = await fetch(
    `${apiBaseUrl}/api/player/dashboard?period=${period}`,
    { credentials: "include" },
  );
  if (response.status === 401) {
    throw new Error("AUTHENTICATION_REQUIRED");
  }
  if (!response.ok) {
    throw new Error("STATISTICS_UNAVAILABLE");
  }
  return response.json();
}

export async function getSteamCs2Statistics(): Promise<SteamCs2StatisticsResponse> {
  const response = await fetch(
    `${apiBaseUrl}/api/player/steam/statistics`,
    { credentials: "include" },
  );
  if (response.status === 401) {
    throw new Error("AUTHENTICATION_REQUIRED");
  }
  const body = await response.json().catch(() => null) as
    | (SteamCs2StatisticsResponse & { error?: string; code?: string })
    | { error?: string; code?: string }
    | null;
  if (!response.ok) {
    throw new Error(
      body?.error ?? "STEAM_STATISTICS_UNAVAILABLE",
    );
  }
  if (!body || !("linked" in body)) {
    throw new Error("STEAM_STATISTICS_UNAVAILABLE");
  }
  return body as SteamCs2StatisticsResponse;
}

export async function syncStatistics(
  period: DashboardStatistics["period"] = "30d",
): Promise<void> {
  const response = await fetch(`${apiBaseUrl}/api/player/sync`, {
    method: "POST",
    credentials: "include",
    headers: {
      "content-type": "application/json",
      ...csrfHeaders(),
    },
    body: JSON.stringify({ period }),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as
      | { error?: string }
      | null;
    throw new Error(body?.error ?? "STATISTICS_SYNC_FAILED");
  }
}

export async function getPlayerMatches(
  limit = 20,
): Promise<PlayerMatch[]> {
  const response = await fetch(
    `${apiBaseUrl}/api/player/matches?limit=${limit}`,
    { credentials: "include" },
  );
  if (response.status === 401) {
    throw new Error("AUTHENTICATION_REQUIRED");
  }
  if (!response.ok) {
    throw new Error("MATCH_HISTORY_UNAVAILABLE");
  }
  const body = await response.json() as { matches?: PlayerMatch[] };
  return body.matches ?? [];
}

export async function requestDemoAcquisition(
  matchId: string,
): Promise<{ match_id: string; status: DemoAcquisitionStatus }> {
  const response = await fetch(
    `${apiBaseUrl}/api/player/matches/${encodeURIComponent(matchId)}/demo-acquisition`,
    {
      method: "POST",
      credentials: "include",
      headers: csrfHeaders(),
    },
  );
  const body = await response.json().catch(() => null) as
    | {
        match_id?: string;
        status?: DemoAcquisitionStatus;
        error?: string;
        code?: string;
      }
    | null;
  if (!response.ok) {
    if (response.status === 401) throw new Error("AUTHENTICATION_REQUIRED");
    throw new Error(body?.code ?? "DEMO_ACQUISITION_FAILED");
  }
  if (!body?.match_id || !body.status) {
    throw new Error("DEMO_ACQUISITION_FAILED");
  }
  return {
    match_id: body.match_id,
    status: body.status,
  };
}

export async function getDemoAcquisitionStatus(
  matchId: string,
): Promise<DemoAcquisitionStatus> {
  const response = await fetch(
    `${apiBaseUrl}/api/player/matches/${encodeURIComponent(matchId)}/demo-acquisition`,
    { credentials: "include" },
  );
  if (response.status === 401) throw new Error("AUTHENTICATION_REQUIRED");
  if (!response.ok) throw new Error("DEMO_ACQUISITION_UNAVAILABLE");
  const body = await response.json() as { status?: DemoAcquisitionStatus };
  if (!body.status) throw new Error("DEMO_ACQUISITION_UNAVAILABLE");
  return body.status;
}

export async function getDemoAcquisitions(): Promise<DemoAcquisition[]> {
  const response = await fetch(`${apiBaseUrl}/api/player/demo-acquisitions`, {
    credentials: "include",
  });
  if (response.status === 401) throw new Error("AUTHENTICATION_REQUIRED");
  if (!response.ok) throw new Error("DEMO_ACQUISITION_UNAVAILABLE");
  const body = await response.json() as {
    acquisitions?: DemoAcquisition[];
  };
  return body.acquisitions ?? [];
}

export async function getDownloadedDemos(): Promise<DownloadedDemo[]> {
  const response = await fetch(`${apiBaseUrl}/api/player/demos`, {
    credentials: "include",
  });
  if (response.status === 401) throw new Error("AUTHENTICATION_REQUIRED");
  if (!response.ok) throw new Error("DEMO_LIST_UNAVAILABLE");
  const body = await response.json() as { demos?: DownloadedDemo[] };
  return body.demos ?? [];
}

export async function getFaceitDemoMoments(): Promise<{
  processing: FaceitDemoProcessing[];
  moments: FaceitDemoMoment[];
  aiCaster: boolean;
}> {
  const response = await fetch(
    `${apiBaseUrl}/api/player/highlights/moments`,
    { credentials: "include" },
  );
  if (response.status === 401) throw new Error("AUTHENTICATION_REQUIRED");
  if (!response.ok) throw new Error("DEMO_MOMENTS_UNAVAILABLE");
  const body = await response.json() as {
    processing?: FaceitDemoProcessing[];
    moments?: FaceitDemoMoment[];
    ai_caster?: boolean;
  };
  return {
    processing: body.processing ?? [],
    moments: body.moments ?? [],
    aiCaster: body.ai_caster === true,
  };
}

export type DemoUpload = {
  id: string;
  status: "uploading" | "queued" | "processing" | "completed" | "failed";
  error_code: string | null;
  part_bytes: number;
  /** Null for a demo that comes by a link. */
  part_count: number | null;
  percent: number | null;
};

// The mini app has no session: Telegram's signed words take its place.
let telegramData: string | null = null;
export function sendDemosThroughTelegram(initData: string): void {
  telegramData = initData;
}

/** Throws an error named after the server's code. */
async function demoUploadRequest(
  path: string,
  init: RequestInit = {},
): Promise<{ upload?: DemoUpload | null }> {
  const response = await fetch(
    `${apiBaseUrl}/api/${telegramData === null ? "player" : "app"}/demo-uploads${path}`,
    {
      ...init,
      ...(telegramData === null ? { credentials: "include" as const } : {}),
      headers: {
        ...(telegramData === null ? csrfHeaders() : { authorization: `tma ${telegramData}` }),
        ...init.headers,
      },
    },
  );
  const body = await response.json().catch(() => null) as
    | { upload?: DemoUpload | null; code?: string }
    | null;
  if (response.ok && body) return body;
  throw new DemoUploadRequestError(body?.code ?? "upload_failed", response.status);
}

class DemoUploadRequestError extends Error {
  readonly status: number;

  constructor(code: string, status: number) {
    super(code);
    this.status = status;
  }
}

export async function getLatestDemoUpload(): Promise<DemoUpload | null> {
  return (await demoUploadRequest("/latest")).upload ?? null;
}

export async function startDemoUpload(size: number): Promise<DemoUpload> {
  const { upload } = await demoUploadRequest("", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ size }),
  });
  if (!upload) throw new Error("upload_failed");
  return upload;
}

export async function startDemoLink(url: string): Promise<void> {
  await demoUploadRequest("/link", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ url }),
  });
}

export async function finishDemoUpload(uploadId: string): Promise<void> {
  await demoUploadRequest(`/${uploadId}/complete`, { method: "POST" });
}

export async function cancelDemoUpload(uploadId: string): Promise<void> {
  await demoUploadRequest(`/${uploadId}`, { method: "DELETE" });
}

/** Sends one part, trying again after a lost connection or a busy server. */
export async function sendDemoPart(
  uploadId: string,
  part: number,
  bytes: Blob,
  signal: AbortSignal,
  retryMs = 1_000,
): Promise<void> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      await demoUploadRequest(`/${uploadId}/parts/${part}`, {
        method: "POST",
        headers: { "content-type": "application/octet-stream" },
        body: bytes,
        signal,
      });
      return;
    } catch (error) {
      const refused = error instanceof DemoUploadRequestError &&
        error.status < 500 && error.status !== 429;
      if (signal.aborted || refused || attempt === 6) throw error;
      await new Promise((resolve) => setTimeout(resolve, retryMs * 2 ** attempt));
      signal.throwIfAborted();
    }
  }
}

export type MomentCommentary = {
  title: string;
  commentary: string;
  tip: string;
};

export async function requestMomentCommentary(
  momentId: string,
  language: "uz" | "ru" | "en",
): Promise<MomentCommentary> {
  const response = await fetch(
    `${apiBaseUrl}/api/player/highlights/moments/${encodeURIComponent(momentId)}/commentary`,
    {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json", ...csrfHeaders() },
      body: JSON.stringify({ language }),
    },
  );
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { code?: string } | null;
    throw new Error(body?.code ?? "COMMENTARY_UNAVAILABLE");
  }
  return await response.json() as MomentCommentary;
}

export function createHighlightClip(momentId: string, choice: ClipChoice) {
  return requestClip(`moments/${encodeURIComponent(momentId)}`, choice);
}

/** A clip of every kill the player made in the round. */
export function createRoundClip(matchId: string, round: number, choice: ClipChoice) {
  return requestClip(`matches/${encodeURIComponent(matchId)}/rounds/${round}`, choice);
}

async function requestClip(
  path: string,
  choice: ClipChoice,
): Promise<{ render_job_id: string; status: "queued" }> {
  const response = await fetch(
    `${apiBaseUrl}/api/player/highlights/${path}/create`,
    {
      method: "POST",
      credentials: "include",
      headers: { ...csrfHeaders(), "content-type": "application/json" },
      body: JSON.stringify(choice),
    },
  );
  const body = await response.json().catch(() => null) as
    | { render_job_id?: string; status?: "queued"; code?: string }
    | null;
  if (!response.ok) {
    throw new Error(body?.code ?? "CLIP_CREATE_FAILED");
  }
  if (!body?.render_job_id || body.status !== "queued") {
    throw new Error("CLIP_CREATE_FAILED");
  }
  return { render_job_id: body.render_job_id, status: body.status };
}

export async function getSubscriptionOverview(): Promise<SubscriptionOverview> {
  const response = await fetch(`${apiBaseUrl}/api/player/subscription`, {
    credentials: "include",
  });
  if (response.status === 401) throw new Error("AUTHENTICATION_REQUIRED");
  if (!response.ok) throw new Error("SUBSCRIPTION_OVERVIEW_UNAVAILABLE");
  return await response.json() as SubscriptionOverview;
}

export type Achievements = {
  matches: number;
  /** Opponents in the hardest clutch won. */
  bestClutch: number;
  counts: Record<AchievementKind, number>;
};

export type Invite = {
  url: string;
  /** Friends who signed up with the link. */
  joined: number;
  /** Those who already brought clips. */
  rewarded: number;
};

export type FriendMetric =
  | "rating" | "adr" | "kd" | "kast" | "headshots" | "openings" | "clutches"
  | "killsRound" | "winRate" | "mvps";

/** One of the two, over all matches of the source. */
export type FriendPlayer = {
  name: string | null;
  matches: number;
  level: number;
  score: number;
};

export type Friend = {
  steamId: string;
  name: string | null;
  avatarUrl: string | null;
  /** Matches Nishon analysed, or the whole history Steam shows to everyone. */
  source: "matches" | "steam";
  matches: number;
  wins: number;
  comparison: {
    you: FriendPlayer;
    friend: FriendPlayer;
    rows: Array<{
      metric: FriendMetric;
      you: number | null;
      friend: number | null;
      winner: "you" | "friend" | null;
    }>;
  };
};

export type FriendList = {
  friends: Friend[];
  note: "private_list" | "private_stats" | "unavailable" | null;
};

async function readOwn(path: string): Promise<Response> {
  const response = await fetch(`${apiBaseUrl}${path}`, { credentials: "include" });
  if (!response.ok) throw new Error("STATISTICS_UNAVAILABLE");
  return response;
}

/** Undefined only reads; a drill or null also changes what the player is on. */
export async function readCoach(kind?: DrillKind | null): Promise<Coach> {
  if (kind === undefined) return await (await readOwn("/api/player/coach")).json() as Coach;
  const response = await fetch(`${apiBaseUrl}/api/player/coach`, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json", ...csrfHeaders() },
    body: JSON.stringify({ kind }),
  });
  if (!response.ok) throw new Error("STATISTICS_UNAVAILABLE");
  return await response.json() as Coach;
}

export const getAchievements = async () =>
  await (await readOwn("/api/player/achievements")).json() as Achievements;

export const getGrowth = async () =>
  await (await readOwn("/api/player/growth")).json() as Growth;

export const getSaves = async () =>
  await (await readOwn("/api/player/saves")).json() as Saves;

export const getInvite = async () =>
  await (await readOwn("/api/player/invite")).json() as Invite;

export const getFriends = async () =>
  await (await readOwn("/api/player/friends")).json() as FriendList;

export const getFriendsPicture = async (steamId: string, language: string) =>
  (await readOwn(
    `/api/player/friends/${encodeURIComponent(steamId)}/picture?language=${language}`,
  )).blob();

export async function getHighlightLibrary(): Promise<HighlightVideo[]> {
  const response = await fetch(`${apiBaseUrl}/api/player/highlights/library`, {
    credentials: "include",
  });
  if (response.status === 401) throw new Error("AUTHENTICATION_REQUIRED");
  if (!response.ok) throw new Error("HIGHLIGHT_LIBRARY_UNAVAILABLE");
  const body = await response.json() as { videos?: HighlightVideo[] };
  const baseUrl = apiBaseUrl.replace(/\/$/, "");
  return (body.videos ?? []).map((video) => ({
    ...video,
    stream_url: `${baseUrl}${video.stream_url}`,
    thumbnail_url: video.thumbnail_url ? `${baseUrl}${video.thumbnail_url}` : null,
  }));
}

export async function retryHighlightRender(
  renderJobId: string,
): Promise<void> {
  const response = await fetch(
    `${apiBaseUrl}/api/player/highlights/render-jobs/${encodeURIComponent(renderJobId)}/retry`,
    {
      method: "POST",
      credentials: "include",
      headers: csrfHeaders(),
    },
  );
  if (response.status === 401) throw new Error("AUTHENTICATION_REQUIRED");
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { code?: string } | null;
    throw new Error(body?.code ?? "VIDEO_RETRY_FAILED");
  }
}

export async function deleteHighlightVideo(videoId: string): Promise<void> {
  const response = await fetch(
    `${apiBaseUrl}/api/player/highlights/videos/${encodeURIComponent(videoId)}`,
    {
      method: "DELETE",
      credentials: "include",
      headers: csrfHeaders(),
    },
  );
  // A clip already deleted elsewhere is gone just the same.
  if (!response.ok && response.status !== 404) throw new Error("VIDEO_DELETE_FAILED");
}

/** Marks the clip so that it stays when old ones are deleted, or takes the mark off. */
export async function setHighlightVideoKept(videoId: string, keep: boolean): Promise<void> {
  const response = await fetch(
    `${apiBaseUrl}/api/player/highlights/videos/${encodeURIComponent(videoId)}/keep`,
    {
      method: keep ? "POST" : "DELETE",
      credentials: "include",
      headers: csrfHeaders(),
    },
  );
  if (!response.ok) throw new Error("VIDEO_KEEP_FAILED");
}

/** Opens or closes the clip's public page and returns its path. */
export async function setHighlightVideoShared(
  videoId: string,
  open: boolean,
): Promise<string | null> {
  const response = await fetch(
    `${apiBaseUrl}/api/player/highlights/videos/${encodeURIComponent(videoId)}/share`,
    {
      method: open ? "POST" : "DELETE",
      credentials: "include",
      headers: csrfHeaders(),
    },
  );
  if (!response.ok) throw new Error("VIDEO_SHARE_FAILED");
  return (await response.json() as { share_path: string | null }).share_path;
}

export async function getTelegramNotificationSettings(): Promise<TelegramNotificationSettings> {
  const response = await fetch(
    `${apiBaseUrl}/api/player/telegram/notifications`,
    { credentials: "include" },
  );
  if (!response.ok) {
    throw new Error("TELEGRAM_NOTIFICATION_SETTINGS_UNAVAILABLE");
  }
  return response.json();
}

export async function createTelegramLinkCode(): Promise<TelegramLinkCode> {
  const response = await fetch(
    `${apiBaseUrl}/api/player/telegram/link-code`,
    {
      method: "POST",
      credentials: "include",
      headers: csrfHeaders(),
    },
  );
  if (!response.ok) {
    const body = await response.json().catch(() => null) as
      | { code?: string }
      | null;
    throw new Error(body?.code ?? "TELEGRAM_LINK_CODE_FAILED");
  }
  return response.json();
}

export async function setTelegramClipNotifications(
  enabled: boolean,
): Promise<TelegramNotificationSettings> {
  const response = await fetch(
    `${apiBaseUrl}/api/player/telegram/notifications`,
    {
      method: "POST",
      credentials: "include",
      headers: {
        "content-type": "application/json",
        ...csrfHeaders(),
      },
      body: JSON.stringify({ enabled }),
    },
  );
  if (!response.ok) {
    const body = await response.json().catch(() => null) as
      | { error?: string; code?: string }
      | null;
    throw new Error(body?.code ?? body?.error ?? "TELEGRAM_NOTIFICATION_UPDATE_FAILED");
  }
  return response.json();
}

export async function getFaceitMatchDetail(
  matchId: string,
  faceitId: string,
): Promise<FaceitMatchDetail | null> {
  const response = await fetch(
    `${apiBaseUrl}/api/faceit/match/${encodeURIComponent(matchId)}/${encodeURIComponent(faceitId)}`,
    { credentials: "include" },
  );
  if (!response.ok) {
    throw new Error("MATCH_DETAIL_UNAVAILABLE");
  }
  const body = await response.json() as {
    match?: FaceitMatchDetail | null;
  };
  return body.match ?? null;
}

export async function lookupFaceitProfile(nickname: string) {
  const response = await fetch(
    `${apiBaseUrl}/api/faceit/profile/${encodeURIComponent(nickname)}`,
  );
  if (!response.ok) {
    throw new Error("FACEIT_PROFILE_LOOKUP_FAILED");
  }
  return response.json();
}

export async function connectFaceit(nickname: string): Promise<{
  linked: boolean;
  linkageStatus: "verified";
  faceitId: string;
}> {
  const response = await fetch(`${apiBaseUrl}/api/accounts/faceit/connect`, {
    method: "POST",
    credentials: "include",
    headers: {
      "content-type": "application/json",
      ...csrfHeaders(),
    },
    body: JSON.stringify({ nickname }),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as
      | { error?: string }
      | null;
    throw new Error(body?.error ?? "FACEIT_LINK_FAILED");
  }
  return response.json();
}
