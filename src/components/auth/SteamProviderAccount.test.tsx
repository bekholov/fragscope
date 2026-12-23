import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { AuthSessionResponse } from "../../auth/api";
import { translations } from "../../i18n";
import SteamProviderAccount from "./SteamProviderAccount";
import { confirmSteamUnlink } from "./steamProviderActions";

const disconnected: AuthSessionResponse = {
  authenticated: true,
  user: { id: "user-1", accounts: [] },
};

const connected: AuthSessionResponse = {
  authenticated: true,
  user: {
    id: "user-1",
    accounts: [{
      provider: "steam",
      provider_user_id: "76561198000000000",
      display_name: "Real Steam Name",
      avatar_url: "https://cdn.example/avatar.jpg",
      verified_at: "2026-12-20T00:00:00Z",
      linkage_status: "verified",
    }],
  },
};

describe("SteamProviderAccount", () => {
  it("shows the two login options when the authenticated session has no Steam account", () => {
    const markup = renderToStaticMarkup(
      <SteamProviderAccount
        t={translations.UZ}
        authStatus="authenticated"
        session={disconnected}
        onConnectSteam={() => undefined}
        onRefresh={async () => undefined}
      />,
    );
    expect(markup).toContain("QR orqali kirish (Steam Mobile)");
    expect(markup).toContain("Steam login orqali kirish");
    expect(markup).toContain("Ulanmagan");
    expect(markup).not.toContain("Steamni uzish");
  });

  it("shows the verified session identity, avatar, and unlink control when connected", () => {
    const markup = renderToStaticMarkup(
      <SteamProviderAccount
        t={translations.UZ}
        authStatus="authenticated"
        session={connected}
        onConnectSteam={() => undefined}
        onRefresh={async () => undefined}
      />,
    );
    expect(markup).toContain("Ulangan");
    expect(markup).toContain("Real Steam Name");
    expect(markup).toContain("76561198000000000");
    expect(markup).toContain("https://cdn.example/avatar.jpg");
    expect(markup).toContain("Steamni uzish");
    expect(markup).not.toContain("QR orqali kirish");
  });

  it("requires confirmation, unlinks and refreshes the session in order", async () => {
    const sequence: string[] = [];
    const complete = await confirmSteamUnlink(
      () => {
        sequence.push("confirm");
        return true;
      },
      async () => { sequence.push("unlink"); },
      async () => { sequence.push("refresh"); },
    );
    expect(complete).toBe(true);
    expect(sequence).toEqual(["confirm", "unlink", "refresh"]);
  });

  it("does not unlink or refresh when confirmation is cancelled", async () => {
    const unlink = vi.fn(async () => undefined);
    const refresh = vi.fn(async () => undefined);
    const complete = await confirmSteamUnlink(
      () => false,
      unlink,
      refresh,
    );
    expect(complete).toBe(false);
    expect(unlink).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });
});
