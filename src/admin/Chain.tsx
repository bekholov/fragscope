import { Cpu, Radar, Send, Video } from "lucide-react";
import { useState } from "react";
import { agoFrom, serviceNames } from "./format";
import { ProblemList } from "./ProblemList";
import type { ChainStep, StepId } from "./chainSteps";

const icons = { find: Radar, parse: Cpu, record: Video, send: Send };
const shownProblems = 5;

export function Chain({ steps, onOpenUser, onAllProblems, onChange }: {
  steps: ChainStep[];
  onOpenUser: (id: string) => void;
  onAllProblems: () => void;
  onChange: () => void;
}) {
  const [picked, setPicked] = useState<StepId | null>(null);
  // Until the owner picks a step, the first one in trouble is open.
  const step = steps.find(({ id }) => id === picked)
    ?? steps.find(({ tone }) => tone === "stopped")
    ?? steps.find(({ tone }) => tone === "problem")
    ?? steps[0];

  return (
    <>
      <div className="chain" role="group" aria-label="Matchdan Telegramgacha">
        {steps.map(({ id, title, status, tone }) => {
          const Icon = icons[id];
          return (
            <button
              key={id}
              type="button"
              className={`link-${tone}`}
              aria-pressed={id === step.id}
              onClick={() => setPicked(id)}
            >
              <span className="ring"><Icon size={26} aria-hidden="true" /></span>
              <strong>{title}</strong>
              <span className="status">{status}</span>
            </button>
          );
        })}
      </div>
      <section className="chain-step" aria-label={step.title}>
        <ul className="services">
          {step.services.map((service) => (
            <li key={service.name}>
              <div>
                <strong>{serviceNames[service.name].title}</strong>
                <p>{serviceNames[service.name].job}</p>
              </div>
              <p className={service.running ? "is-on" : "is-off"}>
                {service.running
                  ? "Ishlayapti"
                  : service.lastSeenAt
                    ? `To‘xtagan, ${agoFrom(service.lastSeenAt)}`
                    : "Hali ishga tushmagan"}
              </p>
            </li>
          ))}
        </ul>
        {step.problems.length > 0 ? (
          <ProblemList
            problems={step.problems.slice(0, shownProblems)}
            onOpenUser={onOpenUser}
            onChange={onChange}
          />
        ) : <p className="empty">Bu yerda muammo yo‘q.</p>}
        {step.problems.length > shownProblems && (
          <button type="button" className="more" onClick={onAllProblems}>
            Hamma muammolar
          </button>
        )}
      </section>
    </>
  );
}
