import { expect, it } from "vitest";
import { inviteCodeFrom } from "./invite";

it("takes only a well-formed invite code from the address", () => {
  expect(inviteCodeFrom("?invite=abcd2345")).toBe("abcd2345");
  for (const search of ["", "?invite=", "?invite=ABCD2345", "?invite=abcd2345;x", "?i=abcd2345"]) {
    expect(inviteCodeFrom(search)).toBeNull();
  }
});
