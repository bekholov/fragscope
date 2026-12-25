import { afterEach, describe, expect, it, vi } from "vitest";
import {
  connectFaceit,
  getDashboardStatistics,
  getDemoAcquisitions,
  getDemoAcquisitionStatus,
  getDownloadedDemos,
  getFaceitMatchDetail,
  getFaceitDemoMoments,
  getHighlightLibrary,
  getSubscriptionOverview,
  retryHighlightRender,
  createTelegramLinkCode,
  getTelegramNotificationSettings,
  setTelegramClipNotifications,
  getPlayerMatches,
  getSteamCs2Statistics,
  requestDemoAcquisition,
  syncStatistics,
} from "./api";
import { unlinkProvider } from "../auth/api";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("FRAGSCOPE statistics API", () => {
  it("loads dashboard statistics with the selected period", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request) => {
      expect(String(input)).toContain("/api/player/dashboard?period=30d");
      return new Response(JSON.stringify({
        period: "30d",
        steam: null,
        faceit: null,
        matches: [],
        sync: [],
      }), { status: 200 });
    }));

    const dashboard = await getDashboardStatistics("30d");

    expect(dashboard.period).toBe("30d");
    expect(dashboard.matches).toEqual([]);
  });

  it("loads authenticated recent match history", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request) => {
      expect(String(input)).toContain("/api/player/matches?limit=20");
      return new Response(JSON.stringify({
        matches: [{
          provider_match_id: "match-1",
          map: "de_mirage",
          status: "FINISHED",
          started_at: null,
          finished_at: "2026-12-19T12:00:00.000Z",
          result: "win",
          score: { faction1: 13, faction2: 9 },
          demo_status: "pending",
          kills: 20,
          deaths: 12,
          assists: 4,
        }],
      }), { status: 200 });
    }));

    const matches = await getPlayerMatches();

    expect(matches).toHaveLength(1);
    expect(matches[0].provider_match_id).toBe("match-1");
    expect(matches[0].demo_status).toBe("pending");
  });

  it("requests a demo without returning a private URL or storage identifier", async () => {
    vi.stubGlobal("fetch", vi.fn(async (
      input: string | URL | Request,
      init?: RequestInit,
    ) => {
      expect(String(input)).toContain(
        "/api/player/matches/match-1/demo-acquisition",
      );
      expect(init?.method).toBe("POST");
      expect(init?.credentials).toBe("include");
      return new Response(JSON.stringify({
        match_id: "match-1",
        status: "waiting_for_download",
      }), { status: 202 });
    }));

    await expect(requestDemoAcquisition("match-1")).resolves.toEqual({
      match_id: "match-1",
      status: "waiting_for_download",
    });
  });

  it("loads the current demo status and the authenticated user's downloaded demo list", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("/api/player/demo-acquisitions")) {
        return new Response(JSON.stringify({
          acquisitions: [{
            provider_match_id: "match-1",
            status: "downloaded",
            file_size_bytes: 4096,
            downloaded_at: "2026-12-19T15:00:00.000Z",
            error_code: null,
          }],
        }), { status: 200 });
      }
      if (url.includes("/api/player/demos")) {
        return new Response(JSON.stringify({
          demos: [{
            provider_match_id: "match-1",
            file_size_bytes: 4096,
            downloaded_at: "2026-12-19T15:00:00.000Z",
          }],
        }), { status: 200 });
      }
      return new Response(JSON.stringify({
        match_id: "match-1",
        status: "downloaded",
      }), { status: 200 });
    }));

    await expect(getDemoAcquisitionStatus("match-1")).resolves.toBe("downloaded");
    await expect(getDemoAcquisitions()).resolves.toHaveLength(1);
    await expect(getDownloadedDemos()).resolves.toHaveLength(1);
  });

  it("surfaces authentication and no-demo errors for acquisition requests", async () => {
    vi.stubGlobal("fetch", vi.fn(async () =>
      new Response(JSON.stringify({
        code: "FACEIT_DEMO_UNAVAILABLE",
      }), { status: 409 }),
    ));

    await expect(requestDemoAcquisition("match-1")).rejects.toThrow(
      "FACEIT_DEMO_UNAVAILABLE",
    );
  });

  it("loads detailed statistics for a selected match", async () => {
    vi.stubGlobal("fetch", vi.fn(async (
      input: string | URL | Request,
      init?: RequestInit,
    ) => {
      expect(String(input)).toContain("/api/faceit/match/match-1/faceit-1");
      expect(init?.credentials).toBe("include");
      return new Response(JSON.stringify({
        match: {
          matchId: "match-1",
          faceitId: "faceit-1",
          kills: 20,
          deaths: 12,
          assists: 4,
          headshots: 8,
          headshotPercentage: 40,
          kdRatio: 1.67,
          map: "de_mirage",
          result: "win",
          won: true,
          raw: {},
        },
        source: "faceit",
      }), { status: 200 });
    }));

    const detail = await getFaceitMatchDetail("match-1", "faceit-1");

    expect(detail?.kills).toBe(20);
    expect(detail?.won).toBe(true);
  });

  it("loads authenticated FACEIT demo processing states and detected moments only", async () => {
    vi.stubGlobal("fetch", vi.fn(async (
      input: string | URL | Request,
      init?: RequestInit,
    ) => {
      expect(String(input)).toContain("/api/player/highlights/moments");
      expect(init?.credentials).toBe("include");
      return new Response(JSON.stringify({
        processing: [{
          provider_match_id: "match-1",
          status: "completed",
          stage: "detecting",
          progress: 100,
          error_code: null,
          map_name: "de_mirage",
          round_count: 24,
          parsed_at: "2026-12-19T15:00:00.000Z",
          player: { kills: 21, deaths: 14, damage: 1980, rounds_won: 13 },
        }],
        moments: [{
          provider_match_id: "match-1",
          map_name: "de_mirage",
          moment_type: "double_kill",
          weapon: "AK-47",
          kill_count: 2,
          headshot_count: 1,
          round_number: 4,
          tick: 12345,
          timestamp_ms: 193000,
          detection_status: "detected",
          player_name: "Player",
          score: 88,
          score_factors: { killCount: { value: 0.4, weight: 20, points: 8 } },
          render_status: "blocked",
          render_job_id: "render-1",
          render_error_code: "capture_adapter_not_configured",
        }],
      }), { status: 200 });
    }));

    await expect(getFaceitDemoMoments()).resolves.toEqual({
      aiCaster: false,
      processing: [{
        provider_match_id: "match-1",
        status: "completed",
        stage: "detecting",
        progress: 100,
        error_code: null,
        map_name: "de_mirage",
        round_count: 24,
        parsed_at: "2026-12-19T15:00:00.000Z",
        player: { kills: 21, deaths: 14, damage: 1980, rounds_won: 13 },
      }],
      moments: [{
        provider_match_id: "match-1",
        map_name: "de_mirage",
        moment_type: "double_kill",
        weapon: "AK-47",
        kill_count: 2,
        headshot_count: 1,
        round_number: 4,
        tick: 12345,
        timestamp_ms: 193000,
        detection_status: "detected",
        player_name: "Player",
        score: 88,
        score_factors: { killCount: { value: 0.4, weight: 20, points: 8 } },
        render_status: "blocked",
        render_job_id: "render-1",
        render_error_code: "capture_adapter_not_configured",
      }],
    });
  });

  it("reports authentication failures for detected FACEIT moments", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 401 })));

    await expect(getFaceitDemoMoments()).rejects.toThrow("AUTHENTICATION_REQUIRED");
  });

  it("loads the authenticated subscription and quota overview", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request) => {
      expect(String(input)).toContain("/api/player/subscription");
      return new Response(JSON.stringify({
        billingConfigured: false,
        subscription: null,
        plans: [],
        usage: {
          reserved_highlights: 0,
          completed_highlights: 0,
          stored_video_bytes: 0,
          monthly_highlight_limit: null,
          max_storage_bytes: null,
        },
      }), { status: 200 });
    }));

    await expect(getSubscriptionOverview()).resolves.toMatchObject({
      billingConfigured: false,
      subscription: null,
      plans: [],
    });
  });

  it("loads Telegram linking and notification settings without exposing bot credentials", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request) => {
      expect(String(input)).toContain("/api/player/telegram/notifications");
      return new Response(JSON.stringify({
        linked: true,
        enabled: false,
        botConfigured: true,
        maxVideoBytes: 49_000_000,
      }), { status: 200 });
    }));

    await expect(getTelegramNotificationSettings()).resolves.toEqual({
      linked: true,
      enabled: false,
      botConfigured: true,
      maxVideoBytes: 49_000_000,
    });
  });

  it("requests a one-time Telegram linking code without exposing bot credentials", async () => {
    vi.stubGlobal("fetch", vi.fn(async (
      input: string | URL | Request,
      init?: RequestInit,
    ) => {
      expect(String(input)).toContain("/api/player/telegram/link-code");
      expect(init?.method).toBe("POST");
      expect(init?.credentials).toBe("include");
      expect(init?.headers).not.toHaveProperty("authorization");
      return new Response(JSON.stringify({
        code: "A".repeat(43),
        expiresAt: "2030-01-01T00:10:00.000Z",
        botUrl: `https://t.me/nishoncs2_bot?start=${"A".repeat(43)}`,
      }), { status: 200 });
    }));

    await expect(createTelegramLinkCode()).resolves.toMatchObject({
      code: "A".repeat(43),
      botUrl: expect.stringContaining("t.me/nishoncs2_bot"),
    });
  });

  it("updates Telegram notification preferences with the authenticated request", async () => {
    vi.stubGlobal("fetch", vi.fn(async (
      input: string | URL | Request,
      init?: RequestInit,
    ) => {
      expect(String(input)).toContain("/api/player/telegram/notifications");
      expect(init?.method).toBe("POST");
      expect(init?.credentials).toBe("include");
      expect(init?.body).toBe(JSON.stringify({ enabled: true }));
      return new Response(JSON.stringify({
        linked: true,
        enabled: true,
        botConfigured: true,
        maxVideoBytes: 49_000_000,
      }), { status: 200 });
    }));

    await expect(setTelegramClipNotifications(true)).resolves.toMatchObject({
      linked: true,
      enabled: true,
    });
  });

  it("loads only the authenticated user's validated highlight videos", async () => {
      vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request) => {
        expect(String(input)).toContain("/api/player/highlights/library");
        return new Response(JSON.stringify({
          videos: [{
            video_id: "video-id",
            source_provider: "faceit",
            file_size_bytes: 4096,
            duration_ms: 12000,
            width: 1280,
            height: 720,
            video_codec: "h264",
            audio_codec: "aac",
            created_at: "2026-12-19T15:00:00.000Z",
            provider_match_id: "match-1",
            map_name: "de_mirage",
            moment_type: "ace",
            weapon: "AK-47",
            kill_count: 5,
            headshot_count: 3,
            round_number: 14,
            timestamp_ms: 120000,
            player_name: "Player",
            score: 90,
            stream_url: "/api/player/highlights/videos/video-id",
          }],
        }), { status: 200 });
      }));

      await expect(getHighlightLibrary()).resolves.toMatchObject([
        { video_id: "video-id", source_provider: "faceit", score: 90 },
      ]);
  });

  it("requests a retry for an owned render job without exposing storage metadata", async () => {
    vi.stubGlobal("fetch", vi.fn(async (
      input: string | URL | Request,
      init?: RequestInit,
    ) => {
      expect(String(input)).toContain(
        "/api/player/highlights/render-jobs/render-1/retry",
      );
      expect(init?.method).toBe("POST");
      expect(init?.credentials).toBe("include");
      return new Response(JSON.stringify({ status: "queued" }), { status: 202 });
    }));

    await expect(retryHighlightRender("render-1")).resolves.toBeUndefined();
  });

  it("posts the requested period for a manual sync", async () => {
    vi.stubGlobal("fetch", vi.fn(async (
      input: string | URL | Request,
      init?: RequestInit,
    ) => {
      expect(String(input)).toContain("/api/player/sync");
      expect(init?.method).toBe("POST");
      expect(init?.body).toBe(JSON.stringify({ period: "30d" }));
      return new Response("{}", { status: 200 });
    }));

    await syncStatistics("30d");
  });

  it("reports authentication for protected dashboard requests", async () => {
    vi.stubGlobal("fetch", vi.fn(async () =>
      new Response("{}", { status: 401 }),
    ));

    await expect(getDashboardStatistics()).rejects.toThrow(
      "AUTHENTICATION_REQUIRED",
    );
  });

  it("requests Steam CS2 statistics for the authenticated account", async () => {
    vi.stubGlobal("fetch", vi.fn(async (
      input: string | URL | Request,
      init?: RequestInit,
    ) => {
      expect(String(input)).toContain("/api/player/steam/statistics");
      expect(init?.credentials).toBe("include");
      return new Response(JSON.stringify({
        linked: true,
        cached: false,
        data: {
          source: "steam",
          appId: 730,
          profile: {
            personaName: "CS2 Player",
            avatarUrl: null,
            profileUrl: null,
            communityVisibilityState: 3,
          },
          ownership: {
            status: "owned",
            playtimeForeverMinutes: 0,
            playtimeTwoWeeksMinutes: null,
          },
          playerStats: { status: "available", stats: [] },
          achievements: { status: "available", items: [] },
          fetchedAt: "2026-12-19T15:00:00.000Z",
        },
      }), { status: 200 });
    }));

    const result = await getSteamCs2Statistics();

    expect(result.linked).toBe(true);
    if (result.linked) {
      expect(result.data.ownership).toEqual({
        status: "owned",
        playtimeForeverMinutes: 0,
        playtimeTwoWeeksMinutes: null,
      });
    }
  });

  it("surfaces authentication and API configuration failures for Steam data", async () => {
    vi.stubGlobal("fetch", vi.fn(async () =>
      new Response(JSON.stringify({
        error: "STEAM_API_KEY is not configured",
      }), { status: 503 }),
    ));

    await expect(getSteamCs2Statistics()).rejects.toThrow(
      "STEAM_API_KEY is not configured",
    );
  });

  it("distinguishes an unlinked Steam account from an API error", async () => {
    vi.stubGlobal("fetch", vi.fn(async () =>
      new Response(JSON.stringify({
        linked: false,
        data: null,
        cached: false,
      }), { status: 200 }),
    ));

    await expect(getSteamCs2Statistics()).resolves.toEqual({
      linked: false,
      data: null,
      cached: false,
    });
  });

  it("reports an unauthenticated Steam statistics request", async () => {
    vi.stubGlobal("fetch", vi.fn(async () =>
      new Response("{}", { status: 401 }),
    ));

    await expect(getSteamCs2Statistics()).rejects.toThrow(
      "AUTHENTICATION_REQUIRED",
    );
  });

  it("posts a FACEIT nickname for verified account linking", async () => {
    vi.stubGlobal("fetch", vi.fn(async (
      input: string | URL | Request,
      init?: RequestInit,
    ) => {
      expect(String(input)).toContain("/api/accounts/faceit/connect");
      expect(init?.method).toBe("POST");
      expect(init?.body).toBe(JSON.stringify({ nickname: "TestPlayer" }));
      return new Response(JSON.stringify({
        linked: true,
        linkageStatus: "verified",
        faceitId: "faceit-1",
      }), { status: 200 });
    }));

    const result = await connectFaceit("TestPlayer");

    expect(result.linkageStatus).toBe("verified");
  });

  it("uses the provider unlink endpoint", async () => {
    vi.stubGlobal("fetch", vi.fn(async (
      input: string | URL | Request,
      init?: RequestInit,
    ) => {
      expect(String(input)).toContain("/api/accounts/faceit");
      expect(init?.method).toBe("DELETE");
      return new Response(JSON.stringify({ unlinked: true }), { status: 200 });
    }));

    await unlinkProvider("faceit");
  });
});
