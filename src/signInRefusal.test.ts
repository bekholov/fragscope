import { expect, it } from "vitest";
import { signInRefusal } from "./signInRefusal";

it("reads only the known reasons from the address", () => {
  expect(signInRefusal("?signin=blocked")).toBe("blocked");
  expect(signInRefusal("?signin=closed")).toBe("closed");
  expect(signInRefusal("?signin=<b>")).toBeNull();
  expect(signInRefusal("")).toBeNull();
});
