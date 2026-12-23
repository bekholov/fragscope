import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { translations } from "../../i18n";
import SteamLoginPanel from "./SteamLoginPanel";
import { getSteamLoginActions } from "./steamLoginActions";
import { resolveSteamLoginState } from "./steamLoginActions";
import type { AuthSessionResponse } from "../../auth/api";

describe("SteamLoginPanel", () => {
  it("renders QR and Steam login options using official Steam copy", () => {
    const markup = renderToStaticMarkup(
      <SteamLoginPanel
        t={translations.UZ}
        authStatus="disconnected"
        authSession={{ authenticated: false }}
        onConnectSteam={() => undefined}
      />,
    );

    expect(markup).toContain("QR orqali kirish (Steam Mobile)");
    expect(markup).toContain("Steam login orqali kirish");
    expect(markup).toContain("Steam rasmiy sahifasida");
    expect(markup).not.toContain("data:image");
  });

  it("routes both login buttons through the existing connect action", () => {
    const connectSteam = vi.fn();
    const actions = getSteamLoginActions(translations.UZ, connectSteam);

    expect(actions).toHaveLength(2);
    expect(actions.map((action) => action.id)).toEqual(["qr", "password"]);
    for (const action of actions) {
      action.onClick();
    }
    expect(connectSteam).toHaveBeenCalledTimes(2);
  });

  it("provides the two login options in every supported language", () => {
    for (const language of ["UZ", "RU", "EN"] as const) {
      expect(translations[language].steamLoginQrPrimary).toBeTruthy();
      expect(translations[language].steamLoginSecondary).toBeTruthy();
      expect(translations[language].steamLoginOfficialNotice).toBeTruthy();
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

    expect(markup).toContain("Steam akkauntingiz muvaffaqiyatli ulandi!");
    expect(markup).toContain("Test Player");
    expect(markup).toContain("76561198000000000");
    expect(markup).not.toContain("QR orqali kirish");
    expect(markup).not.toContain("Steam login orqali kirish");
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
