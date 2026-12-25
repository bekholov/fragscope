import { useEffect, useState } from "react";
import { adminApi } from "./api";

/** How many problems wait for the owner; null for everybody else. */
export function useProblemCount(isOwner: boolean): number | null {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    if (!isOwner) return;
    const controller = new AbortController();
    adminApi.problems(controller.signal).then(
      ({ problems }) => setCount(problems.length),
      // The badge is a hint; the panel itself explains what is wrong.
      () => undefined,
    );
    return () => controller.abort();
  }, [isOwner]);
  return isOwner ? count : null;
}
