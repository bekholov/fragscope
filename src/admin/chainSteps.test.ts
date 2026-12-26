import { describe, expect, it } from "vitest";
import type { Overview, Problem, Service, ServiceName, System } from "./api";
import { chainSteps, duty } from "./chainSteps";

const overview = {
  demosWaiting: 0, rendersWaiting: 0, deliveriesWaiting: 0, oldestRenderMinutes: null, supportWaiting: 0,
} as Overview;
const system = { clipFiles: "r2" } as System;
const services = (stopped: ServiceName[] = []): Service[] =>
  (["bot", "sender", "parser", "finder", "recorder", "steam"] as const).map((name) => ({
    name, startedAt: null, lastSeenAt: null, running: !stopped.includes(name),
  }));
const problem = (kind: Problem["kind"]) => ({ kind, id: kind }) as Problem;

describe("chainSteps", () => {
  it("puts every service and every kind of problem on one step", () => {
    const kinds = ["clip", "analysis", "download", "delivery", "sync", "upload"] as const;
    const chain = chainSteps(overview, services(), kinds.map(problem));
    expect(chain.flatMap((step) => step.services)).toHaveLength(6);
    expect(chain.map((step) => step.problems.map(({ kind }) => kind))).toEqual([
      ["download", "sync"], ["analysis", "upload"], ["clip"], ["delivery"],
    ]);
  });

  it("shows a stopped service before problems, and problems before the queue", () => {
    const busy = { ...overview, rendersWaiting: 3 };
    const status = (...input: Parameters<typeof chainSteps>) => chainSteps(...input)[2];
    expect(status(busy, services(["recorder"]), [problem("clip")])).toMatchObject({ tone: "stopped", status: "to‘xtagan" });
    expect(status(busy, services(), [problem("clip")])).toMatchObject({ tone: "problem", status: "1 ta muammo" });
    expect(status(busy, services(), [])).toMatchObject({ tone: "ok", status: "3 ta navbatda" });
  });
});

describe("duty", () => {
  const jobs = (view: Overview, list: Service[], problems: Problem[], state = system) =>
    duty(chainSteps(view, list, problems), view, state).jobs;

  it("counts everything that needs the owner", () => {
    expect(jobs(overview, services(), [])).toBe(0);
    expect(jobs(overview, services(["bot", "recorder"]), [problem("clip")])).toBe(3);
    expect(jobs(overview, services(), [], { ...system, clipFiles: "r2_unreachable" })).toBe(1);
  });

  it("counts unanswered questions as one job", () => {
    const asked = { ...overview, supportWaiting: 3 };
    expect(jobs(asked, services(), [])).toBe(1);
    expect(duty(chainSteps(asked, services(), []), asked, system).text).toContain("3 kishi");
  });

  it("does not count a waiting clip twice when the recorder is off", () => {
    const waiting = { ...overview, oldestRenderMinutes: 40 };
    expect(jobs(waiting, services(), [])).toBe(1);
    expect(jobs(waiting, services(["recorder"]), [])).toBe(1);
    expect(jobs(waiting, services(["steam"]), [])).toBe(1);
  });
});
