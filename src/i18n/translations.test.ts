import { describe, expect, it } from "vitest";
import { translations } from "./index";

const demoKeys = [
  "demoAvailable",
  "demoWaitingDownload",
  "demoDownloading",
  "demoValidating",
  "demoDownloaded",
  "demoUnavailable",
  "demoFailed",
  "requestDemoDownload",
  "retryDemoDownload",
  "requestingDemoDownload",
  "demoRequestError",
  "demoStatusError",
  "demoHostNotConfigured",
] as const;

const momentKeys = [
  "detectedMomentsTitle",
  "detectedMomentsSubtitle",
  "detectedMomentsLoading",
  "detectedMomentsError",
  "detectedMomentsEmpty",
  "detectedMomentsUnauthenticated",
  "detectedMomentsUnlinked",
  "detectedMomentSource",
  "detectedMomentMap",
  "detectedMomentRound",
  "detectedMomentKills",
  "detectedMomentHeadshots",
  "detectedMomentPlayer",
  "detectedMomentWeapon",
  "detectedMomentTimestamp",
  "detectedMomentStatus",
  "momentWaiting",
  "momentProcessing",
  "momentCompleted",
  "momentFailed",
  "momentBlocked",
  "momentCancelled",
  "momentDoubleKill",
  "momentTripleKill",
  "momentQuadKill",
  "momentAce",
  "momentAwpMultiKill",
  "momentAk47MultiKill",
  "momentHeadshotStreak",
  "momentClutch1v1",
  "momentClutch1v2",
  "momentClutch1v3",
  "momentClutch1v4",
  "momentClutch1v5",
  "momentsAreNotVideos",
  "highlightScore",
  "renderNotQueued",
  "renderQueued",
  "renderProcessing",
  "renderCompleted",
  "renderFailed",
  "renderBlocked",
  "renderCancelled",
  "subscriptionTitle",
  "subscriptionLoading",
  "subscriptionError",
  "subscriptionRequired",
  "subscriptionBillingUnavailable",
  "subscriptionUsage",
  "subscriptionStorage",
  "telegramNotificationsTitle",
  "telegramNotificationsDescription",
  "telegramNotificationsLinked",
  "telegramNotificationsNotLinked",
  "telegramNotificationsLinkHint",
  "telegramNotificationsEnable",
  "telegramNotificationsDisable",
  "telegramNotificationsSaving",
  "telegramNotificationsBotUnavailable",
  "telegramNotificationsLimit",
  "telegramNotificationsLoadError",
  "telegramNotificationsUpdateError",
  "clipsFilterAll",
  "clipsFilterBest",
  "clipsFilterClutches",
  "clipsFilterAces",
  "clipsEventFilter",
  "clipsSourceFilter",
  "clipsMatchFilter",
  "clipsDateFilter",
  "clipsSortFilter",
  "clipsFilterAny",
  "clipsSourceFaceit",
  "clipsSourceSteam",
  "clipsDate7d",
  "clipsDate30d",
  "clipsSortScore",
  "clipsSortRecent",
  "highlightLibraryTitle",
  "highlightLibrarySubtitle",
  "highlightLibraryLoading",
  "highlightLibraryError",
  "highlightLibraryEmpty",
  "downloadVideo",
  "videoDuration",
  "retryVideo",
  "retryingVideo",
  "retryVideoError",
] as const;

describe("demo acquisition translations", () => {
  it("provides every demo state and action in Uzbek, Russian and English", () => {
    for (const language of Object.keys(translations) as Array<keyof typeof translations>) {
      for (const key of demoKeys) {
        expect(translations[language][key]).toBeTruthy();
      }
    }
  });

  it("provides FACEIT demo moment labels and states in all supported languages", () => {
    for (const language of Object.keys(translations) as Array<keyof typeof translations>) {
      for (const key of momentKeys) {
        expect(translations[language][key]).toBeTruthy();
      }
    }
  });
});

describe("Steam account translations", () => {
  it("provides unlink state, confirmation, and errors in every language", () => {
    const keys = [
      "steamAccountLinked",
      "steamAccountNotLinked",
      "steamAccountLoadError",
      "steamUnlinkButton",
      "steamUnlinkConfirm",
      "steamUnlinkSuccess",
      "steamUnlinkError",
      "updatingAccount",
    ] as const;
    for (const language of Object.keys(translations) as Array<keyof typeof translations>) {
      for (const key of keys) {
        expect(translations[language][key]).toBeTruthy();
      }
    }
  });

  it("provides Steam Match History credential states and actions in every language", () => {
    const keys = [
      "steamMatchHistoryTitle",
      "steamMatchHistoryDescription",
      "steamMatchHistoryAuthCodeLabel",
      "steamMatchHistoryTokenLabel",
      "steamMatchHistoryShow",
      "steamMatchHistoryHide",
      "steamMatchHistoryConnect",
      "steamMatchHistoryUpdate",
      "steamMatchHistoryDisconnect",
      "steamMatchHistorySaving",
      "steamMatchHistoryLoading",
      "steamMatchHistoryStored",
      "steamMatchHistoryNotConnected",
      "steamMatchHistorySaveSuccess",
      "steamMatchHistorySaveError",
      "steamMatchHistoryRevokeError",
      "steamMatchHistoryInvalidCredentials",
      "steamMatchHistoryStatusError",
      "steamMatchHistoryRetry",
      "steamMatchHistoryLinkSteamFirst",
      "steamMatchHistoryDisconnectConfirm",
      "steamMatchHistoryLastSynced",
  "steamMatchHistoryNotSynced",
  "steamMatchHistoryRejected",
  "steamMatchHistorySyncFailed",
      "steamMatchHistoryEncryptionUnavailable",
    ] as const;
    for (const language of Object.keys(translations) as Array<keyof typeof translations>) {
      for (const key of keys) {
        expect(translations[language][key]).toBeTruthy();
      }
    }
  });
});

describe("dashboard and matches translations", () => {
  it("provides redesigned navigation and data-state copy in every language", () => {
    const keys = [
      "navigationSection",
      "apiStatusChecking",
      "apiStatusOnline",
      "apiStatusUnavailable",
      "dashboardOverview",
      "dashboardSync",
      "dashboardSyncing",
      "dashboardPeriod",
      "accountConnected",
      "accountNotConnected",
      "manageConnections",
      "recentMatchesSection",
      "recentMatchesEmpty",
      "bestMomentsSection",
      "bestMomentsSubtitle",
      "bestMomentsLoading",
      "bestMomentsError",
      "bestMomentsEmpty",
      "matchKdTrend",
      "matchKdTrendEmpty",
      "leagueStatusUnavailable",
      "matchesSubtitle",
      "matchesFilterAll",
      "matchesFilterPremier",
      "matchesFilterCompetitive",
      "matchesFilterFaceit",
      "matchesSearchPlaceholder",
      "matchesTracked",
      "matchesWins",
      "matchesWinRate",
      "matchesAverageKd",
      "matchesHighlights",
      "matchesRating",
      "matchesRatingUnavailable",
      "matchesDetails",
      "matchesDetailsLoading",
      "matchesDetailsError",
      "matchesEmptyTitle",
      "matchesEmptyDescription",
      "matchesSourceUnavailableTitle",
      "matchesSourceUnavailableDescription",
      "mapArtworkKicker",
      "headshotPercentage",
      "matchKills",
      "matchDeaths",
      "matchAssists",
      "matchScore",
      "close",
    ] as const;

    for (const language of Object.keys(translations) as Array<keyof typeof translations>) {
      for (const key of keys) {
        expect(translations[language][key]).toBeTruthy();
      }
    }
  });
});
