import type { Overview, Problem, ProblemKind, Service, ServiceName, System } from "./api";
import { serviceNames } from "./format";

export type StepId = "find" | "parse" | "record" | "send";

type Step = {
  id: StepId;
  title: string;
  services: ServiceName[];
  kinds: ProblemKind[];
  waiting: (overview: Overview) => number;
};

// The way of one match, from Steam to Telegram.
const steps: Step[] = [
  {
    id: "find", title: "Match topish",
    services: ["finder"], kinds: ["sync", "download"], waiting: () => 0,
  },
  {
    id: "parse", title: "Demo tahlili",
    services: ["parser"], kinds: ["analysis", "upload"], waiting: (overview) => overview.demosWaiting,
  },
  {
    id: "record", title: "Klip yozish",
    services: ["recorder", "steam"], kinds: ["clip"], waiting: (overview) => overview.rendersWaiting,
  },
  {
    id: "send", title: "Telegramga yuborish",
    services: ["sender", "bot"], kinds: ["delivery"], waiting: (overview) => overview.deliveriesWaiting,
  },
];

export type ChainStep = {
  id: StepId;
  title: string;
  services: Service[];
  problems: Problem[];
  status: string;
  tone: "ok" | "stopped" | "problem";
};

export function chainSteps(overview: Overview, services: Service[], problems: Problem[]): ChainStep[] {
  return steps.map((step) => {
    const mine = services.filter(({ name }) => step.services.includes(name));
    const failed = problems.filter(({ kind }) => step.kinds.includes(kind));
    const waiting = step.waiting(overview);
    const stopped = mine.some(({ running }) => !running);
    return {
      id: step.id,
      title: step.title,
      services: mine,
      problems: failed,
      tone: stopped ? "stopped" : failed.length > 0 ? "problem" : "ok",
      status: stopped ? "to‘xtagan"
        : failed.length > 0 ? `${failed.length} ta muammo`
        : waiting > 0 ? `${waiting} ta navbatda`
        : "ishlayapti",
    };
  });
}

/** What Qoplon says on top of the panel: the number of jobs and the first one. */
export function duty(chain: ChainStep[], overview: Overview, system: System): {
  jobs: number;
  text: string;
} {
  const stopped = chain.flatMap(({ services }) => services).filter(({ running }) => !running);
  const problems = chain.reduce((sum, step) => sum + step.problems.length, 0);
  const storageDown = system.clipFiles === "r2_unreachable";
  const recorderRuns = !stopped.some(({ name }) => name === "recorder" || name === "steam");
  const waited = overview.oldestRenderMinutes ?? 0;
  const slow = recorderRuns && waited >= 15;
  const jobs = stopped.length + problems + Number(storageDown) + Number(slow) + Number(overview.supportWaiting > 0);

  if (stopped.length > 0) {
    const names = stopped.map(({ name }) => serviceNames[name].title).join(", ");
    return { jobs, text: `Avval shuni ishga tushiring: ${names}. Bu tugma bilan emas, dastur turgan kompyuterda qilinadi.` };
  }
  if (storageDown) return { jobs, text: "Kliplar ombori (R2) javob bermayapti. Yangi kliplar saqlanmaydi." };
  if (problems > 0) return { jobs, text: "Pastda sariq joyni bosing: sababi va tugmalari o‘sha yerda." };
  if (slow) return { jobs, text: `Klip ${waited} daqiqadan beri navbatda turibdi.` };
  if (overview.supportWaiting > 0) {
    return { jobs, text: `${overview.supportWaiting} kishi savoliga javob kutyapti. Telegram guruhida savolga Reply bilan javob bering.` };
  }
  return { jobs, text: "Matchlar topilyapti, kliplar yozilib, Telegramga yuborilyapti." };
}
