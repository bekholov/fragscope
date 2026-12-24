import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { translations } from "../../i18n";
import SteamLoginPanel from "./SteamLoginPanel";
import { resolveSteamLoginState } from "./steamLoginActions";
import type { AuthSessionResponse } from "../../auth/api";

describe("SteamLoginPanel", () => {
  it("offers one Steam login that also explains the QR option", () => {
    for (const language of ["UZ", "RU", "EN"] as const) {
      const markup = renderToStaticMarkup(
        <SteamLoginPanel
          t={translations[language]}
          authStatus="disconnected"
          authSession={{ authenticated: false }}
          onConnectSteam={() => undefined}
        />,
      );

      // Both former buttons opened the same official page.
      expect(markup.match(/<button/g)).toHaveLength(1);
      expect(markup).toContain(translations[language].steamLoginSecondary);
      expect(markup).toContain("QR");
      expect(markup).not.toContain("data:image");
    }
  });

  it("hides login options and shows the actual linked Steam identity when connected", () => {
    const session: AuthSessionResponse = {
      authenticated: true,
      user: {
        id: "user-1",
        accounts: [{
          provider: "steam",
          provider_user_id: "76561198000000000",
          display_name: "Test Player",
          avatar_url: null,
          verified_at: "2026-12-20T00:00:00Z",
          linkage_status: "verified",
        }],
      },
    };
    const markup = renderToStaticMarkup(
      <SteamLoginPanel
        t={translations.UZ}
        authStatus="authenticated"
        authSession={session}
        onConnectSteam={() => undefined}
      />,
    );

    expect(markup).toContain(translations.UZ.steamLoginSuccess);
    expect(markup).toContain("Test Player");
    expect(markup).toContain("76561198000000000");
    expect(markup).not.toContain("<button");
  });

  it("does not render while loading or falsely connect on errors", () => {
    const disconnected: AuthSessionResponse = { authenticated: false };
    expect(renderToStaticMarkup(
      <SteamLoginPanel
        t={translations.UZ}
        authStatus="connecting"
        authSession={disconnected}
        onConnectSteam={() => undefined}
      />,
    )).toBe("");

    const errorMarkup = renderToStaticMarkup(
      <SteamLoginPanel
        t={translations.UZ}
        authStatus="error"
        authSession={disconnected}
        onConnectSteam={() => undefined}
      />,
    );
    expect(errorMarkup).toBe("");
  });

  it("restores connected state from a refreshed session and removes it if Steam is unlinked", () => {
    const connectedSession: AuthSessionResponse = {
      authenticated: true,
      user: {
        id: "user-1",
        accounts: [{
          provider: "steam",
          provider_user_id: "76561198000000000",
          display_name: "Refreshed Player",
          avatar_url: null,
          verified_at: "2026-12-20T00:00:00Z",
          linkage_status: "verified",
        }],
      },
    };
    expect(resolveSteamLoginState("authenticated", connectedSession).status)
      .toBe("connected");
    expect(resolveSteamLoginState("authenticated", { authenticated: true, user: {
      id: "user-1",
      accounts: [],
    } }).status).toBe("disconnected");
  });
});
