import { useState } from "react";
import { adminApi, type Problem } from "./api";
import { agoFrom, canRetry, errorName, momentPlace, problemKindName } from "./format";
import { useAction } from "./useAction";

function ProblemRow({ problem, onOpenUser, onChange }: {
  problem: Problem;
  onOpenUser?: (id: string) => void;
  onChange?: () => void;
}) {
  const [result, setResult] = useState<string | null>(null);
  const { busy, error, run } = useAction();
  const act = async (action: () => Promise<unknown>, text: string) => {
    if (!await run(action)) return;
    setResult(text);
    onChange?.();
  };
  return (
    <li>
      <div>
        <strong>{problemKindName[problem.kind]}</strong>
        <span className="place">{momentPlace(problem)}</span>
        <p>
          {onOpenUser && (
            <>
              <button type="button" className="person" onClick={() => onOpenUser(problem.userId)}>
                {problem.userName ?? "Ismsiz foydalanuvchi"}
              </button>
              {", "}
            </>
          )}
          {agoFrom(problem.at)}
        </p>
        <p className={error ? "is-error" : ""} role={error ? "alert" : undefined}>
          {error ?? errorName(problem.code)}
        </p>
      </div>
      {result
        ? <span className="done" role="status">{result}</span>
        : (
          <div className="row-actions">
            {canRetry(problem) && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void act(() => adminApi.retry(problem), "Qayta boshlandi")}
              >
                Qayta urinish
              </button>
            )}
            <button
              type="button"
              className="quiet"
              disabled={busy}
              onClick={() => void act(() => adminApi.hide(problem), "Yopildi")}
            >
              Yopish
            </button>
          </div>
        )}
    </li>
  );
}

export function ProblemList({ problems, onOpenUser, onChange }: {
  problems: Problem[];
  onOpenUser?: (id: string) => void;
  onChange?: () => void;
}) {
  return (
    <ul className="clips">
      {problems.map((problem) => (
        <ProblemRow
          // A problem that happens again starts over with its buttons.
          key={`${problem.kind}${problem.id}${problem.at}`}
          problem={problem}
          onOpenUser={onOpenUser}
          onChange={onChange}
        />
      ))}
    </ul>
  );
}
