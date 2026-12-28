import { describe, expect, it } from "vitest";
import { matchRoomUrl } from "./demoLinks";

const id = "1-0a1b2c3d-0000-4000-8000-00000000abcd";
const page = `https://www.faceit.com/en/cs2/room/${id}`;

describe("matchRoomUrl", () => {
  it("finds the match in any link to it", () => {
    for (const link of [
      page, ` https://www.faceit.com/ru/cs2/room/${id}/scoreboard `,
      `faceit.com/en/cs2/room/${id.toUpperCase()}?x=1`,
    ]) expect(matchRoomUrl(link)).toBe(page);
  });

  it("leaves other links alone", () => {
    for (const link of [
      "", "https://www.faceit.com/en/players/x", `https://evil.example/faceit.com/room/${id}`,
      `https://faceit.com.evil.example/en/cs2/room/${id}`, `https://notfaceit.com/room/${id}`,
      `https://demos-europe-central.backblaze.faceit-cdn.net/cs2/${id}-1-1.dem.zst`,
    ]) expect(matchRoomUrl(link)).toBeNull();
  });
});
